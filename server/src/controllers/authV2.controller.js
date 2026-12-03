const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const VoteNonce = require('../models/VoteNonce');

const getJwtSecret = () => {
  return process.env.JWT_SECRET || 'super_secret_jwt_key_campusvote_2026_change_in_production';
};

const signAccessToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role, tv: user.tokenVersion || 0, type: 'access' },
    getJwtSecret(),
    { expiresIn: '15m' }
  );
};

const signRefreshToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role, tv: user.tokenVersion || 0, type: 'refresh' },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
};

const sanitizeUserV2 = (user) => {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    studentId: user.studentId,
    role: user.role,
    department: user.department || 'Computer Science & Engineering',
    academicYear: user.academicYear || 'Student Body',
    biometricsEnrolled: user.biometricsEnrolled,
    biometricType: user.biometricType,
    hasDevicePasskey: Boolean(user.devicePublicKey),
    deviceAttestationLevel: user.deviceAttestationLevel || 'none',
    dpdpConsentGiven: Boolean(user.dpdpConsentGiven),
    dpdpConsentTimestamp: user.dpdpConsentTimestamp || null,
  };
};

exports.registerV2 = async (req, res) => {
  try {
    const {
      name,
      email,
      studentId,
      password,
      role,
      department,
      academicYear,
      adminSecretKey,
      devicePublicKey,
      deviceAttestationLevel,
      dpdpConsentGiven,
    } = req.body;

    if (!name || !email || !studentId || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, studentId, and password.',
      });
    }

    if (dpdpConsentGiven !== true) {
      return res.status(400).json({
        success: false,
        message: 'DPDP Act 2023 Compliance: Explicit user consent is required for identity enrollment and passkey registration.',
      });
    }

    if (role === 'admin') {
      const requiredKey = process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026';
      if (!adminSecretKey || adminSecretKey.trim() !== requiredKey) {
        return res.status(403).json({
          success: false,
          message: 'Invalid Admin Security Key.',
        });
      }
    }

    if (role === 'candidate') {
      const candidateKey = process.env.CANDIDATE_NOMINATION_KEY || 'CANDIDATE-NOMINATION-2026';
      const adminKey = process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026';
      if (!adminSecretKey || (adminSecretKey.trim() !== candidateKey && adminSecretKey.trim() !== adminKey)) {
        return res.status(403).json({
          success: false,
          message: 'Invalid Candidate Nomination Passkey.',
        });
      }
    }

    if (role === 'observer') {
      const observerKey = process.env.OBSERVER_AUDIT_KEY || 'OBSERVER-AUDIT-2026';
      const adminKey = process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026';
      if (!adminSecretKey || (adminSecretKey.trim() !== observerKey && adminSecretKey.trim() !== adminKey)) {
        return res.status(403).json({
          success: false,
          message: 'Invalid Independent Observer Audit Key.',
        });
      }
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanStudentId = studentId.trim().toUpperCase();

    const existing = await User.findOne({
      $or: [{ email: cleanEmail }, { studentId: cleanStudentId }],
    });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A student account with this email or Roll Number already exists.',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const validAttestationLevels = ['hardware-keystore', 'software-fallback', 'none'];
    const normalizedAttestation = validAttestationLevels.includes(deviceAttestationLevel)
      ? deviceAttestationLevel
      : (devicePublicKey ? 'software-fallback' : 'none');

    const normalizedRole = ['admin', 'observer', 'candidate', 'voter'].includes(role) ? role : 'voter';

    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      studentId: cleanStudentId,
      passwordHash,
      role: normalizedRole,
      department: department ? department.trim() : 'Computer Science & Engineering',
      academicYear: academicYear ? academicYear.trim() : 'Student Body',
      biometricsEnrolled: Boolean(devicePublicKey),
      biometricType: devicePublicKey ? 'biometric' : 'none',
      faceBiometricHash: null,
      devicePublicKey: devicePublicKey || null,
      deviceAttestationLevel: normalizedAttestation,
      dpdpConsentGiven: true,
      dpdpConsentTimestamp: new Date(),
    });

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);

    return res.status(201).json({
      success: true,
      message: 'Zero-biometric-storage DPDP-compliant registration successful.',
      token: accessToken,
      accessToken,
      refreshToken,
      expiresInSeconds: 900,
      user: sanitizeUserV2(user),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during v2 registration.',
      error: error.message,
    });
  }
};

exports.loginV2 = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email and password.',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password credentials.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password credentials.',
      });
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token: accessToken,
      accessToken,
      refreshToken,
      expiresInSeconds: 900,
      user: sanitizeUserV2(user),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during v2 login.',
      error: error.message,
    });
  }
};

exports.refreshTokenV2 = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token is required.',
      });
    }

    const decoded = jwt.verify(refreshToken, getJwtSecret());
    if (decoded.type !== 'refresh') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token type for refresh.',
      });
    }

    const user = await User.findById(decoded.id);
    if (!user || (decoded.tv || 0) !== (user.tokenVersion || 0)) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token has been revoked.',
      });
    }

    const newAccessToken = signAccessToken(user);
    return res.status(200).json({
      success: true,
      token: newAccessToken,
      accessToken: newAccessToken,
      expiresInSeconds: 900,
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired refresh token.',
    });
  }
};

exports.getMeV2 = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: sanitizeUserV2(req.user),
  });
};

exports.enrollDeviceKeyV2 = async (req, res) => {
  try {
    const { devicePublicKey, deviceAttestationLevel, dpdpConsentGiven, purgeLegacyBiometric } = req.body;

    if (!devicePublicKey) {
      return res.status(400).json({
        success: false,
        message: 'Device public key is required.',
      });
    }

    if (dpdpConsentGiven !== true && !req.user.dpdpConsentGiven) {
      return res.status(400).json({
        success: false,
        message: 'DPDP Act 2023 consent is required before binding device key.',
      });
    }

    req.user.devicePublicKey = devicePublicKey;
    req.user.deviceAttestationLevel = ['hardware-keystore', 'software-fallback'].includes(deviceAttestationLevel)
      ? deviceAttestationLevel
      : 'software-fallback';
    req.user.biometricsEnrolled = true;
    req.user.biometricType = 'biometric';
    req.user.dpdpConsentGiven = true;
    if (!req.user.dpdpConsentTimestamp) {
      req.user.dpdpConsentTimestamp = new Date();
    }

    if (purgeLegacyBiometric !== false) {
      req.user.faceBiometricHash = null;
      req.user.biometricPurgedAt = new Date();
    }

    await req.user.save();

    return res.status(200).json({
      success: true,
      message: 'Device-bound passkey enrolled and server biometric hash purged.',
      user: sanitizeUserV2(req.user),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to enroll device key.',
      error: error.message,
    });
  }
};

exports.issueDeviceChallengeV2 = async (req, res) => {
  try {
    const nonce = crypto.randomBytes(24).toString('hex').toUpperCase();
    await VoteNonce.create({
      nonce,
      purpose: 'device-auth',
      userId: req.user._id,
      expiresAt: new Date(Date.now() + 120 * 1000),
    });

    return res.status(200).json({
      success: true,
      nonce,
      expiresInSeconds: 120,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to issue challenge nonce.',
    });
  }
};

exports.revokeSessionsV2 = async (req, res) => {
  try {
    req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
    await req.user.save();
    return res.status(200).json({
      success: true,
      message: 'All active sessions and refresh tokens revoked.',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to revoke sessions.',
    });
  }
};
