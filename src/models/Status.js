import mongoose from 'mongoose';

const statusViewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    viewedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const statusReactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    emoji: {
      type: String,
      required: true,
      trim: true,
      maxlength: 16,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const statusSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['text', 'image', 'video'],
      default: 'text',
      required: true,
      index: true,
    },
    mediaUrl: {
      type: String,
      default: '',
      trim: true,
    },
    mediaType: {
      type: String,
      default: '',
      trim: true,
    },
    text: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    caption: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    backgroundColor: {
      type: String,
      default: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 55%, #06B6D4 100%)',
      trim: true,
      maxlength: 200,
    },
    emoji: {
      type: String,
      default: '',
      trim: true,
      maxlength: 32,
    },
    privacy: {
      type: String,
      enum: ['all', 'except', 'only'],
      default: 'all',
      index: true,
    },
    excludedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    allowedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    views: [statusViewSchema],
    reactions: [statusReactionSchema],
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

// Automatic 24-hour TTL expiration in MongoDB
statusSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
statusSchema.index({ userId: 1, createdAt: -1 });
statusSchema.index({ 'views.userId': 1 });

const Status = mongoose.models.Status || mongoose.model('Status', statusSchema);
export default Status;
