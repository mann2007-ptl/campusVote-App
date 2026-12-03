import * as Crypto from 'expo-crypto';

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const rotr = (n, x) => (x >>> n) | (x << (32 - n));

const utf8ToBytes = (str) => {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0xd800 || code >= 0xe000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      i++;
      code = 0x10000 + (((code & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return bytes;
};

export const sha256BytesSync = (inputBytes) => {
  const msg = Array.isArray(inputBytes) ? [...inputBytes] : utf8ToBytes(String(inputBytes));
  const bitLen = msg.length * 8;
  msg.push(0x80);
  while ((msg.length % 64) !== 56) {
    msg.push(0);
  }
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  msg.push((highBits >>> 24) & 0xff, (highBits >>> 16) & 0xff, (highBits >>> 8) & 0xff, highBits & 0xff);
  msg.push((lowBits >>> 24) & 0xff, (lowBits >>> 16) & 0xff, (lowBits >>> 8) & 0xff, lowBits & 0xff);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Array(64);
  for (let offset = 0; offset < msg.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] =
        (msg[offset + i * 4] << 24) |
        (msg[offset + i * 4 + 1] << 16) |
        (msg[offset + i * 4 + 2] << 8) |
        msg[offset + i * 4 + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  const out = [];
  for (const val of [h0, h1, h2, h3, h4, h5, h6, h7]) {
    out.push((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
  }
  return out;
};

export const bytesToHex = (bytes) =>
  bytes.map((b) => b.toString(16).padStart(2, '0')).join('').toLowerCase();

export const sha256HexSync = (str) => bytesToHex(sha256BytesSync(utf8ToBytes(String(str))));

export const bigIntToHex = (num) => {
  let hex = num.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  return hex.toUpperCase();
};

export const hexToBigInt = (hex) => {
  const clean = String(hex || '').replace(/^0x/i, '').trim();
  if (!clean) return 0n;
  return BigInt('0x' + clean);
};

export const modPow = (base, exp, mod) => {
  if (mod === 1n) return 0n;
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
};

export const modInverse = (a, m) => {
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

export const gcdBigInt = (a, b) => {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
};

export const fullDomainHash = (message, nHex) => {
  const n = hexToBigInt(nHex);
  const targetHexLen = Math.max(64, nHex.length - 4);
  let out = '';
  let counter = 0;
  while (out.length < targetHexLen) {
    out += sha256HexSync(`CAMPUSVOTE-FDH-V2:${counter}:${String(message)}`);
    counter += 1;
  }
  const truncated = out.slice(0, targetHexLen);
  const candidate = BigInt('0x' + truncated);
  return candidate >= n ? candidate % (n - 1n) : candidate;
};

export const getRandomHex = async (byteCount = 32) => {
  const bytes = await Crypto.getRandomBytesAsync(byteCount);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
};

export const createBlindedVotePayload = async (eHex, nHex) => {
  const e = hexToBigInt(eHex);
  const n = hexToBigInt(nHex);
  const tokenRand = await getRandomHex(24);
  const tokenMessage = `CV-BLIND-MSG-${tokenRand}`;
  const h = fullDomainHash(tokenMessage, nHex);

  let r = 0n;
  do {
    const rHex = await getRandomHex(64);
    r = BigInt('0x' + rHex) % n;
  } while (r <= 2n || gcdBigInt(r, n) !== 1n);

  const mPrime = (h * modPow(r, e, n)) % n;
  return {
    tokenMessage,
    blindedMessageHex: bigIntToHex(mPrime),
    rHex: bigIntToHex(r),
  };
};

export const unblindVoteSignature = (blindSignatureHex, rHex, nHex) => {
  const sPrime = hexToBigInt(blindSignatureHex);
  const r = hexToBigInt(rHex);
  const n = hexToBigInt(nHex);
  const rInv = modInverse(r, n);
  const s = (sPrime * rInv) % n;
  return bigIntToHex(s);
};
