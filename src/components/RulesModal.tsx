import React from 'react';
import { MahjongTile } from './MahjongTile';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="How to Play Mahjong">
      <div className="modal-card modal-card--wide rules-modal">
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow">Quick Reference</span>
            <h2 className="modal-title">How to Play 4-Player Mahjong</h2>
          </div>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <div className="rules-body">
          <section className="rules-section">
            <h3>1. Goal of the Game</h3>
            <p>
              Be the first player to assemble a <strong>14-tile winning hand</strong> made of{' '}
              <strong>4 Melds</strong> (sets of 3 or 4 tiles) plus <strong>1 Pair</strong> (2 identical
              tiles) — or <strong>7 Pairs</strong> (all concealed).
            </p>
            <div className="rules-examples">
              <div className="rules-example-block">
                <span className="rules-example-label">Chow (Sequence)</span>
                <div className="rules-tile-strip">
                  <MahjongTile tileKey="3s" size="sm" showLabel />
                  <MahjongTile tileKey="4s" size="sm" showLabel />
                  <MahjongTile tileKey="5s" size="sm" showLabel />
                </div>
              </div>
              <div className="rules-example-block">
                <span className="rules-example-label">Pong (Triplet)</span>
                <div className="rules-tile-strip">
                  <MahjongTile tileKey="R" size="sm" showLabel />
                  <MahjongTile tileKey="R" size="sm" showLabel />
                  <MahjongTile tileKey="R" size="sm" showLabel />
                </div>
              </div>
              <div className="rules-example-block">
                <span className="rules-example-label">Pair (Eyes)</span>
                <div className="rules-tile-strip">
                  <MahjongTile tileKey="7p" size="sm" showLabel />
                  <MahjongTile tileKey="7p" size="sm" showLabel />
                </div>
              </div>
            </div>
          </section>

          <section className="rules-section">
            <h3>2. The 136 Tiles</h3>
            <ul className="rules-list">
              <li>
                <strong>Characters (Manzu 1C–9C):</strong> Chinese numerals 一–九 over 萬.
              </li>
              <li>
                <strong>Dots (Pinzu 1D–9D):</strong> 1 through 9 circular medallions.
              </li>
              <li>
                <strong>Bamboo (Souzu 1B–9B):</strong> 1 (Jade Bird) through 9 bamboo stalks.
              </li>
              <li>
                <strong>Winds (E, S, W, N):</strong> 東 East, 南 South, 西 West, 北 North.
              </li>
              <li>
                <strong>Dragons (Red, Grn, Wht):</strong> 中 Red, 發 Green, and Blue-bordered White.
              </li>
            </ul>
          </section>

          <section className="rules-section">
            <h3>3. Controls & Claiming Discards</h3>
            <ul className="rules-list">
              <li>
                <strong>Your Turn:</strong> Click a tile once to select it, then click it again (or click{' '}
                <strong>Discard Selected</strong>) to discard. Double-clicking discards immediately.
              </li>
              <li>
                <strong>Win (Tsumo / Ron):</strong> Declare <strong>Win!</strong> when your 14th drawn
                tile or a bot&apos;s discard completes your hand.
              </li>
              <li>
                <strong>Pong / Kong:</strong> Claim any bot&apos;s discard if you hold 2 (Pong) or 3
                (Kong) matching tiles.
              </li>
              <li>
                <strong>Chow:</strong> Claim a discard from <strong>Hana (Left)</strong> to complete a
                3-tile run in the same suit.
              </li>
              <li>
                <strong>Tenpai Helper:</strong> When you are 1 tile away from winning, your waiting tiles
                appear automatically above your hand!
              </li>
            </ul>
          </section>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Got It — Back to Table
          </button>
        </div>
      </div>
    </div>
  );
};
