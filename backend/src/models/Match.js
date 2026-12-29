import mongoose from 'mongoose';

const playingXiEntrySchema = new mongoose.Schema(
  {
    playerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', required: true },
    isCaptain: { type: Boolean, default: false },
    isWicketkeeper: { type: Boolean, default: false },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', default: null, index: true },
    isStandalone: { type: Boolean, default: false, index: true },
    matchNumber: { type: Number, default: 1 },
    title: { type: String, trim: true, maxlength: 180, default: '' },
    teamAId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
    teamBId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
    venue: { type: String, trim: true, maxlength: 160, default: '' },
    scheduledAt: { type: Date, required: true, index: true },
    format: { type: String, enum: ['T10', 'T20', 'ODI', 'CUSTOM'], default: 'T20' },
    oversPerInnings: { type: Number, required: true, min: 1, max: 100, default: 20 },
    maxOversPerBowler: { type: Number, min: 1, max: 50, default: 4 },
    playersPerTeam: { type: Number, min: 2, max: 15, default: 11 },
    status: {
      type: String,
      enum: ['SCHEDULED', 'LIVE', 'INNINGS_BREAK', 'COMPLETED', 'ABANDONED', 'POSTPONED'],
      default: 'SCHEDULED',
      index: true,
    },
    toss: {
      winnerTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
      decision: { type: String, enum: ['BAT', 'BOWL', null], default: null },
    },
    playingXiTeamA: { type: [playingXiEntrySchema], default: [] },
    playingXiTeamB: { type: [playingXiEntrySchema], default: [] },
    currentInningsNumber: { type: Number, default: 0 },
    targetRuns: { type: Number, default: null },
    result: {
      type: {
        type: String,
        enum: ['WIN_BY_RUNS', 'WIN_BY_WICKETS', 'TIE', 'NO_RESULT', 'ABANDONED', null],
        default: null,
      },
      winnerTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
      margin: { type: Number, default: null },
      summary: { type: String, default: '' },
    },
    // Lightweight snapshot for fast list views (source of truth remains Innings + Deliveries)
    summary: {
      teamAScore: { runs: { type: Number, default: 0 }, wickets: { type: Number, default: 0 }, balls: { type: Number, default: 0 }, overs: { type: String, default: '0.0' } },
      teamBScore: { runs: { type: Number, default: 0 }, wickets: { type: Number, default: 0 }, balls: { type: Number, default: 0 }, overs: { type: String, default: '0.0' } },
      battingTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
      bowlingTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
      currentRunRate: { type: Number, default: 0 },
      requiredRunRate: { type: Number, default: null },
      runsNeeded: { type: Number, default: null },
      ballsRemaining: { type: Number, default: null },
    },
    rules: {
      wideRuns: { type: Number, default: 1 },
      noBallRuns: { type: Number, default: 1 },
      superOverEnabled: { type: Boolean, default: false },
    },
    completedAt: { type: Date, default: null },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

matchSchema.index({ tournamentId: 1, status: 1, scheduledAt: 1 });
matchSchema.index({ status: 1, scheduledAt: -1 });

export const Match = mongoose.model('Match', matchSchema);
