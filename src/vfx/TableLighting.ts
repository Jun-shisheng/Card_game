import Phaser from 'phaser';
import { PALETTE } from '../theme/palette';
import { TABLE_LAYOUT, trayCenter } from '../theme/tavernLayout';

/** 牌桌暖光点光源 — 宇宙水墨夜幕中的烛光感 */
export class TableLighting {
  private lights: Phaser.GameObjects.PointLight[] = [];

  constructor(scene: Phaser.Scene) {
    const center = trayCenter();
    this.lights.push(
      scene.add.pointlight(center.x, center.y, PALETTE.candleGlow, 420, 0.55, 0.04).setDepth(5),
    );

    for (const pos of ['sun', 'moon', 'star'] as const) {
      const seat = TABLE_LAYOUT.seats[pos];
      this.lights.push(
        scene.add
          .pointlight(seat.x, seat.y, PALETTE.gold, 180, 0.25, 0.06)
          .setDepth(5),
      );
    }
  }

  flicker(scene: Phaser.Scene): void {
    scene.time.addEvent({
      delay: 140,
      loop: true,
      callback: () => {
        for (const l of this.lights) {
          l.intensity = Phaser.Math.FloatBetween(0.18, l === this.lights[0] ? 0.6 : 0.32);
        }
      },
    });
  }

  destroy(): void {
    this.lights.forEach(l => l.destroy());
    this.lights = [];
  }
}
