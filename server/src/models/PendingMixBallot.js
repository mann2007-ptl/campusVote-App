const mongoose = require('mongoose');

const pendingMixBallotSchema = new mongoose.Schema(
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
    },
    receiptCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    inclusionReceiptHash: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    epochBucket: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

module.exports = mongoose.model('PendingMixBallot', pendingMixBallotSchema);
