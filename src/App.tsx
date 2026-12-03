import React, { useEffect, useMemo, useState } from 'react';
import { MahjongTile } from './components/MahjongTile';
import { RoundModal } from './components/RoundModal';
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
import {
  canWin,
  getAddedKongs,
  getConcealedKongs,
  getWaitingTiles,
} from './game/handEvaluator';
import { sound } from './game/sound';
import { TILE_META, windToLabel } from './game/tiles';
import type { ChowOption, GameState, Meld, Player, Tile } from './game/types';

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
}: {
  player: Player;
  isActive: boolean;
  isDealer: boolean;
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
          {!player.isHuman && isActive && <span className="thinking-dots"> •••</span>}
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

export const App: React.FC = () => {
  const [game, setGame] = useState<GameState>(() => createNewGame());
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [fastMode, setFastMode] = useState<boolean>(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showChowPicker, setShowChowPicker] = useState<boolean>(false);

  useEffect(() => {
    sound.enabled = soundEnabled;
  }, [soundEnabled]);

  // Reset local selection when turn or phase changes
  useEffect(() => {
    setSelectedTileId(null);
    setShowChowPicker(false);
  }, [game.currentPlayer, game.phase, game.turnCount]);

  // Bot turn timer
  useEffect(() => {
    if (game.phase !== 'playing') return;
    const active = game.players[game.currentPlayer];
    if (active.isHuman) return;

    const delayMs = fastMode ? 240 : 650;
    const timer = window.setTimeout(() => {
      setGame((prev) => {
        if (prev.phase !== 'playing' || prev.players[prev.currentPlayer].isHuman) {
          return prev;
        }
        const next = stepBotTurn(prev);
        if (next.phase === 'round_over' && next.roundResult?.type === 'win') {
          sound.playWin();
        } else if (next.banner && next.banner.id !== prev.banner?.id && /PONG|KONG|CHOW/.test(next.banner.text)) {
          sound.playClaim();
        } else {
          sound.playDiscard();
        }
        return next;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [game.phase, game.currentPlayer, game.turnCount, fastMode, game.players]);

  const human = game.players[0];
  const rightBot = game.players[1];
  const topBot = game.players[2];
  const leftBot = game.players[3];

  const isHumanTurn = game.phase === 'playing' && game.currentPlayer === 0;

  // Separate newly drawn tile to the right end of the human hand for visual clarity
  const orderedHumanHand = useMemo(() => {
    if (!human.justDrawnId) return human.hand;
    const drawn = human.hand.find((t) => t.id === human.justDrawnId);
    if (!drawn) return human.hand;
    return [...human.hand.filter((t) => t.id !== human.justDrawnId), drawn];
  }, [human.hand, human.justDrawnId]);

  // Self-turn special actions for Human
  const humanCanTsumo = useMemo(
    () => isHumanTurn && canWin(human.hand, human.melds.length),
    [isHumanTurn, human.hand, human.melds.length],
  );

  const humanConcealedKongs = useMemo(
    () => (isHumanTurn && game.wall.length > 0 ? getConcealedKongs(human.hand) : []),
    [isHumanTurn, game.wall.length, human.hand],
  );

  const humanAddedKongs = useMemo(
    () => (isHumanTurn && game.wall.length > 0 ? getAddedKongs(human.hand, human.melds) : []),
    [isHumanTurn, game.wall.length, human.hand, human.melds],
  );

  // Tenpai waiting tiles (either when 13 tiles waiting, OR previewing waits if discarding selectedTileId)
  const tenpaiWaits = useMemo(() => {
    const expected13 = 13 - human.melds.length * 3;
    if (human.hand.length === expected13) {
      return getWaitingTiles(human.hand, human.melds.length);
    }
    if (isHumanTurn && selectedTileId) {
      const remaining = human.hand.filter((t) => t.id !== selectedTileId);
      if (remaining.length === expected13) {
        return getWaitingTiles(remaining, human.melds.length);
      }
    }
    return [];
  }, [human.hand, human.melds.length, isHumanTurn, selectedTileId]);

  const handleTileClick = (tile: Tile) => {
    if (!isHumanTurn) return;
    if (selectedTileId === tile.id) {
      // Second click on selected tile -> discard it!
      handleDiscard(tile.id);
    } else {
      sound.playSelect();
      setSelectedTileId(tile.id);
    }
  };

  const handleDiscard = (tileId: string) => {
    if (!isHumanTurn) return;
    sound.playDiscard();
    setGame((prev) => {
      const next = discardTile(prev, 0, tileId);
      if (next.phase === 'round_over' && next.roundResult?.type === 'win') {
        sound.playWin();
      }
      return next;
    });
    setSelectedTileId(null);
  };

  const handleTsumo = () => {
    sound.playWin();
    setGame((prev) => declareTsumo(prev, 0));
  };

  const handleConcealedKong = (key: typeof humanConcealedKongs[number]) => {
    sound.playClaim();
    setGame((prev) => declareConcealedKong(prev, 0, key));
  };

  const handleAddedKong = (meldIndex: number, tileId: string) => {
    sound.playClaim();
    setGame((prev) => declareAddedKong(prev, 0, meldIndex, tileId));
  };

  const handleClaimWin = () => {
    sound.playWin();
    setGame((prev) => claimHumanWin(prev));
  };

  const handleClaimKong = () => {
    sound.playClaim();
    setGame((prev) => claimHumanKong(prev));
  };

  const handleClaimPong = () => {
    sound.playClaim();
    setGame((prev) => claimHumanPong(prev));
  };

  const handleClaimChow = (option: ChowOption) => {
    sound.playClaim();
    setShowChowPicker(false);
    setGame((prev) => claimHumanChow(prev, option));
  };

  const handlePassClaim = () => {
    setShowChowPicker(false);
    setGame((prev) => {
      const next = passHumanClaim(prev);
      if (next.phase === 'round_over' && next.roundResult?.type === 'win') {
        sound.playWin();
      }
      return next;
    });
  };

  const handleNextRound = () => {
    sound.playSelect();
    setGame((prev) => startNextRound(prev));
  };

  const handleNewGame = () => {
    sound.playSelect();
    setGame(createNewGame());
  };

  const roundWindInfo = windToLabel(game.roundWind);
  const lastDiscardId = game.lastDiscard?.tile.id ?? null;

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-bar">
        <div className="top-bar__brand">
          <span className="brand-emblem">發</span>
          <div>
            <h1 className="brand-title">Jade Table Mahjong</h1>
            <span className="brand-sub">4-Player Classic • 136 Tiles</span>
          </div>
        </div>

        <div className="top-bar__controls">
          <button
            type="button"
            className={`chip-btn ${showLabels ? 'chip-btn--on' : ''}`}
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle English tile labels"
          >
            Labels: {showLabels ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            className={`chip-btn ${fastMode ? 'chip-btn--on' : ''}`}
            onClick={() => setFastMode((v) => !v)}
            title="Toggle bot turn speed"
          >
            Speed: {fastMode ? 'Fast' : 'Normal'}
          </button>
          <button
            type="button"
            className={`chip-btn ${soundEnabled ? 'chip-btn--on' : ''}`}
            onClick={() => setSoundEnabled((v) => !v)}
            title="Toggle tile sound effects"
          >
            Sound: {soundEnabled ? 'ON' : 'OFF'}
          </button>
          <button type="button" className="chip-btn" onClick={() => setShowRules(true)}>
            ? Rules
          </button>
          <button type="button" className="chip-btn chip-btn--accent" onClick={handleNewGame}>
            New Match
          </button>
        </div>
      </header>

      {/* Main Emerald Table */}
      <main className="table-surface">
        {/* TOP BOT (Ryu) */}
        <section className="seat seat--top" aria-label={`${topBot.name} seat`}>
          <div className="seat-header">
            <PlayerBadge
              player={topBot}
              isActive={game.phase === 'playing' && game.currentPlayer === 2}
              isDealer={game.dealerIndex === 2}
            />
            <MeldStrip melds={topBot.melds} size="sm" showLabels={showLabels} />
          </div>
          <div className="bot-hand-horizontal">
            {topBot.hand.map((t) => (
              <MahjongTile key={t.id} faceDown size="sm" />
            ))}
          </div>
        </section>

        {/* MIDDLE ROW: LEFT BOT | CENTER ARENA | RIGHT BOT */}
        <div className="table-middle">
          {/* LEFT BOT (Hana) */}
          <section className="seat seat--side seat--left" aria-label={`${leftBot.name} seat`}>
            <PlayerBadge
              player={leftBot}
              isActive={game.phase === 'playing' && game.currentPlayer === 3}
              isDealer={game.dealerIndex === 3}
            />
            <div className="bot-hand-vertical">
              {leftBot.hand.map((t) => (
                <div key={t.id} className="side-tile-back" aria-hidden="true" />
              ))}
            </div>
            <MeldStrip melds={leftBot.melds} size="sm" showLabels={showLabels} />
          </section>

          {/* CENTER ARENA: Discard Ponds + Compass */}
          <section className="center-arena" aria-label="Table center and discards">
            <div className="pond-slot pond-slot--top">
              <DiscardPond
                discards={topBot.discards}
                lastDiscardId={lastDiscardId}
                showLabels={showLabels}
              />
            </div>

            <div className="center-middle-row">
              <div className="pond-slot pond-slot--left">
                <DiscardPond
                  discards={leftBot.discards}
                  lastDiscardId={lastDiscardId}
                  showLabels={showLabels}
                />
              </div>

              {/* Center Compass Plaque */}
              <div className="compass-box">
                <div
                  className={`compass-dir compass-dir--top ${game.currentPlayer === 2 ? 'compass-dir--active' : ''}`}
                >
                  {windToLabel(topBot.seatWind).char}
                </div>
                <div className="compass-mid">
                  <div
                    className={`compass-dir compass-dir--left ${game.currentPlayer === 3 ? 'compass-dir--active' : ''}`}
                  >
                    {windToLabel(leftBot.seatWind).char}
                  </div>
                  <div className="compass-core">
                    <div className="compass-round">
                      {roundWindInfo.name} {game.roundNumber}
                    </div>
                    <div className="compass-wall">
                      <span className="compass-wall__num">{game.wall.length}</span>
                      <span className="compass-wall__lbl">left</span>
                    </div>
                  </div>
                  <div
                    className={`compass-dir compass-dir--right ${game.currentPlayer === 1 ? 'compass-dir--active' : ''}`}
                  >
                    {windToLabel(rightBot.seatWind).char}
                  </div>
                </div>
                <div
                  className={`compass-dir compass-dir--bottom ${game.currentPlayer === 0 ? 'compass-dir--active' : ''}`}
                >
                  {windToLabel(human.seatWind).char}
                </div>
              </div>

              <div className="pond-slot pond-slot--right">
                <DiscardPond
                  discards={rightBot.discards}
                  lastDiscardId={lastDiscardId}
                  showLabels={showLabels}
                />
              </div>
            </div>

            <div className="pond-slot pond-slot--bottom">
              <DiscardPond
                discards={human.discards}
                lastDiscardId={lastDiscardId}
                showLabels={showLabels}
              />
            </div>

            {/* Action Banner Toast */}
            {game.banner && (
              <div key={game.banner.id} className="action-banner" aria-live="polite">
                {game.banner.text}
              </div>
            )}
          </section>

          {/* RIGHT BOT (Kaze) */}
          <section className="seat seat--side seat--right" aria-label={`${rightBot.name} seat`}>
            <PlayerBadge
              player={rightBot}
              isActive={game.phase === 'playing' && game.currentPlayer === 1}
              isDealer={game.dealerIndex === 1}
            />
            <div className="bot-hand-vertical">
              {rightBot.hand.map((t) => (
                <div key={t.id} className="side-tile-back" aria-hidden="true" />
              ))}
            </div>
            <MeldStrip melds={rightBot.melds} size="sm" showLabels={showLabels} />
          </section>
        </div>

        {/* HUMAN ACTION / CLAIM / TENPAI BAR */}
        <section className="controls-dock" aria-label="Player actions">
          {game.phase === 'claim_prompt' && game.claimPrompt ? (
            <div className="claim-bar">
              <div className="claim-bar__preview">
                <MahjongTile
                  tileKey={game.claimPrompt.discardedTile.key}
                  size="md"
                  highlighted
                  showLabel={showLabels}
                />
                <div className="claim-bar__text">
                  <strong>{game.players[game.claimPrompt.discarderIndex].name}</strong> discarded{' '}
                  <span>{TILE_META[game.claimPrompt.discardedTile.key].fullName}</span>
                </div>
              </div>

              <div className="claim-bar__buttons">
                {game.claimPrompt.canWin && (
                  <button type="button" className="btn btn--win" onClick={handleClaimWin}>
                    WIN (RON)!
                  </button>
                )}
                {game.claimPrompt.canKong && (
                  <button type="button" className="btn btn--claim" onClick={handleClaimKong}>
                    KONG
                  </button>
                )}
                {game.claimPrompt.canPong && (
                  <button type="button" className="btn btn--claim" onClick={handleClaimPong}>
                    PONG
                  </button>
                )}
                {game.claimPrompt.chowOptions.length === 1 && (
                  <button
                    type="button"
                    className="btn btn--claim"
                    onClick={() => handleClaimChow(game.claimPrompt!.chowOptions[0])}
                  >
                    CHOW
                  </button>
                )}
                {game.claimPrompt.chowOptions.length > 1 && (
                  <button
                    type="button"
                    className="btn btn--claim"
                    onClick={() => setShowChowPicker((v) => !v)}
                  >
                    CHOW ({game.claimPrompt.chowOptions.length})
                  </button>
                )}
                <button type="button" className="btn btn--secondary" onClick={handlePassClaim}>
                  Pass
                </button>
              </div>

              {showChowPicker && game.claimPrompt.chowOptions.length > 1 && (
                <div className="chow-picker">
                  <span className="chow-picker__label">Choose sequence:</span>
                  {game.claimPrompt.chowOptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="chow-option-btn"
                      onClick={() => handleClaimChow(opt)}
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
                  player={human}
                  isActive={isHumanTurn}
                  isDealer={game.dealerIndex === 0}
                />
                <div className="turn-hint">
                  {isHumanTurn ? (
                    selectedTileId ? (
                      <span>
                        Click the selected tile again or press <strong>Discard</strong>
                      </span>
                    ) : (
                      <span>Your turn — select a tile to discard</span>
                    )
                  ) : (
                    <span>Waiting for {game.players[game.currentPlayer].name}...</span>
                  )}
                </div>
              </div>

              {/* Tenpai / Waiting Tiles Helper */}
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

              {/* Active Turn Action Buttons */}
              <div className="status-bar__actions">
                {humanCanTsumo && (
                  <button type="button" className="btn btn--win" onClick={handleTsumo}>
                    WIN (TSUMO)!
                  </button>
                )}
                {humanConcealedKongs.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="btn btn--claim"
                    onClick={() => handleConcealedKong(key)}
                  >
                    Kong ({TILE_META[key].shortLabel})
                  </button>
                ))}
                {humanAddedKongs.map((ak) => (
                  <button
                    key={ak.tile.id}
                    type="button"
                    className="btn btn--claim"
                    onClick={() => handleAddedKong(ak.meldIndex, ak.tile.id)}
                  >
                    Add Kong ({TILE_META[ak.tile.key].shortLabel})
                  </button>
                ))}
                {isHumanTurn && selectedTileId && (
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

        {/* HUMAN HAND + OPEN MELDS */}
        <section className="seat seat--bottom" aria-label="Your hand">
          <div className="human-rack">
            <div className="human-hand">
              {orderedHumanHand.map((tile) => {
                const isDrawn = tile.id === human.justDrawnId && isHumanTurn;
                return (
                  <MahjongTile
                    key={tile.id}
                    tileKey={tile.key}
                    size="lg"
                    selected={selectedTileId === tile.id}
                    justDrawn={isDrawn}
                    disabled={!isHumanTurn}
                    showLabel={showLabels}
                    onClick={() => handleTileClick(tile)}
                    onDoubleClick={() => handleDiscard(tile.id)}
                  />
                );
              })}
            </div>
            {human.melds.length > 0 && (
              <div className="human-melds">
                <MeldStrip melds={human.melds} size="md" showLabels={showLabels} />
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Modals */}
      {game.phase === 'round_over' && (
        <RoundModal
          state={game}
          showLabels={showLabels}
          onNextRound={handleNextRound}
          onNewMatch={handleNewGame}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
};
