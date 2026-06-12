# 日月星 · 美术与视角开发指南

> 风格定位：**酒馆侧俯视牌桌**（小丑牌 Balatro）+ **宇宙水墨**（星辉金/暗影紫）  
> 引擎：Phaser 4 · 画布：1280 × 720

---

## 一、视角系统总览

当前游戏有 **三层视角**，由不同文件控制：

```
┌─────────────────────────────────────────────────────────┐
│  Layer 0  环境层    TavernTable.ts     墙/木桌/烛光/毡垫  │
│  Layer 1  牌桌区    DiceArena.ts       三颗立体骰落点    │
│  Layer 2  席位层    PlayerPanel.ts     三玩家面板+徽章骰  │
│  Layer 3  手牌层    CardHand.ts        底部扇形手牌      │
│  Layer 4  HUD       PhaseIndicator / StatusBar           │
└─────────────────────────────────────────────────────────┘
```

**核心配置文件（改视角先改这里）：**

| 文件 | 控制什么 |
|------|----------|
| `src/theme/tavernLayout.ts` | 所有坐标：牌桌、骰子落点/起点、席位、手牌 |
| `src/theme/palette.ts` | 全部颜色：木色、烛光、阶段色、位阶色 |
| `src/objects/TavernTable.ts` | 牌桌梯形透视的绘制逻辑 |
| `src/textures/TextureFactory.ts` | 程序化美术（骰子/卡牌/面板纹理） |
| `src/objects/DiceSprite.ts` | 骰子飞入动画参数 |
| `src/objects/CardSprite.ts` | 卡牌尺寸与悬停手感 |

---

## 二、如何调整各个视角

### 2.1 全屏斜透视牌桌

**整个屏幕就是牌桌面**（无墙壁/地板），平行四边形透视。参数在 `tavernLayout.ts`：

```typescript
corners: {
  tl: { x: 140, y: 30 },    // 远左
  tr: { x: 1140, y: 30 },   // 远右
  br: { x: 1380, y: 720 },  // 近右
  bl: { x: -100, y: 720 },  // 近左
}
```

桌面上任意位置用 `tablePoint(depth, lateral)` 计算：
- `depth`：0 = 远端（上），1 = 近端（下）
- `lateral`：-1 = 左，0 = 中，1 = 右

**调参口诀：**

| 想要的效果 | 改什么 |
|-----------|--------|
| 桌面更「斜」 | 增大 `tr.x - tl.x` 与 `br.x - bl.x` 的差值 |
| 透视更强（近大远小） | 近边 `bl/br` 更靠屏幕外，远边 `tl/tr` 更收窄 |
| 元素更靠远端 | 减小 `TABLE_LAYOUT` 里的 `depth` 值 |
| 远端物体更小 | 调 `tableScale()` 公式 |

所有游戏元素（席位、骰子、手牌）的坐标都通过 `tablePoint()` 或 `TABLE_LAYOUT` 派生，改四角即可联动。

---

### 2.2 骰子三方向投入

骰子从牌桌左/右/近端边缘飞入，落点由 `TABLE_LAYOUT.dice` 定义（基于 `tablePoint`）：

```typescript
// depth≈0.38 远排左右，star depth≈0.58 近排中央
sun:  land: tablePoint(0.38, -0.42)  // 从左缘飞入
moon: land: tablePoint(0.38,  0.42)  // 从右缘飞入
star: land: tablePoint(0.58,  0)     // 从近端飞入
```

**调参口诀：**

| 想要的效果 | 改什么 |
|-----------|--------|
| 飞入更有"甩出去"的感觉 | `entry` 离屏幕更远（x 更负/更正，y 更大） |
| 落点更靠桌心 | 三个 `land` 坐标向 `(640, 300)` 靠拢 |
| 落点更分散 | 三个 `land` 坐标互相远离 |
| 飞入更快/更慢 | `DiceSprite.ts` → `playThrowIn()` 的 `duration`（默认 1100ms） |
| 依次投入间隔 | `DiceArena.ts` → `throwAll()` 的 `delay(250)` |

**动画时序（`DiceSprite.playThrowIn`）：**
1. `0%→55%`：从 entry 飞到 land（Cubic.easeIn）
2. 全程：8 帧立体翻滚纹理循环
3. `55%`：落地 → 尘土粒子 + 星尘爆发 + 挤压弹跳

---

### 2.3 玩家席位视角

```typescript
seats: {
  sun:  { x: 115,  y: 255, tilt: -0.04 },  // 左侧，微微向右倾
  moon: { x: 1165, y: 255, tilt:  0.04 },  // 右侧，微微向左倾
  star: { x: 640,  y: 510, tilt:  0 },     // 近端正中（玩家位）
}
```

`tilt` 会乘以 45° 应用到面板容器（`PlayerPanel.ts`），模拟"侧坐看向牌桌"的感觉。

**调参口诀：**
- 面板挡住牌桌 → 减小 `x/y` 绝对值（往外推）
- 面板太靠边 → 增大 `x`（日往左、月往右）
- 星位面板与手牌重叠 → 减小 `star.y` 或减小 `hand.y`

---

### 2.4 手牌与操作栏

```typescript
hand:      { x: 640, y: 595 }   // 手牌水平居中
actionBar: { y: 668 }            // 底部按钮行
```

手牌间距在 `CardHand.ts`：`spacing = 140`。

---

### 2.5 相机与氛围（Phaser 4）

在 `GameScene.ts` / `MenuScene.ts`：

```typescript
// 轻微霓虹光晕（小丑牌感）
juice.enableAmbientGlow(PALETTE.gold, 1.2);  // 第二个参数 = 强度

// 阶段切换脉冲
juice.phasePulse(color);

// 结算震屏
juice.shake(0.01, 320);  // 强度, 时长ms
```

Phaser 4 相机滤镜文档：https://docs.phaser.io/api-documentation/filters-glow

---

### 2.6 快速调试视角

1. 运行 `npm run dev`
2. 按 **F9** 打开右上角验收面板
3. 改 `tavernLayout.ts` → 保存 → 浏览器自动热更新
4. 进入游戏 → 观星阶段看三颗骰飞入效果

**建议：** 调坐标时先在 `TavernTable.ts` 把落点标记圈（已有淡金色圆圈）对照检查。

---

## 三、开发文档

### 3.1 项目结构

```
star/
├── docs/
│   ├── game-design.md          # 游戏规则
│   ├── art-design-guide.md     # 本文档
│   └── visual-acceptance.md    # 验收清单
├── src/
│   ├── theme/
│   │   ├── palette.ts          # 色彩
│   │   └── tavernLayout.ts     # ★ 视角坐标（最常改）
│   ├── textures/
│   │   └── TextureFactory.ts   # ★ 程序化美术
│   ├── objects/
│   │   ├── TavernTable.ts      # 酒馆环境
│   │   ├── DiceArena.ts        # 牌桌骰子区
│   │   ├── DiceSprite.ts       # 立体骰/徽章骰
│   │   ├── CardSprite.ts       # 卡牌
│   │   └── PlayerPanel.ts      # 玩家席位
│   ├── vfx/
│   │   ├── JuiceEffects.ts     # 震屏/闪光/弹性
│   │   └── Starfield.ts        # 星空粒子
│   └── scenes/
│       ├── BootScene.ts        # 纹理生成
│       ├── MenuScene.ts
│       └── GameScene.ts        # 主循环
└── public/assets/              # 未来放手绘素材
```

### 3.2 日常开发流程

```bash
cd G:\GameDemo\star
npm run dev          # 开发 → http://localhost:5173
npm run build        # 生产构建检查
```

| 任务 | 改哪里 |
|------|--------|
| 调布局/视角 | `tavernLayout.ts` |
| 调颜色 | `palette.ts` |
| 换卡牌外观 | `TextureFactory.ts` → `generateCardTextures()` |
| 换骰子外观 | `TextureFactory.ts` → `drawIsoCube()` |
| 调动画手感 | `JuiceEffects.ts` / `DiceSprite.ts` |
| 加新特效 | `vfx/` 下新建，在 `GameScene` 调用 |

### 3.3 从程序化纹理迁移到手绘素材

当前所有美术由 `BootScene` → `generateAllTextures()` 在运行时生成。替换步骤：

1. 把 PNG 放入 `public/assets/cards/`、`public/assets/dice/` 等
2. 在 `BootScene.preload()` 中加 `this.load.image('card_observe', 'assets/cards/observe.png')`
3. 在 `CardSprite.ts` 把 `card_${phase}` 换成你的 key
4. 删除或保留 `TextureFactory` 作为 fallback

**推荐导出尺寸：**

| 素材 | 尺寸 | 格式 |
|------|------|------|
| 卡牌底板 | 240×340 px（@2x） | PNG 透明底 |
| 立体骰单帧 | 160×180 px | PNG |
| 面板背景 | 400×260 px | PNG 九宫格 |
| 牌桌 | 1280×720 全屏或 1280×500 桌面区 | PNG/JPG |

### 3.4 验收

见 `docs/visual-acceptance.md`，运行时 F9 切换面板。

---

## 四、卡牌风格设计

### 4.1 风格公式

```
小丑牌（Balatro）          宇宙水墨（本项目）
─────────────────         ─────────────────
暗色酒馆背景        +      深空/墨迹底色
高饱和点缀色        +      星辉金 #c4a35a 描边
卡牌悬停弹性        +      宣纸白 #e8ddd0 文字
霓虹光晕选中        +      水墨粒子/星尘
复古印刷牌面        +      篆意标题 + 思源黑体正文
```

**最终调性：** 深夜酒馆里，三位星象术士在木质牌桌上推演日月星辰。

---

### 4.2 卡牌解剖（标准模板 120×170）

```
┌────────────────────────┐  ← 金色描边 1-2px (#c4a35a)
│ ████ 阶段色条 ████     │  ← 高 28px，标识观星/运势/天弈
│      牌名（大字）       │  ← 站酷文艺体 / 思源黑体 Bold
│                        │
│    效果描述（小字）     │  ← 思源黑体 Regular，居中
│                        │
│         天弈           │  ← 右下角阶段标签
└────────────────────────┘
  底板：暗木纹或宣纸纹理 (#1a1a2e + 纸纹 overlay)
```

### 4.3 三阶段配色（已实现）

| 阶段 | 色值 | 牌例 | 视觉隐喻 |
|------|------|------|----------|
| 观星 | `#d97706` 琥珀橙 | 重投 | 骰子、星轨、公开 |
| 运势 | `#7c3aed` 星云紫 | 天光/月影/星盾 | 秘密、墨迹渗透 |
| 天弈 | `#059669` 翠微绿 | 分光/破暗/… | 战术、棋局 |

攻防 `#dc2626`、结算 `#0891b2` 用于 HUD 阶段条，不必画在卡牌上。

### 4.4 位阶配色（骰子/面板点缀）

| 位 | 色值 | 用于 |
|----|------|------|
| 日 | `#c41e3a` | 日骰、日席边框 |
| 月 | `#2563eb` | 月骰、月席边框 |
| 星 | `#9b6fd4` | 星骰、星席边框 |

### 4.5 小丑牌手感参数（代码已实现）

| 交互 | 参数 | 文件 |
|------|------|------|
| 悬停上浮 | scale 1.08, y -12, Back.easeOut 220ms | `CardSprite.ts` |
| 选中发光 | 金色双层描边 + 脉冲 alpha | `CardSprite.ts` |
| 选中放大 | scale 1.14, y -22 | `CardSprite.ts` |
| 按钮悬停 | scale 1.05 | `GameScene.makeButton()` |

**原则：** 一切交互都要有 **过冲（overshoot）+ 回弹**，这是小丑牌"Juice"的核心。

### 4.6 卡牌美术制作流程（推荐）

#### 方案 A：纯代码（当前）
改 `TextureFactory.ts` → `generateCardTextures()`，刷新即看效果。适合快速迭代。

#### 方案 B：Figma / Aseprite 手绘（推荐最终版）

1. **建组件库**
   - 底板组件（木纹/纸纹）
   - 阶段色条组件（3 色变体）
   - 金色边框组件

2. **每张牌 = 底板 + 文字层**
   - 不必 11 张各画一张；用 3 张底板 + 动态文字即可
   - 特殊牌（如「夺辉」）可加独特插画

3. **导出**
   ```
   public/assets/cards/
   ├── base_observe.png
   ├── base_fortune.png
   ├── base_strategy.png
   └── frame_gold.png      # 选中高亮框（可选）
   ```

4. **接入代码**
   ```typescript
   // BootScene.preload()
   this.load.image('card_observe', 'assets/cards/base_observe.png');
   ```

#### 方案 C：AI 辅助 + 手工修

提示词模板：
> Tarot-style playing card, dark tavern wood table aesthetic, amber orange top bar, gold border #c4a35a, dark navy background #1a1a2e, rice paper texture, Chinese fantasy, minimal, no text, 240x340px

生成后在 PS/Aseprite 加中文文字。

### 4.7 卡牌层级与深度

```
深度值（z-index）参考：
  TavernTable    depth -5
  牌桌骰子       depth  20
  玩家面板       depth  30
  手牌           depth  40（悬停时 +10）
  HUD            depth  10
  按钮           depth  50
```

手牌悬停时应高于一切（除全屏闪光）。

---

## 五、推荐迭代路线

| 优先级 | 任务 | 预期效果 |
|--------|------|----------|
| P0 | 微调 `tavernLayout.ts` 坐标直到满意 | 视角正确 |
| P1 | 牌桌手绘贴图替换 `TavernTable` 梯形 | 质感飞跃 |
| P1 | 卡牌纸纹底图替换 `generateCardTextures` | 小丑牌味更浓 |
| P2 | 立体骰 8 帧手绘替换 `drawIsoCube` | 真 3D 感 |
| P2 | 卡牌翻转动画（scaleX 1→0→1） | 打出手感 |
| P3 | 烛光 Shader / 牌桌反光 | 氛围顶级 |

---

## 六、参考图与灵感

| 参考 | 学什么 |
|------|--------|
| [Balatro](https://www.playbalatro.com/) | 酒馆暗光、卡牌弹性、霓虹选中 |
| 炉石传说（对战界面） | 侧俯视牌桌、手牌扇形 |
| 宇宙水墨 moodboard | 项目内 `.superpowers/brainstorm/.../moodboard.html` |

---

*文档版本：2026-06-10 · 对应 Phaser 4.1 + 酒馆侧俯视改造*
