# 日月星 · 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a browser-based single-player vs dual-AI card game "日月星" with Phaser 3 + TypeScript + Vite.

**Architecture:** Phaser 3 game engine with Scene-based state machine (Boot→Menu→Game→Result). Core game logic (GameState, CombatResolver, CardDeck, PhaseManager) is pure TypeScript decoupled from Phaser. AI system uses threat-evaluation heuristics with personality weights. Visual layer (Dice, Card, PlayerPanel) wraps Phaser GameObjects.

**Tech Stack:** Phaser 3.x, TypeScript, Vite, Canvas/WebGL

**Spec:** `docs/game-design.md`

---

## File Map

```
star/
├── index.html                    # Entry HTML
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript config
├── vite.config.ts                # Vite config
├── src/
│   ├── main.ts                   # Phaser game bootstrap
│   ├── constants.ts              # All game constants
│   ├── types.ts                  # Shared TypeScript types
│   ├── scenes/
│   │   ├── BootScene.ts          # Asset loading + progress bar
│   │   ├── MenuScene.ts          # Title screen + start
│   │   ├── GameScene.ts          # Main game loop, phase orchestration
│   │   └── ResultScene.ts        # Win/loss screen
│   ├── game/
│   │   ├── GameState.ts          # Central state store
│   │   ├── PhaseManager.ts       # Phase state machine
│   │   ├── CombatResolver.ts     # Attack/defense resolution
│   │   └── CardDeck.ts           # Deck, draw, discard
│   ├── ai/
│   │   ├── AIPersonality.ts      # Personality weights
│   │   ├── ThreatEvaluator.ts    # Threat scoring
│   │   └── AIController.ts       # AI decision orchestration
│   ├── objects/
│   │   ├── DiceSprite.ts         # Dice with roll animation
│   │   ├── CardSprite.ts         # Card with face/back
│   │   └── PlayerPanel.ts        # Player status panel
│   └── ui/
│       ├── PhaseIndicator.ts     # Phase bar at top
│       ├── StatusBar.ts          # Radiance/darkness bars
│       ├── CardHand.ts           # Hand display + selection
│       └── ActionPrompt.ts       # Choose attack/defend UI
└── public/
    └── assets/                   # Placeholder assets (generated programmatically)
```

---

## Phase 1: Project Scaffold

### Task 1: Initialize project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/main.ts`

- [ ] **Step 1: Write package.json**

```json
{
  "name": "sun-moon-star",
  "private": true,
  "version": "0.1.0",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "phaser": "^3.80.1"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 2: Write tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "sourceMap": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"]
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Write vite.config.ts**

```typescript
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
});
```

- [ ] **Step 4: Write index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>日月星</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; display: flex; justify-content: center; align-items: center; min-height: 100vh; overflow: hidden; }
    #game-container { width: 1280px; height: 720px; }
  </style>
</head>
<body>
  <div id="game-container"></div>
  <script type="module" src="/src/main.ts"></script>
</body>
</html>
```

- [ ] **Step 5: Write src/main.ts (minimal Phaser bootstrap)**

```typescript
import Phaser from 'phaser';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  parent: 'game-container',
  backgroundColor: '#0a0a0f',
  scene: [],
};

new Phaser.Game(config);
```

- [ ] **Step 6: Install and verify dev server**

```bash
cd G:/GameDemo/star && npm install && npx vite --host 0.0.0.0
```

Expected: Dev server starts, opening `http://localhost:5173` shows a black 1280x720 canvas.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat: scaffold project with Vite + Phaser 3 + TypeScript"
```

---

## Phase 2: Core Types & Constants

### Task 2: Define all types and constants

**Files:**
- Create: `src/types.ts`
- Create: `src/constants.ts`

- [ ] **Step 1: Write src/types.ts**

```typescript
export type Position = 'sun' | 'moon' | 'star';

export type PhaseName =
  | 'observe'    // 观星
  | 'fortune'    // 运势
  | 'strategy'   // 天弈
  | 'combat'     // 攻防
  | 'resolve';   // 结算

export type CardType =
  | 'reroll'
  | 'skylight'
  | 'moonshadow'
  | 'starshield'
  | 'splitlight'
  | 'breakdark'
  | 'doublestar'
  | 'purify'
  | 'darkflow'
  | 'shatter'
  | 'gloryseize';

export type CardPhase = 'observe' | 'fortune' | 'strategy';

export type CardEffectTiming = 'immediate' | 'fortune_end' | 'combat_phase' | 'resolve_phase';

export type AIPersonalityType = 'aggressive' | 'steady';

export interface CardDef {
  type: CardType;
  name: string;
  phase: CardPhase;
  effectTiming: CardEffectTiming;
  description: string;
}

export interface CardInstance {
  id: number;
  def: CardType;
}

export interface PlayerState {
  position: Position;
  radiance: number;
  darkness: number;
  diceValue: number;
  finalDiceValue: number;
  hand: CardInstance[];
  combatChoice: { action: 'attack'; target: Position } | { action: 'defend' } | null;
  attackValue: number;
  defendValue: number;
  isHuman: boolean;
  personality?: AIPersonalityType;
}

export interface GameStateData {
  players: [PlayerState, PlayerState, PlayerState];
  currentPhase: PhaseName;
  round: number;
  deck: CardInstance[];
  discard: CardInstance[];
  phasePlayerActions: Map<PhaseName, Set<number>>;
  turnOrder: [Position, Position, Position];
}
```

- [ ] **Step 2: Write src/constants.ts**

```typescript
import { CardDef, CardType } from './types';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const WIN_RADIANCE = 7;
export const MAX_DARKNESS = 4;
export const DARKNESS_LOCK = 2;
export const HAND_LIMIT = 5;
export const DRAW_PER_TURN = 2;
export const DICE_SIDES = 6;

export const POSITION_BONUS: Record<string, { attack: number; defend: number }> = {
  sun: { attack: 2, defend: 0 },
  moon: { attack: 0, defend: 2 },
  star: { attack: 1, defend: 1 },
};

export const POSITION_NAMES: Record<string, string> = {
  sun: '日',
  moon: '月',
  star: '星',
};

export const PHASE_NAMES: Record<string, string> = {
  observe: '观星',
  fortune: '运势',
  strategy: '天弈',
  combat: '攻防',
  resolve: '结算',
};

export const CARD_DEFS: Record<CardType, CardDef> = {
  reroll:        { type: 'reroll',     name: '重投', phase: 'observe',  effectTiming: 'immediate',     description: '自己骰子重新投一次' },
  skylight:      { type: 'skylight',   name: '天光', phase: 'fortune',  effectTiming: 'fortune_end',   description: '自己骰面+1' },
  moonshadow:    { type: 'moonshadow', name: '月影', phase: 'fortune',  effectTiming: 'fortune_end',   description: '指定一名玩家骰面-1' },
  starshield:    { type: 'starshield', name: '星盾', phase: 'fortune',  effectTiming: 'fortune_end',   description: '本回合免疫他人骰面修改' },
  splitlight:    { type: 'splitlight', name: '分光', phase: 'strategy', effectTiming: 'combat_phase',  description: '骰面拆分为攻+防' },
  breakdark:     { type: 'breakdark',  name: '破暗', phase: 'strategy', effectTiming: 'combat_phase',  description: '无视黑暗锁，本回合可选进攻' },
  doublestar:    { type: 'doublestar', name: '双星', phase: 'strategy', effectTiming: 'combat_phase',  description: '同时攻击两个目标' },
  purify:        { type: 'purify',     name: '净化', phase: 'strategy', effectTiming: 'resolve_phase', description: '指定一名玩家黑暗值-1' },
  darkflow:      { type: 'darkflow',   name: '暗流', phase: 'strategy', effectTiming: 'resolve_phase', description: '转移1点黑暗给另一人' },
  shatter:       { type: 'shatter',    name: '碎甲', phase: 'strategy', effectTiming: 'resolve_phase', description: '攻击目标防御值-1' },
  gloryseize:    { type: 'gloryseize', name: '夺辉', phase: 'strategy', effectTiming: 'resolve_phase', description: '本回合破防时光辉+2' },
};
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/types.ts src/constants.ts && git commit -m "feat: add core types and constants"
```

---

## Phase 3: Game Logic (Pure TypeScript)

### Task 3: GameState

**Files:**
- Create: `src/game/GameState.ts`

- [ ] **Step 1: Write GameState class**

```typescript
import { GameStateData, PlayerState, Position, CardInstance } from '../types';
import { WIN_RADIANCE, MAX_DARKNESS, HAND_LIMIT, DRAW_PER_TURN } from '../constants';

let nextId = 1;

export function createCardInstance(def: CardInstance['def']): CardInstance {
  return { id: nextId++, def };
}

export function createPlayer(position: Position, isHuman: boolean): PlayerState {
  return {
    position,
    radiance: 0,
    darkness: 0,
    diceValue: 0,
    finalDiceValue: 0,
    hand: [],
    combatChoice: null,
    attackValue: 0,
    defendValue: 0,
    isHuman,
  };
}

export function createInitialState(
  humanPosition: Position,
  aiPositions: [Position, Position],
  deckCards: CardInstance[],
): GameStateData {
  const players: [PlayerState, PlayerState, PlayerState] = [
    createPlayer(humanPosition, true),
    createPlayer(aiPositions[0], false),
    createPlayer(aiPositions[1], false),
  ];
  return {
    players,
    currentPhase: 'observe',
    round: 1,
    deck: [...deckCards],
    discard: [],
    phasePlayerActions: new Map(),
    turnOrder: [humanPosition, ...aiPositions],
  };
}

export function getPlayer(state: GameStateData, pos: Position): PlayerState {
  return state.players.find(p => p.position === pos)!;
}

export function checkWin(state: GameStateData): { winner: Position } | null {
  for (const p of state.players) {
    if (p.radiance >= WIN_RADIANCE) return { winner: p.position };
  }
  return null;
}

export function checkLoss(state: GameStateData): { loser: Position } | null {
  for (const p of state.players) {
    if (p.darkness >= MAX_DARKNESS) return { loser: p.position };
  }
  return null;
}

export function canAttack(player: PlayerState): boolean {
  return player.darkness < 2 || player.hand.some(c => c.def === 'breakdark');
}

export function drawCards(state: GameStateData, player: PlayerState, count: number): void {
  for (let i = 0; i < count; i++) {
    if (state.deck.length === 0) {
      state.deck = Phaser.Utils.Array.Shuffle([...state.discard]);
      state.discard = [];
    }
    const card = state.deck.pop();
    if (card && player.hand.length < HAND_LIMIT) {
      player.hand.push(card);
    }
  }
}

export function discardFromHand(player: PlayerState, cardId: number): void {
  const idx = player.hand.findIndex(c => c.id === cardId);
  if (idx >= 0) {
    player.hand.splice(idx, 1);
  }
}

export function applyRadiance(player: PlayerState, amount: number): void {
  player.radiance = Math.min(player.radiance + amount, WIN_RADIANCE);
}

export function applyDarkness(player: PlayerState, amount: number): void {
  player.darkness = Math.min(player.darkness + amount, MAX_DARKNESS);
}

export function reduceDarkness(player: PlayerState, amount: number): void {
  player.darkness = Math.max(player.darkness - amount, 0);
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: No errors. (Note: Phaser import in drawCards — will resolve after Phaser types are available from Task 1's npm install.)

- [ ] **Step 3: Commit**

```bash
git add src/game/GameState.ts && git commit -m "feat: add GameState with win/loss checks and card draw"
```

### Task 4: CardDeck

**Files:**
- Create: `src/game/CardDeck.ts`

- [ ] **Step 1: Write CardDeck**

```typescript
import { CardInstance, CardType } from '../types';
import { createCardInstance } from './GameState';

export function buildDeck(): CardInstance[] {
  const composition: [CardType, number][] = [
    ['reroll', 4],
    ['skylight', 8],
    ['moonshadow', 8],
    ['starshield', 4],
    ['splitlight', 3],
    ['breakdark', 3],
    ['doublestar', 2],
    ['purify', 3],
    ['darkflow', 2],
    ['shatter', 2],
    ['gloryseize', 2],
  ];

  const deck: CardInstance[] = [];
  for (const [type, count] of composition) {
    for (let i = 0; i < count; i++) {
      deck.push(createCardInstance(type));
    }
  }
  return shuffle(deck);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/game/CardDeck.ts && git commit -m "feat: add CardDeck builder with 41-card composition"
```

### Task 5: CombatResolver

**Files:**
- Create: `src/game/CombatResolver.ts`

- [ ] **Step 1: Write CombatResolver**

```typescript
import { GameStateData, PlayerState, Position } from '../types';
import { POSITION_BONUS } from '../constants';
import { getPlayer, applyRadiance, applyDarkness } from './GameState';

export interface CombatResult {
  attacker: Position;
  target: Position;
  attackValue: number;
  defendValue: number;
  broke: boolean;
}

export function resolveCombat(state: GameStateData): CombatResult[] {
  const results: CombatResult[] = [];

  const attacksByTarget = new Map<Position, { from: Position; value: number }[]>();

  for (const p of state.players) {
    if (p.combatChoice?.action === 'attack') {
      const target = p.combatChoice.target;
      if (!attacksByTarget.has(target)) attacksByTarget.set(target, []);
      attacksByTarget.get(target)!.push({ from: p.position, value: p.attackValue });
    }
  }

  for (const [targetPos, attacks] of attacksByTarget) {
    const target = getPlayer(state, targetPos);
    let remainingDefense = target.defendValue;

    attacks.sort((a, b) => a.value - b.value);

    for (const atk of attacks) {
      if (atk.value > remainingDefense) {
        results.push({
          attacker: atk.from,
          target: targetPos,
          attackValue: atk.value,
          defendValue: remainingDefense,
          broke: true,
        });
        remainingDefense = 0;
      } else {
        results.push({
          attacker: atk.from,
          target: targetPos,
          attackValue: atk.value,
          defendValue: remainingDefense,
          broke: false,
        });
        remainingDefense -= atk.value;
      }
    }
  }

  applyCombatResults(state, results);
  return results;
}

function applyCombatResults(state: GameStateData, results: CombatResult[]): void {
  for (const r of results) {
    const attacker = getPlayer(state, r.attacker);
    const target = getPlayer(state, r.target);

    if (r.broke) {
      applyRadiance(attacker, 1);
      applyDarkness(target, 1);
    } else {
      applyDarkness(attacker, 1);
    }
  }

  const allDefended = state.players.every(p => p.combatChoice?.action === 'defend');
  if (allDefended) {
    for (const p of state.players) {
      applyDarkness(p, 1);
    }
  }
}

export function computeAttackValue(player: PlayerState): number {
  const bonus = POSITION_BONUS[player.position].attack;
  return player.finalDiceValue + bonus;
}

export function computeDefendValue(player: PlayerState): number {
  const bonus = POSITION_BONUS[player.position].defend;
  return player.finalDiceValue + bonus;
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/game/CombatResolver.ts && git commit -m "feat: add CombatResolver with ascending multi-attack resolution"
```

### Task 6: PhaseManager

**Files:**
- Create: `src/game/PhaseManager.ts`

- [ ] **Step 1: Write PhaseManager**

```typescript
import { GameStateData, PhaseName } from '../types';
import { PHASE_NAMES } from '../constants';

const PHASE_ORDER: PhaseName[] = ['observe', 'fortune', 'strategy', 'combat', 'resolve'];

export class PhaseManager {
  static next(state: GameStateData): PhaseName {
    const idx = PHASE_ORDER.indexOf(state.currentPhase);
    const nextIdx = (idx + 1) % PHASE_ORDER.length;
    if (nextIdx === 0) {
      state.round++;
    }
    state.currentPhase = PHASE_ORDER[nextIdx];
    return state.currentPhase;
  }

  static getPhaseName(phase: PhaseName): string {
    return PHASE_NAMES[phase];
  }

  static getPhaseIndex(phase: PhaseName): number {
    return PHASE_ORDER.indexOf(phase);
  }

  static isPhase(phase: PhaseName, expected: PhaseName): boolean {
    return phase === expected;
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/game/PhaseManager.ts && git commit -m "feat: add PhaseManager with 5-phase cycle"
```

---

## Phase 4: AI System

### Task 7: AIPersonality

**Files:**
- Create: `src/ai/AIPersonality.ts`

- [ ] **Step 1: Write AIPersonality**

```typescript
import { AIPersonalityType } from '../types';

export interface PersonalityWeights {
  attackBaseChance: number;
  preferOffensiveCard: number;
  preferDefensiveCard: number;
  rerollThreshold: number;
}

const PERSONALITIES: Record<AIPersonalityType, PersonalityWeights> = {
  aggressive: {
    attackBaseChance: 0.6,
    preferOffensiveCard: 0.7,
    preferDefensiveCard: 0.3,
    rerollThreshold: 0.4,
  },
  steady: {
    attackBaseChance: 0.35,
    preferOffensiveCard: 0.4,
    preferDefensiveCard: 0.6,
    rerollThreshold: 0.6,
  },
};

export function getPersonality(type: AIPersonalityType): PersonalityWeights {
  return PERSONALITIES[type];
}

export function randomPersonality(): AIPersonalityType {
  return Math.random() < 0.5 ? 'aggressive' : 'steady';
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ai/AIPersonality.ts && git commit -m "feat: add AI personality definitions"
```

### Task 8: ThreatEvaluator

**Files:**
- Create: `src/ai/ThreatEvaluator.ts`

- [ ] **Step 1: Write ThreatEvaluator**

```typescript
import { GameStateData, Position, PlayerState } from '../types';
import { getPlayer } from '../game/GameState';
import { WIN_RADIANCE, MAX_DARKNESS } from '../constants';

export function evaluateThreat(state: GameStateData, evaluator: Position): Map<Position, number> {
  const threats = new Map<Position, number>();

  for (const player of state.players) {
    if (player.position === evaluator) continue;

    let score = 0;
    score += (player.radiance / WIN_RADIANCE) * 4;
    score += player.finalDiceValue / 6;
    score += (1 - player.darkness / MAX_DARKNESS) * 2;
    score += player.position === 'sun' && player.radiance > 3 ? 1 : 0;

    threats.set(player.position, score);
  }

  return threats;
}

export function selectTarget(
  state: GameStateData,
  evaluator: Position,
  riskAverse: boolean,
): Position {
  const threats = evaluateThreat(state, evaluator);
  const sorted = [...threats.entries()].sort((a, b) => b[1] - a[1]);

  if (riskAverse) {
    const safeTargets = sorted.filter(
      ([pos]) => getPlayer(state, pos).darkness < MAX_DARKNESS - 1,
    );
    if (safeTargets.length > 0) return safeTargets[0][0];
  }

  return sorted[0][0];
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ai/ThreatEvaluator.ts && git commit -m "feat: add AI threat evaluator"
```

### Task 9: AIController

**Files:**
- Create: `src/ai/AIController.ts`

- [ ] **Step 1: Write AIController**

```typescript
import { GameStateData, PlayerState, Position, CardInstance } from '../types';
import { AIPersonalityType } from '../types';
import { getPersonality, PersonalityWeights } from './AIPersonality';
import { selectTarget } from './ThreatEvaluator';
import { getPlayer, canAttack, discardFromHand } from '../game/GameState';
import { DARKNESS_LOCK, MAX_DARKNESS } from '../constants';

export function aiDecideReroll(player: PlayerState, personality: AIPersonalityType): boolean {
  const weights = getPersonality(personality);
  if (player.diceValue <= 2) return Math.random() < weights.rerollThreshold;
  if (player.diceValue >= 5) return false;
  return Math.random() < 0.2;
}

export function aiDecideFortuneCards(
  state: GameStateData,
  player: PlayerState,
  personality: AIPersonalityType,
): CardInstance[] {
  const used: CardInstance[] = [];
  const fortuneCards = player.hand.filter(
    c => c.def === 'skylight' || c.def === 'moonshadow' || c.def === 'starshield',
  );

  for (const card of fortuneCards) {
    if (card.def === 'skylight' && player.diceValue <= 3) {
      used.push(card);
    }
    if (card.def === 'moonshadow') {
      const target = selectTarget(state, player.position, true);
      const targetPlayer = getPlayer(state, target);
      if (targetPlayer.diceValue >= 4) {
        used.push(card);
      }
    }
  }
  return used;
}

export function aiDecideStrategyCards(
  state: GameStateData,
  player: PlayerState,
  personality: AIPersonalityType,
): CardInstance[] {
  const used: CardInstance[] = [];
  const strategyCards = player.hand.filter(
    c =>
      c.def === 'splitlight' ||
      c.def === 'breakdark' ||
      c.def === 'doublestar' ||
      c.def === 'purify' ||
      c.def === 'darkflow' ||
      c.def === 'shatter' ||
      c.def === 'gloryseize',
  );

  for (const card of strategyCards) {
    if (card.def === 'breakdark' && player.darkness >= DARKNESS_LOCK) used.push(card);
    if (card.def === 'purify' && player.darkness >= 1) used.push(card);
    if (card.def === 'shatter' && player.diceValue >= 4) used.push(card);
    if (card.def === 'gloryseize' && player.diceValue >= 5) used.push(card);
    if (card.def === 'splitlight' && player.diceValue >= 5) used.push(card);
    if (card.def === 'darkflow' && player.darkness >= 1) {
      const target = selectTarget(state, player.position, false);
      if (getPlayer(state, target).darkness < MAX_DARKNESS - 1) used.push(card);
    }
  }

  return used;
}

export function aiDecideCombat(
  state: GameStateData,
  player: PlayerState,
  personality: AIPersonalityType,
): { action: 'attack'; target: Position } | { action: 'defend' } {
  const weights = getPersonality(personality);
  const canAtk = canAttack(player);

  if (!canAtk) return { action: 'defend' };

  const roll = Math.random();
  if (roll < weights.attackBaseChance) {
    const target = selectTarget(state, player.position, true);
    return { action: 'attack', target };
  }

  return { action: 'defend' };
}

export function applyAIDecisions(state: GameStateData): void {
  for (const player of state.players) {
    if (player.isHuman) continue;
    const personality = player.personality!;

    player.combatChoice = aiDecideCombat(state, player, personality);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ai/AIController.ts && git commit -m "feat: add AI controller for all phases"
```

---

## Phase 5: Visual Objects

### Task 10: DiceSprite

**Files:**
- Create: `src/objects/DiceSprite.ts`

- [ ] **Step 1: Write DiceSprite**

```typescript
import Phaser from 'phaser';
import { Position } from '../types';

const DICE_COLORS: Record<Position, number> = {
  sun: 0xc41e3a,
  moon: 0x2563eb,
  star: 0x9b6fd4,
};

export class DiceSprite {
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Rectangle;
  private text: Phaser.GameObjects.Text;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, x: number, y: number, position: Position) {
    this.scene = scene;
    this.container = scene.add.container(x, y);

    this.bg = scene.add.rectangle(0, 0, 72, 72, DICE_COLORS[position], 0.9)
      .setStrokeStyle(2, 0xffffff, 0.3);
    this.bg.setCornerRadius(12);

    this.text = scene.add.text(0, 0, '?', {
      fontSize: '32px',
      fontFamily: 'monospace',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.container.add([this.bg, this.text]);
  }

  setValue(value: number): void {
    this.text.setText(String(value));
    this.bg.setAlpha(0.9);
  }

  reset(): void {
    this.text.setText('?');
  }

  async playRoll(finalValue: number, duration: number = 1200): Promise<void> {
    return new Promise(resolve => {
      let elapsed = 0;
      const interval = 60;
      const timer = this.scene.time.addEvent({
        delay: interval,
        repeat: Math.floor(duration / interval) - 1,
        callback: () => {
          elapsed += interval;
          if (elapsed < duration) {
            this.text.setText(String(Math.floor(Math.random() * 6) + 1));
          } else {
            this.setValue(finalValue);
            resolve();
          }
        },
      });
    });
  }

  setAlpha(alpha: number): void {
    this.container.setAlpha(alpha);
  }

  destroy(): void {
    this.container.destroy();
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/objects/DiceSprite.ts && git commit -m "feat: add DiceSprite with roll animation"
```

### Task 11: CardSprite

**Files:**
- Create: `src/objects/CardSprite.ts`

- [ ] **Step 1: Write CardSprite**

```typescript
import Phaser from 'phaser';
import { CardInstance } from '../types';
import { CARD_DEFS } from '../constants';

const CARD_COLORS: Record<string, number> = {
  observe: 0xd97706,
  fortune: 0x7c3aed,
  strategy: 0x059669,
};

export class CardSprite {
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Rectangle;
  private nameText: Phaser.GameObjects.Text;
  public cardId: number;

  constructor(scene: Phaser.Scene, x: number, y: number, card: CardInstance) {
    const def = CARD_DEFS[card.def];
    const color = CARD_COLORS[def.phase];
    this.cardId = card.id;

    this.container = scene.add.container(x, y);

    this.bg = scene.add.rectangle(0, 0, 120, 70, color, 0.85)
      .setStrokeStyle(1, 0xffffff, 0.2)
      .setCornerRadius(8);

    this.nameText = scene.add.text(0, -12, def.name, {
      fontSize: '18px',
      fontFamily: 'sans-serif',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const descText = scene.add.text(0, 14, def.description, {
      fontSize: '11px',
      fontFamily: 'sans-serif',
      color: '#cccccc',
    }).setOrigin(0.5);

    this.container.add([this.bg, this.nameText, descText]);
    this.container.setSize(120, 70);
    this.container.setInteractive();
  }

  setHighlight(on: boolean): void {
    if (on) {
      this.bg.setStrokeStyle(2, 0xffffff, 1);
      this.container.setScale(1.1);
    } else {
      this.bg.setStrokeStyle(1, 0xffffff, 0.2);
      this.container.setScale(1.0);
    }
  }

  getGameObject(): Phaser.GameObjects.Container {
    return this.container;
  }

  destroy(): void {
    this.container.destroy();
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/objects/CardSprite.ts && git commit -m "feat: add CardSprite with highlight interaction"
```

### Task 12: PlayerPanel

**Files:**
- Create: `src/objects/PlayerPanel.ts`

- [ ] **Step 1: Write PlayerPanel**

```typescript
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
  private position: Position;

  constructor(scene: Phaser.Scene, position: Position, player: PlayerState) {
    this.scene = scene;
    this.position = position;
    const layout = PANEL_LAYOUTS[position];
    this.container = scene.add.container(layout.x, layout.y);

    const bg = scene.add.rectangle(0, 0, 220, 160, 0x1a1a2e, 0.7)
      .setStrokeStyle(1, 0xffffff, 0.15)
      .setCornerRadius(12);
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
```

- [ ] **Step 2: Commit**

```bash
git add src/objects/PlayerPanel.ts && git commit -m "feat: add PlayerPanel with radiance/darkness bars and dice"
```

---

## Phase 6: UI Components

### Task 13: PhaseIndicator + StatusBar + CardHand + ActionPrompt

**Files:**
- Create: `src/ui/PhaseIndicator.ts`
- Create: `src/ui/StatusBar.ts`
- Create: `src/ui/CardHand.ts`
- Create: `src/ui/ActionPrompt.ts`

- [ ] **Step 1: Write PhaseIndicator**

```typescript
import Phaser from 'phaser';
import { PhaseName } from '../types';
import { PHASE_NAMES } from '../constants';

export class PhaseIndicator {
  private text: Phaser.GameObjects.Text;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.text = scene.add.text(640, 16, '', {
      fontSize: '24px',
      fontFamily: 'sans-serif',
      color: '#f59e0b',
      fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(10);
  }

  setPhase(phase: PhaseName, round: number): void {
    this.text.setText(`第 ${round} 回合 · ${PHASE_NAMES[phase]}`);
  }
}
```

- [ ] **Step 2: Write StatusBar**

```typescript
import Phaser from 'phaser';

export class StatusBar {
  private text: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.text = scene.add.text(640, 680, '', {
      fontSize: '16px',
      fontFamily: 'sans-serif',
      color: '#aaaaaa',
    }).setOrigin(0.5).setDepth(10);
  }

  setMessage(msg: string): void {
    this.text.setText(msg);
  }

  clear(): void {
    this.text.setText('');
  }
}
```

- [ ] **Step 3: Write CardHand**

```typescript
import Phaser from 'phaser';
import { CardInstance } from '../types';
import { CardSprite } from '../objects/CardSprite';

export class CardHand {
  private scene: Phaser.Scene;
  private cards: CardSprite[] = [];
  private selected: Set<number> = new Set();
  private x: number;
  private y: number;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.x = x;
    this.y = y;
  }

  show(cardInstances: CardInstance[]): void {
    this.clear();
    const startX = this.x - (cardInstances.length - 1) * 65;
    cardInstances.forEach((card, i) => {
      const sprite = new CardSprite(this.scene, startX + i * 130, this.y, card);
      sprite.getGameObject().on('pointerdown', () => {
        if (this.selected.has(card.id)) {
          this.selected.delete(card.id);
          sprite.setHighlight(false);
        } else {
          this.selected.add(card.id);
          sprite.setHighlight(true);
        }
      });
      this.cards.push(sprite);
    });
  }

  getSelected(): number[] {
    return [...this.selected];
  }

  clearSelection(): void {
    this.selected.clear();
    this.cards.forEach(c => c.setHighlight(false));
  }

  clear(): void {
    this.cards.forEach(c => c.destroy());
    this.cards = [];
    this.selected.clear();
  }
}
```

- [ ] **Step 4: Write ActionPrompt**

```typescript
import Phaser from 'phaser';
import { Position } from '../types';
import { POSITION_NAMES } from '../constants';

export class ActionPrompt {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private onChoice: ((choice: { action: 'attack'; target: Position } | { action: 'defend' }) => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(640, 640);
    this.container.setDepth(20);
    this.hide();
  }

  show(callback: (choice: { action: 'attack'; target: Position } | { action: 'defend' }) => void): void {
    this.onChoice = callback;
    this.container.removeAll(true);
    this.container.setVisible(true);

    const bg = this.scene.add.rectangle(0, 0, 500, 60, 0x1a1a2e, 0.9)
      .setStrokeStyle(1, 0xffffff, 0.2)
      .setCornerRadius(8);
    this.container.add(bg);

    const label = this.scene.add.text(0, -14, '选择行动', {
      fontSize: '14px',
      fontFamily: 'sans-serif',
      color: '#aaaaaa',
    }).setOrigin(0.5);
    this.container.add(label);

    const positions: Position[] = ['sun', 'moon', 'star'];
    positions.forEach((pos, i) => {
      const btn = this.scene.add.text(-150 + i * 150, 8, `攻 ${POSITION_NAMES[pos]}`, {
        fontSize: '18px',
        fontFamily: 'sans-serif',
        color: '#ef4444',
        backgroundColor: '#2a1a1a',
        padding: { x: 12, y: 4 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });

      btn.on('pointerdown', () => {
        this.hide();
        callback({ action: 'attack', target: pos });
      });
      this.container.add(btn);
    });

    const defendBtn = this.scene.add.text(0, 8, '防御', {
      fontSize: '18px',
      fontFamily: 'sans-serif',
      color: '#4ade80',
      backgroundColor: '#1a2a1a',
      padding: { x: 12, y: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    defendBtn.on('pointerdown', () => {
      this.hide();
      callback({ action: 'defend' });
    });
    this.container.add(defendBtn);
  }

  hide(): void {
    this.container.setVisible(false);
    this.container.removeAll(true);
  }
}
```

- [ ] **Step 5: Commit**

```bash
git add src/ui/ && git commit -m "feat: add PhaseIndicator, StatusBar, CardHand, ActionPrompt UI components"
```

---

## Phase 7: Scenes

### Task 14: BootScene

**Files:**
- Create: `src/scenes/BootScene.ts`

- [ ] **Step 1: Write BootScene**

```typescript
import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    const bar = this.add.rectangle(640, 360, 0, 20, 0x4ade80);
    this.load.on('progress', (v: number) => {
      bar.width = 400 * v;
    });
  }

  create(): void {
    this.scene.start('MenuScene');
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/scenes/BootScene.ts && git commit -m "feat: add BootScene with loading bar"
```

### Task 15: MenuScene

**Files:**
- Create: `src/scenes/MenuScene.ts`

- [ ] **Step 1: Write MenuScene**

```typescript
import Phaser from 'phaser';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    this.add.text(640, 200, '日 月 星', {
      fontSize: '64px',
      fontFamily: 'serif',
      color: '#f59e0b',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(640, 280, '三人博弈卡牌', {
      fontSize: '20px',
      fontFamily: 'sans-serif',
      color: '#888888',
    }).setOrigin(0.5);

    const startBtn = this.add.text(640, 420, '开 始', {
      fontSize: '32px',
      fontFamily: 'sans-serif',
      color: '#ffffff',
      backgroundColor: '#1a2a1a',
      padding: { x: 40, y: 12 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    startBtn.on('pointerover', () => startBtn.setColor('#4ade80'));
    startBtn.on('pointerout', () => startBtn.setColor('#ffffff'));
    startBtn.on('pointerdown', () => {
      this.scene.start('GameScene');
    });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/scenes/MenuScene.ts && git commit -m "feat: add MenuScene with title and start button"
```

### Task 16: GameScene (core integration)

**Files:**
- Create: `src/scenes/GameScene.ts`
- Modify: `src/main.ts`

- [ ] **Step 1: Write GameScene**

```typescript
import Phaser from 'phaser';
import { GameStateData, Position, PhaseName, CardInstance } from '../types';
import { createInitialState, getPlayer, drawCards, discardFromHand, canAttack, reduceDarkness, applyDarkness } from '../game/GameState';
import { buildDeck } from '../game/CardDeck';
import { PhaseManager } from '../game/PhaseManager';
import { resolveCombat, computeAttackValue, computeDefendValue } from '../game/CombatResolver';
import { aiDecideCombat, aiDecideFortuneCards, aiDecideReroll } from '../ai/AIController';
import { PlayerPanel } from '../objects/PlayerPanel';
import { PhaseIndicator } from '../ui/PhaseIndicator';
import { StatusBar } from '../ui/StatusBar';
import { CardHand } from '../ui/CardHand';
import { ActionPrompt } from '../ui/ActionPrompt';
import { DICE_SIDES, POSITION_BONUS, DRAW_PER_TURN } from '../constants';

export class GameScene extends Phaser.Scene {
  private state!: GameStateData;
  private phaseIndicator!: PhaseIndicator;
  private statusBar!: StatusBar;
  private cardHand!: CardHand;
  private actionPrompt!: ActionPrompt;
  private panels!: Map<Position, PlayerPanel>;
  private humanPosition!: Position;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    const positions: Position[] = ['sun', 'moon', 'star'];
    this.humanPosition = positions[Math.floor(Math.random() * 3)];
    const aiPositions = positions.filter(p => p !== this.humanPosition) as [Position, Position];

    const deck = buildDeck();
    this.state = createInitialState(this.humanPosition, aiPositions, deck);

    this.phaseIndicator = new PhaseIndicator(this);
    this.statusBar = new StatusBar(this);
    this.cardHand = new CardHand(this, 640, 620);
    this.actionPrompt = new ActionPrompt(this);

    this.panels = new Map();
    for (const pos of positions) {
      this.panels.set(pos, new PlayerPanel(this, pos, getPlayer(this.state, pos)));
    }

    for (const player of this.state.players) {
      drawCards(this.state, player, DRAW_PER_TURN);
    }

    this.runPhase();
  }

  private async runPhase(): Promise<void> {
    const phase = this.state.currentPhase;
    this.phaseIndicator.setPhase(phase, this.state.round);

    switch (phase) {
      case 'observe': await this.doObserve(); break;
      case 'fortune': await this.doFortune(); break;
      case 'strategy': await this.doStrategy(); break;
      case 'combat': await this.doCombat(); break;
      case 'resolve': await this.doResolve(); break;
    }
  }

  private async doObserve(): Promise<void> {
    this.statusBar.setMessage('观星 — 投骰中...');
    const humanPlayer = getPlayer(this.state, this.humanPosition);

    for (const player of this.state.players) {
      player.diceValue = Math.floor(Math.random() * DICE_SIDES) + 1;
      player.finalDiceValue = player.diceValue;
      const panel = this.panels.get(player.position)!;
      await panel.dice.playRoll(player.diceValue);
    }

    this.statusBar.setMessage('观星 — 可选重投（点击骰子）或等待...');
    // TODO: Phase 8 adds interactive reroll + AI reroll
    this.time.delayedCall(1500, () => {
      PhaseManager.next(this.state);
      this.runPhase();
    });
  }

  private async doFortune(): Promise<void> {
    this.statusBar.setMessage('运势 — 使用卡牌修改骰面...');
    // TODO: Phase 8 adds interactive card selection
    this.time.delayedCall(1500, () => {
      PhaseManager.next(this.state);
      this.runPhase();
    });
  }

  private async doStrategy(): Promise<void> {
    this.statusBar.setMessage('天弈 — 布置战术...');
    // TODO: Phase 8 adds interactive strategy card selection
    this.time.delayedCall(1500, () => {
      PhaseManager.next(this.state);
      this.runPhase();
    });
  }

  private async doCombat(): Promise<void> {
    const humanPlayer = getPlayer(this.state, this.humanPosition);

    this.statusBar.setMessage('攻防 — 选择行动');

    this.actionPrompt.show((choice) => {
      humanPlayer.combatChoice = choice;
      humanPlayer.attackValue = choice.action === 'attack' ? computeAttackValue(humanPlayer) : 0;
      humanPlayer.defendValue = choice.action === 'defend' ? computeDefendValue(humanPlayer) : 0;

      // AI decides
      for (const player of this.state.players) {
        if (player.isHuman) continue;
        player.combatChoice = aiDecideCombat(this.state, player, player.personality!);
        player.attackValue = player.combatChoice.action === 'attack' ? computeAttackValue(player) : 0;
        player.defendValue = player.combatChoice.action === 'defend' ? computeDefendValue(player) : 0;
      }

      PhaseManager.next(this.state);
      this.runPhase();
    });
  }

  private async doResolve(): Promise<void> {
    this.statusBar.setMessage('结算中...');
    const results = resolveCombat(this.state);

    for (const panel of this.panels.values()) {
      const player = getPlayer(this.state, panel['position']);
      panel.update(player);
    }

    const winner = this.state.players.find(p => p.radiance >= 7);
    const loser = this.state.players.find(p => p.darkness >= 4);

    this.time.delayedCall(2000, () => {
      if (winner) {
        this.scene.start('ResultScene', { winner: winner.position, humanWin: winner.position === this.humanPosition });
      } else if (loser) {
        this.scene.start('ResultScene', { loser: loser.position, humanWin: false });
      } else {
        for (const player of this.state.players) {
          drawCards(this.state, player, DRAW_PER_TURN);
          player.combatChoice = null;
        }
        PhaseManager.next(this.state);
        this.runPhase();
      }
    });
  }
}
```

- [ ] **Step 2: Update src/main.ts to register scenes**

```typescript
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  parent: 'game-container',
  backgroundColor: '#0a0a0f',
  scene: [BootScene, MenuScene, GameScene],
};

new Phaser.Game(config);
```

- [ ] **Step 3: Commit**

```bash
git add src/scenes/GameScene.ts src/main.ts && git commit -m "feat: add GameScene with full phase loop and AI integration"
```

### Task 17: ResultScene

**Files:**
- Create: `src/scenes/ResultScene.ts`
- Modify: `src/main.ts`

- [ ] **Step 1: Write ResultScene**

```typescript
import Phaser from 'phaser';
import { Position } from '../types';
import { POSITION_NAMES } from '../constants';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super({ key: 'ResultScene' });
  }

  create(data: { winner?: Position; loser?: Position; humanWin: boolean }): void {
    const isWin = data.humanWin;

    this.add.text(640, 200, isWin ? '独 赢' : '全 员 覆 灭', {
      fontSize: '56px',
      fontFamily: 'serif',
      color: isWin ? '#4ade80' : '#ef4444',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const subtitle = data.winner
      ? `${POSITION_NAMES[data.winner]}位获胜`
      : `${POSITION_NAMES[data.loser!]}位黑暗满值，星辰陨落`;
    this.add.text(640, 300, subtitle, {
      fontSize: '20px',
      fontFamily: 'sans-serif',
      color: '#aaaaaa',
    }).setOrigin(0.5);

    const restartBtn = this.add.text(640, 450, '再来一局', {
      fontSize: '28px',
      fontFamily: 'sans-serif',
      color: '#ffffff',
      backgroundColor: '#1a2a1a',
      padding: { x: 32, y: 10 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    restartBtn.on('pointerover', () => restartBtn.setColor('#4ade80'));
    restartBtn.on('pointerout', () => restartBtn.setColor('#ffffff'));
    restartBtn.on('pointerdown', () => {
      this.scene.start('GameScene');
    });

    const menuBtn = this.add.text(640, 520, '返回主菜单', {
      fontSize: '18px',
      fontFamily: 'sans-serif',
      color: '#888888',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    menuBtn.on('pointerover', () => menuBtn.setColor('#ffffff'));
    menuBtn.on('pointerout', () => menuBtn.setColor('#888888'));
    menuBtn.on('pointerdown', () => {
      this.scene.start('MenuScene');
    });
  }
}
```

- [ ] **Step 2: Update src/main.ts to register ResultScene**

Add `ResultScene` to the scene array in `main.ts`:

```typescript
import { ResultScene } from './scenes/ResultScene';
// ...
scene: [BootScene, MenuScene, GameScene, ResultScene],
```

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: add ResultScene with win/loss display"
```

---

## Phase 8: Interactive Polish

### Task 18: Wire human player card usage and reroll

**Note:** This task connects the UI (CardHand, ActionPrompt, DiceSprite) to game state mutations. Modify `GameScene.ts` to replace the placeholder `time.delayedCall` in `doObserve`, `doFortune`, and `doStrategy`.

- [ ] **Step 1: Update doObserve to support interactive reroll**

In `GameScene.ts`, replace the `doObserve` method:

```typescript
private async doObserve(): Promise<void> {
  this.statusBar.setMessage('观星 — 投骰中...');
  const humanPlayer = getPlayer(this.state, this.humanPosition);

  for (const player of this.state.players) {
    player.diceValue = Math.floor(Math.random() * DICE_SIDES) + 1;
    player.finalDiceValue = player.diceValue;
    const panel = this.panels.get(player.position)!;
    await panel.dice.playRoll(player.diceValue);
  }

  for (const player of this.state.players) {
    if (player.isHuman) continue;
    if (aiDecideReroll(player, player.personality!)) {
      player.diceValue = Math.floor(Math.random() * DICE_SIDES) + 1;
      player.finalDiceValue = player.diceValue;
      const panel = this.panels.get(player.position)!;
      panel.dice.reset();
      await panel.dice.playRoll(player.diceValue);
    }
  }

  this.statusBar.setMessage('观星 — 点击你的骰子可重投，或点"跳过"继续');
  const panel = this.panels.get(this.humanPosition)!;
  let canReroll = true;

  const skipText = this.add.text(640, 670, '跳过重投 →', {
    fontSize: '18px',
    fontFamily: 'sans-serif',
    color: '#888888',
  }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(20);

  panel.dice['container'].setInteractive({ useHandCursor: true });
  panel.dice['container'].on('pointerdown', async () => {
    if (!canReroll) return;
    canReroll = false;
    humanPlayer.diceValue = Math.floor(Math.random() * DICE_SIDES) + 1;
    humanPlayer.finalDiceValue = humanPlayer.diceValue;
    panel.dice.reset();
    await panel.dice.playRoll(humanPlayer.diceValue);
  });

  await new Promise<void>(resolve => {
    skipText.on('pointerdown', () => resolve());
  });

  skipText.destroy();
  PhaseManager.next(this.state);
  this.runPhase();
}
```

- [ ] **Step 2: Update doFortune to support card usage**

```typescript
private async doFortune(): Promise<void> {
  const humanPlayer = getPlayer(this.state, this.humanPosition);
  this.cardHand.show(humanPlayer.hand.filter(
    c => c.def === 'skylight' || c.def === 'moonshadow' || c.def === 'starshield'
  ));

  this.statusBar.setMessage('运势 — 选择卡牌使用（可多选），或点"确认"跳过');

  const confirmText = this.add.text(640, 670, '确 认', {
    fontSize: '20px',
    fontFamily: 'sans-serif',
    color: '#4ade80',
    backgroundColor: '#1a2a1a',
    padding: { x: 20, y: 6 },
  }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(20);

  await new Promise<void>(resolve => {
    confirmText.on('pointerdown', () => {
      const selected = this.cardHand.getSelected();
      for (const id of selected) {
        const card = humanPlayer.hand.find(c => c.id === id);
        if (!card) continue;
        if (card.def === 'skylight') humanPlayer.finalDiceValue += 1;
        if (card.def === 'moonshadow') {
          // For simplicity, target the highest-threat AI
          // Full target selection UI would be added here
        }
        if (card.def === 'starshield') {
          // Mark player as shielded
        }
        discardFromHand(humanPlayer, id);
      }
      resolve();
    });
  });

  confirmText.destroy();
  this.cardHand.clear();

  // AI fortune card usage
  for (const player of this.state.players) {
    if (player.isHuman) continue;
    const used = aiDecideFortuneCards(this.state, player, player.personality!);
    for (const card of used) {
      if (card.def === 'skylight') player.finalDiceValue += 1;
      discardFromHand(player, card.id);
    }
  }

  PhaseManager.next(this.state);
  this.runPhase();
}
```

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: wire interactive reroll and fortune card usage in GameScene"
```

---

## Phase 9: Playtest & Fix

### Task 19: Resolve type errors, run game, fix integration issues

- [ ] **Step 1: Full TypeScript check**

```bash
npx tsc --noEmit
```

Expected: 0 errors. Fix any that appear by adding missing imports or correcting types.

- [ ] **Step 2: Run dev server**

```bash
npx vite --host 0.0.0.0
```

Expected: Menu screen → click 开始 → game runs through phases → AI makes decisions → combat resolves → game repeats or ends.

- [ ] **Step 3: Fix common integration issues**

Check for:
- `Phaser.Utils.Array.Shuffle` import (add `import Phaser from 'phaser'` at top of GameState.ts)
- Missing `AIController` static method references (ensure correct import path)
- Circular dependencies (use lazy imports if needed)
- Missing scene registration in `main.ts`

- [ ] **Step 4: Commit**

```bash
git commit -m "fix: resolve type errors and integration issues from playtest"
```

---

## Milestones

| Phase | Tasks | Deliverable |
|-------|-------|-------------|
| 1 | 1 | Dev server running, black canvas |
| 2 | 2 | All types and constants compile |
| 3 | 3-6 | Pure game logic complete (no visuals) |
| 4 | 7-9 | AI makes decisions |
| 5 | 10-12 | Dice, cards, panels render |
| 6 | 13 | UI components working |
| 7 | 14-17 | Full scene flow: Menu → Game → Result |
| 8 | 18 | Human can interact: reroll, use cards, choose combat |
| 9 | 19 | Bug fixes, playable prototype |
