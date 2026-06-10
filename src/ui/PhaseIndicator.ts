import Phaser from 'phaser';
import { PhaseName } from '../types';
import { PHASE_NAMES } from '../constants';

export class PhaseIndicator {
  private text: Phaser.GameObjects.Text;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.text = scene.add.text(640, 16, '', {
      fontSize: '24px',
      fontFamily: 'sans-serif',
      color: '#f59e0b',
      fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(10);
  }

  setPhase(phase: PhaseName, round: number): void {
    this.text.setText(`第 ${round} 回合 · ${PHASE_NAMES[phase]}`);
  }
}
