const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const {
  registerV2,
  loginV2,
  refreshTokenV2,
  getMeV2,
  enrollDeviceKeyV2,
  issueDeviceChallengeV2,
  revokeSessionsV2,
} = require('../controllers/authV2.controller');

const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 15,
  keyPrefix: 'v2-auth',
  message: 'Rate limit exceeded for authentication endpoints. Please wait a minute before trying again.',
});

router.post('/register', authRateLimiter, registerV2);
router.post('/login', authRateLimiter, loginV2);
router.post('/refresh', authRateLimiter, refreshTokenV2);
router.get('/me', auth, getMeV2);
router.post('/enroll-device-key', auth, enrollDeviceKeyV2);
router.get('/challenge', auth, issueDeviceChallengeV2);
router.post('/logout-all', auth, revokeSessionsV2);

module.exports = router;
