'use strict';
const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  shelter: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true, index: true },
  interest: { type: mongoose.Schema.Types.ObjectId, ref: 'AdoptionInterest', required: true },
  action: { type: String, enum: ['created', 'status_changed', 'note_added'], required: true },
  summary: { type: String, required: true, maxlength: 300 },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  actorName: { type: String, required: true },
}, { timestamps: { createdAt: 'createdAt', updatedAt: false } });

activitySchema.index({ shelter: 1, createdAt: -1 });
activitySchema.set('toJSON', { transform: (_doc, ret) => { delete ret.__v; return ret; } });

module.exports = mongoose.model('Activity', activitySchema);
