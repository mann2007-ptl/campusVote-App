const express = require('express');
const router = express.Router();
const {
  createElection,
  getElections,
  joinElectionByPin,
  getElectionById,
  addCandidate,
  registerCandidateNomination,
  updateElectionStatus,
  castVote,
  getTurnout,
  getResults,
  verifyReceipt,
} = require('../controllers/election.controller');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/role');

router.use(auth);

router.post('/', requireRole('admin'), createElection);
router.get('/', getElections);
router.post('/join', joinElectionByPin);
router.get('/verify-receipt/:code', verifyReceipt);
router.post('/nominate-candidate', registerCandidateNomination);

router.get('/:id', getElectionById);
router.post('/:id/candidates', requireRole('admin'), addCandidate);
router.post('/:id/nominate-candidate', registerCandidateNomination);
router.patch('/:id/status', requireRole('admin'), updateElectionStatus);

router.post('/:id/vote', requireRole('voter'), castVote);
router.get('/:id/turnout', getTurnout);
router.get('/:id/results', getResults);

module.exports = router;
