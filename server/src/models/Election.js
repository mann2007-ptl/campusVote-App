const mongoose = require('mongoose');

const electionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Election title is required'],
      trim: true,
    },
    position: {
      type: String,
      required: [true, 'Position is required (e.g. Class Representative)'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    pin: {
      type: String,
      required: [true, '6-digit PIN is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required'],
    },
    nominationEndTime: {
      type: Date,
      default: null,
    },
    endTime: {
      type: Date,
      required: [true, 'End time is required'],
    },
    eligibleDepartment: {
      type: String,
      trim: true,
      default: 'ALL',
    },
    allowNota: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ['draft', 'nomination', 'open', 'closed'],
      default: 'nomination',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    blindRsaPublic: {
      nHex: { type: String, default: null },
      eHex: { type: String, default: null },
    },
    blindRsaPrivateD: {
      type: String,
      default: null,
      select: false,
    },
    genesisHash: {
      type: String,
      default: null,
    },
    lastBallotHash: {
      type: String,
      default: null,
    },
    merkleRoot: {
      type: String,
      default: null,
    },
    ballotSequenceCounter: {
      type: Number,
      default: 0,
    },
    attestationPolicy: {
      allowSoftwareFallback: { type: Boolean, default: true },
    },
    mixBatchSize: {
      type: Number,
      default: 1,
      min: 1,
      max: 500,
    },
    governancePolicy: {
      requiredApprovals: { type: Number, default: 2, min: 1, max: 3 },
      pendingAction: {
        targetStatus: { type: String, enum: ['nomination', 'open', 'closed', null], default: null },
        requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        requestedAt: { type: Date, default: null },
        approvals: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      },
    },
  },
  {
    timestamps: true,
  }
);


electionSchema.methods.checkAutoClose = async function () {
  const now = new Date();
  if (this.status === 'open' && now > this.endTime) {
    this.status = 'closed';
    await this.save();
  }
  return this.status;
};

module.exports = mongoose.model('Election', electionSchema);
