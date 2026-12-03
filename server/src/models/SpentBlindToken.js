const mongoose = require('mongoose');

const spentBlindTokenSchema = new mongoose.Schema(
  {
    electionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Election',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      trim: true,
    },
    spentAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

spentBlindTokenSchema.index({ electionId: 1, tokenHash: 1 }, { unique: true });

module.exports = mongoose.model('SpentBlindToken', spentBlindTokenSchema);
