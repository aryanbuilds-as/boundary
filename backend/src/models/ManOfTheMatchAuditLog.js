import mongoose from 'mongoose';

const manOfTheMatchAuditLogSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    action: { type: String, enum: ['SYSTEM_DECLARED', 'ADMIN_OVERRIDE', 'RECALCULATED_PRESERVED'], required: true },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    originalSystemWinnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    originalSystemWinnerScore: { type: Number, default: null },
    originalSystemBreakdown: { type: mongoose.Schema.Types.Mixed, default: null },
    previousOfficialWinnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    newOfficialWinnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    oldValues: { type: mongoose.Schema.Types.Mixed, default: null },
    newValues: { type: mongoose.Schema.Types.Mixed, default: null },
    reason: { type: String, trim: true, maxlength: 800, default: null },
    formulaVersion: { type: String, required: true, default: '1.0' },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false }
);

manOfTheMatchAuditLogSchema.index({ matchId: 1, createdAt: 1 });

export const ManOfTheMatchAuditLog = mongoose.model('ManOfTheMatchAuditLog', manOfTheMatchAuditLogSchema);
