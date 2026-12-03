import mongoose from 'mongoose';
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, select: false },
  githubUsername: { type: String, lowercase: true, sparse: true },
  role: { type: String, enum: ['ADMIN', 'CREATOR'], default: 'CREATOR' },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
export default mongoose.model('User', userSchema);
