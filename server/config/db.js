'use strict';
const mongoose = require('mongoose');
const Shelter = require('../models/Shelter');
const User = require('../models/User');
const PasswordReset = require('../models/PasswordReset');
const Invitation = require('../models/Invitation');

mongoose.set('sanitizeFilter', true); // treats $-operators in user input as literal values

async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([Shelter, User, PasswordReset, Invitation].map((m) => m.init())); // build unique indexes
  return mongoose.connection;
}

module.exports = { connectDb, mongoose };
