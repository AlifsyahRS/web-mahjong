import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  CLAIM_TIMEOUT_MS,
  createMultiplayerGame,
  mpDeclareAddedKong,
  mpDeclareConcealedKong,
  mpDeclareTsumo,
  mpDiscardTile,
  mpStepBotTurn,
  mpSubmitClaimDecision,
  mpTimeoutPendingClaims,
  startNextMultiplayerRound,
  toClientView,
  type MultiplayerGameState,
} from '../src/game/multiplayerEngine';
import type {
  ClientToServerMessage,
  LobbySeat,
  PlayerAction,
  RoomInfo,
  SeatConfig,
  ServerToClientMessage,
} from '../src/game/multiplayerTypes';
import type { BotStyle } from '../src/game/types';

// TODO(security): Local LAN multiplayer server intentionally omits user accounts/TLS/CSRF
// for zero-config home Wi-Fi play. Defaults strictly to 127.0.0.1; pass --lan explicitly
// when hosting for other devices on your local network.
const IS_LAN_MODE = process.argv.includes('--lan');
const HOST = IS_LAN_MODE ? '0.0.0.0' : '127.0.0.1';
const PORT = Number(process.env.PORT ?? 3001);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const BOT_DEFAULTS: Array<{ name: string; style: BotStyle }> = [
  { name: 'Bot East', style: 'balanced' },
  { name: 'Kaze (Bot)', style: 'balanced' },
  { name: 'Ryu (Bot)', style: 'aggressive' },
  { name: 'Hana (Bot)', style: 'defensive' },
];

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

interface ClientSlot {
  ws: WebSocket;
  name: string;
  seatIndex: number;
}

interface Room {
  code: string;
  hostSeat: number;
  status: 'lobby' | 'playing';
  seats: [ClientSlot | null, ClientSlot | null, ClientSlot | null, ClientSlot | null];
  game: MultiplayerGameState | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  claimTimer: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, Room>();
const socketToRoom = new Map<WebSocket, { roomCode: string; seatIndex: number }>();
const rateLimits = new Map<WebSocket, { count: number; windowStart: number }>();

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.randomBytes(4);
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
}

function sanitizePlayerName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16);
  return cleaned.length >= 1 ? cleaned : null;
}

function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4}$/.test(cleaned) ? cleaned : null;
}

function getLanUrls(port: number): string[] {
  const urls: string[] = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function buildRoomInfo(room: Room): RoomInfo {
  const seats = room.seats.map((slot, idx): LobbySeat => ({
    seatIndex: idx,
    name: slot ? slot.name : null,
    connected: Boolean(slot),
    isHost: idx === room.hostSeat,
  })) as [LobbySeat, LobbySeat, LobbySeat, LobbySeat];

  return {
    roomCode: room.code,
    hostSeat: room.hostSeat,
    status: room.status,
    seats,
  };
}

function clearRoomTimers(room: Room): void {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (room.claimTimer) {
    clearTimeout(room.claimTimer);
    room.claimTimer = null;
  }
}

function broadcastRoomState(room: Room): void {
  const info = buildRoomInfo(room);
  const lanUrls = getLanUrls(PORT);
  for (const slot of room.seats) {
    if (slot) {
      sendJson(slot.ws, {
        type: 'room_state',
        room: info,
        yourSeat: slot.seatIndex,
        lanUrls,
      });
    }
  }
}

function broadcastGameState(room: Room): void {
  if (!room.game) return;
  for (const slot of room.seats) {
    if (slot) {
      sendJson(slot.ws, {
        type: 'game_state',
        state: toClientView(room.game, slot.seatIndex),
      });
    }
  }
}

function scheduleRoomTimers(room: Room): void {
  clearRoomTimers(room);
  if (!room.game) return;

  if (room.game.phase === 'claim_prompt' && room.game.claimDeadlineMs) {
    const remaining = Math.max(500, room.game.claimDeadlineMs - Date.now());
    room.claimTimer = setTimeout(() => {
      if (!room.game || room.game.phase !== 'claim_prompt') return;
      room.game = mpTimeoutPendingClaims(room.game);
      broadcastGameState(room);
      scheduleRoomTimers(room);
    }, remaining);
    return;
  }

  if (room.game.phase === 'playing') {
    const active = room.game.players[room.game.currentPlayer];
    if (!active.isHuman) {
      room.botTimer = setTimeout(() => {
        if (!room.game || room.game.phase !== 'playing') return;
        room.game = mpStepBotTurn(room.game, Date.now());
        broadcastGameState(room);
        scheduleRoomTimers(room);
      }, 650);
    }
  }
}

function handleStartGame(room: Room, requesterSeat: number): void {
  if (requesterSeat !== room.hostSeat || room.status === 'playing') return;

  const seatConfigs = room.seats.map((slot, idx): SeatConfig => {
    if (slot) {
      return { name: slot.name, isHuman: true };
    }
    return {
      name: BOT_DEFAULTS[idx].name,
      isHuman: false,
      botStyle: BOT_DEFAULTS[idx].style,
    };
  }) as [SeatConfig, SeatConfig, SeatConfig, SeatConfig];

  room.status = 'playing';
  room.game = createMultiplayerGame(seatConfigs);
  broadcastRoomState(room);
  broadcastGameState(room);
  scheduleRoomTimers(room);
}

function handlePlayerAction(room: Room, seatIndex: number, action: PlayerAction): void {
  if (!room.game) return;

  const game = room.game;
  let next: MultiplayerGameState = game;

  switch (action.kind) {
    case 'discard':
      if (typeof action.tileId === 'string') {
        next = mpDiscardTile(game, seatIndex, action.tileId, Date.now());
      }
      break;
    case 'tsumo':
      next = mpDeclareTsumo(game, seatIndex);
      break;
    case 'ankan':
      next = mpDeclareConcealedKong(game, seatIndex, action.tileKey);
      break;
    case 'kakan':
      if (typeof action.meldIndex === 'number' && typeof action.tileId === 'string') {
        next = mpDeclareAddedKong(game, seatIndex, action.meldIndex, action.tileId);
      }
      break;
    case 'claim_win':
      next = mpSubmitClaimDecision(game, seatIndex, { type: 'win' });
      break;
    case 'claim_kong':
      next = mpSubmitClaimDecision(game, seatIndex, { type: 'kong' });
      break;
    case 'claim_pong':
      next = mpSubmitClaimDecision(game, seatIndex, { type: 'pong' });
      break;
    case 'claim_chow': {
      const prompt = game.pendingClaims[seatIndex];
      const option = prompt?.chowOptions[action.optionIndex];
      if (option) {
        next = mpSubmitClaimDecision(game, seatIndex, { type: 'chow', option });
      }
      break;
    }
    case 'claim_pass':
      next = mpSubmitClaimDecision(game, seatIndex, { type: 'pass' });
      break;
    case 'next_round':
      if (game.phase === 'round_over' && seatIndex === room.hostSeat) {
        next = startNextMultiplayerRound(game);
      }
      break;
    case 'new_match':
      if (seatIndex === room.hostSeat) {
        const seatConfigs = game.players.map((p): SeatConfig => ({
          name: p.name,
          isHuman: p.isHuman,
          botStyle: p.botStyle,
        })) as [SeatConfig, SeatConfig, SeatConfig, SeatConfig];
        next = createMultiplayerGame(seatConfigs);
      }
      break;
  }

  if (next !== game) {
    room.game = next;
    broadcastGameState(room);
    scheduleRoomTimers(room);
  }
}

function removeClientFromRoom(ws: WebSocket): void {
  const ref = socketToRoom.get(ws);
  if (!ref) return;
  socketToRoom.delete(ws);

  const room = rooms.get(ref.roomCode);
  if (!room) return;

  room.seats[ref.seatIndex] = null;

  const remainingSlots = room.seats.filter((s): s is ClientSlot => s !== null);
  if (remainingSlots.length === 0) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    return;
  }

  // Reassign host if needed
  if (room.hostSeat === ref.seatIndex) {
    room.hostSeat = remainingSlots[0].seatIndex;
  }

  // If mid-game, hand the disconnected seat over to a bot so the match continues seamlessly
  if (room.status === 'playing' && room.game) {
    const p = room.game.players[ref.seatIndex];
    p.isHuman = false;
    p.botStyle = 'balanced';
    p.name = `${p.name} (Bot)`;

    // Auto-pass if the disconnected player had a pending claim
    if (room.game.phase === 'claim_prompt' && room.game.pendingClaims[ref.seatIndex]) {
      room.game = mpSubmitClaimDecision(room.game, ref.seatIndex, { type: 'pass' });
    }
    broadcastGameState(room);
    scheduleRoomTimers(room);
  }

  broadcastRoomState(room);
}

function isRateLimited(ws: WebSocket): boolean {
  const now = Date.now();
  const entry = rateLimits.get(ws);
  if (!entry || now - entry.windowStart > 1000) {
    rateLimits.set(ws, { count: 1, windowStart: now });
    return false;
  }
  entry.count++;
  return entry.count > 25;
}

// HTTP server: serves built dist/ static assets with strict security headers
const httpServer = http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none';",
  );

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const reqPath = (req.url ?? '/').split('?')[0];
  if (reqPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, claimTimeoutMs: CLAIM_TIMEOUT_MS }));
    return;
  }

  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Jade Table Mahjong WebSocket Server is running. Run "npm run dev" or "npm run build" to serve the UI.');
    return;
  }

  const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(DIST_DIR, safeRel);
  const target =
    resolved.startsWith(DIST_DIR + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
      ? resolved
      : path.join(DIST_DIR, 'index.html');

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
  fs.createReadStream(target).pipe(res);
});

const wss = new WebSocketServer({
  server: httpServer,
  path: '/ws',
  maxPayload: 16 * 1024,
});

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    if (isRateLimited(ws)) {
      sendJson(ws, { type: 'error', message: 'Too many requests. Please slow down.' });
      return;
    }

    let msg: ClientToServerMessage;
    try {
      msg = JSON.parse(raw.toString('utf-8')) as ClientToServerMessage;
    } catch {
      sendJson(ws, { type: 'error', message: 'Invalid message format.' });
      return;
    }

    if (!msg || typeof msg.type !== 'string') {
      sendJson(ws, { type: 'error', message: 'Invalid message.' });
      return;
    }

    if (msg.type === 'create_room') {
      const name = sanitizePlayerName(msg.playerName);
      if (!name) {
        sendJson(ws, { type: 'error', message: 'Please enter a valid display name (1–16 characters).' });
        return;
      }
      removeClientFromRoom(ws);

      const code = generateRoomCode();
      const room: Room = {
        code,
        hostSeat: 0,
        status: 'lobby',
        seats: [{ ws, name, seatIndex: 0 }, null, null, null],
        game: null,
        botTimer: null,
        claimTimer: null,
      };
      rooms.set(code, room);
      socketToRoom.set(ws, { roomCode: code, seatIndex: 0 });
      broadcastRoomState(room);
      return;
    }

    if (msg.type === 'join_room') {
      const name = sanitizePlayerName(msg.playerName);
      const code = sanitizeRoomCode(msg.roomCode);
      if (!name) {
        sendJson(ws, { type: 'error', message: 'Please enter a valid display name (1–16 characters).' });
        return;
      }
      if (!code) {
        sendJson(ws, { type: 'error', message: 'Room code must be 4 letters/numbers.' });
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'error', message: `Room ${code} not found.` });
        return;
      }
      if (room.status !== 'lobby') {
        sendJson(ws, { type: 'error', message: 'That match has already started.' });
        return;
      }
      const openSeat = room.seats.findIndex((s) => s === null);
      if (openSeat === -1) {
        sendJson(ws, { type: 'error', message: 'That room is already full (4/4 players).' });
        return;
      }

      removeClientFromRoom(ws);
      room.seats[openSeat] = { ws, name, seatIndex: openSeat };
      socketToRoom.set(ws, { roomCode: code, seatIndex: openSeat });
      broadcastRoomState(room);
      return;
    }

    if (msg.type === 'leave_room') {
      removeClientFromRoom(ws);
      return;
    }

    const ref = socketToRoom.get(ws);
    if (!ref) {
      sendJson(ws, { type: 'error', message: 'You are not in a room.' });
      return;
    }
    const room = rooms.get(ref.roomCode);
    if (!room) return;

    if (msg.type === 'start_game') {
      handleStartGame(room, ref.seatIndex);
      return;
    }

    if (msg.type === 'action' && msg.action && typeof msg.action.kind === 'string') {
      handlePlayerAction(room, ref.seatIndex, msg.action);
    }
  });

  ws.on('close', () => {
    rateLimits.delete(ws);
    removeClientFromRoom(ws);
  });
});

httpServer.listen(PORT, HOST, () => {
  console.log(`Jade Table Mahjong server listening on http://${HOST}:${PORT}`);
  if (IS_LAN_MODE) {
    const urls = getLanUrls(PORT);
    if (urls.length > 0) {
      console.log(`Local Wi-Fi URLs for other devices: ${urls.join(', ')}`);
    }
  }
});
