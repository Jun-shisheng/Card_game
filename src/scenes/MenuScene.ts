import Phaser from 'phaser';
import { Starfield } from '../vfx/Starfield';
import { JuiceEffects } from '../vfx/JuiceEffects';
import { PALETTE } from '../theme/palette';
export class MenuScene extends Phaser.Scene {
  private starfield?: Starfield;

  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PALETTE.void);
    this.starfield = new Starfield(this);

    const juice = new JuiceEffects(this);
    juice.enableAmbientGlow(PALETTE.gold, 1.5);

    const title = this.add.text(640, 200, '日 月 星', {
      fontSize: '72px',
      fontFamily: '"Noto Sans SC", serif',
      color: '#c4a35a',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.tweens.add({
      targets: title,
      scaleX: 1.03,
      scaleY: 1.03,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add.text(640, 290, '三人博弈卡牌 · Phaser 4', {
      fontSize: '18px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#888888',
    }).setOrigin(0.5);

    const startBtn = this.add.text(640, 420, '开 始', {
      fontSize: '32px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#e8ddd0',
      backgroundColor: '#1a1a2e',
      padding: { x: 48, y: 14 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    startBtn.on('pointerover', () => {
      startBtn.setColor('#4ade80');
      juice.pop(startBtn, 1.06, -4);
    });
    startBtn.on('pointerout', () => {
      startBtn.setColor('#e8ddd0');
      this.tweens.add({ targets: startBtn, scaleX: 1, scaleY: 1, y: 420, duration: 150 });
    });
    startBtn.on('pointerdown', () => {
      juice.flash(PALETTE.gold, 0.2, 200);
      this.scene.start('GameScene');
    });
  }

  shutdown(): void {
    this.starfield?.destroy();
  }
}
