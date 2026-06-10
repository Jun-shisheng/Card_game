import { CardDef, CardType } from './types';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const WIN_RADIANCE = 7;
export const MAX_DARKNESS = 4;
export const DARKNESS_LOCK = 2;
export const HAND_LIMIT = 5;
export const DRAW_PER_TURN = 2;
export const DICE_SIDES = 6;

export const POSITION_BONUS: Record<string, { attack: number; defend: number }> = {
  sun: { attack: 2, defend: 0 },
  moon: { attack: 0, defend: 2 },
  star: { attack: 1, defend: 1 },
};

export const POSITION_NAMES: Record<string, string> = {
  sun: '日',
  moon: '月',
  star: '星',
};

export const PHASE_NAMES: Record<string, string> = {
  observe: '观星',
  fortune: '运势',
  strategy: '天弈',
  combat: '攻防',
  resolve: '结算',
};

export const CARD_DEFS: Record<CardType, CardDef> = {
  reroll:        { type: 'reroll',     name: '重投', phase: 'observe',  effectTiming: 'immediate',     description: '自己骰子重新投一次' },
  skylight:      { type: 'skylight',   name: '天光', phase: 'fortune',  effectTiming: 'fortune_end',   description: '自己骰面+1' },
  moonshadow:    { type: 'moonshadow', name: '月影', phase: 'fortune',  effectTiming: 'fortune_end',   description: '指定一名玩家骰面-1' },
  starshield:    { type: 'starshield', name: '星盾', phase: 'fortune',  effectTiming: 'fortune_end',   description: '本回合免疫他人骰面修改' },
  splitlight:    { type: 'splitlight', name: '分光', phase: 'strategy', effectTiming: 'combat_phase',  description: '骰面拆分为攻+防' },
  breakdark:     { type: 'breakdark',  name: '破暗', phase: 'strategy', effectTiming: 'combat_phase',  description: '无视黑暗锁，本回合可选进攻' },
  doublestar:    { type: 'doublestar', name: '双星', phase: 'strategy', effectTiming: 'combat_phase',  description: '同时攻击两个目标' },
  purify:        { type: 'purify',     name: '净化', phase: 'strategy', effectTiming: 'resolve_phase', description: '指定一名玩家黑暗值-1' },
  darkflow:      { type: 'darkflow',   name: '暗流', phase: 'strategy', effectTiming: 'resolve_phase', description: '转移1点黑暗给另一人' },
  shatter:       { type: 'shatter',    name: '碎甲', phase: 'strategy', effectTiming: 'resolve_phase', description: '攻击目标防御值-1' },
  gloryseize:    { type: 'gloryseize', name: '夺辉', phase: 'strategy', effectTiming: 'resolve_phase', description: '本回合破防时光辉+2' },
};
