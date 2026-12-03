import { ALL_TILE_KEYS, TILE_META, makeSuitKey } from './tiles';
import type { ChowOption, Meld, Tile, TileKey } from './types';

export interface HandDecomposition {
  isSevenPairs: boolean;
  pair: TileKey;
  concealedMelds: Array<{ type: 'triplet' | 'sequence'; keys: [TileKey, TileKey, TileKey] }>;
}

const KEY_TO_INDEX: Record<TileKey, number> = (() => {
  const map = {} as Record<TileKey, number>;
  ALL_TILE_KEYS.forEach((k, idx) => {
    map[k] = idx;
  });
  return map;
})();

export function buildCountArray(keys: TileKey[]): number[] {
  const counts = new Array<number>(34).fill(0);
  for (const key of keys) {
    counts[KEY_TO_INDEX[key]]++;
  }
  return counts;
}

function canFormMelds(
  counts: number[],
  meldsNeeded: number,
  out: Array<{ type: 'triplet' | 'sequence'; keys: [TileKey, TileKey, TileKey] }>,
): boolean {
  if (meldsNeeded === 0) return true;

  // Find first non-zero tile index
  let first = -1;
  for (let i = 0; i < 34; i++) {
    if (counts[i] > 0) {
      first = i;
      break;
    }
  }
  if (first === -1) return false;

  // Try forming a triplet
  if (counts[first] >= 3) {
    counts[first] -= 3;
    const k = ALL_TILE_KEYS[first];
    out.push({ type: 'triplet', keys: [k, k, k] });
    if (canFormMelds(counts, meldsNeeded - 1, out)) {
      counts[first] += 3;
      return true;
    }
    out.pop();
    counts[first] += 3;
  }

  // Try forming a sequence (only for suited tiles 0..26, and not 8 or 9 of a suit)
  if (first < 27 && first % 9 <= 6) {
    if (counts[first + 1] > 0 && counts[first + 2] > 0) {
      counts[first]--;
      counts[first + 1]--;
      counts[first + 2]--;
      out.push({
        type: 'sequence',
        keys: [ALL_TILE_KEYS[first], ALL_TILE_KEYS[first + 1], ALL_TILE_KEYS[first + 2]],
      });
      if (canFormMelds(counts, meldsNeeded - 1, out)) {
        counts[first]++;
        counts[first + 1]++;
        counts[first + 2]++;
        return true;
      }
      out.pop();
      counts[first]++;
      counts[first + 1]++;
      counts[first + 2]++;
    }
  }

  return false;
}

/**
 * Checks whether the concealed hand tiles (with `meldsCount` already-open/ankan melds)
 * form a valid winning Mahjong hand, returning all valid decompositions.
 */
export function getWinningDecompositions(
  handKeys: TileKey[],
  meldsCount: number,
): HandDecomposition[] {
  const expectedLength = 14 - meldsCount * 3;
  if (handKeys.length !== expectedLength) return [];

  const counts = buildCountArray(handKeys);
  const results: HandDecomposition[] = [];
  const meldsNeeded = 4 - meldsCount;

  // Standard 4 melds + 1 pair
  for (let i = 0; i < 34; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      const concealedMelds: Array<{ type: 'triplet' | 'sequence'; keys: [TileKey, TileKey, TileKey] }> = [];
      if (canFormMelds(counts, meldsNeeded, concealedMelds)) {
        results.push({
          isSevenPairs: false,
          pair: ALL_TILE_KEYS[i],
          concealedMelds,
        });
      }
      counts[i] += 2;
    }
  }

  // Seven Pairs (Chiitoitsu) when fully concealed
  if (meldsCount === 0 && handKeys.length === 14) {
    let pairs = 0;
    let valid = true;
    let firstPair: TileKey = handKeys[0];
    for (let i = 0; i < 34; i++) {
      if (counts[i] === 2) {
        if (pairs === 0) firstPair = ALL_TILE_KEYS[i];
        pairs++;
      } else if (counts[i] === 4) {
        if (pairs === 0) firstPair = ALL_TILE_KEYS[i];
        pairs += 2;
      } else if (counts[i] !== 0) {
        valid = false;
        break;
      }
    }
    if (valid && pairs === 7) {
      results.push({
        isSevenPairs: true,
        pair: firstPair,
        concealedMelds: [],
      });
    }
  }

  return results;
}

export function canWin(handTiles: Tile[], meldsCount: number): boolean {
  const keys = handTiles.map((t) => t.key);
  return getWinningDecompositions(keys, meldsCount).length > 0;
}

export function canWinWithTile(handTiles: Tile[], extraTile: Tile, meldsCount: number): boolean {
  const keys = [...handTiles.map((t) => t.key), extraTile.key];
  return getWinningDecompositions(keys, meldsCount).length > 0;
}

/**
 * Given a 13-tile (or 13 - 3*meldsCount) hand, returns all tile keys that complete a winning hand (Tenpai waits).
 */
export function getWaitingTiles(handTiles: Tile[], meldsCount: number): TileKey[] {
  const expectedLength = 13 - meldsCount * 3;
  if (handTiles.length !== expectedLength) return [];

  const baseKeys = handTiles.map((t) => t.key);
  const waits: TileKey[] = [];
  for (const candidate of ALL_TILE_KEYS) {
    if (getWinningDecompositions([...baseKeys, candidate], meldsCount).length > 0) {
      waits.push(candidate);
    }
  }
  return waits;
}

export function canPong(hand: Tile[], discarded: Tile): boolean {
  let count = 0;
  for (const t of hand) {
    if (t.key === discarded.key) count++;
    if (count >= 2) return true;
  }
  return false;
}

export function canMinkan(hand: Tile[], discarded: Tile): boolean {
  let count = 0;
  for (const t of hand) {
    if (t.key === discarded.key) count++;
    if (count >= 3) return true;
  }
  return false;
}

/**
 * Returns all distinct Chow combinations (2 tiles from hand that combine with `discarded` into a sequence).
 */
export function getPossibleChows(hand: Tile[], discarded: Tile): ChowOption[] {
  const meta = TILE_META[discarded.key];
  if (meta.suit !== 'man' && meta.suit !== 'pin' && meta.suit !== 'sou') {
    return [];
  }

  const findTile = (key: TileKey | null): Tile | undefined => {
    if (!key) return undefined;
    return hand.find((t) => t.key === key);
  };

  const v = meta.value;
  const suit = meta.suit;
  const patterns: Array<[number, number]> = [
    [v - 2, v - 1],
    [v - 1, v + 1],
    [v + 1, v + 2],
  ];

  const options: ChowOption[] = [];
  for (const [aVal, bVal] of patterns) {
    const aKey = makeSuitKey(suit, aVal);
    const bKey = makeSuitKey(suit, bVal);
    const tileA = findTile(aKey);
    const tileB = findTile(bKey);
    if (tileA && tileB && aKey && bKey) {
      const sortedKeys = [aKey, bKey, discarded.key].sort(
        (x, y) => TILE_META[x].sortOrder - TILE_META[y].sortOrder,
      ) as [TileKey, TileKey, TileKey];
      options.push({
        handTiles: [tileA, tileB],
        allKeys: sortedKeys,
      });
    }
  }

  return options;
}

/**
 * Returns tile keys for which the player holds 4 copies in their concealed hand (Ankan).
 */
export function getConcealedKongs(hand: Tile[]): TileKey[] {
  const counts = new Map<TileKey, number>();
  for (const t of hand) {
    counts.set(t.key, (counts.get(t.key) ?? 0) + 1);
  }
  const result: TileKey[] = [];
  for (const [key, count] of counts.entries()) {
    if (count === 4) result.push(key);
  }
  return result;
}

/**
 * Returns tiles in the player's concealed hand that can be added to an existing open Pong meld (Kakan).
 */
export function getAddedKongs(hand: Tile[], melds: Meld[]): Array<{ tile: Tile; meldIndex: number }> {
  const result: Array<{ tile: Tile; meldIndex: number }> = [];
  melds.forEach((meld, meldIndex) => {
    if (meld.type === 'pong') {
      const targetKey = meld.tiles[0].key;
      const match = hand.find((t) => t.key === targetKey);
      if (match) {
        result.push({ tile: match, meldIndex });
      }
    }
  });
  return result;
}
