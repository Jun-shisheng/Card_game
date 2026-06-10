import Phaser from 'phaser';
import { Position } from '../types';
import { POSITION_NAMES } from '../constants';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super({ key: 'ResultScene' });
  }

  create(data: { winner?: Position; loser?: Position; humanWin: boolean }): void {
    const isWin = data.humanWin;

    this.add.text(640, 200, isWin ? '独 赢' : '全 员 覆 灭', {
      fontSize: '56px',
      fontFamily: 'serif',
      color: isWin ? '#4ade80' : '#ef4444',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const subtitle = data.winner
      ? `${POSITION_NAMES[data.winner]}位获胜`
      : `${POSITION_NAMES[data.loser!]}位黑暗满值，星辰陨落`;
    this.add.text(640, 300, subtitle, {
      fontSize: '20px',
      fontFamily: 'sans-serif',
      color: '#aaaaaa',
    }).setOrigin(0.5);

    const restartBtn = this.add.text(640, 450, '再来一局', {
      fontSize: '28px',
      fontFamily: 'sans-serif',
      color: '#ffffff',
      backgroundColor: '#1a2a1a',
      padding: { x: 32, y: 10 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    restartBtn.on('pointerover', () => restartBtn.setColor('#4ade80'));
    restartBtn.on('pointerout', () => restartBtn.setColor('#ffffff'));
    restartBtn.on('pointerdown', () => {
      this.scene.start('GameScene');
    });

    const menuBtn = this.add.text(640, 520, '返回主菜单', {
      fontSize: '18px',
      fontFamily: 'sans-serif',
      color: '#888888',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    menuBtn.on('pointerover', () => menuBtn.setColor('#ffffff'));
    menuBtn.on('pointerout', () => menuBtn.setColor('#888888'));
    menuBtn.on('pointerdown', () => {
      this.scene.start('MenuScene');
    });
  }
}
