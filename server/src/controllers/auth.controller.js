const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const signToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET || 'super_secret_jwt_key_campusvote_2026_change_in_production',
    { expiresIn: '7d' }
  );
};

exports.register = async (req, res) => {
  try {
    const {
      name,
      email,
      studentId,
      password,
      role,
      adminSecretKey,
      biometricsEnrolled,
      biometricType,
      faceBiometricHash,
    } = req.body;

    if (!name || !email || !studentId || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields: name, email, studentId, and password.',
      });
    }

    if (role === 'admin') {
      const requiredKey = process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026';
      if (!adminSecretKey || adminSecretKey.trim() !== requiredKey) {
        return res.status(403).json({
          success: false,
          message: 'Invalid Admin Security Key. Only authorized college personnel can create an Election Admin account.',
        });
      }
    }

    if (role === 'candidate') {
      const candidateKey = process.env.CANDIDATE_NOMINATION_KEY || 'CANDIDATE-NOMINATION-2026';
      const adminKey = process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026';
      if (!adminSecretKey || (adminSecretKey.trim() !== candidateKey && adminSecretKey.trim() !== adminKey)) {
        return res.status(403).json({
          success: false,
          message: 'Invalid Candidate Nomination Passkey. Please provide official clearance passkey (CANDIDATE-NOMINATION-2026) to register as a Candidate.',
        });
      }
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanStudentId = studentId.trim().toUpperCase();

    const existingEmail = await User.findOne({ email: cleanEmail });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email address already exists.',
      });
    }

    const existingStudentId = await User.findOne({ studentId: cleanStudentId });
    if (existingStudentId) {
      return res.status(400).json({
        success: false,
        message: `Roll Number "${cleanStudentId}" is already registered. Each student can only register one official voter account.`,
      });
    }

    if (biometricType === 'face' && faceBiometricHash) {
      const existingFace = await User.findOne({ faceBiometricHash });
      if (existingFace) {
        return res.status(400).json({
          success: false,
          message: `Biometric Identity Fraud Detected: This Face is already registered under Student Roll No: ${existingFace.studentId}. One student cannot register multiple accounts!`,
        });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      studentId: cleanStudentId,
      passwordHash,
      role: role === 'admin' ? 'admin' : (role === 'candidate' ? 'candidate' : 'voter'),
      biometricsEnrolled: Boolean(biometricsEnrolled),
      biometricType: biometricType || (biometricsEnrolled ? 'face' : 'none'),
      faceBiometricHash: faceBiometricHash || null,
    });

    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: 'Registration successful.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        studentId: user.studentId,
        role: user.role,
        biometricsEnrolled: user.biometricsEnrolled,
        biometricType: user.biometricType,
        faceBiometricHash: user.faceBiometricHash,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || 'credential';
      return res.status(400).json({
        success: false,
        message: `Duplicate ${field} detected. This identity has already been registered in the system.`,
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Server error during registration.',
      error: error.message,
    });
  }
};

exports.login = async (req, res) => {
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

    const token = signToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        studentId: user.studentId,
        role: user.role,
        biometricsEnrolled: user.biometricsEnrolled,
        biometricType: user.biometricType,
        faceBiometricHash: user.faceBiometricHash,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during login.',
      error: error.message,
    });
  }
};

exports.getMe = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        studentId: req.user.studentId,
        role: req.user.role,
        biometricsEnrolled: req.user.biometricsEnrolled,
        biometricType: req.user.biometricType,
        faceBiometricHash: req.user.faceBiometricHash,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile.',
      error: error.message,
    });
  }
};
