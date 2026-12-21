import mongoose from 'mongoose';

const callSchema = new mongoose.Schema(
  {
    callerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    activePeers: [
      {
        userId: { type: String, required: true },
        name: { type: String, default: '' },
        avatar: { type: String, default: '' },
        audioEnabled: { type: Boolean, default: true },
        videoEnabled: { type: Boolean, default: true },
        screenSharing: { type: Boolean, default: false },
      },
    ],
    isGroupCall: { type: Boolean, default: false },
    sfuRoomId: { type: String, default: '' },
    callType: {
      type: String,
      enum: ['audio', 'video'],
      required: true,
      default: 'audio',
    },
    callStatus: {
      type: String,
      enum: ['initiated', 'ringing', 'connected', 'ended', 'missed', 'rejected', 'busy'],
      default: 'initiated',
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    answeredAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    duration: { type: Number, default: 0, min: 0 },
    missedCall: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

callSchema.index({ callerId: 1, createdAt: -1 });
callSchema.index({ receiverId: 1, createdAt: -1 });
callSchema.index({ participants: 1, createdAt: -1 });

const Call = mongoose.models.Call || mongoose.model('Call', callSchema);
export default Call;
