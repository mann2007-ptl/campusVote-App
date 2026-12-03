const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/role');
const { createRateLimiter } = require('../middleware/rateLimit');
const {
  createElectionV2,
  joinElectionByPinV2,
  getElectionCryptoParamsV2,
  requestGovernanceActionV2,
  approveGovernanceActionV2,
  issueBlindSignNonceV2,
  issueCastNonceV2,
  signBlindTokenV2,
  anonymousCastVoteV2,
  verifyAuditChainV2,
  getPublicReceiptsV2,
  getMerkleInclusionProofV2,
} = require('../controllers/electionV2.controller');

const pinJoinLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  keyPrefix: 'v2-pin-join',
  message: 'Too many PIN lookup attempts. Rate-limited for 60 seconds.',
});

const blindSignLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 8,
  keyPrefix: 'v2-blind-sign',
  message: 'Too many blind-token requests.',
});

const anonymousCastLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 15,
  keyPrefix: 'v2-anon-cast',
  message: 'Too many anonymous ballot submissions from this IP.',
});

router.post('/', auth, requireRole('admin'), createElectionV2);
router.post('/join', auth, pinJoinLimiter, joinElectionByPinV2);

router.get('/:id/crypto-params', getElectionCryptoParamsV2);
router.get('/:id/audit-chain', verifyAuditChainV2);
router.get('/:id/public-receipts', getPublicReceiptsV2);
router.get('/:id/merkle-proof/:receiptHash', getMerkleInclusionProofV2);

router.post('/:id/governance/request-action', auth, requireRole('admin'), requestGovernanceActionV2);
router.post('/:id/governance/approve', auth, requireRole('admin'), approveGovernanceActionV2);

router.get('/:id/blind-nonce', auth, requireRole('voter'), issueBlindSignNonceV2);
router.post('/:id/blind-sign', auth, requireRole('voter'), blindSignLimiter, signBlindTokenV2);

router.get('/:id/cast-nonce', issueCastNonceV2);
router.post('/:id/anonymous-cast', anonymousCastLimiter, anonymousCastVoteV2);

module.exports = router;
