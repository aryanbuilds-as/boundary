import mongoose from 'mongoose';

const playerProfileLinkAuditLogSchema = new mongoose.Schema(
  {
    playerProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', required: true, index: true },
    action: {
      type: String,
      enum: ['PROFILE_CREATED', 'CLAIM_INITIATED', 'CLAIM_CONFIRMED', 'ADMIN_LINK', 'UNLINKED', 'PHONE_UPDATED'],
      required: true,
    },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    previousUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    newUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    verificationMethod: { type: String, default: null },
    note: { type: String, trim: true, maxlength: 500, default: null },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false }
);

export const PlayerProfileLinkAuditLog = mongoose.model('PlayerProfileLinkAuditLog', playerProfileLinkAuditLogSchema);
