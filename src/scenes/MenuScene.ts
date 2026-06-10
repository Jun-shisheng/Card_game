import Phaser from 'phaser';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    this.add.text(640, 200, '日 月 星', {
      fontSize: '64px',
      fontFamily: 'serif',
      color: '#f59e0b',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(640, 280, '三人博弈卡牌', {
      fontSize: '20px',
      fontFamily: 'sans-serif',
      color: '#888888',
    }).setOrigin(0.5);

    const startBtn = this.add.text(640, 420, '开 始', {
      fontSize: '32px',
      fontFamily: 'sans-serif',
      color: '#ffffff',
      backgroundColor: '#1a2a1a',
      padding: { x: 40, y: 12 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    startBtn.on('pointerover', () => startBtn.setColor('#4ade80'));
    startBtn.on('pointerout', () => startBtn.setColor('#ffffff'));
    startBtn.on('pointerdown', () => {
      this.scene.start('GameScene');
    });
  }
}
