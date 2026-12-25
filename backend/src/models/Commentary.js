import mongoose from 'mongoose';

const commentarySchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    inningsId: { type: mongoose.Schema.Types.ObjectId, ref: 'Innings', default: null },
    deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', default: null, index: true },
    overLabel: { type: String, default: '' },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    tag: {
      type: String,
      enum: ['DOT', 'RUN', 'FOUR', 'SIX', 'WICKET', 'EXTRA', 'OVER', 'INNINGS', 'RESULT', 'MANUAL'],
      default: 'RUN',
    },
    isAuto: { type: Boolean, default: true },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    editedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

commentarySchema.index({ matchId: 1, createdAt: -1 });

export const Commentary = mongoose.model('Commentary', commentarySchema);
