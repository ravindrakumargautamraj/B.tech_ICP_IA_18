import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false, default: null },
    githubId: { type: String, unique: true, sparse: true },
    githubUsername: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    githubToken: { type: String, select: false, default: null },
    role: { type: String, enum: ['ADMIN', 'CREATOR'], default: 'CREATOR' },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
