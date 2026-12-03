const http = require('http');
const crypto = require('crypto');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { createApp } = require('../src/server');
const { clearRateLimiterBuckets } = require('../src/middleware/rateLimit');
const {
  bigIntToHex,
  hexToBigInt,
  modPow,
  modInverse,
  gcdBigInt,
  fullDomainHash,
  computeBallotHash,
  computeMerkleRoot,
  verifyObserverWitnessBulletin,
} = require('../src/utils/cryptoV2');
const Ballot = require('../src/models/Ballot');
const Election = require('../src/models/Election');
const Participation = require('../src/models/Participation');

const run = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/campusvote_sec_eval_v2';
  await mongoose.connect(uri, { dbName: 'campusvote_sec_eval_v2', serverSelectionTimeoutMS: 8000 });
  await mongoose.connection.dropDatabase();
  clearRateLimiterBuckets();

  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseV1 = `http://127.0.0.1:${port}/api`;
  const baseV2 = `http://127.0.0.1:${port}/api/v2`;

  const reqJson = async (base, endpoint, method = 'GET', body = null, token = null, extraHeaders = {}) => {
    const headers = { 'Content-Type': 'application/json', ...extraHeaders };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${base}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  try {
    const admin1Keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const admin2Keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const voter1Keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const voter2Keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

    const adminKey = process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026';

    const dpdpReject = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'No Consent Voter',
      email: 'noconsent@campus.edu',
      studentId: 'CS-NC-01',
      password: 'Password123!',
      dpdpConsentGiven: false,
    });

    const a1 = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Commissioner One',
      email: 'comm1@campus.edu',
      studentId: 'ADM-V2-01',
      password: 'Password123!',
      role: 'admin',
      adminSecretKey: adminKey,
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'hardware-keystore',
      devicePublicKey: admin1Keys.publicKey.export({ type: 'spki', format: 'pem' }),
    });

    const a2 = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Commissioner Two',
      email: 'comm2@campus.edu',
      studentId: 'ADM-V2-02',
      password: 'Password123!',
      role: 'admin',
      adminSecretKey: adminKey,
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'hardware-keystore',
      devicePublicKey: admin2Keys.publicKey.export({ type: 'spki', format: 'pem' }),
    });

    const v1 = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Voter One V2',
      email: 'voter1v2@campus.edu',
      studentId: 'CS-V2-01',
      password: 'Password123!',
      role: 'voter',
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'hardware-keystore',
      devicePublicKey: voter1Keys.publicKey.export({ type: 'spki', format: 'pem' }),
    });

    const v2 = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Voter Two V2 (Software Fallback)',
      email: 'voter2v2@campus.edu',
      studentId: 'CS-V2-02',
      password: 'Password123!',
      role: 'voter',
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'software-fallback',
      devicePublicKey: voter2Keys.publicKey.export({ type: 'spki', format: 'pem' }),
    });

    const elRes = await reqJson(
      baseV2,
      '/elections',
      'POST',
      {
        title: 'Hardened Research Election V2',
        position: 'President',
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 86400000).toISOString(),
        status: 'nomination',
        requiredApprovals: 2,
      },
      a1.data.accessToken
    );
    const electionId = elRes.data.election._id;
    const electionPin = elRes.data.election.pin;

    const candA = await reqJson(baseV1, `/elections/${electionId}/candidates`, 'POST', { name: 'Alice Candidate' }, a1.data.accessToken);
    const candB = await reqJson(baseV1, `/elections/${electionId}/candidates`, 'POST', { name: 'Bob Candidate' }, a1.data.accessToken);
    const candAId = candA.data.candidate._id;
    const candBId = candB.data.candidate._id;

    const govProp = await reqJson(baseV2, `/elections/${electionId}/governance/request-action`, 'POST', { targetStatus: 'open' }, a1.data.accessToken);
    const govSelfApprove = await reqJson(baseV2, `/elections/${electionId}/governance/approve`, 'POST', {}, a1.data.accessToken);
    const govCoApprove = await reqJson(baseV2, `/elections/${electionId}/governance/approve`, 'POST', {}, a2.data.accessToken);

    const cryptoParams = await reqJson(baseV2, `/elections/${electionId}/crypto-params`, 'GET');
    const n = hexToBigInt(cryptoParams.data.blindRsaPublic.nHex);
    const e = hexToBigInt(cryptoParams.data.blindRsaPublic.eHex);

    const blindVoterToken = async (voterToken, voterPrivateKey, candidateId) => {
      const nonceRes = await reqJson(baseV2, `/elections/${electionId}/blind-nonce`, 'GET', null, voterToken);
      const nonce = nonceRes.data.nonce;

      const tokenMessage = `CV-BLIND-MSG-${crypto.randomBytes(24).toString('hex').toUpperCase()}`;
      const h = fullDomainHash(tokenMessage, cryptoParams.data.blindRsaPublic.nHex);
      let r = 0n;
      do {
        r = BigInt('0x' + crypto.randomBytes(64).toString('hex')) % n;
      } while (r <= 2n || gcdBigInt(r, n) !== 1n);

      const mPrime = (h * modPow(r, e, n)) % n;
      const blindedMessageHex = bigIntToHex(mPrime);

      const signer = crypto.createSign('SHA256');
      signer.update(`${nonce}:${electionId}:${blindedMessageHex}`);
      signer.end();
      const deviceSignature = signer.sign(voterPrivateKey, 'base64');

      const signRes = await reqJson(
        baseV2,
        `/elections/${electionId}/blind-sign`,
        'POST',
        { blindedMessageHex, nonce, deviceSignature },
        voterToken
      );
      if (signRes.status !== 200) {
        return { step: 'blind-sign', signRes };
      }

      const sPrime = hexToBigInt(signRes.data.blindSignatureHex);
      const rInv = modInverse(r, n);
      const unblindedSig = (sPrime * rInv) % n;
      const unblindedSignatureHex = bigIntToHex(unblindedSig);

      const castNonceRes = await reqJson(baseV2, `/elections/${electionId}/cast-nonce`, 'GET', null, null);
      const castNonce = castNonceRes.data.castNonce;

      const castRes = await reqJson(
        baseV2,
        `/elections/${electionId}/anonymous-cast`,
        'POST',
        { candidateId, tokenMessage, unblindedSignatureHex, castNonce },
        null
      );

      return { step: 'anonymous-cast', signRes, castRes, tokenMessage, unblindedSignatureHex, castNonce };
    };

    const vote1 = await blindVoterToken(v1.data.accessToken, voter1Keys.privateKey, candAId);
    const vote2 = await blindVoterToken(v2.data.accessToken, voter2Keys.privateKey, candAId);

    const dupTokenNonce = await reqJson(baseV2, `/elections/${electionId}/blind-nonce`, 'GET', null, v1.data.accessToken);
    const fakeBlindHex = bigIntToHex(123456789n);
    const dupSigner = crypto.createSign('SHA256');
    dupSigner.update(`${dupTokenNonce.data.nonce}:${electionId}:${fakeBlindHex}`);
    dupSigner.end();
    const dupSignAttempt = await reqJson(
      baseV2,
      `/elections/${electionId}/blind-sign`,
      'POST',
      {
        blindedMessageHex: fakeBlindHex,
        nonce: dupTokenNonce.data.nonce,
        deviceSignature: dupSigner.sign(voter1Keys.privateKey, 'base64'),
      },
      v1.data.accessToken
    );

    const exp2ReplaySameNonce = await reqJson(
      baseV2,
      `/elections/${electionId}/anonymous-cast`,
      'POST',
      {
        candidateId: candBId,
        tokenMessage: vote1.tokenMessage,
        unblindedSignatureHex: vote1.unblindedSignatureHex,
        castNonce: vote1.castNonce,
      },
      null
    );

    const freshCastNonce = await reqJson(baseV2, `/elections/${electionId}/cast-nonce`, 'GET');
    const exp2DoubleSpendToken = await reqJson(
      baseV2,
      `/elections/${electionId}/anonymous-cast`,
      'POST',
      {
        candidateId: candBId,
        tokenMessage: vote1.tokenMessage,
        unblindedSignatureHex: vote1.unblindedSignatureHex,
        castNonce: freshCastNonce.data.castNonce,
      },
      null
    );

    const v3Keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const v3 = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Voter Three Spoof Test',
      email: 'voter3v2@campus.edu',
      studentId: 'CS-V2-03',
      password: 'Password123!',
      role: 'voter',
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'hardware-keystore',
      devicePublicKey: v3Keys.publicKey.export({ type: 'spki', format: 'pem' }),
    });
    const badKeyNonce = await reqJson(baseV2, `/elections/${electionId}/blind-nonce`, 'GET', null, v3.data.accessToken);
    const exp3BadDeviceSig = await reqJson(
      baseV2,
      `/elections/${electionId}/blind-sign`,
      'POST',
      {
        blindedMessageHex: fakeBlindHex,
        nonce: badKeyNonce.data.nonce,
        deviceSignature: 'FORGED_CLIENT_SIGNATURE_BASE64',
      },
      v3.data.accessToken
    );

    const auditClean = await reqJson(baseV2, `/elections/${electionId}/audit-chain`, 'GET');
    const merkleProofBeforeTamper = await reqJson(
      baseV2,
      `/elections/${electionId}/merkle-proof/${vote1.castRes.data.inclusionReceiptHash}`,
      'GET'
    );
    const publicReceiptsWhileOpen = await reqJson(baseV2, `/elections/${electionId}/public-receipts`, 'GET');

    const closeProp = await reqJson(baseV2, `/elections/${electionId}/governance/request-action`, 'POST', { targetStatus: 'closed' }, a1.data.accessToken);
    const closeApprove = await reqJson(baseV2, `/elections/${electionId}/governance/approve`, 'POST', {}, a2.data.accessToken);
    const publicReceiptsClosed = await reqJson(baseV2, `/elections/${electionId}/public-receipts`, 'GET');

    const targetBallot = await Ballot.findOne({ electionId, sequenceIndex: 1 });
    await Ballot.updateOne({ _id: targetBallot._id }, { $set: { candidateId: candBId } });
    const auditAfterTamper = await reqJson(baseV2, `/elections/${electionId}/audit-chain`, 'GET');

    const externalWitnessRoot = auditClean.data.computedMerkleRoot;
    const observerBulletin = auditClean.data.publicNoticeBulletin;
    const observerSigValidOnClean = verifyObserverWitnessBulletin(
      observerBulletin,
      observerBulletin.witnessSignature,
      observerBulletin.witnessPublicKeyPem
    );

    const rebuiltElection = await Election.findById(electionId).lean();
    const allChainBallots = await Ballot.find({ electionId }).sort({ sequenceIndex: 1 }).lean();
    let rebuildPrev = rebuiltElection.genesisHash;
    const rebuiltHashes = [];
    for (const blk of allChainBallots) {
      const rebuiltHash = computeBallotHash({
        electionId: blk.electionId,
        candidateId: blk.candidateId,
        inclusionReceiptHash: blk.inclusionReceiptHash,
        sequenceIndex: blk.sequenceIndex,
        prevHash: rebuildPrev,
      });
      await Ballot.updateOne(
        { _id: blk._id },
        { $set: { prevHash: rebuildPrev, ballotHash: rebuiltHash } }
      );
      rebuiltHashes.push(rebuiltHash);
      rebuildPrev = rebuiltHash;
    }
    const forgedMerkleRoot = computeMerkleRoot(rebuiltHashes);
    await Election.updateOne(
      { _id: electionId },
      { $set: { lastBallotHash: rebuildPrev, merkleRoot: forgedMerkleRoot } }
    );

    const auditFullRebuildDbOnly = await reqJson(baseV2, `/elections/${electionId}/audit-chain`, 'GET');
    const auditFullRebuildWithWitness = await reqJson(
      baseV2,
      `/elections/${electionId}/audit-chain?externalRoot=${externalWitnessRoot}`,
      'GET'
    );

    const pinBurst = [];
    for (let i = 0; i < 15; i++) {
      const r = await reqJson(baseV2, '/elections/join', 'POST', { pin: i === 14 ? electionPin : `BAD${String(i).padStart(3, '0')}` }, v1.data.accessToken);
      pinBurst.push(r.status);
    }

    const obsKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const observerKey = process.env.OBSERVER_AUDIT_KEY || 'OBSERVER-AUDIT-2026';
    const obsUser = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Independent Observer One',
      email: 'observer1v2@campus.edu',
      studentId: 'OBS-V2-01',
      password: 'Password123!',
      role: 'observer',
      department: 'Administrative & Election Cell',
      academicYear: 'External Auditor',
      adminSecretKey: observerKey,
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'hardware-keystore',
      devicePublicKey: obsKeys.publicKey.export({ type: 'spki', format: 'pem' }),
    });

    const mechKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const mechVoter = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Mech Dept Student',
      email: 'mech1v2@campus.edu',
      studentId: 'MECH-V2-01',
      password: 'Password123!',
      role: 'voter',
      department: 'Mechanical Engineering',
      academicYear: '3rd Year',
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'hardware-keystore',
      devicePublicKey: mechKeys.publicKey.export({ type: 'spki', format: 'pem' }),
    });

    const candUserKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const candKey = process.env.CANDIDATE_NOMINATION_KEY || 'CANDIDATE-NOMINATION-2026';
    const candUser = await reqJson(baseV2, '/auth/register', 'POST', {
      name: 'Priya Nominee',
      email: 'priyav2@campus.edu',
      studentId: 'CS-CAND-21',
      password: 'Password123!',
      role: 'candidate',
      department: 'Computer Science & Engineering',
      academicYear: '4th Year',
      adminSecretKey: candKey,
      dpdpConsentGiven: true,
      deviceAttestationLevel: 'software-fallback',
      devicePublicKey: candUserKeys.publicKey.export({ type: 'spki', format: 'pem' }),
    });

    const govElRes = await reqJson(
      baseV2,
      '/elections',
      'POST',
      {
        title: 'CS Department Council Election',
        position: 'Department Representative',
        nominationEndTime: new Date(Date.now() + 3600000).toISOString(),
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 86400000).toISOString(),
        status: 'nomination',
        requiredApprovals: 2,
        eligibleDepartment: 'Computer Science & Engineering',
        allowNota: true,
      },
      a1.data.accessToken
    );
    const govElId = govElRes.data.election._id;
    const govElPin = govElRes.data.election.pin;

    const govDetailsBeforeReview = await reqJson(baseV1, `/elections/${govElId}`, 'GET', null, a1.data.accessToken);
    const notaCandidatePresent = Boolean(
      govDetailsBeforeReview.data?.candidates?.some((c) => c.isNota && c.studentId === 'OFFICIAL-NOTA')
    );

    const pendingNomRes = await reqJson(
      baseV1,
      `/elections/${govElId}/nominate-candidate`,
      'POST',
      {
        pin: govElPin,
        name: 'Priya Nominee',
        studentId: 'CS-CAND-21',
        manifesto: 'Transparent lab budgets and 24x7 library Wi-Fi.',
        nominationPasskey: candKey,
        pendingReview: true,
      },
      candUser.data.accessToken
    );

    const reviewApproveRes = await reqJson(
      baseV2,
      `/elections/${govElId}/candidates/${pendingNomRes.data?.candidate?._id}/review`,
      'PATCH',
      {
        nominationStatus: 'approved',
        reviewNotes: 'Academic clearance verified by Returning Officer.',
      },
      a1.data.accessToken
    );

    const govOpenProp = await reqJson(
      baseV2,
      `/elections/${govElId}/governance/request-action`,
      'POST',
      { targetStatus: 'open' },
      a1.data.accessToken
    );
    const observerCoApproveRes = await reqJson(
      baseV2,
      `/elections/${govElId}/governance/approve`,
      'POST',
      {},
      obsUser.data.accessToken
    );

    const mechNonce = await reqJson(baseV2, `/elections/${govElId}/blind-nonce`, 'GET', null, mechVoter.data.accessToken);
    const mechChallengeSigner = crypto.createSign('SHA256');
    mechChallengeSigner.update(`${mechNonce.data.nonce}:${govElId}:${fakeBlindHex}`);
    mechChallengeSigner.end();
    const mechSig = mechChallengeSigner.sign(mechKeys.privateKey, 'base64');
    const deptEligibilityBlockRes = await reqJson(
      baseV2,
      `/elections/${govElId}/blind-sign`,
      'POST',
      {
        blindedMessageHex: fakeBlindHex,
        nonce: mechNonce.data.nonce,
        deviceSignature: mechSig,
      },
      mechVoter.data.accessToken
    );

    const grievanceFileRes = await reqJson(
      baseV2,
      `/elections/${govElId}/grievances`,
      'POST',
      {
        category: 'Eligibility Dispute',
        description: 'Testing formal tribunal docket submission and observer resolution.',
      },
      mechVoter.data.accessToken
    );
    const grievanceResolveRes = await reqJson(
      baseV2,
      `/elections/${govElId}/grievances/${grievanceFileRes.data?.grievance?._id}`,
      'PATCH',
      {
        status: 'resolved',
        resolutionNote: 'Confirmed department-only scope in Gazette charter.',
      },
      obsUser.data.accessToken
    );
    const govElAuditChain = await reqJson(baseV2, `/elections/${govElId}/audit-chain`, 'GET');

    clearRateLimiterBuckets();

    const t4ElRes = await reqJson(
      baseV2,
      '/elections',
      'POST',
      {
        title: 'T4 Batched Mix-Pool Sandbox Election',
        position: 'Treasurer',
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 86400000).toISOString(),
        status: 'open',
        requiredApprovals: 1,
        mixBatchSize: 5,
      },
      a1.data.accessToken
    );
    const t4ElId = t4ElRes.data.election._id;
    const t4Cand1 = await reqJson(baseV1, `/elections/${t4ElId}/candidates`, 'POST', { name: 'Mix Alpha' }, a1.data.accessToken);
    const t4Cand2 = await reqJson(baseV1, `/elections/${t4ElId}/candidates`, 'POST', { name: 'Mix Beta' }, a1.data.accessToken);
    const t4Crypto = await reqJson(baseV2, `/elections/${t4ElId}/crypto-params`, 'GET');
    const t4N = hexToBigInt(t4Crypto.data.blindRsaPublic.nHex);
    const t4E = hexToBigInt(t4Crypto.data.blindRsaPublic.eHex);

    const capturedAnonLogs = [];
    const origConsoleLog = console.log;
    console.log = (...args) => {
      const line = args.join(' ');
      if (line.includes('[EPOCH-MIX]') || line.includes('anonymous-cast')) {
        capturedAnonLogs.push(line);
      }
      origConsoleLog.apply(console, args);
    };

    const t4BatchVoters = [];
    for (let i = 0; i < 5; i++) {
      const kPair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      const reg = await reqJson(baseV2, '/auth/register', 'POST', {
        name: `T4 Mix Voter ${i + 1}`,
        email: `t4mix${i}@campus.edu`,
        studentId: `T4-V2-0${i}`,
        password: 'Password123!',
        role: 'voter',
        dpdpConsentGiven: true,
        deviceAttestationLevel: 'hardware-keystore',
        devicePublicKey: kPair.publicKey.export({ type: 'spki', format: 'pem' }),
      });

      const nonceRes = await reqJson(baseV2, `/elections/${t4ElId}/blind-nonce`, 'GET', null, reg.data.accessToken);
      const tokenMessage = `CV-MIX-MSG-${crypto.randomBytes(24).toString('hex').toUpperCase()}`;
      const h = fullDomainHash(tokenMessage, t4Crypto.data.blindRsaPublic.nHex);
      let r = 0n;
      do {
        r = BigInt('0x' + crypto.randomBytes(64).toString('hex')) % t4N;
      } while (r <= 2n || gcdBigInt(r, t4N) !== 1n);

      const mPrime = (h * modPow(r, t4E, t4N)) % t4N;
      const blindedMessageHex = bigIntToHex(mPrime);

      const signer = crypto.createSign('SHA256');
      signer.update(`${nonceRes.data.nonce}:${t4ElId}:${blindedMessageHex}`);
      signer.end();
      const deviceSignature = signer.sign(kPair.privateKey, 'base64');

      const simIp = `10.88.0.${i + 10}`;
      const signRes = await reqJson(
        baseV2,
        `/elections/${t4ElId}/blind-sign`,
        'POST',
        { blindedMessageHex, nonce: nonceRes.data.nonce, deviceSignature },
        reg.data.accessToken,
        { 'X-Forwarded-For': simIp }
      );

      const sPrime = hexToBigInt(signRes.data.blindSignatureHex);
      const rInv = modInverse(r, t4N);
      const unblindedSignatureHex = bigIntToHex((sPrime * rInv) % t4N);
      const targetCand = i % 2 === 0 ? t4Cand1.data.candidate._id : t4Cand2.data.candidate._id;

      await new Promise((resolve) => setTimeout(resolve, 20));
      t4BatchVoters.push({
        signOrderIndex: i,
        userId: reg.data.user.id,
        simIp,
        targetCand: String(targetCand),
        tokenMessage,
        unblindedSignatureHex,
      });
    }

    const castOrder = [3, 0, 4, 1, 2];
    const castStatuses = [];
    const receiptHashes = [];
    for (const idx of castOrder) {
      const item = t4BatchVoters[idx];
      const cn = await reqJson(baseV2, `/elections/${t4ElId}/cast-nonce`, 'GET', null, null, {
        'X-Forwarded-For': item.simIp,
      });
      const castR = await reqJson(
        baseV2,
        `/elections/${t4ElId}/anonymous-cast`,
        'POST',
        {
          candidateId: item.targetCand,
          tokenMessage: item.tokenMessage,
          unblindedSignatureHex: item.unblindedSignatureHex,
          castNonce: cn.data.castNonce,
        },
        null,
        { 'X-Forwarded-For': item.simIp }
      );
      castStatuses.push(castR.status);
      receiptHashes.push(castR.data.inclusionReceiptHash);
    }

    console.log = origConsoleLog;

    const t4Ballots = await Ballot.find({ electionId: t4ElId }).sort({ sequenceIndex: 1 }).lean();
    const uniqueTs = new Set(t4Ballots.map((b) => new Date(b.createdAt).toISOString()));
    const tsValues = t4Ballots.map((b) => new Date(b.createdAt).getTime());
    const spreadMs = tsValues.length ? Math.max(...tsValues) - Math.min(...tsValues) : null;

    let naiveOrderMatches = 0;
    for (let i = 0; i < t4BatchVoters.length; i++) {
      if (t4Ballots[i] && String(t4Ballots[i].candidateId) === t4BatchVoters[i].targetCand) {
        naiveOrderMatches += 1;
      }
    }

    const leakedIpInAnonLogs = capturedAnonLogs.some((line) => line.includes('10.88.0.'));
    let verifiedMerkleReceipts = 0;
    for (const rh of receiptHashes) {
      const pr = await reqJson(baseV2, `/elections/${t4ElId}/merkle-proof/${rh}`, 'GET');
      if (pr.status === 200 && pr.data.verified === true && Array.isArray(pr.data.proof)) {
        verifiedMerkleReceipts += 1;
      }
    }
    const t4Audit = await reqJson(baseV2, `/elections/${t4ElId}/audit-chain`, 'GET');

    const report = {
      version: 'v2.1',
      sandboxSafetyStatement: 'Executed exclusively against isolated sandbox elections with dummy test accounts and zero real biometric data.',
      dpdp_and_token_hygiene: {
        rejectsRegistrationWithoutDpdpConsent: dpdpReject.status === 400,
        serverStoresOrLeaksBiometricHash: Boolean(v1.data.user.faceBiometricHash),
        jwtExpiresInSeconds: v1.data.expiresInSeconds,
      },
      dual_control_governance: {
        proposalStatus: govProp.status,
        selfApprovalBlockedStatus: govSelfApprove.status,
        secondAdminApprovedStatus: govCoApprove.status,
        electionClosedCoApprovedStatus: closeApprove.status,
        adminLogChainValid: auditClean.data.adminLogChainValid,
      },
      chaum_blind_vote_protocol: {
        voter1CastStatus: vote1.castRes.status,
        voter2SoftwareFallbackCastStatus: vote2.castRes.status,
        anonymousCastUsedZeroJwt: true,
        duplicateBlindTokenBlockedStatus: dupSignAttempt.status,
      },
      exp2_replay_and_double_spend: {
        replayedCastNonceStatus: exp2ReplaySameNonce.status,
        doubleSpentUnblindedTokenStatus: exp2DoubleSpendToken.status,
      },
      exp3_modified_client_spoof_blocked: {
        forgedDeviceSignatureStatus: exp3BadDeviceSig.status,
        message: exp3BadDeviceSig.data.message,
      },
      exp4_hash_chain_and_merkle_tamper_detection: {
        cleanChainValid: auditClean.data.ballotChainValid,
        cleanMerkleMatches: auditClean.data.merkleRootMatches,
        observerWitnessSignatureValid: observerSigValidOnClean,
        publicReceiptsBlockedWhileOpenStatus: publicReceiptsWhileOpen.status,
        publicReceiptsAfterCloseStatus: publicReceiptsClosed.status,
        merkleInclusionProofDepth: merkleProofBeforeTamper.data.proof?.length,
        tamperedChainValidAfterDbEdit: auditAfterTamper.data.ballotChainValid,
        tamperedBlockIndexDetected: auditAfterTamper.data.tamperedBlockIndex,
        merkleMatchesAfterDbEdit: auditAfterTamper.data.merkleRootMatches,
        exp4b_fullChainRebuildDbOnlyBlindSpot: auditFullRebuildDbOnly.data.ballotChainValid,
        exp4b_fullChainRebuildExternalWitnessMatched: auditFullRebuildWithWitness.data.externalWitnessMatched,
        exp4b_fullChainRebuildBlockedWithExternalWitness: !auditFullRebuildWithWitness.data.ballotChainValid,
      },
      exp5_pin_bruteforce_rate_limit: {
        burst15Statuses: pinBurst,
        rateLimitedWith429: pinBurst.includes(429),
      },
      exp6_t4_mix_pool_and_verifiability: {
        mixBatchTarget: 5,
        castHttpStatuses4QueuedThen1Flush: castStatuses,
        flushedBallotCount: t4Ballots.length,
        uniqueBallotTimestampsAfterFlush: uniqueTs.size,
        ballotTimestampSpreadMs: spreadMs,
        naiveSequentialCorrelationChancePoolSize: 5,
        naiveOrderCandidateMatches: `${naiveOrderMatches}/5`,
        anonCastIpLogsLeaked: leakedIpInAnonLogs,
        redactedAnonLogCount: capturedAnonLogs.length,
        e2eMerkleReceiptsVerified: `${verifiedMerkleReceipts}/5`,
        t4ChainValid: t4Audit.data.ballotChainValid,
      },
      v2_1_governance_and_tribunal: {
        observerRegisterStatus: obsUser.status,
        notaCandidateAutoCreated: notaCandidatePresent,
        pendingNominationStatus: pendingNomRes.data?.candidate?.nominationStatus,
        vettedApproveStatus: reviewApproveRes.status,
        vettedFinalStatus: reviewApproveRes.data?.candidate?.nominationStatus,
        observerCoApproveStatus: observerCoApproveRes.status,
        observerActivatedElectionStatus: observerCoApproveRes.data?.election?.status,
        departmentEligibilityBlockStatus: deptEligibilityBlockRes.status,
        grievanceSubmitStatus: grievanceFileRes.status,
        observerTribunalResolveStatus: grievanceResolveRes.status,
        observerTribunalResolvedState: grievanceResolveRes.data?.grievance?.status,
        govElectionAdminLogChainValid: govElAuditChain.data?.adminLogChainValid,
      },
    };

    console.log('\n=== CAMPUSVOTE v2.0 HARDENED SECURITY EVALUATION ===');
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
