import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sha256BytesSync, getRandomHex, modInverse } from './blindCrypto';

const P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const A = P - 3n;
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const Gx = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n;
const Gy = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n;

const STORAGE_PRIV_KEY = 'campusvote_v2_device_priv_hex';
const STORAGE_PUB_PEM = 'campusvote_v2_device_pub_pem';
const STORAGE_ATTEST_LEVEL = 'campusvote_v2_device_attest_level';

const modP = (x) => ((x % P) + P) % P;
const modN = (x) => ((x % N) + N) % N;

const pointAdd = (p1, p2) => {
  if (!p1) return p2;
  if (!p2) return p1;
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  if (x1 === x2) {
    if (y1 !== y2 || y1 === 0n) return null;
    const lam = modP((3n * x1 * x1 + A) * modInverse(2n * y1, P));
    const x3 = modP(lam * lam - 2n * x1);
    const y3 = modP(lam * (x1 - x3) - y1);
    return [x3, y3];
  }
  const lam = modP((y2 - y1) * modInverse(modP(x2 - x1), P));
  const x3 = modP(lam * lam - x1 - x2);
  const y3 = modP(lam * (x1 - x3) - y1);
  return [x3, y3];
};

const scalarMult = (k, point = [Gx, Gy]) => {
  let result = null;
  let addend = point;
  let scalar = k;
  while (scalar > 0n) {
    if (scalar & 1n) {
      result = pointAdd(result, addend);
    }
    addend = pointAdd(addend, addend);
    scalar >>= 1n;
  }
  return result;
};

const bigIntTo32Bytes = (num) => {
  const hex = num.toString(16).padStart(64, '0');
  const bytes = [];
  for (let i = 0; i < 64; i += 2) {
    bytes.push(parseInt(hex.slice(i, i + 2), 16));
  }
  return bytes;
};

const bigIntToDerIntBytes = (num) => {
  let hex = num.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  const bytes = [];
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(parseInt(hex.slice(i, i + 2), 16));
  }
  if (bytes[0] >= 0x80) {
    bytes.unshift(0x00);
  }
  return bytes;
};

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const bytesToBase64 = (bytes) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += B64_CHARS[(triplet >> 18) & 63];
    out += B64_CHARS[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? B64_CHARS[(triplet >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[triplet & 63] : '=';
  }
  return out;
};

const SPKI_PREFIX_HEX = '3059301306072a8648ce3d020106082a8648ce3d03010703420004';

export const publicPointToPem = (qx, qy) => {
  const bytes = [];
  for (let i = 0; i < SPKI_PREFIX_HEX.length; i += 2) {
    bytes.push(parseInt(SPKI_PREFIX_HEX.slice(i, i + 2), 16));
  }
  bytes.push(...bigIntTo32Bytes(qx), ...bigIntTo32Bytes(qy));
  const b64 = bytesToBase64(bytes);
  const lines = b64.match(/.{1,64}/g) || [b64];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----`;
};

export const signChallengeWithPrivateHex = async (privateHex, payloadString) => {
  const privKey = BigInt('0x' + privateHex);
  const hashBytes = sha256BytesSync(String(payloadString));
  const z = BigInt('0x' + hashBytes.map((b) => b.toString(16).padStart(2, '0')).join(''));

  let r = 0n;
  let s = 0n;
  while (r === 0n || s === 0n) {
    const kHex = await getRandomHex(32);
    const k = modN(BigInt('0x' + kHex));
    if (k <= 1n) continue;
    const point = scalarMult(k);
    if (!point) continue;
    r = modN(point[0]);
    if (r === 0n) continue;
    s = modN(modInverse(k, N) * (z + r * privKey));
  }

  if (s > N / 2n) {
    s = N - s;
  }

  const rDer = bigIntToDerIntBytes(r);
  const sDer = bigIntToDerIntBytes(s);
  const seqBody = [0x02, rDer.length, ...rDer, 0x02, sDer.length, ...sDer];
  const fullDer = [0x30, seqBody.length, ...seqBody];
  return bytesToBase64(fullDer);
};

export const checkDeviceAttestationCapability = async () => {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (hasHardware && isEnrolled) {
      return 'hardware-keystore';
    }
    return 'software-fallback';
  } catch {
    return 'software-fallback';
  }
};

export const enrollDevicePasskey = async () => {
  const attestationLevel = await checkDeviceAttestationCapability();

  let privBigInt = 0n;
  while (privBigInt <= 1n || privBigInt >= N) {
    const randHex = await getRandomHex(32);
    privBigInt = BigInt('0x' + randHex);
  }
  const privHex = privBigInt.toString(16).padStart(64, '0');
  const [qx, qy] = scalarMult(privBigInt);
  const devicePublicKey = publicPointToPem(qx, qy);

  try {
    await SecureStore.setItemAsync(STORAGE_PRIV_KEY, privHex);
  } catch {
    await AsyncStorage.setItem(STORAGE_PRIV_KEY, privHex);
  }
  await AsyncStorage.setItem(STORAGE_PUB_PEM, devicePublicKey);
  await AsyncStorage.setItem(STORAGE_ATTEST_LEVEL, attestationLevel);

  return {
    devicePublicKey,
    deviceAttestationLevel: attestationLevel,
  };
};

export const getStoredDevicePasskeyInfo = async () => {
  let privHex = null;
  try {
    privHex = await SecureStore.getItemAsync(STORAGE_PRIV_KEY);
  } catch {}
  if (!privHex) {
    privHex = await AsyncStorage.getItem(STORAGE_PRIV_KEY);
  }
  const devicePublicKey = await AsyncStorage.getItem(STORAGE_PUB_PEM);
  const deviceAttestationLevel = (await AsyncStorage.getItem(STORAGE_ATTEST_LEVEL)) || 'software-fallback';
  return {
    hasPrivateKey: Boolean(privHex),
    devicePublicKey,
    deviceAttestationLevel,
  };
};

export const signWithEnrolledDeviceKey = async (payloadString) => {
  let privHex = null;
  try {
    privHex = await SecureStore.getItemAsync(STORAGE_PRIV_KEY);
  } catch {}
  if (!privHex) {
    privHex = await AsyncStorage.getItem(STORAGE_PRIV_KEY);
  }
  if (!privHex) {
    return null;
  }
  return signChallengeWithPrivateHex(privHex, payloadString);
};
