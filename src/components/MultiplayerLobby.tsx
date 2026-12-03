import React, { useState } from 'react';
import type { RoomInfo } from '../game/multiplayerTypes';

interface MultiplayerLobbyProps {
  connectionStatus: 'connecting' | 'connected' | 'disconnected';
  error: string | null;
  room: RoomInfo | null;
  yourSeat: number | null;
  lanUrls: string[];
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onReconnect: () => void;
  onBackToMenu: () => void;
}

const SEAT_WIND_LABELS = ['東 East (Dealer)', '南 South', '西 West', '北 North'];

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  connectionStatus,
  error,
  room,
  yourSeat,
  lanUrls,
  onCreateRoom,
  onJoinRoom,
  onStartGame,
  onLeaveRoom,
  onReconnect,
  onBackToMenu,
}) => {
  const [playerName, setPlayerName] = useState('Player');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (!room || !navigator.clipboard) return;
    void navigator.clipboard.writeText(room.roomCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateRoom(playerName);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom(roomCodeInput, playerName);
  };

  return (
    <div className="lobby-screen">
      <div className="lobby-card">
        <div className="lobby-header">
          <div>
            <span className="modal-eyebrow">Local Network Multiplayer</span>
            <h2 className="modal-title">
              {room ? `Room ${room.roomCode}` : 'Multiplayer Lobby'}
            </h2>
          </div>
          <div className="lobby-header__right">
            <span className={`conn-pill conn-pill--${connectionStatus}`}>
              {connectionStatus === 'connected'
                ? '● Server Connected'
                : connectionStatus === 'connecting'
                  ? '◌ Connecting...'
                  : '○ Server Offline'}
            </span>
            <button type="button" className="btn btn--ghost" onClick={onBackToMenu}>
              ← Menu
            </button>
          </div>
        </div>

        {error && (
          <div className="lobby-alert lobby-alert--error" role="alert">
            {error}
          </div>
        )}

        {connectionStatus === 'disconnected' && (
          <div className="lobby-alert lobby-alert--info">
            <p>
              <strong>Multiplayer server is not running.</strong> Start it in your terminal:
            </p>
            <code>npm run play:lan</code>
            <p className="lobby-hint">
              Or during development, run <code>npm run server</code> alongside <code>npm run dev</code>.
            </p>
            <button type="button" className="btn btn--primary" onClick={onReconnect}>
              Retry Connection
            </button>
          </div>
        )}

        {connectionStatus === 'connected' && !room && (
          <div className="lobby-setup">
            <label className="field-group">
              <span className="field-label">Your Display Name</span>
              <input
                type="text"
                className="text-input"
                maxLength={16}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter your name"
              />
            </label>

            <div className="lobby-split">
              <form className="lobby-panel" onSubmit={handleCreateSubmit}>
                <h3>Host a New Table</h3>
                <p>Create a 4-player room and share the room code with friends on your Wi-Fi.</p>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={!playerName.trim()}
                >
                  Create Room
                </button>
              </form>

              <form className="lobby-panel" onSubmit={handleJoinSubmit}>
                <h3>Join Existing Table</h3>
                <p>Enter the 4-character room code shown on the host&apos;s screen.</p>
                <div className="join-row">
                  <input
                    type="text"
                    className="text-input text-input--code"
                    maxLength={4}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    placeholder="CODE"
                    aria-label="Room Code"
                  />
                  <button
                    type="submit"
                    className="btn btn--claim"
                    disabled={!playerName.trim() || roomCodeInput.trim().length !== 4}
                  >
                    Join Room
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {room && (
          <div className="lobby-room">
            <div className="room-code-banner">
              <div>
                <span className="room-code-banner__lbl">Share Room Code</span>
                <div className="room-code-banner__val">{room.roomCode}</div>
              </div>
              <button type="button" className="btn btn--secondary" onClick={handleCopyCode}>
                {copied ? 'Copied!' : 'Copy Code'}
              </button>
            </div>

            {lanUrls.length > 0 && (
              <div className="lan-url-box">
                <span className="lan-url-box__lbl">Other devices on your Wi-Fi can open:</span>
                <div className="lan-url-box__list">
                  {lanUrls.map((url) => (
                    <code key={url}>{url}</code>
                  ))}
                </div>
              </div>
            )}

            <div className="lobby-seats-grid">
              {room.seats.map((seat) => {
                const isYou = seat.seatIndex === yourSeat;
                return (
                  <div
                    key={seat.seatIndex}
                    className={`lobby-seat ${seat.connected ? 'lobby-seat--filled' : ''} ${
                      isYou ? 'lobby-seat--you' : ''
                    }`}
                  >
                    <span className="lobby-seat__wind">{SEAT_WIND_LABELS[seat.seatIndex]}</span>
                    <div className="lobby-seat__name">
                      {seat.connected ? seat.name : 'Open Seat (Bot Backfill)'}
                    </div>
                    <div className="lobby-seat__tags">
                      {seat.isHost && <span className="seat-tag seat-tag--host">Host</span>}
                      {isYou && <span className="seat-tag seat-tag--you">You</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lobby-actions">
              <button type="button" className="btn btn--secondary" onClick={onLeaveRoom}>
                Leave Room
              </button>
              {yourSeat === room.hostSeat ? (
                <button type="button" className="btn btn--primary" onClick={onStartGame}>
                  Start Match (Fill Empty Seats with Bots) →
                </button>
              ) : (
                <span className="waiting-host-text">
                  Waiting for host to start the match...
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
