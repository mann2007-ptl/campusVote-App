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
    endTime: {
      type: Date,
      required: [true, 'End time is required'],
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
