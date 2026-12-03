const mongoose = require('mongoose');


const ballotSchema = new mongoose.Schema(
  {
    electionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Election',
      required: true,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      required: true,
      index: true,
    },
    receiptCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    sequenceIndex: {
      type: Number,
      default: 0,
      index: true,
    },
    prevHash: {
      type: String,
      default: 'GENESIS',
    },
    ballotHash: {
      type: String,
      default: null,
      index: true,
    },
    inclusionReceiptHash: {
      type: String,
      default: null,
      index: true,
    },
    protocolVersion: {
      type: String,
      enum: ['v1', 'v2-blind-chained'],
      default: 'v1',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Ballot', ballotSchema);
