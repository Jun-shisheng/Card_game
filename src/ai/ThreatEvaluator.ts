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
