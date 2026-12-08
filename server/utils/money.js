const crypto = require('crypto');

/**
 * Convert a decimal Naira amount (e.g. 1250.5) to exact integer kobo (125050)
 * to eliminate IEEE-754 floating-point rounding drift during financial arithmetic.
 */
function toKobo(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

/**
 * Convert integer kobo back to a 2-decimal Number (e.g. 1250.50).
 */
function fromKobo(kobo) {
  return Number((kobo / 100).toFixed(2));
}

/**
 * Generate a 10-digit numeric wallet account number starting with '20'.
 */
function generateAccountNumber() {
  const randomDigits = crypto.randomInt(10000000, 99999999);
  return `20${randomDigits}`;
}

/**
 * Generate an immutable, human-readable transaction reference (e.g. PTX-20261208-A1B2C3D4).
 */
function generateTxReference() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `PTX-${datePart}-${randPart}`;
}

module.exports = {
  toKobo,
  fromKobo,
  generateAccountNumber,
  generateTxReference,
};
