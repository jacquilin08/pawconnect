'use strict';
const mongoose = require('mongoose');

const shelterSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true, maxlength: 254 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  address: { type: String, required: true, trim: true, maxlength: 200 },
  city: { type: String, required: true, trim: true, maxlength: 80 },
  state: { type: String, required: true, trim: true, maxlength: 80 },
  postalCode: { type: String, required: true, trim: true, maxlength: 10 },
  // Normalised "name|postal code" so the same shelter cannot be registered twice.
  nameKey: { type: String, required: true, unique: true, select: false },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } });

shelterSchema.statics.makeNameKey = (name, postalCode) =>
  `${name.toLowerCase().replace(/\s+/g, ' ')}|${postalCode.toLowerCase().replace(/\s+/g, '')}`;

module.exports = mongoose.model('Shelter', shelterSchema);
