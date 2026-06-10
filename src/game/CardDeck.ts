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
