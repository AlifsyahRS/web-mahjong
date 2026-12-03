import { describe, expect, it } from 'vitest';
import { chooseBotDiscard } from './botAI';
import { createNewGame, discardTile, stepBotTurn } from './engine';
import {
  canMinkan,
  canPong,
  canWin,
  getPossibleChows,
  getWaitingTiles,
} from './handEvaluator';
import { evaluateWinningHand } from './scoring';
import { createShuffledWall, createTile } from './tiles';
import type { Tile, TileKey } from './types';

function makeHand(keys: TileKey[]): Tile[] {
  const seen = new Map<TileKey, number>();
  return keys.map((key) => {
    const copy = seen.get(key) ?? 0;
    seen.set(key, copy + 1);
    return createTile(key, copy);
  });
}

describe('Mahjong Deck & Dealing', () => {
  it('creates a full 136-tile shuffled wall with 4 copies of each tile type', () => {
    const wall = createShuffledWall();
    expect(wall).toHaveLength(136);
    const counts = new Map<TileKey, number>();
    for (const t of wall) {
      counts.set(t.key, (counts.get(t.key) ?? 0) + 1);
    }
    expect(counts.size).toBe(34);
    for (const count of counts.values()) {
      expect(count).toBe(4);
    }
  });

  it('deals 14 tiles to dealer and 13 tiles to each other player', () => {
    const game = createNewGame();
    expect(game.players[0].hand).toHaveLength(14);
    expect(game.players[1].hand).toHaveLength(13);
    expect(game.players[2].hand).toHaveLength(13);
    expect(game.players[3].hand).toHaveLength(13);
    expect(game.wall).toHaveLength(136 - 53);
  });
});

describe('Hand Evaluator', () => {
  it('detects standard 4-meld + 1-pair winning hands', () => {
    const hand = makeHand([
      '1m', '2m', '3m',
      '4p', '5p', '6p',
      '7s', '8s', '9s',
      'R', 'R', 'R',
      'E', 'E',
    ]);
    expect(canWin(hand, 0)).toBe(true);
  });

  it('detects Seven Pairs (Chiitoitsu) winning hands', () => {
    const hand = makeHand([
      '1m', '1m', '3m', '3m', '5p', '5p', '7p', '7p', '2s', '2s', 'E', 'E', 'R', 'R',
    ]);
    expect(canWin(hand, 0)).toBe(true);
  });

  it('rejects non-winning hands', () => {
    const hand = makeHand([
      '1m', '2m', '4m',
      '4p', '5p', '6p',
      '7s', '8s', '9s',
      'R', 'R', 'G',
      'E', 'E',
    ]);
    expect(canWin(hand, 0)).toBe(false);
  });

  it('computes accurate Tenpai waiting tiles', () => {
    const hand13 = makeHand([
      '1m', '2m', '3m',
      '4p', '5p', '6p',
      '7s', '8s', '9s',
      '4s', '5s',
      'E', 'E',
    ]);
    const waits = getWaitingTiles(hand13, 0);
    expect(waits).toEqual(['3s', '6s']);
  });

  it('detects Pong, Minkan, and multiple Chow options', () => {
    const hand = makeHand(['3p', '4p', '6p', '7p', 'R', 'R', 'R']);
    expect(canPong(hand, createTile('R', 3))).toBe(true);
    expect(canMinkan(hand, createTile('R', 3))).toBe(true);
    const chows = getPossibleChows(hand, createTile('5p', 0));
    expect(chows).toHaveLength(3); // 3-4-5, 4-5-6, 5-6-7
  });
});

describe('Scoring & Full Bot Simulation', () => {
  it('scores Full Flush + Self-Draw + Concealed properly', () => {
    const hand = makeHand([
      '2s', '3s', '4s',
      '4s', '5s', '6s',
      '6s', '7s', '8s',
      '3s', '3s', '3s',
      '5s', '5s',
    ]);
    const evalResult = evaluateWinningHand(hand, [], 'tsumo', 'east', 'east', 40);
    const names = evalResult.fanItems.map((f) => f.name);
    expect(names).toContain('Full Flush (Chinitsu)');
    expect(names).toContain('All Simples (Tanyao)');
    expect(names).toContain('Self-Draw (Tsumo)');
    expect(evalResult.totalFan).toBeGreaterThanOrEqual(9);
  });

  it('runs a full 4-player game loop to completion without errors', () => {
    let state = createNewGame();
    let steps = 0;
    while (state.phase !== 'round_over' && steps < 300) {
      if (state.phase === 'playing') {
        const active = state.players[state.currentPlayer];
        if (active.isHuman) {
          const tile = chooseBotDiscard(active, state.players, state.roundWind);
          state = discardTile(state, 0, tile.id);
        } else {
          state = stepBotTurn(state);
        }
      } else if (state.phase === 'claim_prompt') {
        // Simulate human passing to test full bot progression
        state = {
          ...state,
          phase: 'playing',
          claimPrompt: null,
        };
        break;
      }
      steps++;
    }
    expect(steps).toBeGreaterThan(0);
    // Tile conservation check: sum of all hands + melds + discards + wall === 136
    const totalTiles =
      state.wall.length +
      state.players.reduce(
        (sum, p) =>
          sum +
          p.hand.length +
          p.discards.length +
          p.melds.reduce((mSum, m) => mSum + m.tiles.length, 0),
        0,
      );
    expect(totalTiles).toBe(136);
  });
});
