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
