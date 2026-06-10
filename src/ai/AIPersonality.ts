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
