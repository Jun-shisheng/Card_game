import Phaser from 'phaser';
import { CardInstance } from '../types';
import { CardSprite } from '../objects/CardSprite';

export class CardHand {
  private scene: Phaser.Scene;
  private cards: CardSprite[] = [];
  private selected: Set<number> = new Set();
  private x: number;
  private y: number;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.x = x;
    this.y = y;
  }

  show(cardInstances: CardInstance[]): void {
    this.clear();
    const startX = this.x - (cardInstances.length - 1) * 65;
    cardInstances.forEach((card, i) => {
      const sprite = new CardSprite(this.scene, startX + i * 130, this.y, card);
      sprite.getGameObject().on('pointerdown', () => {
        if (this.selected.has(card.id)) {
          this.selected.delete(card.id);
          sprite.setHighlight(false);
        } else {
          this.selected.add(card.id);
          sprite.setHighlight(true);
        }
      });
      this.cards.push(sprite);
    });
  }

  getSelected(): number[] {
    return [...this.selected];
  }

  clearSelection(): void {
    this.selected.clear();
    this.cards.forEach(c => c.setHighlight(false));
  }

  clear(): void {
    this.cards.forEach(c => c.destroy());
    this.cards = [];
    this.selected.clear();
  }
}
