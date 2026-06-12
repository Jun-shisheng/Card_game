import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import Phaser from 'phaser';
import { Position } from '../types';
import { DICE_TRAY, trayScreenRect } from '../theme/tavernLayout';
import { getFaceTexture, disposeFaceTextures } from './faceTexture';

const FACE_VALUES = [3, 4, 1, 6, 2, 5] as const;

const TRAY_SIZE = DICE_TRAY.worldSize;
const BORDER = 0.22;
const DIE_SIZE = 0.4;
const VIEW_MARGIN = 0.52;
/** 木框挡板高度 — 须高于投掷弧线 */
const WALL_H = 0.88;
const MAX_THROW_SPEED = 17.5;
const FIXED_PHYSICS_DT = 1 / 120;
const MAX_PHYSICS_SUBSTEPS = 20;

function trayWallOuter(hw: number): number {
  return hw + BORDER;
}
/** 滚动最短时长（毫秒） */
const ROLL_MIN_MS = 1850;
const ROLL_MAX_MS = 4800;
const REROLL_MIN_MS = 1100;
const REROLL_MAX_MS = 3600;
const THROW_STAGGER_MS = 95;

/** 日/月/星 从左、右、下边线朝盘心抛出 */
const RIM_BY_POSITION: Record<Position, 'left' | 'right' | 'bottom'> = {
  sun: 'left',
  moon: 'right',
  star: 'bottom',
};

/** 在所属边线上的出生点 */
function borderSpawn(side: 'left' | 'right' | 'bottom', hw: number): { x: number; z: number } {
  const dist = hw * 0.72;
  const along = (Math.random() - 0.5) * hw * 0.14;
  switch (side) {
    case 'left':
      return { x: -dist, z: along };
    case 'right':
      return { x: dist, z: along };
    case 'bottom':
      return { x: along, z: dist };
  }
}

/** 各边朝盘心偏置抛射，轨迹在中心区交叉；力道独立随机 */
function throwTarget(side: 'left' | 'right' | 'bottom', hw: number): { x: number; z: number } {
  const spread = hw * 0.06;
  const cross = hw * 0.26;
  const jitter = hw * 0.1;
  switch (side) {
    case 'left':
      return {
        x: cross + (Math.random() - 0.5) * spread,
        z: (Math.random() - 0.5) * jitter,
      };
    case 'right':
      return {
        x: -cross + (Math.random() - 0.5) * spread,
        z: (Math.random() - 0.5) * jitter,
      };
    case 'bottom':
      return {
        x: (Math.random() - 0.5) * jitter,
        z: -cross + (Math.random() - 0.5) * spread,
      };
  }
}

function velocityTowardCenter(
  fromX: number,
  fromZ: number,
  hw: number,
  side: 'left' | 'right' | 'bottom',
): { x: number; y: number; z: number } {
  const { x: targetX, z: targetZ } = throwTarget(side, hw);
  const dx = targetX - fromX;
  const dz = targetZ - fromZ;
  const len = Math.hypot(dx, dz) || 1;

  const minTravel = hw * 0.92;
  const maxTravel = len + hw * 0.95;
  const travel = minTravel + Math.random() * Math.max(0, maxTravel - minTravel);

  const flightTime = 0.28 + Math.random() * 0.11;
  const dragBoost = 1.38 + Math.random() * 0.28;
  const speed = Math.min((travel / flightTime) * dragBoost, MAX_THROW_SPEED);

  return {
    x: (dx / len) * speed,
    y: 0.05 + Math.random() * 0.12,
    z: (dz / len) * speed,
  };
}

function throwSpin(): { x: number; y: number; z: number } {
  const tumble = 1.0 + Math.random() * 1.6;
  return {
    x: (Math.random() - 0.5) * tumble,
    y: (Math.random() - 0.5) * tumble * 0.55,
    z: (Math.random() - 0.5) * tumble,
  };
}

const DIE_STYLE: Record<Position, { metalness: number; roughness: number; emissive?: number }> = {
  sun: { metalness: 0.08, roughness: 0.55 },
  moon: { metalness: 0.12, roughness: 0.45 },
  star: { metalness: 0.1, roughness: 0.5, emissive: 0x1a0830 },
};

interface DieEntry {
  position: Position;
  mesh: THREE.Mesh;
  body: CANNON.Body;
  frozen: boolean;
}

interface DiePose {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

/** 各点数在骰体局部坐标系中的 outward 法线 */
const FACE_NORMALS: [number, THREE.Vector3][] = [
  [1, new THREE.Vector3(0, 1, 0)],
  [6, new THREE.Vector3(0, -1, 0)],
  [3, new THREE.Vector3(1, 0, 0)],
  [4, new THREE.Vector3(-1, 0, 0)],
  [2, new THREE.Vector3(0, 0, 1)],
  [5, new THREE.Vector3(0, 0, -1)],
];

/**
 * 中央骰盘 — 正俯视、四边边框完整入镜；物理投掷后原地冻结，不再位移。
 */
export class DicePhysicsView {
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private world: CANNON.World;
  private viewport: HTMLDivElement;
  private dice = new Map<Position, DieEntry>();
  private simulating = false;
  private rafId = 0;
  private lastFrameMs = 0;
  private physicsAccumulator = 0;
  private phaserGame?: Phaser.Game;
  private feltMesh!: THREE.Mesh;

  constructor() {
    this.viewport = document.createElement('div');
    this.viewport.id = 'dice-viewport';
    this.viewport.style.cssText =
      'position:absolute;pointer-events:none;z-index:5;overflow:hidden;opacity:0;transition:opacity 0.2s;';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x142218);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;';
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.viewport.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xfff0d8, 0.7));
    const key = new THREE.DirectionalLight(0xfff8e8, 1.1);
    key.position.set(2, 16, 4);
    key.castShadow = true;
    this.scene.add(key);

    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -15, 0) });
    this.world.allowSleep = true;
    (this.world.solver as CANNON.GSSolver).iterations = 22;

    this.buildTray();
    const dieMat = new CANNON.Material('die');
    const feltMat = new CANNON.Material('felt');
    const wallMat = new CANNON.Material('wall');
    this.buildPhysics(feltMat, wallMat);
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(dieMat, feltMat, {
        friction: 0.34,
        restitution: 0.28,
        contactEquationStiffness: 1e8,
        contactEquationRelaxation: 3,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(dieMat, dieMat, {
        friction: 0.2,
        restitution: 0.72,
        contactEquationStiffness: 2e8,
        contactEquationRelaxation: 2.2,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(dieMat, wallMat, {
        friction: 0.22,
        restitution: 0.52,
        contactEquationStiffness: 1e8,
        contactEquationRelaxation: 2.8,
      }),
    );

    for (const pos of ['sun', 'moon', 'star'] as Position[]) {
      this.dice.set(pos, this.createDie(pos, dieMat));
    }

    this.syncLayout(trayScreenRect());
  }

  /** 外廓 = 绿毡 + 四边木框，正交相机完整框入 */
  private syncLayout(rect: { w: number; h: number }): void {
    this.camera.position.set(0, 20, 0);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(0, 0, 0);

    const outer = TRAY_SIZE / 2 + BORDER + VIEW_MARGIN;
    const aspect = rect.w / rect.h;
    let halfW = outer;
    let halfH = outer;
    if (aspect > 1) halfW = halfH * aspect;
    else halfH = halfW / aspect;

    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  private buildTray(): void {
    const feltMat = new THREE.MeshStandardMaterial({
      color: 0x1a4a32,
      roughness: 0.92,
      metalness: 0.02,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x6b4428,
      roughness: 0.7,
      metalness: 0.04,
    });

    const hw = TRAY_SIZE / 2;
    this.feltMesh = new THREE.Mesh(new THREE.BoxGeometry(TRAY_SIZE, 0.05, TRAY_SIZE), feltMat);
    this.feltMesh.position.y = -0.025;
    this.feltMesh.receiveShadow = true;
    this.scene.add(this.feltMesh);

    const span = TRAY_SIZE + BORDER * 2;
    const y = 0.05;
    const h = 0.1;
    const borders: [number, number, number, number, number, number][] = [
      [0, y, -(hw + BORDER / 2), span, h, BORDER],
      [0, y, hw + BORDER / 2, span, h, BORDER],
      [-(hw + BORDER / 2), y, 0, BORDER, h, span],
      [hw + BORDER / 2, y, 0, BORDER, h, span],
    ];
    for (const [x, py, z, sx, sy, sz] of borders) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), woodMat);
      m.position.set(x, py, z);
      m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  private buildPhysics(feltMat: CANNON.Material, wallMat: CANNON.Material): void {
    const hw = TRAY_SIZE / 2;
    const wallInner = hw;
    const wallOuter = trayWallOuter(hw);
    const wallMid = (wallInner + wallOuter) / 2;
    const wallThick = (wallOuter - wallInner) / 2;
    const wallSpan = wallOuter + BORDER * 0.15;
    const wallHy = WALL_H / 2;

    this.world.addBody(
      new CANNON.Body({
        mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(hw, 0.03, hw)),
        position: new CANNON.Vec3(0, -0.03, 0),
        material: feltMat,
      }),
    );

    const walls: [number, number, number, number, number, number][] = [
      [0, wallHy, -wallMid, wallSpan, wallHy, wallThick],
      [0, wallHy, wallMid, wallSpan, wallHy, wallThick],
      [-wallMid, wallHy, 0, wallThick, wallHy, wallSpan],
      [wallMid, wallHy, 0, wallThick, wallHy, wallSpan],
    ];
    for (const [x, y, z, hx, hy, hz] of walls) {
      this.world.addBody(
        new CANNON.Body({
          mass: 0,
          shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
          position: new CANNON.Vec3(x, y, z),
          material: wallMat,
        }),
      );
    }

    this.world.addBody(
      new CANNON.Body({
        mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(wallSpan, 0.04, wallSpan)),
        position: new CANNON.Vec3(0, WALL_H + 0.04, 0),
        material: wallMat,
      }),
    );
  }

  private createDie(position: Position, material: CANNON.Material): DieEntry {
    const style = DIE_STYLE[position];
    const geo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 8, 0.07);
    const mats = FACE_VALUES.map(
      v =>
        new THREE.MeshStandardMaterial({
          map: getFaceTexture(position, v),
          color: 0xffffff,
          metalness: style.metalness,
          roughness: style.roughness,
          emissive: style.emissive ?? 0x000000,
          emissiveIntensity: style.emissive ? 0.15 : 0,
        }),
    );
    const mesh = new THREE.Mesh(geo, mats);
    mesh.castShadow = true;
    this.scene.add(mesh);

    const half = DIE_SIZE / 2 - 0.004;
    const body = new CANNON.Body({
      mass: 1,
      shape: new CANNON.Box(new CANNON.Vec3(half, half, half)),
      material,
      sleepSpeedLimit: 0.08,
      sleepTimeLimit: 0.28,
    });
    body.angularDamping = 0.48;
    body.linearDamping = 0.018;
    body.type = CANNON.Body.STATIC;
    body.position.set(0, -2, 0);
    this.world.addBody(body);
    mesh.position.set(0, -2, 0);
    return { position, mesh, body, frozen: true };
  }

  private syncMesh(entry: DieEntry): void {
    entry.mesh.position.copy(entry.body.position as unknown as THREE.Vector3);
    entry.mesh.quaternion.copy(entry.body.quaternion as unknown as THREE.Quaternion);
  }

  /** 读取停稳后朝上的点数（不改动姿态） */
  private readUpFace(entry: DieEntry): number {
    this.syncMesh(entry);
    const n = new THREE.Vector3();
    let value = 1;
    let bestY = -Infinity;
    for (const [face, local] of FACE_NORMALS) {
      n.copy(local).applyQuaternion(entry.mesh.quaternion);
      if (n.y > bestY) {
        bestY = n.y;
        value = face;
      }
    }
    return value;
  }

  private clampToTray(entry: DieEntry): void {
    const hw = TRAY_SIZE / 2;
    const lim = hw - DIE_SIZE * 0.55;
    const p = entry.body.position;
    p.x = Math.max(-lim, Math.min(lim, p.x));
    p.z = Math.max(-lim, Math.min(lim, p.z));
    p.y = DIE_SIZE / 2 + 0.02;
  }

  /** 仅兜底防飞出；不抹平速度，避免吞掉碰撞反弹 */
  private keepInBounds(entry: DieEntry): void {
    if (entry.frozen) return;
    const hw = TRAY_SIZE / 2;
    const lim = trayWallOuter(hw) - DIE_SIZE * 0.38;
    const yMin = DIE_SIZE / 2 + 0.015;
    const yMax = WALL_H - DIE_SIZE * 0.42;
    const p = entry.body.position;
    const v = entry.body.velocity;
    const leak = 0.04;

    if (p.x > lim + leak) {
      p.x = lim;
      if (v.x > 0) v.x *= -0.38;
    } else if (p.x < -lim - leak) {
      p.x = -lim;
      if (v.x < 0) v.x *= -0.38;
    }
    if (p.z > lim + leak) {
      p.z = lim;
      if (v.z > 0) v.z *= -0.38;
    } else if (p.z < -lim - leak) {
      p.z = -lim;
      if (v.z < 0) v.z *= -0.38;
    }
    if (p.y > yMax + leak) {
      p.y = yMax;
      if (v.y > 0) v.y *= -0.22;
    } else if (p.y < yMin - leak) {
      p.y = yMin;
      if (v.y < 0) v.y = 0;
    }
  }

  private maxActiveSpeed(): number {
    let maxV = 0;
    for (const entry of this.dice.values()) {
      if (entry.frozen) continue;
      maxV = Math.max(maxV, entry.body.velocity.length(), entry.body.angularVelocity.length());
    }
    return maxV;
  }

  /** 仅在全局低速阶段收束，避免飞行/对撞时被提前阻尼 */
  private applySettleAssist(): void {
    if (this.maxActiveSpeed() > 1.35) return;
    for (const entry of this.dice.values()) {
      if (entry.frozen) continue;
      const v = entry.body.velocity.length();
      const av = entry.body.angularVelocity.length();
      if (v < 0.42 && av < 0.65) {
        entry.body.velocity.scale(0.88, entry.body.velocity);
        entry.body.angularVelocity.scale(0.82, entry.body.angularVelocity);
      }
    }
  }

  private unlockDie(entry: DieEntry): void {
    entry.frozen = false;
    entry.body.type = CANNON.Body.DYNAMIC;
    entry.body.wakeUp();
  }

  private freezeDie(entry: DieEntry): void {
    this.clampToTray(entry);
    entry.body.velocity.set(0, 0, 0);
    entry.body.angularVelocity.set(0, 0, 0);
    entry.body.type = CANNON.Body.STATIC;
    entry.frozen = true;
    this.syncMesh(entry);
  }

  private borderThrowParams(entry: DieEntry): {
    v: { x: number; y: number; z: number };
    spin: { x: number; y: number; z: number };
  } {
    const hw = TRAY_SIZE / 2;
    const side = RIM_BY_POSITION[entry.position];
    const { x, z } = borderSpawn(side, hw);
    const y = 0.46 + Math.random() * 0.14;
    entry.body.position.set(x, y, z);
    entry.body.quaternion.setFromEuler(
      Math.random() * Math.PI,
      Math.random() * Math.PI,
      Math.random() * Math.PI,
    );
    this.syncMesh(entry);
    return {
      v: velocityTowardCenter(x, z, hw, side),
      spin: throwSpin(),
    };
  }

  /** 保持 STATIC 先挪到边线，避免重投时在盘面原位与其他骰重叠 */
  private relocateDieToBorder(entry: DieEntry): {
    v: { x: number; y: number; z: number };
    spin: { x: number; y: number; z: number };
  } {
    return this.borderThrowParams(entry);
  }

  private launchDie(
    entry: DieEntry,
    v: { x: number; y: number; z: number },
    spin: { x: number; y: number; z: number },
  ): void {
    this.unlockDie(entry);
    entry.body.velocity.set(v.x, v.y, v.z);
    entry.body.angularVelocity.set(spin.x, spin.y, spin.z);
    this.syncMesh(entry);
  }

  /** 从所属边线朝盘心抛出（初投用） */
  private throwDieFromBorder(entry: DieEntry): void {
    const { v, spin } = this.relocateDieToBorder(entry);
    this.launchDie(entry, v, spin);
  }

  private capturePose(entry: DieEntry): DiePose {
    const p = entry.body.position;
    const q = entry.body.quaternion;
    return { x: p.x, y: p.y, z: p.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w };
  }

  private poseChanged(before: DiePose, entry: DieEntry): boolean {
    const p = entry.body.position;
    const q = entry.body.quaternion;
    const dist = Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z);
    const dot = Math.abs(before.qx * q.x + before.qy * q.y + before.qz * q.z + before.qw * q.w);
    const angle = 2 * Math.acos(Math.min(1, dot));
    return dist > 0.035 || angle > 0.12;
  }

  /** 重投前唤醒其他骰，使其可被撞击 */
  private wakeOthersForReroll(except: Position): Map<Position, DiePose> {
    const snapshots = new Map<Position, DiePose>();
    for (const [pos, entry] of this.dice) {
      if (pos === except) continue;
      if (!entry.frozen) continue;
      this.clampToTray(entry);
      entry.body.type = CANNON.Body.DYNAMIC;
      entry.frozen = false;
      entry.body.velocity.set(0, 0, 0);
      entry.body.angularVelocity.set(0, 0, 0);
      entry.body.wakeUp();
      snapshots.set(pos, this.capturePose(entry));
    }
    return snapshots;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async roll(positions: Position[]): Promise<{ position: Position; value: number }[]> {
    this.show();
    const t0 = performance.now();
    this.startSim();
    for (let i = 0; i < positions.length; i++) {
      if (i > 0) await this.delay(THROW_STAGGER_MS);
      this.throwDieFromBorder(this.dice.get(positions[i])!);
    }
    await this.waitUntilSettled(undefined, t0, ROLL_MIN_MS, ROLL_MAX_MS);
    const results: { position: Position; value: number }[] = [];
    for (const pos of positions) {
      const entry = this.dice.get(pos)!;
      results.push({ position: pos, value: this.readUpFace(entry) });
      this.freezeDie(entry);
    }
    this.stopSimIfIdle();
    this.renderOnce();
    return results;
  }

  /** 开发测试 F8：等同再次入场投掷（与观星 roll 相同） */
  async rerollAllDev(positions: Position[]): Promise<{ position: Position; value: number }[]> {
    return this.roll(positions);
  }

  /** 重投单颗；若撞击其他骰并使其位移/翻转，一并返回新点数 */
  async reroll(position: Position): Promise<{ position: Position; value: number }[]> {
    this.show();
    const entry = this.dice.get(position)!;
    const t0 = performance.now();
    const { v, spin } = this.relocateDieToBorder(entry);
    const bumped = this.wakeOthersForReroll(position);
    this.launchDie(entry, v, spin);
    this.startSim();
    await this.waitUntilSettled(undefined, t0, REROLL_MIN_MS, REROLL_MAX_MS);

    const results: { position: Position; value: number }[] = [
      { position, value: this.readUpFace(entry) },
    ];
    this.freezeDie(entry);

    for (const [pos, before] of bumped) {
      const other = this.dice.get(pos)!;
      if (this.poseChanged(before, other)) {
        results.push({ position: pos, value: this.readUpFace(other) });
      }
      this.freezeDie(other);
    }

    this.stopSimIfIdle();
    this.renderOnce();
    return results;
  }

  private waitUntilSettled(
    only?: Position[],
    startedAt?: number,
    minMs = 0,
    maxMs = 8000,
  ): Promise<void> {
    const targets = (only ? only.map(p => this.dice.get(p)!) : [...this.dice.values()]).filter(
      d => !d.frozen,
    );
    const t0 = startedAt ?? performance.now();
    return new Promise(resolve => {
      const check = () => {
        const elapsed = performance.now() - t0;
        const physicsOk =
          targets.length === 0 ||
          targets.every(
            d =>
              d.body.sleepState === CANNON.Body.SLEEPING ||
              (d.body.velocity.length() < 0.12 && d.body.angularVelocity.length() < 0.55),
          );
        if ((physicsOk && elapsed >= minMs) || elapsed >= maxMs) resolve();
        else setTimeout(check, 50);
      };
      setTimeout(check, 320);
    });
  }

  getDieScreenPos(position: Position): { x: number; y: number } {
    const entry = this.dice.get(position)!;
    const v = new THREE.Vector3();
    entry.mesh.getWorldPosition(v);
    v.project(this.camera);
    const rect = trayScreenRect();
    return {
      x: rect.x + rect.w * (v.x * 0.5 + 0.5),
      y: rect.y + rect.h * (1 - (v.y * 0.5 + 0.5)),
    };
  }

  mount(game: Phaser.Game): void {
    this.phaserGame = game;
    const parent = game.canvas.parentElement;
    if (!parent) return;
    parent.style.position = 'relative';
    parent.appendChild(this.viewport);
    this.onResize();
    game.scale.on('resize', this.onResize);
  }

  private onResize = (): void => {
    if (!this.phaserGame) return;
    const game = this.phaserGame;
    const canvas = game.canvas;
    const parent = canvas.parentElement!;
    const containerRect = parent.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const scaleX = canvasRect.width / game.scale.width;
    const scaleY = canvasRect.height / game.scale.height;
    const offsetX = canvasRect.left - containerRect.left;
    const offsetY = canvasRect.top - containerRect.top;
    const rect = trayScreenRect();

    this.viewport.style.left = `${offsetX + rect.x * scaleX}px`;
    this.viewport.style.top = `${offsetY + rect.y * scaleY}px`;
    this.viewport.style.width = `${rect.w * scaleX}px`;
    this.viewport.style.height = `${rect.h * scaleY}px`;
    this.renderer.setSize(rect.w * scaleX, rect.h * scaleY, true);
    this.syncLayout(rect);
    this.renderOnce();
  };

  show(): void {
    this.viewport.style.opacity = '1';
    this.renderOnce();
  }

  hide(): void {
    this.viewport.style.opacity = '0';
  }

  private startSim(): void {
    this.simulating = true;
    this.lastFrameMs = 0;
    this.physicsAccumulator = 0;
    if (!this.rafId) this.rafId = requestAnimationFrame(this.loop);
  }

  private stopSimIfIdle(): void {
    const anyMoving = [...this.dice.values()].some(d => !d.frozen);
    if (!anyMoving) this.simulating = false;
  }

  private stepPhysics(): void {
    const maxV = this.maxActiveSpeed();
    const substeps =
      maxV > 10 ? 16 : maxV > 5 ? 10 : maxV > 0.5 ? 6 : 2;
    const cap = Math.min(MAX_PHYSICS_SUBSTEPS, substeps);

    let steps = 0;
    while (this.physicsAccumulator >= FIXED_PHYSICS_DT && steps < cap) {
      this.world.step(FIXED_PHYSICS_DT);
      this.physicsAccumulator -= FIXED_PHYSICS_DT;
      steps++;
    }
    if (this.physicsAccumulator > FIXED_PHYSICS_DT * 4) {
      this.physicsAccumulator = FIXED_PHYSICS_DT * 4;
    }
  }

  private loop = (timeMs?: number): void => {
    const now = timeMs ?? performance.now();
    if (this.lastFrameMs === 0) this.lastFrameMs = now;
    const frameDt = Math.min((now - this.lastFrameMs) / 1000, 0.05);
    this.lastFrameMs = now;

    if (this.simulating) {
      this.physicsAccumulator += frameDt;
      this.stepPhysics();
      this.applySettleAssist();
      for (const entry of this.dice.values()) {
        if (!entry.frozen) {
          this.keepInBounds(entry);
          this.syncMesh(entry);
        }
      }
    }
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private renderOnce(): void {
    for (const entry of this.dice.values()) {
      this.syncMesh(entry);
    }
    this.renderer.render(this.scene, this.camera);
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.phaserGame?.scale.off('resize', this.onResize);
    this.viewport.remove();
    disposeFaceTextures();
    this.renderer.dispose();
    for (const entry of this.dice.values()) {
      entry.mesh.geometry.dispose();
      (entry.mesh.material as THREE.Material[]).forEach(m => m.dispose());
      this.world.removeBody(entry.body);
    }
    this.feltMesh.geometry.dispose();
    (this.feltMesh.material as THREE.Material).dispose();
  }
}
