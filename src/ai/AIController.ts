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
