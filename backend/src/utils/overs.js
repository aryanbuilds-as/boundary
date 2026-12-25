/**
 * Converts legal balls count to cricket overs string (e.g. 98 balls -> "16.2").
 */
export function ballsToOversString(legalBalls = 0) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const remBalls = safeBalls % 6;
  return `${completedOvers}.${remBalls}`;
}

/**
 * Converts legal balls count to decimal overs (e.g. 99 balls -> 16.5).
 */
export function ballsToDecimalOvers(legalBalls = 0) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  return safeBalls / 6;
}

export function calculateRunRate(runs = 0, legalBalls = 0) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function calculateStrikeRate(runs = 0, ballsFaced = 0) {
  if (!ballsFaced || ballsFaced <= 0) return 0;
  return Number(((runs * 100) / ballsFaced).toFixed(2));
}

export function calculateEconomy(runsConceded = 0, legalBallsBowled = 0) {
  if (!legalBallsBowled || legalBallsBowled <= 0) return 0;
  return Number(((runsConceded * 6) / legalBallsBowled).toFixed(2));
}
