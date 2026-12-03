import {
  chooseBotChow,
  chooseBotDiscard,
  shouldBotClaimPongOrKong,
} from './botAI';
import {
  canMinkan,
  canPong,
  canWin,
  canWinWithTile,
  getAddedKongs,
  getConcealedKongs,
  getPossibleChows,
} from './handEvaluator';
import type { ClientGameState, ClientPlayer, SeatConfig } from './multiplayerTypes';
import { calculateScoreTransfer, evaluateWinningHand } from './scoring';
import { createShuffledWall, sortTiles } from './tiles';
import type {
  ActionBanner,
  ChowOption,
  GamePhase,
  GameState,
  HumanClaimPrompt,
  Player,
  RoundResult,
  Tile,
  TileKey,
  Wind,
} from './types';

const WINDS_ORDER: Wind[] = ['east', 'south', 'west', 'north'];

export type ClaimDecision =
  | { type: 'win' }
  | { type: 'kong' }
  | { type: 'pong' }
  | { type: 'chow'; option: ChowOption }
  | { type: 'pass' };

export interface MultiplayerGameState {
  players: [Player, Player, Player, Player];
  wall: Tile[];
  currentPlayer: number;
  dealerIndex: number;
  roundWind: Wind;
  roundNumber: number;
  phase: GamePhase;
  lastDiscard: {
    tile: Tile;
    playerIndex: number;
  } | null;
  /** Human seats that still need to respond to the current discard */
  pendingClaims: Record<number, HumanClaimPrompt>;
  /** Collected decisions from bots (immediate) and humans (as they respond) */
  claimDecisions: Record<number, ClaimDecision>;
  claimDeadlineMs: number | null;
  roundResult: RoundResult | null;
  banner: ActionBanner | null;
  turnCount: number;
}

let mpBannerSeq = 1;

function makeBanner(playerIndex: number, text: string): ActionBanner {
  return { id: mpBannerSeq++, playerIndex, text };
}

function getSeatWind(playerIndex: number, dealerIndex: number): Wind {
  return WINDS_ORDER[(playerIndex - dealerIndex + 4) % 4];
}

function clonePlayers(players: [Player, Player, Player, Player]): [Player, Player, Player, Player] {
  return [
    { ...players[0], hand: [...players[0].hand], melds: [...players[0].melds], discards: [...players[0].discards] },
    { ...players[1], hand: [...players[1].hand], melds: [...players[1].melds], discards: [...players[1].discards] },
    { ...players[2], hand: [...players[2].hand], melds: [...players[2].melds], discards: [...players[2].discards] },
    { ...players[3], hand: [...players[3].hand], melds: [...players[3].melds], discards: [...players[3].discards] },
  ];
}

export const CLAIM_TIMEOUT_MS = 15000;

export function createMultiplayerGame(seats: [SeatConfig, SeatConfig, SeatConfig, SeatConfig]): MultiplayerGameState {
  return dealMultiplayerRound(seats, [25000, 25000, 25000, 25000], 0, 'east', 1);
}

export function startNextMultiplayerRound(prev: MultiplayerGameState): MultiplayerGameState {
  const seats: [SeatConfig, SeatConfig, SeatConfig, SeatConfig] = [
    { name: prev.players[0].name, isHuman: prev.players[0].isHuman, botStyle: prev.players[0].botStyle },
    { name: prev.players[1].name, isHuman: prev.players[1].isHuman, botStyle: prev.players[1].botStyle },
    { name: prev.players[2].name, isHuman: prev.players[2].isHuman, botStyle: prev.players[2].botStyle },
    { name: prev.players[3].name, isHuman: prev.players[3].isHuman, botStyle: prev.players[3].botStyle },
  ];

  const scores: [number, number, number, number] = [
    prev.players[0].score,
    prev.players[1].score,
    prev.players[2].score,
    prev.players[3].score,
  ];

  const dealerWon =
    prev.roundResult?.type === 'win' && prev.roundResult.winnerIndex === prev.dealerIndex;

  let nextDealer = prev.dealerIndex;
  let nextRoundNumber = prev.roundNumber;
  let nextRoundWind = prev.roundWind;

  if (!dealerWon) {
    nextDealer = (prev.dealerIndex + 1) % 4;
    if (prev.roundNumber < 4) {
      nextRoundNumber = prev.roundNumber + 1;
    } else {
      nextRoundNumber = 1;
      const windIdx = WINDS_ORDER.indexOf(prev.roundWind);
      nextRoundWind = WINDS_ORDER[(windIdx + 1) % 4];
    }
  }

  return dealMultiplayerRound(seats, scores, nextDealer, nextRoundWind, nextRoundNumber);
}

function dealMultiplayerRound(
  seats: [SeatConfig, SeatConfig, SeatConfig, SeatConfig],
  scores: [number, number, number, number],
  dealerIndex: number,
  roundWind: Wind,
  roundNumber: number,
): MultiplayerGameState {
  const wall = createShuffledWall();

  const players = seats.map((cfg, idx): Player => {
    const hand = sortTiles(wall.splice(0, 13));
    return {
      id: idx,
      name: cfg.name,
      isHuman: cfg.isHuman,
      botStyle: cfg.botStyle,
      seatWind: getSeatWind(idx, dealerIndex),
      hand,
      melds: [],
      discards: [],
      score: scores[idx],
      justDrawnId: null,
    };
  }) as [Player, Player, Player, Player];

  const openingTile = wall.shift()!;
  players[dealerIndex].hand = sortTiles([...players[dealerIndex].hand, openingTile]);
  players[dealerIndex].justDrawnId = openingTile.id;

  return {
    players,
    wall,
    currentPlayer: dealerIndex,
    dealerIndex,
    roundWind,
    roundNumber,
    phase: 'playing',
    lastDiscard: null,
    pendingClaims: {},
    claimDecisions: {},
    claimDeadlineMs: null,
    roundResult: null,
    banner: makeBanner(dealerIndex, `${players[dealerIndex].name}'s Opening Turn`),
    turnCount: 1,
  };
}

function resolveExhaustiveDraw(state: MultiplayerGameState): MultiplayerGameState {
  return {
    ...state,
    phase: 'round_over',
    pendingClaims: {},
    claimDecisions: {},
    claimDeadlineMs: null,
    roundResult: {
      type: 'draw',
      scoreChanges: [0, 0, 0, 0],
    },
    banner: makeBanner(state.currentPlayer, 'Wall Exhausted — Draw'),
  };
}

function drawTileForPlayer(state: MultiplayerGameState, playerIndex: number): MultiplayerGameState {
  if (state.wall.length === 0) {
    return resolveExhaustiveDraw(state);
  }

  const wall = [...state.wall];
  const drawn = wall.shift()!;
  const players = clonePlayers(state.players);
  players[playerIndex].hand = sortTiles([...players[playerIndex].hand, drawn]);
  players[playerIndex].justDrawnId = drawn.id;

  return {
    ...state,
    players,
    wall,
    currentPlayer: playerIndex,
    phase: 'playing',
    pendingClaims: {},
    claimDecisions: {},
    claimDeadlineMs: null,
    turnCount: state.turnCount + 1,
  };
}

function resolveWin(
  state: MultiplayerGameState,
  winnerIndex: number,
  winType: 'tsumo' | 'ron',
  discarderIndex: number | undefined,
  winningTile: Tile,
): MultiplayerGameState {
  const players = clonePlayers(state.players);
  const winner = players[winnerIndex];

  if (winType === 'ron' && discarderIndex !== undefined) {
    const discPile = players[discarderIndex].discards;
    if (discPile.length > 0 && discPile[discPile.length - 1].id === winningTile.id) {
      discPile.pop();
    }
    winner.hand = sortTiles([...winner.hand, winningTile]);
  }

  const evaluation = evaluateWinningHand(
    winner.hand,
    winner.melds,
    winType,
    winner.seatWind,
    state.roundWind,
    state.wall.length,
  );

  const { scoreChanges, pointsWon } = calculateScoreTransfer(
    winnerIndex,
    state.dealerIndex,
    winType,
    discarderIndex,
    evaluation.basePoints,
  );

  for (let i = 0; i < 4; i++) {
    players[i].score += scoreChanges[i];
  }

  return {
    ...state,
    players,
    currentPlayer: winnerIndex,
    phase: 'round_over',
    pendingClaims: {},
    claimDecisions: {},
    claimDeadlineMs: null,
    roundResult: {
      type: 'win',
      winnerIndex,
      winType,
      discarderIndex,
      winningTile,
      fanItems: evaluation.fanItems,
      totalFan: evaluation.totalFan,
      pointsWon,
      scoreChanges,
    },
    banner: makeBanner(
      winnerIndex,
      `${winner.name} wins by ${winType === 'tsumo' ? 'Self-Draw (Tsumo)' : 'Discard (Ron)'}!`,
    ),
  };
}

function executePong(state: MultiplayerGameState, claimerIndex: number): MultiplayerGameState {
  const last = state.lastDiscard;
  if (!last) return state;

  const players = clonePlayers(state.players);
  const discarder = players[last.playerIndex];
  const claimer = players[claimerIndex];

  const claimedTile = discarder.discards.pop();
  if (!claimedTile) return state;

  const matched: Tile[] = [];
  const remaining: Tile[] = [];
  for (const t of claimer.hand) {
    if (t.key === claimedTile.key && matched.length < 2) {
      matched.push(t);
    } else {
      remaining.push(t);
    }
  }

  claimer.hand = sortTiles(remaining);
  claimer.justDrawnId = null;
  claimer.melds.push({
    type: 'pong',
    tiles: [matched[0], matched[1], claimedTile],
    fromPlayer: last.playerIndex,
  });

  return {
    ...state,
    players,
    currentPlayer: claimerIndex,
    phase: 'playing',
    lastDiscard: null,
    pendingClaims: {},
    claimDecisions: {},
    claimDeadlineMs: null,
    banner: makeBanner(claimerIndex, `${claimer.name}: PONG!`),
  };
}

function executeMinkan(state: MultiplayerGameState, claimerIndex: number): MultiplayerGameState {
  const last = state.lastDiscard;
  if (!last) return state;

  const players = clonePlayers(state.players);
  const discarder = players[last.playerIndex];
  const claimer = players[claimerIndex];

  const claimedTile = discarder.discards.pop();
  if (!claimedTile) return state;

  const matched: Tile[] = [];
  const remaining: Tile[] = [];
  for (const t of claimer.hand) {
    if (t.key === claimedTile.key && matched.length < 3) {
      matched.push(t);
    } else {
      remaining.push(t);
    }
  }

  claimer.hand = sortTiles(remaining);
  claimer.justDrawnId = null;
  claimer.melds.push({
    type: 'kong',
    tiles: [matched[0], matched[1], matched[2], claimedTile],
    fromPlayer: last.playerIndex,
  });

  const nextState: MultiplayerGameState = {
    ...state,
    players,
    currentPlayer: claimerIndex,
    phase: 'playing',
    lastDiscard: null,
    pendingClaims: {},
    claimDecisions: {},
    claimDeadlineMs: null,
    banner: makeBanner(claimerIndex, `${claimer.name}: KONG!`),
  };

  return drawTileForPlayer(nextState, claimerIndex);
}

function executeChow(
  state: MultiplayerGameState,
  claimerIndex: number,
  option: ChowOption,
): MultiplayerGameState {
  const last = state.lastDiscard;
  if (!last) return state;

  const players = clonePlayers(state.players);
  const discarder = players[last.playerIndex];
  const claimer = players[claimerIndex];

  const claimedTile = discarder.discards.pop();
  if (!claimedTile) return state;

  const removeIds = new Set([option.handTiles[0].id, option.handTiles[1].id]);
  claimer.hand = sortTiles(claimer.hand.filter((t) => !removeIds.has(t.id)));
  claimer.justDrawnId = null;

  const meldTiles = sortTiles([option.handTiles[0], option.handTiles[1], claimedTile]);
  claimer.melds.push({
    type: 'chow',
    tiles: meldTiles,
    fromPlayer: last.playerIndex,
  });

  return {
    ...state,
    players,
    currentPlayer: claimerIndex,
    phase: 'playing',
    lastDiscard: null,
    pendingClaims: {},
    claimDecisions: {},
    claimDeadlineMs: null,
    banner: makeBanner(claimerIndex, `${claimer.name}: CHOW!`),
  };
}

/**
 * Resolves all collected claim decisions in strict Mahjong priority:
 * 1. Ron (closest counter-clockwise to discarder)
 * 2. Kong / Pong
 * 3. Chow (next player only)
 * 4. Advance & draw for next player
 */
export function resolveCollectedClaims(state: MultiplayerGameState): MultiplayerGameState {
  const last = state.lastDiscard;
  if (!last) return state;

  const { tile, playerIndex: discarderIndex } = last;

  // 1. Ron (Win)
  for (let offset = 1; offset <= 3; offset++) {
    const idx = (discarderIndex + offset) % 4;
    if (state.claimDecisions[idx]?.type === 'win') {
      return resolveWin(state, idx, 'ron', discarderIndex, tile);
    }
  }

  // 2. Kong / Pong
  for (let offset = 1; offset <= 3; offset++) {
    const idx = (discarderIndex + offset) % 4;
    const dec = state.claimDecisions[idx];
    if (dec?.type === 'kong' && state.wall.length > 0) {
      return executeMinkan(state, idx);
    }
    if (dec?.type === 'pong') {
      return executePong(state, idx);
    }
  }

  // 3. Chow (next player only)
  const nextIdx = (discarderIndex + 1) % 4;
  const nextDec = state.claimDecisions[nextIdx];
  if (nextDec?.type === 'chow') {
    return executeChow(state, nextIdx, nextDec.option);
  }

  // 4. Nobody claimed -> next player draws
  return drawTileForPlayer(state, nextIdx);
}

/**
 * Active player discards a tile. Computes claim prompts for all eligible human players
 * and immediate decisions for all bots.
 */
export function mpDiscardTile(
  state: MultiplayerGameState,
  playerIndex: number,
  tileId: string,
  nowMs: number = Date.now(),
): MultiplayerGameState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex) {
    return state;
  }

  const players = clonePlayers(state.players);
  const active = players[playerIndex];
  const tileIdx = active.hand.findIndex((t) => t.id === tileId);
  if (tileIdx === -1) return state;

  const [discarded] = active.hand.splice(tileIdx, 1);
  active.hand = sortTiles(active.hand);
  active.justDrawnId = null;
  active.discards.push(discarded);

  const pendingClaims: Record<number, HumanClaimPrompt> = {};
  const claimDecisions: Record<number, ClaimDecision> = {};

  for (let offset = 1; offset <= 3; offset++) {
    const idx = (playerIndex + offset) % 4;
    const p = players[idx];
    const isNext = offset === 1;

    if (p.isHuman) {
      const canWinDiscard = canWinWithTile(p.hand, discarded, p.melds.length);
      const canKongDiscard = state.wall.length > 0 && canMinkan(p.hand, discarded);
      const canPongDiscard = canPong(p.hand, discarded);
      const chowOptions = isNext ? getPossibleChows(p.hand, discarded) : [];

      if (canWinDiscard || canKongDiscard || canPongDiscard || chowOptions.length > 0) {
        pendingClaims[idx] = {
          discardedTile: discarded,
          discarderIndex: playerIndex,
          canWin: canWinDiscard,
          canKong: canKongDiscard,
          canPong: canPongDiscard,
          chowOptions,
        };
      } else {
        claimDecisions[idx] = { type: 'pass' };
      }
    } else {
      // Bot evaluates claim immediately
      if (canWinWithTile(p.hand, discarded, p.melds.length)) {
        claimDecisions[idx] = { type: 'win' };
      } else {
        const pk = shouldBotClaimPongOrKong(p, discarded, players, state.roundWind);
        if (pk === 'kong' && state.wall.length > 0) {
          claimDecisions[idx] = { type: 'kong' };
        } else if (pk === 'pong') {
          claimDecisions[idx] = { type: 'pong' };
        } else if (isNext) {
          const chowOpt = chooseBotChow(p, discarded, players, state.roundWind);
          claimDecisions[idx] = chowOpt ? { type: 'chow', option: chowOpt } : { type: 'pass' };
        } else {
          claimDecisions[idx] = { type: 'pass' };
        }
      }
    }
  }

  const afterDiscard: MultiplayerGameState = {
    ...state,
    players,
    lastDiscard: { tile: discarded, playerIndex },
    pendingClaims,
    claimDecisions,
    claimDeadlineMs: Object.keys(pendingClaims).length > 0 ? nowMs + CLAIM_TIMEOUT_MS : null,
    phase: Object.keys(pendingClaims).length > 0 ? 'claim_prompt' : 'playing',
  };

  if (Object.keys(pendingClaims).length === 0) {
    return resolveCollectedClaims(afterDiscard);
  }

  return afterDiscard;
}

/**
 * Records a human player's response during the claim_prompt phase.
 * Resolves immediately once all pending humans have responded.
 */
export function mpSubmitClaimDecision(
  state: MultiplayerGameState,
  playerIndex: number,
  decision: ClaimDecision,
): MultiplayerGameState {
  if (state.phase !== 'claim_prompt') return state;
  const prompt = state.pendingClaims[playerIndex];
  if (!prompt) return state;

  // Validate decision against player's prompt
  if (decision.type === 'win' && !prompt.canWin) return state;
  if (decision.type === 'kong' && !prompt.canKong) return state;
  if (decision.type === 'pong' && !prompt.canPong) return state;
  if (decision.type === 'chow' && prompt.chowOptions.length === 0) return state;

  const nextPending = { ...state.pendingClaims };
  delete nextPending[playerIndex];

  const nextDecisions: Record<number, ClaimDecision> = {
    ...state.claimDecisions,
    [playerIndex]: decision,
  };

  const updated: MultiplayerGameState = {
    ...state,
    pendingClaims: nextPending,
    claimDecisions: nextDecisions,
  };

  // If no pending human claims remain, resolve immediately!
  if (Object.keys(nextPending).length === 0) {
    return resolveCollectedClaims(updated);
  }

  return updated;
}

/**
 * Auto-passes all remaining pending human claims (used when the claim countdown expires).
 */
export function mpTimeoutPendingClaims(state: MultiplayerGameState): MultiplayerGameState {
  if (state.phase !== 'claim_prompt') return state;
  const nextDecisions = { ...state.claimDecisions };
  for (const seatStr of Object.keys(state.pendingClaims)) {
    nextDecisions[Number(seatStr)] = { type: 'pass' };
  }
  return resolveCollectedClaims({
    ...state,
    pendingClaims: {},
    claimDecisions: nextDecisions,
    claimDeadlineMs: null,
  });
}

export function mpDeclareTsumo(state: MultiplayerGameState, playerIndex: number): MultiplayerGameState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex) return state;
  const player = state.players[playerIndex];
  if (!canWin(player.hand, player.melds.length)) return state;
  const winningTile =
    player.hand.find((t) => t.id === player.justDrawnId) ?? player.hand[player.hand.length - 1];
  return resolveWin(state, playerIndex, 'tsumo', undefined, winningTile);
}

export function mpDeclareConcealedKong(
  state: MultiplayerGameState,
  playerIndex: number,
  tileKey: TileKey,
): MultiplayerGameState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex || state.wall.length === 0) {
    return state;
  }
  const players = clonePlayers(state.players);
  const player = players[playerIndex];
  const matching = player.hand.filter((t) => t.key === tileKey);
  if (matching.length !== 4) return state;

  player.hand = sortTiles(player.hand.filter((t) => t.key !== tileKey));
  player.justDrawnId = null;
  player.melds.push({ type: 'ankan', tiles: matching });

  return drawTileForPlayer(
    {
      ...state,
      players,
      banner: makeBanner(playerIndex, `${player.name}: CONCEALED KONG!`),
    },
    playerIndex,
  );
}

export function mpDeclareAddedKong(
  state: MultiplayerGameState,
  playerIndex: number,
  meldIndex: number,
  tileId: string,
): MultiplayerGameState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex || state.wall.length === 0) {
    return state;
  }
  const players = clonePlayers(state.players);
  const player = players[playerIndex];
  const meld = player.melds[meldIndex];
  const tileIdx = player.hand.findIndex((t) => t.id === tileId);
  if (!meld || meld.type !== 'pong' || tileIdx === -1) return state;

  const [tile] = player.hand.splice(tileIdx, 1);
  if (tile.key !== meld.tiles[0].key) return state;

  player.hand = sortTiles(player.hand);
  player.justDrawnId = null;
  player.melds[meldIndex] = {
    ...meld,
    type: 'kong',
    tiles: [...meld.tiles, tile],
  };

  return drawTileForPlayer(
    {
      ...state,
      players,
      banner: makeBanner(playerIndex, `${player.name}: ADDED KONG!`),
    },
    playerIndex,
  );
}

export function mpStepBotTurn(
  state: MultiplayerGameState,
  nowMs: number = Date.now(),
): MultiplayerGameState {
  if (state.phase !== 'playing') return state;
  const bot = state.players[state.currentPlayer];
  if (bot.isHuman) return state;

  if (canWin(bot.hand, bot.melds.length)) {
    return mpDeclareTsumo(state, bot.id);
  }

  if (state.wall.length > 0) {
    const ankanKeys = getConcealedKongs(bot.hand);
    if (ankanKeys.length > 0) {
      return mpDeclareConcealedKong(state, bot.id, ankanKeys[0]);
    }
    const addedKongs = getAddedKongs(bot.hand, bot.melds);
    if (addedKongs.length > 0) {
      return mpDeclareAddedKong(state, bot.id, addedKongs[0].meldIndex, addedKongs[0].tile.id);
    }
  }

  const chosen = chooseBotDiscard(bot, state.players, state.roundWind);
  return mpDiscardTile(state, bot.id, chosen.id, nowMs);
}

/**
 * Produces a sanitized client view for `viewerSeat` so opponents' hidden tiles
 * and the remaining wall are NEVER sent over the network.
 */
export function toClientView(state: MultiplayerGameState, viewerSeat: number): ClientGameState {
  const revealAll = state.phase === 'round_over';
  const players = state.players.map((p): ClientPlayer => {
    const showHand = revealAll || p.id === viewerSeat;
    return {
      id: p.id,
      name: p.name,
      isHuman: p.isHuman,
      seatWind: p.seatWind,
      hand: showHand ? p.hand : [],
      handCount: p.hand.length,
      melds: p.melds,
      discards: p.discards,
      score: p.score,
      justDrawnId: showHand ? p.justDrawnId : null,
    };
  }) as [ClientPlayer, ClientPlayer, ClientPlayer, ClientPlayer];

  const myClaimPrompt = state.pendingClaims[viewerSeat] ?? null;
  const waitingForClaims =
    state.phase === 'claim_prompt' && Object.keys(state.pendingClaims).length > 0 && !myClaimPrompt;

  return {
    players,
    wallCount: state.wall.length,
    mySeat: viewerSeat,
    currentPlayer: state.currentPlayer,
    dealerIndex: state.dealerIndex,
    roundWind: state.roundWind,
    roundNumber: state.roundNumber,
    phase: state.phase,
    lastDiscard: state.lastDiscard,
    myClaimPrompt,
    waitingForClaims,
    claimDeadlineMs: state.claimDeadlineMs,
    roundResult: state.roundResult,
    banner: state.banner,
    turnCount: state.turnCount,
  };
}

/**
 * Adapts a singleplayer local GameState to the unified ClientGameState shape.
 */
export function singleplayerToClientView(state: GameState): ClientGameState {
  const revealAll = state.phase === 'round_over';
  const players = state.players.map((p): ClientPlayer => {
    const showHand = revealAll || p.id === 0;
    return {
      id: p.id,
      name: p.name,
      isHuman: p.isHuman,
      seatWind: p.seatWind,
      hand: showHand ? p.hand : [],
      handCount: p.hand.length,
      melds: p.melds,
      discards: p.discards,
      score: p.score,
      justDrawnId: showHand ? p.justDrawnId : null,
    };
  }) as [ClientPlayer, ClientPlayer, ClientPlayer, ClientPlayer];

  return {
    players,
    wallCount: state.wall.length,
    mySeat: 0,
    currentPlayer: state.currentPlayer,
    dealerIndex: state.dealerIndex,
    roundWind: state.roundWind,
    roundNumber: state.roundNumber,
    phase: state.phase,
    lastDiscard: state.lastDiscard,
    myClaimPrompt: state.claimPrompt,
    waitingForClaims: false,
    claimDeadlineMs: null,
    roundResult: state.roundResult,
    banner: state.banner,
    turnCount: state.turnCount,
  };
}
