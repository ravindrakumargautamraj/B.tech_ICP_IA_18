import mongoose from 'mongoose';

const editableStringSchema = new mongoose.Schema(
  {
    value: { type: String, default: '' },
    isEdited: { type: Boolean, default: false }
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    repoId: { type: String, default: null },
    title: { type: String, required: true, trim: true },
    description: { type: editableStringSchema, default: () => ({ value: '', isEdited: false }) },
    tags: { type: [String], default: [] },
    liveUrl: { type: String, default: '' },
    repoUrl: { type: String, default: '' },
    image: { type: String, default: '' },
    visible: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
    stars: { type: Number, default: 0 },
    language: { type: String, default: '' },
    isMissing: { type: Boolean, default: false }
  },
  { _id: true }
);

const sectionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT', 'SKILLS', 'LINKS'],
      required: true
    },
    items: { type: [mongoose.Schema.Types.Mixed], default: [] }
  },
  { _id: false }
);

const portfolioSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]{3,30}$/, 'Slug must be 3-30 lowercase letters, numbers, or hyphens']
    },
    status: {
      type: String,
      enum: ['DRAFT', 'GENERATING', 'READY', 'FAILED', 'PUBLISHED', 'TAKEN_DOWN'],
      default: 'DRAFT',
      index: true
    },
    takedownReason: { type: String, default: '' },
    takenDownAt: { type: Date, default: null },
    profile: {
      name: { type: String, default: '' },
      avatarUrl: { type: String, default: '' },
      location: { type: String, default: '' },
      blog: { type: String, default: '' },
      githubUsername: { type: String, default: '' }
    },
    headline: { type: editableStringSchema, default: () => ({ value: '', isEdited: false }) },
    bio: { type: editableStringSchema, default: () => ({ value: '', isEdited: false }) },
    languages: { type: mongoose.Schema.Types.Mixed, default: {} },
    projects: { type: [projectSchema], default: [] },
    sections: { type: [sectionSchema], default: [] },
    templateId: { type: String, default: 'minimal' },
    theme: {
      accent: { type: String, default: '#4F46E5' },
      mode: { type: String, default: 'dark' },
      fontPair: { type: String, default: 'sans' }
    },
    snapshotId: { type: mongoose.Schema.Types.ObjectId, ref: 'Snapshot' },
    lastSyncedAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.model('Portfolio', portfolioSchema);
