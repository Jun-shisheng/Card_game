import Phaser from 'phaser';
import { PlayerState, Position } from '../types';
import { POSITION_NAMES } from '../constants';
import { DiceSprite } from './DiceSprite';

const PANEL_LAYOUTS = {
  sun: { x: 160, y: 180 },
  moon: { x: 1120, y: 180 },
  star: { x: 640, y: 540 },
};

export class PlayerPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private nameLabel: Phaser.GameObjects.Text;
  private radianceBar: Phaser.GameObjects.Graphics;
  private darknessBar: Phaser.GameObjects.Graphics;
  private radianceText: Phaser.GameObjects.Text;
  private darknessText: Phaser.GameObjects.Text;
  public dice: DiceSprite;
  public position: Position;

  constructor(scene: Phaser.Scene, position: Position, player: PlayerState) {
    this.scene = scene;
    this.position = position;
    const layout = PANEL_LAYOUTS[position];
    this.container = scene.add.container(layout.x, layout.y);

    const bg = scene.add.rectangle(0, 0, 220, 160, 0x1a1a2e, 0.7)
      .setStrokeStyle(1, 0xffffff, 0.15);
    this.container.add(bg);

    this.nameLabel = scene.add.text(0, -60, `${POSITION_NAMES[position]}${player.isHuman ? ' (你)' : ''}`, {
      fontSize: '20px',
      fontFamily: 'sans-serif',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    this.container.add(this.nameLabel);

    this.radianceBar = scene.add.graphics();
    this.darknessBar = scene.add.graphics();
    this.container.add([this.radianceBar, this.darknessBar]);

    this.radianceText = scene.add.text(-70, -36, '', {
      fontSize: '12px',
      fontFamily: 'sans-serif',
      color: '#4ade80',
    });
    this.darknessText = scene.add.text(-70, -20, '', {
      fontSize: '12px',
      fontFamily: 'sans-serif',
      color: '#9b6fd4',
    });
    this.container.add([this.radianceText, this.darknessText]);

    this.dice = new DiceSprite(scene, 0, 40, position);
    this.container.add(this.dice['container']);
  }

  update(player: PlayerState): void {
    this.radianceBar.clear();
    this.radianceBar.fillStyle(0x4ade80, 0.6);
    this.radianceBar.fillRect(-70, -44, (player.radiance / 7) * 140, 8);
    this.radianceBar.lineStyle(1, 0x4ade80, 0.3);
    this.radianceBar.strokeRect(-70, -44, 140, 8);

    this.darknessBar.clear();
    this.darknessBar.fillStyle(0x9b6fd4, 0.6);
    this.darknessBar.fillRect(-70, -28, (player.darkness / 4) * 140, 8);
    this.darknessBar.lineStyle(1, 0x9b6fd4, 0.3);
    this.darknessBar.strokeRect(-70, -28, 140, 8);

    this.radianceText.setText(`光辉 ${player.radiance}/7`);
    this.darknessText.setText(`黑暗 ${player.darkness}/4`);
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.container;
  }
}
