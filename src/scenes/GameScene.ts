import Phaser from 'phaser';
import { GameStateData, Position } from '../types';
import { createInitialState, getPlayer, drawCards, discardFromHand, checkWin, checkLoss } from '../game/GameState';
import { buildDeck } from '../game/CardDeck';
import { PhaseManager } from '../game/PhaseManager';
import { resolveCombat, computeAttackValue, computeDefendValue } from '../game/CombatResolver';
import { aiDecideCombat, aiDecideFortuneCards, aiDecideStrategyCards, aiDecideReroll } from '../ai/AIController';
import { randomPersonality } from '../ai/AIPersonality';
import { PlayerPanel } from '../objects/PlayerPanel';
import { OpponentChipPanel } from '../ui/OpponentChipPanel';
import { PlayerUIView } from '../ui/PlayerUIView';
import { PhaseIndicator } from '../ui/PhaseIndicator';
import { StatusBar } from '../ui/StatusBar';
import { CardHand } from '../ui/CardHand';
import { ActionPrompt } from '../ui/ActionPrompt';
import { DRAW_PER_TURN } from '../constants';
import { TavernTable } from '../objects/TavernTable';
import { DiceArena } from '../objects/DiceArena';
import { JuiceEffects } from '../vfx/JuiceEffects';
import { PALETTE, PHASE_GLOW } from '../theme/palette';
import { setHumanPosition, TAVERN } from '../theme/tavernLayout';
const FONT = '"Noto Sans SC", sans-serif';

export class GameScene extends Phaser.Scene {
  private state!: GameStateData;
  private phaseIndicator!: PhaseIndicator;
  private statusBar!: StatusBar;
  private cardHand!: CardHand;
  private actionPrompt!: ActionPrompt;
  private panels!: Map<Position, PlayerUIView>;
  private humanPosition!: Position;
  private tavern?: TavernTable;
  private diceArena!: DiceArena;

  private juice!: JuiceEffects;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PALETTE.ink);

    const positions: Position[] = ['sun', 'moon', 'star'];
    this.humanPosition = 'sun';
    setHumanPosition(this.humanPosition);

    this.tavern = new TavernTable(this);
    this.diceArena = new DiceArena(this);
    this.juice = new JuiceEffects(this);
    const aiPositions = positions.filter(p => p !== this.humanPosition) as [Position, Position];

    const deck = buildDeck();
    this.state = createInitialState(this.humanPosition, aiPositions, deck);

    for (const player of this.state.players) {
      if (!player.isHuman) {
        player.personality = randomPersonality();
      }
    }

    this.phaseIndicator = new PhaseIndicator(this);
    this.statusBar = new StatusBar(this);
    this.cardHand = new CardHand(this);
    this.actionPrompt = new ActionPrompt(this);

    this.panels = new Map();
    for (const pos of positions) {
      const player = getPlayer(this.state, pos);
      if (this.humanPosition === 'sun') {
        this.panels.set(
          pos,
          new OpponentChipPanel(this, pos, player, { isHuman: pos === this.humanPosition }),
        );
      } else {
        this.panels.set(pos, new PlayerPanel(this, pos, player));
      }
    }

    for (const player of this.state.players) {
      drawCards(this.state, player, DRAW_PER_TURN);
    }

    this.input.keyboard?.on('keydown-F8', () => {
      void this.runRerollAllTest();
    });

    this.runPhase();
  }

  /** 开发 F8：三骰依次全部重投（不消耗重投牌） */
  private async runRerollAllTest(): Promise<void> {
    this.statusBar.setMessage('测试 — 三骰再次入场投掷...');
    const positions = this.state.players.map(p => p.position);
    const results = await this.diceArena.rerollAllDevInTray(positions);
    this.applyDiceResults(results);
    this.statusBar.setMessage(
      `再次投掷 — 日${getPlayer(this.state, 'sun').finalDiceValue} 月${getPlayer(this.state, 'moon').finalDiceValue} 星${getPlayer(this.state, 'star').finalDiceValue}`,
    );
  }

  private applyDiceResults(results: { position: Position; value: number }[]): void {
    for (const r of results) {
      const player = getPlayer(this.state, r.position);
      player.diceValue = r.value;
      player.finalDiceValue = r.value;
      this.panels.get(r.position)!.update(player, false);
    }
  }

  private async runPhase(): Promise<void> {
    const phase = this.state.currentPhase;
    this.phaseIndicator.setPhase(phase, this.state.round);
    this.juice.phasePulse(PHASE_GLOW[phase] ?? PALETTE.gold);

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

    const results = await this.diceArena.rollInTray(
      this.state.players.map(p => p.position),
    );
    for (const r of results) {
      const player = getPlayer(this.state, r.position);
      player.diceValue = r.value;
      player.finalDiceValue = r.value;
    }
    this.diceArena.highlight(this.humanPosition);

    for (const player of this.state.players) {
      this.panels.get(player.position)!.update(player, false);
    }
    await this.delay(400);

    for (const player of this.state.players) {
      if (player.isHuman) continue;
      const hasRerollCard = player.hand.some(c => c.def === 'reroll');
      if (hasRerollCard && aiDecideReroll(player, player.personality!)) {
        const card = player.hand.find(c => c.def === 'reroll')!;
        discardFromHand(player, card.id);
        const updates = await this.diceArena.rerollOne(player.position);
        this.applyDiceResults(updates);
      }
    }

    const hasReroll = humanPlayer.hand.some(c => c.def === 'reroll');

    if (!hasReroll) {
      this.statusBar.setMessage('观星 — 无重投牌，自动跳过');
      this.time.delayedCall(800, () => {
        PhaseManager.next(this.state);
        this.runPhase();
      });
      return;
    }

    this.statusBar.setMessage('观星 — 点击你的骰子使用重投，或点"跳过"');
    const panel = this.panels.get(this.humanPosition)!;
    let canReroll = true;

    const skipText = this.makeButton(TAVERN.actionBar.x + 120, TAVERN.actionBar.y, '跳过重投', 0x333333, () => {});

    const rerollBtn = this.makeButton(TAVERN.actionBar.x - 120, TAVERN.actionBar.y, '重投骰子', 0x4a3020, () => {});
    rerollBtn.on('pointerdown', async () => {
      if (!canReroll) return;
      canReroll = false;
      rerollBtn.destroy();
      skipText.destroy();
      const card = humanPlayer.hand.find(c => c.def === 'reroll')!;
      discardFromHand(humanPlayer, card.id);
      const updates = await this.diceArena.rerollOne(this.humanPosition);
      this.applyDiceResults(updates);
      this.diceArena.highlight(this.humanPosition);
      panel.update(humanPlayer, false);
      PhaseManager.next(this.state);
      this.runPhase();
    });

    await new Promise<void>(resolve => {
      skipText.on('pointerdown', () => resolve());
    });

    skipText.destroy();
    rerollBtn.destroy();
    PhaseManager.next(this.state);
    this.runPhase();
  }

  private async doFortune(): Promise<void> {
    const humanPlayer = getPlayer(this.state, this.humanPosition);
    this.cardHand.show(humanPlayer.hand.filter(
      c => c.def === 'skylight' || c.def === 'moonshadow' || c.def === 'starshield',
    ));

    this.statusBar.setMessage('运势 — 选择卡牌使用（可多选），或点"确认"跳过');

    const confirmText = this.actionButton('确认 →', 0x1a3a1a);

    await new Promise<void>(resolve => {
      confirmText.on('pointerdown', () => {
        const selected = this.cardHand.getSelected();
        for (const id of selected) {
          const card = humanPlayer.hand.find(c => c.id === id);
          if (!card) continue;
          if (card.def === 'skylight') humanPlayer.finalDiceValue += 1;
          discardFromHand(humanPlayer, id);
        }
        resolve();
      });
    });

    confirmText.destroy();
    this.cardHand.clear();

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

  private async doStrategy(): Promise<void> {
    this.statusBar.setMessage('天弈 — 布置战术...');
    const humanPlayer = getPlayer(this.state, this.humanPosition);
    this.cardHand.show(humanPlayer.hand.filter(
      c =>
        c.def === 'splitlight' ||
        c.def === 'breakdark' ||
        c.def === 'doublestar' ||
        c.def === 'purify' ||
        c.def === 'darkflow' ||
        c.def === 'shatter' ||
        c.def === 'gloryseize',
    ));

    const confirmText = this.actionButton('确认 →', 0x1a3a1a);

    await new Promise<void>(resolve => {
      confirmText.on('pointerdown', () => {
        const selected = this.cardHand.getSelected();
        for (const id of selected) {
          discardFromHand(humanPlayer, id);
        }
        resolve();
      });
    });

    confirmText.destroy();
    this.cardHand.clear();

    for (const player of this.state.players) {
      if (player.isHuman) continue;
      const used = aiDecideStrategyCards(this.state, player, player.personality!);
      for (const card of used) {
        discardFromHand(player, card.id);
      }
    }

    PhaseManager.next(this.state);
    this.runPhase();
  }

  private async doCombat(): Promise<void> {
    this.statusBar.setMessage('攻防 — 选择行动');

    this.actionPrompt.show((choice) => {
      const humanPlayer = getPlayer(this.state, this.humanPosition);
      humanPlayer.combatChoice = choice;
      humanPlayer.attackValue = choice.action === 'attack' ? computeAttackValue(humanPlayer) : 0;
      humanPlayer.defendValue = choice.action === 'defend' ? computeDefendValue(humanPlayer) : 0;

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
    resolveCombat(this.state);
    this.juice.shake(0.01, 320);

    for (const panel of this.panels.values()) {
      const player = getPlayer(this.state, panel.position);
      panel.update(player, true);
    }

    const winResult = checkWin(this.state);
    const lossResult = checkLoss(this.state);

    if (winResult) {
      this.juice.flash(PALETTE.radianceBright, 0.3, 400);
    } else if (lossResult) {
      this.juice.flash(PALETTE.shadow, 0.4, 500);
    }

    this.time.delayedCall(2000, () => {
      if (winResult) {
        this.scene.start('ResultScene', { winner: winResult.winner, humanWin: winResult.winner === this.humanPosition });
      } else if (lossResult) {
        this.scene.start('ResultScene', { loser: lossResult.loser, humanWin: false });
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

  private actionButton(label: string, bgColor: number): Phaser.GameObjects.Text {
    return this.makeButton(TAVERN.actionBar.x, TAVERN.actionBar.y, label, bgColor, () => {});
  }

  private makeButton(
    x: number,
    y: number,
    label: string,
    bgColor: number,
    _onClick: () => void,
  ): Phaser.GameObjects.Text {
    const btn = this.add.text(x, y, label, {
      fontSize: '22px',
      fontFamily: FONT,
      color: '#e8ddd0',
      backgroundColor: `#${bgColor.toString(16).padStart(6, '0')}`,
      padding: { x: 28, y: 10 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(55);

    btn.on('pointerover', () => {
      btn.setColor('#4ade80');
      this.juice.pop(btn, 1.05, -3);
    });
    btn.on('pointerout', () => {
      btn.setColor('#e8ddd0');
      this.tweens.add({ targets: btn, scaleX: 1, scaleY: 1, y, duration: 120 });
    });
    return btn;
  }

  shutdown(): void {
    this.diceArena?.destroy();
    this.tavern?.destroy();
  }

  private delay(ms: number): Promise<void> {
    return new Promise(r => this.time.delayedCall(ms, r));
  }
}
