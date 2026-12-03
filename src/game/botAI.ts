import {
  buildCountArray,
  canMinkan,
  canPong,
  getPossibleChows,
  getWaitingTiles,
} from './handEvaluator';
import { ALL_TILE_KEYS, TILE_META, windToTileKey } from './tiles';
import type { BotStyle, ChowOption, Player, Tile, TileKey, Wind } from './types';

/**
 * Heuristic score for a 13-tile (or 13 - 3*melds) hand.
 * Higher score = closer to winning and better tile efficiency.
 */
function scoreHandEfficiency(
  hand: Tile[],
  meldsCount: number,
  seatWind: Wind,
  roundWind: Wind,
  visibleCounts: Map<TileKey, number>,
): number {
  const waits = getWaitingTiles(hand, meldsCount);
  if (waits.length > 0) {
    // Huge bonus for being in Tenpai (1 tile away from winning), weighted by remaining live tiles
    let liveWaits = 0;
    for (const w of waits) {
      const seen = visibleCounts.get(w) ?? 0;
      liveWaits += Math.max(0, 4 - seen);
    }
    return 500 + liveWaits * 25 + waits.length * 10;
  }

  const keys = hand.map((t) => t.key);
  const counts = buildCountArray(keys);
  let score = 0;

  const seatWindKey = windToTileKey(seatWind);
  const roundWindKey = windToTileKey(roundWind);

  // Greedy meld extraction to estimate completed melds + pairs + proto-melds
  const working = [...counts];

  // 1. Triplets
  for (let i = 0; i < 34; i++) {
    if (working[i] >= 3) {
      working[i] -= 3;
      const k = ALL_TILE_KEYS[i];
      const isValueHonor =
        TILE_META[k].suit === 'dragon' || k === seatWindKey || k === roundWindKey;
      score += isValueHonor ? 62 : 52;
    }
  }

  // 2. Sequences
  for (let s = 0; s < 3; s++) {
    const base = s * 9;
    for (let v = 0; v <= 6; v++) {
      while (working[base + v] > 0 && working[base + v + 1] > 0 && working[base + v + 2] > 0) {
        working[base + v]--;
        working[base + v + 1]--;
        working[base + v + 2]--;
        score += 50;
      }
    }
  }

  // 3. Pairs
  let pairCount = 0;
  for (let i = 0; i < 34; i++) {
    if (working[i] >= 2) {
      working[i] -= 2;
      pairCount++;
      const k = ALL_TILE_KEYS[i];
      const isValueHonor =
        TILE_META[k].suit === 'dragon' || k === seatWindKey || k === roundWindKey;
      score += pairCount === 1 ? (isValueHonor ? 28 : 22) : (isValueHonor ? 18 : 14);
    }
  }

  // 4. Proto-melds (adjacent tiles like 4-5, or gapped like 4-6)
  for (let s = 0; s < 3; s++) {
    const base = s * 9;
    // Two-sided / edge adjacent pairs
    for (let v = 0; v <= 7; v++) {
      while (working[base + v] > 0 && working[base + v + 1] > 0) {
        working[base + v]--;
        working[base + v + 1]--;
        const isEdge = v === 0 || v === 7;
        score += isEdge ? 10 : 18;
      }
    }
    // Gapped pairs (e.g., 3-5)
    for (let v = 0; v <= 6; v++) {
      while (working[base + v] > 0 && working[base + v + 2] > 0) {
        working[base + v]--;
        working[base + v + 2]--;
        score += 11;
      }
    }
  }

  // 5. Remaining isolated tiles: middle suited tiles are slightly better than terminals/honors
  for (let i = 0; i < 34; i++) {
    if (working[i] > 0) {
      if (i < 27) {
        const v = (i % 9) + 1;
        if (v >= 3 && v <= 7) score += 3 * working[i];
        else if (v === 2 || v === 8) score += 1.5 * working[i];
        else score -= 1 * working[i];
      } else {
        const k = ALL_TILE_KEYS[i];
        const isValueHonor =
          TILE_META[k].suit === 'dragon' || k === seatWindKey || k === roundWindKey;
        score += (isValueHonor ? -1 : -4) * working[i];
      }
    }
  }

  return score;
}

/**
 * Counts how many copies of each tile key are publicly visible (discards + open melds + bot's own hand).
 */
export function countVisibleTiles(
  players: Player[],
  perspectiveHand: Tile[],
): Map<TileKey, number> {
  const counts = new Map<TileKey, number>();
  const add = (key: TileKey) => counts.set(key, (counts.get(key) ?? 0) + 1);

  for (const p of players) {
    for (const t of p.discards) add(t.key);
    for (const m of p.melds) {
      for (const t of m.tiles) add(t.key);
    }
  }
  for (const t of perspectiveHand) add(t.key);
  return counts;
}

/**
 * Chooses the best tile to discard from a bot's 14-tile (or 14 - 3*melds) hand.
 */
export function chooseBotDiscard(
  bot: Player,
  allPlayers: Player[],
  roundWind: Wind,
): Tile {
  const visible = countVisibleTiles(allPlayers, bot.hand);
  const style: BotStyle = bot.botStyle ?? 'balanced';

  let bestTile = bot.hand[bot.hand.length - 1];
  let bestScore = -Infinity;

  const evaluatedKeys = new Set<TileKey>();

  for (const candidate of bot.hand) {
    if (evaluatedKeys.has(candidate.key)) continue;
    evaluatedKeys.add(candidate.key);

    const remaining = bot.hand.filter((t) => t.id !== candidate.id);
    let score = scoreHandEfficiency(
      remaining,
      bot.melds.length,
      bot.seatWind,
      roundWind,
      visible,
    );

    // Defensive bot slightly prefers discarding tiles already seen in discards (safer tiles)
    if (style === 'defensive') {
      const seen = visible.get(candidate.key) ?? 0;
      score += Math.min(seen, 3) * 1.8;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTile = candidate;
    }
  }

  return bestTile;
}

/**
 * Decides whether a bot wants to claim Pong or Kong on a discarded tile.
 */
export function shouldBotClaimPongOrKong(
  bot: Player,
  discarded: Tile,
  allPlayers: Player[],
  roundWind: Wind,
): 'kong' | 'pong' | null {
  const style: BotStyle = bot.botStyle ?? 'balanced';
  const visible = countVisibleTiles(allPlayers, bot.hand);

  const seatWindKey = windToTileKey(bot.seatWind);
  const roundWindKey = windToTileKey(roundWind);
  const isValueHonor =
    TILE_META[discarded.key].suit === 'dragon' ||
    discarded.key === seatWindKey ||
    discarded.key === roundWindKey;

  // Check Minkan (open Kong)
  if (canMinkan(bot.hand, discarded)) {
    if (isValueHonor || style === 'aggressive') return 'kong';
    if (style === 'balanced' && bot.melds.length >= 1) return 'kong';
  }

  // Check Pong
  if (!canPong(bot.hand, discarded)) return null;

  // Always pong valuable honors (Dragons, Seat/Round Wind) unless defensive and already Tenpai
  const currentWaits = getWaitingTiles(bot.hand, bot.melds.length);
  if (currentWaits.length > 0) return null; // Don't break Tenpai for a pong!

  if (isValueHonor) return 'pong';

  // Evaluate whether claiming Pong improves hand efficiency enough
  const currentScore = scoreHandEfficiency(
    bot.hand,
    bot.melds.length,
    bot.seatWind,
    roundWind,
    visible,
  );

  // Simulate removing 2 copies and picking best discard
  let removed = 0;
  const afterPong = bot.hand.filter((t) => {
    if (t.key === discarded.key && removed < 2) {
      removed++;
      return false;
    }
    return true;
  });

  let bestAfterScore = -Infinity;
  for (const cand of afterPong) {
    const rem = afterPong.filter((t) => t.id !== cand.id);
    const s = scoreHandEfficiency(rem, bot.melds.length + 1, bot.seatWind, roundWind, visible);
    if (s > bestAfterScore) bestAfterScore = s;
  }

  // Add meld value (~52) since one meld is now locked in
  const effectiveAfter = bestAfterScore + 50;
  const threshold = style === 'aggressive' ? 5 : style === 'balanced' ? 18 : 35;

  return effectiveAfter > currentScore + threshold ? 'pong' : null;
}

/**
 * Decides whether a bot (as the next player in turn order) wants to claim Chow.
 */
export function chooseBotChow(
  bot: Player,
  discarded: Tile,
  allPlayers: Player[],
  roundWind: Wind,
): ChowOption | null {
  const options = getPossibleChows(bot.hand, discarded);
  if (options.length === 0) return null;

  const currentWaits = getWaitingTiles(bot.hand, bot.melds.length);
  if (currentWaits.length > 0) return null;

  const style: BotStyle = bot.botStyle ?? 'balanced';
  if (style === 'defensive' && bot.melds.length === 0) return null;

  const visible = countVisibleTiles(allPlayers, bot.hand);
  const currentScore = scoreHandEfficiency(
    bot.hand,
    bot.melds.length,
    bot.seatWind,
    roundWind,
    visible,
  );

  let bestOption: ChowOption | null = null;
  let bestGain = -Infinity;

  for (const opt of options) {
    const removeIds = new Set([opt.handTiles[0].id, opt.handTiles[1].id]);
    const afterChow = bot.hand.filter((t) => !removeIds.has(t.id));

    let bestAfter = -Infinity;
    for (const cand of afterChow) {
      const rem = afterChow.filter((t) => t.id !== cand.id);
      const s = scoreHandEfficiency(rem, bot.melds.length + 1, bot.seatWind, roundWind, visible);
      if (s > bestAfter) bestAfter = s;
    }

    const gain = bestAfter + 48 - currentScore;
    if (gain > bestGain) {
      bestGain = gain;
      bestOption = opt;
    }
  }

  const threshold = style === 'aggressive' ? 10 : 25;
  return bestGain > threshold ? bestOption : null;
}
