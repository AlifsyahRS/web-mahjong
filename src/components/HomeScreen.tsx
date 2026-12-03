import React from 'react';
import { MahjongTile } from './MahjongTile';

interface HomeScreenProps {
  onSelectSingleplayer: () => void;
  onSelectMultiplayer: () => void;
  onOpenRules: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onSelectSingleplayer,
  onSelectMultiplayer,
  onOpenRules,
}) => {
  return (
    <div className="home-screen">
      <div className="home-hero">
        <div className="home-tiles-showcase" aria-hidden="true">
          <MahjongTile tileKey="1s" size="md" showLabel={false} />
          <MahjongTile tileKey="R" size="md" showLabel={false} />
          <MahjongTile tileKey="G" size="md" showLabel={false} />
          <MahjongTile tileKey="B" size="md" showLabel={false} />
          <MahjongTile tileKey="9m" size="md" showLabel={false} />
        </div>
        <h1 className="home-title">Jade Table Mahjong</h1>
        <p className="home-subtitle">
          Classic 136-tile 4-player Mahjong. Play solo against smart bots or host a room on your
          local Wi-Fi network.
        </p>

        <div className="mode-grid">
          <button
            type="button"
            className="mode-card mode-card--solo"
            onClick={onSelectSingleplayer}
          >
            <div className="mode-card__icon" aria-hidden="true">
              東
            </div>
            <h2 className="mode-card__title">Singleplayer vs. Bots</h2>
            <p className="mode-card__desc">
              Jump straight into a match against 3 distinct AI opponents (Kaze, Ryu &amp; Hana) with
              adjustable speed and Tenpai helper.
            </p>
            <span className="mode-card__cta">Play Solo →</span>
          </button>

          <button
            type="button"
            className="mode-card mode-card--multi"
            onClick={onSelectMultiplayer}
          >
            <div className="mode-card__icon" aria-hidden="true">
              發
            </div>
            <h2 className="mode-card__title">Multiplayer Lobby (LAN)</h2>
            <p className="mode-card__desc">
              Create or join a room with up to 4 devices on the same local network. Empty seats are
              automatically filled with bots.
            </p>
            <span className="mode-card__cta">Open Lobby →</span>
          </button>
        </div>

        <div className="home-footer">
          <button type="button" className="btn btn--secondary" onClick={onOpenRules}>
            ? How to Play &amp; Tile Guide
          </button>
        </div>
      </div>
    </div>
  );
};
