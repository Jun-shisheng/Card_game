# 日月星 · Phase 10 — 视觉升级（免费 Phaser 4 工具）

> **状态**：Phase 1-9 已完成（可玩原型）。本阶段聚焦用 Phaser 4 免费内置能力替换手写 VFX、增强视觉表现。
>
> **前提**：项目已迁移至 Phaser 4 (`phaser: "^4.1.0"`)。

---

## 背景

Phase 1-9 实现了完整的游戏逻辑和基础 UI。但以下视觉层是手写的 hack 方案，Phaser 4 提供了免费、GPU 加速、API 更干净的替代：

| 当前实现 | 痛点 | Phaser 4 免费替代 |
|----------|------|-------------------|
| `JuiceEffects.enableAmbientGlow()` | API 签名不对齐 RC 版本 | `camera.filters.internal.addGlow()` |
| `JuiceEffects.flash()` | 手写 Rectangle + tween，占 draw call | `camera.filters.internal.addBloom()` / ColorMatrix |
| `JuiceEffects.phasePulse()` | 相机 zoom tween hack | Glow filter `outerStrength` tween |
| `JuiceEffects.shake()` | 包装了 Phaser 内置 shake，没毛病 | 保留，已经是原生 |
| `JuiceEffects.burst()` | 手动创建/销毁圆圈，GC 压力 | 2-3 行 GPU 粒子 emitter |
| 牌桌无投影 | 缺乏深度感 | `camera.filters.internal.addShadow()` |
| 烛光 hack | 一个矩形 + 低 alpha 模拟暖光 | `this.add.pointlight()` |
| 场景切换 | 硬切 `scene.start()` | Phaser 4 内置 Wipe/Fade 过渡 |
| Starfield | 120 个手写 Circle + tween | GPU 粒子 emitter |

---

## Task 1: 修复 Glow 氛围（P0）

**目标**：`enableAmbientGlow` 对齐 Phaser 4 RC API，让全局金色光晕生效。

**文件**：`src/vfx/JuiceEffects.ts`

**改动**：
```ts
// 当前（可能不工作）：
cam.filters.external.addGlow(color, strength, 0, 0.5);

// 改为：
cam.filters.external.addGlow({
  color,
  outerStrength: 4,
  innerStrength: 0,
  scale: 1,
  knockout: false,
  quality: 10,
});
```

**验证**：运行游戏，菜单画面应有明显的金色光晕氛围。调整 `outerStrength` 至满意。

---

## Task 2: 添加 Shadow 投影（P1）

**目标**：卡牌、牌桌对象产生投影，增加深度。

**文件**：`src/scenes/GameScene.ts`

**改动**：在 `create()` 中加两行：
```ts
this.cameras.main.filters.internal.addShadow();
// 可选：让卡牌精灵开启自阴影
// sprite.setSelfShadow(true);
```

**验证**：进入游戏，卡牌和 UI 元素应有向下投影。调整 shadow filter 参数（offset, blur）至合适。

---

## Task 3: PointLight 替换烛光 hack（P1）

**目标**：用 GPU 点光源替代当前 `PALETTE.candleGlow` 的假烛光。

**文件**：`src/scenes/GameScene.ts`

**改动**：
```ts
// 移除：
this.juice.enableAmbientGlow(PALETTE.candleGlow, 1.0);

// 替换为牌桌中央一个暖色点光源：
const center = tablePoint(0.5, 0);
this.add.pointlight(center.x, center.y, PALETTE.candleGlow, 350, 0.5, 0.05);
```

可再加 1-2 个较暗的辅助点光源放置在三个席位附近。

**验证**：牌桌中央应有暖光向四周衰减。

---

## Task 4: 场景过渡（P2）

**目标**：消除 `scene.start()` 的硬切。

**文件**：
- `src/scenes/MenuScene.ts`（开始 → GameScene）
- `src/scenes/GameScene.ts`（→ ResultScene）
- `src/scenes/ResultScene.ts`（→ GameScene / MenuScene）

**改动**：
```ts
// 替换 this.scene.start('GameScene') 为：
this.cameras.main.fade(400, 0, 0, 0, false, (cam, progress) => {
  if (progress === 1) this.scene.start('GameScene');
});
```

或使用 Wipe：
```ts
// 先确认 Phaser 4 是否内置了 wipe transition
this.cameras.main.fadeIn(400);
this.cameras.main.once('camerafadeincomplete', () => {
  this.scene.start('GameScene');
});
```

**验证**：点击"开始"应有淡入淡出过渡，而非直接跳转。

---

## Task 5: GPU 粒子替换 Starfield + burst（P2）

**目标**：用 Phaser 4 粒子发射器替代手写粒子。

**文件**：
- `src/vfx/Starfield.ts`（重写）
- `src/vfx/JuiceEffects.ts`（`burst` 方法重写）

**改动**：

Starfield 重写为单粒子发射器：
```ts
// 不再创建 120 个 Circle + tween
// 改用：
const particles = this.scene.add.particles(x, y, 'particle_star', {
  speed: { min: -10, max: 10 },
  scale: { start: 0.8, end: 0 },
  alpha: { start: 0.8, end: 0 },
  lifespan: 4000,
  frequency: 200,
  emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(0, 0, 1280, 720) },
});
```

JuiceEffects.burst 重写：
```ts
// 单次爆发
const emitter = this.scene.add.particles(x, y, 'particle_dust', {
  speed: { min: 50, max: 150 },
  scale: { start: 0.8, end: 0 },
  alpha: { start: 0.9, end: 0 },
  lifespan: 600,
  quantity: count,
  emitting: false,
});
emitter.explode(count);
```

**验证**：星空背景和骰子停稳时的粒子爆发效果应与原来一致或更好。

---

## Task 6: AI Skills 文件安装（P3）

**目标**：安装 Phaser 官方 AI 技能文件，提升 Claude Code 的 Phaser 4 代码质量。

**做法**：
1. 访问 `https://phaser.io/ai`（当前 404，等官网恢复后下载）
2. 或将 Phaser npm 包中的 skills 文件链接到项目中

备选：使用 Phaser CLI 创建新项目时会自动生成 skills 文件，复制到当前项目即可。

**验证**：Claude Code 生成的 Phaser 4 API 调用更准确。

---

## 优先级排序

| 任务 | 优先级 | 预估改动量 | 视觉影响 |
|------|--------|-----------|----------|
| Task 1: 修复 Glow | **P0** | 5 行 | 高 — 全局氛围 |
| Task 2: Shadow 投影 | **P1** | 3 行 | 高 — 深度感 |
| Task 3: PointLight 烛光 | **P1** | 10 行 | 中 — 光源真实感 |
| Task 4: 场景过渡 | **P2** | 15 行 | 中 — 消除硬切 |
| Task 5: GPU 粒子 | **P2** | 60 行 | 中 — 性能提升 |
| Task 6: AI Skills | **P3** | 文件复制 | 开发效率 |

---

## 不列入的

- **Phaser Editor v5**：$12/月，不在此阶段
- **MCP Server**：依赖 Phaser Editor
- **Spine 动画**：当前无骨骼动画需求
- **Gradient/Noise 对象**：暂不需要
- **Mask Filter**：暂不需要
