import Phaser from 'phaser';
import { PALETTE } from '../theme/palette';

/** 小丑牌式 Juice + Phaser 4 GPU 粒子 */
export class JuiceEffects {
  private scene: Phaser.Scene;
  private flashRect?: Phaser.GameObjects.Rectangle;
  private glowFilter?: Phaser.Filters.Glow;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  shake(intensity = 0.008, duration = 280): void {
    this.scene.cameras.main.shake(duration, intensity);
  }

  flash(color: number = PALETTE.gold, alpha = 0.35, duration = 180): void {
    if (this.flashRect) this.flashRect.destroy();
    const { width, height } = this.scene.cameras.main;
    this.flashRect = this.scene.add
      .rectangle(width / 2, height / 2, width, height, color, alpha)
      .setDepth(999)
      .setScrollFactor(0);
    this.scene.tweens.add({
      targets: this.flashRect,
      alpha: 0,
      duration,
      onComplete: () => this.flashRect?.destroy(),
    });
  }

  pop(target: Phaser.GameObjects.GameObject, scale = 1.12, y = -18): void {
    this.scene.tweens.add({
      targets: target,
      scaleX: scale,
      scaleY: scale,
      y: `+=${y}`,
      duration: 220,
      ease: 'Back.easeOut',
    });
  }

  unpop(target: Phaser.GameObjects.GameObject, baseY: number): void {
    this.scene.tweens.add({
      targets: target,
      scaleX: 1,
      scaleY: 1,
      y: baseY,
      duration: 180,
      ease: 'Cubic.easeOut',
    });
  }

  tweenBar(
    graphics: Phaser.GameObjects.Graphics,
    draw: (progress: number) => void,
    duration = 400,
  ): void {
    const proxy = { p: 0 };
    this.scene.tweens.add({
      targets: proxy,
      p: 1,
      duration,
      ease: 'Cubic.easeOut',
      onUpdate: () => draw(proxy.p),
    });
  }

  /** GPU 粒子爆发 */
  burst(x: number, y: number, color: number = PALETTE.gold, count = 12): void {
    try {
      const emitter = this.scene.add.particles(x, y, 'particle_star', {
        speed: { min: 40, max: 140 },
        scale: { start: 0.7, end: 0 },
        alpha: { start: 0.9, end: 0 },
        lifespan: 500,
        quantity: count,
        emitting: false,
        tint: color,
        blendMode: 'ADD',
      });
      emitter.setDepth(80);
      emitter.explode(count);
      this.scene.time.delayedCall(700, () => emitter.destroy());
    } catch {
      for (let i = 0; i < count; i++) {
        const dot = this.scene.add.circle(x, y, 3, color, 0.8).setDepth(80);
        this.scene.tweens.add({
          targets: dot,
          x: x + Phaser.Math.Between(-60, 60),
          y: y + Phaser.Math.Between(-60, 60),
          alpha: 0,
          duration: 400,
          onComplete: () => dot.destroy(),
        });
      }
    }
  }

  phasePulse(color: number): void {
    const cam = this.scene.cameras.main;
    this.scene.tweens.add({
      targets: cam,
      zoom: 1.015,
      duration: 200,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });
    if (this.glowFilter) {
      this.scene.tweens.add({
        targets: this.glowFilter,
        outerStrength: 6,
        duration: 200,
        yoyo: true,
      });
    }
    this.flash(color, 0.1, 280);
  }

  /** Phaser 4 Glow — 宇宙水墨金色氛围 */
  enableAmbientGlow(color: number = PALETTE.gold, strength = 3): void {
    try {
      const cam = this.scene.cameras.main;
      this.glowFilter = cam.filters.external.addGlow(
        color,
        strength,
        0,
        0.6,
        false,
        8,
        8,
      );
    } catch {
      // Canvas 模式降级
    }
  }

  enableShadow(): void {
    try {
      this.scene.cameras.main.filters.internal.addShadow(2, 4, 0.4, 0.6, 0x000000, 4, 0.35);
    } catch {
      // 静默降级
    }
  }
}
