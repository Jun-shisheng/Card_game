import Phaser from 'phaser';
import { Position } from '../types';
import { DicePhysicsView } from '../dice3d/DicePhysicsView';

/** 中央 3D 骰盘 — 物理结果即游戏点数 */
export class DiceArena {
  private physics: DicePhysicsView;
  private rings = new Map<Position, Phaser.GameObjects.Graphics>();

  constructor(scene: Phaser.Scene) {
    this.physics = new DicePhysicsView();
    this.physics.mount(scene.game);

    for (const pos of ['sun', 'moon', 'star'] as Position[]) {
      this.rings.set(pos, scene.add.graphics().setDepth(25).setVisible(false));
    }
  }

  async rollInTray(positions: Position[]): Promise<{ position: Position; value: number }[]> {
    this.clearHighlight();
    const results = await this.physics.roll(positions);
    this.updateRings();
    return results;
  }

  /** 开发测试 F8：三骰全部重投 */
  async rerollAllDevInTray(positions: Position[]): Promise<{ position: Position; value: number }[]> {
    const results = await this.physics.rerollAllDev(positions);
    this.updateRings();
    return results;
  }

  async rerollOne(position: Position): Promise<{ position: Position; value: number }[]> {
    const results = await this.physics.reroll(position);
    this.updateRings();
    return results;
  }

  highlight(position: Position): void {
    for (const [pos, ring] of this.rings) {
      const on = pos === position;
      ring.setVisible(on);
      if (on) this.drawRing(ring, pos);
    }
  }

  clearHighlight(): void {
    for (const ring of this.rings.values()) ring.setVisible(false);
  }

  private drawRing(g: Phaser.GameObjects.Graphics, position: Position): void {
    const { x, y } = this.physics.getDieScreenPos(position);
    g.clear();
    g.lineStyle(3, 0xffffff, 0.9);
    g.strokeEllipse(x, y + 6, 48, 16);
  }

  private updateRings(): void {
    for (const [pos, ring] of this.rings) {
      if (ring.visible) this.drawRing(ring, pos);
    }
  }

  showAll(): void {
    this.physics.show();
  }

  hideAll(): void {
    this.physics.hide();
    this.clearHighlight();
  }

  destroy(): void {
    for (const ring of this.rings.values()) ring.destroy();
    this.rings.clear();
    this.physics.destroy();
  }
}
