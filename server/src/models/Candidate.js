const mongoose = require('mongoose');

const candidateSchema = new mongoose.Schema(
  {
    electionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Election',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Candidate name is required'],
      trim: true,
    },
    studentId: {
      type: String,
      trim: true,
      default: '',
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
    slogan: {
      type: String,
      trim: true,
      default: '',
    },
    photoUrl: {
      type: String,
      default: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=500&q=80',
    },
    manifesto: {
      type: [String],
      default: [],
    },
    nominationStatus: {
      type: String,
      enum: ['pending', 'nominated', 'approved', 'rejected'],
      default: 'approved',
    },
    isNota: {
      type: Boolean,
      default: false,
    },
    reviewNotes: {
      type: String,
      trim: true,
      default: '',
    },
    registeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Candidate', candidateSchema);
