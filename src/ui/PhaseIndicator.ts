import Phaser from 'phaser';
import { PhaseName } from '../types';
import { PHASE_NAMES } from '../constants';
import { PHASE_GLOW, PALETTE } from '../theme/palette';
export class PhaseIndicator {
  private text: Phaser.GameObjects.Text;
  private bar: Phaser.GameObjects.Graphics;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.bar = scene.add.graphics().setDepth(10);
    this.text = scene.add.text(640, 24, '', {
      fontSize: '22px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#c4a35a',
      fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(11);
  }

  setPhase(phase: PhaseName, round: number): void {
    const color = PHASE_GLOW[phase] ?? PALETTE.gold;
    const hex = `#${color.toString(16).padStart(6, '0')}`;

    this.text.setText(`第 ${round} 回合 · ${PHASE_NAMES[phase]}`);
    this.text.setColor(hex);

    this.bar.clear();
    this.bar.fillStyle(0x0a0a12, 0.35);
    this.bar.fillRect(0, 0, 1280, 48);
    this.bar.fillStyle(color, 0.12);
    this.bar.fillRect(0, 0, 1280, 48);
    this.bar.fillStyle(color, 0.8);
    this.bar.fillRect(540, 44, 200, 3);
  }
}
