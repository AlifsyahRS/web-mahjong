# Jade Table Mahjong

A 4-player classic Mahjong web game built with **React**, **TypeScript**, and **Vite**, where you play against 3 AI bots (**Kaze**, **Ryu**, and **Hana**).

## Features

- **Full 136-Tile Classic Mahjong**: Characters (`1C–9C`), Dots (`1D–9D`), Bamboo (`1B–9B`), Winds (`E/S/W/N`), and Dragons (`Red/Green/White`), shuffled with `crypto.getRandomValues`.
- **Complete Turn & Claim Flow**: Supports Self-Draw Win (**Tsumo**), Discard Win (**Ron**), **Pong**, **Chow** (including multi-sequence selection), **Open Kong (Minkan)**, **Concealed Kong (Ankan)**, and **Added Kong (Kakan)**.
- **Winning Hand & Tenpai Helper**: Recognizes standard **4 Melds + 1 Pair** hands as well as **Seven Pairs (Chiitoitsu)**, and displays your waiting tiles whenever you are 1 tile away from winning.
- **3 Distinct Bot Personalities**:
  - **Kaze** (Right — Balanced): Weighs tile efficiency and selectively claims melds.
  - **Ryu** (Top — Aggressive): Calls Pong/Chow/Kong more aggressively to race toward Tenpai.
  - **Hana** (Left — Defensive): Prefers concealed hands and safer discards.
- **Custom SVG Tiles & Synthesized Sound**: Crisp inline SVG artwork for all 34 tile types, toggleable English corner labels, Normal/Fast bot speed, built-in Rules modal, Fan scoring breakdown, and Web Audio API tile sounds.

## Getting Started

### Prerequisites

- Node.js 20+ and npm

### Install & Run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server on `127.0.0.1:5173` |
| `npm test` | Run the Vitest unit test suite |
| `npm run build` | Type-check with `tsc -b` and build for production into `dist/` |
| `npm run preview` | Preview the production build locally on `127.0.0.1:4173` |

## How to Play

1. **Goal**: Form a 14-tile winning hand consisting of **4 Melds** (3-tile sequences or 3/4-tile sets) plus **1 Pair**, or **7 Pairs** (concealed).
2. **Discarding**: Click a tile once to select it, then click it again (or click **Discard Selected**) to discard. Double-clicking a tile discards it immediately.
3. **Claiming**: When a bot discards a tile you can use for **Win (Ron)**, **Kong**, **Pong**, or **Chow** (from Hana on your left), an action bar appears above your hand.
4. **Scoring & Rounds**: Winning hands are scored by Fan (Self-Draw, Concealed Hand, All Simples, All Pongs, Seven Pairs, Half/Full Flush, Honor Triplets, Kong bonuses, etc.) across rotating East/South/West/North rounds.

## Project Structure

```text
src/
├── components/
│   ├── MahjongTile.tsx   # Custom SVG artwork for all 34 Mahjong tiles
│   ├── RoundModal.tsx    # Round summary, winning hand & Fan breakdown
│   └── RulesModal.tsx    # In-game quick reference and tile guide
├── game/
│   ├── botAI.ts          # Hand efficiency heuristic and bot decision logic
│   ├── engine.ts         # Pure state-transition game engine
│   ├── engine.test.ts    # Vitest unit tests for rules, scoring & simulation
│   ├── handEvaluator.ts  # Winning hand, Tenpai waits & claim detection
│   ├── scoring.ts        # Fan calculation and point transfers
│   ├── sound.ts          # Web Audio API tile sound synthesizer
│   ├── tiles.ts          # 136-tile deck, metadata & cryptographic shuffle
│   └── types.ts          # TypeScript interfaces and game state types
├── App.tsx               # 4-seat Mahjong table UI & interaction orchestration
├── main.tsx              # React entry point
└── styles.css            # Emerald felt table and 3D ivory tile styles
```
