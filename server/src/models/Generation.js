import mongoose from 'mongoose';

const stepSchema = new mongoose.Schema(
  {
    step: { type: String, required: true },
    status: { type: String, required: true },
    ms: { type: Number },
    error: { type: String }
  },
  { _id: false }
);

const generationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    username: { type: String, required: true, lowercase: true, trim: true },
    status: {
      type: String,
      enum: ['RUNNING', 'COMPLETED', 'FAILED'],
      default: 'RUNNING'
    },
    steps: { type: [stepSchema], default: [] },
    githubCalls: { type: Number, default: 0 },
    cacheHits: { type: Number, default: 0 },
    aiTokens: { type: Number, default: 0 },
    portfolioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Portfolio' },
    error: { type: String },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.model('Generation', generationSchema);
