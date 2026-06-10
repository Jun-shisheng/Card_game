import Phaser from 'phaser';
import { GameStateData, Position, PhaseName, CardInstance } from '../types';
import { createInitialState, getPlayer, drawCards, discardFromHand, checkWin, checkLoss } from '../game/GameState';
import { buildDeck } from '../game/CardDeck';
import { PhaseManager } from '../game/PhaseManager';
import { resolveCombat, computeAttackValue, computeDefendValue } from '../game/CombatResolver';
import { aiDecideCombat, aiDecideFortuneCards, aiDecideStrategyCards, aiDecideReroll } from '../ai/AIController';
import { randomPersonality } from '../ai/AIPersonality';
import { PlayerPanel } from '../objects/PlayerPanel';
import { PhaseIndicator } from '../ui/PhaseIndicator';
import { StatusBar } from '../ui/StatusBar';
import { CardHand } from '../ui/CardHand';
import { ActionPrompt } from '../ui/ActionPrompt';
import { DICE_SIDES, DRAW_PER_TURN } from '../constants';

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

    for (const player of this.state.players) {
      if (!player.isHuman) {
        player.personality = randomPersonality();
      }
    }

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

  private async doFortune(): Promise<void> {
    const humanPlayer = getPlayer(this.state, this.humanPosition);
    this.cardHand.show(humanPlayer.hand.filter(
      c => c.def === 'skylight' || c.def === 'moonshadow' || c.def === 'starshield',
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
            humanPlayer.finalDiceValue += 0;
          }
          if (card.def === 'starshield') {
            humanPlayer.finalDiceValue += 0;
          }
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
    const humanPlayer = getPlayer(this.state, this.humanPosition);

    this.statusBar.setMessage('攻防 — 选择行动');

    this.actionPrompt.show((choice) => {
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
    const results = resolveCombat(this.state);

    for (const panel of this.panels.values()) {
      const player = getPlayer(this.state, panel.position);
      panel.update(player);
    }

    const winResult = checkWin(this.state);
    const lossResult = checkLoss(this.state);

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
}
