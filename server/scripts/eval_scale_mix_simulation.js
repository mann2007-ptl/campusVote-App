const crypto = require('crypto');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const Election = require('../src/models/Election');
const Candidate = require('../src/models/Candidate');
const Participation = require('../src/models/Participation');
const Ballot = require('../src/models/Ballot');
const PendingMixBallot = require('../src/models/PendingMixBallot');
const generateReceiptCode = require('../src/utils/generateReceipt');
const {
  sha256Hex,
  computeBallotHash,
  computeMerkleRoot,
  csprngShuffle,
} = require('../src/utils/cryptoV2');

const simulateScaleScenario = async ({ totalVoters, batchSize }) => {
  const adminId = new mongoose.Types.ObjectId();
  const pin = `S${String(totalVoters).padStart(5, '0')}`;
  const genesisHash = sha256Hex(`SCALE-GENESIS:${pin}:${Date.now()}`);

  const election = await Election.create({
    title: `Scale Mix Simulation N=${totalVoters} K=${batchSize}`,
    position: 'President',
    pin,
    startTime: new Date(Date.now() - 60000),
    endTime: new Date(Date.now() + 86400000),
    status: 'open',
    createdBy: adminId,
    genesisHash,
    lastBallotHash: genesisHash,
    merkleRoot: computeMerkleRoot([]),
    ballotSequenceCounter: 0,
    mixBatchSize: batchSize,
  });

  const candIds = [];
  for (let c = 0; c < 4; c++) {
    const cand = await Candidate.create({
      electionId: election._id,
      name: `Candidate ${c + 1}`,
      studentId: `SC-${totalVoters}-${c + 1}`,
      nominationStatus: 'approved',
    });
    candIds.push(cand._id);
  }

  const voterRecords = [];
  const baseSignTime = Date.now();
  const participationDocs = [];

  for (let i = 0; i < totalVoters; i++) {
    const userId = new mongoose.Types.ObjectId();
    const chosenCandidateId = candIds[i % candIds.length];
    const signTime = new Date(baseSignTime + i * 120);
    participationDocs.push({
      electionId: election._id,
      userId,
      createdAt: signTime,
      updatedAt: signTime,
    });
    voterRecords.push({
      signIndex: i,
      userId,
      chosenCandidateId: String(chosenCandidateId),
      signTimeMs: signTime.getTime(),
    });
  }
  await Participation.collection.insertMany(participationDocs);

  const flushLatenciesMs = [];
  const batchTimestamps = [];
  const receiptToVoterIndex = new Map();
  let seq = 0;
  let prevHash = genesisHash;
  const totalEpochs = Math.ceil(totalVoters / batchSize);

  const simStart = performance.now();
  for (let epoch = 0; epoch < totalEpochs; epoch++) {
    const slice = voterRecords.slice(epoch * batchSize, (epoch + 1) * batchSize);
    const pendingDocs = slice.map((v) => {
      const receiptCode = generateReceiptCode();
      const tokenHash = sha256Hex(`TOKEN:${v.userId}:${epoch}`);
      receiptToVoterIndex.set(receiptCode, v.signIndex);
      return {
        electionId: election._id,
        candidateId: new mongoose.Types.ObjectId(v.chosenCandidateId),
        receiptCode,
        inclusionReceiptHash: sha256Hex(`INCLUSION:${receiptCode}:${tokenHash}`),
        epochBucket: String(epoch),
        voterSignIndex: v.signIndex,
      };
    });

    await PendingMixBallot.collection.insertMany(
      pendingDocs.map(({ voterSignIndex, ...rest }) => rest)
    );

    const flushT0 = performance.now();
    const pendingRows = await PendingMixBallot.find({ electionId: election._id }).lean();
    await PendingMixBallot.deleteMany({ _id: { $in: pendingRows.map((p) => p._id) } });

    const shuffled = csprngShuffle(pendingRows);
    const batchTs = new Date(baseSignTime + (epoch + 1) * batchSize * 120 + 500);
    batchTimestamps.push(batchTs.toISOString());

    const ballotDocs = shuffled.map((item) => {
      seq += 1;
      const ballotHash = computeBallotHash({
        electionId: election._id,
        candidateId: item.candidateId,
        inclusionReceiptHash: item.inclusionReceiptHash,
        sequenceIndex: seq,
        prevHash,
      });
      const doc = {
        electionId: election._id,
        candidateId: item.candidateId,
        receiptCode: item.receiptCode,
        sequenceIndex: seq,
        prevHash,
        ballotHash,
        inclusionReceiptHash: item.inclusionReceiptHash,
        protocolVersion: 'v2-blind-chained',
        createdAt: batchTs,
        updatedAt: batchTs,
      };
      prevHash = ballotHash;
      return doc;
    });

    await Ballot.collection.insertMany(ballotDocs);

    const allBallots = await Ballot.find({ electionId: election._id })
      .sort({ sequenceIndex: 1 })
      .select('ballotHash')
      .lean();
    const merkleRoot = computeMerkleRoot(allBallots.map((b) => b.ballotHash));
    await Election.updateOne(
      { _id: election._id },
      { $set: { ballotSequenceCounter: seq, lastBallotHash: prevHash, merkleRoot } }
    );

    flushLatenciesMs.push(Number((performance.now() - flushT0).toFixed(2)));
  }
  const totalRunMs = Number((performance.now() - simStart).toFixed(1));

  const storedBallots = await Ballot.find({ electionId: election._id })
    .sort({ sequenceIndex: 1 })
    .lean();
  const storedElection = await Election.findById(election._id).lean();

  let expectedPrev = genesisHash;
  let chainValid = true;
  for (const b of storedBallots) {
    const recomputed = computeBallotHash({
      electionId: b.electionId,
      candidateId: b.candidateId,
      inclusionReceiptHash: b.inclusionReceiptHash,
      sequenceIndex: b.sequenceIndex,
      prevHash: b.prevHash,
    });
    if (b.ballotHash !== recomputed || b.prevHash !== expectedPrev) {
      chainValid = false;
      break;
    }
    expectedPrev = b.ballotHash;
  }
  const finalMerkle = computeMerkleRoot(storedBallots.map((b) => b.ballotHash));
  const merkleMatches = storedElection.merkleRoot === finalMerkle;

  let exactPositionCandidateMatches = 0;
  for (let i = 0; i < totalVoters; i++) {
    if (String(storedBallots[i].candidateId) === voterRecords[i].chosenCandidateId) {
      exactPositionCandidateMatches += 1;
    }
  }

  let exactVoterBallotMatches = 0;
  for (let i = 0; i < totalVoters; i++) {
    if (receiptToVoterIndex.get(storedBallots[i].receiptCode) === i) {
      exactVoterBallotMatches += 1;
    }
  }

  const avgFlushMs = Number(
    (flushLatenciesMs.reduce((a, b) => a + b, 0) / flushLatenciesMs.length).toFixed(2)
  );
  const maxFlushMs = Math.max(...flushLatenciesMs);
  const uniqueBallotTimestamps = new Set(storedBallots.map((b) => new Date(b.createdAt).toISOString())).size;

  return {
    totalVoters,
    batchSizeK: batchSize,
    totalEpochs,
    uniqueBallotTimestamps,
    intraBatchTimestampSpreadMs: 0,
    theoreticalRandomEpochChancePct: Number(((1 / batchSize) * 100).toFixed(2)),
    measuredExactVoterBallotLinkPct: Number(((exactVoterBallotMatches / totalVoters) * 100).toFixed(2)),
    v1BaselineExactTimeLinkPct: 100,
    candidateCollisionChancePct: Number(((exactPositionCandidateMatches / totalVoters) * 100).toFixed(2)),
    avgEpochFlushMs: avgFlushMs,
    maxEpochFlushMs: maxFlushMs,
    totalSimulationMs: totalRunMs,
    chainValid,
    merkleMatches,
  };
};

const run = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/campusvote_sec_eval_scale';
  await mongoose.connect(uri, { dbName: 'campusvote_sec_eval_scale', serverSelectionTimeoutMS: 8000 });
  await mongoose.connection.dropDatabase();

  try {
    const results = [];
    results.push(await simulateScaleScenario({ totalVoters: 200, batchSize: 25 }));
    results.push(await simulateScaleScenario({ totalVoters: 500, batchSize: 25 }));
    results.push(await simulateScaleScenario({ totalVoters: 1000, batchSize: 50 }));

    console.log('\n=== CAMPUSVOTE v2.1 LARGE-SCALE MIX-BATCH SIMULATION (N=200..1000) ===');
    console.log(JSON.stringify({
      sandboxStatement: 'Executed against isolated sandbox DB campusvote_sec_eval_scale with synthetic voter IDs and zero real biometric data.',
      scenarios: results,
    }, null, 2));
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
