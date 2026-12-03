/* One in-memory game drives the three personal pages in the development preview. */
(function (root, build) {
  if (typeof module === 'object' && module.exports) {
    module.exports = build(require('./engine.js'), require('./dice-table.js'));
  } else {
    root.PreviewMatch = build(root.AstralEngine, root.DiceTable);
  }
})(globalThis, function (engine, tray) {
  'use strict';
  const roles = engine.roles;
  const names = {sun:'日', moon:'月', star:'星'};
  const resolvers = {fortune:engine.resolveFortune, strategy:engine.resolveStrategy, combat:engine.resolveCombat};

  function requireThat(condition, message, status = 409) {
    if (!condition) throw Object.assign(new Error(message), {status});
  }

  function create(format = 'standard', lineup = null) {
    const characters = lineup && {...lineup};
    let game = engine.create(Math.random, format, characters);
    let stage, observer, participants, plans, summary, dice, roll, log = [];
    let version = 0, throwId = 0;
    function note(lines) {
      for (const text of lines) log.push({round:game.round, text});
    }
    function newRound() {
      engine.startRound(game, {physical:true});
      participants = engine.activeRoles(game);
      stage = 'ready';
      observer = 0;
      plans = {};
      summary = [];
      dice = [];
      roll = null;
      note([participants.map(r => names[r]+'位').join('、')+'补牌，准备开骰。']);
    }
    newRound();

    function advanceObserver() {
      if (++observer === participants.length) {
        note(engine.endObserve(game));
        stage = 'fortune';
      }
    }
    function settle(now) {
      if (!roll || now < roll.endsAt) return;
      const {entries, replay} = roll;
      dice = replay.dice;
      stage = 'observe';
      if (roll.targetSeat == null) {
        note(engine.applyOpeningFaces(game, replay.values));
      } else {
        const who = entries[0].seat;
        const options = engine.observeOptions(game, who);
        note(engine.applyReroll(game, who, options.free ? null : options.extraCardId, replay.values));
        if (!engine.observeOptions(game, who).extraCardId) advanceObserver();
      }
      roll = null;
      version++;
    }
    function launch(entries, targetSeat, time) {
      const windup=!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const replay = tray.recordThrow(entries, {previous:dice, targetSeat, windup});
      // All three pages scrub this one recording from the same wall clock.
      const startedAt = time ?? Date.now();
      roll = {id:++throwId, entries, targetSeat, startedAt, endsAt:startedAt + replay.windupMs + Math.ceil(replay.time*1000), replay};
      stage = 'rolling';
    }
    function validatePlan(role, raw) {
      const p = game.players.find(seat => seat.role === role);
      const isOpponent = target => participants.includes(target) && target !== role;
      if (stage === 'combat') {
        requireThat(!raw.ability, '人物本领需在战术阶段暗置。', 400);
        requireThat(raw.action === 'defend' || raw.action === 'attack', '请选择进攻或防御。', 400);
        const options = engine.combatOptions(game, role);
        requireThat(!options.mustAttack || raw.action === 'attack', '踏空已承诺进攻，请选择一名对手。', 400);
        if (raw.action === 'defend') return {action:'defend'};
        requireThat(options.canAttack, '本轮只能防御。', 400);
        requireThat((options.double && raw.target == null) || isOpponent(raw.target), '请选择一名在场对手。', 400);
        if (options.split && raw.split != null)
          requireThat(Number.isInteger(raw.split) && raw.split >= 1 && raw.split < p.die, '攻防分配的点数无效。', 400);
        return {action:'attack', target:raw.target, split:raw.split};
      }
      if (raw.ability) {
        requireThat(stage === 'strategy' && raw.ability === true && raw.card == null, '人物本领与战术牌只能选择一项。', 400);
        const option = engine.abilityOptions(game, role);
        requireThat(option.available, option.reason || '当前不能发动本领。', 400);
        requireThat(raw.target == null, '人物本领只对自己生效。', 400);
        return {ability:true};
      }
      if (raw.card == null) return {card:null};
      const card = p.hand.find(c => c.id === raw.card);
      requireThat(card && engine.cards[card.type].phase === stage, '本阶段不能使用这张手牌。', 400);
      if (engine.cards[card.type].target === 'opponent')
        requireThat(isOpponent(raw.target), '这张牌需要指定一名在场对手。', 400);
      if (card.type === 'purify') {
        requireThat(raw.target == null || raw.target === role, '净化只对自己生效。', 400);
        return {card:card.id, target:role};
      }
      if (card.type === 'darkflow') requireThat(p.dark > 0, '当前没有可以转移的黑暗。', 400);
      if (card.type === 'splitlight') requireThat(p.die >= 2, '骰面至少为 2 才能使用分光。', 400);
      return {card:card.id, target:raw.target};
    }
    function lock(role, plan) {
      requireThat(Object.hasOwn(resolvers, stage), '当前阶段不能暗置行动。');
      requireThat(!Object.hasOwn(plans, role), '这个席位已经锁定。');
      plans[role] = validatePlan(role, plan || {});
      if (Object.keys(plans).length < participants.length) return;
      const lines = resolvers[stage](game, plans);
      if (stage === 'combat') summary = lines;
      note(lines);
      plans = {};
      stage = game.phase;
    }
    function act(role, command, now) {
      requireThat(roles.includes(role) && command, '席位或操作无效。', 400);
      settle(now ?? Date.now());
      requireThat(command.round === game.round && command.phase === stage, '牌桌已经进入下一步。');
      const host = engine.activeRoles(game)[0] ?? 'sun';
      if (command.type !== 'next') requireThat(participants.includes(role), '本席已出局，正在旁观。', 403);
      switch (command.type) {
        case 'open':
          requireThat(stage === 'ready', '目前不能开骰。');
          requireThat(role === host, '等'+names[host]+'位开骰。', 403);
          launch(participants.map(seat => ({seat})), null, now);
          break;
        case 'reroll':
        case 'keep': {
          requireThat(stage === 'observe', '目前不能选择重投。');
          requireThat(role === participants[observer], '还没有轮到这个席位。', 403);
          if (command.type === 'keep') {
            note([names[role] + '位保留当前骰面。']);
            advanceObserver();
          } else {
            requireThat(participants.includes(command.target) && command.target !== role, '请选择一名在场对手作为重投目标。', 400);
            const options = engine.observeOptions(game, role);
            requireThat(options.free || options.extraCardId != null, '本轮重投次数已用完。');
            launch([{seat:role}], command.target, now);
          }
          break;
        }
        case 'lock':
          lock(role, command.plan);
          break;
        case 'next':
          requireThat(stage === 'resolve', '请等待本轮结算。');
          requireThat(role === host, '等'+names[host]+'位开启下一轮。', 403);
          if (engine.result(game)) {
            game = engine.create(Math.random, format, characters);
            log = [];
          }
          newRound();
          break;
        default:
          requireThat(false, '未知的牌桌操作。', 400);
      }
      version++;
      return view(role, now ?? Date.now());
    }
    function view(role, now = Date.now()) {
      requireThat(roles.includes(role), '未知的玩家席位。', 400);
      settle(now);
      const activeRoles = engine.activeRoles(game);
      const players = game.players.map(p => {
        const info = {role:p.role, light:p.light, dark:p.dark, die:p.die, eliminated:!activeRoles.includes(p.role), handCount:p.hand.length, observeRerolls:p.observeRerolls};
        if (p.role === role) info.hand = p.hand.map(c => ({...c}));
        if (p.role === role || stage === 'resolve') Object.assign(info, {tactic:p.tactic, tacticTarget:p.tacticTarget});
        if (p.character) {
          info.character = p.character;
          info.abilityUsed = p.abilityUsed;
          if (p.role === role || stage === 'resolve') {
            const ownPlan = stage === 'strategy' && plans[p.role];
            info.abilityActive = Boolean(p.abilityActive || ownPlan?.ability);
            info.abilityTarget = ownPlan?.ability ? ownPlan.target ?? null : p.abilityTarget;
            info.roundStartDark = p.roundStartDark;
          }
        }
        // Until combat reveal, passing and playing a tactic show the same pre-lock count.
        if (p.role !== role && stage === 'combat' && p.tactic) info.handCount++;
        return info;
      });
      return {
        you:role, format, version, serverNow:now, seats:[...roles], round:game.round, phase:stage, stage,
        activeRoles, eliminatedThisRound:[...game.eliminatedThisRound],
        actor:stage === 'observe' ? participants[observer] : stage === 'ready' || stage === 'resolve' ? activeRoles[0] ?? 'sun' : null,
        locked:Object.keys(plans), players, faces:Object.fromEntries(dice.map(d => [d.seat, d.value])),
        dice, roll, summary:[...summary], log:log.map(line => ({...line})),
        fortuneReveals:game.fortuneReveals.map(card => ({...card})),
        scoreChanges:stage === 'resolve' ? Object.fromEntries(roles.map(r => [r,{...game.scoreChanges[r]}])) : {},
        abilityOutcomes:stage === 'resolve' ? game.abilityOutcomes.map(outcome => ({...outcome})) : [],
        lastHits:game.lastHits.map(hit => ({...hit})), result:engine.result(game)
      };
    }
    return Object.freeze({view, act});
  }
  return Object.freeze({create});
});
