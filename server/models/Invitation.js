'use strict';
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  shelter: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  role: { type: String, enum: ['shelter_staff'], default: 'shelter_staff' },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  used: { type: Boolean, default: false },
  usedAt: { type: Date },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: 'createdAt', updatedAt: false } });

schema.index({ shelter: 1, email: 1 });

module.exports = mongoose.model('Invitation', schema);
