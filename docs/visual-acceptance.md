# 日月星 · 视觉验收清单

> 风格参考：**小丑牌 (Balatro)** 的 Juice 手感 + **宇宙水墨** 美术基调  
> 引擎：**Phaser 4.1**  
> 实时面板：运行 `npm run dev` 后按 **F9** 切换右上角验收进度

---

## 当前进度

运行游戏后，右上角面板会实时更新。也可在浏览器控制台执行：

```js
// 查看进度
JSON.parse(localStorage.getItem('sun-moon-star-visual-acceptance'))
```

---

## 验收项

| ID | 类别 | 验收标准 | 状态 |
|----|------|----------|------|
| `phaser4` | 引擎 | `package.json` 使用 phaser@4，构建无 TS 错误 | ⬜ |
| `textures` | 美术 | 骰子/卡牌/面板为纹理精灵，非纯色 Graphics | ⬜ |
| `layout` | 布局 | 日左上、月右上、星中下、手牌底部不重叠 | ⬜ |
| `dice-roll` | 动画 | 骰子帧动画翻滚，停稳时星尘粒子爆发 | ⬜ |
| `card-hover` | Juice | 悬停 Back.easeOut 弹性上浮放大 | ⬜ |
| `card-glow` | Juice | 选中卡牌金色描边光晕脉冲 | ⬜ |
| `screen-shake` | Juice | 结算阶段相机震动 | ⬜ |
| `phase-pulse` | Juice | 阶段切换全屏淡色闪光 | ⬜ |
| `starfield` | 氛围 | 背景星点闪烁 + 金色星尘飘落 | ⬜ |
| `phase-colors` | 氛围 | HUD 随阶段变色（观星橙/运势紫/天弈绿…） | ⬜ |
| `fonts` | 美术 | 思源黑体加载，中文清晰 | ⬜ |
| `ambient-glow` | 氛围 | Phaser 4 相机 external Glow 滤镜 | ⬜ |

---

## 小丑牌风格对照

| 小丑牌特征 | 日月星实现 |
|-----------|-----------|
| 卡牌悬停弹性弹出 | `JuiceEffects.pop()` + Back.easeOut |
| 选中高亮霓虹光 | 金色 Glow 描边 + 脉冲 Tween |
| 数字跳动满足感 | 光辉/黑暗条 Tween 填充 |
| 大事件震屏 | `cameras.main.shake()` |
| 粒子爆发 | 骰子停稳 / 结算 burst |
| 复古暗色底 + 高饱和点缀 | 星渊黑底 + 星辉金/阶段色 |

---

## 手动验收步骤

1. `npm run dev` → 打开 http://localhost:5173
2. 确认右上角验收面板显示（F9 切换）
3. 主菜单：标题金色、按钮悬停变色
4. 开始游戏：背景有星点飘落
5. 观星阶段：骰子翻滚有帧切换，停稳有粒子
6. 悬停手牌：卡牌弹性上浮
7. 点击选中：金色光晕
8. 进入结算：屏幕轻微震动
9. 阶段切换：屏幕淡色闪光

---

*最后更新：2026-06-10*
