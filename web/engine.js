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
  const characters = {
    fool:{name:'愚者', ability:'踏空', description:'黑暗低于 2 时可用。承诺单攻一席；若只有你进攻且被挡，免去这次失手的 1 黑暗。守方照常获得格挡奖励。'},
    temperance:{name:'节制', ability:'持衡', description:'有效点为 1、2、3 时可暗置。选择防守时，自己的防值额外 +2。若进攻，本领落空。'},
    magician:{name:'魔术师', ability:'翻面', description:'运势结算后，有效点为 1、2、3 时，战斗用点分别改为 6、5、4，再加位阶加成。仍受黑暗锁限制。'}
  };
  const cards = {
    reroll:    { name: '重投', phase: 'observe', description: '用完本轮免费重投后，可花此牌再投一次。被碰动的其他骰子也以落定的朝上面计点。' },
    skylight:  { name: '天光', phase: 'fortune', description: '自己的最终骰面增加 1 点。' },
    moonshadow:{ name: '月影', phase: 'fortune', target:'opponent', description: '指定对手的最终骰面减少 1 点，最低为 1。' },
    starshield:{ name: '星盾', phase: 'fortune', description: '挡下本轮所有针对自己的「月影」和「蚀峰」。' },
    orbit:     { name: '星轨', phase: 'fortune', description: '将自己的原始骰点向 4 移动至多 2 点，再叠加其他运势修正。' },
    wane:      { name: '蚀峰', phase: 'fortune', target:'opponent', description: '指定一名对手。若其原始骰点为 5 或 6，本轮有效点数 −2。「星盾」可以挡下。' },
    splitlight:{ name: '分光', phase: 'strategy', description: '骰面至少为 2 时可用。进攻时把骰面分给攻防，两边至少各 1 点，再加位阶加成。' },
    breakdark: { name: '破暗', phase: 'strategy', description: '本轮可无视黑暗锁选择进攻。' },
    doublestar:{ name: '双星', phase: 'strategy', description: '进攻时攻击所有在场对手，攻值均分。只剩一名对手时，使用完整攻值。' },
    purify:    { name: '净化', phase: 'strategy', description: '本轮结算时，自己的黑暗减少 1 点。' },
    darkflow:  { name: '暗流', phase: 'strategy', target:'opponent', description: '结算时将自己的 1 点黑暗转移给指定对手。' },
    shatter:   { name: '碎甲', phase: 'strategy', description: '进攻时使所选对手本轮防御减少 1 点。' },
    gloryseize:{ name: '夺辉', phase: 'strategy', description: '本轮破防时，在通常奖励上额外获得 1 点光辉。' },
    allin:     { name: '孤注', phase: 'strategy', description: '本轮进攻 +2。若被格挡，自己在失手惩罚之外再加 1 黑暗。' },
    thorn:     { name: '棘冠', phase: 'strategy', description: '选择防守时，第一次成功格挡使该攻击者额外增加 1 黑暗。' },
    levy:      { name: '截辉', phase: 'strategy', description: '破防时，若对手开战前光辉高于自己，使其失去 1 光辉。自己的破防奖励照常结算。' },
    echo:      { name: '回响', phase: 'strategy', description: '选择防守并受到至少一次进攻，若结算后仍在场，补 1 张牌。手牌上限为 5。' }
  };
  // Keep the original 41 copies and add two of each expansion card.
  const counts = { reroll:4, skylight:8, moonshadow:8, starshield:4, splitlight:3,
    breakdark:3, doublestar:2, purify:3, darkflow:2, shatter:2, gloryseize:2,
    orbit:2, wane:2, allin:2, thorn:2, levy:2, echo:2 };
  const randomSources = new WeakMap();
  function random(state) { return (randomSources.get(state) || Math.random)(); }
  function d6(state) { return 1 + Math.floor(random(state) * 6); }
  function shuffle(state, pile) {
    for (let i = pile.length - 1; i > 0; i--) {
      const j = Math.floor(random(state) * (i + 1));
      [pile[i], pile[j]] = [pile[j], pile[i]];
    }
  }

  function create(rng = Math.random, format = 'standard', lineup = null) {
    if (!Object.hasOwn(formats,format)) throw new RangeError('未知星局规则');
    if (lineup != null) {
      const ids = roles.map(role => lineup[role]);
      if (ids.some(id => !Object.hasOwn(characters,id)) || new Set(ids).size !== roles.length)
        throw new RangeError('三席须各配一名不同的人物。');
    }
    const players = roles.map(role => ({
      role, light: 0, dark: 0, die: 0, hand: [], tactic: null, tacticTarget: null, observeRerolls: 0,
      ...(lineup == null ? {} : {character:lineup[role], abilityUsed:false, abilityActive:false, abilityTarget:null, roundStartDark:0})
    }));
    const s = { round: 0, phase: 'ready', format, players, deck: [], discard: [], lastHits: [], scoreChanges: {}, abilityOutcomes: [], eliminatedThisRound: [], fortuneReveals: [] };
    randomSources.set(s, rng);
    let id = 1;
    for (const [type, count] of Object.entries(counts)) {
      for (let i = 0; i < count; i++) s.deck.push({id: id++, type});
    }
    shuffle(s, s.deck);
    return s;
  }
  function player(s, role) { return s.players.find(p => p.role === role); }
  function activePlayers(s) {
    const limit = (formats[s.format] || formats.standard).loss;
    return s.players.filter(p => p.dark < limit);
  }
  function activeRoles(s) { return activePlayers(s).map(p => p.role); }
  function others(s, role) { return activePlayers(s).filter(p => p.role !== role); }
  function result(s) {
    const rules = formats[s.format];
    const living = activePlayers(s);
    if (living.length === 0) return {type:'loss', roles:s.players.map(p => p.role)};
    if (living.length === 1) return {type:'win', roles:[living[0].role]};
    const light = living.filter(p => p.light >= rules.win).map(p => p.role);
    if (light.length) return {type:light.length === 1 ? 'win' : 'tie', roles:light};
    return null;
  }
  function drawCards(s, p, count) {
    const initial = p.hand.length;
    for (let n = 0; n < count && p.hand.length < 5; n++) {
      if (!s.deck.length) {
        s.deck = s.discard; s.discard = []; shuffle(s, s.deck);
      }
      if (!s.deck.length) break;
      p.hand.push(s.deck.pop());
    }
    return p.hand.length - initial;
  }
  function startRound(s, {physical = false} = {}) {
    if ((s.phase !== 'ready' && s.phase !== 'resolve') || result(s)) return [];
    s.round++; s.phase = 'observe'; s.lastHits = []; s.scoreChanges = {}; s.abilityOutcomes = []; s.eliminatedThisRound = [];
    s.fortuneReveals = [];
    const living = activePlayers(s);
    for (const p of s.players) {
      p.die = physical || !living.includes(p) ? 0 : d6(s); p.tactic = null; p.tacticTarget = null; p.observeRerolls = 0;
      if (p.character) { p.abilityActive = false; p.abilityTarget = null; p.roundStartDark = p.dark; }
    }
    for (const p of living) drawCards(s,p,2);
    return physical ? [(living.length === 3 ? '三' : '两')+'枚骰子准备入盘。'] : [living.map(p => names[p.role] + '掷出 ' + p.die).join('，') + '。'];
  }

  function legalTarget(s, p, type, target) {
    if (type === 'darkflow' && p.dark === 0) return false;
    if (cards[type].target === 'opponent') return others(s,p.role).some(q => q.role === target);
    if (type === 'purify') return target == null || target === p.role;
    if (type === 'splitlight') return p.die >= 2;
    return true;
  }
  function takeCards(s, plans, phase) {
    const used = [];
    for (const p of activePlayers(s)) {
      const plan = plans?.[p.role];
      if (!plan || plan.card == null) continue;
      const i = p.hand.findIndex(c => c.id === plan.card);
      if (i < 0) continue;
      const card = p.hand[i];
      if (cards[card.type].phase !== phase || !legalTarget(s,p,card.type,plan.target)) continue;
      p.hand.splice(i,1); s.discard.push(card);
      const target = cards[card.type].target === 'opponent' ? plan.target : card.type === 'purify' ? p.role : null;
      used.push({p, type:card.type, target});
    }
    return used;
  }
  // The browser supplies the settled upward faces reported by its rigid-body tray.
  // A snapshot may omit dice outside the tray; a thrown die must always be present.
  function validFaces(s, faces) {
    return !!faces && typeof faces === 'object' && Object.entries(faces).every(([role,value]) =>
      activeRoles(s).includes(role) && Number.isInteger(value) && value >= 1 && value <= 6);
  }
  function applyOpeningFaces(s, faces) {
    if (s.phase !== 'observe' || !validFaces(s,faces) || activePlayers(s).some(p => p.observeRerolls > 0)) return [];
    const logs = [];
    for (const [role,value] of Object.entries(faces)) {
      player(s,role).die = value;
      logs.push(names[role] + '骰落定为 ' + value + ' 点。');
    }
    return logs;
  }
  function observeOptions(s, role) {
    const p = player(s,role);
    if (s.phase !== 'observe' || !activeRoles(s).includes(role) || activePlayers(s).some(seat => seat.die < 1)) return {free:false,extraCardId:null};
    const extra = p.observeRerolls === 1 && p.hand.find(c => c.type === 'reroll');
    return {free:p.observeRerolls === 0, extraCardId:extra ? extra.id : null};
  }
  function settledRerolls(s, rollers, faces) {
    const logs = [];
    for (const p of activePlayers(s)) {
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
    if (faces !== undefined && (!validFaces(s,faces) || !Object.hasOwn(faces,role))) return [];
    if (cardId == null) {
      if (!options.free) return [];
    } else {
      if (options.extraCardId == null) return [];
      const index = p.hand.findIndex(c => c.id === cardId && c.type === 'reroll');
      if (index < 0) return [];
      s.discard.push(...p.hand.splice(index,1));
    }
    p.observeRerolls++;
    return settledRerolls(s,[role],faces);
  }
  function endObserve(s) {
    if (s.phase !== 'observe' || activePlayers(s).some(p => p.die < 1)) return [];
    s.phase = 'fortune';
    return ['观星结束，桌面骰值为' + activePlayers(s).map(p => names[p.role] + ' ' + p.die).join('、') + '。'];
  }
  // Retained for the original simultaneous card-only, independent D6 benchmark.
  function resolveObserve(s, plans, faces) {
    if (s.phase !== 'observe') return [];
    if (faces !== undefined) {
      const rollers = activePlayers(s).filter(p => p.hand.some(c => c.type === 'reroll' && c.id === plans?.[p.role]?.card));
      if (rollers.length && (!validFaces(s,faces) || rollers.some(p => !Object.hasOwn(faces,p.role)))) return [];
    }
    const rollers = takeCards(s,plans,'observe').map(c => c.p.role);
    const logs = rollers.length ? settledRerolls(s,rollers,faces) : [];
    s.phase = 'fortune';
    return logs.length ? logs : ['无人重投，保留各自的骰面。'];
  }
  function resolveFortune(s, plans) {
    if (s.phase !== 'fortune') return [];
    const used = takeCards(s,plans,'fortune');
    s.fortuneReveals = used.map(c => ({role:c.p.role,type:c.type,target:c.target ?? c.p.role}));
    const shields = new Set(used.filter(c => c.type === 'starshield').map(c => c.p.role));
    const modifiers = {sun:0, moon:0, star:0};
    const blocked = [], logs = [];
    for (const c of used) {
      if (c.type === 'skylight') modifiers[c.p.role]++;
      if (c.type === 'orbit') {
        const shift = Math.max(-2,Math.min(2,4-c.p.die));
        modifiers[c.p.role] += shift;
        logs.push(names[c.p.role]+'位用「星轨」将自己的 '+c.p.die+' 点向 4 调整为 '+(c.p.die+shift)+' 点。');
      }
      if (c.type === 'moonshadow' || c.type === 'wane') {
        const victim = player(s,c.target);
        if (c.type === 'wane' && victim.die !== 5 && victim.die !== 6) {
          logs.push(names[c.p.role]+'位对'+names[c.target]+'位使用「蚀峰」，原始骰点为 '+victim.die+'，未触发。');
        } else if (shields.has(c.target)) {
          blocked.push(c);
        } else {
          const penalty = c.type === 'wane' ? 2 : 1;
          modifiers[c.target] -= penalty;
          logs.push(names[c.p.role]+'位用「'+cards[c.type].name+'」使'+names[c.target]+'位的有效点数 −'+penalty+'。');
        }
      }
    }
    for (const role of shields) {
      for (const type of ['moonshadow','wane']) {
        const count = blocked.filter(c => c.target === role && c.type === type).length;
        if (count) logs.push(names[role]+'位的「星盾」挡下 '+count+' 次「'+cards[type].name+'」。');
      }
    }
    for (const p of activePlayers(s)) p.die = Math.max(1,p.die + modifiers[p.role]);
    s.phase = 'strategy';
    logs.push('运势揭晓，最终骰面为' + activePlayers(s).map(p => names[p.role] + ' ' + p.die).join('、') + '。');
    return logs;
  }
  function resolveStrategy(s, plans) {
    if (s.phase !== 'strategy') return [];
    const declarations = activePlayers(s).filter(p => plans?.[p.role]?.ability === true);
    for (const p of declarations) {
      const plan = plans[p.role], option = abilityOptions(s,p.role);
      if (!option.available) throw new RangeError(option.reason);
      if (plan.card != null) throw new RangeError('人物本领和战术牌只能选一项。');
      if (plan.target != null) throw new RangeError('人物本领只对自己生效，无需指定其他席位。');
    }
    const used = takeCards(s,plans,'strategy');
    for (const c of used) { c.p.tactic = c.type; c.p.tacticTarget = c.target || null; }
    for (const p of declarations) {
      p.abilityActive = true;
      p.abilityTarget = null;
    }
    s.phase = 'combat';
    if (s.players.some(p => p.character)) return ['战术已暗置，攻防同时揭晓。'];
    return [used.length ? used.length + ' 张天弈牌已暗置，攻防揭晓时生效。' : '无人暗置天弈牌。'];
  }

  function abilityOptions(s, role) {
    const p = player(s,role);
    let reason = '';
    if (!p?.character) reason = '本局未启用人物。';
    else if (p.dark >= formats[s.format].loss) reason = '本席已出局。';
    else if (p.abilityUsed) reason = '本局机会已用。';
    else if (s.phase !== 'strategy' || p.abilityActive) reason = '只能在战术阶段暗置。';
    else if (p.character === 'fool' && p.dark >= 2) reason = '黑暗达到 2，无法承诺进攻。';
    else if ((p.character === 'temperance' || p.character === 'magician') && ![1,2,3].includes(p.die)) reason = '有效点须为 1、2 或 3。';
    return {available:!reason, reason, needsTarget:false};
  }
  function combatOptions(s, role) {
    const p = player(s,role);
    if (!p || p.dark >= formats[s.format].loss)
      return {canAttack:false, mustAttack:false, combatDie:0, attack:0, defend:0, split:false, double:false};
    const combatDie = p.abilityActive && p.character === 'magician' ? 7-p.die : p.die;
    const balance = p.abilityActive && p.character === 'temperance' ? 2 : 0;
    return {
      canAttack:p.dark < 2 || p.tactic === 'breakdark',
      mustAttack:!!p.abilityActive && p.character === 'fool', combatDie,
      attack:combatDie + bonus[role][0] + (p.tactic === 'allin' ? 2 : 0), defend:combatDie + bonus[role][1] + balance,
      split:p.tactic === 'splitlight' && p.die >= 2, double:p.tactic === 'doublestar'
    };
  }
  function combatChoice(s, p, plan) {
    const options = combatOptions(s,p.role);
    if (plan.action !== 'attack' || !options.canAttack ||
        (p.tactic !== 'doublestar' && !others(s,p.role).some(q => q.role === plan.target))) {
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
  // Read the resolved hits in combat order and the final, capped darkness totals.
  function describeAbility(s, p) {
    const seat = r => names[r]+'位';
    const who = seat(p.role), ownHit = s.lastHits.find(hit => hit.attacker === p.role);
    const base = {role:p.role, character:p.character, actorDark:p.dark};
    if (p.character === 'temperance') {
      const result = {...base, target:p.role, targetDark:p.dark, triggered:!ownHit};
      if (ownHit) return {...result, reason:'balance-attacked',
        text:who+'暗置「持衡」后选择进攻'+seat(ownHit.target)+'，未获得防值加成，本领落空。'};
      const from = p.die+bonus[p.role][1], defense = from+2;
      const incoming = s.lastHits.filter(hit => hit.target === p.role);
      const hits = incoming.map(hit => seat(hit.attacker)+'的 '+hit.attack+' 攻'+(hit.broke?'破防':'被挡')).join('，');
      return {...result, reason:'balanced-defense', from, to:defense, defense,
        text:who+'用「持衡」防守，自身防值由 '+from+' 升至 '+defense+'。'+(hits||'本轮无人进攻'+who)+'。'};
    }
    if (p.character === 'fool') {
      // The declaration commits the player to a single legal attack.
      const alone = s.lastHits.length === 1;
      const result = {...base, target:ownHit.target, triggered:alone && !ownHit.broke};
      const target = seat(ownHit.target);
      if (result.triggered) return {...result, reason:'sole-attack-blocked',
        text:who+'是唯一进攻者，攻'+target+'被挡。「踏空」免去'+who+'这次失手的 1 黑暗。'};
      if (ownHit.broke) return {...result, reason:'breached',
        text:who+'进攻'+target+'并破防，无需免除失手惩罚，「踏空」落空。'};
      return {...result, reason:'multiple-attackers',
        text:who+'攻'+target+'被挡，另有其他席位进攻。「踏空」落空，'+who+'仍承担这次失手的 1 黑暗。'};
    }
    const from = p.die, to = 7-from, prefix = who+'用「翻面」将 '+from+' 点翻为 '+to+' 点';
    if (ownHit) return {...base, target:ownHit.target, triggered:true, reason:'flipped-attack', from, to,
      text:prefix+'，以 '+ownHit.attack+' 攻对'+seat(ownHit.target)+'的 '+ownHit.defense+' 余防，'+(ownHit.broke?'成功破防':'被格挡')+'。'};
    const incoming = s.lastHits.filter(hit => hit.target === p.role);
    const defense = to+bonus[p.role][1];
    const effect = incoming.map(hit => seat(hit.attacker)+'的 '+hit.attack+' 攻'+(hit.broke?'破防':'被挡')).join('，');
    return {...base, target:p.role, triggered:true, reason:'flipped-defense', from, to, defense,
      text:prefix+'，起始防值 '+defense+'。'+(effect||'本轮无人进攻'+who)+'。'};
  }
  function resolveCombat(s, plans) {
    if (s.phase !== 'combat') return [];
    const participants = activePlayers(s);
    const fool = participants.find(p => p.abilityActive && p.character === 'fool');
    if (fool) {
      const plan = plans?.[fool.role];
      if (plan?.action !== 'attack' || !others(s,fool.role).some(q => q.role === plan.target))
        throw new RangeError('踏空必须锁定一名对手进行单攻。');
    }
    const rules = formats[s.format];
    const logs = [], attacks = [], defenses = {};
    const defending = new Set(), thornUsed = new Set();
    const dark = {sun:0,moon:0,star:0}, light = {sun:0,moon:0,star:0};
    for (const p of participants) {
      const choice = combatChoice(s,p,plans?.[p.role] || {});
      defenses[p.role] = choice.defense; attacks.push(...choice.attacks);
      if (!choice.attacks.length) defending.add(p.role);
      if (p.abilityActive) {
        p.abilityUsed = true;
        const details = p.character === 'magician' ? '，战斗用点 '+p.die+' → '+(7-p.die)
          : p.character === 'temperance' ? (choice.attacks.length ? '，选择进攻，未获得防值加成' : '，自身防值 +2') : '，承诺单攻';
        logs.push(names[p.role]+'位揭开「'+characters[p.character].ability+'」'+details+'，本局机会已用。');
      }
      if (p.tactic) logs.push(names[p.role] + '揭开「' + cards[p.tactic].name + '」。');
      if (p.tactic === 'allin' && choice.attacks.length)
        logs.push(names[p.role]+'位用「孤注」进攻 +2，攻值为 '+choice.attacks[0].value+'。');
      if (!choice.attacks.length) logs.push(names[p.role] + '选择防御，防值 ' + choice.defense + '。');
      if (p.tactic === 'splitlight' && choice.attacks.length) logs.push(names[p.role] + '分光，保留 ' + choice.defense + ' 点防御。');
      if (p.tactic === 'purify') {
        dark[p.role]--;
        logs.push(names[p.role]+'位使用「净化」，自身本轮结算黑暗 −1。');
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
      for (const p of participants) dark[p.role]++;
      logs.push((participants.length === 3 ? '三席' : '两席')+'全防，各加 1 黑暗。');
    }
    // The original resolver uses ascending attack, then seat order for equal attacks.
    attacks.sort((a,b) => a.value-b.value || roles.indexOf(a.p.role)-roles.indexOf(b.p.role));
    for (const a of attacks) {
      const victim = player(s,a.target);
      const block = defenses[a.target], broke = a.value > block;
      defenses[a.target] = Math.max(0,block-a.value);
      s.lastHits.push({attacker:a.p.role,target:a.target,broke,attack:a.value,defense:block});
      const prefix = names[a.p.role] + '攻' + names[a.target] + '，攻 ' + a.value + ' / 余防 ' + block + '。';
      if (broke) {
        const gain = a.p.tactic === 'gloryseize' ? rules.stealGain : rules.gain;
        light[a.p.role] += gain;
        dark[a.target]++;
        logs.push(prefix + '破防，' + names[a.p.role] + '光辉 +' + gain + '，' + names[a.target] + '黑暗 +1。');
        if (a.p.tactic === 'levy' && victim.light > a.p.light) {
          light[a.target]--;
          logs.push(names[a.p.role]+'位「截辉」命中开战时光辉更高的'+names[a.target]+'位，对手光辉 −1。');
        }
      } else {
        const exempt = a.p === fool && attacks.length === 1;
        if (!exempt) dark[a.p.role]++;
        light[a.target] += rules.blockGain;
        logs.push(prefix + (exempt ? '「踏空」生效，唯一进攻被挡，免去这次失手的 1 黑暗。' : '未破防，' + names[a.p.role] + '黑暗 +1。') +
          (rules.blockGain ? names[a.target] + '成功格挡，光辉 +' + rules.blockGain + '。' : ''));
        if (a.p.tactic === 'allin') {
          dark[a.p.role]++;
          logs.push(names[a.p.role]+'位「孤注」被挡，额外增加 1 黑暗。');
        }
        if (defending.has(a.target) && victim.tactic === 'thorn' && !thornUsed.has(a.target)) {
          thornUsed.add(a.target);
          dark[a.p.role]++;
          logs.push(names[a.target]+'位「棘冠」首次格挡反击，'+names[a.p.role]+'位额外增加 1 黑暗。');
        }
      }
    }
    if (fool && !(attacks.length === 1 && !s.lastHits[0].broke))
      logs.push('「踏空」未触发，本轮并非唯一进攻被挡。');
    s.scoreChanges = Object.fromEntries(s.players.map(p => [p.role,{light:0,dark:0}]));
    s.eliminatedThisRound = [];
    for (const p of participants) {
      const nextLight = Math.max(0,Math.min(rules.win,p.light + light[p.role]));
      const nextDark = Math.max(0,Math.min(rules.loss,p.dark + dark[p.role]));
      s.scoreChanges[p.role] = {light:nextLight-p.light, dark:nextDark-p.dark};
      p.light = nextLight;
      p.dark = nextDark;
      if (nextDark >= rules.loss) {
        s.eliminatedThisRound.push(p.role);
        logs.push(names[p.role]+'位达到 '+rules.loss+' 黑暗，出局。');
      }
    }
    for (const p of participants) {
      if (p.tactic !== 'echo' || !defending.has(p.role) || !s.lastHits.some(hit => hit.target === p.role)) continue;
      if (p.dark >= rules.loss) logs.push(names[p.role]+'位已出局，「回响」未补牌。');
      else if (drawCards(s,p,1)) logs.push(names[p.role]+'位防守后仍在场，「回响」补 1 张手牌。');
      else logs.push(names[p.role]+'位「回响」未补牌，'+(p.hand.length >= 5 ? '手牌已满。' : '牌堆和弃牌堆均已用尽。'));
    }
    s.abilityOutcomes = participants.filter(p => p.abilityActive).map(p => describeAbility(s,p));
    s.phase = 'resolve';
    return logs;
  }

  // The physical table offers one free cast, then an optional paid cast.
  function aiObservation(s, role) {
    const p = player(s,role), enemies = others(s,role);
    if (!p || p.dark >= formats[s.format].loss || !enemies.length)
      return {reroll:false, target:null, cardId:null};
    const budget = observeOptions(s,role);
    const target = enemies.reduce((a,b) => b.die > a.die ? b : a);
    const mayRoll = budget.free || budget.extraCardId != null;
    const reroll = mayRoll && (p.die <= 2 || (budget.free && target.die >= 5 && p.die < 5));
    return {reroll, target:target.role, cardId:budget.free ? null : budget.extraCardId};
  }

  function aiDecision(s, role, phase) {
    const p = player(s,role), enemies = others(s,role), rules = formats[s.format];
    if (!p || p.dark >= rules.loss || !enemies.length)
      return {plan:{card:null,target:null,action:'defend'},reasonCode:'inactive',reason:'本席无需行动。'};
    const critical = rules.loss-1;
    const options = combatOptions(s,role);
    const split = Math.max(1,Math.floor(p.die/2));
    const attack = options.split ? split+bonus[role][0] : options.attack/(options.double ? enemies.length : 1);
    const predictedDefense = q => Math.max(0,q.die+bonus[q.role][1]-(p.tactic === 'shatter' ? 1 : 0));
    const canFinish = q => q.dark >= critical && attack > predictedDefense(q);
    // Compare public defense and scores. A concealed card or ability can overturn the estimate.
    const targetScore = q => Number(canFinish(q))*10 + q.light*4/rules.win + q.dark/rules.loss + (attack-predictedDefense(q))/6
      + Number(p.tactic === 'levy' && q.light > p.light && attack > predictedDefense(q))*5
      + Number(p.tactic === 'allin' && attack > predictedDefense(q))*5;
    const target = enemies.slice().sort((a,b) => targetScore(b)-targetScore(a))[0];
    const plan = {card:null, target:target.role, action:'defend'};
    const decision = (reasonCode,reason,choice=plan) => ({plan:choice,reasonCode,reason});
    const allDarkLocked = p.dark >= 2 && enemies.every(q => q.dark >= 2);
    const targeted = names[target.role]+'位';
    if (phase === 'combat') {
      if (options.split) plan.split = split;
      if (!options.canAttack) return decision('forced-defense','黑暗锁攻，本轮只能防守。');
      if (options.mustAttack) {
        plan.action = 'attack';
        return decision('committed-attack','已承诺「踏空」，单攻'+targeted+'。');
      }
      if (p.abilityActive && p.character === 'temperance')
        return decision('hold-defense','已暗置「持衡」，选择防守使自身防值提高至 '+options.defend+'。');
      if (canFinish(target)) {
        plan.action = 'attack';
        return decision('attack','进攻'+targeted+'，按公开骰点估算，破防可使其出局。');
      }
      if (['thorn','echo'].includes(p.tactic))
        return decision('hold-defense','已暗置「'+cards[p.tactic].name+'」，通过防守争取触发牌效。');
      if (['allin','levy'].includes(p.tactic) && attack > predictedDefense(target)) {
        plan.action = 'attack';
        return decision('attack','已暗置「'+cards[p.tactic].name+'」，按公开骰点评估可击穿'+targeted+'。');
      }
      if (p.tactic === 'breakdark' && allDarkLocked) {
        plan.action = 'attack';
        return decision('attack','本轮已用「破暗」，进攻'+targeted+'可避免全防惩罚。');
      }
      const chance = (role === 'moon' ? 0.35 : 0.60) + (options.combatDie >= 5 ? 0.15 : 0);
      if (random(s) < chance) {
        plan.action = 'attack';
        return decision('attack','按本席攻守倾向选择进攻，目标是'+targeted+'。');
      }
      return decision('hold-defense','本轮可以进攻，按本席攻守倾向选择防守。');
    }

    function play(type,reason,targetRole=target.role) {
      const card = p.hand.find(c => c.type === type);
      if (!card) return null;
      return decision('play-'+type, reason, {...plan,card:card.id,target:targetRole});
    }
    function urgentStrategy() {
      // Each seat loses only when its own darkness reaches the limit.
      if (p.dark >= critical) {
        const cleanse = play('purify','自己再加 1 黑暗就会出局，优先用「净化」降低自身黑暗。',role);
        if (cleanse) return cleanse;
      }
      const recipient = enemies.filter(q => q.dark >= critical).sort((a,b) => b.light-a.light)[0];
      if (p.dark > 0 && (recipient || p.dark >= critical)) {
        const rival = recipient || target;
        const transfer = play('darkflow','用「暗流」将自身 1 黑暗移给'+names[rival.role]+'位。',rival.role);
        if (transfer) return transfer;
      }
      if (p.dark >= critical && allDarkLocked)
        return play('breakdark','在场各席均已到锁攻线，用「破暗」争取进攻，避开全防惩罚。');
      return null;
    }
    const willingToFlip = die => die >= 1 && die <= 3 && (die <= 2 || p.dark >= 2);
    if (phase === 'fortune') {
      // Compare the next phase's best planned combat face before spending Skylight.
      const planFlip = p.character === 'magician' && !p.abilityUsed && !urgentStrategy();
      const futureFace = die => planFlip && willingToFlip(die) ? 7-die : die;
      const saveSkylight = futureFace(p.die) > futureFace(p.die+1);
      const orbitFace = p.die+Math.max(-2,Math.min(2,4-p.die));
      if (futureFace(orbitFace) > futureFace(p.die)+1) {
        const orbit = play('orbit','用「星轨」将自己的 '+p.die+' 点调为 '+orbitFace+' 点。');
        if (orbit) return orbit;
      }
      const peak = enemies.filter(q => q.die === 5 || q.die === 6).sort((a,b) => targetScore(b)-targetScore(a))[0];
      if (peak) {
        const wane = play('wane','用「蚀峰」将'+names[peak.role]+'位的高点压低 2 点。',peak.role);
        if (wane) return wane;
      }
      for (const card of p.hand) {
        if (card.type === 'orbit' && futureFace(orbitFace) > futureFace(p.die))
          return play(card.type,'用「星轨」将自己的 '+p.die+' 点调为 '+orbitFace+' 点。');
        if (card.type === 'skylight' && p.die < 5 && !saveSkylight)
          return play(card.type,'用「天光」提高自己的有效点数。');
        if (card.type === 'moonshadow' && target.die >= 4)
          return play(card.type,'用「月影」压低'+targeted+'的高点。');
        if (card.type === 'starshield' && p.die >= 4)
          return play(card.type,'用「星盾」保护当前较高的骰点。');
      }
      if (saveSkylight && p.hand.some(c => c.type === 'skylight'))
        return decision('preserve-skylight','保留「天光」，按当前骰面直接翻面可得 '+futureFace(p.die)+' 点。');
    }
    if (phase === 'strategy') {
      // Compare immediate survival or elimination against the once-per-match ability.
      const urgent = urgentStrategy();
      if (urgent) return urgent;
      let keepAbility = '';
      if (abilityOptions(s,role).available) {
        if (p.character === 'magician') {
          if (willingToFlip(p.die))
            return decision('use-magician','用「翻面」将战斗用点从 '+p.die+' 提高至 '+(7-p.die)+'。',{ability:true});
          keepAbility = '3 翻为 4 只多 1 点，自己仍可选择攻防，保留「翻面」。';
        }
        if (p.character === 'fool') {
          if (p.die > 4) keepAbility = '当前已有 '+p.die+' 点，暂不为这次进攻消耗「踏空」。';
          else if (random(s) < .55)
            return decision('use-fool','骰点较低，承诺单攻并争取免除失手黑暗。',{ability:true});
          else keepAbility = '本次策略未承诺单攻，保留「踏空」和稍后防守的选择。';
        }
        if (p.character === 'temperance') {
          const defense = p.die+bonus[role][1];
          const incoming = enemies.filter(q => q.dark < 2).map(q => q.die+bonus[q.role][0]);
          const pressure = [...incoming, incoming.reduce((sum,n) => sum+n,0)];
          const canBlock = pressure.some(value => defense < value && value <= defense+2);
          if (options.canAttack && canFinish(target))
            keepAbility = '进攻'+targeted+'有机会令其出局，保留「持衡」。';
          else if (canBlock)
            return decision('use-temperance','按公开骰点估算，「持衡」增加的 2 防可多挡一次进攻。',{ability:true});
          else keepAbility = '按公开骰点与锁攻状态评估，暂时保留「持衡」。';
        }
      }
      const protect = p.dark > 0 && play('purify','用「净化」降低自身黑暗。',role);
      if (protect) return protect;
      const unlock = p.dark >= 2 && play('breakdark','用「破暗」解除本轮锁攻。');
      if (unlock) return unlock;
      const transfer = p.dark > 0 && play('darkflow','用「暗流」将自身 1 黑暗移给'+targeted+'。');
      if (transfer) return transfer;
      if (options.canAttack) {
        const richer = enemies.some(q => q.light > p.light && attack > predictedDefense(q));
        const levy = richer && play('levy','按公开骰点能破防光辉领先的对手，准备用「截辉」压低其光辉。');
        if (levy) return levy;
        const reachable = enemies.some(q => attack <= predictedDefense(q) && attack+2 > predictedDefense(q));
        const allin = reachable && play('allin','用「孤注」增加 2 攻，可突破原本挡得住这一击的防值。');
        if (allin) return allin;
      }
      const attackers = enemies.filter(q => q.dark < 2);
      const thorn = attackers.some(q => q.die+bonus[q.role][0] <= options.defend)
        && play('thorn','按公开骰点有机会格挡，用「棘冠」反击来袭的对手。');
      if (thorn) return thorn;
      const echo = attackers.length && p.hand.length <= 4 && play('echo','仍有对手可进攻，用「回响」防守并争取补牌。');
      if (echo) return echo;
      if (p.die >= 4 && p.dark < 2) {
        const attackCard = play('gloryseize','当前点数适合进攻，准备在破防时多得光辉。')
          || play('shatter','当前点数适合进攻，准备削减对手防御。')
          || play('splitlight','骰点足以分配攻防，保留一部分防御。')
          || (enemies.length === 2 && play('doublestar','两名对手仍在场，准备双攻。'));
        if (attackCard) return attackCard;
      }
      if (keepAbility) return decision('save-'+p.character,keepAbility);
    }
    if (phase === 'observe' && p.hand.some(c => c.type === 'reroll') &&
        (p.die <= 2 || (p.die === 3 && random(s) < .2)))
      return play('reroll','当前骰点偏低，使用重投牌。');
    return decision('save-resources','当前没有值得消耗的牌或本领，保留资源。');
  }
  function ai(s,role,phase) {
    return aiDecision(s,role,phase).plan;
  }
  return {roles,cards,characters,formats,activeRoles,create,startRound,applyOpeningFaces,observeOptions,applyReroll,endObserve,abilityOptions,
    resolveObserve,resolveFortune,resolveStrategy,resolveCombat,
    combatOptions,result,aiObservation,aiDecision,ai};
});
