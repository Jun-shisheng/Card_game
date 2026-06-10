import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    const bar = this.add.rectangle(640, 360, 0, 20, 0x4ade80);
    this.load.on('progress', (v: number) => {
      bar.width = 400 * v;
    });
  }

  create(): void {
    this.scene.start('MenuScene');
  }
}
