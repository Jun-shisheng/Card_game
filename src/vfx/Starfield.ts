import Phaser from 'phaser';
import { PALETTE } from '../theme/palette';

/** 宇宙水墨星尘 — GPU 粒子飘落 */
export class Starfield {
  private emitter?: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: Phaser.Scene) {
    try {
      this.emitter = scene.add.particles(640, 0, 'particle_star', {
        x: { min: 0, max: 1280 },
        y: { min: -20, max: 0 },
        speedY: { min: 8, max: 28 },
        speedX: { min: -6, max: 6 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 0.6, end: 0 },
        lifespan: { min: 3000, max: 7000 },
        frequency: 180,
        quantity: 1,
        tint: [PALETTE.gold, PALETTE.paper, PALETTE.star],
        blendMode: 'ADD',
      });
      this.emitter.setDepth(-8);
    } catch {
      for (let i = 0; i < 40; i++) {
        const x = Phaser.Math.Between(0, 1280);
        const y = Phaser.Math.Between(0, 720);
        const star = scene.add.circle(x, y, 1, 0xffffff, 0.4).setDepth(-8);
        scene.tweens.add({
          targets: star,
          alpha: 0.1,
          duration: Phaser.Math.Between(2000, 5000),
          yoyo: true,
          repeat: -1,
        });
      }
    }
  }

  destroy(): void {
    this.emitter?.destroy();
  }
}
