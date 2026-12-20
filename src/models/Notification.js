import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    type: {
      type: String,
      enum: ['message', 'group_invite', 'reaction', 'system'],
      default: 'message',
    },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, default: '', maxlength: 300 },
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', default: null },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export default Notification;
