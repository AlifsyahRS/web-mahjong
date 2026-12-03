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
import { calculateScoreTransfer, evaluateWinningHand } from './scoring';
import { createShuffledWall, sortTiles } from './tiles';
import type {
  ChowOption,
  GameState,
  Player,
  Tile,
  TileKey,
  Wind,
} from './types';

const WINDS_ORDER: Wind[] = ['east', 'south', 'west', 'north'];

let bannerSeq = 1;

function makeBanner(playerIndex: number, text: string) {
  return { id: bannerSeq++, playerIndex, text };
}

function getSeatWind(playerIndex: number, dealerIndex: number): Wind {
  const offset = (playerIndex - dealerIndex + 4) % 4;
  return WINDS_ORDER[offset];
}

function clonePlayers(players: [Player, Player, Player, Player]): [Player, Player, Player, Player] {
  return [
    { ...players[0], hand: [...players[0].hand], melds: [...players[0].melds], discards: [...players[0].discards] },
    { ...players[1], hand: [...players[1].hand], melds: [...players[1].melds], discards: [...players[1].discards] },
    { ...players[2], hand: [...players[2].hand], melds: [...players[2].melds], discards: [...players[2].discards] },
    { ...players[3], hand: [...players[3].hand], melds: [...players[3].melds], discards: [...players[3].discards] },
  ];
}

export function createNewGame(): GameState {
  const baseScores: [number, number, number, number] = [25000, 25000, 25000, 25000];
  return dealRound(baseScores, 0, 'east', 1);
}

export function startNextRound(prev: GameState): GameState {
  const scores: [number, number, number, number] = [
    prev.players[0].score,
    prev.players[1].score,
    prev.players[2].score,
    prev.players[3].score,
  ];

  // If dealer won, dealer keeps seat (renchan); otherwise dealer rotates counter-clockwise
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

  return dealRound(scores, nextDealer, nextRoundWind, nextRoundNumber);
}

export function dealRound(
  scores: [number, number, number, number],
  dealerIndex: number,
  roundWind: Wind,
  roundNumber: number,
): GameState {
  const wall = createShuffledWall();

  const playerConfigs: Array<{ name: string; isHuman: boolean; botStyle?: Player['botStyle'] }> = [
    { name: 'You', isHuman: true },
    { name: 'Kaze', isHuman: false, botStyle: 'balanced' },
    { name: 'Ryu', isHuman: false, botStyle: 'aggressive' },
    { name: 'Hana', isHuman: false, botStyle: 'defensive' },
  ];

  const players = playerConfigs.map((cfg, idx): Player => {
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

  // Dealer draws the 14th tile to start the round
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
    claimPrompt: null,
    roundResult: null,
    banner: makeBanner(dealerIndex, `${players[dealerIndex].name}'s Opening Turn`),
    turnCount: 1,
  };
}

function resolveExhaustiveDraw(state: GameState): GameState {
  return {
    ...state,
    phase: 'round_over',
    claimPrompt: null,
    roundResult: {
      type: 'draw',
      scoreChanges: [0, 0, 0, 0],
    },
    banner: makeBanner(state.currentPlayer, 'Wall Exhausted — Draw'),
  };
}

function drawTileForPlayer(state: GameState, playerIndex: number): GameState {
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
    claimPrompt: null,
    turnCount: state.turnCount + 1,
  };
}

function resolveWin(
  state: GameState,
  winnerIndex: number,
  winType: 'tsumo' | 'ron',
  discarderIndex: number | undefined,
  winningTile: Tile,
): GameState {
  const players = clonePlayers(state.players);
  const winner = players[winnerIndex];

  if (winType === 'ron' && discarderIndex !== undefined) {
    // Move claimed winning tile from discarder's pond into winner's hand for display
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
    claimPrompt: null,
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

function executePong(state: GameState, claimerIndex: number): GameState {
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
    claimPrompt: null,
    banner: makeBanner(claimerIndex, `${claimer.name}: PONG!`),
  };
}

function executeMinkan(state: GameState, claimerIndex: number): GameState {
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

  const nextState: GameState = {
    ...state,
    players,
    currentPlayer: claimerIndex,
    phase: 'playing',
    lastDiscard: null,
    claimPrompt: null,
    banner: makeBanner(claimerIndex, `${claimer.name}: KONG!`),
  };

  // Draw replacement tile after Kong
  return drawTileForPlayer(nextState, claimerIndex);
}

function executeChow(state: GameState, claimerIndex: number, option: ChowOption): GameState {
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
    claimPrompt: null,
    banner: makeBanner(claimerIndex, `${claimer.name}: CHOW!`),
  };
}

/**
 * After a discard (or after Human passes a claim), check if any bot claims Ron / Kong / Pong / Chow.
 * If no bot claims, advance to the next player and draw a tile.
 */
function resolveBotClaimsOrAdvance(state: GameState): GameState {
  const last = state.lastDiscard;
  if (!last) return state;

  const { tile, playerIndex: discarderIndex } = last;

  // 1. Check Bots for Ron (Win) in counter-clockwise turn order
  for (let offset = 1; offset <= 3; offset++) {
    const idx = (discarderIndex + offset) % 4;
    const p = state.players[idx];
    if (p.isHuman) continue;
    if (canWinWithTile(p.hand, tile, p.melds.length)) {
      return resolveWin(state, idx, 'ron', discarderIndex, tile);
    }
  }

  // 2. Check Bots for Kong / Pong
  for (let offset = 1; offset <= 3; offset++) {
    const idx = (discarderIndex + offset) % 4;
    const p = state.players[idx];
    if (p.isHuman) continue;
    const decision = shouldBotClaimPongOrKong(p, tile, state.players, state.roundWind);
    if (decision === 'kong' && state.wall.length > 0) {
      return executeMinkan(state, idx);
    }
    if (decision === 'pong') {
      return executePong(state, idx);
    }
  }

  // 3. Check next player (if Bot) for Chow
  const nextIdx = (discarderIndex + 1) % 4;
  const nextPlayer = state.players[nextIdx];
  if (!nextPlayer.isHuman) {
    const chowOpt = chooseBotChow(nextPlayer, tile, state.players, state.roundWind);
    if (chowOpt) {
      return executeChow(state, nextIdx, chowOpt);
    }
  }

  // 4. Nobody claimed — next player draws from wall
  return drawTileForPlayer(state, nextIdx);
}

/**
 * Active player discards a tile from their hand.
 */
export function discardTile(state: GameState, playerIndex: number, tileId: string): GameState {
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

  const afterDiscard: GameState = {
    ...state,
    players,
    lastDiscard: { tile: discarded, playerIndex },
    claimPrompt: null,
  };

  // If a Bot discarded, check if Human (index 0) has any claim opportunities
  if (playerIndex !== 0) {
    const human = afterDiscard.players[0];
    const humanCanWin = canWinWithTile(human.hand, discarded, human.melds.length);
    const humanCanKong = afterDiscard.wall.length > 0 && canMinkan(human.hand, discarded);
    const humanCanPong = canPong(human.hand, discarded);
    const isHumanNext = (playerIndex + 1) % 4 === 0;
    const humanChowOptions = isHumanNext ? getPossibleChows(human.hand, discarded) : [];

    // If a bot can win and human CANNOT win, bot wins immediately (Ron priority)
    if (!humanCanWin) {
      for (let offset = 1; offset <= 3; offset++) {
        const idx = (playerIndex + offset) % 4;
        const p = afterDiscard.players[idx];
        if (!p.isHuman && canWinWithTile(p.hand, discarded, p.melds.length)) {
          return resolveWin(afterDiscard, idx, 'ron', playerIndex, discarded);
        }
      }
    }

    if (humanCanWin || humanCanKong || humanCanPong || humanChowOptions.length > 0) {
      return {
        ...afterDiscard,
        phase: 'claim_prompt',
        claimPrompt: {
          discardedTile: discarded,
          discarderIndex: playerIndex,
          canWin: humanCanWin,
          canKong: humanCanKong,
          canPong: humanCanPong,
          chowOptions: humanChowOptions,
        },
      };
    }
  }

  return resolveBotClaimsOrAdvance(afterDiscard);
}

/**
 * Active player declares a self-draw win (Tsumo).
 */
export function declareTsumo(state: GameState, playerIndex: number): GameState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex) {
    return state;
  }
  const player = state.players[playerIndex];
  if (!canWin(player.hand, player.melds.length)) {
    return state;
  }
  const winningTile =
    player.hand.find((t) => t.id === player.justDrawnId) ?? player.hand[player.hand.length - 1];
  return resolveWin(state, playerIndex, 'tsumo', undefined, winningTile);
}

/**
 * Active player declares a Concealed Kong (Ankan) from 4 matching tiles in hand.
 */
export function declareConcealedKong(
  state: GameState,
  playerIndex: number,
  tileKey: TileKey,
): GameState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex || state.wall.length === 0) {
    return state;
  }

  const players = clonePlayers(state.players);
  const player = players[playerIndex];
  const matching = player.hand.filter((t) => t.key === tileKey);
  if (matching.length !== 4) return state;

  player.hand = sortTiles(player.hand.filter((t) => t.key !== tileKey));
  player.justDrawnId = null;
  player.melds.push({
    type: 'ankan',
    tiles: matching,
  });

  const nextState: GameState = {
    ...state,
    players,
    banner: makeBanner(playerIndex, `${player.name}: CONCEALED KONG!`),
  };

  return drawTileForPlayer(nextState, playerIndex);
}

/**
 * Active player upgrades an existing Pong meld to a Kong (Kakan).
 */
export function declareAddedKong(
  state: GameState,
  playerIndex: number,
  meldIndex: number,
  tileId: string,
): GameState {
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

  const nextState: GameState = {
    ...state,
    players,
    banner: makeBanner(playerIndex, `${player.name}: ADDED KONG!`),
  };

  return drawTileForPlayer(nextState, playerIndex);
}

// --- Human Claim Prompt Actions ---

export function claimHumanWin(state: GameState): GameState {
  if (state.phase !== 'claim_prompt' || !state.claimPrompt?.canWin) return state;
  return resolveWin(
    state,
    0,
    'ron',
    state.claimPrompt.discarderIndex,
    state.claimPrompt.discardedTile,
  );
}

export function claimHumanKong(state: GameState): GameState {
  if (state.phase !== 'claim_prompt' || !state.claimPrompt?.canKong) return state;
  return executeMinkan(state, 0);
}

export function claimHumanPong(state: GameState): GameState {
  if (state.phase !== 'claim_prompt' || !state.claimPrompt?.canPong) return state;
  return executePong(state, 0);
}

export function claimHumanChow(state: GameState, option: ChowOption): GameState {
  if (state.phase !== 'claim_prompt' || !state.claimPrompt) return state;
  return executeChow(state, 0, option);
}

export function passHumanClaim(state: GameState): GameState {
  if (state.phase !== 'claim_prompt') return state;
  return resolveBotClaimsOrAdvance({
    ...state,
    claimPrompt: null,
  });
}

/**
 * Executes a single turn for the currently active Bot.
 */
export function stepBotTurn(state: GameState): GameState {
  if (state.phase !== 'playing') return state;
  const bot = state.players[state.currentPlayer];
  if (bot.isHuman) return state;

  // 1. Self-draw win!
  if (canWin(bot.hand, bot.melds.length)) {
    return declareTsumo(state, bot.id);
  }

  // 2. Concealed Kong
  if (state.wall.length > 0) {
    const ankanKeys = getConcealedKongs(bot.hand);
    if (ankanKeys.length > 0) {
      return declareConcealedKong(state, bot.id, ankanKeys[0]);
    }
    const addedKongs = getAddedKongs(bot.hand, bot.melds);
    if (addedKongs.length > 0) {
      return declareAddedKong(state, bot.id, addedKongs[0].meldIndex, addedKongs[0].tile.id);
    }
  }

  // 3. Choose best discard
  const chosen = chooseBotDiscard(bot, state.players, state.roundWind);
  return discardTile(state, bot.id, chosen.id);
}
