const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    studentId: {
      type: String,
      required: [true, 'Student ID is required'],
      unique: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
    },
    role: {
      type: String,
      enum: ['admin', 'observer', 'voter', 'candidate'],
      default: 'voter',
    },
    department: {
      type: String,
      trim: true,
      default: 'Computer Science & Engineering',
    },
    academicYear: {
      type: String,
      trim: true,
      default: 'Student Body',
    },
    biometricsEnrolled: {
      type: Boolean,
      default: false,
    },
    biometricType: {
      type: String,
      enum: ['face', 'fingerprint', 'iris', 'biometric', 'none'],
      default: 'none',
    },
    faceBiometricHash: {
      type: String,
      default: null,
      index: true,
    },
    devicePublicKey: {
      type: String,
      default: null,
    },
    deviceAttestationLevel: {
      type: String,
      enum: ['hardware-keystore', 'software-fallback', 'legacy-biometric', 'none'],
      default: 'none',
    },
    dpdpConsentGiven: {
      type: Boolean,
      default: false,
    },
    dpdpConsentTimestamp: {
      type: Date,
      default: null,
    },
    biometricPurgedAt: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('User', userSchema);
