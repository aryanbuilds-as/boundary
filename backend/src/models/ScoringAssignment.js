import mongoose from 'mongoose';

const scoringAssignmentSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['ACTIVE', 'REVOKED'], default: 'ACTIVE', index: true },
    assignedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedAt: { type: Date, default: Date.now },
    revokedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    revokedAt: { type: Date, default: null },
    note: { type: String, trim: true, maxlength: 300, default: null },
  },
  { timestamps: true }
);

// Only one active scorer per match in first release
scoringAssignmentSchema.index(
  { matchId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } }
);

export const ScoringAssignment = mongoose.model('ScoringAssignment', scoringAssignmentSchema);
