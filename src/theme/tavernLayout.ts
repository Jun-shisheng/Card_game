import { Position } from '../types';

/** 1280×720 — 标准卡牌游戏三区：上对手 / 中战场 / 下手牌 */
export const VIEW = { w: 1280, h: 720, cx: 640, cy: 360 } as const;

/** 日月星固定时针：星12 / 日4 / 月8；己方永远在 6 点 */
export const POSITION_CLOCK: Record<Position, number> = {
  star: 12,
  sun: 4,
  moon: 8,
};

const HUMAN_CLOCK = 6;

/**
 * 席位锚点 — 贴边但不挤占中央战场与底部手牌区
 * 下手牌区约占屏幕下方 32%（y 490+）
 */
const HOUR_COORDS: Record<number, { x: number; y: number }> = {
  12: { x: VIEW.cx, y: 82 },
  2: { x: 1175, y: 285 },
  4: { x: 1175, y: 285 },
  6: { x: VIEW.cx, y: 438 },
  8: { x: 105, y: 285 },
  10: { x: 105, y: 285 },
};

export interface SeatLayout {
  x: number;
  y: number;
  scale: number;
  tilt: number;
  depth: number;
}

export interface TableLayout {
  human: Position;
  seats: Record<Position, SeatLayout>;
  tray: { x: number; y: number; width: number; height: number };
}

/** 投骰区正方形 — 只改 sidePx 即可同步屏幕与 3D 物理盘大小 */
export const DICE_TRAY = {
  /** 屏幕边长 (px)，1280×720 下推荐 420–560 */
  sidePx: 540,
  /** 500px ↔ 4.4 world units */
  worldPerPx: 4.4 / 500,
  get worldSize(): number {
    return this.sidePx * this.worldPerPx;
  },
  /** 顶边贴近画面上沿 */
  get centerY(): number {
    return this.sidePx / 2;
  },
} as const;

export const TAVERN = {
  tray: {
    width: DICE_TRAY.sidePx,
    height: DICE_TRAY.sidePx,
    scatterRx: 0,
    scatterRy: 0,
  },

  /** 手牌区 — 参考 Balatro/炉石：大卡、底部 1/3、收起露半张 */
  hand: {
    centerX: VIEW.cx,
    anchorY: 724,
    cardW: 142,
    cardH: 198,
    arch: 52,
    collapsedSink: 72,
    collapsedScale: 0.7,
    expandedScale: 1,
    hoverLift: 28,
    zoneHeight: 200,
    maxSpread: 760,
    minGap: 6,
  },

  /** 主位信息条 — 底左，底中留给手牌 */
  humanSeat: { x: 186, y: 592 },
  actionBar: { x: 1080, y: 640 },
  hud: { y: 28 },
} as const;

let _layout: TableLayout = buildLayout('sun');

export function setHumanPosition(human: Position): void {
  _layout = buildLayout(human);
}

export function getLayout(): TableLayout {
  return _layout;
}

function screenHourFor(position: Position, human: Position): number {
  const offset = HUMAN_CLOCK - POSITION_CLOCK[human];
  return ((((POSITION_CLOCK[position] + offset) % 12) + 12) % 12) || 12;
}

function hourCoord(hour: number): { x: number; y: number } {
  if (HOUR_COORDS[hour]) return { ...HOUR_COORDS[hour] };
  const theta = ((hour - 12) * 30 * Math.PI) / 180;
  return {
    x: VIEW.cx + Math.sin(theta) * 520,
    y: VIEW.cy - Math.cos(theta) * 260,
  };
}

/** 日主位：己方略底左；手牌底中；星/月贴骰盘左右（避开 3D 视口） */
function buildSunMainLayout(): TableLayout {
  const { x, y } = TAVERN.humanSeat;
  const flankY = VIEW.cy - 20;
  return {
    human: 'sun',
    seats: {
      sun: { x, y, scale: 1, tilt: 0, depth: 1 },
      star: { x: 92, y: flankY, scale: 0.9, tilt: 0, depth: 0 },
      moon: { x: 1188, y: flankY, scale: 0.9, tilt: 0, depth: 0.55 },
    },
    tray: {
      x: VIEW.cx,
      y: DICE_TRAY.centerY,
      width: TAVERN.tray.width,
      height: TAVERN.tray.height,
    },
  };
}

export function isSunMainLayout(): boolean {
  return _layout.human === 'sun' && _layout.seats.sun.x < VIEW.cx - 200;
}

export function buildLayout(human: Position): TableLayout {
  if (human === 'sun') {
    return buildSunMainLayout();
  }

  const seats = {} as Record<Position, SeatLayout>;
  for (const pos of ['sun', 'moon', 'star'] as Position[]) {
    const hour = screenHourFor(pos, human);
    const { x, y } = hourCoord(hour);
    seats[pos] = {
      x,
      y,
      depth: hour === 6 ? 1 : hour === 12 ? 0 : 0.55,
      scale: 1,
      tilt: 0,
    };
  }

  return {
    human,
    seats,
    tray: {
      x: VIEW.cx,
      y: DICE_TRAY.centerY,
      width: TAVERN.tray.width,
      height: TAVERN.tray.height,
    },
  };
}

export function trayCenter(): { x: number; y: number } {
  return { x: _layout.tray.x, y: _layout.tray.y };
}

export function trayScreenRect(): { x: number; y: number; w: number; h: number } {
  const c = trayCenter();
  return {
    x: c.x - TAVERN.tray.width / 2,
    y: c.y - TAVERN.tray.height / 2,
    w: TAVERN.tray.width,
    h: TAVERN.tray.height,
  };
}

export function randomTrayPoint(_seed = 0): { x: number; y: number } {
  return trayCenter();
}

export const TABLE_LAYOUT = {
  get seats(): Record<Position, SeatLayout & { depth: number; lateral: number }> {
    const L = _layout.seats;
    return {
      sun: { ...L.sun, lateral: 0.85, depth: L.sun.depth },
      moon: { ...L.moon, lateral: -0.85, depth: L.moon.depth },
      star: { ...L.star, lateral: 0, depth: L.star.depth },
    };
  },
} as const;
