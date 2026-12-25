import mongoose from 'mongoose';

const manOfTheMatchAwardSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, unique: true, index: true },
    awardStatus: { type: String, enum: ['DECLARED', 'UNAVAILABLE', 'TIE'], required: true, default: 'DECLARED' },
    source: { type: String, enum: ['SYSTEM', 'ADMIN_OVERRIDE'], required: true, default: 'SYSTEM' },
    formulaVersion: { type: String, required: true, default: '1.0' },
    // Immutable original system selection snapshot
    originalCalculationId: { type: mongoose.Schema.Types.ObjectId, ref: 'MvpCalculation', required: true },
    systemGeneratedWinnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    systemGeneratedWinnerScore: { type: Number, default: null },
    systemGeneratedBreakdown: { type: mongoose.Schema.Types.Mixed, default: null },
    // Current official winner (equals systemGeneratedWinnerId until overridden by admin)
    currentOfficialWinnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    currentOfficialWinnerScore: { type: Number, default: null },
    currentOfficialBreakdown: { type: mongoose.Schema.Types.Mixed, default: null },
    selectionRuleApplied: { type: String, default: null },
    tieBreakApplied: { type: String, default: null },
    unavailableReason: { type: String, default: null },
    declaredAt: { type: Date, default: Date.now },
    overriddenAt: { type: Date, default: null },
    overriddenByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const ManOfTheMatchAward = mongoose.model('ManOfTheMatchAward', manOfTheMatchAwardSchema);
