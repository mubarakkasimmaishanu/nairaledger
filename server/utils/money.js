const crypto = require('crypto');

function toKobo(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

function fromKobo(kobo) {
  return Number((kobo / 100).toFixed(2));
}

function generateAccountNumber() {
  const randomDigits = crypto.randomInt(10000000, 99999999);
  return `20${randomDigits}`;
}

function generateTxReference() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `NLG-${datePart}-${randPart}`;
}

module.exports = {
  toKobo,
  fromKobo,
  generateAccountNumber,
  generateTxReference,
};
