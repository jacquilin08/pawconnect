'use strict';
const bcrypt = require('bcrypt');
const Shelter = require('../models/Shelter');
const User = require('../models/User');
const config = require('../config');
const { AppError } = require('../utils/errors');
const { validate } = require('../utils/validators');

const DUP_EMAIL = 'An account with this email already exists.';

exports.registerShelter = async (req, res) => {
  const { values: v, errors, ok } = validate(req.body, {
    shelterName: { type: 'text', label: 'the shelter name', max: 120 },
    shelterEmail: { type: 'email', label: 'the shelter email' },
    shelterPhone: { type: 'phone' },
    address: { type: 'text', label: 'the shelter address', min: 5, max: 200 },
    city: { type: 'text', label: 'the city', max: 80 },
    state: { type: 'text', label: 'the state', max: 80 },
    postalCode: { type: 'postal' },
    adminName: { type: 'text', label: 'the administrator name', max: 80 },
    adminEmail: { type: 'email', label: 'the administrator email' },
    adminPhone: { type: 'phone' },
    password: { type: 'newPassword' },
    confirmPassword: { confirm: 'password' },
  });
  if (!ok) throw new AppError(422, 'Check the highlighted fields and try again.', errors);

  const nameKey = Shelter.makeNameKey(v.shelterName, v.postalCode);
  const [dupShelter, dupName, dupUser] = await Promise.all([
    Shelter.exists({ email: v.shelterEmail }), Shelter.exists({ nameKey }), User.exists({ email: v.adminEmail }),
  ]);
  const dup = {};
  if (dupShelter) dup.shelterEmail = 'A shelter with this email is already registered.';
  if (dupName) dup.shelterName = 'A shelter with this name and postal code is already registered.';
  if (dupUser) dup.adminEmail = DUP_EMAIL;
  if (Object.keys(dup).length) throw new AppError(409, 'This shelter or administrator is already registered.', dup);

  const passwordHash = await bcrypt.hash(v.password, config.bcryptRounds);
  // Standalone MongoDB has no transactions, so a failed admin insert deletes the shelter (rollback).
  const shelter = await Shelter.create({
    name: v.shelterName, email: v.shelterEmail, phone: v.shelterPhone, address: v.address,
    city: v.city, state: v.state, postalCode: v.postalCode, nameKey,
  });
  try {
    await User.create({ fullName: v.adminName, email: v.adminEmail, phone: v.adminPhone, passwordHash, role: 'shelter_admin', shelter: shelter._id, status: 'active' });
  } catch (err) {
    await Shelter.deleteOne({ _id: shelter._id });
    if (err && err.code === 11000) throw new AppError(409, 'This administrator is already registered.', { adminEmail: DUP_EMAIL });
    throw err;
  }
  res.status(201).json({ message: 'Shelter registered. You can now sign in.' });
};
