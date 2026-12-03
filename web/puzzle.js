/* Two seats, one public position, and the same card and combat resolvers as a match. */
(function (root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./engine.js'));
  else build(root.AstralEngine).mount();
})(globalThis, function (engine) {
  'use strict';
  const names = {sun:'日位', moon:'月位', star:'星位'};
  const faces = {sun:2, moon:2, star:5};
  const cards = {sun:'shatter', moon:'moonshadow'};
  const moves = {
    sun:{shatter:'暗置碎甲', keep:'保留碎甲'},
    moon:{sun:'对日位用月影', star:'对星位用月影', keep:'保留月影'}
  };

  function position(role) {
    const state = engine.create(() => 0.5);
    const dark = {sun:0, moon:3, star:2};
    for (const p of state.players) {
      p.dark = dark[p.role];
      p.light = p.role === 'star' ? 0 : 3;
    }
    engine.startRound(state, {physical:true});
    for (const p of state.players) state.deck.push(...p.hand.splice(0));
    for (const p of state.players.filter(p => cards[p.role])) {
      const index = state.deck.findIndex(card => card.type === cards[p.role]);
      p.hand.push(...state.deck.splice(index, 1));
    }
    engine.applyOpeningFaces(state, faces);
    engine.endObserve(state);
    if (role === 'sun') engine.resolveFortune(state, {});
    return state;
  }

  function choose(state, role, choice) {
    if (!Object.hasOwn(moves[role], choice)) throw new RangeError('未知的用牌决定。');
    const cardId = seat => state.players.find(p => p.role === seat).hand[0].id;
    if (role === 'moon') {
      const moon = choice === 'keep' ? {} : {card:cardId('moon'), target:choice};
      engine.resolveFortune(state, {moon});
    }
    const useShatter = role === 'moon' || choice === 'shatter';
    engine.resolveStrategy(state, {sun:useShatter ? {card:cardId('sun')} : {}});
  }

  function resolve(state, target = 'moon') {
    if (!['moon','star'].includes(target)) throw new RangeError('请选择在场对手。');
    engine.resolveCombat(state, {sun:{action:'attack', target}, moon:{action:'defend'}, star:{action:'defend'}});
    return state;
  }
  function replay(role, choice, target = 'moon') {
    const state = position(role);
    choose(state, role, choice);
    return resolve(state, target);
  }
  function comparison(role, choice, target) {
    const alternate = role === 'sun' ? (choice === 'shatter' ? 'keep' : 'shatter') : (choice === 'sun' ? 'keep' : 'sun');
    return {label:moves[role][alternate], state:replay(role, alternate, target)};
  }
  function verdict(state) {
    const eliminated = state.eliminatedThisRound;
    return eliminated.length ? eliminated.map(id => names[id]).join('、')+'出局' : '三席都留在场上';
  }
  function recap(state) {
    const hit = state.lastHits[0];
    if (hit.broke) return '日位 '+hit.attack+' 攻击穿'+names[hit.target]+' '+hit.defense+' 防，日位获得 2 光辉，'+names[hit.target]+'增加 1 黑暗。';
    return '日位 '+hit.attack+' 攻遇上'+names[hit.target]+' '+hit.defense+' 防，'+names[hit.target]+'挡住这一击，获得 2 光辉。日位增加 1 黑暗。';
  }

  function mount() {
    const $ = id => document.getElementById(id);
    const tray = window.DiceTable;
    const fx = window.AstroFX, surface = document.querySelector('.puzzle-table');
    const tile = id => surface.querySelector('.puzzle-seat[data-role="'+id+'"]');
    let soundOn=true;
    try { soundOn=localStorage.getItem('astral.sound')!=='false'; } catch {}
    function updateSound() {
      $('puzzle-sound').setAttribute('aria-pressed',String(soundOn));
      $('puzzle-sound').textContent=soundOn?'音效开':'音效关';
    }
    $('puzzle-sound').onclick=()=>{
      soundOn=!soundOn; fx.audio(soundOn); updateSound();
      try { localStorage.setItem('astral.sound',String(soundOn)); } catch {}
    };
    updateSound();
    tray.attach($('puzzle-dice'));
    $('seal').innerHTML = window.SolarArt.seal();
    const sky = $('puzzle-sky');
    window.TrayNightSky.paint(sky);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => window.TrayNightSky.paint(sky)).observe(sky);
    let role, state, phase, selected, choice, target;

    function seatPositions() {
      const i = engine.roles.indexOf(role);
      return {left:engine.roles[(i+1)%3], right:engine.roles[(i+2)%3], near:role};
    }
    function board() {
      const seats=seatPositions();
      tray.setSeats(seats);
      const living = engine.activeRoles(state);
      const next = phase === 'opening' || phase === 'retryOpening' || phase === 'next';
      const dice = state.players.filter(p => p.die && (!next || living.includes(p.role)));
      if (phase !== 'opening') tray.set(dice.map(p => ({seat:p.role, value:next ? p.die : faces[p.role]})));
      for (const [place,id] of Object.entries(seats)) {
        const p = state.players.find(p => p.role === id);
        const badge = !living.includes(id) ? '已出局' : p.dark >= 2 ? '锁攻' : '';
        const dieText = !next && p.die !== faces[id] ? faces[id]+' → '+p.die : p.die || '—';
        $(place).innerHTML = '<div class="puzzle-seat" id="seat-'+id+'" data-role="'+id+'" data-out="'+!living.includes(id)+'"><div class="puzzle-seat-head">'+window.SolarArt.role(id)+
          '<b>'+names[id]+'</b><span>'+(id===role?'你':'对手')+'</span></div><p class="puzzle-stats">骰 '+dieText+'　辉 '+p.light+'　暗 <strong>'+p.dark+'</strong>'+
          (badge?' · '+badge:'')+'</p></div>';
      }
    }
    function options(items, submit) {
      return '<div class="puzzle-options">'+Object.entries(items).map(([value,name]) =>
        '<button type="button" data-choice="'+value+'" aria-pressed="'+(selected===value)+'">'+name+'</button>').join('')+
        '</div><div class="puzzle-actions"><button type="button" id="confirm" class="primary"'+(selected?'':' disabled')+'>'+submit+'</button></div>';
    }
    function switchButtons() {
      return '<div class="puzzle-actions"><button type="button" id="retry">重试此视角</button><button type="button" id="switch">'+
        (role === 'sun' ? '换到月位' : '换到日位')+'</button></div>';
    }
    function render(focus = false) {
      for (const b of $('views').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.view===role));
      const play = $('play');
      if (phase === 'card') {
        const card = engine.cards[cards[role]];
        $('stage').textContent = names[role]+' · '+(role === 'sun' ? '战术' : '运势');
        const task = role === 'sun' ? '击穿月位的防守' : '挡住日位的碎甲';
        const briefing = role === 'sun' ? '月位已有 3 暗。月、星两席都将防守，月位本轮保留手牌。' : '日位将用碎甲进攻你。你的常规防值是 4，碎甲会把它压到 3。';
        play.innerHTML = '<h2>'+task+'</h2><p>'+briefing+'</p><div class="lesson-card"><div>'+window.SolarArt.card(cards[role])+
          '</div><div><strong>'+card.name+'</strong><p>'+card.description+'</p></div></div>'+options(moves[role], '锁定用牌');
      } else if (phase === 'combat') {
        $('stage').textContent = names[role]+' · 攻防';
        play.innerHTML = '<h2>'+(role === 'sun' ? '选择进攻目标' : '揭晓这次交锋')+'</h2><p>你选择了「'+moves[role][choice]+'」。'+
          (role === 'sun' ? '日位有 '+engine.combatOptions(state,'sun').attack+' 攻。' : '日位有 '+engine.combatOptions(state,'sun').attack+' 攻，你因 3 暗锁攻，本轮防守。')+
          '</p>'+options(role === 'sun' ? {moon:'进攻月位', star:'进攻星位'} : {defend:'防守'}, '揭晓结算');
      } else if (phase === 'fortuneReveal' || phase === 'showdown') {
        $('stage').textContent = phase === 'fortuneReveal' ? '运势揭晓' : '交锋';
        play.innerHTML = '<h2>'+(phase === 'fortuneReveal' ? '月影生效' : '日位进攻'+names[target])+'</h2>';
      } else if (phase === 'result') {
        $('stage').textContent = names[role]+'视角 · 本轮结算';
        const other = comparison(role, choice, target);
        play.innerHTML = '<h2>'+verdict(state)+'</h2><p>'+recap(state)+'</p><p class="puzzle-continuation">'+
          engine.activeRoles(state).map(id=>names[id]).join('、')+'进入下一轮。</p>'+
          '<details class="puzzle-comparison"><summary>只改一个决定</summary><p>改为「'+other.label+'」，'+verdict(other.state)+'。</p><p>'+recap(other.state)+'</p></details>'+
          '<div class="puzzle-actions"><button type="button" class="primary" id="next">看下一轮开骰</button></div>'+switchButtons();
      } else if (phase === 'retryOpening') {
        $('stage').textContent = '下一轮 · 开骰';
        play.innerHTML = '<h2>骰子未能落定</h2><p>本轮已补牌，可以重新投掷。</p>'+
          '<div class="puzzle-actions"><button type="button" class="primary" id="next">重新开骰</button></div>'+switchButtons();
      } else {
        const living = engine.activeRoles(state).map(id=>names[id]);
        $('stage').textContent = '下一轮 · 开骰';
        play.innerHTML = '<h2>'+living.join('、')+(phase === 'opening'?'开骰':'已开骰')+'</h2><p>'+
          (phase === 'opening' ? '骰子入桌。' : state.players.filter(p=>p.die).map(p=>names[p.role]+' '+p.die+' 点').join('，')+'。')+'</p>'+switchButtons();
      }
      board();
      if (focus) { const h = play.querySelector('h2'); h.tabIndex=-1; h.focus({preventScroll:true}); }
    }
    function reset(seat, focus) {
      fx.reset();
      role=seat; state=position(role); phase='card'; selected=choice=target=null;
      tray.reset(); render(focus);
    }
    function revealCards(phase, records) {
      return fx.reveal(surface,phase,records.map(entry => ({...entry,name:engine.cards[entry.type].name})));
    }
    function showTable() {
      const bounds=surface.getBoundingClientRect();
      const visible=Math.min(innerHeight,bounds.bottom)-Math.max(0,bounds.top);
      if (visible<.65*Math.min(bounds.height,innerHeight)) surface.scrollIntoView({block:'center',behavior:'instant'});
    }
    async function confirmChoice() {
      const game=state;
      if (phase==='card') {
        choice=selected; choose(game,role,choice);
        if (game.fortuneReveals.length) {
          phase='fortuneReveal'; render(true);
          showTable();
          await revealCards('fortune',game.fortuneReveals);
          if (state!==game) return;
        }
        phase='combat'; selected=role==='moon'?'defend':null;
      } else if (phase==='combat') {
        target=role==='sun'?selected:'moon'; selected=null;
        phase='showdown'; render(true);
        showTable();
        const sun=game.players[0];
        if (sun.tactic) {
          await revealCards('combat',[{role:'sun',type:sun.tactic,target}]);
          if (state!==game) return;
        }
        resolve(game,target);
        const hit=game.lastHits[0];
        await fx.hit(tile(hit.target),hit.broke?'break':'block',tile(hit.attacker),true,hit);
        if (state!==game) return;
        phase='result';
      } else return;
      render(true);
    }
    async function nextRound() {
      const game = state;
      if (phase === 'result') engine.startRound(game, {physical:true});
      else if (phase !== 'retryOpening') return;
      phase='opening'; tray.reset(); render(true);
      showTable();
      const entries = engine.activeRoles(game).map(seat => ({seat}));
      try {
        const roll = await tray.throwDice(entries,{
          onWindup:(seats,ms)=>fx.prepareThrow(seats,seatPositions(),ms),
          onLaunch:seat=>fx.launch([seat],seatPositions()),
          onImpact:fx.impact
        });
        if (game !== state) return;
        if (roll.cancelled) { phase='retryOpening'; }
        else {
          engine.applyOpeningFaces(game,roll.values);
          await fx.land(surface,roll.values);
          if (game !== state) return;
          phase='next';
        }
      } catch {
        if (game !== state) return;
        phase='retryOpening';
      }
      render(true);
    }
    $('views').addEventListener('click', e=>{
      const tab = e.target.closest('[data-view]');
      if (tab && tab.dataset.view !== role) reset(tab.dataset.view, false);
    });
    $('play').addEventListener('click', e=>{
      const b=e.target.closest('button');
      if (!b) return;
      fx.audio(soundOn);
      if (b.dataset.choice) {
        selected=b.dataset.choice;
        for (const item of $('play').querySelectorAll('[data-choice]')) item.setAttribute('aria-pressed',String(item===b));
        $('confirm').disabled=false;
      } else if (b.id==='confirm' && selected) confirmChoice();
      else if (b.id==='next') nextRound();
      else if (b.id==='retry') reset(role,true);
      else if (b.id==='switch') reset(role==='sun'?'moon':'sun',true);
    });
    reset('sun',false);
  }
  return {position, choose, resolve, replay, comparison, mount};
});
