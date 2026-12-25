import mongoose from 'mongoose';

const inningsSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    inningsNumber: { type: Number, required: true, enum: [1, 2, 3, 4] },
    battingTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
    bowlingTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
    oversLimit: { type: Number, required: true, min: 1 },
    maxWickets: { type: Number, default: 10 },
    targetRuns: { type: Number, default: null },
    status: { type: String, enum: ['IN_PROGRESS', 'COMPLETED'], default: 'IN_PROGRESS' },
    completionReason: {
      type: String,
      enum: ['ALL_OUT', 'OVERS_COMPLETED', 'TARGET_REACHED', 'DECLARED', 'ABANDONED', 'MANUAL', null],
      default: null,
    },
    // Current live state (computed deterministically by scoringEngine)
    totalRuns: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    extras: {
      wide: { type: Number, default: 0 },
      noBall: { type: Number, default: 0 },
      bye: { type: Number, default: 0 },
      legBye: { type: Number, default: 0 },
      penalty: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    strikerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    nonStrikerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    bowlerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    lastSequenceNumber: { type: Number, default: 0 },
    // Snapshot of scorecard state derived from deliveries
    scorecard: { type: mongoose.Schema.Types.Mixed, default: () => ({ batting: [], bowling: [], fallOfWickets: [], partnerships: [], recentDeliveries: [] }) },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

inningsSchema.index({ matchId: 1, inningsNumber: 1 }, { unique: true });

export const Innings = mongoose.model('Innings', inningsSchema);
