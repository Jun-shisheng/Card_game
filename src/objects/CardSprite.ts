import Phaser from 'phaser';
import { CardInstance } from '../types';
import { CARD_DEFS } from '../constants';
import { JuiceEffects } from '../vfx/JuiceEffects';
import { PALETTE } from '../theme/palette';
import { TAVERN } from '../theme/tavernLayout';

const CARD_W = TAVERN.hand.cardW;
const CARD_H = TAVERN.hand.cardH;

export class CardSprite {
  private scene!: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Graphics;
  private nameText: Phaser.GameObjects.Text;
  private descText: Phaser.GameObjects.Text;
  private phaseText: Phaser.GameObjects.Text;
  private juice: JuiceEffects;
  private restY: number;
  private restScale = 1;
  private highlighted = false;
  private hovered = false;
  public cardId: number;

  constructor(scene: Phaser.Scene, x: number, y: number, card: CardInstance) {
    this.scene = scene;
    const def = CARD_DEFS[card.def];
    this.cardId = card.id;
    this.restY = y;
    this.juice = new JuiceEffects(scene);

    this.container = scene.add.container(x, y);
    this.glow = scene.add.graphics();
    this.bg = scene.add.image(0, 0, `card_${def.phase}`).setDisplaySize(CARD_W, CARD_H);

    this.nameText = scene.add.text(0, -58, def.name, {
      fontSize: '22px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.descText = scene.add.text(0, 12, def.description, {
      fontSize: '12px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#cccccc',
      wordWrap: { width: 112 },
      align: 'center',
    }).setOrigin(0.5);

    const phaseLabels: Record<string, string> = {
      observe: '观星',
      fortune: '运势',
      strategy: '天弈',
    };
    this.phaseText = scene.add.text(0, 78, phaseLabels[def.phase] ?? '', {
      fontSize: '11px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#c4a35a',
    }).setOrigin(0.5);

    this.container.add([this.glow, this.bg, this.nameText, this.descText, this.phaseText]);
    this.container.setSize(CARD_W, CARD_H);
    this.container.setInteractive(
      new Phaser.Geom.Rectangle(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H),
      Phaser.Geom.Rectangle.Contains,
    );
  }

  /** 弧线布局位姿（收起 / 展开） */
  setArcPose(x: number, y: number, angle: number, scale: number, tween = false): void {
    this.restY = y;
    this.restScale = scale;
    this.scene.tweens.killTweensOf(this.container);

    if (tween) {
      this.scene.tweens.add({
        targets: this.container,
        x,
        y: this.hovered && !this.highlighted ? y - TAVERN.hand.hoverLift : y,
        angle,
        scaleX: scale,
        scaleY: scale,
        duration: 300,
        ease: 'Cubic.easeOut',
      });
    } else {
      this.container.setPosition(x, y);
      this.container.setAngle(angle);
      this.container.setScale(scale);
    }
  }

  hoverPop(): void {
    if (this.highlighted) return;
    this.hovered = true;
    this.juice.pop(this.container, this.container.scaleX * 1.06, -TAVERN.hand.hoverLift);
  }

  hoverUnpop(): void {
    if (this.highlighted) return;
    this.hovered = false;
    this.tweenToRest();
  }

  private tweenToRest(extraLift = 0): void {
    this.scene.tweens.add({
      targets: this.container,
      scaleX: this.restScale,
      scaleY: this.restScale,
      y: this.restY - extraLift,
      duration: 180,
      ease: 'Quad.easeOut',
    });
  }

  private drawGlow(on: boolean): void {
    this.glow.clear();
    if (!on) return;
    this.glow.lineStyle(3, PALETTE.gold, 0.9);
    this.glow.strokeRoundedRect(-CARD_W / 2 - 4, -CARD_H / 2 - 4, CARD_W + 8, CARD_H + 8, 12);
    this.glow.lineStyle(6, PALETTE.gold, 0.2);
    this.glow.strokeRoundedRect(-CARD_W / 2 - 8, -CARD_H / 2 - 8, CARD_W + 16, CARD_H + 16, 14);
  }

  setHighlight(on: boolean): void {
    this.highlighted = on;
    this.drawGlow(on);
    if (on) {
      this.hovered = true;
      this.juice.pop(this.container, this.container.scaleX * 1.12, -(TAVERN.hand.hoverLift + 8));
      this.scene.tweens.add({
        targets: this.glow,
        alpha: { from: 0.6, to: 1 },
        duration: 600,
        yoyo: true,
        repeat: -1,
      });
    } else {
      this.scene.tweens.killTweensOf(this.glow);
      this.glow.setAlpha(1);
      this.hovered = false;
      this.tweenToRest();
    }
  }

  getGameObject(): Phaser.GameObjects.Container {
    return this.container;
  }

  destroy(): void {
    this.container.destroy();
  }
}
