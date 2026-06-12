import Phaser from 'phaser';
import { PALETTE } from '../theme/palette';
import { Position } from '../types';

const DICE_DOTS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-0.28, -0.28], [0.28, 0.28]],
  3: [[-0.28, -0.28], [0, 0], [0.28, 0.28]],
  4: [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]],
  5: [[-0.28, -0.28], [0.28, -0.28], [0, 0], [-0.28, 0.28], [0.28, 0.28]],
  6: [[-0.28, -0.32], [-0.28, 0], [-0.28, 0.32], [0.28, -0.32], [0.28, 0], [0.28, 0.32]],
};

const DICE_COLORS: Record<Position, number> = {
  sun: PALETTE.sun,
  moon: PALETTE.moon,
  star: PALETTE.star,
};

const CARD_PHASE_COLORS: Record<string, number> = {
  observe: PALETTE.phase.observe,
  fortune: PALETTE.phase.fortune,
  strategy: PALETTE.phase.strategy,
};

const TUMBLE_FRAMES = 8;

export function generateAllTextures(scene: Phaser.Scene): void {
  generateIsoDiceTextures(scene);
  generateFlatDiceTextures(scene);
  generateCardTextures(scene);
  generateCardBackTexture(scene);
  generatePanelTexture(scene);
  generateParticleTexture(scene);
  generateDiceShadowTexture(scene);
}

/** 立体等距骰子 — 顶面 + 侧面，8 帧翻滚 */
function generateIsoDiceTextures(scene: Phaser.Scene): void {
  const w = 80;
  const h = 90;
  const positions: Position[] = ['sun', 'moon', 'star'];

  for (const pos of positions) {
    const base = DICE_COLORS[pos];
    const dark = Phaser.Display.Color.ValueToColor(base).darken(35).color;
    const light = Phaser.Display.Color.ValueToColor(base).lighten(15).color;

    for (let face = 1; face <= 6; face++) {
      for (let tumble = 0; tumble < TUMBLE_FRAMES; tumble++) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        drawIsoCube(g, w, h, base, dark, light, face, tumble);
        g.generateTexture(`dice3d_${pos}_${face}_${tumble}`, w, h);
        g.destroy();
      }
    }
  }
}

function drawIsoCube(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  base: number,
  dark: number,
  light: number,
  face: number,
  tumble: number,
): void {
  const cx = w / 2;
  const cy = h / 2 + 4;
  const tilt = (tumble / TUMBLE_FRAMES) * Math.PI * 2;
  const skewX = Math.sin(tilt) * 8;
  const skewY = Math.cos(tilt) * 4;

  // 地面阴影
  g.fillStyle(0x000000, 0.3);
  g.fillEllipse(cx, cy + 28, 36 + Math.abs(skewX), 10);

  // 左侧面
  g.fillStyle(dark, 1);
  g.beginPath();
  g.moveTo(cx - 22 + skewX, cy + 8);
  g.lineTo(cx - 8 + skewX, cy - 18 + skewY);
  g.lineTo(cx + skewX, cy - 12 + skewY);
  g.lineTo(cx - 14 + skewX, cy + 14);
  g.closePath();
  g.fillPath();

  // 右侧面
  g.fillStyle(light, 0.9);
  g.beginPath();
  g.moveTo(cx + 22 - skewX, cy + 8);
  g.lineTo(cx + 8 - skewX, cy - 18 + skewY);
  g.lineTo(cx - skewX, cy - 12 + skewY);
  g.lineTo(cx + 14 - skewX, cy + 14);
  g.closePath();
  g.fillPath();

  // 顶面（菱形）
  g.fillStyle(base, 1);
  g.beginPath();
  g.moveTo(cx - skewX, cy - 28 + skewY);
  g.lineTo(cx + 24 - skewX * 0.5, cy - 14 + skewY);
  g.lineTo(cx - skewX, cy + skewY);
  g.lineTo(cx - 24 - skewX * 0.5, cy - 14 + skewY);
  g.closePath();
  g.fillPath();

  g.lineStyle(1, PALETTE.gold, 0.35);
  g.strokePath();

  // 顶面点数
  const spread = 9;
  for (const [dx, dy] of DICE_DOTS[face]) {
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(cx - skewX + dx * spread, cy - 14 + skewY + dy * spread, 3.5);
  }

  // 棱边高光
  g.lineStyle(1, 0xffffff, 0.2);
  g.lineBetween(cx - skewX, cy - 28 + skewY, cx + 24 - skewX * 0.5, cy - 14 + skewY);
}

/** 平面小骰子（席位结果指示） */
function generateFlatDiceTextures(scene: Phaser.Scene): void {
  const size = 48;
  const positions: Position[] = ['sun', 'moon', 'star'];

  for (const pos of positions) {
    for (let face = 1; face <= 6; face++) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      const base = DICE_COLORS[pos];
      const dark = Phaser.Display.Color.ValueToColor(base).darken(30).color;

      g.fillStyle(dark, 1);
      g.fillRoundedRect(0, 0, size, size, 8);
      g.fillStyle(base, 0.9);
      g.fillRoundedRect(2, 2, size - 4, size - 4, 6);
      g.lineStyle(1, PALETTE.gold, 0.4);
      g.strokeRoundedRect(1, 1, size - 2, size - 2, 7);

      const cx = size / 2;
      const cy = size / 2;
      const spread = size * 0.18;
      for (const [dx, dy] of DICE_DOTS[face]) {
        g.fillStyle(0xffffff, 0.95);
        g.fillCircle(cx + dx * spread * 2, cy + dy * spread * 2, 3.5);
      }

      g.generateTexture(`dice_${pos}_${face}`, size, size);
      g.destroy();
    }
  }
}

function generateDiceShadowTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });
  g.fillStyle(0x000000, 0.4);
  g.fillEllipse(30, 12, 56, 18);
  g.generateTexture('dice_shadow', 60, 24);
  g.destroy();
}

function generateCardTextures(scene: Phaser.Scene): void {
  const cw = 120;
  const ch = 170;

  for (const [phase, color] of Object.entries(CARD_PHASE_COLORS)) {
    const g = scene.make.graphics({ x: 0, y: 0 });

    // 宣纸底色
    g.fillStyle(PALETTE.paper, 0.12);
    g.fillRoundedRect(0, 0, cw, ch, 10);
    g.fillStyle(PALETTE.inkWash, 0.95);
    g.fillRoundedRect(0, 0, cw, ch, 10);

    // 墨迹渗透边
    g.fillStyle(PALETTE.inkBleed, 0.25);
    g.fillCircle(8, ch - 8, 18);
    g.fillCircle(cw - 10, 12, 14);

    // 阶段色条
    g.fillStyle(color, 0.88);
    g.fillRoundedRect(6, 6, cw - 12, 30, 6);

    // 金边 + 角饰
    g.lineStyle(2, PALETTE.gold, 0.65);
    g.strokeRoundedRect(1, 1, cw - 2, ch - 2, 10);
    g.lineStyle(1, PALETTE.gold, 0.35);
    g.lineBetween(10, 8, 22, 8);
    g.lineBetween(cw - 22, ch - 10, cw - 10, ch - 10);

    g.lineStyle(1, PALETTE.paper, 0.12);
    g.lineBetween(12, 46, cw - 12, 46);

    // 星尘点缀
    for (let i = 0; i < 8; i++) {
      const px = Phaser.Math.Between(12, cw - 12);
      const py = Phaser.Math.Between(52, ch - 16);
      g.fillStyle(PALETTE.gold, Phaser.Math.FloatBetween(0.08, 0.4));
      g.fillCircle(px, py, Phaser.Math.FloatBetween(0.8, 2));
    }

    g.generateTexture(`card_${phase}`, cw, ch);
    g.destroy();
  }
}

function generateCardBackTexture(scene: Phaser.Scene): void {
  const cw = 120;
  const ch = 170;
  const g = scene.make.graphics({ x: 0, y: 0 });

  g.fillStyle(PALETTE.ink, 1);
  g.fillRoundedRect(0, 0, cw, ch, 10);
  g.lineStyle(2, PALETTE.gold, 0.5);
  g.strokeRoundedRect(2, 2, cw - 4, ch - 4, 8);

  // 星轨圆
  const cx = cw / 2;
  const cy = ch / 2;
  g.lineStyle(1, PALETTE.gold, 0.2);
  g.strokeCircle(cx, cy, 36);
  g.strokeCircle(cx, cy, 22);

  // 日月星符号点
  g.fillStyle(PALETTE.sun, 0.9);
  g.fillCircle(cx - 20, cy - 8, 5);
  g.fillStyle(PALETTE.moon, 0.9);
  g.fillCircle(cx + 20, cy - 8, 5);
  g.fillStyle(PALETTE.star, 0.9);
  g.fillCircle(cx, cy + 14, 5);

  g.generateTexture('card_back', cw, ch);
  g.destroy();
}

function generatePanelTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });
  const pw = 200;
  const ph = 130;
  g.fillStyle(PALETTE.inkWash, 0.92);
  g.fillRoundedRect(0, 0, pw, ph, 10);
  g.fillStyle(PALETTE.inkBleed, 0.2);
  g.fillCircle(pw - 12, ph - 10, 24);
  g.lineStyle(1, PALETTE.gold, 0.4);
  g.strokeRoundedRect(0, 0, pw, ph, 10);
  g.lineStyle(1, PALETTE.paper, 0.08);
  g.strokeRoundedRect(4, 4, pw - 8, ph - 8, 8);
  g.generateTexture('panel_bg', pw, ph);
  g.destroy();
}

function generateParticleTexture(scene: Phaser.Scene): void {
  const star = scene.make.graphics({ x: 0, y: 0 });
  star.fillStyle(0xffffff, 1);
  star.fillCircle(4, 4, 4);
  star.generateTexture('particle_star', 8, 8);
  star.destroy();

  const dust = scene.make.graphics({ x: 0, y: 0 });
  dust.fillStyle(PALETTE.candleGlow, 0.8);
  dust.fillCircle(3, 3, 3);
  dust.generateTexture('particle_dust', 6, 6);
  dust.destroy();
}

export const DICE_TUMBLE_FRAMES = TUMBLE_FRAMES;
