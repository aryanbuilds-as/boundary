/**
 * Strips private contact & internal account fields for public API responses.
 */
export function serializePublicUser(user) {
  if (!user) return null;
  const u = typeof user.toObject === 'function' ? user.toObject() : user;
  return {
    _id: u._id,
    name: u.name,
    username: u.username,
    avatarUrl: u.avatarUrl || null,
  };
}

export function serializeSelfUser(user) {
  if (!user) return null;
  const u = typeof user.toObject === 'function' ? user.toObject() : user;
  return {
    _id: u._id,
    name: u.name,
    username: u.username,
    email: u.email,
    accountType: u.accountType,
    avatarUrl: u.avatarUrl || null,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

/**
 * Public PlayerProfile serializer: NEVER exposes phone, normalizedPhone, or email.
 */
export function serializePublicPlayer(player) {
  if (!player) return null;
  const p = typeof player.toObject === 'function' ? player.toObject() : player;
  return {
    _id: p._id,
    fullName: p.fullName,
    playingRole: p.playingRole || null,
    jerseyNumber: p.jerseyNumber ?? null,
    battingStyle: p.battingStyle || null,
    bowlingStyle: p.bowlingStyle || null,
    photoUrl: p.photoUrl || null,
    isLinked: Boolean(p.userId),
    isProfileComplete: p.isProfileComplete !== false,
  };
}

/**
 * Admin PlayerProfile serializer: includes private contact details & claim status.
 */
export function serializeAdminPlayer(player) {
  if (!player) return null;
  const p = typeof player.toObject === 'function' ? player.toObject() : player;
  return {
    _id: p._id,
    fullName: p.fullName,
    phone: p.phone || null,
    normalizedPhone: p.normalizedPhone || null,
    email: p.email || null,
    userId: p.userId || null,
    profileStatus: p.profileStatus || (p.userId ? 'CLAIMED' : 'UNCLAIMED'),
    isProfileComplete: p.isProfileComplete !== false,
    playingRole: p.playingRole || null,
    jerseyNumber: p.jerseyNumber ?? null,
    battingStyle: p.battingStyle || null,
    bowlingStyle: p.bowlingStyle || null,
    photoUrl: p.photoUrl || null,
    dateOfBirth: p.dateOfBirth || null,
    createdByTournamentId: p.createdByTournamentId || null,
    createdByMatchId: p.createdByMatchId || null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}
