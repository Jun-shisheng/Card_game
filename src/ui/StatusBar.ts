import Phaser from 'phaser';

export class StatusBar {
  private text: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.text = scene.add.text(640, 680, '', {
      fontSize: '16px',
      fontFamily: 'sans-serif',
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
