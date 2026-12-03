import { getWinningDecompositions, type HandDecomposition } from './handEvaluator';
import { isHonorTile, isTerminalOrHonor, TILE_META, windToTileKey } from './tiles';
import type { FanItem, Meld, Tile, TileKey, Wind } from './types';

export interface ScoreEvaluation {
  fanItems: FanItem[];
  totalFan: number;
  basePoints: number;
}

function evaluateDecomposition(
  decomp: HandDecomposition,
  allTiles: Tile[],
  melds: Meld[],
  winType: 'tsumo' | 'ron',
  seatWind: Wind,
  roundWind: Wind,
  wallRemaining: number,
): ScoreEvaluation {
  const fanItems: FanItem[] = [];

  // Base win
  fanItems.push({
    name: 'Winning Hand',
    fan: 1,
    description: 'Completed a valid Mahjong hand',
  });

  // Self-draw
  if (winType === 'tsumo') {
    fanItems.push({
      name: 'Self-Draw (Tsumo)',
      fan: 1,
      description: 'Drew the winning tile from the wall',
    });
  }

  // Concealed hand (no open melds; ankan is still concealed)
  const hasOpenMeld = melds.some((m) => m.type !== 'ankan');
  if (!hasOpenMeld) {
    fanItems.push({
      name: 'Concealed Hand',
      fan: 1,
      description: 'No open melds claimed from opponents',
    });
  }

  // Seven Pairs
  if (decomp.isSevenPairs) {
    fanItems.push({
      name: 'Seven Pairs',
      fan: 2,
      description: 'Hand composed of seven pairs',
    });
  } else {
    // All Pongs / Triplets (Toitoi)
    const allConcealedTriplets = decomp.concealedMelds.every((m) => m.type === 'triplet');
    const allOpenTriplets = melds.every((m) => m.type === 'pong' || m.type === 'kong' || m.type === 'ankan');
    if (allConcealedTriplets && allOpenTriplets) {
      fanItems.push({
        name: 'All Pongs (Toitoi)',
        fan: 2,
        description: 'Every meld is a triplet or kong',
      });
    }

    // All Chows / Pinfu-style (no triplets, no honor pair)
    const allConcealedSequences = decomp.concealedMelds.every((m) => m.type === 'sequence');
    const allOpenChows = melds.every((m) => m.type === 'chow');
    if (allConcealedSequences && allOpenChows && !isHonorTile(decomp.pair)) {
      fanItems.push({
        name: 'All Chows',
        fan: 1,
        description: 'All four melds are sequences with a suited pair',
      });
    }
  }

  // All Simples (Tanyao) — no 1s, 9s, or honors
  const allSimples = allTiles.every((t) => !isTerminalOrHonor(t.key));
  if (allSimples) {
    fanItems.push({
      name: 'All Simples (Tanyao)',
      fan: 1,
      description: 'Only numbered tiles 2 through 8',
    });
  }

  // Flush / Half-Flush
  const suitsUsed = new Set<string>();
  let hasHonors = false;
  for (const t of allTiles) {
    if (t.suit === 'wind' || t.suit === 'dragon') {
      hasHonors = true;
    } else {
      suitsUsed.add(t.suit);
    }
  }
  if (suitsUsed.size === 1 && !hasHonors) {
    fanItems.push({
      name: 'Full Flush (Chinitsu)',
      fan: 6,
      description: 'Entire hand consists of a single suit',
    });
  } else if (suitsUsed.size === 1 && hasHonors) {
    fanItems.push({
      name: 'Half Flush (Honitsu)',
      fan: 3,
      description: 'Single suit combined with honor tiles',
    });
  } else if (suitsUsed.size === 0 && hasHonors) {
    fanItems.push({
      name: 'All Honors (Tsuuiisou)',
      fan: 8,
      description: 'Entire hand consists of winds and dragons',
    });
  }

  // Honor triplets (Dragons, Seat Wind, Round Wind)
  const tripletKeys: TileKey[] = [];
  for (const m of melds) {
    if (m.type === 'pong' || m.type === 'kong' || m.type === 'ankan') {
      tripletKeys.push(m.tiles[0].key);
    }
  }
  for (const cm of decomp.concealedMelds) {
    if (cm.type === 'triplet') {
      tripletKeys.push(cm.keys[0]);
    }
  }

  const seatWindKey = windToTileKey(seatWind);
  const roundWindKey = windToTileKey(roundWind);

  for (const key of tripletKeys) {
    const meta = TILE_META[key];
    if (meta.suit === 'dragon') {
      fanItems.push({
        name: `${meta.fullName} Triplet`,
        fan: 1,
        description: `Triplet or Kong of ${meta.fullName}`,
      });
    } else if (meta.suit === 'wind') {
      if (key === seatWindKey) {
        fanItems.push({
          name: `Seat Wind (${meta.fullName})`,
          fan: 1,
          description: `Triplet of your seat wind`,
        });
      }
      if (key === roundWindKey) {
        fanItems.push({
          name: `Round Wind (${meta.fullName})`,
          fan: 1,
          description: `Triplet of the prevailing round wind`,
        });
      }
    }
  }

  // Kong bonus
  const kongCount = melds.filter((m) => m.type === 'kong' || m.type === 'ankan').length;
  if (kongCount > 0) {
    fanItems.push({
      name: kongCount === 1 ? 'Kong Bonus' : `${kongCount}× Kong Bonus`,
      fan: kongCount,
      description: '+1 Fan for each declared Kong',
    });
  }

  // Last tile from wall
  if (wallRemaining === 0) {
    fanItems.push({
      name: 'Last Tile of the Wall',
      fan: 1,
      description: 'Won on the very last tile',
    });
  }

  const totalFan = fanItems.reduce((sum, item) => sum + item.fan, 0);
  // Points scale smoothly with fan, capped at 12 fan (Yakuman-style 32,000)
  const cappedFan = Math.min(totalFan, 12);
  const basePoints = Math.min(32000, 1000 * Math.pow(2, Math.min(cappedFan - 1, 5)));

  return { fanItems, totalFan, basePoints };
}

/**
 * Evaluates the highest-scoring interpretation of a winning hand.
 */
export function evaluateWinningHand(
  concealedHand: Tile[],
  melds: Meld[],
  winType: 'tsumo' | 'ron',
  seatWind: Wind,
  roundWind: Wind,
  wallRemaining: number,
): ScoreEvaluation {
  const keys = concealedHand.map((t) => t.key);
  const decomps = getWinningDecompositions(keys, melds.length);
  const allTiles = [...concealedHand, ...melds.flatMap((m) => m.tiles)];

  if (decomps.length === 0) {
    return {
      fanItems: [{ name: 'Winning Hand', fan: 1, description: 'Valid winning hand' }],
      totalFan: 1,
      basePoints: 1000,
    };
  }

  let best: ScoreEvaluation | null = null;
  for (const decomp of decomps) {
    const evaluated = evaluateDecomposition(
      decomp,
      allTiles,
      melds,
      winType,
      seatWind,
      roundWind,
      wallRemaining,
    );
    if (!best || evaluated.totalFan > best.totalFan) {
      best = evaluated;
    }
  }

  return best!;
}

/**
 * Computes net score changes for all 4 players after a win.
 */
export function calculateScoreTransfer(
  winnerIndex: number,
  dealerIndex: number,
  winType: 'tsumo' | 'ron',
  discarderIndex: number | undefined,
  basePoints: number,
): { scoreChanges: [number, number, number, number]; pointsWon: number } {
  const changes: [number, number, number, number] = [0, 0, 0, 0];
  const isWinnerDealer = winnerIndex === dealerIndex;
  const totalPayment = Math.round((isWinnerDealer ? basePoints * 1.5 : basePoints) / 100) * 100;

  if (winType === 'ron' && discarderIndex !== undefined) {
    changes[winnerIndex] = totalPayment;
    changes[discarderIndex] = -totalPayment;
    return { scoreChanges: changes, pointsWon: totalPayment };
  }

  // Tsumo: all 3 opponents split the payment (dealer pays slightly more if non-dealer wins)
  let collected = 0;
  for (let i = 0; i < 4; i++) {
    if (i === winnerIndex) continue;
    const share = isWinnerDealer
      ? Math.round(totalPayment / 3 / 100) * 100
      : i === dealerIndex
        ? Math.round((totalPayment * 0.5) / 100) * 100
        : Math.round((totalPayment * 0.25) / 100) * 100;
    changes[i] = -share;
    collected += share;
  }
  changes[winnerIndex] = collected;
  return { scoreChanges: changes, pointsWon: collected };
}
