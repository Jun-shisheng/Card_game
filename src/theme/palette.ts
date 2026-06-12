/** 宇宙水墨 × 全屏斜透视牌桌 × 小丑牌 Juice */
export const PALETTE = {
  void: 0x0a0a12,
  panel: 0x1a1a2e,
  ink: 0x0a0a12,
  inkWash: 0x141824,
  inkBleed: 0x2a2040,
  /** 牌桌木面 + 墨染毡垫 */
  woodDark: 0x1a1008,
  woodMid: 0x3d2817,
  woodLight: 0x6b4a32,
  woodGrain: 0x2a1810,
  candle: 0xffb347,
  candleGlow: 0xffd080,
  felt: 0x101820,
  inkFelt: 0x1a4a32,
  gold: 0xc4a35a,
  paper: 0xe8ddd0,
  shadow: 0x6b3fa0,
  radiance: 0x2d8a4e,
  radianceBright: 0x4ade80,
  darkness: 0x6b3fa0,

  sun: 0xc41e3a,
  moon: 0x2563eb,
  star: 0x9b6fd4,

  phase: {
    observe: 0xd97706,
    fortune: 0x7c3aed,
    strategy: 0x059669,
    combat: 0xdc2626,
    resolve: 0x0891b2,
  },
} as const;

export const PHASE_GLOW: Record<string, number> = {
  observe: PALETTE.phase.observe,
  fortune: PALETTE.phase.fortune,
  strategy: PALETTE.phase.strategy,
  combat: PALETTE.phase.combat,
  resolve: PALETTE.phase.resolve,
};
