import Phaser from 'phaser';
import { PlayerState, Position } from '../types';
import { POSITION_NAMES } from '../constants';
import { DiceSprite } from './DiceSprite';
import { PALETTE } from '../theme/palette';
import { getLayout } from '../theme/tavernLayout';

export class PlayerPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private radianceBar: Phaser.GameObjects.Graphics;
  private darknessBar: Phaser.GameObjects.Graphics;
  private radianceText: Phaser.GameObjects.Text;
  private darknessText: Phaser.GameObjects.Text;
  public dice: DiceSprite;
  public position: Position;
  private barW = 0;

  constructor(scene: Phaser.Scene, position: Position, player: PlayerState) {
    this.scene = scene;
    this.position = position;
    const layout = getLayout();
    const seat = layout.seats[position];
    const isHuman = position === layout.human;

    this.container = scene.add.container(seat.x, seat.y);
    this.container.setDepth(isHuman ? 34 : 28);

    const pw = isHuman ? 320 : 270;
    const ph = isHuman ? 132 : 112;
    this.barW = pw - 36;

    const bg = scene.add.image(0, 0, 'panel_bg').setDisplaySize(pw, ph);
    this.container.add(bg);

    const nameLabel = scene.add.text(0, isHuman ? -44 : -38, `${POSITION_NAMES[position]}${isHuman ? '  ·  你' : ''}`, {
      fontSize: isHuman ? '22px' : '19px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#e8ddd0',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    this.container.add(nameLabel);

    this.radianceBar = scene.add.graphics();
    this.darknessBar = scene.add.graphics();
    this.container.add([this.radianceBar, this.darknessBar]);

    const tx = -this.barW / 2;
    this.radianceText = scene.add.text(tx, isHuman ? -24 : -20, '', {
      fontSize: isHuman ? '13px' : '12px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#4ade80',
    });
    this.darknessText = scene.add.text(tx, isHuman ? -8 : -6, '', {
      fontSize: isHuman ? '13px' : '12px',
      fontFamily: '"Noto Sans SC", sans-serif',
      color: '#b794f6',
    });
    this.container.add([this.radianceText, this.darknessText]);

    const diceX = pw / 2 - 42;
    this.dice = new DiceSprite(scene, diceX, isHuman ? 34 : 28, position, 'badge');
    this.container.add(this.dice.getContainer());
    this.dice.reset();

    this.update(player, false);
  }

  update(player: PlayerState, animate = true): void {
    const r = player.radiance / 7;
    const d = player.darkness / 4;
    this.radianceText.setText(`光辉 ${player.radiance}/7`);
    this.darknessText.setText(`黑暗 ${player.darkness}/4`);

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
    const x = -this.barW / 2;
    const y1 = this.position === getLayout().human ? -32 : -28;
    const y2 = y1 + 14;

    this.radianceBar.clear();
    this.radianceBar.fillStyle(PALETTE.radianceBright, 0.65);
    this.radianceBar.fillRect(x, y1, radiance * this.barW, 8);
    this.radianceBar.lineStyle(1, PALETTE.radianceBright, 0.35);
    this.radianceBar.strokeRect(x, y1, this.barW, 8);

    this.darknessBar.clear();
    this.darknessBar.fillStyle(PALETTE.darkness, 0.65);
    this.darknessBar.fillRect(x, y2, darkness * this.barW, 8);
    this.darknessBar.lineStyle(1, PALETTE.darkness, 0.35);
    this.darknessBar.strokeRect(x, y2, this.barW, 8);
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.container;
  }
}
