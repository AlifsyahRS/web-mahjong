import React from 'react';
import type { ClientGameState } from '../game/multiplayerTypes';
import { windToLabel } from '../game/tiles';
import { MahjongTile } from './MahjongTile';

interface RoundModalProps {
  state: ClientGameState;
  showLabels: boolean;
  canControlRound: boolean;
  onNextRound: () => void;
  onNewMatch: () => void;
}

export const RoundModal: React.FC<RoundModalProps> = ({
  state,
  showLabels,
  canControlRound,
  onNextRound,
  onNewMatch,
}) => {
  const result = state.roundResult;
  if (!result) return null;

  const isWin = result.type === 'win' && result.winnerIndex !== undefined;
  const winner = isWin ? state.players[result.winnerIndex!] : null;
  const discarder =
    result.discarderIndex !== undefined ? state.players[result.discarderIndex] : null;
  const roundLabel = `${windToLabel(state.roundWind).name} ${state.roundNumber}`;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Round Result">
      <div className="modal-card modal-card--wide">
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow">{roundLabel} Complete</span>
            <h2 className="modal-title">
              {isWin && winner
                ? `${winner.name} Wins! (${result.winType === 'tsumo' ? 'Self-Draw / Tsumo' : `Discard / Ron from ${discarder?.name ?? ''}`})`
                : 'Exhaustive Draw — Wall Empty'}
            </h2>
          </div>
          {isWin && result.totalFan !== undefined && (
            <div className="win-badge">
              <span className="win-badge__fan">{result.totalFan} Fan</span>
              <span className="win-badge__pts">+{result.pointsWon?.toLocaleString()} pts</span>
            </div>
          )}
        </div>

        {isWin && winner && (
          <div className="round-winning-hand">
            <div className="round-hand-row">
              {winner.hand.map((tile) => (
                <MahjongTile
                  key={tile.id}
                  tileKey={tile.key}
                  size="md"
                  highlighted={result.winningTile?.id === tile.id}
                  showLabel={showLabels}
                />
              ))}
              {winner.melds.length > 0 && <div className="meld-divider" />}
              {winner.melds.map((meld, mIdx) => (
                <div key={mIdx} className="round-meld-group">
                  {meld.tiles.map((t, tIdx) => (
                    <MahjongTile
                      key={t.id}
                      tileKey={t.key}
                      faceDown={meld.type === 'ankan' && (tIdx === 0 || tIdx === 3)}
                      size="md"
                      showLabel={showLabels}
                    />
                  ))}
                </div>
              ))}
            </div>

            {result.fanItems && result.fanItems.length > 0 && (
              <div className="fan-list">
                {result.fanItems.map((item, idx) => (
                  <div key={idx} className="fan-item">
                    <div>
                      <span className="fan-item__name">{item.name}</span>
                      <span className="fan-item__desc">{item.description}</span>
                    </div>
                    <span className="fan-item__val">+{item.fan} Fan</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="score-board-grid">
          {state.players.map((p, idx) => {
            const delta = result.scoreChanges[idx];
            const wind = windToLabel(p.seatWind);
            return (
              <div
                key={p.id}
                className={`score-card ${idx === result.winnerIndex ? 'score-card--winner' : ''}`}
              >
                <div className="score-card__top">
                  <span className="wind-pill">{wind.char}</span>
                  <span className="score-card__name">{p.name}</span>
                </div>
                <div className="score-card__pts">{p.score.toLocaleString()}</div>
                <div
                  className={`score-card__delta ${
                    delta > 0 ? 'delta-pos' : delta < 0 ? 'delta-neg' : ''
                  }`}
                >
                  {delta > 0 ? `+${delta.toLocaleString()}` : delta < 0 ? delta.toLocaleString() : '±0'}
                </div>
              </div>
            );
          })}
        </div>

        <div className="modal-actions">
          {canControlRound ? (
            <>
              <button type="button" className="btn btn--secondary" onClick={onNewMatch}>
                Reset Match
              </button>
              <button type="button" className="btn btn--primary" onClick={onNextRound}>
                Next Round →
              </button>
            </>
          ) : (
            <span className="waiting-host-text">
              Waiting for host to start the next round...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
