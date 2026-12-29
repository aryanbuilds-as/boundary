import mongoose from 'mongoose';

const playerProfileSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, default: null, trim: true, maxlength: 32 },
    // Normalized E.164 number. Intentionally NOT globally unique (shared family numbers/data entry).
    // Nullable for quick-match placeholder players whose full profile is completed later.
    normalizedPhone: { type: String, default: null, trim: true, maxlength: 20, index: true },
    isProfileComplete: { type: Boolean, default: true, index: true },
    email: { type: String, lowercase: true, trim: true, default: null, maxlength: 180 },
    // One-to-one link to User when claimed/linked via secure verified flow. Null by default.
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    profileStatus: {
      type: String,
      enum: ['UNCLAIMED', 'CLAIMED'],
      default: 'UNCLAIMED',
      index: true,
    },
    playingRole: {
      type: String,
      enum: ['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER', null],
      default: null,
    },
    jerseyNumber: { type: Number, min: 0, max: 999, default: null },
    battingStyle: { type: String, trim: true, maxlength: 60, default: null },
    bowlingStyle: { type: String, trim: true, maxlength: 60, default: null },
    photoUrl: { type: String, default: null },
    dateOfBirth: { type: Date, default: null },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdByTournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', default: null, index: true },
    createdByMatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', default: null },
    phoneVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Enforce at most one User per PlayerProfile (one-to-one) while allowing many null userIds.
playerProfileSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } }
);
playerProfileSchema.index({ fullName: 'text' });

export const PlayerProfile = mongoose.model('PlayerProfile', playerProfileSchema);
