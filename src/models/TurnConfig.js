import mongoose from 'mongoose';

const turnConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true, index: true },
    provider: {
      type: String,
      enum: ['custom', 'metered', 'cloudflare', 'twilio'],
      default: 'custom',
    },
    turnUrl: { type: String, default: '', trim: true },
    turnUsername: { type: String, default: '', trim: true },
    turnCredential: { type: String, default: '', trim: true },
    meteredDomain: { type: String, default: '', trim: true },
    meteredApiKey: { type: String, default: '', trim: true },
    cloudflareTokenId: { type: String, default: '', trim: true },
    cloudflareApiToken: { type: String, default: '', trim: true },
    twilioSid: { type: String, default: '', trim: true },
    twilioAuthToken: { type: String, default: '', trim: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const TurnConfig = mongoose.models.TurnConfig || mongoose.model('TurnConfig', turnConfigSchema);
export default TurnConfig;
