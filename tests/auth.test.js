'use strict';
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'test-secret-test-secret-test-secret-123456';
process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/aiq_test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { connectDb } = require('../server/config/db');
const createApp = require('../server/app');
const Shelter = require('../server/models/Shelter');
const User = require('../server/models/User');
const Invitation = require('../server/models/Invitation');
const PasswordReset = require('../server/models/PasswordReset');
const { outbox } = require('../server/services/emailService');

const PASSWORD = 'Correct#Horse9';
let app;

// A browser-like client: keeps cookies, fetches a CSRF token and retries once if it went stale.
function client(a = app) {
  const agent = request.agent(a);
  let csrf = null;
  const token = async (force) => { if (!csrf || force) csrf = (await agent.get('/api/csrf-token')).body.csrfToken; return csrf; };
  const post = async (url, body, opts = {}) => {
    const send = async (force) => {
      const req = agent.post(url);
      if (!opts.noCsrf) req.set('X-CSRF-Token', await token(force));
      return req.send(body);
    };
    let r = await send(false);
    if (r.status === 403 && r.body.code === 'CSRF_INVALID' && !opts.noCsrf) r = await send(true);
    if (r.body && r.body.csrfToken) csrf = r.body.csrfToken;
    return r;
  };
  return { agent, post, get: (u) => agent.get(u) };
}

const shelterPayload = (o = {}) => ({
  shelterName: 'Happy Paws', shelterEmail: 'hello@happypaws.org', shelterPhone: '+91 98765 43210', address: '12 Main Road',
  city: 'Coimbatore', state: 'Tamil Nadu', postalCode: '641001', adminName: 'Asha Raman', adminEmail: 'asha@happypaws.org',
  adminPhone: '9876543210', password: PASSWORD, confirmPassword: PASSWORD, ...o,
});
const loginBody = (o = {}) => ({ email: 'asha@happypaws.org', password: PASSWORD, ...o });
const tokenFrom = (mail) => decodeURIComponent(/token=([^\s]+)/.exec(mail.text)[1]);
async function waitForMail(n = 1) {
  for (let i = 0; i < 40 && outbox.length < n; i += 1) await new Promise((r) => setTimeout(r, 50));
  return outbox[outbox.length - 1];
}
async function seedAdmin(c = client()) {
  const r = await c.post('/api/shelters/register', shelterPayload());
  assert.equal(r.status, 201);
  return c;
}
async function loginAdmin() { const c = await seedAdmin(); const r = await c.post('/api/auth/login', loginBody()); assert.equal(r.status, 200); return c; }
async function inviteAndGetToken(c, email) {
  const before = outbox.length;
  const r = await c.post('/api/staff/invitations', { email });
  assert.equal(r.status, 201);
  assert.ok(!JSON.stringify(r.body).includes('token'), 'invitation token must not be in the API response');
  const mail = await waitForMail(before + 1);
  return tokenFrom(mail);
}
const staffBody = (token, o = {}) => ({ fullName: 'Ravi Kumar', email: 'ravi@happypaws.org', phone: '9123456780', password: PASSWORD, confirmPassword: PASSWORD, invitationToken: token, ...o });

before(async () => { await connectDb(process.env.MONGODB_URI); await mongoose.connection.dropDatabase(); await connectDb(process.env.MONGODB_URI); app = createApp({ rateLimits: { login: 1000, forgot: 1000, reset: 1000, register: 1000, invite: 1000 } }); });
beforeEach(async () => {
  await Promise.all([Shelter, User, Invitation, PasswordReset].map((m) => m.deleteMany({})));
  await mongoose.connection.db.collection('sessions').deleteMany({});
  outbox.length = 0;
});
after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

describe('Login', () => {
  it('logs in with valid credentials and returns the user without secrets', async () => {
    const c = await seedAdmin();
    const r = await c.post('/api/auth/login', loginBody());
    assert.equal(r.status, 200);
    assert.equal(r.body.user.role, 'shelter_admin');
    assert.equal(r.body.user.shelter.name, 'Happy Paws');
    assert.ok(!JSON.stringify(r.body).includes('passwordHash'));
    const cookie = r.headers['set-cookie'].join(';');
    assert.match(cookie, /HttpOnly/i); assert.match(cookie, /SameSite=Lax/i);
    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200); assert.equal(me.body.user.fullName, 'Asha Raman');
  });
  it('rejects a wrong password and an unknown email with the same generic answer', async () => {
    await seedAdmin();
    const wrong = await client().post('/api/auth/login', loginBody({ password: 'Wrong#Pass123' }));
    const unknown = await client().post('/api/auth/login', loginBody({ email: 'nobody@x.org' }));
    assert.equal(wrong.status, 401); assert.equal(unknown.status, 401);
    assert.equal(wrong.body.message, unknown.body.message);
  });
  it('rejects empty fields and invalid email format with field errors', async () => {
    const empty = await client().post('/api/auth/login', {});
    assert.equal(empty.status, 422); assert.ok(empty.body.errors.email && empty.body.errors.password);
    const bad = await client().post('/api/auth/login', { email: 'not-an-email', password: 'x' });
    assert.equal(bad.status, 422); assert.ok(bad.body.errors.email);
  });
  it('rejects NoSQL operator injection', async () => {
    await seedAdmin();
    const r = await client().post('/api/auth/login', { email: { $ne: '' }, password: { $ne: '' } });
    assert.ok([400, 422].includes(r.status));
  });
  it('rate limits repeated failed attempts', async () => {
    const limited = createApp({ rateLimits: { login: 3 } });
    const c = client(limited);
    const statuses = [];
    for (let i = 0; i < 5; i += 1) statuses.push((await c.post('/api/auth/login', loginBody({ password: 'Wrong#Pass123' }))).status);
    assert.deepEqual(statuses.slice(0, 3), [401, 401, 401]);
    assert.equal(statuses[4], 429);
  });
  it('blocks protected API and requires CSRF token', async () => {
    assert.equal((await client().get('/api/auth/me')).status, 401);
    const r = await client().post('/api/auth/login', loginBody(), { noCsrf: true });
    assert.equal(r.status, 403);
  });
  it('refuses login after the account is deactivated, and ends an open session', async () => {
    const c = await loginAdmin();
    await User.updateOne({ email: 'asha@happypaws.org' }, { status: 'inactive' });
    assert.equal((await c.get('/api/auth/me')).status, 401);
    const r = await client().post('/api/auth/login', loginBody());
    assert.equal(r.status, 403);
  });
});

describe('Shelter registration', () => {
  it('creates shelter and admin, hashes the password, links them', async () => {
    const r = await client().post('/api/shelters/register', shelterPayload());
    assert.equal(r.status, 201);
    const user = await User.findOne({ email: 'asha@happypaws.org' }).select('+passwordHash');
    assert.equal(user.role, 'shelter_admin');
    assert.match(user.passwordHash, /^\$2[aby]\$/);
    assert.notEqual(user.passwordHash, PASSWORD);
    assert.ok(user.shelter);
  });
  it('ignores a role sent by the client', async () => {
    await client().post('/api/shelters/register', shelterPayload({ role: 'shelter_staff' }));
    assert.equal((await User.findOne({})).role, 'shelter_admin');
  });
  it('rejects a duplicate shelter', async () => {
    await seedAdmin();
    const r = await client().post('/api/shelters/register', shelterPayload({ adminEmail: 'other@happypaws.org' }));
    assert.equal(r.status, 409); assert.ok(r.body.errors.shelterEmail || r.body.errors.shelterName);
    assert.equal(await User.countDocuments(), 1);
  });
  it('rejects a duplicate admin email and leaves no orphan shelter', async () => {
    await seedAdmin();
    const r = await client().post('/api/shelters/register', shelterPayload({ shelterName: 'Other Place', shelterEmail: 'other@x.org' }));
    assert.equal(r.status, 409); assert.ok(r.body.errors.adminEmail);
    assert.equal(await Shelter.countDocuments(), 1);
  });
  it('validates required fields, email, phone, password strength and match', async () => {
    const c = client();
    const missing = await c.post('/api/shelters/register', {});
    assert.equal(missing.status, 422); assert.ok(missing.body.errors.shelterName && missing.body.errors.adminEmail && missing.body.errors.password);
    assert.ok((await c.post('/api/shelters/register', shelterPayload({ shelterEmail: 'bad' }))).body.errors.shelterEmail);
    assert.ok((await c.post('/api/shelters/register', shelterPayload({ adminPhone: 'abc' }))).body.errors.adminPhone);
    assert.ok((await c.post('/api/shelters/register', shelterPayload({ password: 'weak', confirmPassword: 'weak' }))).body.errors.password);
    assert.ok((await c.post('/api/shelters/register', shelterPayload({ confirmPassword: 'Different#Pass1' }))).body.errors.confirmPassword);
    assert.equal(await Shelter.countDocuments(), 0);
  });
});

describe('Staff invitations and registration', () => {
  it('lets an admin invite staff who register, then sign in as staff of that shelter', async () => {
    const admin = await loginAdmin();
    const token = await inviteAndGetToken(admin, 'ravi@happypaws.org');
    const stored = await Invitation.findOne({});
    assert.notEqual(stored.tokenHash, token); // only a hash is stored
    const reg = await client().post('/api/auth/register-staff', staffBody(token, { role: 'shelter_admin', shelter: new mongoose.Types.ObjectId().toString() }));
    assert.equal(reg.status, 201);
    const staff = client();
    const login = await staff.post('/api/auth/login', { email: 'ravi@happypaws.org', password: PASSWORD });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'shelter_staff');
    assert.equal(login.body.user.shelter.name, 'Happy Paws');
  });
  it('rejects an invalid invitation', async () => {
    const r = await client().post('/api/auth/register-staff', staffBody('A'.repeat(32)));
    assert.equal(r.status, 400);
  });
  it('rejects an expired invitation', async () => {
    const admin = await loginAdmin();
    const token = await inviteAndGetToken(admin, 'ravi@happypaws.org');
    await Invitation.updateOne({}, { expiresAt: new Date(Date.now() - 1000) });
    assert.equal((await client().post('/api/auth/register-staff', staffBody(token))).status, 400);
  });
  it('rejects an already used invitation', async () => {
    const admin = await loginAdmin();
    const token = await inviteAndGetToken(admin, 'ravi@happypaws.org');
    assert.equal((await client().post('/api/auth/register-staff', staffBody(token))).status, 201);
    assert.equal((await client().post('/api/auth/register-staff', staffBody(token, { email: 'ravi@happypaws.org' }))).status, 400);
  });
  it('rejects an invitation used with a different email', async () => {
    const admin = await loginAdmin();
    const token = await inviteAndGetToken(admin, 'ravi@happypaws.org');
    assert.equal((await client().post('/api/auth/register-staff', staffBody(token, { email: 'someone@else.org' }))).status, 400);
  });
  it('rejects inviting an email that already has an account', async () => {
    const admin = await loginAdmin();
    const r = await admin.post('/api/staff/invitations', { email: 'asha@happypaws.org' });
    assert.equal(r.status, 409);
  });
  it('blocks unauthenticated and non-admin invitations', async () => {
    assert.equal((await client().post('/api/staff/invitations', { email: 'x@y.org' })).status, 401);
    const admin = await loginAdmin();
    const token = await inviteAndGetToken(admin, 'ravi@happypaws.org');
    await client().post('/api/auth/register-staff', staffBody(token));
    const staff = client();
    await staff.post('/api/auth/login', { email: 'ravi@happypaws.org', password: PASSWORD });
    assert.equal((await staff.post('/api/staff/invitations', { email: 'new@happypaws.org' })).status, 403);
  });
  it('rejects public staff sign-up without an invitation', async () => {
    const r = await client().post('/api/auth/register-staff', { fullName: 'X Y', email: 'x@y.org', phone: '9123456780', password: PASSWORD, confirmPassword: PASSWORD });
    assert.ok([400, 422].includes(r.status));
    assert.equal(await User.countDocuments(), 0);
  });
});

describe('Password recovery', () => {
  it('sends a reset email for a known account and stores only a hash', async () => {
    await seedAdmin();
    const r = await client().post('/api/auth/forgot-password', { email: 'asha@happypaws.org' });
    assert.equal(r.status, 200);
    const mail = await waitForMail();
    assert.equal(mail.to, 'asha@happypaws.org');
    const token = tokenFrom(mail);
    const rec = await PasswordReset.findOne({});
    assert.notEqual(rec.tokenHash, token);
    assert.ok(rec.expiresAt > new Date());
  });
  it('answers an unknown email exactly the same and sends nothing', async () => {
    await seedAdmin();
    const known = await client().post('/api/auth/forgot-password', { email: 'asha@happypaws.org' });
    const unknown = await client().post('/api/auth/forgot-password', { email: 'nobody@x.org' });
    assert.equal(unknown.status, known.status);
    assert.equal(unknown.body.message, known.body.message);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(outbox.length, 1);
  });
  it('resets the password, invalidates sessions, and rejects reuse', async () => {
    const c = await loginAdmin();
    await c.post('/api/auth/forgot-password', { email: 'asha@happypaws.org' });
    const token = tokenFrom(await waitForMail());
    const New = 'Brand#NewPass42';
    const r = await client().post('/api/auth/reset-password', { token, password: New, confirmPassword: New });
    assert.equal(r.status, 200);
    assert.equal((await c.get('/api/auth/me')).status, 401); // old session ended
    assert.equal((await client().post('/api/auth/login', loginBody())).status, 401);
    assert.equal((await client().post('/api/auth/login', loginBody({ password: New }))).status, 200);
    const reuse = await client().post('/api/auth/reset-password', { token, password: 'Another#Pass77', confirmPassword: 'Another#Pass77' });
    assert.equal(reuse.status, 400);
  });
  it('rejects invalid and expired tokens, and weak new passwords', async () => {
    await seedAdmin();
    assert.equal((await client().post('/api/auth/reset-password', { token: 'B'.repeat(43), password: PASSWORD, confirmPassword: PASSWORD })).status, 400);
    await client().post('/api/auth/forgot-password', { email: 'asha@happypaws.org' });
    const token = tokenFrom(await waitForMail());
    assert.equal((await client().post('/api/auth/reset-password', { token, password: 'weak', confirmPassword: 'weak' })).status, 422);
    await PasswordReset.updateOne({}, { expiresAt: new Date(Date.now() - 1000) });
    assert.equal((await client().post('/api/auth/reset-password', { token, password: PASSWORD, confirmPassword: PASSWORD })).status, 400);
  });
});

describe('Logout', () => {
  it('ends the session and clears the cookie', async () => {
    const c = await loginAdmin();
    const r = await c.post('/api/auth/logout', {});
    assert.equal(r.status, 200);
    assert.match(r.headers['set-cookie'].join(';'), /aiq\.sid=;/);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });
  it('serves the dashboard page with no-store caching', async () => {
    const r = await client().get('/dashboard.html');
    assert.equal(r.status, 200);
    assert.match(r.headers['cache-control'], /no-store/);
    assert.ok(r.headers['content-security-policy']);
  });
});
