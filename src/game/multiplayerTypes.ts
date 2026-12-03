import type {
  ActionBanner,
  BotStyle,
  GamePhase,
  HumanClaimPrompt,
  Meld,
  RoundResult,
  Tile,
  TileKey,
  Wind,
} from './types';

export interface SeatConfig {
  name: string;
  isHuman: boolean;
  botStyle?: BotStyle;
}

export interface ClientPlayer {
  id: number;
  name: string;
  isHuman: boolean;
  seatWind: Wind;
  /** Visible tiles for your own seat (or all seats at round_over); empty array for hidden opponents */
  hand: Tile[];
  /** Number of concealed tiles in this player's hand */
  handCount: number;
  melds: Meld[];
  discards: Tile[];
  score: number;
  justDrawnId: string | null;
}

export interface ClientGameState {
  players: [ClientPlayer, ClientPlayer, ClientPlayer, ClientPlayer];
  wallCount: number;
  mySeat: number;
  currentPlayer: number;
  dealerIndex: number;
  roundWind: Wind;
  roundNumber: number;
  phase: GamePhase;
  lastDiscard: {
    tile: Tile;
    playerIndex: number;
  } | null;
  myClaimPrompt: HumanClaimPrompt | null;
  waitingForClaims: boolean;
  claimDeadlineMs: number | null;
  roundResult: RoundResult | null;
  banner: ActionBanner | null;
  turnCount: number;
}

export interface LobbySeat {
  seatIndex: number;
  name: string | null;
  connected: boolean;
  isHost: boolean;
}

export interface RoomInfo {
  roomCode: string;
  hostSeat: number;
  status: 'lobby' | 'playing';
  seats: [LobbySeat, LobbySeat, LobbySeat, LobbySeat];
}

export type PlayerAction =
  | { kind: 'discard'; tileId: string }
  | { kind: 'tsumo' }
  | { kind: 'ankan'; tileKey: TileKey }
  | { kind: 'kakan'; meldIndex: number; tileId: string }
  | { kind: 'claim_win' }
  | { kind: 'claim_kong' }
  | { kind: 'claim_pong' }
  | { kind: 'claim_chow'; optionIndex: number }
  | { kind: 'claim_pass' }
  | { kind: 'next_round' }
  | { kind: 'new_match' };

export type ClientToServerMessage =
  | { type: 'create_room'; playerName: string }
  | { type: 'join_room'; roomCode: string; playerName: string }
  | { type: 'leave_room' }
  | { type: 'start_game' }
  | { type: 'action'; action: PlayerAction };

export type ServerToClientMessage =
  | { type: 'room_state'; room: RoomInfo; yourSeat: number; lanUrls: string[] }
  | { type: 'game_state'; state: ClientGameState }
  | { type: 'error'; message: string }
  | { type: 'room_closed'; reason: string };
