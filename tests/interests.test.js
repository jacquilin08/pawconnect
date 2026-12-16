'use strict';
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'test-secret-test-secret-test-secret-123456';
process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/aiq_test';

const { describe, it, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const { connectDb } = require('../server/config/db');
const createApp = require('../server/app');
const Shelter = require('../server/models/Shelter');
const User = require('../server/models/User');
const AdoptionInterest = require('../server/models/AdoptionInterest');
const Activity = require('../server/models/Activity');

const PASSWORD = 'Correct#Horse9';
let app;

function client() {
  const agent = request.agent(app);
  let csrf = null;
  const token = async () => { if (!csrf) csrf = (await agent.get('/api/csrf-token')).body.csrfToken; return csrf; };
  const send = async (method, url, body) => {
    const r = await agent[method](url).set('X-CSRF-Token', await token()).send(body);
    if (r.body && r.body.csrfToken) csrf = r.body.csrfToken;
    return r;
  };
  return { get: (u) => agent.get(u), post: (u, b) => send('post', u, b), patch: (u, b) => send('patch', u, b) };
}

const shelterPayload = (o = {}) => ({
  shelterName: 'Happy Paws', shelterEmail: 'hello@happypaws.org', shelterPhone: '+91 98765 43210', address: '12 Main Road',
  city: 'Coimbatore', state: 'Tamil Nadu', postalCode: '641001', adminName: 'Asha Raman', adminEmail: 'asha@happypaws.org',
  adminPhone: '9876543210', password: PASSWORD, confirmPassword: PASSWORD, ...o,
});
const interestBody = (o = {}) => ({
  adopterName: 'Meena Iyer', adopterEmail: 'meena@example.com', adopterPhone: '9876501234', animalName: 'Bruno',
  animalType: 'dog', reason: 'We have a garden and time for a dog.', additionalNotes: '', ...o,
});

async function loginAdmin(o = {}) {
  const c = client();
  assert.equal((await c.post('/api/shelters/register', shelterPayload(o))).status, 201);
  assert.equal((await c.post('/api/auth/login', { email: o.adminEmail || 'asha@happypaws.org', password: PASSWORD })).status, 200);
  return c;
}
async function loginStaff() {
  const shelter = await Shelter.findOne();
  await User.create({ fullName: 'Ravi Kumar', email: 'ravi@happypaws.org', phone: '9123456780', passwordHash: await bcrypt.hash(PASSWORD, 4), role: 'shelter_staff', shelter: shelter._id });
  const c = client();
  assert.equal((await c.post('/api/auth/login', { email: 'ravi@happypaws.org', password: PASSWORD })).status, 200);
  return c;
}

before(async () => { await connectDb(process.env.MONGODB_URI); await mongoose.connection.dropDatabase(); await connectDb(process.env.MONGODB_URI); app = createApp({ rateLimits: { login: 1000, forgot: 1000, reset: 1000, register: 1000, invite: 1000 } }); });
beforeEach(async () => {
  await Promise.all([Shelter, User, AdoptionInterest, Activity].map((m) => m.deleteMany({})));
  await mongoose.connection.db.collection('sessions').deleteMany({});
});
after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

describe('Adoption interests', () => {
  it('requires sign-in', async () => {
    assert.equal((await client().get('/api/interests')).status, 401);
  });

  it('creates a request, strips markup and logs activity', async () => {
    const c = await loginAdmin();
    const r = await c.post('/api/interests', interestBody({ adopterName: 'Meena <b>Iyer</b>' }));
    assert.equal(r.status, 201);
    assert.ok(!r.body.interest.adopterName.includes('<'));
    assert.equal(r.body.interest.status, 'pending');
    assert.equal(await Activity.countDocuments({ action: 'created' }), 1);
  });

  it('rejects invalid input with field errors', async () => {
    const c = await loginAdmin();
    const r = await c.post('/api/interests', interestBody({ adopterEmail: 'nope', animalType: 'dragon', reason: 'short' }));
    assert.equal(r.status, 422);
    assert.ok(r.body.errors.adopterEmail && r.body.errors.animalType && r.body.errors.reason);
  });

  it('searches, filters and reports stats', async () => {
    const c = await loginAdmin();
    await c.post('/api/interests', interestBody());
    await c.post('/api/interests', interestBody({ adopterName: 'Karthik', adopterEmail: 'k@example.com', animalName: 'Misty', animalType: 'cat' }));
    assert.equal((await c.get('/api/interests?q=misty')).body.items.length, 1);
    assert.equal((await c.get('/api/interests?q=zzz')).body.items.length, 0);
    assert.equal((await c.get('/api/interests?status=approved')).body.items.length, 0);
    assert.equal((await c.get('/api/interests?status=bogus')).status, 400);
    const stats = (await c.get('/api/interests/stats')).body;
    assert.equal(stats.total, 2);
    assert.equal(stats.pending, 2);
  });

  it('lets admins change status and records who did it', async () => {
    const c = await loginAdmin();
    const { interest } = (await c.post('/api/interests', interestBody())).body;
    const r = await c.patch(`/api/interests/${interest._id}/status`, { status: 'approved' });
    assert.equal(r.status, 200);
    assert.equal(r.body.interest.status, 'approved');
    const act = await Activity.findOne({ action: 'status_changed' });
    assert.equal(act.actorName, 'Asha Raman');
    assert.equal((await c.patch(`/api/interests/${interest._id}/status`, { status: 'maybe' })).status, 422);
  });

  it('stops regular staff from approving or rejecting but allows notes', async () => {
    const admin = await loginAdmin();
    const { interest } = (await admin.post('/api/interests', interestBody())).body;
    const staff = await loginStaff();
    assert.equal((await staff.patch(`/api/interests/${interest._id}/status`, { status: 'approved' })).status, 403);
    const n = await staff.post(`/api/interests/${interest._id}/notes`, { text: 'Called, home visit booked.' });
    assert.equal(n.status, 201);
    assert.equal(n.body.interest.staffNotes[0].authorName, 'Ravi Kumar');
    assert.equal((await staff.post(`/api/interests/${interest._id}/notes`, { text: '' })).status, 422);
  });

  it("never shows another shelter's requests", async () => {
    const a = await loginAdmin();
    const { interest } = (await a.post('/api/interests', interestBody())).body;
    const b = await loginAdmin({ shelterName: 'Second Home', shelterEmail: 'hi@second.org', adminEmail: 'bo@second.org', postalCode: '600001' });
    assert.equal((await b.get('/api/interests')).body.items.length, 0);
    assert.equal((await b.get(`/api/interests/${interest._id}`)).status, 404);
    assert.equal((await b.patch(`/api/interests/${interest._id}/status`, { status: 'approved' })).status, 404);
  });
});
