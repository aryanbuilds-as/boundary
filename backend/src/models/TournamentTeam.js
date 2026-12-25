import mongoose from 'mongoose';

const tournamentTeamSchema = new mongoose.Schema(
  {
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', required: true, index: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true, index: true },
    group: { type: String, trim: true, maxlength: 40, default: null },
    status: { type: String, enum: ['ACTIVE', 'WITHDRAWN'], default: 'ACTIVE' },
    addedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

tournamentTeamSchema.index({ tournamentId: 1, teamId: 1 }, { unique: true });

export const TournamentTeam = mongoose.model('TournamentTeam', tournamentTeamSchema);
