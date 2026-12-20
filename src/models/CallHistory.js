import mongoose from 'mongoose';

const callHistorySchema = new mongoose.Schema(
  {
    callId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Call',
      default: null,
    },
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
    isGroupCall: { type: Boolean, default: false },
    callType: {
      type: String,
      enum: ['audio', 'video'],
      required: true,
      default: 'audio',
      index: true,
    },
    callStatus: {
      type: String,
      enum: ['initiated', 'ringing', 'connected', 'ended', 'missed', 'rejected', 'busy'],
      default: 'initiated',
      index: true,
    },
    duration: { type: Number, default: 0, min: 0 },
    missedCall: { type: Boolean, default: false, index: true },
    startedAt: { type: Date, default: Date.now, index: true },
    endedAt: { type: Date, default: null },
    deletedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
  },
  { timestamps: true }
);

callHistorySchema.index({ callId: 1 }, { unique: true, sparse: true });
callHistorySchema.index({ callerId: 1, startedAt: -1 });
callHistorySchema.index({ receiverId: 1, startedAt: -1 });
callHistorySchema.index({ participants: 1, startedAt: -1 });
callHistorySchema.index({ callType: 1, callStatus: 1, createdAt: -1 });

const CallHistory = mongoose.models.CallHistory || mongoose.model('CallHistory', callHistorySchema);
export default CallHistory;
