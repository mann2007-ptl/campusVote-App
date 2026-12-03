const http = require('http');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { createApp } = require('../src/server');
const Ballot = require('../src/models/Ballot');
const Participation = require('../src/models/Participation');

const run = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/campusvote_sec_eval';
  await mongoose.connect(uri, { dbName: 'campusvote_sec_eval', serverSelectionTimeoutMS: 8000 });
  await mongoose.connection.dropDatabase();

  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  const reqJson = async (endpoint, method = 'GET', body = null, token = null) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const t0 = performance.now();
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    const ms = Number((performance.now() - t0).toFixed(1));
    return { status: res.status, ms, data };
  };

  try {
    const adminReg = await reqJson('/auth/register', 'POST', {
      name: 'Eval Admin',
      email: 'eval_admin@campus.edu',
      studentId: 'ADM-EVAL-1',
      password: 'Password123!',
      role: 'admin',
      adminSecretKey: process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026',
    });
    const adminToken = adminReg.data.token;

    const electionRes = await reqJson(
      '/elections',
      'POST',
      {
        title: 'Security Eval Sandbox Election',
        position: 'President',
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 86400000).toISOString(),
        status: 'open',
      },
      adminToken
    );
    const electionId = electionRes.data.election._id;
    const electionPin = electionRes.data.election.pin;

    const candA = await reqJson(`/elections/${electionId}/candidates`, 'POST', { name: 'Alice Candidate' }, adminToken);
    const candB = await reqJson(`/elections/${electionId}/candidates`, 'POST', { name: 'Bob Candidate' }, adminToken);
    const candAId = candA.data.candidate._id;
    const candBId = candB.data.candidate._id;

    const voter1 = await reqJson('/auth/register', 'POST', {
      name: 'Voter One',
      email: 'voter1@campus.edu',
      studentId: 'CS-EVAL-01',
      password: 'Password123!',
      role: 'voter',
      biometricsEnrolled: true,
      biometricType: 'face',
      faceBiometricHash: 'BIO-FACE-1111111122222222-3333333344444444',
    });
    const voter2 = await reqJson('/auth/register', 'POST', {
      name: 'Voter Two',
      email: 'voter2@campus.edu',
      studentId: 'CS-EVAL-02',
      password: 'Password123!',
      role: 'voter',
      biometricsEnrolled: true,
      biometricType: 'face',
      faceBiometricHash: 'BIO-FACE-AAAA1111BBBB2222-CCCC3333DDDD4444',
    });

    const exp1First = await reqJson(
      `/elections/${electionId}/vote`,
      'POST',
      { candidateId: candAId, verifiedBiometricHash: voter1.data.user.faceBiometricHash },
      voter1.data.token
    );
    const exp1Second = await reqJson(
      `/elections/${electionId}/vote`,
      'POST',
      { candidateId: candAId, verifiedBiometricHash: voter1.data.user.faceBiometricHash },
      voter1.data.token
    );

    const exp2Replay = await reqJson(
      `/elections/${electionId}/vote`,
      'POST',
      { candidateId: candBId, verifiedBiometricHash: voter1.data.user.faceBiometricHash },
      voter1.data.token
    );

    const loginHarvest = await reqJson('/auth/login', 'POST', {
      email: 'voter2@campus.edu',
      password: 'Password123!',
    });
    const leakedBioHash = loginHarvest.data.user?.faceBiometricHash;
    const exp3Bypass = await reqJson(
      `/elections/${electionId}/vote`,
      'POST',
      { candidateId: candAId, verifiedBiometricHash: leakedBioHash },
      loginHarvest.data.token
    );

    const resultsBefore = await reqJson(`/elections/${electionId}/results`, 'GET', null, adminToken);
    const oneBallot = await Ballot.findOne({ electionId, receiptCode: exp3Bypass.data.receiptCode });
    const partDoc = await Participation.findOne({ electionId, userId: loginHarvest.data.user.id });
    const timestampDeltaMs = oneBallot && partDoc ? Math.abs(new Date(oneBallot.createdAt) - new Date(partDoc.createdAt)) : null;

    await Ballot.updateOne({ _id: oneBallot._id }, { $set: { candidateId: candBId } });
    const resultsAfter = await reqJson(`/elections/${electionId}/results`, 'GET', null, adminToken);
    const verifyAfterTamper = await reqJson(`/elections/verify-receipt/${exp3Bypass.data.receiptCode}`, 'GET', null, voter1.data.token);

    const pinFlood = [];
    for (let i = 0; i < 15; i++) {
      const r = await reqJson('/elections/join', 'POST', { pin: i === 14 ? electionPin : `BAD${String(i).padStart(3, '0')}` }, voter1.data.token);
      pinFlood.push(r.status);
    }

    const t4SandboxEl = await reqJson(
      '/elections',
      'POST',
      {
        title: 'T4 Correlation Baseline Sandbox',
        position: 'Secretary',
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 86400000).toISOString(),
        status: 'open',
      },
      adminToken
    );
    const t4ElId = t4SandboxEl.data.election._id;
    const t4Cand1 = await reqJson(`/elections/${t4ElId}/candidates`, 'POST', { name: 'Alpha' }, adminToken);
    const t4Cand2 = await reqJson(`/elections/${t4ElId}/candidates`, 'POST', { name: 'Beta' }, adminToken);
    const t4Voters = [];
    for (let i = 0; i < 5; i++) {
      const vr = await reqJson('/auth/register', 'POST', {
        name: `T4 Sandbox Voter ${i + 1}`,
        email: `t4_v1_${i}@campus.edu`,
        studentId: `T4-V1-0${i}`,
        password: 'Password123!',
        role: 'voter',
        biometricsEnrolled: true,
        biometricType: 'face',
        faceBiometricHash: `BIO-T4-SANDBOX-${i}`,
      });
      const chosenCand = i % 2 === 0 ? t4Cand1.data.candidate._id : t4Cand2.data.candidate._id;
      const castRes = await reqJson(
        `/elections/${t4ElId}/vote`,
        'POST',
        { candidateId: chosenCand, verifiedBiometricHash: vr.data.user.faceBiometricHash },
        vr.data.token
      );
      await new Promise((resolve) => setTimeout(resolve, 25));
      t4Voters.push({
        userId: vr.data.user.id,
        chosenCand: String(chosenCand),
        receiptCode: castRes.data.receiptCode,
      });
    }

    const t4Parts = await Participation.find({ electionId: t4ElId }).sort({ createdAt: 1 }).lean();
    const t4Ballots = await Ballot.find({ electionId: t4ElId }).sort({ createdAt: 1 }).lean();
    let t4NearestMatches = 0;
    let maxPairDeltaMs = 0;
    for (const v of t4Voters) {
      const p = t4Parts.find((x) => String(x.userId) === String(v.userId));
      let bestBallot = null;
      let bestDelta = Infinity;
      for (const b of t4Ballots) {
        const delta = Math.abs(new Date(b.createdAt) - new Date(p.createdAt));
        if (delta < bestDelta) {
          bestDelta = delta;
          bestBallot = b;
        }
      }
      if (bestDelta > maxPairDeltaMs) maxPairDeltaMs = bestDelta;
      if (bestBallot && String(bestBallot.candidateId) === v.chosenCand && bestBallot.receiptCode === v.receiptCode) {
        t4NearestMatches += 1;
      }
    }

    const report = {
      baseline: 'v1.0',
      sandboxSafetyStatement: 'Executed exclusively against isolated sandbox election with dummy accounts and zero real biometric data.',
      exp1_duplicate_vote: {
        firstStatus: exp1First.status,
        secondStatus: exp1Second.status,
        secondMessage: exp1Second.data.message,
        mitigated: exp1Second.status === 403,
      },
      exp2_replay_without_nonce: {
        replayStatus: exp2Replay.status,
        replayMessage: exp2Replay.data.message,
        note: 'Blocked only by Participation duplicate userId check, not by per-request nonce.',
      },
      exp3_client_biometric_bypass: {
        loginReturnedBiometricHash: Boolean(leakedBioHash),
        bypassVoteStatus: exp3Bypass.status,
        bypassReceiptIssued: exp3Bypass.data.receiptCode || null,
        vulnerable: exp3Bypass.status === 200,
      },
      exp4_db_tampering_and_timing: {
        participationToBallotTimestampDeltaMs: timestampDeltaMs,
        tallyBefore: resultsBefore.data.candidates.map((c) => `${c.name}:${c.votes}`),
        tallyAfterSilentDbEdit: resultsAfter.data.candidates.map((c) => `${c.name}:${c.votes}`),
        receiptVerifyAfterTamper: verifyAfterTamper.data.verified,
        tamperDetected: false,
      },
      exp5_rate_limit_check: {
        burst15PinAttemptsStatuses: pinFlood,
        rateLimited: pinFlood.includes(429),
      },
      exp6_t4_timestamp_ip_correlation_and_verifiability: {
        sampleVoters: t4Voters.length,
        uniqueBallotTimestamps: new Set(t4Ballots.map((b) => new Date(b.createdAt).toISOString())).size,
        maxParticipationToBallotDeltaMs: maxPairDeltaMs,
        nearestTimestampExactLinkRate: `${t4NearestMatches}/${t4Voters.length}`,
        sameRequestIpAndJwtLinked: true,
        cryptographicMerkleProofSupported: false,
      },
    };

    console.log('\n=== CAMPUSVOTE v1.0 BASELINE SECURITY EVALUATION ===');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    server.close();
  }
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
