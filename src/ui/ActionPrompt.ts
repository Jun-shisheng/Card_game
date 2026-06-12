import Phaser from 'phaser';
import { Position } from '../types';
import { POSITION_NAMES } from '../constants';
import { TAVERN } from '../theme/tavernLayout';

export class ActionPrompt {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private onChoice: ((choice: { action: 'attack'; target: Position } | { action: 'defend' }) => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(TAVERN.actionBar.x - 180, TAVERN.actionBar.y);
    this.container.setDepth(56);
    this.hide();
  }

  show(callback: (choice: { action: 'attack'; target: Position } | { action: 'defend' }) => void): void {
    this.onChoice = callback;
    this.container.removeAll(true);
    this.container.setVisible(true);

    const bg = this.scene.add.rectangle(0, 0, 560, 72, 0x1a1a2e, 0.92)
      .setStrokeStyle(1, 0xffffff, 0.2);
    this.container.add(bg);

    const label = this.scene.add.text(0, -18, '选择行动', {
      fontSize: '16px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#aaaaaa',
    }).setOrigin(0.5);
    this.container.add(label);

    const positions: Position[] = ['sun', 'moon', 'star'];
    positions.forEach((pos, i) => {
      const btn = this.scene.add.text(-170 + i * 170, 10, `攻 ${POSITION_NAMES[pos]}`, {
        fontSize: '20px',
        fontFamily: '"Noto Sans SC", sans-serif',
        color: '#ef4444',
        backgroundColor: '#2a1a1a',
        padding: { x: 12, y: 4 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });

      btn.on('pointerdown', () => {
        this.hide();
        callback({ action: 'attack', target: pos });
      });
      this.container.add(btn);
    });

    const defendBtn = this.scene.add.text(0, 10, '防御', {
      fontSize: '20px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#4ade80',
      backgroundColor: '#1a2a1a',
      padding: { x: 12, y: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    defendBtn.on('pointerdown', () => {
      this.hide();
      callback({ action: 'defend' });
    });
    this.container.add(defendBtn);
  }

  hide(): void {
    this.container.setVisible(false);
    this.container.removeAll(true);
  }
}
