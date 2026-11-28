const crypto = require('crypto');


const generateReceiptCode = () => {
  const segment1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const segment2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CV-${segment1}-${segment2}`;
};

module.exports = generateReceiptCode;
