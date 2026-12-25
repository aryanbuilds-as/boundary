import mongoose from 'mongoose';

const teamPlayerSchema = new mongoose.Schema(
  {
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true, index: true },
    playerId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayerProfile', required: true, index: true },
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', default: null, index: true },
    jerseyNumber: { type: Number, min: 0, max: 999, default: null },
    isActive: { type: Boolean, default: true },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
    addedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

teamPlayerSchema.index({ teamId: 1, playerId: 1, tournamentId: 1 }, { unique: true });

export const TeamPlayer = mongoose.model('TeamPlayer', teamPlayerSchema);
