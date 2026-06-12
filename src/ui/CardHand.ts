import Phaser from 'phaser';
import { CardInstance } from '../types';
import { CardSprite } from '../objects/CardSprite';
import { TAVERN } from '../theme/tavernLayout';

interface ArcPose {
  x: number;
  y: number;
  angle: number;
  scale: number;
}

export class CardHand {
  private scene: Phaser.Scene;
  private cards: CardSprite[] = [];
  private selected = new Set<number>();
  private expanded = false;
  private hitZone?: Phaser.GameObjects.Zone;
  private collapseTimer?: Phaser.Time.TimerEvent;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  show(cardInstances: CardInstance[]): void {
    this.clear();
    const { centerX, anchorY } = TAVERN.hand;

    cardInstances.forEach((card, i) => {
      const pose = this.calcPose(i, cardInstances.length, false);
      const sprite = new CardSprite(this.scene, pose.x, pose.y, card);
      sprite.setArcPose(pose.x, pose.y, pose.angle, pose.scale, false);
      sprite.getGameObject().setDepth(48 + i);

      sprite.getGameObject().on('pointerover', () => {
        this.onHandEnter();
        if (!this.selected.has(card.id)) sprite.hoverPop();
      });
      sprite.getGameObject().on('pointerout', () => {
        if (!this.selected.has(card.id)) sprite.hoverUnpop();
        this.scheduleCollapse();
      });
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

    this.ensureHitZone(centerX, anchorY);
    this.applyLayout(false, false);
  }

  private ensureHitZone(cx: number, cy: number): void {
    if (this.hitZone) return;
    const { zoneHeight } = TAVERN.hand;
    this.hitZone = this.scene.add
      .zone(cx, cy - zoneHeight / 2 + 16, 1280, zoneHeight)
      .setInteractive({ useHandCursor: true })
      .setDepth(44);

    this.hitZone.on('pointerover', () => this.onHandEnter());
    this.hitZone.on('pointerout', () => this.scheduleCollapse());
  }

  private onHandEnter(): void {
    this.collapseTimer?.remove();
    if (!this.expanded) this.setExpanded(true);
  }

  private scheduleCollapse(): void {
    this.collapseTimer?.remove();
    this.collapseTimer = this.scene.time.delayedCall(280, () => {
      if (!this.pointerInHand()) this.setExpanded(false);
    });
  }

  private pointerInHand(): boolean {
    const p = this.scene.input.activePointer;
    if (this.hitZone?.getBounds().contains(p.x, p.y)) return true;
    return this.cards.some(c => c.getGameObject().getBounds().contains(p.x, p.y));
  }

  private setExpanded(exp: boolean): void {
    if (this.expanded === exp) return;
    this.expanded = exp;
    this.applyLayout(exp, true);
  }

  private applyLayout(expanded: boolean, tween: boolean): void {
    const n = this.cards.length;
    this.cards.forEach((card, i) => {
      const pose = this.calcPose(i, n, expanded);
      card.setArcPose(pose.x, pose.y, pose.angle, pose.scale, tween);
      card.getGameObject().setDepth(expanded ? 52 + i : 48 + i);
    });
  }

  /** 居中扇形：1 张正中，多了自动向两侧排开 */
  private calcPose(index: number, total: number, expanded: boolean): ArcPose {
    const h = TAVERN.hand;
    const scale = expanded ? h.expandedScale : h.collapsedScale;
    const cardW = h.cardW * scale;

    let spacing = 0;
    if (total > 1) {
      const ideal = cardW * 0.52 + h.minGap;
      const maxSpan = expanded ? h.maxSpread : 520;
      spacing = Math.min(ideal, maxSpan / (total - 1));
    }

    const span = spacing * (total - 1);
    const x = h.centerX - span / 2 + index * spacing;

    const mid = (total - 1) / 2;
    const dist = total <= 1 ? 0 : Math.abs(index - mid) / Math.max(mid, 1);
    const archFactor = 1 - dist * dist * 0.4;
    const yBase = h.anchorY - archFactor * h.arch;
    const y = expanded ? yBase : yBase + h.collapsedSink;
    const angle = total <= 1 ? 0 : (index - mid) * (expanded ? 5 : 3);

    return { x, y, angle, scale };
  }

  getSelected(): number[] {
    return [...this.selected];
  }

  clearSelection(): void {
    this.selected.clear();
    this.cards.forEach(c => c.setHighlight(false));
  }

  clear(): void {
    this.collapseTimer?.remove();
    this.hitZone?.destroy();
    this.hitZone = undefined;
    this.cards.forEach(c => c.destroy());
    this.cards = [];
    this.selected.clear();
    this.expanded = false;
  }
}
