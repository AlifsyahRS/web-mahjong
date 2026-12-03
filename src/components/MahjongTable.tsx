import React, { useEffect, useMemo, useState } from 'react';
import {
  canWin,
  getAddedKongs,
  getConcealedKongs,
  getWaitingTiles,
} from '../game/handEvaluator';
import type { ClientGameState, ClientPlayer, PlayerAction } from '../game/multiplayerTypes';
import { sound } from '../game/sound';
import { TILE_META, windToLabel } from '../game/tiles';
import type { Meld, Tile } from '../game/types';
import { MahjongTile } from './MahjongTile';
import { RoundModal } from './RoundModal';

interface MahjongTableProps {
  state: ClientGameState;
  mode: 'singleplayer' | 'multiplayer';
  roomCode?: string;
  canControlRound: boolean;
  showLabels: boolean;
  soundEnabled: boolean;
  fastMode?: boolean;
  onToggleLabels: () => void;
  onToggleSound: () => void;
  onToggleFastMode?: () => void;
  onOpenRules: () => void;
  onBackToMenu: () => void;
  onAction: (action: PlayerAction) => void;
}

function MeldStrip({
  melds,
  size = 'sm',
  showLabels,
}: {
  melds: Meld[];
  size?: 'sm' | 'md';
  showLabels: boolean;
}) {
  if (melds.length === 0) return null;
  return (
    <div className="meld-strip">
      {melds.map((meld, mIdx) => (
        <div key={mIdx} className="meld-group" title={meld.type.toUpperCase()}>
          {meld.tiles.map((t, tIdx) => (
            <MahjongTile
              key={t.id}
              tileKey={t.key}
              faceDown={meld.type === 'ankan' && (tIdx === 0 || tIdx === 3)}
              size={size}
              showLabel={showLabels}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function PlayerBadge({
  player,
  isActive,
  isDealer,
  isSelf,
}: {
  player: ClientPlayer;
  isActive: boolean;
  isDealer: boolean;
  isSelf: boolean;
}) {
  const wind = windToLabel(player.seatWind);
  return (
    <div className={`player-badge ${isActive ? 'player-badge--active' : ''}`}>
      <span className={`wind-pill ${isDealer ? 'wind-pill--dealer' : ''}`} title={`${wind.name} Seat`}>
        {wind.char}
      </span>
      <div className="player-badge__info">
        <div className="player-badge__name">
          {player.name}
          {!isSelf && isActive && <span className="thinking-dots"> •••</span>}
        </div>
        <div className="player-badge__score">{player.score.toLocaleString()}</div>
      </div>
    </div>
  );
}

function DiscardPond({
  discards,
  lastDiscardId,
  showLabels,
  className = '',
}: {
  discards: Tile[];
  lastDiscardId: string | null;
  showLabels: boolean;
  className?: string;
}) {
  return (
    <div className={`discard-pond ${className}`}>
      {discards.map((tile) => (
        <MahjongTile
          key={tile.id}
          tileKey={tile.key}
          size="sm"
          highlighted={tile.id === lastDiscardId}
          showLabel={showLabels}
        />
      ))}
    </div>
  );
}

export const MahjongTable: React.FC<MahjongTableProps> = ({
  state,
  mode,
  roomCode,
  canControlRound,
  showLabels,
  soundEnabled,
  fastMode = false,
  onToggleLabels,
  onToggleSound,
  onToggleFastMode,
  onOpenRules,
  onBackToMenu,
  onAction,
}) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [showChowPicker, setShowChowPicker] = useState<boolean>(false);
  const [claimSecondsLeft, setClaimSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    setSelectedTileId(null);
    setShowChowPicker(false);
  }, [state.currentPlayer, state.phase, state.turnCount]);

  // Live countdown display during multiplayer claim window
  useEffect(() => {
    if (!state.claimDeadlineMs || state.phase !== 'claim_prompt') {
      setClaimSecondsLeft(null);
      return;
    }
    const update = () => {
      const secs = Math.max(0, Math.ceil((state.claimDeadlineMs! - Date.now()) / 1000));
      setClaimSecondsLeft(secs);
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [state.claimDeadlineMs, state.phase]);

  // Perspective rotation: mySeat is always Bottom, then counter-clockwise Right -> Top -> Left
  const mySeat = state.mySeat;
  const rightSeat = (mySeat + 1) % 4;
  const topSeat = (mySeat + 2) % 4;
  const leftSeat = (mySeat + 3) % 4;

  const me = state.players[mySeat];
  const rightPlayer = state.players[rightSeat];
  const topPlayer = state.players[topSeat];
  const leftPlayer = state.players[leftSeat];

  const isMyTurn = state.phase === 'playing' && state.currentPlayer === mySeat;

  const orderedMyHand = useMemo(() => {
    if (!me.justDrawnId) return me.hand;
    const drawn = me.hand.find((t) => t.id === me.justDrawnId);
    if (!drawn) return me.hand;
    return [...me.hand.filter((t) => t.id !== me.justDrawnId), drawn];
  }, [me.hand, me.justDrawnId]);

  const canTsumo = useMemo(
    () => isMyTurn && canWin(me.hand, me.melds.length),
    [isMyTurn, me.hand, me.melds.length],
  );

  const concealedKongs = useMemo(
    () => (isMyTurn && state.wallCount > 0 ? getConcealedKongs(me.hand) : []),
    [isMyTurn, state.wallCount, me.hand],
  );

  const addedKongs = useMemo(
    () => (isMyTurn && state.wallCount > 0 ? getAddedKongs(me.hand, me.melds) : []),
    [isMyTurn, state.wallCount, me.hand, me.melds],
  );

  const tenpaiWaits = useMemo(() => {
    const expected13 = 13 - me.melds.length * 3;
    if (me.hand.length === expected13) {
      return getWaitingTiles(me.hand, me.melds.length);
    }
    if (isMyTurn && selectedTileId) {
      const remaining = me.hand.filter((t) => t.id !== selectedTileId);
      if (remaining.length === expected13) {
        return getWaitingTiles(remaining, me.melds.length);
      }
    }
    return [];
  }, [me.hand, me.melds.length, isMyTurn, selectedTileId]);

  const handleTileClick = (tile: Tile) => {
    if (!isMyTurn) return;
    if (selectedTileId === tile.id) {
      sound.playDiscard();
      onAction({ kind: 'discard', tileId: tile.id });
      setSelectedTileId(null);
    } else {
      sound.playSelect();
      setSelectedTileId(tile.id);
    }
  };

  const handleDiscard = (tileId: string) => {
    if (!isMyTurn) return;
    sound.playDiscard();
    onAction({ kind: 'discard', tileId });
    setSelectedTileId(null);
  };

  const roundWindInfo = windToLabel(state.roundWind);
  const lastDiscardId = state.lastDiscard?.tile.id ?? null;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar__brand">
          <span className="brand-emblem">發</span>
          <div>
            <h1 className="brand-title">Jade Table Mahjong</h1>
            <span className="brand-sub">
              {mode === 'multiplayer' && roomCode
                ? `LAN Multiplayer • Room ${roomCode}`
                : 'Singleplayer vs. 3 Bots • 136 Tiles'}
            </span>
          </div>
        </div>

        <div className="top-bar__controls">
          <button
            type="button"
            className={`chip-btn ${showLabels ? 'chip-btn--on' : ''}`}
            onClick={onToggleLabels}
          >
            Labels: {showLabels ? 'ON' : 'OFF'}
          </button>
          {mode === 'singleplayer' && onToggleFastMode && (
            <button
              type="button"
              className={`chip-btn ${fastMode ? 'chip-btn--on' : ''}`}
              onClick={onToggleFastMode}
            >
              Speed: {fastMode ? 'Fast' : 'Normal'}
            </button>
          )}
          <button
            type="button"
            className={`chip-btn ${soundEnabled ? 'chip-btn--on' : ''}`}
            onClick={onToggleSound}
          >
            Sound: {soundEnabled ? 'ON' : 'OFF'}
          </button>
          <button type="button" className="chip-btn" onClick={onOpenRules}>
            ? Rules
          </button>
          {canControlRound && (
            <button
              type="button"
              className="chip-btn chip-btn--accent"
              onClick={() => onAction({ kind: 'new_match' })}
            >
              New Match
            </button>
          )}
          <button type="button" className="chip-btn" onClick={onBackToMenu}>
            ← Menu
          </button>
        </div>
      </header>

      <main className="table-surface">
        {/* TOP SEAT */}
        <section className="seat seat--top" aria-label={`${topPlayer.name} seat`}>
          <div className="seat-header">
            <PlayerBadge
              player={topPlayer}
              isActive={state.phase === 'playing' && state.currentPlayer === topSeat}
              isDealer={state.dealerIndex === topSeat}
              isSelf={false}
            />
            <MeldStrip melds={topPlayer.melds} size="sm" showLabels={showLabels} />
          </div>
          <div className="bot-hand-horizontal">
            {Array.from({ length: topPlayer.handCount }).map((_, idx) => (
              <MahjongTile key={idx} faceDown size="sm" />
            ))}
          </div>
        </section>

        {/* MIDDLE ROW: LEFT | CENTER ARENA | RIGHT */}
        <div className="table-middle">
          <section className="seat seat--side seat--left" aria-label={`${leftPlayer.name} seat`}>
            <PlayerBadge
              player={leftPlayer}
              isActive={state.phase === 'playing' && state.currentPlayer === leftSeat}
              isDealer={state.dealerIndex === leftSeat}
              isSelf={false}
            />
            <div className="bot-hand-vertical">
              {Array.from({ length: leftPlayer.handCount }).map((_, idx) => (
                <div key={idx} className="side-tile-back" aria-hidden="true" />
              ))}
            </div>
            <MeldStrip melds={leftPlayer.melds} size="sm" showLabels={showLabels} />
          </section>

          <section className="center-arena" aria-label="Table center and discards">
            <div className="pond-slot pond-slot--top">
              <DiscardPond
                discards={topPlayer.discards}
                lastDiscardId={lastDiscardId}
                showLabels={showLabels}
              />
            </div>

            <div className="center-middle-row">
              <div className="pond-slot pond-slot--left">
                <DiscardPond
                  discards={leftPlayer.discards}
                  lastDiscardId={lastDiscardId}
                  showLabels={showLabels}
                />
              </div>

              <div className="compass-box">
                <div
                  className={`compass-dir compass-dir--top ${state.currentPlayer === topSeat ? 'compass-dir--active' : ''}`}
                >
                  {windToLabel(topPlayer.seatWind).char}
                </div>
                <div className="compass-mid">
                  <div
                    className={`compass-dir compass-dir--left ${state.currentPlayer === leftSeat ? 'compass-dir--active' : ''}`}
                  >
                    {windToLabel(leftPlayer.seatWind).char}
                  </div>
                  <div className="compass-core">
                    <div className="compass-round">
                      {roundWindInfo.name} {state.roundNumber}
                    </div>
                    <div className="compass-wall">
                      <span className="compass-wall__num">{state.wallCount}</span>
                      <span className="compass-wall__lbl">left</span>
                    </div>
                  </div>
                  <div
                    className={`compass-dir compass-dir--right ${state.currentPlayer === rightSeat ? 'compass-dir--active' : ''}`}
                  >
                    {windToLabel(rightPlayer.seatWind).char}
                  </div>
                </div>
                <div
                  className={`compass-dir compass-dir--bottom ${state.currentPlayer === mySeat ? 'compass-dir--active' : ''}`}
                >
                  {windToLabel(me.seatWind).char}
                </div>
              </div>

              <div className="pond-slot pond-slot--right">
                <DiscardPond
                  discards={rightPlayer.discards}
                  lastDiscardId={lastDiscardId}
                  showLabels={showLabels}
                />
              </div>
            </div>

            <div className="pond-slot pond-slot--bottom">
              <DiscardPond
                discards={me.discards}
                lastDiscardId={lastDiscardId}
                showLabels={showLabels}
              />
            </div>

            {state.banner && (
              <div key={state.banner.id} className="action-banner" aria-live="polite">
                {state.banner.text}
              </div>
            )}
          </section>

          <section className="seat seat--side seat--right" aria-label={`${rightPlayer.name} seat`}>
            <PlayerBadge
              player={rightPlayer}
              isActive={state.phase === 'playing' && state.currentPlayer === rightSeat}
              isDealer={state.dealerIndex === rightSeat}
              isSelf={false}
            />
            <div className="bot-hand-vertical">
              {Array.from({ length: rightPlayer.handCount }).map((_, idx) => (
                <div key={idx} className="side-tile-back" aria-hidden="true" />
              ))}
            </div>
            <MeldStrip melds={rightPlayer.melds} size="sm" showLabels={showLabels} />
          </section>
        </div>

        {/* ACTION / CLAIM / TENPAI BAR */}
        <section className="controls-dock" aria-label="Player actions">
          {state.phase === 'claim_prompt' && state.myClaimPrompt ? (
            <div className="claim-bar">
              <div className="claim-bar__preview">
                <MahjongTile
                  tileKey={state.myClaimPrompt.discardedTile.key}
                  size="md"
                  highlighted
                  showLabel={showLabels}
                />
                <div className="claim-bar__text">
                  <strong>{state.players[state.myClaimPrompt.discarderIndex].name}</strong> discarded{' '}
                  <span>{TILE_META[state.myClaimPrompt.discardedTile.key].fullName}</span>
                  {claimSecondsLeft !== null && (
                    <span className="claim-timer"> ({claimSecondsLeft}s)</span>
                  )}
                </div>
              </div>

              <div className="claim-bar__buttons">
                {state.myClaimPrompt.canWin && (
                  <button
                    type="button"
                    className="btn btn--win"
                    onClick={() => {
                      sound.playWin();
                      onAction({ kind: 'claim_win' });
                    }}
                  >
                    WIN (RON)!
                  </button>
                )}
                {state.myClaimPrompt.canKong && (
                  <button
                    type="button"
                    className="btn btn--claim"
                    onClick={() => {
                      sound.playClaim();
                      onAction({ kind: 'claim_kong' });
                    }}
                  >
                    KONG
                  </button>
                )}
                {state.myClaimPrompt.canPong && (
                  <button
                    type="button"
                    className="btn btn--claim"
                    onClick={() => {
                      sound.playClaim();
                      onAction({ kind: 'claim_pong' });
                    }}
                  >
                    PONG
                  </button>
                )}
                {state.myClaimPrompt.chowOptions.length === 1 && (
                  <button
                    type="button"
                    className="btn btn--claim"
                    onClick={() => {
                      sound.playClaim();
                      onAction({ kind: 'claim_chow', optionIndex: 0 });
                    }}
                  >
                    CHOW
                  </button>
                )}
                {state.myClaimPrompt.chowOptions.length > 1 && (
                  <button
                    type="button"
                    className="btn btn--claim"
                    onClick={() => setShowChowPicker((v) => !v)}
                  >
                    CHOW ({state.myClaimPrompt.chowOptions.length})
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => {
                    setShowChowPicker(false);
                    onAction({ kind: 'claim_pass' });
                  }}
                >
                  Pass
                </button>
              </div>

              {showChowPicker && state.myClaimPrompt.chowOptions.length > 1 && (
                <div className="chow-picker">
                  <span className="chow-picker__label">Choose sequence:</span>
                  {state.myClaimPrompt.chowOptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="chow-option-btn"
                      onClick={() => {
                        sound.playClaim();
                        setShowChowPicker(false);
                        onAction({ kind: 'claim_chow', optionIndex: idx });
                      }}
                    >
                      {opt.allKeys.map((k, kIdx) => (
                        <MahjongTile key={kIdx} tileKey={k} size="xs" showLabel={false} />
                      ))}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="status-bar">
              <div className="status-bar__left">
                <PlayerBadge
                  player={me}
                  isActive={isMyTurn}
                  isDealer={state.dealerIndex === mySeat}
                  isSelf
                />
                <div className="turn-hint">
                  {state.waitingForClaims ? (
                    <span>
                      Waiting for other players to claim or pass
                      {claimSecondsLeft !== null ? ` (${claimSecondsLeft}s)` : '...'}
                    </span>
                  ) : isMyTurn ? (
                    selectedTileId ? (
                      <span>
                        Click the selected tile again or press <strong>Discard</strong>
                      </span>
                    ) : (
                      <span>Your turn — select a tile to discard</span>
                    )
                  ) : (
                    <span>Waiting for {state.players[state.currentPlayer].name}...</span>
                  )}
                </div>
              </div>

              {tenpaiWaits.length > 0 && (
                <div className="tenpai-pill" title="You are 1 tile away from winning!">
                  <span className="tenpai-pill__label">
                    {selectedTileId ? 'Waits if discarded:' : 'Ready (Tenpai) — Needs:'}
                  </span>
                  <div className="tenpai-pill__tiles">
                    {tenpaiWaits.slice(0, 8).map((key) => (
                      <MahjongTile key={key} tileKey={key} size="xs" showLabel={false} />
                    ))}
                  </div>
                </div>
              )}

              <div className="status-bar__actions">
                {canTsumo && (
                  <button
                    type="button"
                    className="btn btn--win"
                    onClick={() => {
                      sound.playWin();
                      onAction({ kind: 'tsumo' });
                    }}
                  >
                    WIN (TSUMO)!
                  </button>
                )}
                {concealedKongs.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="btn btn--claim"
                    onClick={() => {
                      sound.playClaim();
                      onAction({ kind: 'ankan', tileKey: key });
                    }}
                  >
                    Kong ({TILE_META[key].shortLabel})
                  </button>
                ))}
                {addedKongs.map((ak) => (
                  <button
                    key={ak.tile.id}
                    type="button"
                    className="btn btn--claim"
                    onClick={() => {
                      sound.playClaim();
                      onAction({ kind: 'kakan', meldIndex: ak.meldIndex, tileId: ak.tile.id });
                    }}
                  >
                    Add Kong ({TILE_META[ak.tile.key].shortLabel})
                  </button>
                ))}
                {isMyTurn && selectedTileId && (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => handleDiscard(selectedTileId)}
                  >
                    Discard Selected
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* BOTTOM SEAT (YOU) */}
        <section className="seat seat--bottom" aria-label="Your hand">
          <div className="human-rack">
            <div className="human-hand">
              {orderedMyHand.map((tile) => {
                const isDrawn = tile.id === me.justDrawnId && isMyTurn;
                return (
                  <MahjongTile
                    key={tile.id}
                    tileKey={tile.key}
                    size="lg"
                    selected={selectedTileId === tile.id}
                    justDrawn={isDrawn}
                    disabled={!isMyTurn}
                    showLabel={showLabels}
                    onClick={() => handleTileClick(tile)}
                    onDoubleClick={() => handleDiscard(tile.id)}
                  />
                );
              })}
            </div>
            {me.melds.length > 0 && (
              <div className="human-melds">
                <MeldStrip melds={me.melds} size="md" showLabels={showLabels} />
              </div>
            )}
          </div>
        </section>
      </main>

      {state.phase === 'round_over' && (
        <RoundModal
          state={state}
          showLabels={showLabels}
          canControlRound={canControlRound}
          onNextRound={() => {
            sound.playSelect();
            onAction({ kind: 'next_round' });
          }}
          onNewMatch={() => {
            sound.playSelect();
            onAction({ kind: 'new_match' });
          }}
        />
      )}
    </div>
  );
};
