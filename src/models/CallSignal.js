import mongoose from 'mongoose';

const callSignalSchema = new mongoose.Schema(
  {
    callId: { type: mongoose.Schema.Types.ObjectId, ref: 'Call', required: true, index: true },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    toUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    event: {
      type: String,
      required: true,
      enum: [
        'call:invite',
        'call:ringing',
        'call:accept',
        'call:reject',
        'call:offer',
        'call:answer',
        'call:ice-candidate',
        'call:ice-batch',
        'call:toggle-media',
        'call:missed',
        'call:busy',
        'call:end',
        'group-call:invite',
        'group-call:participants',
        'group-call:signal',
      ],
    },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    consumedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdAt: { type: Date, default: Date.now, expires: 120 },
  },
  { versionKey: false }
);

callSignalSchema.index({ toUserId: 1, createdAt: 1 });

const CallSignal = mongoose.models.CallSignal || mongoose.model('CallSignal', callSignalSchema);
export default CallSignal;
