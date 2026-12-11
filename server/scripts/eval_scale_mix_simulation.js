const crypto = require('crypto');
const fs = require('fs');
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
  buildMerkleProof,
  csprngShuffle,
} = require('../src/utils/cryptoV2');

const mean = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);

const stdDev = (arr) => {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  const variance = arr.reduce((sum, x) => sum + (x - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
};

const pickSkewedCandidateIndex = () => {
  const r = crypto.randomInt(0, 100);
  if (r < 60) return 0;
  if (r < 85) return 1;
  if (r < 95) return 2;
  return 3;
};

const sampleBurstyGapMs = () => {
  const u = Math.max(0.0001, (crypto.randomInt(1, 10000)) / 10000);
  const isRushHour = crypto.randomInt(0, 100) < 70;
  const lambda = isRushHour ? 1 / 45 : 1 / 320;
  return Math.max(5, Math.round(-Math.log(u) / lambda));
};

const verifyProofLocally = (leafHash, proof, expectedRoot) => {
  let current = String(leafHash).toUpperCase();
  for (const step of proof) {
    const sibling = String(step.hash).toUpperCase();
    current = step.position === 'left'
      ? sha256Hex(`${sibling}:${current}`)
      : sha256Hex(`${current}:${sibling}`);
  }
  return current === String(expectedRoot).toUpperCase();
};

const runSingleTrial = async ({ totalVoters, batchSize, trialIdx }) => {
  const adminId = new mongoose.Types.ObjectId();
  const pin = `T${String(trialIdx).padStart(2, '0')}${String(totalVoters).slice(-2)}${String(batchSize).slice(-1)}`;
  const genesisHash = sha256Hex(`SCALE-GENESIS:${pin}:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`);

  const election = await Election.create({
    title: `Scale Sim N=${totalVoters} K=${batchSize} T=${trialIdx}`,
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
      studentId: `SC-${totalVoters}-${batchSize}-${trialIdx}-${c + 1}`,
      nominationStatus: 'approved',
    });
    candIds.push(cand._id);
  }

  const voterRecords = [];
  let cursorTimeMs = Date.now();
  const participationDocs = [];

  for (let i = 0; i < totalVoters; i++) {
    const userId = new mongoose.Types.ObjectId();
    const chosenCandidateId = candIds[pickSkewedCandidateIndex()];
    cursorTimeMs += sampleBurstyGapMs();
    const signTime = new Date(cursorTimeMs);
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
      signTimeMs: cursorTimeMs,
    });
  }
  await Participation.collection.insertMany(participationDocs);

  const flushLatenciesMs = [];
  const receiptToVoterIndex = new Map();
  let seq = 0;
  let prevHash = genesisHash;
  const totalEpochs = Math.ceil(totalVoters / batchSize);

  for (let epoch = 0; epoch < totalEpochs; epoch++) {
    const slice = voterRecords.slice(epoch * batchSize, (epoch + 1) * batchSize);
    const pendingDocs = slice.map((v) => {
      const receiptCode = generateReceiptCode();
      const tokenHash = sha256Hex(`TOKEN:${v.userId}:${epoch}:${trialIdx}`);
      receiptToVoterIndex.set(receiptCode, v.signIndex);
      return {
        electionId: election._id,
        candidateId: new mongoose.Types.ObjectId(v.chosenCandidateId),
        receiptCode,
        inclusionReceiptHash: sha256Hex(`INCLUSION:${receiptCode}:${tokenHash}`),
        epochBucket: String(epoch),
      };
    });

    await PendingMixBallot.collection.insertMany(pendingDocs);

    const flushT0 = performance.now();
    const pendingRows = await PendingMixBallot.find({ electionId: election._id }).lean();
    await PendingMixBallot.deleteMany({ _id: { $in: pendingRows.map((p) => p._id) } });

    const shuffled = csprngShuffle(pendingRows);
    const lastSignMs = slice[slice.length - 1].signTimeMs;
    const batchTs = new Date(lastSignMs + 1200);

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

  const auditT0 = performance.now();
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
  const allLeafHashes = storedBallots.map((b) => b.ballotHash);
  const finalMerkle = computeMerkleRoot(allLeafHashes);
  const merkleMatches = storedElection.merkleRoot === finalMerkle;
  const fullAuditMs = Number((performance.now() - auditT0).toFixed(2));

  const proofT0 = performance.now();
  const sampleIdx = Math.floor(totalVoters / 2);
  const proof = buildMerkleProof(allLeafHashes, sampleIdx);
  const proofValid = verifyProofLocally(allLeafHashes[sampleIdx], proof, finalMerkle);
  const proofMs = Number((performance.now() - proofT0).toFixed(2));

  let exactVoterMatches = 0;
  let candidateMatch = 0;
  for (let i = 0; i < totalVoters; i++) {
    if (receiptToVoterIndex.get(storedBallots[i].receiptCode) === i) {
      exactVoterMatches += 1;
    }
    if (String(storedBallots[i].candidateId) === voterRecords[i].chosenCandidateId) {
      candidateMatch += 1;
    }
  }

  await Promise.all([
    Ballot.deleteMany({ electionId: election._id }),
    Participation.deleteMany({ electionId: election._id }),
    Candidate.deleteMany({ electionId: election._id }),
    Election.deleteOne({ _id: election._id }),
  ]);

  return {
    exactVoterBallotLinkPct: (exactVoterMatches / totalVoters) * 100,
    skewedCandidateCollisionPct: (candidateMatch / totalVoters) * 100,
    avgFlushMs: mean(flushLatenciesMs),
    fullAuditMs,
    proofDepth: proof.length,
    proofMs,
    proofValid,
    chainValid,
    merkleMatches,
    totalEpochs,
  };
};

const runSweepBatch = async ({ totalVoters, batchSize, trials }) => {
  const linkRates = [];
  const candCollisions = [];
  const flushTimes = [];
  const auditTimes = [];
  const proofTimes = [];
  let proofDepth = 0;
  let allValid = true;
  let epochs = 0;

  for (let t = 1; t <= trials; t++) {
    const r = await runSingleTrial({ totalVoters, batchSize, trialIdx: t });
    linkRates.push(r.exactVoterBallotLinkPct);
    candCollisions.push(r.skewedCandidateCollisionPct);
    flushTimes.push(r.avgFlushMs);
    auditTimes.push(r.fullAuditMs);
    proofTimes.push(r.proofMs);
    proofDepth = r.proofDepth;
    epochs = r.totalEpochs;
    if (!r.chainValid || !r.merkleMatches || !r.proofValid) allValid = false;
  }

  return {
    totalVoters,
    batchSizeK: batchSize,
    trials,
    epochsPerElection: epochs,
    theoreticalLinkPct: Number(((1 / batchSize) * 100).toFixed(2)),
    linkRateMeanPct: Number(mean(linkRates).toFixed(2)),
    linkRateStdPct: Number(stdDev(linkRates).toFixed(2)),
    skewedCandCollisionMeanPct: Number(mean(candCollisions).toFixed(2)),
    avgFlushMeanMs: Number(mean(flushTimes).toFixed(2)),
    avgFlushStdMs: Number(stdDev(flushTimes).toFixed(2)),
    fullAuditMeanMs: Number(mean(auditTimes).toFixed(2)),
    merkleProofDepth: proofDepth,
    merkleProofVerifyMeanMs: Number(mean(proofTimes).toFixed(2)),
    allChainsAndProofsValid: allValid,
  };
};

const run = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/campusvote_sec_eval_scale';
  await mongoose.connect(uri, { dbName: 'campusvote_sec_eval_scale', serverSelectionTimeoutMS: 8000 });
  await mongoose.connection.dropDatabase();

  try {
    const trials = 5;
    const kSweep = [];
    for (const k of [5, 10, 25, 50, 100]) {
      kSweep.push(await runSweepBatch({ totalVoters: 500, batchSize: k, trials }));
    }

    const nScaling = [];
    nScaling.push(await runSweepBatch({ totalVoters: 200, batchSize: 25, trials }));
    nScaling.push(await runSweepBatch({ totalVoters: 500, batchSize: 25, trials }));
    nScaling.push(await runSweepBatch({ totalVoters: 1000, batchSize: 50, trials }));
    nScaling.push(await runSweepBatch({ totalVoters: 510, batchSize: 25, trials: 5 }));

    const output = {
      sandboxStatement: 'Executed strictly on isolated sandbox DB campusvote_sec_eval_scale with bursty exponential arrivals, 60/25/10/5 skewed vote distributions, and zero real biometric data.',
      trialsPerConfig: trials,
      batchSizeSweepAtN500: kSweep,
      voterAndMerkleScaling: nScaling,
    };

    const outPath = path.join(__dirname, '..', '..', 'docs', 'scale_simulation_results.json');
    fs.writeFileSync(outPath, JSON.stringify(output, null, 2));

    console.log('\n=== CAMPUSVOTE v2.1 MULTI-TRIAL BURSTY MIX-BATCH & MERKLE SCALING ===');
    console.log(JSON.stringify(output, null, 2));
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
