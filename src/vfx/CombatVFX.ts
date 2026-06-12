import Phaser from 'phaser';
import { Position } from '../types';
import { PALETTE } from '../theme/palette';
import { TABLE_LAYOUT } from '../theme/tavernLayout';
import { JuiceEffects } from './JuiceEffects';

/** 2.5D 攻防演出 — 破防光柱、护盾、墨迹冲击 */
export class CombatVFX {
  private scene: Phaser.Scene;
  private juice: JuiceEffects;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.juice = new JuiceEffects(scene);
  }

  /** 破防：弧线光柱从攻击者射向目标 */
  async playBreach(attacker: Position, target: Position): Promise<void> {
    const from = TABLE_LAYOUT.seats[attacker];
    const to = TABLE_LAYOUT.seats[target];

    const beam = this.scene.add.graphics().setDepth(45);
    const midX = (from.x + to.x) / 2;
    const midY = Math.min(from.y, to.y) - 80;

    return new Promise(resolve => {
      const proxy = { t: 0 };
      this.scene.tweens.add({
        targets: proxy,
        t: 1,
        duration: 420,
        ease: 'Cubic.easeIn',
        onUpdate: () => {
          beam.clear();
          const t = proxy.t;
          const cx = Phaser.Math.Interpolation.Bezier([from.x, midX, to.x], t);
          const cy = Phaser.Math.Interpolation.Bezier([from.y, midY, to.y], t);

          beam.lineStyle(10, PALETTE.sun, 0.15);
          beam.strokeCircle(cx, cy, 18);
          beam.lineStyle(4, PALETTE.gold, 0.85 - t * 0.3);
          beam.beginPath();
          beam.moveTo(from.x, from.y);
          for (let i = 0; i <= 20; i++) {
            const p = i / 20;
            if (p > t) break;
            const bx = Phaser.Math.Interpolation.Bezier([from.x, midX, to.x], p);
            const by = Phaser.Math.Interpolation.Bezier([from.y, midY, to.y], p);
            beam.lineTo(bx, by);
          }
          beam.strokePath();

          this.juice.burst(cx, cy, PALETTE.gold, 3);
        },
        onComplete: () => {
          this.juice.burst(to.x, to.y, PALETTE.sun, 18);
          this.juice.shake(0.012, 280);
          this.juice.flash(PALETTE.sun, 0.18, 200);
          beam.destroy();
          resolve();
        },
      });
    });
  }

  /** 防御护盾张开 */
  async playShield(position: Position): Promise<void> {
    const seat = TABLE_LAYOUT.seats[position];
    const shield = this.scene.add.graphics().setDepth(44);

    return new Promise(resolve => {
      const proxy = { s: 0 };
      this.scene.tweens.add({
        targets: proxy,
        s: 1,
        duration: 350,
        ease: 'Back.easeOut',
        onUpdate: () => {
          shield.clear();
          const r = 40 + proxy.s * 30;
          shield.lineStyle(3, PALETTE.moon, 0.5 * proxy.s);
          shield.strokeCircle(seat.x, seat.y, r);
          shield.fillStyle(PALETTE.moon, 0.08 * proxy.s);
          shield.fillCircle(seat.x, seat.y, r);
        },
        onComplete: () => {
          this.scene.tweens.add({
            targets: proxy,
            s: 0,
            duration: 250,
            delay: 200,
            onUpdate: () => {
              shield.clear();
              const r = 40 + proxy.s * 30;
              shield.lineStyle(3, PALETTE.moon, 0.5 * proxy.s);
              shield.strokeCircle(seat.x, seat.y, r);
            },
            onComplete: () => {
              shield.destroy();
              resolve();
            },
          });
        },
      });
    });
  }

  /** 三人攻防暗牌翻转揭晓 */
  async playCombatReveal(
    choices: { position: Position; action: 'attack' | 'defend'; target?: Position }[],
  ): Promise<void> {
    const cards: Phaser.GameObjects.Container[] = [];

    for (const c of choices) {
      const seat = TABLE_LAYOUT.seats[c.position];
      const container = this.scene.add.container(seat.x, seat.y - 20).setDepth(46);
      const back = this.scene.add.image(0, 0, 'card_back').setDisplaySize(70, 100);
      const label = this.scene.add.text(0, 0, '?', {
        fontSize: '22px',
        fontFamily: '"Noto Sans SC", sans-serif',
        color: '#c4a35a',
        fontStyle: 'bold',
      }).setOrigin(0.5).setVisible(false);
      container.add([back, label]);
      container.setScale(0);
      cards.push(container);

      this.scene.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: 280,
        ease: 'Back.easeOut',
      });
    }

    await this.delay(300);

    for (let i = 0; i < choices.length; i++) {
      const c = choices[i];
      const container = cards[i];
      const back = container.list[0] as Phaser.GameObjects.Image;
      const label = container.list[1] as Phaser.GameObjects.Text;
      const text = c.action === 'attack'
        ? `攻→${c.target === 'sun' ? '日' : c.target === 'moon' ? '月' : '星'}`
        : '防';

      await new Promise<void>(flipResolve => {
        this.scene.tweens.add({
          targets: container,
          scaleX: 0,
          duration: 140,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            back.setVisible(false);
            label.setText(text);
            label.setColor(c.action === 'attack' ? '#ef4444' : '#4ade80');
            label.setVisible(true);
            this.scene.tweens.add({
              targets: container,
              scaleX: 1,
              duration: 160,
              ease: 'Cubic.easeOut',
              onComplete: () => flipResolve(),
            });
          },
        });
      });
      await this.delay(180);
    }

    await this.delay(400);
    cards.forEach(c => c.destroy());
  }

  private delay(ms: number): Promise<void> {
    return new Promise(r => this.scene.time.delayedCall(ms, r));
  }
}
