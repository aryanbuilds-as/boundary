import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    shortName: { type: String, required: true, trim: true, uppercase: true, maxlength: 8 },
    logoUrl: { type: String, default: null },
    primaryColor: { type: String, default: '#0F2544' },
    city: { type: String, trim: true, maxlength: 80, default: null },
    description: { type: String, trim: true, maxlength: 500, default: null },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

teamSchema.index({ name: 'text', shortName: 'text' });

export const Team = mongoose.model('Team', teamSchema);
