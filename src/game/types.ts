export type Suit = 'man' | 'pin' | 'sou' | 'wind' | 'dragon';

export type Wind = 'east' | 'south' | 'west' | 'north';
export type Dragon = 'red' | 'green' | 'white';

/**
 * Canonical tile kind key, e.g.:
 * '1m'..'9m' (Characters / Manzu)
 * '1p'..'9p' (Dots / Pinzu)
 * '1s'..'9s' (Bamboo / Souzu)
 * 'E', 'S', 'W', 'N' (Winds)
 * 'R', 'G', 'B' (Dragons: Red, Green, White/Blank)
 */
export type TileKey =
  | '1m' | '2m' | '3m' | '4m' | '5m' | '6m' | '7m' | '8m' | '9m'
  | '1p' | '2p' | '3p' | '4p' | '5p' | '6p' | '7p' | '8p' | '9p'
  | '1s' | '2s' | '3s' | '4s' | '5s' | '6s' | '7s' | '8s' | '9s'
  | 'E' | 'S' | 'W' | 'N'
  | 'R' | 'G' | 'B';

export interface Tile {
  /** Unique instance id (0..135) */
  id: string;
  key: TileKey;
  suit: Suit;
  /** 1..9 for suited tiles, 1..4 for winds (E,S,W,N), 1..3 for dragons (R,G,B) */
  value: number;
}

export type MeldType = 'chow' | 'pong' | 'kong' | 'ankan';

export interface Meld {
  type: MeldType;
  tiles: Tile[];
  /** Index of the player from whom the tile was claimed (undefined for concealed kong) */
  fromPlayer?: number;
}

export type BotStyle = 'balanced' | 'aggressive' | 'defensive';

export interface Player {
  id: number; // 0 = Human (Bottom), 1 = Right, 2 = Top, 3 = Left
  name: string;
  isHuman: boolean;
  botStyle?: BotStyle;
  seatWind: Wind;
  hand: Tile[];
  melds: Meld[];
  discards: Tile[];
  score: number;
  /** Newly drawn tile id (to render with a small gap in the hand) */
  justDrawnId: string | null;
}

export interface ChowOption {
  handTiles: [Tile, Tile];
  allKeys: [TileKey, TileKey, TileKey];
}

export interface HumanClaimPrompt {
  discardedTile: Tile;
  discarderIndex: number;
  canWin: boolean;
  canKong: boolean;
  canPong: boolean;
  chowOptions: ChowOption[];
}

export interface FanItem {
  name: string;
  fan: number;
  description: string;
}

export interface RoundResult {
  type: 'win' | 'draw';
  winnerIndex?: number;
  winType?: 'tsumo' | 'ron';
  discarderIndex?: number;
  winningTile?: Tile;
  fanItems?: FanItem[];
  totalFan?: number;
  pointsWon?: number;
  scoreChanges: [number, number, number, number];
}

export type GamePhase =
  | 'playing'       // Active player needs to discard (or declare tsumo/kong)
  | 'claim_prompt'  // Waiting for human player to accept/pass a claim on a bot discard
  | 'round_over';   // Showing round summary modal

export interface ActionBanner {
  id: number;
  playerIndex: number;
  text: string;
}

export interface GameState {
  players: [Player, Player, Player, Player];
  wall: Tile[];
  /** Current turn player index (0..3) */
  currentPlayer: number;
  /** Dealer index (East seat) for the current round */
  dealerIndex: number;
  roundWind: Wind;
  roundNumber: number; // 1..4 within each wind
  phase: GamePhase;
  lastDiscard: {
    tile: Tile;
    playerIndex: number;
  } | null;
  claimPrompt: HumanClaimPrompt | null;
  roundResult: RoundResult | null;
  banner: ActionBanner | null;
  turnCount: number;
}
