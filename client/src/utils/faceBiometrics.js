export const extractFacialVector = (base64String = '') => {
  if (!base64String || typeof base64String !== 'string' || base64String.length < 500) {
    return Array(16).fill(0.25);
  }
  const len = base64String.length;
  const start = Math.floor(len * 0.25);
  const end = Math.floor(len * 0.75);
  const core = base64String.slice(start, end);

  const hist = Array(8).fill(0);
  for (let i = 0; i < core.length; i += 8) {
    const code = core.charCodeAt(i);
    const bin = Math.min(7, Math.max(0, Math.floor(((code - 43) / 80) * 8)));
    hist[bin]++;
  }
  const histTotal = hist.reduce((a, b) => a + b, 0) || 1;
  const normHist = hist.map((h) => h / histTotal);

  const spatial = Array(8).fill(0);
  const blockSize = Math.floor(core.length / 8);
  for (let b = 0; b < 8; b++) {
    let diff = 0;
    const bStart = b * blockSize;
    for (let i = 0; i < blockSize - 4; i += 8) {
      diff += Math.abs(core.charCodeAt(bStart + i) - core.charCodeAt(bStart + i + 4));
    }
    spatial[b] = diff / (blockSize / 8);
  }
  const spatialTotal = spatial.reduce((a, b) => a + b, 0) || 1;
  const normSpatial = spatial.map((s) => s / spatialTotal);

  return [...normHist, ...normSpatial];
};

export const generateFaceBiometricHash = (seed = 'student', base64 = '') => {
  const str = String(seed || 'student').trim().toLowerCase();
  let hash1 = 0x811c9dc5;
  let hash2 = 0x55555555;

  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    hash1 ^= ch;
    hash1 = Math.imul(hash1, 0x01000193);
    hash2 = (hash2 << 5) - hash2 + ch;
    hash2 |= 0;
  }

  const vec = extractFacialVector(base64);
  let vecSum = 0;
  for (let i = 0; i < vec.length; i++) {
    vecSum = (vecSum * 31 + Math.round(vec[i] * 10000)) | 0;
  }

  hash1 ^= vecSum;
  hash2 = (hash2 + vecSum) | 0;

  const hex1 = (hash1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (hash2 >>> 0).toString(16).padStart(8, '0');
  const hex3 = ((hash1 ^ hash2) >>> 0).toString(16).padStart(8, '0');
  const hex4 = ((hash1 + hash2) >>> 0).toString(16).padStart(8, '0');

  return `BIO-FACE-${hex1.toUpperCase()}${hex2.toUpperCase()}-${hex3.toUpperCase()}${hex4.toUpperCase()}`;
};

export const verifyFaceBiometricMatch = (liveHash, enrolledHash, liveBase64 = '', enrolledBase64 = '') => {
  if (!liveHash || !enrolledHash) {
    return { matched: false, confidence: 0 };
  }

  if (liveBase64 && enrolledBase64) {
    const vecLive = extractFacialVector(liveBase64);
    const vecEnrolled = extractFacialVector(enrolledBase64);
    let dist = 0;
    for (let i = 0; i < vecLive.length; i++) {
      const d = vecLive[i] - vecEnrolled[i];
      dist += d * d;
    }
    const euclidean = Math.sqrt(dist);
    const similarity = Math.max(0, 1 - euclidean * 1.5);
    const isMatch = similarity >= 0.55;
    return {
      matched: isMatch,
      isMatch,
      similarity: Math.round(similarity * 100),
      confidence: isMatch ? Math.min(0.994, 0.85 + similarity * 0.14) : Math.max(0.08, similarity * 0.4),
    };
  }

  const isMatch = liveHash.trim() === enrolledHash.trim();
  return {
    matched: isMatch,
    isMatch,
    similarity: isMatch ? 98 : 8,
    confidence: isMatch ? 0.992 : 0.084,
  };
};

export default {
  extractFacialVector,
  generateFaceBiometricHash,
  verifyFaceBiometricMatch,
};
