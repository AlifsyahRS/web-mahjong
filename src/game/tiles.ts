import type { Suit, Tile, TileKey, Wind } from './types';

export interface TileMeta {
  key: TileKey;
  suit: Suit;
  value: number;
  shortLabel: string;
  fullName: string;
  char: string;
  sortOrder: number;
}

export const ALL_TILE_KEYS: TileKey[] = [
  '1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m',
  '1p', '2p', '3p', '4p', '5p', '6p', '7p', '8p', '9p',
  '1s', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s',
  'E', 'S', 'W', 'N',
  'R', 'G', 'B',
];

const CHINESE_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

const WIND_META: Record<'E' | 'S' | 'W' | 'N', { value: number; char: string; name: string }> = {
  E: { value: 1, char: '東', name: 'East Wind' },
  S: { value: 2, char: '南', name: 'South Wind' },
  W: { value: 3, char: '西', name: 'West Wind' },
  N: { value: 4, char: '北', name: 'North Wind' },
};

const DRAGON_META: Record<'R' | 'G' | 'B', { value: number; char: string; name: string; short: string }> = {
  R: { value: 1, char: '中', name: 'Red Dragon', short: 'Red' },
  G: { value: 2, char: '發', name: 'Green Dragon', short: 'Grn' },
  B: { value: 3, char: '白', name: 'White Dragon', short: 'Wht' },
};

export const TILE_META: Record<TileKey, TileMeta> = (() => {
  const map = {} as Record<TileKey, TileMeta>;
  ALL_TILE_KEYS.forEach((key, index) => {
    if (key.endsWith('m')) {
      const value = Number(key[0]);
      map[key] = {
        key,
        suit: 'man',
        value,
        shortLabel: `${value}C`,
        fullName: `${value} of Characters`,
        char: CHINESE_NUMS[value - 1],
        sortOrder: index,
      };
    } else if (key.endsWith('p')) {
      const value = Number(key[0]);
      map[key] = {
        key,
        suit: 'pin',
        value,
        shortLabel: `${value}D`,
        fullName: `${value} of Dots`,
        char: `${value}`,
        sortOrder: index,
      };
    } else if (key.endsWith('s')) {
      const value = Number(key[0]);
      map[key] = {
        key,
        suit: 'sou',
        value,
        shortLabel: `${value}B`,
        fullName: `${value} of Bamboo`,
        char: `${value}`,
        sortOrder: index,
      };
    } else if (key === 'E' || key === 'S' || key === 'W' || key === 'N') {
      const w = WIND_META[key];
      map[key] = {
        key,
        suit: 'wind',
        value: w.value,
        shortLabel: key,
        fullName: w.name,
        char: w.char,
        sortOrder: index,
      };
    } else if (key === 'R' || key === 'G' || key === 'B') {
      const d = DRAGON_META[key];
      map[key] = {
        key,
        suit: 'dragon',
        value: d.value,
        shortLabel: d.short,
        fullName: d.name,
        char: d.char,
        sortOrder: index,
      };
    }
  });
  return map;
})();

export function windToTileKey(wind: Wind): TileKey {
  switch (wind) {
    case 'east': return 'E';
    case 'south': return 'S';
    case 'west': return 'W';
    case 'north': return 'N';
  }
}

export function windToLabel(wind: Wind): { char: string; name: string } {
  switch (wind) {
    case 'east': return { char: '東', name: 'East' };
    case 'south': return { char: '南', name: 'South' };
    case 'west': return { char: '西', name: 'West' };
    case 'north': return { char: '北', name: 'North' };
  }
}

export function createTile(key: TileKey, copyIndex: number): Tile {
  const meta = TILE_META[key];
  return {
    id: `${key}-${copyIndex}`,
    key,
    suit: meta.suit,
    value: meta.value,
  };
}

/**
 * Cryptographically strong random integer in [0, maxExclusive) using Web Crypto API.
 */
function secureRandomInt(maxExclusive: number): number {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      globalThis.crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

/**
 * Creates and shuffles a full 136-tile standard Mahjong wall (4 copies of each of the 34 tile types).
 */
export function createShuffledWall(): Tile[] {
  const deck: Tile[] = [];
  for (const key of ALL_TILE_KEYS) {
    for (let copy = 0; copy < 4; copy++) {
      deck.push(createTile(key, copy));
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => {
    const diff = TILE_META[a.key].sortOrder - TILE_META[b.key].sortOrder;
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function isSuitTile(suit: Suit): boolean {
  return suit === 'man' || suit === 'pin' || suit === 'sou';
}

export function isHonorTile(key: TileKey): boolean {
  const suit = TILE_META[key].suit;
  return suit === 'wind' || suit === 'dragon';
}

export function isTerminalOrHonor(key: TileKey): boolean {
  const meta = TILE_META[key];
  if (meta.suit === 'wind' || meta.suit === 'dragon') return true;
  return meta.value === 1 || meta.value === 9;
}

export function makeSuitKey(suit: 'man' | 'pin' | 'sou', value: number): TileKey | null {
  if (value < 1 || value > 9) return null;
  const suffix = suit === 'man' ? 'm' : suit === 'pin' ? 'p' : 's';
  return `${value}${suffix}` as TileKey;
}
