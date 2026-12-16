'use strict';
const mongoose = require('mongoose');

const ROLES = ['shelter_admin', 'shelter_staff'];

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true, maxlength: 254 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true },
  shelter: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true, index: true },
  status: { type: String, enum: ['active', 'pending', 'inactive'], default: 'active' },
}, { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } });

userSchema.set('toJSON', { transform: (_doc, ret) => { delete ret.passwordHash; delete ret.__v; return ret; } });

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
