import { RNMLKitFaceDetector } from '@infinitered/react-native-mlkit-face-detection';

let sharedDetector = null;
let detectorInitPromise = null;

const getFaceDetector = async () => {
  if (sharedDetector && sharedDetector.status !== 'error') {
    return sharedDetector;
  }
  if (!detectorInitPromise) {
    detectorInitPromise = (async () => {
      const detector = new RNMLKitFaceDetector(
        {
          performanceMode: 'accurate',
          landmarkMode: true,
          contourMode: true,
          classificationMode: true,
          minFaceSize: 0.2,
          isTrackingEnabled: false,
        },
        true
      );
      await detector.initialize();
      sharedDetector = detector;
      return detector;
    })();
  }
  return detectorInitPromise;
};

export const detectFacesWithMlKit = async (imageUri) => {
  if (!imageUri) {
    return { faces: [], error: 'Missing image URI' };
  }
  try {
    const detector = await getFaceDetector();
    const res = await detector.detectFaces(imageUri);
    return {
      faces: res?.faces || [],
      error: res?.error || null,
    };
  } catch (err) {
    return {
      faces: [],
      error: err?.message || 'ML Kit face detection unavailable on this runtime',
    };
  }
};

const LANDMARK_ALIASES = {
  bottomMouth: ['bottomMouth', '0'],
  leftCheek: ['leftCheek', '1'],
  leftEar: ['leftEar', '3'],
  leftEye: ['leftEye', '4'],
  leftMouth: ['leftMouth', '5'],
  noseBase: ['noseBase', '6'],
  rightCheek: ['rightCheek', '7'],
  rightEar: ['rightEar', '9'],
  rightEye: ['rightEye', '10'],
  rightMouth: ['rightMouth', '11'],
};

const CONTOUR_ALIASES = {
  faceOval: ['faceOval', '1'],
  leftEyebrowTop: ['leftEyebrowTop', '2'],
  rightEyebrowTop: ['rightEyebrowTop', '4'],
  leftEye: ['leftEye', '6'],
  rightEye: ['rightEye', '7'],
  upperLipTop: ['upperLipTop', '8'],
  lowerLipBottom: ['lowerLipBottom', '11'],
  noseBridge: ['noseBridge', '12'],
  noseBottom: ['noseBottom', '13'],
};

const findLandmark = (face, key) => {
  const aliases = LANDMARK_ALIASES[key] || [key];
  const found = (face?.landmarks || []).find((l) => aliases.includes(String(l?.type)));
  return found?.position || null;
};

const findContour = (face, key) => {
  const aliases = CONTOUR_ALIASES[key] || [key];
  const found = (face?.contours || []).find((c) => aliases.includes(String(c?.type)));
  return found?.points && found.points.length > 0 ? found.points : null;
};

const pointDist = (p1, p2) => {
  if (!p1 || !p2) return 0;
  const dx = Number(p1.x) - Number(p2.x);
  const dy = Number(p1.y) - Number(p2.y);
  return Math.sqrt(dx * dx + dy * dy);
};

const centroid = (points) => {
  if (!points || points.length === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const pt of points) {
    sx += Number(pt.x);
    sy += Number(pt.y);
  }
  return { x: sx / points.length, y: sy / points.length };
};

export const extractFacialGeometryDescriptor = (face) => {
  if (!face) return null;

  const leftEye = findLandmark(face, 'leftEye') || centroid(findContour(face, 'leftEye'));
  const rightEye = findLandmark(face, 'rightEye') || centroid(findContour(face, 'rightEye'));
  const noseBase = findLandmark(face, 'noseBase') || centroid(findContour(face, 'noseBottom'));
  const leftMouth = findLandmark(face, 'leftMouth');
  const rightMouth = findLandmark(face, 'rightMouth');
  const bottomMouth = findLandmark(face, 'bottomMouth');
  const leftCheek = findLandmark(face, 'leftCheek');
  const rightCheek = findLandmark(face, 'rightCheek');
  const leftEar = findLandmark(face, 'leftEar');
  const rightEar = findLandmark(face, 'rightEar');

  if (!leftEye || !rightEye) return null;

  const iod = pointDist(leftEye, rightEye);
  if (iod < 8) return null;

  const eyeMid = {
    x: (Number(leftEye.x) + Number(rightEye.x)) / 2,
    y: (Number(leftEye.y) + Number(rightEye.y)) / 2,
  };

  const noseBridgePts = findContour(face, 'noseBridge');
  const noseBottomPts = findContour(face, 'noseBottom');
  const faceOvalPts = findContour(face, 'faceOval');
  const leftBrowPts = findContour(face, 'leftEyebrowTop');
  const rightBrowPts = findContour(face, 'rightEyebrowTop');
  const upperLipPts = findContour(face, 'upperLipTop');
  const lowerLipPts = findContour(face, 'lowerLipBottom');

  const boxWidth = Number(face.frame?.width || iod * 2.2);
  const boxHeight = Number(face.frame?.height || iod * 2.7);

  const mouthWidth = leftMouth && rightMouth ? pointDist(leftMouth, rightMouth) : iod * 0.8;
  const mouthMid = leftMouth && rightMouth
    ? { x: (leftMouth.x + rightMouth.x) / 2, y: (leftMouth.y + rightMouth.y) / 2 }
    : (centroid(upperLipPts) || { x: eyeMid.x, y: eyeMid.y + iod * 0.95 });

  const cheekSpan = leftCheek && rightCheek ? pointDist(leftCheek, rightCheek) : boxWidth * 0.7;
  const earSpan = leftEar && rightEar ? pointDist(leftEar, rightEar) : boxWidth;

  const leftBrowMid = centroid(leftBrowPts);
  const rightBrowMid = centroid(rightBrowPts);
  const noseTop = noseBridgePts ? noseBridgePts[0] : eyeMid;
  const noseEnd = noseBridgePts ? noseBridgePts[noseBridgePts.length - 1] : noseBase;
  const noseWidth = noseBottomPts && noseBottomPts.length >= 2
    ? pointDist(noseBottomPts[0], noseBottomPts[noseBottomPts.length - 1])
    : iod * 0.45;

  const lipHeight = upperLipPts && lowerLipPts
    ? pointDist(centroid(upperLipPts), centroid(lowerLipPts))
    : (bottomMouth ? pointDist(mouthMid, bottomMouth) : iod * 0.2);

  let jawWidth = boxWidth * 0.72;
  let chinDist = iod * 1.45;
  if (faceOvalPts && faceOvalPts.length >= 20) {
    const midLeft = faceOvalPts[Math.floor(faceOvalPts.length * 0.72)];
    const midRight = faceOvalPts[Math.floor(faceOvalPts.length * 0.28)];
    const chinPt = faceOvalPts[Math.floor(faceOvalPts.length * 0.5)];
    if (midLeft && midRight) jawWidth = pointDist(midLeft, midRight);
    if (chinPt) chinDist = pointDist(eyeMid, chinPt);
  }

  const vector = [
    noseBase ? pointDist(eyeMid, noseBase) / iod : 0.62,
    noseBase ? pointDist(leftEye, noseBase) / iod : 0.78,
    noseBase ? pointDist(rightEye, noseBase) / iod : 0.78,
    pointDist(eyeMid, mouthMid) / iod,
    mouthWidth / iod,
    lipHeight / iod,
    noseWidth / iod,
    pointDist(noseTop, noseEnd) / iod,
    cheekSpan / iod,
    earSpan / iod,
    jawWidth / iod,
    chinDist / iod,
    boxWidth / iod,
    boxHeight / iod,
    boxHeight / Math.max(1, boxWidth),
    leftBrowMid ? pointDist(leftEye, leftBrowMid) / iod : 0.34,
    rightBrowMid ? pointDist(rightEye, rightBrowMid) / iod : 0.34,
    leftCheek ? pointDist(leftEye, leftCheek) / iod : 0.65,
    rightCheek ? pointDist(rightEye, rightCheek) / iod : 0.65,
    noseBase ? pointDist(noseBase, mouthMid) / iod : 0.35,
    leftMouth && noseBase ? pointDist(leftMouth, noseBase) / iod : 0.5,
    rightMouth && noseBase ? pointDist(rightMouth, noseBase) / iod : 0.5,
    bottomMouth ? pointDist(eyeMid, bottomMouth) / iod : 1.15,
    leftCheek && leftMouth ? pointDist(leftCheek, leftMouth) / iod : 0.55,
  ];

  return vector.map((v) => Number(Number(v || 0).toFixed(4)));
};

export const compareFaceGeometryDescriptors = (vecA, vecB) => {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return { matched: false, similarity: 0, confidence: 0 };
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;
  let absDiffSum = 0;

  for (let i = 0; i < vecA.length; i++) {
    const a = Number(vecA[i] || 0);
    const b = Number(vecB[i] || 0);
    dot += a * b;
    normA += a * a;
    normB += b * b;
    absDiffSum += Math.abs(a - b) / Math.max(0.2, (Math.abs(a) + Math.abs(b)) / 2);
  }

  const cosineSim = dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
  const meanRelError = absDiffSum / vecA.length;
  const relScore = Math.max(0, 1 - meanRelError * 1.45);
  const combined = Math.max(0, Math.min(1, cosineSim * 0.45 + relScore * 0.55));
  const similarityPct = Math.round(combined * 100);
  const matched = combined >= 0.78;

  return {
    matched,
    similarity: similarityPct,
    confidence: Number(combined.toFixed(4)),
  };
};

export const averageFaceDescriptors = (vectors) => {
  const valid = (vectors || []).filter((v) => Array.isArray(v) && v.length > 0);
  if (valid.length === 0) return null;
  const len = valid[0].length;
  const avg = Array(len).fill(0);
  for (const vec of valid) {
    for (let i = 0; i < len; i++) {
      avg[i] += Number(vec[i] || 0);
    }
  }
  return avg.map((sum) => Number((sum / valid.length).toFixed(4)));
};

export const extractFaceTelemetry = (face) => {
  if (!face) {
    return {
      yaw: 0,
      pitch: 0,
      roll: 0,
      eyesOpenAvg: 1,
      smilingProb: 0,
      landmarkCount: 0,
      contourPointCount: 0,
    };
  }
  const yaw = Number(face.headEulerAngleY || 0);
  const pitch = Number(face.headEulerAngleX || 0);
  const roll = Number(face.headEulerAngleZ || 0);
  const leftOpen = face.hasLeftEyeOpenProbability && typeof face.leftEyeOpenProbability === 'number'
    ? face.leftEyeOpenProbability
    : 0.9;
  const rightOpen = face.hasRightEyeOpenProbability && typeof face.rightEyeOpenProbability === 'number'
    ? face.rightEyeOpenProbability
    : 0.9;
  const eyesOpenAvg = (leftOpen + rightOpen) / 2;
  const smilingProb = face.hasSmilingProbability && typeof face.smilingProbability === 'number'
    ? face.smilingProbability
    : 0;
  const landmarkCount = (face.landmarks || []).length;
  const contourPointCount = (face.contours || []).reduce(
    (sum, c) => sum + ((c?.points && c.points.length) || 0),
    0
  );

  return {
    yaw,
    pitch,
    roll,
    eyesOpenAvg,
    smilingProb,
    landmarkCount,
    contourPointCount,
  };
};

export const generateFaceBiometricHash = (seed = 'student', descriptorOrBase64 = '') => {
  const payload = Array.isArray(descriptorOrBase64)
    ? descriptorOrBase64.join('|')
    : String(descriptorOrBase64 || '').slice(0, 2000);
  const str = `${String(seed || 'student').trim().toLowerCase()}::${payload}`;
  let hash1 = 0x811c9dc5;
  let hash2 = 0x55555555;

  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    hash1 ^= ch;
    hash1 = Math.imul(hash1, 0x01000193);
    hash2 = (hash2 << 5) - hash2 + ch;
    hash2 |= 0;
  }

  const hex1 = (hash1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (hash2 >>> 0).toString(16).padStart(8, '0');
  const hex3 = ((hash1 ^ hash2) >>> 0).toString(16).padStart(8, '0');
  const hex4 = ((hash1 + hash2) >>> 0).toString(16).padStart(8, '0');

  return `BIO-FACE-${hex1.toUpperCase()}${hex2.toUpperCase()}-${hex3.toUpperCase()}${hex4.toUpperCase()}`;
};

export const verifyFaceBiometricMatch = (liveHash, enrolledHash) => {
  const isMatch = Boolean(liveHash && enrolledHash && liveHash.trim() === enrolledHash.trim());
  return {
    matched: isMatch,
    isMatch,
    similarity: isMatch ? 98 : 8,
    confidence: isMatch ? 0.98 : 0.08,
  };
};

export default {
  detectFacesWithMlKit,
  extractFacialGeometryDescriptor,
  compareFaceGeometryDescriptors,
  averageFaceDescriptors,
  extractFaceTelemetry,
  generateFaceBiometricHash,
  verifyFaceBiometricMatch,
};
