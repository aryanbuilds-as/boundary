/**
 * Generates factual, event-based commentary text without fabricating details.
 */
export function generateDeliveryCommentary({ normalized, overLabel, strikerName, bowlerName, fielderName }) {
  const s = strikerName || 'Batter';
  const b = bowlerName || 'Bowler';
  const f = fielderName || 'Fielder';

  if (normalized.wicket) {
    const w = normalized.wicket;
    let desc = '';
    switch (w.type) {
      case 'BOWLED':
        desc = `${b} to ${s}, OUT! Bowled.`;
        break;
      case 'LBW':
        desc = `${b} to ${s}, OUT! Given LBW.`;
        break;
      case 'CAUGHT':
        desc = `${b} to ${s}, OUT! Caught by ${f}.`;
        break;
      case 'STUMPED':
        desc = `${b} to ${s}, OUT! Stumped by ${f}.`;
        break;
      case 'RUN_OUT':
        desc = `${b} to ${s}, OUT! Run out${fielderName ? ` (${f}${w.isDirectHit ? ', direct hit' : ''})` : ''}.`;
        break;
      default:
        desc = `${b} to ${s}, OUT! ${w.type.toLowerCase().replace(/_/g, ' ')}.`;
    }
    return { overLabel, text: desc, tag: 'WICKET' };
  }

  if (normalized.extras.wide > 0) {
    const extraRun = normalized.extras.wide > 1 ? ` (${normalized.totalRuns} total runs)` : '';
    return { overLabel, text: `${b} to ${s}, wide ball${extraRun}.`, tag: 'EXTRA' };
  }

  if (normalized.extras.noBall > 0) {
    const batNote = normalized.batterRuns > 0 ? ` and ${normalized.batterRuns} off the bat` : '';
    return { overLabel, text: `${b} to ${s}, no-ball${batNote} (${normalized.totalRuns} total runs).`, tag: 'EXTRA' };
  }

  if (normalized.extras.bye > 0) {
    return { overLabel, text: `${b} to ${s}, ${normalized.extras.bye} bye${normalized.extras.bye === 1 ? '' : 's'}.`, tag: 'EXTRA' };
  }

  if (normalized.extras.legBye > 0) {
    return { overLabel, text: `${b} to ${s}, ${normalized.extras.legBye} leg-bye${normalized.extras.legBye === 1 ? '' : 's'}.`, tag: 'EXTRA' };
  }

  if (normalized.isBoundarySix) {
    return { overLabel, text: `${b} to ${s}, SIX! Dispatched over the boundary.`, tag: 'SIX' };
  }

  if (normalized.isBoundaryFour) {
    return { overLabel, text: `${b} to ${s}, FOUR! Placed to the boundary.`, tag: 'FOUR' };
  }

  if (normalized.totalRuns === 0) {
    return { overLabel, text: `${b} to ${s}, no run. Dot ball.`, tag: 'DOT' };
  }

  return {
    overLabel,
    text: `${b} to ${s}, ${normalized.totalRuns} run${normalized.totalRuns === 1 ? '' : 's'}.`,
    tag: 'RUN',
  };
}
