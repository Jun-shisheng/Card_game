import * as THREE from 'three';
import { Position } from '../types';

const DICE_COLORS: Record<Position, string> = {
  sun: '#8b2030',
  moon: '#2a4a7a',
  star: '#3a2060',
};

const PIP_LAYOUT: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
  6: [[0.28, 0.22], [0.72, 0.22], [0.28, 0.5], [0.72, 0.5], [0.28, 0.78], [0.72, 0.78]],
};

const textureCache = new Map<string, THREE.CanvasTexture>();

/** 生成骰面点数贴图 — 深色底 + 白色点数，高对比易读 */
export function getFaceTexture(position: Position, value: number): THREE.CanvasTexture {
  const key = `${position}_${value}_v2`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = DICE_COLORS[position];
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#2a1810';
  ctx.fillRect(6, 6, size - 12, size - 12);

  ctx.strokeStyle = DICE_COLORS[position];
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, size - 12, size - 12);

  const pipR = value === 1 ? 13 : 10;
  for (const [px, py] of PIP_LAYOUT[value]) {
    const x = px * size;
    const y = py * size;
    ctx.beginPath();
    ctx.arc(x, y, pipR, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export function disposeFaceTextures(): void {
  for (const tex of textureCache.values()) tex.dispose();
  textureCache.clear();
}
