'use strict';
const mongoose = require('mongoose');
const AdoptionInterest = require('../models/AdoptionInterest');
const Activity = require('../models/Activity');
const User = require('../models/User');
const { AppError } = require('../utils/errors');
const { validate } = require('../utils/validators');

const { STATUSES, ANIMAL_TYPES } = AdoptionInterest;
const SORTS = { newest: { createdAt: -1 }, oldest: { createdAt: 1 } };
const PAGE_SIZE = 50;

// Text is stored without angle brackets so it can never be turned into markup later.
const noMarkup = (s) => s.replace(/[<>]/g, '');
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findInShelter(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(404, 'Request not found.');
  return AdoptionInterest.findOne({ _id: req.params.id, shelter: req.user.shelter._id });
}

const log = (req, interest, action, summary) => Activity.create({
  shelter: req.user.shelter._id, interest: interest._id, action, summary, actor: req.user._id, actorName: req.user.fullName,
});

exports.list = async (req, res) => {
  const filter = { shelter: req.user.shelter._id };
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  if (status) {
    if (!STATUSES.includes(status)) throw new AppError(400, 'Unknown status filter.');
    filter.status = status;
  }
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ adopterName: rx }, { adopterEmail: rx }, { animalName: rx }];
  }
  const sort = SORTS[req.query.sort] || SORTS.newest;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const [items, total] = await Promise.all([
    AdoptionInterest.find(filter).sort(sort).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).select('-staffNotes'),
    AdoptionInterest.countDocuments(filter),
  ]);
  res.json({ items, total, page, pageSize: PAGE_SIZE });
};

exports.get = async (req, res) => {
  const interest = await findInShelter(req);
  if (!interest) throw new AppError(404, 'Request not found.');
  res.json({ interest });
};

exports.create = async (req, res) => {
  const { values: v, errors, ok } = validate(req.body, {
    adopterName: { type: 'text', label: "the adopter's name", max: 80 },
    adopterEmail: { type: 'email', label: "the adopter's email" },
    adopterPhone: { type: 'phone' },
    animalName: { type: 'text', label: "the animal's name", max: 80 },
    reason: { type: 'text', label: 'a reason for adoption', min: 10, max: 1000 },
  });
  const type = typeof req.body.animalType === 'string' ? req.body.animalType : '';
  if (!ANIMAL_TYPES.includes(type)) errors.animalType = 'Choose an animal type.';
  let extra = typeof req.body.additionalNotes === 'string' ? req.body.additionalNotes.trim() : '';
  if (extra.length > 1000) errors.additionalNotes = 'Notes must be 1000 characters or fewer.';
  if (!ok || Object.keys(errors).length) throw new AppError(422, 'Check the highlighted fields and try again.', errors);
  extra = noMarkup(extra);

  const interest = await AdoptionInterest.create({
    shelter: req.user.shelter._id,
    adopterName: noMarkup(v.adopterName), adopterEmail: v.adopterEmail, adopterPhone: v.adopterPhone,
    animalName: noMarkup(v.animalName), animalType: type, reason: noMarkup(v.reason), additionalNotes: extra,
    createdBy: req.user._id,
  });
  await log(req, interest, 'created', `Added ${interest.adopterName}'s interest in ${interest.animalName}.`);
  res.status(201).json({ interest });
};

// Staff may move a request back to pending. Approving or rejecting is a final decision, so it is admin-only.
exports.setStatus = async (req, res) => {
  const status = typeof req.body.status === 'string' ? req.body.status : '';
  if (!STATUSES.includes(status)) throw new AppError(422, 'Choose a valid status.', { status: 'Choose a valid status.' });
  if (status !== 'pending' && req.user.role !== 'shelter_admin') throw new AppError(403, 'Only a shelter admin can approve or reject requests.');
  const interest = await findInShelter(req);
  if (!interest) throw new AppError(404, 'Request not found.');
  if (interest.status === status) return res.json({ interest });
  const from = interest.status;
  interest.status = status;
  await interest.save();
  await log(req, interest, 'status_changed', `Changed ${interest.adopterName}'s request for ${interest.animalName} from ${from} to ${status}.`);
  return res.json({ interest });
};

exports.addNote = async (req, res) => {
  const { values, errors, ok } = validate(req.body, { text: { type: 'text', label: 'a note', min: 2, max: 1000 } });
  if (!ok) throw new AppError(422, 'Check the highlighted fields and try again.', errors);
  const interest = await findInShelter(req);
  if (!interest) throw new AppError(404, 'Request not found.');
  interest.staffNotes.push({ text: noMarkup(values.text), author: req.user._id, authorName: req.user.fullName });
  await interest.save();
  await log(req, interest, 'note_added', `Added a note on ${interest.adopterName}'s request for ${interest.animalName}.`);
  res.status(201).json({ interest });
};

exports.stats = async (req, res) => {
  const shelter = req.user.shelter._id;
  const rows = await AdoptionInterest.aggregate([{ $match: { shelter } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const counts = { pending: 0, approved: 0, rejected: 0 };
  rows.forEach((r) => { counts[r._id] = r.n; });
  const recent = await AdoptionInterest.find({ shelter }).sort({ createdAt: -1 }).limit(5).select('-staffNotes');
  res.json({ total: counts.pending + counts.approved + counts.rejected, ...counts, recent });
};

exports.activity = async (req, res) => {
  const items = await Activity.find({ shelter: req.user.shelter._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ items });
};

exports.staffList = async (req, res) => {
  const users = await User.find({ shelter: req.user.shelter._id }).sort({ createdAt: 1 }).select('fullName email phone role status createdAt');
  res.json({ items: users });
};
