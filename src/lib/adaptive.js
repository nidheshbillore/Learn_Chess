// Adaptive difficulty: the opponent is always pitched ABOVE your current
// rating so every game is a stretch — but capped so it stays winnable.
//
// The gap shrinks as your rating uncertainty (RD) shrinks: when we're still
// figuring out your strength we don't overshoot wildly.

const SF_ELO_FLOOR = 1320 // Stockfish's UCI_Elo limiter can't go below this
const SF_MAX_ELO = 3190
const MIN_TARGET = 600 // lowest rating we'll field (reached via Skill Level + shallow search)

// How far above the player to set the bot, per time control.
// Faster games -> slightly smaller gap (less thinking time to exploit a higher bot).
const GAP = { classic: 250, rapid: 200, blitz: 150 }

// The bot's adaptive target rating — always a stretch above you. This is the
// number we display and use for rating updates. It can now go well below 1320.
export function botEloFor(player, timeControl = 'rapid') {
  const baseGap = GAP[timeControl] ?? 200
  // Confidence factor: high RD (unsure) -> reduce the stretch a bit.
  const conf = Math.max(0.5, Math.min(1, (350 - player.rd) / 250 + 0.4))
  const target = player.rating + baseGap * conf
  return Math.round(Math.max(MIN_TARGET, Math.min(SF_MAX_ELO, target)))
}

// Translate a target rating into actual engine settings.
//  - At/above 1320: use Stockfish's real strength limiter (UCI_Elo).
//  - Below 1320: the limiter won't go lower, so weaken with a reduced Skill
//    Level (0-8), scaled to the target. (The bot still thinks for a normal
//    amount of time — strength is governed by Skill Level, not search depth.)
//    These sub-1320 numbers are approximate effective strength, not true UCI_Elo.
export function engineStrengthFor(targetRating) {
  if (targetRating >= SF_ELO_FLOOR) return { elo: targetRating, skill: 20 }
  const t = (targetRating - MIN_TARGET) / (SF_ELO_FLOOR - MIN_TARGET) // 0 (weakest) .. 1
  const skill = Math.max(0, Math.min(8, Math.round(t * 8))) // 0..8
  return { skill }
}

// A descriptive label so the UI can explain the choice.
export function difficultyLabel(playerRating, botElo) {
  const diff = botElo - playerRating
  if (diff <= 0) return 'Even'
  if (diff < 120) return 'Slight stretch'
  if (diff < 220) return 'Challenging'
  return 'Hard stretch'
}

// Opponent's nominal Glicko object for rating updates (treat bot as confident).
export function botRatingObject(botElo) {
  return { rating: botElo, rd: 50, vol: 0.06 }
}
