
const generatePin = () => {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; 
  let pin = '';
  for (let i = 0; i < 6; i++) {
    pin += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pin;
};

module.exports = generatePin;
