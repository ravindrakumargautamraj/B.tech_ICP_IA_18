import mongoose from 'mongoose';

const snapshotSchema = new mongoose.Schema(
  {
    githubUsername: { type: String, required: true, unique: true, lowercase: true, index: true },
    profile: { type: mongoose.Schema.Types.Mixed, required: true },
    repos: { type: [mongoose.Schema.Types.Mixed], default: [] },
    languages: { type: mongoose.Schema.Types.Mixed, default: {} },
    contributions: { type: mongoose.Schema.Types.Mixed, default: null },
    etags: { type: mongoose.Schema.Types.Mixed, default: {} },
    fetchedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }
  },
  { timestamps: true }
);

export default mongoose.model('Snapshot', snapshotSchema);
