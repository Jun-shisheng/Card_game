import Phaser from 'phaser';
import { PlayerState, Position } from '../types';
import { POSITION_NAMES } from '../constants';
import { DiceSprite } from '../objects/DiceSprite';
import { PALETTE } from '../theme/palette';
import { getLayout } from '../theme/tavernLayout';
import { PlayerUIView } from './PlayerUIView';

const FONT = '"Noto Sans SC", sans-serif';

const ACCENT: Record<Position, number> = {
  sun: PALETTE.sun,
  moon: PALETTE.moon,
  star: PALETTE.star,
};

/** 席位紧凑条 — 日月星统一信息：位阶名、光/暗、骰面 */
export class OpponentChipPanel implements PlayerUIView {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private radianceBar: Phaser.GameObjects.Graphics;
  private darknessBar: Phaser.GameObjects.Graphics;
  private radianceText: Phaser.GameObjects.Text;
  private darknessText: Phaser.GameObjects.Text;
  public dice: DiceSprite;
  public readonly position: Position;

  private readonly barW = 108;

  constructor(
    scene: Phaser.Scene,
    position: Position,
    player: PlayerState,
    options?: { isHuman?: boolean },
  ) {
    this.scene = scene;
    this.position = position;
    const seat = getLayout().seats[position];
    const accent = ACCENT[position];
    const isHuman = options?.isHuman ?? false;

    this.container = scene.add.container(seat.x, seat.y).setDepth(isHuman ? 36 : 28);

    const pw = 168;
    const ph = 88;
    const bg = scene.add.graphics();
    bg.fillStyle(PALETTE.panel, 0.88);
    bg.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, 8);
    bg.lineStyle(1.5, accent, 0.5);
    bg.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, 8);
    this.container.add(bg);

    const nameLabel = `${POSITION_NAMES[position]}${isHuman ? ' · 你' : ''}`;
    const name = scene.add.text(-pw / 2 + 14, -ph / 2 + 16, nameLabel, {
      fontSize: '18px',
      fontFamily: FONT,
      color: `#${accent.toString(16).padStart(6, '0')}`,
      fontStyle: 'bold',
    });
    this.container.add(name);

    this.radianceText = scene.add.text(-pw / 2 + 14, -ph / 2 + 40, '', {
      fontSize: '11px',
      fontFamily: FONT,
      color: '#4ade80',
    });
    this.darknessText = scene.add.text(-pw / 2 + 14, -ph / 2 + 56, '', {
      fontSize: '11px',
      fontFamily: FONT,
      color: '#b794f6',
    });
    this.container.add([this.radianceText, this.darknessText]);

    this.dice = new DiceSprite(scene, pw / 2 - 36, 4, position, 'badge');
    this.container.add(this.dice.getContainer());
    this.dice.reset();

    this.radianceBar = scene.add.graphics();
    this.darknessBar = scene.add.graphics();
    this.container.add([this.radianceBar, this.darknessBar]);

    this.update(player, false);
  }

  update(player: PlayerState, animate = true): void {
    const r = player.radiance / 7;
    const d = player.darkness / 4;
    this.radianceText.setText(`光 ${player.radiance}`);
    this.darknessText.setText(`暗 ${player.darkness}`);

    if (player.diceValue > 0) {
      this.dice.setValue(player.diceValue);
    }

    if (animate) {
      const proxy = { rv: 0, dv: 0 };
      this.scene.tweens.add({
        targets: proxy,
        rv: r,
        dv: d,
        duration: 500,
        ease: 'Cubic.easeOut',
        onUpdate: () => this.drawBars(proxy.rv, proxy.dv),
      });
    } else {
      this.drawBars(r, d);
    }
  }

  private drawBars(radiance: number, darkness: number): void {
    const pw = 168;
    const ph = 88;
    const x = -pw / 2 + 14;
    const y1 = -ph / 2 + 72;
    const y2 = y1 + 10;

    this.radianceBar.clear();
    this.radianceBar.fillStyle(PALETTE.radianceBright, 0.65);
    this.radianceBar.fillRect(x, y1, radiance * this.barW, 4);
    this.darknessBar.clear();
    this.darknessBar.fillStyle(PALETTE.darkness, 0.65);
    this.darknessBar.fillRect(x, y2, darkness * this.barW, 4);
  }
}
