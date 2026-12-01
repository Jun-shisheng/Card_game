/* 日月星 • 可在浏览器和 Node 中使用的同屏三人规则。 */
(function (root, build) {
  const engine = build();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  if (root) root.AstralEngine = engine;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const roles = ['sun', 'moon', 'star'];
  const names = { sun: '日', moon: '月', star: '星' };
  const bonus = { sun: [2, 0], moon: [0, 2], star: [1, 1] };
  const formats = {
    standard:{name:'入门星局',win:7,loss:4,gain:2,stealGain:3,blockGain:2},
    classic:{name:'经典星局',win:7,loss:4,gain:1,stealGain:2,blockGain:0}
  };
  const cards = {
    reroll:    { name: '重投', phase: 'observe', description: '用完本轮免费重投后，可花此牌再投一次。被碰动的其他骰子也以落定的朝上面计点。' },
    skylight:  { name: '天光', phase: 'fortune', description: '自己的最终骰面增加 1 点。' },
    moonshadow:{ name: '月影', phase: 'fortune', description: '指定对手的最终骰面减少 1 点，最低为 1。' },
    starshield:{ name: '星盾', phase: 'fortune', description: '阻挡本轮所有针对自己的月影。' },
    splitlight:{ name: '分光', phase: 'strategy', description: '骰面至少为 2 时可用。进攻时把骰面分给攻防，两边至少各 1 点，再加位阶加成。' },
    breakdark: { name: '破暗', phase: 'strategy', description: '本轮可无视黑暗锁选择进攻。' },
    doublestar:{ name: '双星', phase: 'strategy', description: '进攻时将攻值平分，同时攻击两名对手。' },
    purify:    { name: '净化', phase: 'strategy', description: '结算时使任意一名玩家黑暗减少 1 点。' },
    darkflow:  { name: '暗流', phase: 'strategy', description: '结算时将自己的 1 点黑暗转移给指定对手。' },
    shatter:   { name: '碎甲', phase: 'strategy', description: '进攻时使所选对手本轮防御减少 1 点。' },
    gloryseize:{ name: '夺辉', phase: 'strategy', description: '本轮破防时，在通常奖励上额外获得 1 点光辉。' }
  };
  // Uses the original public deck composition from src/game/CardDeck.ts.
  const counts = { reroll:4, skylight:8, moonshadow:8, starshield:4, splitlight:3,
    breakdark:3, doublestar:2, purify:3, darkflow:2, shatter:2, gloryseize:2 };
  const randomSources = new WeakMap();
  function random(state) { return (randomSources.get(state) || Math.random)(); }
  function d6(state) { return 1 + Math.floor(random(state) * 6); }
  function shuffle(state, pile) {
    for (let i = pile.length - 1; i > 0; i--) {
      const j = Math.floor(random(state) * (i + 1));
      [pile[i], pile[j]] = [pile[j], pile[i]];
    }
  }

  function create(rng = Math.random, format = 'standard') {
    if (!Object.hasOwn(formats,format)) throw new RangeError('未知星局规则');
    const players = roles.map(role => ({
      role, light: 0, dark: 0, die: 0, hand: [], tactic: null, tacticTarget: null, observeRerolls: 0
    }));
    const s = { round: 0, phase: 'ready', format, players, deck: [], discard: [], lastHits: [] };
    randomSources.set(s, rng);
    let id = 1;
    for (const [type, count] of Object.entries(counts)) {
      for (let i = 0; i < count; i++) s.deck.push({id: id++, type});
    }
    shuffle(s, s.deck);
    return s;
  }
  function player(s, role) { return s.players.find(p => p.role === role); }
  function others(s, role) { return s.players.filter(p => p.role !== role); }
  function result(s) {
    const rules = formats[s.format];
    const dark = s.players.filter(p => p.dark >= rules.loss).map(p => p.role);
    if (dark.length) return {type:'loss', roles:dark};
    const light = s.players.filter(p => p.light >= rules.win).map(p => p.role);
    if (light.length) return {type:light.length === 1 ? 'win' : 'tie', roles:light};
    return null;
  }
  function startRound(s, {physical = false} = {}) {
    if ((s.phase !== 'ready' && s.phase !== 'resolve') || result(s)) return [];
    s.round++; s.phase = 'observe'; s.lastHits = [];
    for (const p of s.players) {
      p.die = physical ? 0 : d6(s); p.tactic = null; p.tacticTarget = null; p.observeRerolls = 0;
    }
    for (const p of s.players) {
      for (let n = 0; n < 2 && p.hand.length < 5; n++) {
        if (!s.deck.length) {
          s.deck = s.discard; s.discard = []; shuffle(s, s.deck);
        }
        if (s.deck.length) p.hand.push(s.deck.pop());
      }
    }
    return physical ? ['三枚骰子准备入盘。'] : [s.players.map(p => names[p.role] + '掷出 ' + p.die).join('，') + '。'];
  }

  function legalTarget(p, type, target) {
    if (type === 'darkflow' && p.dark === 0) return false;
    if (type === 'moonshadow' || type === 'darkflow') return roles.includes(target) && target !== p.role;
    if (type === 'purify') return roles.includes(target);
    if (type === 'splitlight') return p.die >= 2;
    return true;
  }
  function takeCards(s, plans, phase) {
    const used = [];
    for (const p of s.players) {
      const plan = plans?.[p.role];
      if (!plan || plan.card == null) continue;
      const i = p.hand.findIndex(c => c.id === plan.card);
      if (i < 0) continue;
      const card = p.hand[i];
      if (cards[card.type].phase !== phase || !legalTarget(p,card.type,plan.target)) continue;
      p.hand.splice(i,1); s.discard.push(card);
      used.push({p, type:card.type, target:plan.target});
    }
    return used;
  }
  // The browser supplies the settled upward faces reported by its rigid-body tray.
  // A snapshot may omit dice outside the tray; a thrown die must always be present.
  function validFaces(faces) {
    return !!faces && typeof faces === 'object' && Object.entries(faces).every(([role,value]) =>
      roles.includes(role) && Number.isInteger(value) && value >= 1 && value <= 6);
  }
  function applyOpeningFaces(s, faces) {
    if (s.phase !== 'observe' || !validFaces(faces) || s.players.some(p => p.observeRerolls > 0)) return [];
    const logs = [];
    for (const [role,value] of Object.entries(faces)) {
      player(s,role).die = value;
      logs.push(names[role] + '骰落定为 ' + value + ' 点。');
    }
    return logs;
  }
  function observeOptions(s, role) {
    const p = player(s,role);
    if (s.phase !== 'observe' || !p || s.players.some(seat => seat.die < 1)) return {free:false,extraCardId:null};
    const extra = p.observeRerolls === 1 && p.hand.find(c => c.type === 'reroll');
    return {free:p.observeRerolls === 0, extraCardId:extra ? extra.id : null};
  }
  function settledRerolls(s, rollers, faces) {
    const logs = [];
    for (const p of s.players) {
      const rolling = rollers.includes(p.role);
      const previous = p.die;
      if (faces !== undefined) {
        if (!Object.hasOwn(faces,p.role)) continue;
        p.die = faces[p.role];
      } else if (rolling) {
        p.die = d6(s);
      }
      if (rolling) logs.push(names[p.role] + '重投，骰面 ' + previous + ' → ' + p.die + '。');
      else if (previous !== p.die) logs.push('碰撞翻面，' + names[p.role] + '骰由 ' + previous + ' 变为 ' + p.die + '。');
    }
    return logs;
  }
  function applyReroll(s, role, cardId, faces) {
    const p = player(s,role), options = observeOptions(s,role);
    if (!p || s.phase !== 'observe') return [];
    if (faces !== undefined && (!validFaces(faces) || !Object.hasOwn(faces,role))) return [];
    if (cardId == null) {
      if (!options.free) return [];
    } else {
      if (p.observeRerolls !== 1) return [];
      const index = p.hand.findIndex(c => c.id === cardId && c.type === 'reroll');
      if (index < 0) return [];
      s.discard.push(...p.hand.splice(index,1));
    }
    p.observeRerolls++;
    return settledRerolls(s,[role],faces);
  }
  function endObserve(s) {
    if (s.phase !== 'observe' || s.players.some(p => p.die < 1)) return [];
    s.phase = 'fortune';
    return ['观星结束，桌面骰值为' + s.players.map(p => names[p.role] + ' ' + p.die).join('、') + '。'];
  }
  // Retained for the original simultaneous card-only, independent D6 benchmark.
  function resolveObserve(s, plans, faces) {
    if (s.phase !== 'observe') return [];
    if (faces !== undefined) {
      const rollers = s.players.filter(p => p.hand.some(c => c.type === 'reroll' && c.id === plans?.[p.role]?.card));
      if (rollers.length && (!validFaces(faces) || rollers.some(p => !Object.hasOwn(faces,p.role)))) return [];
    }
    const rollers = takeCards(s,plans,'observe').map(c => c.p.role);
    const logs = rollers.length ? settledRerolls(s,rollers,faces) : [];
    s.phase = 'fortune';
    return logs.length ? logs : ['无人重投，保留各自的骰面。'];
  }
  function resolveFortune(s, plans) {
    if (s.phase !== 'fortune') return [];
    const used = takeCards(s,plans,'fortune');
    const shields = new Set(used.filter(c => c.type === 'starshield').map(c => c.p.role));
    const modifiers = {sun:0, moon:0, star:0};
    for (const c of used) {
      if (c.type === 'skylight') modifiers[c.p.role]++;
      if (c.type === 'moonshadow' && !shields.has(c.target)) modifiers[c.target]--;
    }
    for (const p of s.players) p.die = Math.max(1,p.die + modifiers[p.role]);
    s.phase = 'strategy';
    return ['运势揭晓，最终骰面为' + s.players.map(p => names[p.role] + ' ' + p.die).join('、') + '。'];
  }
  function resolveStrategy(s, plans) {
    if (s.phase !== 'strategy') return [];
    const used = takeCards(s,plans,'strategy');
    for (const c of used) { c.p.tactic = c.type; c.p.tacticTarget = c.target || null; }
    s.phase = 'combat';
    return [used.length ? used.length + ' 张天弈牌已暗置，攻防揭晓时生效。' : '无人暗置天弈牌。'];
  }

  function combatOptions(s, role) {
    const p = player(s,role);
    return {
      canAttack:p.dark < 2 || p.tactic === 'breakdark',
      attack:p.die + bonus[role][0], defend:p.die + bonus[role][1],
      split:p.tactic === 'splitlight' && p.die >= 2, double:p.tactic === 'doublestar'
    };
  }
  function combatChoice(s, p, plan) {
    const options = combatOptions(s,p.role);
    if (plan.action !== 'attack' || !options.canAttack ||
        (p.tactic !== 'doublestar' && (!roles.includes(plan.target) || plan.target === p.role))) {
      return {defense:options.defend, attacks:[]};
    }
    let attack = options.attack, defense = 0;
    if (options.split) {
      const share = Number.isInteger(plan.split) ? plan.split : Math.floor(p.die / 2);
      const split = Math.max(1,Math.min(p.die-1,share));
      attack = split + bonus[p.role][0]; defense = p.die-split + bonus[p.role][1];
    }
    const targets = p.tactic === 'doublestar' ? others(s,p.role).map(t => t.role) : [plan.target];
    return {defense, attacks:targets.map(target => ({p,target,value:attack/targets.length}))};
  }
  function resolveCombat(s, plans) {
    if (s.phase !== 'combat') return [];
    const rules = formats[s.format];
    const logs = [], attacks = [], defenses = {};
    const dark = {sun:0,moon:0,star:0}, light = {sun:0,moon:0,star:0};
    for (const p of s.players) {
      const choice = combatChoice(s,p,plans?.[p.role] || {});
      defenses[p.role] = choice.defense; attacks.push(...choice.attacks);
      if (p.tactic) logs.push(names[p.role] + '揭开「' + cards[p.tactic].name + '」。');
      if (!choice.attacks.length) logs.push(names[p.role] + '选择防御，防值 ' + choice.defense + '。');
      if (p.tactic === 'splitlight' && choice.attacks.length) logs.push(names[p.role] + '分光，保留 ' + choice.defense + ' 点防御。');
      if (p.tactic === 'purify') {
        dark[p.tacticTarget]--;
        logs.push('净化作用于' + names[p.tacticTarget] + '，本轮结算黑暗 −1。');
      }
      if (p.tactic === 'darkflow' && p.dark > 0) {
        dark[p.role]--; dark[p.tacticTarget]++;
        logs.push(names[p.role] + '将 1 点黑暗转移给' + names[p.tacticTarget] + '。');
      }
    }
    for (const a of attacks) {
      if (a.p.tactic === 'shatter') {
        defenses[a.target] = Math.max(0,defenses[a.target]-1);
        logs.push('碎甲命中' + names[a.target] + '，余防降至 ' + defenses[a.target] + '。');
      }
    }
    if (!attacks.length) {
      for (const p of s.players) dark[p.role]++;
      logs.push('星辰沉寂。三人全防，全员黑暗加 1。');
    }
    // The original resolver uses ascending attack, then seat order for equal attacks.
    attacks.sort((a,b) => a.value-b.value || roles.indexOf(a.p.role)-roles.indexOf(b.p.role));
    for (const a of attacks) {
      const block = defenses[a.target], broke = a.value > block;
      defenses[a.target] = Math.max(0,block-a.value);
      s.lastHits.push({attacker:a.p.role,target:a.target,broke,attack:a.value,defense:block});
      const prefix = names[a.p.role] + '攻' + names[a.target] + '，攻 ' + a.value + ' / 余防 ' + block + '。';
      if (broke) {
        const gain = a.p.tactic === 'gloryseize' ? rules.stealGain : rules.gain;
        light[a.p.role] += gain; dark[a.target]++;
        logs.push(prefix + '破防，' + names[a.p.role] + '光辉 +' + gain + '，' + names[a.target] + '黑暗 +1。');
      } else {
        dark[a.p.role]++;
        light[a.target] += rules.blockGain;
        logs.push(prefix + '未破防，' + names[a.p.role] + '黑暗 +1。' +
          (rules.blockGain ? names[a.target] + '成功格挡，光辉 +' + rules.blockGain + '。' : ''));
      }
    }
    for (const p of s.players) {
      p.light = Math.min(rules.win,p.light + light[p.role]);
      p.dark = Math.max(0,Math.min(rules.loss,p.dark + dark[p.role]));
    }
    s.phase = 'resolve';
    return logs;
  }

  function ai(s, role, phase) {
    const p = player(s,role), enemies = others(s,role);
    const rules = formats[s.format];
    const danger = other => other.light * 4/rules.win + other.die/6 + (1-other.dark/rules.loss)*2
      + (other.role === 'sun' && other.light > 3 ? 1 : 0);
    const safe = enemies.filter(other => other.dark < rules.loss-1);
    const target = (safe.length ? safe : enemies).slice().sort((a,b) => danger(b)-danger(a))[0];
    const plan = {card:null, target:target.role, action:'defend'};
    if (phase === 'combat') {
      const options = combatOptions(s,role);
      const chance = (role === 'moon' ? 0.35 : 0.60) + (p.die >= 5 ? 0.15 : 0);
      if (options.canAttack && safe.length && random(s) < chance) plan.action = 'attack';
      if (options.split) plan.split = Math.max(1,Math.floor(p.die/2));
      return plan;
    }
    const candidates = p.hand.filter(c => cards[c.type].phase === phase);
    for (const c of candidates) {
      let use = false;
      switch (c.type) {
        case 'reroll': use = p.die <= 2 || (p.die === 3 && random(s)<0.2); break;
        case 'skylight': use = p.die < 5; break;
        case 'moonshadow': use = target.die >= 4; break;
        case 'starshield': use = p.die >= 4; break;
        case 'splitlight': use = p.die >= 4 && p.dark < 2; break;
        case 'breakdark': use = p.dark >= 2; break;
        case 'doublestar': use = p.die >= 4 && p.dark < 2 && safe.length === 2; break;
        case 'purify': use = p.dark > 0; if (use) plan.target = role; break;
        case 'darkflow': use = p.dark > 0 && target.dark < rules.loss-1; break;
        case 'shatter': case 'gloryseize': use = p.die >= 4 && p.dark < 2; break;
      }
      if (use) {plan.card = c.id; break;}
    }
    return plan;
  }
  return {roles,cards,formats,create,startRound,applyOpeningFaces,observeOptions,applyReroll,endObserve,
    resolveObserve,resolveFortune,resolveStrategy,resolveCombat,
    combatOptions,result,ai};
});
