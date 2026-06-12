import Phaser from 'phaser';
import { Position } from '../types';
import { POSITION_NAMES } from '../constants';
import { Starfield } from '../vfx/Starfield';
import { JuiceEffects } from '../vfx/JuiceEffects';
import { PALETTE } from '../theme/palette';

const FONT = '"Noto Sans SC", sans-serif';

export class ResultScene extends Phaser.Scene {
  private starfield?: Starfield;

  constructor() {
    super({ key: 'ResultScene' });
  }

  create(data: { winner?: Position; loser?: Position; humanWin: boolean }): void {
    this.cameras.main.setBackgroundColor(PALETTE.void);
    this.starfield = new Starfield(this);
    const juice = new JuiceEffects(this);

    const isWin = data.humanWin;

    const title = this.add.text(640, 200, isWin ? '独 赢' : '全 员 覆 灭', {
      fontSize: '64px',
      fontFamily: FONT,
      color: isWin ? '#4ade80' : '#ef4444',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.tweens.add({
      targets: title,
      scaleX: 1.08,
      scaleY: 1.08,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    if (isWin) juice.flash(PALETTE.radianceBright, 0.25, 500);
    else juice.flash(PALETTE.shadow, 0.35, 600);

    const subtitle = data.winner
      ? `${POSITION_NAMES[data.winner]}位获胜`
      : `${POSITION_NAMES[data.loser!]}位黑暗满值，星辰陨落`;
    this.add.text(640, 300, subtitle, {
      fontSize: '20px',
      fontFamily: FONT,
      color: '#aaaaaa',
    }).setOrigin(0.5);

    const restartBtn = this.add.text(640, 450, '再来一局', {
      fontSize: '28px',
      fontFamily: FONT,
      color: '#e8ddd0',
      backgroundColor: '#1a1a2e',
      padding: { x: 32, y: 10 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    restartBtn.on('pointerover', () => {
      restartBtn.setColor('#4ade80');
      juice.pop(restartBtn, 1.06, -4);
    });
    restartBtn.on('pointerout', () => {
      restartBtn.setColor('#e8ddd0');
      this.tweens.add({ targets: restartBtn, scaleX: 1, scaleY: 1, y: 450, duration: 120 });
    });
    restartBtn.on('pointerdown', () => this.scene.start('GameScene'));

    const menuBtn = this.add.text(640, 520, '返回主菜单', {
      fontSize: '18px',
      fontFamily: FONT,
      color: '#888888',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    menuBtn.on('pointerover', () => menuBtn.setColor('#ffffff'));
    menuBtn.on('pointerout', () => menuBtn.setColor('#888888'));
    menuBtn.on('pointerdown', () => this.scene.start('MenuScene'));
  }

  shutdown(): void {
    this.starfield?.destroy();
  }
}
