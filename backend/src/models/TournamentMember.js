import mongoose from 'mongoose';

const tournamentMemberSchema = new mongoose.Schema(
  {
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: {
      type: String,
      enum: ['TOURNAMENT_ADMIN'],
      default: 'TOURNAMENT_ADMIN',
    },
    status: { type: String, enum: ['ACTIVE', 'REVOKED'], default: 'ACTIVE' },
    addedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

tournamentMemberSchema.index({ tournamentId: 1, userId: 1 }, { unique: true });

export const TournamentMember = mongoose.model('TournamentMember', tournamentMemberSchema);
