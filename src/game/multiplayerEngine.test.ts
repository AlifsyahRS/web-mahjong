import { describe, expect, it } from 'vitest';
import {
  createMultiplayerGame,
  mpDiscardTile,
  mpSubmitClaimDecision,
  mpTimeoutPendingClaims,
  toClientView,
} from './multiplayerEngine';
import { createTile } from './tiles';
import type { SeatConfig } from './multiplayerTypes';

const FOUR_HUMANS: [SeatConfig, SeatConfig, SeatConfig, SeatConfig] = [
  { name: 'Alice', isHuman: true },
  { name: 'Bob', isHuman: true },
  { name: 'Carol', isHuman: true },
  { name: 'Dave', isHuman: true },
];

describe('Multiplayer Engine', () => {
  it('sanitizes hidden hands and wall in toClientView', () => {
    const state = createMultiplayerGame(FOUR_HUMANS);
    const viewForSeat1 = toClientView(state, 1);

    expect(viewForSeat1.mySeat).toBe(1);
    expect(viewForSeat1.wallCount).toBe(state.wall.length);
    // Seat 1 sees own 13 tiles
    expect(viewForSeat1.players[1].hand).toHaveLength(13);
    expect(viewForSeat1.players[1].handCount).toBe(13);
    // Seat 1 cannot see Alice's (0), Carol's (2), or Dave's (3) tiles
    expect(viewForSeat1.players[0].hand).toHaveLength(0);
    expect(viewForSeat1.players[0].handCount).toBe(14);
    expect(viewForSeat1.players[2].hand).toHaveLength(0);
    expect(viewForSeat1.players[2].handCount).toBe(13);
    expect(viewForSeat1.players[3].hand).toHaveLength(0);
    expect(viewForSeat1.players[3].handCount).toBe(13);
  });

  it('resolves simultaneous multi-human claims with strict priority (Pong beats Chow)', () => {
    const state = createMultiplayerGame(FOUR_HUMANS);

    // Craft a controlled situation:
    // Seat 0 (Alice) discards 5m
    const discard5m = createTile('5m', 0);
    state.players[0].hand = [discard5m, ...state.players[0].hand.slice(0, 13)];

    // Seat 1 (Bob, next player) can Chow 4m-5m-6m
    state.players[1].hand = [
      createTile('4m', 0),
      createTile('6m', 0),
      createTile('1p', 0),
      createTile('2p', 0),
      createTile('3p', 0),
      createTile('7p', 0),
      createTile('8p', 0),
      createTile('9p', 0),
      createTile('1s', 0),
      createTile('2s', 0),
      createTile('3s', 0),
      createTile('E', 0),
      createTile('S', 0),
    ];

    // Seat 2 (Carol) can Pong 5m
    state.players[2].hand = [
      createTile('5m', 1),
      createTile('5m', 2),
      createTile('1p', 1),
      createTile('2p', 1),
      createTile('3p', 1),
      createTile('7p', 1),
      createTile('8p', 1),
      createTile('9p', 1),
      createTile('1s', 1),
      createTile('2s', 1),
      createTile('3s', 1),
      createTile('W', 0),
      createTile('N', 0),
    ];

    // Seat 3 (Dave) has no claim on 5m
    state.players[3].hand = [
      createTile('1s', 2),
      createTile('2s', 2),
      createTile('3s', 2),
      createTile('4s', 0),
      createTile('5s', 0),
      createTile('6s', 0),
      createTile('7s', 0),
      createTile('8s', 0),
      createTile('9s', 0),
      createTile('E', 1),
      createTile('S', 1),
      createTile('W', 1),
      createTile('N', 1),
    ];

    const afterDiscard = mpDiscardTile(state, 0, discard5m.id, 1000);
    expect(afterDiscard.phase).toBe('claim_prompt');
    expect(afterDiscard.pendingClaims[1]?.chowOptions.length).toBeGreaterThan(0);
    expect(afterDiscard.pendingClaims[2]?.canPong).toBe(true);
    expect(afterDiscard.pendingClaims[3]).toBeUndefined();

    // Bob chooses Chow first -> still waiting for Carol!
    const bobChowOpt = afterDiscard.pendingClaims[1].chowOptions[0];
    const afterBob = mpSubmitClaimDecision(afterDiscard, 1, { type: 'chow', option: bobChowOpt });
    expect(afterBob.phase).toBe('claim_prompt');

    // Carol chooses Pong -> Pong beats Chow! Carol gets the meld and becomes active player
    const afterCarol = mpSubmitClaimDecision(afterBob, 2, { type: 'pong' });
    expect(afterCarol.phase).toBe('playing');
    expect(afterCarol.currentPlayer).toBe(2);
    expect(afterCarol.players[2].melds).toHaveLength(1);
    expect(afterCarol.players[2].melds[0].type).toBe('pong');
  });

  it('auto-passes pending claims on timeout and advances to next player', () => {
    const state = createMultiplayerGame(FOUR_HUMANS);
    const discard5m = createTile('5m', 0);
    state.players[0].hand = [discard5m, ...state.players[0].hand.slice(0, 13)];
    state.players[2].hand = [
      createTile('5m', 1),
      createTile('5m', 2),
      ...state.players[2].hand.slice(0, 11),
    ];

    const afterDiscard = mpDiscardTile(state, 0, discard5m.id, 1000);
    expect(afterDiscard.phase).toBe('claim_prompt');

    const afterTimeout = mpTimeoutPendingClaims(afterDiscard);
    expect(afterTimeout.phase).toBe('playing');
    expect(afterTimeout.currentPlayer).toBe(1);
    expect(afterTimeout.players[1].hand).toHaveLength(14);
  });
});
