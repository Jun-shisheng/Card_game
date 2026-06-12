import Phaser from 'phaser';

const FONT = '"Noto Sans SC", sans-serif';

export class StatusBar {
  private text: Phaser.GameObjects.Text;
  private bg: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.bg = scene.add.graphics().setDepth(9);
    this.bg.fillStyle(0x0a0a12, 0.45);
    this.bg.fillRect(0, 688, 1280, 32);
    this.bg.lineStyle(1, 0xc4a35a, 0.2);
    this.bg.lineBetween(0, 688, 1280, 688);

    this.text = scene.add.text(640, 704, '', {
      fontSize: '14px',
      fontFamily: FONT,
      color: '#aaaaaa',
    }).setOrigin(0.5).setDepth(10);
  }

  setMessage(msg: string): void {
    this.text.setText(msg);
  }

  clear(): void {
    this.text.setText('');
  }
}
