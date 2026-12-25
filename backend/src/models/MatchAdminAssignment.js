import mongoose from 'mongoose';

const matchAdminAssignmentSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    permissions: {
      type: [String],
      default: ['MANAGE_MATCH_PLAYERS', 'MANAGE_PLAYING_XI'],
    },
    status: { type: String, enum: ['ACTIVE', 'REVOKED'], default: 'ACTIVE', index: true },
    assignedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedAt: { type: Date, default: Date.now },
    revokedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

matchAdminAssignmentSchema.index(
  { matchId: 1, userId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } }
);

export const MatchAdminAssignment = mongoose.model('MatchAdminAssignment', matchAdminAssignmentSchema);
