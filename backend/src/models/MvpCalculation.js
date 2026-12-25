import mongoose from 'mongoose';

const mvpCalculationSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    status: { type: String, enum: ['PROVISIONAL', 'FINAL', 'UNAVAILABLE'], required: true },
    formulaVersion: { type: String, required: true, default: '1.0' },
    benchmarks: {
      format: { type: String, required: true },
      parStrikeRateFirstInnings: { type: Number, required: true },
      parStrikeRateSecondInnings: { type: Number, required: true },
      parEconomyRate: { type: Number, required: true },
    },
    isLatest: { type: Boolean, default: true, index: true },
    isOriginalFinal: { type: Boolean, default: false },
    winningTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
    selectionRuleApplied: { type: String, default: null },
    tieBreakApplied: { type: String, default: null },
    unavailableReason: { type: String, default: null },
    systemGeneratedWinnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    playerScores: { type: [mongoose.Schema.Types.Mixed], default: [] },
    topThree: { type: [mongoose.Schema.Types.Mixed], default: [] },
    calculatedAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false }
);

mvpCalculationSchema.index({ matchId: 1, calculatedAt: -1 });

export const MvpCalculation = mongoose.model('MvpCalculation', mvpCalculationSchema);
