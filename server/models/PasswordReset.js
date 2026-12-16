'use strict';
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true }, // only the hash is stored
  expiresAt: { type: Date, required: true, index: { expires: 0 } }, // TTL: Mongo removes it after expiry
  used: { type: Boolean, default: false },
}, { timestamps: { createdAt: 'createdAt', updatedAt: false } });

module.exports = mongoose.model('PasswordReset', schema);
