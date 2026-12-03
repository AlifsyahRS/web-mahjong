import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { MahjongTable } from './components/MahjongTable';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { RulesModal } from './components/RulesModal';
import {
  claimHumanChow,
  claimHumanKong,
  claimHumanPong,
  claimHumanWin,
  createNewGame,
  declareAddedKong,
  declareConcealedKong,
  declareTsumo,
  discardTile,
  passHumanClaim,
  startNextRound,
  stepBotTurn,
} from './game/engine';
import { singleplayerToClientView } from './game/multiplayerEngine';
import type {
  ClientGameState,
  ClientToServerMessage,
  PlayerAction,
  RoomInfo,
  ServerToClientMessage,
} from './game/multiplayerTypes';
import { sound } from './game/sound';
import type { GameState } from './game/types';

type AppScreen = 'home' | 'singleplayer' | 'multiplayer';

function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export const App: React.FC = () => {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [fastMode, setFastMode] = useState<boolean>(false);
  const [showRules, setShowRules] = useState<boolean>(false);

  // Singleplayer state
  const [soloGame, setSoloGame] = useState<GameState>(() => createNewGame());

  // Multiplayer WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const [connStatus, setConnStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [mpError, setMpError] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [yourSeat, setYourSeat] = useState<number | null>(null);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [mpGame, setMpGame] = useState<ClientGameState | null>(null);
  const [connectNonce, setConnectNonce] = useState(0);

  useEffect(() => {
    sound.enabled = soundEnabled;
  }, [soundEnabled]);

  // Singleplayer bot turn loop
  useEffect(() => {
    if (screen !== 'singleplayer' || soloGame.phase !== 'playing') return;
    const active = soloGame.players[soloGame.currentPlayer];
    if (active.isHuman) return;

    const delayMs = fastMode ? 240 : 650;
    const timer = window.setTimeout(() => {
      setSoloGame((prev) => {
        if (prev.phase !== 'playing' || prev.players[prev.currentPlayer].isHuman) {
          return prev;
        }
        const next = stepBotTurn(prev);
        if (next.phase === 'round_over' && next.roundResult?.type === 'win') {
          sound.playWin();
        } else if (
          next.banner &&
          next.banner.id !== prev.banner?.id &&
          /PONG|KONG|CHOW/.test(next.banner.text)
        ) {
          sound.playClaim();
        } else {
          sound.playDiscard();
        }
        return next;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [screen, soloGame.phase, soloGame.currentPlayer, soloGame.turnCount, fastMode, soloGame.players]);

  // Multiplayer WebSocket lifecycle
  useEffect(() => {
    if (screen !== 'multiplayer') {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnStatus('disconnected');
      setRoom(null);
      setMpGame(null);
      setYourSeat(null);
      setMpError(null);
      return;
    }

    setConnStatus('connecting');
    setMpError(null);

    const ws = new WebSocket(getWebSocketUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      setConnStatus('connected');
      setMpError(null);
    };

    ws.onmessage = (event) => {
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerToClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'room_state') {
        setRoom(msg.room);
        setYourSeat(msg.yourSeat);
        setLanUrls(msg.lanUrls);
        setMpError(null);
      } else if (msg.type === 'game_state') {
        setMpGame((prev) => {
          if (msg.state.phase === 'round_over' && prev?.phase !== 'round_over' && msg.state.roundResult?.type === 'win') {
            sound.playWin();
          } else if (prev && msg.state.banner && msg.state.banner.id !== prev.banner?.id && /PONG|KONG|CHOW/.test(msg.state.banner.text)) {
            sound.playClaim();
          } else if (prev && msg.state.lastDiscard?.tile.id !== prev.lastDiscard?.tile.id) {
            sound.playDiscard();
          }
          return msg.state;
        });
      } else if (msg.type === 'error') {
        setMpError(msg.message);
      } else if (msg.type === 'room_closed') {
        setRoom(null);
        setMpGame(null);
        setYourSeat(null);
        setMpError(msg.reason);
      }
    };

    ws.onerror = () => {
      setConnStatus('disconnected');
    };

    ws.onclose = () => {
      setConnStatus('disconnected');
      wsRef.current = null;
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [screen, connectNonce]);

  const sendWs = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const handleSoloAction = useCallback((action: PlayerAction) => {
    setSoloGame((prev) => {
      let next = prev;
      switch (action.kind) {
        case 'discard':
          next = discardTile(prev, 0, action.tileId);
          break;
        case 'tsumo':
          next = declareTsumo(prev, 0);
          break;
        case 'ankan':
          next = declareConcealedKong(prev, 0, action.tileKey);
          break;
        case 'kakan':
          next = declareAddedKong(prev, 0, action.meldIndex, action.tileId);
          break;
        case 'claim_win':
          next = claimHumanWin(prev);
          break;
        case 'claim_kong':
          next = claimHumanKong(prev);
          break;
        case 'claim_pong':
          next = claimHumanPong(prev);
          break;
        case 'claim_chow': {
          const opt = prev.claimPrompt?.chowOptions[action.optionIndex];
          if (opt) next = claimHumanChow(prev, opt);
          break;
        }
        case 'claim_pass':
          next = passHumanClaim(prev);
          break;
        case 'next_round':
          next = startNextRound(prev);
          break;
        case 'new_match':
          next = createNewGame();
          break;
      }

      if (next.phase === 'round_over' && prev.phase !== 'round_over' && next.roundResult?.type === 'win') {
        sound.playWin();
      }
      return next;
    });
  }, []);

  const handleMpAction = useCallback(
    (action: PlayerAction) => {
      sendWs({ type: 'action', action });
    },
    [sendWs],
  );

  const soloClientView = useMemo(() => singleplayerToClientView(soloGame), [soloGame]);

  const handleBackToMenu = () => {
    if (screen === 'multiplayer') {
      sendWs({ type: 'leave_room' });
    }
    setScreen('home');
  };

  return (
    <>
      {screen === 'home' && (
        <HomeScreen
          onSelectSingleplayer={() => {
            setSoloGame(createNewGame());
            setScreen('singleplayer');
          }}
          onSelectMultiplayer={() => setScreen('multiplayer')}
          onOpenRules={() => setShowRules(true)}
        />
      )}

      {screen === 'singleplayer' && (
        <MahjongTable
          state={soloClientView}
          mode="singleplayer"
          canControlRound
          showLabels={showLabels}
          soundEnabled={soundEnabled}
          fastMode={fastMode}
          onToggleLabels={() => setShowLabels((v) => !v)}
          onToggleSound={() => setSoundEnabled((v) => !v)}
          onToggleFastMode={() => setFastMode((v) => !v)}
          onOpenRules={() => setShowRules(true)}
          onBackToMenu={handleBackToMenu}
          onAction={handleSoloAction}
        />
      )}

      {screen === 'multiplayer' && !mpGame && (
        <MultiplayerLobby
          connectionStatus={connStatus}
          error={mpError}
          room={room}
          yourSeat={yourSeat}
          lanUrls={lanUrls}
          onCreateRoom={(playerName) => sendWs({ type: 'create_room', playerName })}
          onJoinRoom={(roomCode, playerName) =>
            sendWs({ type: 'join_room', roomCode, playerName })
          }
          onStartGame={() => sendWs({ type: 'start_game' })}
          onLeaveRoom={() => {
            sendWs({ type: 'leave_room' });
            setRoom(null);
            setYourSeat(null);
          }}
          onReconnect={() => setConnectNonce((n) => n + 1)}
          onBackToMenu={handleBackToMenu}
        />
      )}

      {screen === 'multiplayer' && mpGame && (
        <MahjongTable
          state={mpGame}
          mode="multiplayer"
          roomCode={room?.roomCode}
          canControlRound={room !== null && yourSeat === room.hostSeat}
          showLabels={showLabels}
          soundEnabled={soundEnabled}
          onToggleLabels={() => setShowLabels((v) => !v)}
          onToggleSound={() => setSoundEnabled((v) => !v)}
          onOpenRules={() => setShowRules(true)}
          onBackToMenu={handleBackToMenu}
          onAction={handleMpAction}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </>
  );
};
