import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema({
  portfolioId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Portfolio',
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['VIEW', 'RESUME_DOWNLOAD', 'PROJECT_CLICK'],
    required: true
  },
  projectId: { type: String },
  referrer: { type: String },
  visitorHash: { type: String, index: true },
  at: { type: Date, default: Date.now, expires: '180d' }
});

export default mongoose.model('Event', eventSchema);
