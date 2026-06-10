import Phaser from 'phaser';
import { Position } from '../types';

const DICE_COLORS: Record<Position, number> = {
  sun: 0xc41e3a,
  moon: 0x2563eb,
  star: 0x9b6fd4,
};

const SIZE = 72;
const RADIUS = 12;

export class DiceSprite {
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Graphics;
  private text: Phaser.GameObjects.Text;
  private position: Position;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, x: number, y: number, position: Position) {
    this.scene = scene;
    this.position = position;
    this.container = scene.add.container(x, y);

    this.bg = scene.add.graphics();
    this.redrawBg(0.9);

    this.text = scene.add.text(0, 0, '?', {
      fontSize: '32px',
      fontFamily: 'monospace',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.container.add([this.bg, this.text]);
  }

  private redrawBg(alpha: number): void {
    this.bg.clear();
    this.bg.fillStyle(DICE_COLORS[this.position], alpha);
    this.bg.lineStyle(2, 0xffffff, 0.3);
    this.bg.fillRoundedRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE, RADIUS);
    this.bg.strokeRoundedRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE, RADIUS);
  }

  setValue(value: number): void {
    this.text.setText(String(value));
    this.redrawBg(0.9);
  }

  reset(): void {
    this.text.setText('?');
  }

  async playRoll(finalValue: number, duration: number = 1200): Promise<void> {
    return new Promise(resolve => {
      let elapsed = 0;
      const interval = 60;
      const timer = this.scene.time.addEvent({
        delay: interval,
        repeat: Math.floor(duration / interval) - 1,
        callback: () => {
          elapsed += interval;
          if (elapsed < duration) {
            this.text.setText(String(Math.floor(Math.random() * 6) + 1));
          } else {
            this.setValue(finalValue);
            resolve();
          }
        },
      });
    });
  }

  setAlpha(alpha: number): void {
    this.container.setAlpha(alpha);
  }

  destroy(): void {
    this.container.destroy();
  }
}
