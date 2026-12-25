import mongoose from 'mongoose';

const mvpBenchmarksSchema = new mongoose.Schema(
  {
    parStrikeRateFirstInnings: { type: Number, default: 130 },
    parStrikeRateSecondInnings: { type: Number, default: 130 },
    parEconomyRate: { type: Number, default: 7.5 },
  },
  { _id: false }
);

const pointsSystemSchema = new mongoose.Schema(
  {
    win: { type: Number, default: 2 },
    loss: { type: Number, default: 0 },
    tie: { type: Number, default: 1 },
    noResult: { type: Number, default: 1 },
    bonusPointsEnabled: { type: Boolean, default: false },
  },
  { _id: false }
);

const tournamentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    logoUrl: { type: String, default: null },
    bannerUrl: { type: String, default: null },
    location: { type: String, trim: true, maxlength: 160, default: '' },
    format: { type: String, enum: ['T10', 'T20', 'ODI', 'CUSTOM'], default: 'T20' },
    oversPerInnings: { type: Number, required: true, min: 1, max: 100, default: 20 },
    maxOversPerBowler: { type: Number, min: 1, max: 50, default: 4 },
    playersPerTeam: { type: Number, min: 2, max: 15, default: 11 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    visibility: { type: String, enum: ['PUBLIC', 'PRIVATE', 'UNLISTED'], default: 'PUBLIC', index: true },
    status: {
      type: String,
      enum: ['DRAFT', 'UPCOMING', 'LIVE', 'COMPLETED', 'ARCHIVED'],
      default: 'UPCOMING',
      index: true,
    },
    pointsSystem: { type: pointsSystemSchema, default: () => ({}) },
    tieBreakRules: {
      type: [String],
      default: ['POINTS', 'WINS', 'NRR', 'HEAD_TO_HEAD'],
    },
    mvpBenchmarks: { type: mvpBenchmarksSchema, default: null },
    customRules: {
      wideRuns: { type: Number, default: 1 },
      noBallRuns: { type: Number, default: 1 },
      superOverEnabled: { type: Boolean, default: false },
    },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

tournamentSchema.index({ name: 'text', location: 'text' });

export const Tournament = mongoose.model('Tournament', tournamentSchema);
