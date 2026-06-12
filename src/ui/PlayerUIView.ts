import { PlayerState, Position } from '../types';

export interface PlayerUIView {
  position: Position;
  update(player: PlayerState, animate?: boolean): void;
}
