import Phaser from 'phaser';
import { CardInstance } from '../types';
import { CARD_DEFS } from '../constants';

const CARD_COLORS: Record<string, number> = {
  observe: 0xd97706,
  fortune: 0x7c3aed,
  strategy: 0x059669,
};

export class CardSprite {
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Graphics;
  private nameText: Phaser.GameObjects.Text;
  private cardColor: number;
  public cardId: number;

  constructor(scene: Phaser.Scene, x: number, y: number, card: CardInstance) {
    const def = CARD_DEFS[card.def];
    this.cardColor = CARD_COLORS[def.phase];
    this.cardId = card.id;

    this.container = scene.add.container(x, y);

    this.bg = scene.add.graphics();
    this.drawBg(false);

    this.nameText = scene.add.text(0, -12, def.name, {
      fontSize: '18px',
      fontFamily: 'sans-serif',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const descText = scene.add.text(0, 14, def.description, {
      fontSize: '11px',
      fontFamily: 'sans-serif',
      color: '#cccccc',
    }).setOrigin(0.5);

    this.container.add([this.bg, this.nameText, descText]);
    this.container.setSize(120, 70);
    this.container.setInteractive();
  }

  private drawBg(highlighted: boolean): void {
    this.bg.clear();
    this.bg.fillStyle(this.cardColor, 0.85);
    this.bg.fillRoundedRect(-60, -35, 120, 70, 8);
    this.bg.lineStyle(highlighted ? 2 : 1, 0xffffff, highlighted ? 1 : 0.2);
    this.bg.strokeRoundedRect(-60, -35, 120, 70, 8);
  }

  setHighlight(on: boolean): void {
    this.drawBg(on);
    this.container.setScale(on ? 1.1 : 1.0);
  }

  getGameObject(): Phaser.GameObjects.Container {
    return this.container;
  }

  destroy(): void {
    this.container.destroy();
  }
}
