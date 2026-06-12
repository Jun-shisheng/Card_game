import Phaser from 'phaser';
import { generateAllTextures } from '../textures/TextureFactory';
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    const barBg = this.add.rectangle(640, 360, 404, 24, 0x1a1a2e);
    const bar = this.add.rectangle(440, 360, 0, 20, 0xc4a35a).setOrigin(0, 0.5);

    this.add.text(640, 320, '日月星', {
      fontSize: '28px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#c4a35a',
    }).setOrigin(0.5);

    this.load.on('progress', (v: number) => {
      bar.width = 400 * v;
    });
    void barBg;
  }

  create(): void {
    generateAllTextures(this);
    this.scene.start('MenuScene');
  }
}
