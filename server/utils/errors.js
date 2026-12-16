'use strict';
class AppError extends Error {
  constructor(status, message, errors = {}, code) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.code = code;
  }
}
module.exports = { AppError, asyncHandler: (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next) };
