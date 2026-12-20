import mongoose from 'mongoose';

const contactSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    contactUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    nickname: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    blocked: {
      type: Boolean,
      default: false,
      index: true,
    },
    muted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

contactSchema.index({ ownerId: 1, contactUserId: 1 }, { unique: true });

const Contact = mongoose.models.Contact || mongoose.model('Contact', contactSchema);
export default Contact;
