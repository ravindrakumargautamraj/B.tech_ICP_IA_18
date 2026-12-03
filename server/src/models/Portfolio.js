import mongoose from 'mongoose';
const fieldSchema = new mongoose.Schema({ value: { type: String, default: '' }, isEdited: { type: Boolean, default: false } }, { _id: false });
const projectSchema = new mongoose.Schema({
  repoId: String, title: String, description: fieldSchema, tags: [String],
  repoUrl: String, liveUrl: String, visible: { type: Boolean, default: true },
  order: { type: Number, default: 0 }, score: Number
});
const portfolioSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
  slug: { type: String, unique: true, lowercase: true, trim: true },
  status: { type: String, enum: ['DRAFT','GENERATING','READY','FAILED','PUBLISHED','TAKEN_DOWN'], default: 'DRAFT' },
  headline: fieldSchema, bio: fieldSchema, projects: [projectSchema],
  templateId: { type: String, enum: ['minimal','bento','terminal'], default: 'minimal' },
  theme: { accent: { type: String, default: '#4f46e5' }, mode: { type: String, default: 'dark' } }
}, { timestamps: true });
export default mongoose.model('Portfolio', portfolioSchema);
