import React from 'react';
import { TILE_META } from '../game/tiles';
import type { TileKey } from '../game/types';

interface MahjongTileProps {
  tileKey?: TileKey;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  highlighted?: boolean;
  justDrawn?: boolean;
  disabled?: boolean;
  showLabel?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  className?: string;
}

const DOT_RED = '#c0262d';
const DOT_GREEN = '#16794c';
const DOT_BLUE = '#1b3f8b';

function DotCircle({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <circle cx={cx} cy={cy} r={r * 0.62} fill="none" stroke="#fdfaf0" strokeWidth={r * 0.18} />
      <circle cx={cx} cy={cy} r={r * 0.22} fill="#fdfaf0" />
    </g>
  );
}

function renderPinSvg(value: number) {
  switch (value) {
    case 1:
      return (
        <g>
          <circle cx="24" cy="33" r="14.5" fill={DOT_GREEN} />
          <circle cx="24" cy="33" r="11.2" fill="none" stroke="#fdfaf0" strokeWidth="1.6" strokeDasharray="3 2" />
          <circle cx="24" cy="33" r="7.5" fill={DOT_RED} />
          <circle cx="24" cy="33" r="3.4" fill="#fdfaf0" />
          <circle cx="24" cy="33" r="1.5" fill={DOT_RED} />
        </g>
      );
    case 2:
      return (
        <g>
          <DotCircle cx={24} cy={20} r={8.2} color={DOT_GREEN} />
          <DotCircle cx={24} cy={46} r={8.2} color={DOT_BLUE} />
        </g>
      );
    case 3:
      return (
        <g>
          <DotCircle cx={14} cy={17} r={6.8} color={DOT_BLUE} />
          <DotCircle cx={24} cy={33} r={6.8} color={DOT_RED} />
          <DotCircle cx={34} cy={49} r={6.8} color={DOT_GREEN} />
        </g>
      );
    case 4:
      return (
        <g>
          <DotCircle cx={15} cy={20} r={7.2} color={DOT_BLUE} />
          <DotCircle cx={33} cy={20} r={7.2} color={DOT_GREEN} />
          <DotCircle cx={15} cy={46} r={7.2} color={DOT_GREEN} />
          <DotCircle cx={33} cy={46} r={7.2} color={DOT_BLUE} />
        </g>
      );
    case 5:
      return (
        <g>
          <DotCircle cx={14} cy={18} r={6.4} color={DOT_BLUE} />
          <DotCircle cx={34} cy={18} r={6.4} color={DOT_GREEN} />
          <DotCircle cx={24} cy={33} r={6.4} color={DOT_RED} />
          <DotCircle cx={14} cy={48} r={6.4} color={DOT_GREEN} />
          <DotCircle cx={34} cy={48} r={6.4} color={DOT_BLUE} />
        </g>
      );
    case 6:
      return (
        <g>
          <DotCircle cx={15} cy={16} r={6.2} color={DOT_GREEN} />
          <DotCircle cx={33} cy={16} r={6.2} color={DOT_GREEN} />
          <DotCircle cx={15} cy={35} r={6.2} color={DOT_RED} />
          <DotCircle cx={33} cy={35} r={6.2} color={DOT_RED} />
          <DotCircle cx={15} cy={50} r={6.2} color={DOT_RED} />
          <DotCircle cx={33} cy={50} r={6.2} color={DOT_RED} />
        </g>
      );
    case 7:
      return (
        <g>
          <DotCircle cx={13} cy={14} r={5.4} color={DOT_GREEN} />
          <DotCircle cx={24} cy={19} r={5.4} color={DOT_GREEN} />
          <DotCircle cx={35} cy={24} r={5.4} color={DOT_GREEN} />
          <DotCircle cx={15} cy={38} r={5.6} color={DOT_RED} />
          <DotCircle cx={33} cy={38} r={5.6} color={DOT_RED} />
          <DotCircle cx={15} cy={51} r={5.6} color={DOT_RED} />
          <DotCircle cx={33} cy={51} r={5.6} color={DOT_RED} />
        </g>
      );
    case 8:
      return (
        <g>
          {[14, 26.5, 39, 51.5].map((y, idx) => (
            <React.Fragment key={idx}>
              <DotCircle cx={15} cy={y} r={5.4} color={DOT_BLUE} />
              <DotCircle cx={33} cy={y} r={5.4} color={DOT_BLUE} />
            </React.Fragment>
          ))}
        </g>
      );
    case 9:
      return (
        <g>
          {[16, 33, 50].map((y, row) => {
            const color = row === 0 ? DOT_GREEN : row === 1 ? DOT_RED : DOT_BLUE;
            return (
              <React.Fragment key={row}>
                <DotCircle cx={12} cy={y} r={5.4} color={color} />
                <DotCircle cx={24} cy={y} r={5.4} color={color} />
                <DotCircle cx={36} cy={y} r={5.4} color={color} />
              </React.Fragment>
            );
          })}
        </g>
      );
    default:
      return null;
  }
}

function BambooStick({
  x,
  y,
  h,
  color,
  rotate,
}: {
  x: number;
  y: number;
  h: number;
  color: string;
  rotate?: number;
}) {
  const transform = rotate ? `rotate(${rotate} ${x} ${y + h / 2})` : undefined;
  return (
    <g transform={transform}>
      <rect x={x - 2.6} y={y} width={5.2} height={h} rx={2.2} fill={color} />
      <line x1={x - 3} y1={y + h * 0.5} x2={x + 3} y2={y + h * 0.5} stroke="#fdfaf0" strokeWidth="1.4" />
      <line x1={x} y1={y + 2} x2={x} y2={y + h - 2} stroke="#fdfaf0" strokeWidth="0.9" opacity="0.55" />
    </g>
  );
}

function renderSouSvg(value: number) {
  switch (value) {
    case 1:
      // Traditional stylized Jade Bird / Peacock emblem for 1 of Bamboo
      return (
        <g>
          <ellipse cx="24" cy="36" rx="10" ry="12" fill={DOT_GREEN} />
          <ellipse cx="24" cy="37" rx="6" ry="7.5" fill="#e8c547" />
          <circle cx="24" cy="21" r="6.5" fill={DOT_GREEN} />
          <polygon points="24,13 21,18 27,18" fill={DOT_RED} />
          <circle cx="22" cy="20" r="1.4" fill="#fdfaf0" />
          <path d="M14 48 Q24 55 34 48" fill="none" stroke={DOT_RED} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M16 32 Q10 38 15 44" fill="none" stroke={DOT_BLUE} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M32 32 Q38 38 33 44" fill="none" stroke={DOT_BLUE} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 2:
      return (
        <g>
          <BambooStick x={24} y={12} h={18} color={DOT_BLUE} />
          <BambooStick x={24} y={36} h={18} color={DOT_GREEN} />
        </g>
      );
    case 3:
      return (
        <g>
          <BambooStick x={24} y={12} h={18} color={DOT_BLUE} />
          <BambooStick x={16} y={36} h={18} color={DOT_GREEN} />
          <BambooStick x={32} y={36} h={18} color={DOT_GREEN} />
        </g>
      );
    case 4:
      return (
        <g>
          <BambooStick x={16} y={12} h={18} color={DOT_BLUE} />
          <BambooStick x={32} y={12} h={18} color={DOT_GREEN} />
          <BambooStick x={16} y={36} h={18} color={DOT_GREEN} />
          <BambooStick x={32} y={36} h={18} color={DOT_BLUE} />
        </g>
      );
    case 5:
      return (
        <g>
          <BambooStick x={14} y={12} h={18} color={DOT_GREEN} />
          <BambooStick x={34} y={12} h={18} color={DOT_BLUE} />
          <BambooStick x={24} y={24} h={18} color={DOT_RED} />
          <BambooStick x={14} y={36} h={18} color={DOT_BLUE} />
          <BambooStick x={34} y={36} h={18} color={DOT_GREEN} />
        </g>
      );
    case 6:
      return (
        <g>
          <BambooStick x={14} y={12} h={18} color={DOT_GREEN} />
          <BambooStick x={24} y={12} h={18} color={DOT_GREEN} />
          <BambooStick x={34} y={12} h={18} color={DOT_GREEN} />
          <BambooStick x={14} y={36} h={18} color={DOT_BLUE} />
          <BambooStick x={24} y={36} h={18} color={DOT_BLUE} />
          <BambooStick x={34} y={36} h={18} color={DOT_BLUE} />
        </g>
      );
    case 7:
      return (
        <g>
          <BambooStick x={24} y={8} h={14} color={DOT_RED} />
          <BambooStick x={14} y={25} h={13} color={DOT_GREEN} />
          <BambooStick x={24} y={25} h={13} color={DOT_BLUE} />
          <BambooStick x={34} y={25} h={13} color={DOT_GREEN} />
          <BambooStick x={14} y={42} h={13} color={DOT_GREEN} />
          <BambooStick x={24} y={42} h={13} color={DOT_BLUE} />
          <BambooStick x={34} y={42} h={13} color={DOT_GREEN} />
        </g>
      );
    case 8:
      return (
        <g>
          <BambooStick x={13} y={10} h={17} color={DOT_GREEN} />
          <BambooStick x={24} y={10} h={16} color={DOT_GREEN} rotate={-22} />
          <BambooStick x={24} y={10} h={16} color={DOT_GREEN} rotate={22} />
          <BambooStick x={35} y={10} h={17} color={DOT_GREEN} />
          <BambooStick x={13} y={38} h={17} color={DOT_BLUE} />
          <BambooStick x={24} y={39} h={16} color={DOT_BLUE} rotate={22} />
          <BambooStick x={24} y={39} h={16} color={DOT_BLUE} rotate={-22} />
          <BambooStick x={35} y={38} h={17} color={DOT_BLUE} />
        </g>
      );
    case 9:
      return (
        <g>
          {[10, 26, 42].map((y, row) => (
            <React.Fragment key={row}>
              <BambooStick x={13} y={y} h={13} color={DOT_GREEN} />
              <BambooStick x={24} y={y} h={13} color={DOT_RED} />
              <BambooStick x={35} y={y} h={13} color={DOT_BLUE} />
            </React.Fragment>
          ))}
        </g>
      );
    default:
      return null;
  }
}

function renderFaceContent(tileKey: TileKey) {
  const meta = TILE_META[tileKey];

  if (meta.suit === 'man') {
    return (
      <g>
        <text
          x="24"
          y="27"
          textAnchor="middle"
          fontSize="21"
          fontWeight="800"
          fill="#1b2432"
          fontFamily="'Noto Serif SC', 'Songti SC', Georgia, serif"
        >
          {meta.char}
        </text>
        <text
          x="24"
          y="52"
          textAnchor="middle"
          fontSize="21"
          fontWeight="800"
          fill={DOT_RED}
          fontFamily="'Noto Serif SC', 'Songti SC', Georgia, serif"
        >
          萬
        </text>
      </g>
    );
  }

  if (meta.suit === 'pin') {
    return renderPinSvg(meta.value);
  }

  if (meta.suit === 'sou') {
    return renderSouSvg(meta.value);
  }

  if (meta.suit === 'wind') {
    return (
      <text
        x="24"
        y="43"
        textAnchor="middle"
        fontSize="28"
        fontWeight="800"
        fill="#1b2432"
        fontFamily="'Noto Serif SC', 'Songti SC', Georgia, serif"
      >
        {meta.char}
      </text>
    );
  }

  // Dragons
  if (tileKey === 'R') {
    return (
      <text
        x="24"
        y="44"
        textAnchor="middle"
        fontSize="30"
        fontWeight="900"
        fill={DOT_RED}
        fontFamily="'Noto Serif SC', 'Songti SC', Georgia, serif"
      >
        中
      </text>
    );
  }
  if (tileKey === 'G') {
    return (
      <text
        x="24"
        y="44"
        textAnchor="middle"
        fontSize="29"
        fontWeight="900"
        fill={DOT_GREEN}
        fontFamily="'Noto Serif SC', 'Songti SC', Georgia, serif"
      >
        發
      </text>
    );
  }

  // White Dragon (ornate blue border)
  return (
    <g>
      <rect
        x="8"
        y="10"
        width="32"
        height="46"
        rx="4"
        fill="none"
        stroke={DOT_BLUE}
        strokeWidth="2.6"
      />
      <rect
        x="11.5"
        y="13.5"
        width="25"
        height="39"
        rx="2"
        fill="none"
        stroke={DOT_BLUE}
        strokeWidth="1.1"
        strokeDasharray="3 2"
      />
    </g>
  );
}

export const MahjongTile: React.FC<MahjongTileProps> = ({
  tileKey,
  faceDown = false,
  size = 'lg',
  selected = false,
  highlighted = false,
  justDrawn = false,
  disabled = false,
  showLabel = true,
  onClick,
  onDoubleClick,
  className = '',
}) => {
  const meta = tileKey ? TILE_META[tileKey] : null;

  const classes = [
    'mj-tile',
    `mj-tile--${size}`,
    faceDown ? 'mj-tile--back' : 'mj-tile--face',
    selected ? 'mj-tile--selected' : '',
    highlighted ? 'mj-tile--highlighted' : '',
    justDrawn ? 'mj-tile--just-drawn' : '',
    disabled ? 'mj-tile--disabled' : '',
    onClick ? 'mj-tile--interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (faceDown || !tileKey || !meta) {
    return (
      <div className={classes} aria-hidden="true">
        <div className="mj-tile__back-inner" />
      </div>
    );
  }

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={classes}
      onClick={disabled ? undefined : onClick}
      onDoubleClick={disabled ? undefined : onDoubleClick}
      title={meta.fullName}
      aria-label={meta.fullName}
      disabled={onClick ? disabled : undefined}
    >
      <svg viewBox="0 0 48 66" className="mj-tile__svg" aria-hidden="true">
        {renderFaceContent(tileKey)}
      </svg>
      {showLabel && size !== 'xs' && (
        <span className="mj-tile__badge">{meta.shortLabel}</span>
      )}
    </Tag>
  );
};
