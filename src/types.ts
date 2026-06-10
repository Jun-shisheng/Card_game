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
