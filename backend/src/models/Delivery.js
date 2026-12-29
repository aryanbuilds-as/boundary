import mongoose from 'mongoose';

const wicketSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'BOWLED',
        'CAUGHT',
        'LBW',
        'RUN_OUT',
        'STUMPED',
        'HIT_WICKET',
        'OBSTRUCTING_FIELD',
        'HIT_BALL_TWICE',
        'TIMED_OUT',
        'RETIRED_OUT',
      ],
      required: true,
    },
    dismissedPlayerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', required: true },
    fielderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    assistingFielderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    isDirectHit: { type: Boolean, default: false },
    incomingBatterId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
    incomingBatterOnStrike: { type: Boolean, default: null },
    bowlerCreditedWicket: { type: Boolean, default: false },
  },
  { _id: false }
);

const deliverySchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    inningsId: { type: mongoose.Schema.Types.ObjectId, ref: 'Innings', required: true, index: true },
    sequenceNumber: { type: Number, required: true },
    overNumber: { type: Number, required: true }, // 0-indexed completed overs before this ball
    ballInOver: { type: Number, required: true }, // 1-indexed legal ball number in over (or current ball slot for extra)
    strikerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', required: true },
    nonStrikerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', required: true },
    bowlerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', required: true },
    batterRuns: { type: Number, default: 0, min: 0 },
    overthrowRuns: { type: Number, default: 0, min: 0 },
    extras: {
      wide: { type: Number, default: 0, min: 0 },
      noBall: { type: Number, default: 0, min: 0 },
      bye: { type: Number, default: 0, min: 0 },
      legBye: { type: Number, default: 0, min: 0 },
      penalty: { type: Number, default: 0, min: 0 },
    },
    totalRuns: { type: Number, required: true, min: 0 },
    isLegalDelivery: { type: Boolean, required: true },
    isBoundaryFour: { type: Boolean, default: false },
    isBoundarySix: { type: Boolean, default: false },
    wicket: { type: wicketSchema, default: null },
    retiredHurt: {
      batterPlayerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
      incomingBatterId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
      reason: { type: String, trim: true, maxlength: 200, default: null },
    },
    runSaved: {
      fielderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', default: null },
      runs: { type: Number, default: 0, min: 0 },
      verified: { type: Boolean, default: false },
    },
    // Context snapshot for deterministic pressure index
    contextBefore: {
      runs: { type: Number, default: 0 },
      wickets: { type: Number, default: 0 },
      legalBalls: { type: Number, default: 0 },
      targetRuns: { type: Number, default: null },
      oversLimit: { type: Number, default: 20 },
    },
    clientEventId: { type: String, required: true },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isUndone: { type: Boolean, default: false, index: true },
    undoneByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    undoneAt: { type: Date, default: null },
    correctionOfDeliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', default: null },
    correctionReason: { type: String, trim: true, maxlength: 400, default: null },
    correctedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    correctedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

deliverySchema.index(
  { inningsId: 1, sequenceNumber: 1 },
  { unique: true, partialFilterExpression: { isUndone: false } }
);
deliverySchema.index({ matchId: 1, clientEventId: 1 }, { unique: true });

export const Delivery = mongoose.model('Delivery', deliverySchema);
