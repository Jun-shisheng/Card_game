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

export function computeCombatResults(state: GameStateData): CombatResult[] {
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

  return results;
}

export function resolveCombat(state: GameStateData): CombatResult[] {
  const results = computeCombatResults(state);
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
