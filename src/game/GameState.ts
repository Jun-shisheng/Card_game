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
      state.deck = shuffle([...state.discard]);
      state.discard = [];
    }
    const card = state.deck.pop();
    if (card && player.hand.length < HAND_LIMIT) {
      player.hand.push(card);
    }
  }
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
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
