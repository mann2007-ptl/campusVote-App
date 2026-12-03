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
} = require('../src/utils/cryptoV2');
const Ballot = require('../src/models/Ballot');
const Election = require('../src/models/Election');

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

  const reqJson = async (base, endpoint, method = 'GET', body = null, token = null) => {
    const headers = { 'Content-Type': 'application/json' };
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

    const pinBurst = [];
    for (let i = 0; i < 15; i++) {
      const r = await reqJson(baseV2, '/elections/join', 'POST', { pin: i === 14 ? electionPin : `BAD${String(i).padStart(3, '0')}` }, v1.data.accessToken);
      pinBurst.push(r.status);
    }

    const report = {
      version: 'v2.0',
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
        publicReceiptsBlockedWhileOpenStatus: publicReceiptsWhileOpen.status,
        publicReceiptsAfterCloseStatus: publicReceiptsClosed.status,
        merkleInclusionProofDepth: merkleProofBeforeTamper.data.proof?.length,
        tamperedChainValidAfterDbEdit: auditAfterTamper.data.ballotChainValid,
        tamperedBlockIndexDetected: auditAfterTamper.data.tamperedBlockIndex,
        merkleMatchesAfterDbEdit: auditAfterTamper.data.merkleRootMatches,
      },
      exp5_pin_bruteforce_rate_limit: {
        burst15Statuses: pinBurst,
        rateLimitedWith429: pinBurst.includes(429),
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
