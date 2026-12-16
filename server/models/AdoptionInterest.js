'use strict';
const mongoose = require('mongoose');

const STATUSES = ['pending', 'approved', 'rejected'];
const ANIMAL_TYPES = ['dog', 'cat', 'rabbit', 'bird', 'other'];

const noteSchema = new mongoose.Schema({
  text: { type: String, required: true, maxlength: 1000 },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

const interestSchema = new mongoose.Schema({
  shelter: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true, index: true },
  adopterName: { type: String, required: true, trim: true, maxlength: 80 },
  adopterEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  adopterPhone: { type: String, required: true, trim: true, maxlength: 20 },
  animalName: { type: String, required: true, trim: true, maxlength: 80 },
  animalType: { type: String, enum: ANIMAL_TYPES, required: true },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  additionalNotes: { type: String, trim: true, maxlength: 1000, default: '' },
  status: { type: String, enum: STATUSES, default: 'pending', index: true },
  staffNotes: { type: [noteSchema], default: [] },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

interestSchema.index({ shelter: 1, createdAt: -1 });

interestSchema.set('toJSON', { transform: (_doc, ret) => { delete ret.__v; return ret; } });

module.exports = mongoose.model('AdoptionInterest', interestSchema);
module.exports.STATUSES = STATUSES;
module.exports.ANIMAL_TYPES = ANIMAL_TYPES;
