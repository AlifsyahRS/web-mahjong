# Jade Table Mahjong

A 4-player classic Mahjong web game built with **React**, **TypeScript**, and **Vite**, supporting both **Singleplayer vs. 3 AI Bots** and **Local Network (LAN) Multiplayer** across up to 4 devices.

## Features

- **Mode Selector**: Choose between **Singleplayer vs. Bots** or **Multiplayer Lobby (LAN)** right from the home screen.
- **Local Network Multiplayer (2–4 Devices)**:
  - Host a room with a 4-character room code (e.g. `J4K9`) and share your Wi-Fi URL with friends.
  - Empty seats are automatically filled with AI bots so you can play with 2, 3, or 4 human players.
  - Authoritative WebSocket server keeps hidden hands and the remaining wall private from every client, rotates each player's seat to the bottom of their screen, and resolves simultaneous claims with strict priority (**Ron > Kong/Pong > Chow > Pass**) and a 15-second claim timer.
- **Full 136-Tile Classic Mahjong**: Characters (`1C–9C`), Dots (`1D–9D`), Bamboo (`1B–9B`), Winds (`E/S/W/N`), and Dragons (`Red/Green/White`), shuffled with `crypto.getRandomValues`.
- **Complete Turn & Claim Flow**: Supports Self-Draw Win (**Tsumo**), Discard Win (**Ron**), **Pong**, **Chow** (including multi-sequence selection), **Open Kong (Minkan)**, **Concealed Kong (Ankan)**, and **Added Kong (Kakan)**.
- **Winning Hand & Tenpai Helper**: Recognizes standard **4 Melds + 1 Pair** hands as well as **Seven Pairs (Chiitoitsu)**, and displays your waiting tiles whenever you are 1 tile away from winning.
- **3 Distinct Bot Personalities**: **Kaze** (Balanced), **Ryu** (Aggressive), and **Hana** (Defensive).
- **Custom SVG Tiles & Synthesized Sound**: Crisp inline SVG artwork for all 34 tile types, toggleable English corner labels, Normal/Fast bot speed, built-in Rules modal, Fan scoring breakdown, and Web Audio API tile sounds.

## Getting Started

### Prerequisites

- Node.js 20+ and npm

### Install Dependencies

```bash
npm install
```

### Play Singleplayer (Local Dev)

```bash
npm run dev
```

Open `http://127.0.0.1:5173` in your browser and select **Singleplayer vs. Bots**.

### Play Multiplayer on Your Local Network (LAN / Wi-Fi)

```bash
npm run play:lan
```

This builds the app and starts the WebSocket + web server on port `3001`, printing your local Wi-Fi URL (for example, `http://192.168.1.42:3001`).
1. Open that URL on up to 4 phones, tablets, or laptops on the same Wi-Fi.
2. Select **Multiplayer Lobby (LAN)**.
3. One player clicks **Create Room** and shares the 4-character room code; other players click **Join Room**.
4. The host clicks **Start Match** (any open seats are filled with bots).

> **Tip (Local Dev with Hot Reload):** Run `npm run server` in one terminal and `npm run dev` in another; Vite automatically proxies `/ws` to `ws://127.0.0.1:3001`.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on `127.0.0.1:5173` (proxies `/ws` to `127.0.0.1:3001`) |
| `npm run server` | Start the multiplayer WebSocket server on `127.0.0.1:3001` |
| `npm run server:lan` | Start the multiplayer server bound to your local network (`0.0.0.0:3001`) |
| `npm run play:lan` | Build `dist/` and launch the all-in-one LAN server on port `3001` |
| `npm test` | Run the Vitest unit test suite |
| `npm run build` | Type-check with `tsc -b` and build for production into `dist/` |
| `npm run preview` | Preview the production build locally on `127.0.0.1:4173` |

## Project Structure

```text
server/
└── index.ts                  # Authoritative WebSocket room server & LAN static host
src/
├── components/
│   ├── HomeScreen.tsx        # Singleplayer vs. Multiplayer LAN mode selector
│   ├── MahjongTable.tsx      # Unified 4-seat table with per-player perspective rotation
│   ├── MahjongTile.tsx       # Custom SVG artwork for all 34 Mahjong tiles
│   ├── MultiplayerLobby.tsx  # Room creation, join code, seat list & LAN URL display
│   ├── RoundModal.tsx        # Round summary, winning hand & Fan breakdown
│   └── RulesModal.tsx        # In-game quick reference and tile guide
├── game/
│   ├── botAI.ts              # Hand efficiency heuristic and bot decision logic
│   ├── engine.ts             # Singleplayer state-transition engine
│   ├── engine.test.ts        # Singleplayer unit tests
│   ├── handEvaluator.ts      # Winning hand, Tenpai waits & claim detection
│   ├── multiplayerEngine.ts  # Multi-human claim resolution & sanitized client views
│   ├── multiplayerEngine.test.ts # Multiplayer unit tests
│   ├── multiplayerTypes.ts   # Shared WebSocket protocol & client state types
│   ├── scoring.ts            # Fan calculation and point transfers
│   ├── sound.ts              # Web Audio API tile sound synthesizer
│   ├── tiles.ts              # 136-tile deck, metadata & cryptographic shuffle
│   └── types.ts              # Core TypeScript game types
├── App.tsx                   # Screen routing, solo loop & WebSocket client
├── main.tsx                  # React entry point
└── styles.css                # Emerald felt table, tiles, home & lobby styles
```
