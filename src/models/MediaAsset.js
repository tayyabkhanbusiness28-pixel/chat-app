import mongoose from 'mongoose';

const mediaAssetSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 140 },
    mimeType: { type: String, required: true, maxlength: 100 },
    kind: {
      type: String,
      enum: ['image', 'video', 'document', 'voice'],
      default: 'document',
    },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const MediaAsset = mongoose.models.MediaAsset || mongoose.model('MediaAsset', mediaAssetSchema);
export default MediaAsset;
