'use strict';
const bcrypt = require('bcrypt');
const User = require('../models/User');
const Invitation = require('../models/Invitation');
const config = require('../config');
const { AppError } = require('../utils/errors');
const { validate } = require('../utils/validators');
const { generateToken, hashToken } = require('../utils/tokens');
const email = require('../services/emailService');

const BAD_INVITE = 'This invitation code is invalid, expired or already used.';

// Shelter admins only. The token is emailed to the invitee and never returned in the response.
exports.createInvitation = async (req, res) => {
  const { values, errors, ok } = validate(req.body, { email: { type: 'email', label: "the invitee's email" } });
  if (!ok) throw new AppError(422, 'Check the highlighted fields and try again.', errors);
  if (await User.exists({ email: values.email })) throw new AppError(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' });

  await Invitation.deleteMany({ shelter: req.user.shelter._id, email: values.email, used: false });
  const token = generateToken(24);
  const expiresAt = new Date(Date.now() + config.inviteDays * 86400000);
  await Invitation.create({ shelter: req.user.shelter._id, email: values.email, tokenHash: hashToken(token), expiresAt, invitedBy: req.user._id });
  try {
    await email.sendInvitation(values.email, req.user.shelter.name, req.user.fullName, token);
  } catch (err) {
    await Invitation.deleteOne({ tokenHash: hashToken(token) });
    if (!config.isTest) console.error('[invitation] email failed:', err.message);
    throw new AppError(502, 'The invitation could not be emailed. Check the email settings and try again.');
  }
  res.status(201).json({ message: `Invitation sent to ${values.email}.`, expiresAt });
};

// Public. Shelter and role come from the invitation on the server; any shelter/role sent by the client is ignored.
exports.registerStaff = async (req, res) => {
  const { values: v, errors, ok } = validate(req.body, {
    invitationToken: { type: 'token', message: BAD_INVITE },
    fullName: { type: 'text', label: 'your full name', max: 80 },
    email: { type: 'email', label: 'your work email' },
    phone: { type: 'phone' },
    password: { type: 'newPassword' },
    confirmPassword: { confirm: 'password' },
  });
  if (!ok) {
    if (errors.invitationToken && Object.keys(errors).length === 1) throw new AppError(400, BAD_INVITE, { invitationToken: BAD_INVITE });
    throw new AppError(422, 'Check the highlighted fields and try again.', errors);
  }
  const tokenHash = hashToken(v.invitationToken);
const invite = await Invitation.findOne({
  tokenHash,
  used: false
})
.where('expiresAt')
.gt(new Date())
.populate('shelter', 'status');
  if (!invite || invite.email !== v.email || !invite.shelter || invite.shelter.status !== 'active') {
    throw new AppError(400, BAD_INVITE, { invitationToken: BAD_INVITE });
  }
  if (await User.exists({ email: v.email })) throw new AppError(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' });

  // Claim atomically so two simultaneous sign-ups cannot use the same invitation.
  const claimed = await Invitation.findOneAndUpdate({ _id: invite._id, used: false }, { used: true, usedAt: new Date() });
  if (!claimed) throw new AppError(400, BAD_INVITE, { invitationToken: BAD_INVITE });
  try {
    const passwordHash = await bcrypt.hash(v.password, config.bcryptRounds);
    await User.create({ fullName: v.fullName, email: v.email, phone: v.phone, passwordHash, role: invite.role, shelter: invite.shelter._id, status: 'active' });
  } catch (err) {
    await Invitation.updateOne({ _id: invite._id }, { used: false, $unset: { usedAt: 1 } }); // release it
    if (err && err.code === 11000) throw new AppError(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' });
    throw err;
  }
  res.status(201).json({ message: 'Account created. You can now sign in.', status: 'active' });
};
