import Phaser from 'phaser';
import { Position } from '../types';
import { JuiceEffects } from '../vfx/JuiceEffects';
import { DICE_TUMBLE_FRAMES } from '../textures/TextureFactory';
import { PALETTE } from '../theme/palette';
import { trayCenter } from '../theme/tavernLayout';

const ISO_W = 72;
const ISO_H = 82;
const MINI_SIZE = 58;

export type DiceDisplayMode = 'arena' | 'badge';

/**
 * 立体骰子 — 骰盘掷入 / 散落停稳 / 选中光晕
 */
export class DiceSprite {
  private container: Phaser.GameObjects.Container;
  private sprite: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;
  private ring?: Phaser.GameObjects.Graphics;
  private position: Position;
  private scene: Phaser.Scene;
  private juice: JuiceEffects;
  private mode: DiceDisplayMode;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    position: Position,
    mode: DiceDisplayMode = 'arena',
  ) {
    this.scene = scene;
    this.position = position;
    this.mode = mode;
    this.juice = new JuiceEffects(scene);
    this.container = scene.add.container(x, y);

    if (mode === 'arena') {
      this.shadow = scene.add.image(0, 16, 'dice_shadow').setAlpha(0.45);
      this.sprite = scene.add
        .image(0, 0, `dice3d_${position}_1_0`)
        .setDisplaySize(ISO_W, ISO_H);
      this.container.add([this.shadow, this.sprite]);
    } else {
      this.shadow = scene.add.image(0, 0, 'dice_shadow').setAlpha(0).setVisible(false);
      this.sprite = scene.add
        .image(0, 0, `dice_${position}_1`)
        .setDisplaySize(MINI_SIZE, MINI_SIZE);
      this.container.add(this.sprite);
    }
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.container;
  }

  setValue(value: number): void {
    if (this.mode === 'arena') {
      this.sprite.setTexture(`dice3d_${this.position}_${value}_0`);
      this.sprite.setDisplaySize(ISO_W, ISO_H);
    } else {
      this.sprite.setTexture(`dice_${this.position}_${value}`);
      this.sprite.setDisplaySize(MINI_SIZE, MINI_SIZE);
    }
    this.container.setScale(1);
    this.sprite.setAlpha(1);
  }

  reset(): void {
    if (this.mode === 'badge') {
      this.sprite.setTexture(`dice_${this.position}_1`);
      this.sprite.setAlpha(0.45);
    }
  }

  /**
   * 骰盘掷入 — 从上方落入、翻滚、弹跳散落（参考 Yahtzee 效果）
   */
  async playTrayDrop(
    finalValue: number,
    landX: number,
    landY: number,
    delayMs = 0,
  ): Promise<void> {
    if (this.mode !== 'arena') {
      return this.playRoll(finalValue, 700);
    }

    const c = trayCenter();
    const startX = c.x + Phaser.Math.Between(-40, 40);
    const startY = c.y - Phaser.Math.Between(120, 180);

    this.container.setPosition(startX, startY);
    this.container.setScale(0.5);
    this.container.setAlpha(0);
    this.shadow.setAlpha(0.2);
    this.sprite.setTexture(`dice3d_${this.position}_1_0`);

    await this.delay(delayMs);

    return new Promise(resolve => {
      // 空中翻滚 + 落向散落点
      let frame = 0;
      const tumbleTimer = this.scene.time.addEvent({
        delay: 45,
        repeat: 18,
        callback: () => {
          frame++;
          const tumble = frame % DICE_TUMBLE_FRAMES;
          const face = Phaser.Math.Between(1, 6);
          this.sprite.setTexture(`dice3d_${this.position}_${face}_${tumble}`);
        },
      });

      this.scene.tweens.add({
        targets: this.container,
        x: landX,
        y: landY,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        duration: 650,
        ease: 'Cubic.easeIn',
        onUpdate: tween => {
          const progress = tween.progress;
          const arc = Math.sin(progress * Math.PI) * -35;
          this.container.y = Phaser.Math.Linear(startY, landY, progress) + arc;
          this.shadow.setAlpha(0.2 + progress * 0.35);
        },
        onComplete: () => {
          tumbleTimer.destroy();
          this.setValue(finalValue);
          this.bounceSettle(resolve);
        },
      });
    });
  }

  private bounceSettle(resolve: () => void): void {
    this.juice.burst(this.container.x, this.container.y + 8, PALETTE.candleGlow, 8);

    this.scene.tweens.add({
      targets: this.container,
      y: this.container.y - 12,
      duration: 90,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: this.container,
          y: this.container.y + 12,
          scaleX: 1.08,
          scaleY: 0.92,
          duration: 100,
          ease: 'Bounce.easeOut',
          onComplete: () => {
            this.scene.tweens.add({
              targets: this.container,
              scaleX: 1,
              scaleY: 1,
              duration: 80,
              onComplete: () => resolve(),
            });
          },
        });
      },
    });
  }

  /** 选中光晕环 — 参考图底部白圈 */
  setSelectionRing(on: boolean): void {
    if (!on) {
      this.clearSelectionRing();
      return;
    }
    if (!this.ring) {
      this.ring = this.scene.add.graphics();
      this.container.addAt(this.ring, 0);
    }
    this.ring.clear();
    this.ring.lineStyle(3, 0xffffff, 0.85);
    this.ring.strokeEllipse(0, 20, 52, 18);
    this.ring.lineStyle(6, 0xffffff, 0.15);
    this.ring.strokeEllipse(0, 20, 60, 22);

    this.scene.tweens.add({
      targets: this.ring,
      alpha: { from: 0.5, to: 1 },
      duration: 600,
      yoyo: true,
      repeat: -1,
    });
  }

  clearSelectionRing(): void {
    if (this.ring) {
      this.scene.tweens.killTweensOf(this.ring);
      this.ring.destroy();
      this.ring = undefined;
    }
  }

  async playRoll(finalValue: number, duration = 800): Promise<void> {
    return new Promise(resolve => {
      const frames = Math.floor(duration / 60);
      let frame = 0;

      this.scene.tweens.add({
        targets: this.container,
        angle: { from: -12, to: 12 },
        duration: 70,
        yoyo: true,
        repeat: Math.floor(frames / 2),
      });

      const timer = this.scene.time.addEvent({
        delay: 60,
        repeat: frames - 1,
        callback: () => {
          frame++;
          const face = Phaser.Math.Between(1, 6);
          const tex = this.mode === 'arena'
            ? `dice3d_${this.position}_${face}_${frame % DICE_TUMBLE_FRAMES}`
            : `dice_${this.position}_${face}`;
          this.sprite.setTexture(tex);

          if (frame >= frames) {
            this.setValue(finalValue);
            this.container.setAngle(0);
            const m = this.container.getWorldTransformMatrix();
            this.juice.burst(m.tx, m.ty);
            this.scene.tweens.add({
              targets: this.container,
              scaleX: 1.1,
              scaleY: 1.1,
              duration: 100,
              yoyo: true,
              ease: 'Back.easeOut',
              onComplete: () => resolve(),
            });
          }
        },
      });
      void timer;
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise(r => this.scene.time.delayedCall(ms, r));
  }

  setAlpha(alpha: number): void {
    this.container.setAlpha(alpha);
  }

  setDepth(depth: number): void {
    this.container.setDepth(depth);
  }

  destroy(): void {
    this.clearSelectionRing();
    this.container.destroy();
  }
}
