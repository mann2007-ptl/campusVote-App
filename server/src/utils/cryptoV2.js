const crypto = require('crypto');

const sha256Hex = (input) => {
  return crypto.createHash('sha256').update(String(input)).digest('hex').toUpperCase();
};

const base64UrlToBigInt = (b64url) => {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const buf = Buffer.from(b64, 'base64');
  return BigInt('0x' + (buf.toString('hex') || '0'));
};

const bigIntToHex = (num) => {
  let hex = num.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  return hex.toUpperCase();
};

const hexToBigInt = (hex) => {
  const clean = String(hex || '').replace(/^0x/i, '').trim();
  if (!clean) return 0n;
  return BigInt('0x' + clean);
};

const modPow = (base, exp, mod) => {
  if (mod === 1n) return 0n;
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) {
      result = (result * b) % mod;
    }
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
};

const modInverse = (a, m) => {
  let m0 = m;
  let y = 0n;
  let x = 1n;
  let val = ((a % m) + m) % m;
  if (m === 1n) return 0n;
  while (val > 1n) {
    const q = val / m;
    let t = m;
    m = val % m;
    val = t;
    t = y;
    y = x - q * y;
    x = t;
  }
  if (x < 0n) x += m0;
  return x;
};

const gcdBigInt = (a, b) => {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
};

const generateBlindRsaKeypair = (modulusLength = 2048) => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength });
  const jwk = privateKey.export({ format: 'jwk' });
  const n = base64UrlToBigInt(jwk.n);
  const e = base64UrlToBigInt(jwk.e);
  const d = base64UrlToBigInt(jwk.d);
  return {
    nHex: bigIntToHex(n),
    eHex: bigIntToHex(e),
    dHex: bigIntToHex(d),
  };
};

const fullDomainHash = (message, nHex) => {
  const n = hexToBigInt(nHex);
  const targetHexLen = Math.max(64, nHex.length - 4);
  let out = '';
  let counter = 0;
  while (out.length < targetHexLen) {
    out += crypto
      .createHash('sha256')
      .update(`CAMPUSVOTE-FDH-V2:${counter}:${String(message)}`)
      .digest('hex');
    counter += 1;
  }
  const truncated = out.slice(0, targetHexLen);
  const candidate = BigInt('0x' + truncated);
  return candidate >= n ? candidate % (n - 1n) : candidate;
};

const signBlindedMessage = (blindedHex, dHex, nHex) => {
  const mPrime = hexToBigInt(blindedHex);
  const d = hexToBigInt(dHex);
  const n = hexToBigInt(nHex);
  if (mPrime <= 1n || mPrime >= n) {
    throw new Error('Blinded message out of valid RSA modulus range.');
  }
  const sPrime = modPow(mPrime, d, n);
  return bigIntToHex(sPrime);
};

const verifyUnblindedSignature = (message, signatureHex, eHex, nHex) => {
  const s = hexToBigInt(signatureHex);
  const e = hexToBigInt(eHex);
  const n = hexToBigInt(nHex);
  if (s <= 1n || s >= n) return false;
  const recovered = modPow(s, e, n);
  const expected = fullDomainHash(message, nHex);
  return recovered === expected;
};

const computeBallotHash = ({ electionId, candidateId, inclusionReceiptHash, sequenceIndex, prevHash }) => {
  return sha256Hex(
    `${String(electionId)}|${String(candidateId)}|${String(inclusionReceiptHash)}|${Number(sequenceIndex)}|${String(prevHash)}`
  );
};

const computeMerkleRoot = (hashes = []) => {
  if (!hashes || hashes.length === 0) {
    return sha256Hex('EMPTY_MERKLE_TREE');
  }
  let level = hashes.map((h) => String(h).toUpperCase());
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
};

const buildMerkleProof = (hashes = [], targetIndex = 0) => {
  if (!hashes || hashes.length === 0 || targetIndex < 0 || targetIndex >= hashes.length) {
    return [];
  }
  const proof = [];
  let level = hashes.map((h) => String(h).toUpperCase());
  let idx = targetIndex;
  while (level.length > 1) {
    const isRightNode = idx % 2 === 1;
    const siblingIdx = isRightNode ? idx - 1 : idx + 1;
    const siblingHash = siblingIdx < level.length ? level[siblingIdx] : level[idx];
    proof.push({
      position: isRightNode ? 'left' : 'right',
      hash: siblingHash,
    });
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return proof;
};

const verifyDeviceAssertionSignature = (publicKeyPem, challengePayload, signatureB64) => {
  if (!publicKeyPem || !challengePayload || !signatureB64) return false;
  try {
    if (publicKeyPem.startsWith('HMAC-DEVICE-V2:')) {
      const keySecret = publicKeyPem.slice('HMAC-DEVICE-V2:'.length);
      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(String(challengePayload))
        .digest('hex')
        .toUpperCase();
      return expected === String(signatureB64).trim().toUpperCase();
    }
    const verifier = crypto.createVerify('SHA256');
    verifier.update(String(challengePayload));
    verifier.end();
    return verifier.verify(publicKeyPem, signatureB64, 'base64');
  } catch {
    return false;
  }
};

const csprngShuffle = (items = []) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
};

let cachedObserverWitnessKeys = null;
const getObserverWitnessKeypair = () => {
  if (process.env.OBSERVER_WITNESS_PRIVATE_KEY && process.env.OBSERVER_WITNESS_PUBLIC_KEY) {
    return {
      privateKey: process.env.OBSERVER_WITNESS_PRIVATE_KEY,
      publicKey: process.env.OBSERVER_WITNESS_PUBLIC_KEY,
    };
  }
  if (!cachedObserverWitnessKeys) {
    cachedObserverWitnessKeys = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
  }
  return cachedObserverWitnessKeys;
};

const signObserverWitnessBulletin = (bulletinObj) => {
  const { privateKey, publicKey } = getObserverWitnessKeypair();
  const canonicalPayload = JSON.stringify({
    electionId: String(bulletinObj.electionId),
    title: String(bulletinObj.title || ''),
    status: String(bulletinObj.status || ''),
    totalBallots: Number(bulletinObj.totalBallots || 0),
    genesisHash: String(bulletinObj.genesisHash || ''),
    merkleRoot: String(bulletinObj.merkleRoot || ''),
    publishedAt: String(bulletinObj.publishedAt || ''),
  });
  const signer = crypto.createSign('SHA256');
  signer.update(canonicalPayload);
  signer.end();
  const witnessSignature = signer.sign(privateKey, 'base64');
  const publicKeyFingerprint = sha256Hex(publicKey).slice(0, 16);
  return {
    canonicalPayload,
    witnessSignature,
    witnessPublicKeyPem: publicKey,
    witnessPublicKeyFingerprint: publicKeyFingerprint,
  };
};

const verifyObserverWitnessBulletin = (bulletinObj, witnessSignature, witnessPublicKeyPem) => {
  if (!bulletinObj || !witnessSignature || !witnessPublicKeyPem) return false;
  try {
    const canonicalPayload = JSON.stringify({
      electionId: String(bulletinObj.electionId),
      title: String(bulletinObj.title || ''),
      status: String(bulletinObj.status || ''),
      totalBallots: Number(bulletinObj.totalBallots || 0),
      genesisHash: String(bulletinObj.genesisHash || ''),
      merkleRoot: String(bulletinObj.merkleRoot || ''),
      publishedAt: String(bulletinObj.publishedAt || ''),
    });
    const verifier = crypto.createVerify('SHA256');
    verifier.update(canonicalPayload);
    verifier.end();
    return verifier.verify(witnessPublicKeyPem, witnessSignature, 'base64');
  } catch {
    return false;
  }
};

module.exports = {
  sha256Hex,
  bigIntToHex,
  hexToBigInt,
  modPow,
  modInverse,
  gcdBigInt,
  generateBlindRsaKeypair,
  fullDomainHash,
  signBlindedMessage,
  verifyUnblindedSignature,
  computeBallotHash,
  computeMerkleRoot,
  buildMerkleProof,
  verifyDeviceAssertionSignature,
  csprngShuffle,
  signObserverWitnessBulletin,
  verifyObserverWitnessBulletin,
};
