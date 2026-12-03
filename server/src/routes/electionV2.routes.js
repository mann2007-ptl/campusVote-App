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
  flushMixBatchV2,
  verifyAuditChainV2,
  getPublicReceiptsV2,
  getMerkleInclusionProofV2,
  reviewCandidateNominationV2,
  submitGrievanceV2,
  listGrievancesV2,
  resolveGrievanceV2,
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
router.post('/:id/governance/approve', auth, requireRole('admin', 'observer'), approveGovernanceActionV2);
router.patch('/:id/candidates/:candidateId/review', auth, requireRole('admin'), reviewCandidateNominationV2);

router.post('/:id/grievances', auth, submitGrievanceV2);
router.get('/:id/grievances', auth, listGrievancesV2);
router.patch('/:id/grievances/:grievanceId', auth, requireRole('admin', 'observer'), resolveGrievanceV2);

router.get('/:id/blind-nonce', auth, requireRole('voter'), issueBlindSignNonceV2);
router.post('/:id/blind-sign', auth, requireRole('voter'), blindSignLimiter, signBlindTokenV2);

const stripAnonClientTelemetry = (req, res, next) => {
  delete req.headers['x-forwarded-for'];
  delete req.headers['x-real-ip'];
  delete req.headers['forwarded'];
  next();
};

router.get('/:id/cast-nonce', stripAnonClientTelemetry, issueCastNonceV2);
router.post('/:id/anonymous-cast', stripAnonClientTelemetry, anonymousCastLimiter, anonymousCastVoteV2);
router.post('/:id/flush-mix', auth, requireRole('admin', 'observer'), flushMixBatchV2);

module.exports = router;
