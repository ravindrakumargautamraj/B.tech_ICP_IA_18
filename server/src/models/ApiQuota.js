import mongoose from 'mongoose';

const apiQuotaSchema = new mongoose.Schema({
  tokenType: {
    type: String,
    enum: ['APP', 'USER'],
    required: true
  },
  remaining: { type: Number, required: true },
  resetAt: { type: Date },
  sampledAt: { type: Date, default: Date.now, index: true }
});

export default mongoose.model('ApiQuota', apiQuotaSchema);
