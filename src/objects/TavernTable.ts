import Phaser from 'phaser';
import { PALETTE } from '../theme/palette';
import { trayScreenRect } from '../theme/tavernLayout';

/** 背景 + 投骰区四边边框（2D 层保证四边始终清晰可见） */
export class TavernTable {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(0, 0).setDepth(-10);
    this.drawBackground();
    this.drawTrayBorder();
  }

  private drawBackground(): void {
    const g = this.scene.add.graphics();
    g.fillStyle(PALETTE.ink, 1);
    g.fillRect(0, 0, 1280, 720);
    this.container.add(g);
  }

  private drawTrayBorder(): void {
    const tray = trayScreenRect();
    const g = this.scene.add.graphics();

    g.lineStyle(10, PALETTE.woodDark, 1);
    g.strokeRect(tray.x, tray.y, tray.w, tray.h);
    g.lineStyle(3, PALETTE.woodLight, 0.85);
    g.strokeRect(tray.x + 6, tray.y + 6, tray.w - 12, tray.h - 12);

    this.container.add(g);
  }

  destroy(): void {
    this.container.destroy();
  }
}
