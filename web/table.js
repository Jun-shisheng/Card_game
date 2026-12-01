'use strict';
(() => {
  const engine = window.AstralEngine;
  const art = window.SolarArt;
  const fx = window.AstroFX;
  const tray = window.DiceTable;
  const $ = id => document.getElementById(id);
  const roles = ['sun', 'moon', 'star'];
  const names = {sun:'日',moon:'月',star:'星',observe:'重投',fortune:'运势',strategy:'战术',combat:'攻防',resolve:'结算'};
  const roundSteps = [
    ['opening','开骰'],['observe','重投'],['fortune','运势牌'],['strategy','战术牌'],['combat','攻防'],['resolve','结算']
  ];
  const phases = roundSteps.map(([id])=>id);
  const passive = {sun:'进攻 +2',moon:'防御 +2',star:'攻防 +1'};
  const fallback = {fortune:'从下方手牌选一张，调整或保护骰点。三方锁定后一起揭晓。',strategy:'从下方手牌选一张，为接下来的攻防或结算做准备。也可以留到下轮。'};
  const store = {read(key,defaultValue){try{return JSON.parse(localStorage.getItem('astral.'+key))??defaultValue;}catch{return defaultValue;}},write(key,value){try{localStorage.setItem('astral.'+key,JSON.stringify(value));}catch{}}};
  const dialog = $('dialog');
  let format='standard';
  const scoring = () => engine.formats[format];
  let game, mode='solo', human='sun', stage='ready', seatIndex=0, faces={}, trayCaption='', aim=null;
  let plans={}, choice={}, log=[], screenLocked=false, busy=false, soundOn=store.read('sound',true)===true;
  let summary=[], matchGeneration=0, dialogType='';
  let viewSeat=null, seatMap, launching=[], launchTarget=null, tippedRoles=[];
  const requestedSeat=new URLSearchParams(location.hash.slice(1)).get('seat');
  const preview=window.parent!==window && roles.includes(requestedSeat);
  if(preview && requestedSeat!=='sun')soundOn=false;
  let snapshot=null;
  const privatePhases=['fortune','strategy','combat'];
  function mayAct(){
    if(!preview)return true;
    if(!snapshot||busy)return false;
    if(privatePhases.includes(stage))return !snapshot.locked.includes(human);
    return snapshot.actor===human && ['ready','observe','resolve'].includes(stage);
  }
  function submit(type,details={}){
    if(!mayAct())return;
    busy=true;
    parent.postMessage({type:'astral-action',action:{type,round:game.round,phase:stage,...details}},'*');
    renderHand();renderCommand();
  }
  let tipTimer;
  const byRole = role => game.players.find(p => p.role===role);
  const actor = () => preview?human:stage==='observe'?roles[seatIndex]:mode==='solo'?human:roles[seatIndex];
  const label = r => names[r]+'位';
  const two = n => String(n).padStart(2,'0');
  const here = () => byRole(actor());
  const button=(id,text,cls='primary',disabled=false)=>'<button type="button" class="'+cls+'" id="'+id+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
  const on=(id,handler)=>{const el=$(id);if(el)el.onclick=handler;};
  function note(lines){(Array.isArray(lines)?lines:[lines]).filter(Boolean).forEach(text=>log.push({round:game.round,text}));}
  function openSheet(type,kicker,html,closable=true){
    dialogType=type;$('dialog-kicker').textContent=kicker;$('dialog-content').innerHTML=html;$('close').hidden=!closable;
    if(!dialog.open)dialog.showModal();
  }
  function closeSheet(){dialog.close();dialogType='';}
  function setCaption(text){
    trayCaption=text;
    const line=$('tray-readout');
    if(line)line.textContent=text;
  }
  function arrangeSeats(){
    // Public hotseat phases share one perspective. During handoff, the incoming
    // player sees their cards at the near edge only after unlocking the screen.
    const privatePhase=['fortune','strategy','combat'].includes(stage);
    const near=preview||mode==='solo'?human:privatePhase?actor():'sun';
    if(near===viewSeat)return;
    const i=roles.indexOf(near);
    viewSeat=near;
    seatMap={near,left:roles[(i+1)%3],right:roles[(i+2)%3]};
    if(preview){tray.setSeats({near:'sun',left:'moon',right:'star'});tray.setViewer(human);}
    else tray.setSeats(seatMap);
  }
  function selectionForSeats(){
    if(busy||screenLocked||!mayAct())return null;
    const r=actor();
    if(stage==='observe'&&(mode==='local'||r===human))return {
      roles:roles.filter(s=>s!==r), selected:aim, verb:'瞄准', action:'aim'
    };
    if(stage==='combat'&&choice.action==='attack'&&!engine.combatOptions(game,r).double)
      return {roles:roles.filter(s=>s!==r),selected:choice.target,verb:'选择攻击目标',action:'target'};
    if(stage==='fortune'||stage==='strategy'){
      const card=chosenCard();
      if(card)return {roles:cardTargets(card.type),selected:choice.target,verb:'选择生效目标',action:'target'};
    }
    return null;
  }
  function refreshSeatControls(){
    const select=selectionForSeats();
    const active=preview?snapshot.actor:!screenLocked&&['observe','fortune','strategy','combat'].includes(stage)?actor():null;
    for(const role of roles){
      const tile=$('seat-'+role);
      if(!tile)continue;
      const available=Boolean(select?.roles.includes(role));
      tile.dataset.active=String(active===role);
      const badge=tile.querySelector('.seat-turn');
      const locked=preview&&privatePhases.includes(stage)&&snapshot.locked.includes(role);
      badge.hidden=!(stage==='observe'&&active===role)&&!locked;
      badge.textContent=locked?'已锁定':'掌骰';
      tile.dataset.picked=String(available&&select.selected===role);
      tile.classList.toggle('releasing',launching.includes(role));
      tile.classList.toggle('aimed-at',launchTarget===role);
      tile.classList.toggle('tipped',tippedRoles.includes(role));
      const pick=tile.querySelector('.seat-pick');
      pick.hidden=!available;
      if(available){
        pick.setAttribute('aria-label',select.verb+'：'+label(role));
        pick.setAttribute('aria-pressed',String(select.selected===role));
      }
    }

  }
  function dieText(role){
    const raw=faces[role],effective=byRole(role).die;
    return raw==null?'—':raw===effective?String(raw):raw+' → '+effective;
  }
  function renderTable(){
    arrangeSeats();
    $('round').innerHTML='第 <b>'+two(game.round)+'</b> 回合';
    $('mode-name').textContent=scoring().name+' / '+(preview?label(human)+'视角':mode==='solo'?'单人对双 AI':'三人同屏');
    $('seats').innerHTML=['left','right','near'].map(place=>{
      const role=seatMap[place],p=byRole(role),who=preview?(role===human?'你':'对手'):mode==='solo'?(role===human?'你':'AI'):'玩家 '+(roles.indexOf(role)+1);
      const count=preview?p.handCount:p.hand.length;
      const backs=place==='near'?'':'<div class="opponent-hand" aria-label="手牌 '+count+' 张">'+
        '<i aria-hidden="true"></i>'.repeat(count)+'<small>'+count+' 张</small></div>';
      const attacks=stage==='resolve'?(game.lastHits||[]).filter(hit=>hit.attacker===role):[];
      const revealed=stage==='resolve'?'<span class="seat-action">'+(attacks.length?'攻'+attacks.map(hit=>names[hit.target]).join('、'):'防守')+'</span>':'';
      return '<article class="seat" data-place="'+place+'" data-role="'+role+'" id="seat-'+role+'">'+
        '<div class="seat-portrait">'+art.role(role)+'</div><div class="seat-info"><div class="seat-name"><b>'+label(role)+'</b><small>'+who+'</small><span class="seat-turn" hidden>掌骰</span></div>'+
        '<div class="seat-stats"><span title="先达 7 点光辉获胜">☀ 光辉 '+p.light+'</span><span title="任一方达到 4 点黑暗，全员落败">◐ 黑暗 '+p.dark+'</span></div></div>'+
        '<div class="seat-die" id="die-'+role+'"></div>'+backs+revealed+'<button class="seat-pick" type="button" data-pick="'+role+'" hidden></button></article>';
    }).join('');
    roles.forEach(role=>{
      const el=$('die-'+role);
      const raw=faces[role],effective=byRole(role).die;
      el.textContent=dieText(role);
      el.setAttribute('aria-label',raw==null?label(role)+'待投':label(role)+'骰面 '+raw+'，有效点数 '+effective);
    });
    refreshSeatControls();
    setCaption(trayCaption);
    const step=stage==='ready'||stage==='rolling'?(preview&&snapshot.roll?.targetSeat?'observe':'opening'):stage;
    const current=roundSteps.findIndex(([id])=>id===step);
    $('track').innerHTML=roundSteps.map(([id,title],i)=>
      '<li data-step="'+id+'"'+(i===current?' class="active" aria-current="step"':i<current?' class="done"':'')+'>'+title+'</li>'
    ).join('');
  }
  function canUse(c,p){
    if(stage==='observe')return p.role===actor() && c.id===engine.observeOptions(game,p.role).extraCardId;
    return engine.cards[c.type].phase===stage&&(c.type!=='splitlight'||p.die>=2)&&(c.type!=='darkflow'||p.dark>0);
  }
  function hideHand(){return screenLocked||(mode==='local'&&['ready','rolling','observe','resolve'].includes(stage));}
  function renderHand(){
    const p=preview||mode==='solo'?byRole(human):here(),hidden=hideHand();
    $('hand-title').textContent=preview||mode==='solo'?'你的手牌':hidden?'暗置手牌':label(actor())+'手牌';
    $('hand-count').textContent=hidden?'暂时盖牌':p.hand.length+' / 5 张';
    if(hidden){$('hand').innerHTML='<p class="hand-note">交接时手牌已盖住。</p>';return;}
    if(!p.hand.length){$('hand').innerHTML='<p class="hand-note">手牌已用完，下回合补牌。</p>';return;}
    $('hand').innerHTML=p.hand.map(c=>{
      const d=engine.cards[c.type], playable=mayAct()&&canUse(c,p)&&!busy;
      return '<button type="button" class="card '+(choice.card===c.id?'selected':'')+'" data-phase="'+d.phase+'" data-card="'+c.id+'" aria-pressed="'+(choice.card===c.id)+'" aria-label="'+d.name+'，'+names[d.phase]+'牌，'+d.description+'" '+(playable?'':'disabled')+'><div class="card-art">'+art.card(c.type)+'</div><div class="card-copy"><small>'+names[d.phase]+'牌</small><b>'+d.name+'</b><p>'+d.description+'</p></div></button>';
    }).join('');
    $('hand').querySelectorAll('[data-card]').forEach((el,i)=>el.onclick=()=>{
      if(busy||screenLocked||!mayAct())return;
      const c=p.hand[i];
      if(stage==='observe'){tossAgain();return;}
      if(choice.card===c.id){choice={};renderHand();renderCommand();return;}
      chooseCard(c);
    });
  }
  function chooseCard(c){
    choice={card:c.id};fx.sound('card');renderHand();renderCommand();
    if(window.innerWidth<=730 && $('command').getBoundingClientRect().top<0)
      $('command').scrollIntoView({block:'nearest'});
  }
  function options(items,selected,attr='option'){
    return '<div class="choices">'+items.map(([value,title])=>'<button type="button" data-'+attr+'="'+value+'" aria-pressed="'+(value===selected)+'" class="'+(value===selected?'selected':'')+'">'+title+'</button>').join('')+'</div>';
  }
  function bindOptions(attr,fn){$('command').querySelectorAll('[data-'+attr+']').forEach(el=>el.onclick=()=>{if(!busy&&!screenLocked)fn(el.getAttribute('data-'+attr));});}
  function targetOptions(allowed){return options(allowed.map(r=>[r,label(r)]),choice.target,'target');}
  function chosenCard(){return here().hand.find(c=>c.id===choice.card);}
  function cardTargets(type){if(type==='purify')return roles;if(type==='moonshadow'||type==='darkflow')return roles.filter(r=>r!==actor());return [];}
  function renderCommand(){
    refreshSeatControls();
    const canvas=$('dice-table'),ready=stage==='ready'&&!busy&&mayAct();
    canvas.setAttribute('role',ready?'button':'img');
    canvas.tabIndex=ready?0:-1;
    canvas.style.cursor=ready?'pointer':'default';
    if(!ready && !busy && stage!=='rolling')canvas.setAttribute('aria-label','中央骰盘，点数见玩家席位');
    if(ready)canvas.setAttribute('aria-label','点击中央骰盘，三方开骰');
    const place=$('command'),r=actor(), p=here();
    $('active-seat').textContent=screenLocked?'交接中':stage==='resolve'?'公开结算':(mode==='local'&&stage==='ready'?'公开桌面':label(r)+' · '+passive[r]);
    const header=(title,text)=>'<h2>'+title+'</h2><p>'+text+'</p>';
    if(screenLocked){place.innerHTML='<h2>请交接设备</h2>';return;}
    if(preview && stage==='rolling'){
      const roller=snapshot.roll?.entries[0]?.seat;
      place.innerHTML=header(snapshot.roll?.targetSeat?label(roller)+'重投':'三方开骰','等待骰子停稳。');
      return;
    }
    if(preview && stage!=='resolve' && !mayAct()){
      const text=stage==='observe'?'等待'+label(snapshot.actor)+'选择重投或保留。':
        stage==='ready'?'三席就位，由日位开骰。':busy?'正在提交你的决定。':
        '已锁定 '+snapshot.locked.length+' / 3，三位都确认后揭晓。';
      place.innerHTML=header(privatePhases.includes(stage)&&!busy?'你的决定已锁定':'等待行动',text);
      return;
    }
    if(stage==='ready'||stage==='rolling'){
      
      place.innerHTML=header('三方开骰',stage==='rolling'?'等待三枚骰子停稳。':'点击中央骰盘，让三枚骰子同时入盘。落定后从日位开始决定是否重投。')+
        button('roll',stage==='rolling'?'等待落定…':'掷骰','primary',busy);
      on('roll',roll);return;
    }
    if(stage==='observe'){
      const budget=engine.observeOptions(game,r), other=roles.filter(s=>s!==r);
      const aiTurn=mode==='solo'&&r!==human;
      const settled=busy&&trayCaption.includes('重投落定');
      const title=label(r)+(settled?'掷骰落定':busy?'投骰中':'掌骰');
      const text=settled?trayCaption:busy?'骰子仍在运动，停稳后公布全桌点数。':aiTurn?'正在观察全桌骰面。':
        budget.free?'点对手席位瞄准，免费重投一次。被撞翻的骰子也会改点。':'可消耗一张重投牌追加最后一次投掷，也可保留点数。';
      place.innerHTML=header(title,text);
      if(busy||aiTurn)return;
      place.innerHTML+='<small>瞄准的骰子</small>'+options(other.map(s=>[s,label(s)+' · '+faces[s]+' 点']),aim,'aim')+
        button('reroll',budget.free?'重投'+names[r]+'骰':'使用重投牌再投')+button('keep','保留点数','secondary');
      bindOptions('aim',r=>{aim=r;renderCommand();});
      on('reroll',tossAgain);on('keep',()=>{if(preview){submit('keep');return;}note(label(r)+'保留当前骰面。');advanceObserver();});
      return;
    }
    if(stage==='resolve'){
      const result=engine.result(game);
      const title=result?(result.type==='loss'?'群星俱暗':result.type==='tie'?'同辉平局':label(result.roles[0])+'独赢'):'本轮已揭晓';
      let desc=result?(result.type==='loss'?result.roles.map(label).join('、')+'达到 4 点黑暗，全员落败。':result.roles.map(label).join('、')+'达到 7 点光辉。'):'已按攻值从低到高结算，同一目标的防御依次消耗。';
      place.innerHTML=header(title,desc)+ '<ul class="summary-lines">'+summary.map(v=>'<li>'+v+'</li>').join('')+'</ul>'+
        (preview&&!mayAct()?'<p>等待日位'+(result?'开启新局':'进入下一回合')+'。</p>':button('next',result?'再开一局':'进入下一回合','primary',busy));
      on('next',()=>{if(preview){submit('next');return;}if(result){startMatch(mode,human);}else newRound();});return;
    }
    if(stage==='combat'){
      const v=engine.combatOptions(game,r), enemy=roles.filter(other=>other!==r);
      let desc='骰面 '+p.die+'，位阶'+passive[r]+'。进攻时通常放弃防御。';
      if(!v.canAttack)desc='黑暗达到 2 点，本轮已锁定防御。';
      place.innerHTML=header('暗置攻防',desc)+options([...(v.canAttack?[['attack','进攻 '+v.attack]]:[]),['defend','防御 '+v.defend]],choice.action,'action')+
        (choice.action==='attack'?(v.double?'<p>双星将攻击其余两位。</p>':'<small>攻击目标</small>'+targetOptions(enemy)):'')+
        (choice.action==='attack'&&v.split?'<label class="split-choice">分给进攻的骰点 <select id="split">'+Array.from({length:p.die-1},(_,i)=>'<option '+(choice.split===i+1?'selected':'')+'>'+String(i+1)+'</option>').join('')+'</select></label>':'')+
        button('commit','锁定攻防','primary',busy||!choice.action||(choice.action==='attack'&&!choice.target&&!v.double));
      bindOptions('action',v=>{choice={action:v};renderCommand();});
      bindOptions('target',target=>{choice.target=target;renderCommand();});
      on('commit',()=>{const sel=$('split');if(sel)choice.split=Number(sel.value);if(choice.action==='attack'&&v.double)choice.target=enemy[0];commit();});
      return;
    }
    const eligible=p.hand.filter(c=>canUse(c,p)), card=chosenCard();
    const targetList=card?cardTargets(card.type):[];
    place.innerHTML=header('暗置'+names[stage]+'牌',eligible.length?fallback[stage]:'本阶段没有可用手牌。直接继续即可。')+
      (card?'<p><b>'+engine.cards[card.type].name+'</b> · '+engine.cards[card.type].description+'</p>':'')+
      (targetList.length?'<small>选择生效目标</small>'+targetOptions(targetList):'')+
      (card?button('commit','暗置这张牌','primary',busy||(targetList.length>0&&!choice.target))+button('pass','保留手牌','secondary',busy):button('pass',eligible.length?'保留手牌，跳过':'继续','primary',busy));
    bindOptions('target',target=>{choice.target=target;renderCommand();});
    on('commit',commit);on('pass',()=>{choice={};commit();});
  }
  function renderLog(){
    $('recent').innerHTML=log.slice(-3).reverse().map(l=>'<li><small>R'+two(l.round)+'</small> '+l.text+'</li>').join('');
  }
  function render(){renderTable();renderHand();renderCommand();renderLog();}
  function hideForHandoff(){
    screenLocked=true;choice={};render();
    openSheet('handoff','PASS THE TABLE','<h2>请交给'+label(actor())+'</h2><p>其他玩家请移开视线。接手设备后，查看自己的手牌并锁定'+names[stage]+'决定。</p>'+button('uncover','我是'+label(actor())+'，查看手牌'),false);
    on('uncover',()=>{screenLocked=false;closeSheet();render();});
  }
  function beginPhase(phase){
    stage=phase;plans={};choice={};seatIndex=0;
    if(mode==='solo')roles.filter(r=>r!==human).forEach(r=>{plans[r]=engine.ai(game,r,phase);});
    if(mode==='local'){hideForHandoff();return;}
    if(phase!=='combat'&&!here().hand.some(c=>canUse(c,here()))){
      // Resolve empty solo decisions without making the player confirm a pass.
      render();commit();return;
    }
    render();
  }
  function newRound(){
    clearTimeout(tipTimer);tippedRoles=[];launching=[];launchTarget=null;
    faces={};aim=null;seatIndex=0;stage='ready';
    tray.reset();arrangeSeats();
    setCaption('日、月、星就位，等待开骰。');
    engine.startRound(game,{physical:true});seatIndex=0;stage='ready';plans={};choice={};summary=[];busy=false;screenLocked=false;
    note('三方抽取新牌，准备掷骰。');render();
  }
  function startMatch(nextMode,nextHuman,nextFormat=format){
    matchGeneration++;fx.reset();if(dialog.open)closeSheet();
    mode=nextMode;human=nextHuman;format=nextFormat;game=engine.create(Math.random,format);log=[];newRound();
  }
  function visibleTray(){
    const el=$('dice-table'), rect=el.getBoundingClientRect();
    if(rect.top<0||rect.bottom>innerHeight)el.scrollIntoView({block:'center',behavior:'instant'});
  }
  function chooseAim(role){
    return roles.filter(r=>r!==role).sort((a,b)=>faces[b]-faces[a])[0];
  }
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function offerObservation(){
    const role=actor(), budget=engine.observeOptions(game,role);
    if(!budget.free&&budget.extraCardId==null){advanceObserver();return;}
    aim=chooseAim(role);render();
    if(mode!=='solo'||role===human)return;
    const gen=matchGeneration;
    await pause(420);
    if(gen!==matchGeneration||stage!=='observe'||actor()!==role)return;
    // Evaluate each opportunity only after the preceding seat's dice have settled.
    if(faces[role]<=2||(budget.free&&faces[aim]>=5&&faces[role]<5))await tossAgain();
    else {note(label(role)+'保留当前骰面。');advanceObserver();}
  }
  function advanceObserver(){
    seatIndex++;
    if(seatIndex===roles.length){
      engine.endObserve(game);beginPhase('fortune');return;
    }
    offerObservation();
  }
  async function castDice(entries,targetSeat){
    const generation=matchGeneration;
    try{
      const result=await tray.throwDice(entries,{targetSeat,onImpact:fx.impact,onLaunch:seat=>fx.launch([seat],seatMap)});
      if(generation!==matchGeneration||result.cancelled)return null;
      if(result.voidThrows)note('有骰子未能在盘内平稳落定，已自动补掷。');
      return result;
    }catch(error){
      if(generation!==matchGeneration)return null;
      if(error.code!=='DICE_NO_VALID_LANDING')console.error(error);
      busy=false;launching=[];launchTarget=null;
      if(stage==='rolling')stage='ready';
      if(stage==='observe'&&mode==='solo'&&actor()!==human){
        note(label(actor())+'未取得有效落点，保留原骰面。');advanceObserver();
      }else{
        setCaption('本次未能取得有效落点，可以重新投掷。');render();
      }
      return null;
    }
  }
  async function roll(){
    if(busy||stage!=='ready')return;
    if(preview){submit('open');return;}
    busy=true;stage='rolling';launching=[...roles];setCaption('三方开骰 · 等待骰子落定');renderCommand();
    visibleTray();
    const result=await castDice(roles.map(seat=>({seat})));
    if(!result)return;
    launching=[];faces={...result.values};engine.applyOpeningFaces(game,faces);
    const line='开骰落定 · '+roles.map(r=>label(r)+' '+faces[r]).join(' / ');
    setCaption(line);note(line);
    stage='observe';seatIndex=0;busy=false;offerObservation();
  }
  async function tossAgain(){
    if(busy||stage!=='observe')return;
    if(preview){submit('reroll',{target:aim||chooseAim(human)});return;}
    const role=actor(), budget=engine.observeOptions(game,role);
    if(!budget.free&&budget.extraCardId==null)return;
    const target=aim||chooseAim(role), before={...faces};
    busy=true;launching=[role];launchTarget=target;setCaption(label(role)+'朝'+label(target)+'的骰子抛出');renderCommand();
    visibleTray();
    const result=await castDice([{seat:role}],target);
    if(!result)return;
    const card=budget.free?null:budget.extraCardId;
    launching=[];launchTarget=null;clearTimeout(tipTimer);
    tippedRoles=roles.filter(r=>r!==role&&before[r]!==result.values[r]);
    tipTimer=setTimeout(()=>{tippedRoles=[];refreshSeatControls();},1350);
    const lines=engine.applyReroll(game,role,card,result.values);
    faces={...result.values};note(lines);
    const changed=roles.filter(r=>r===role||before[r]!==faces[r]).map(r=>{
      const prefix=r===role?'':'碰撞 · ';
      return prefix+label(r)+' '+before[r]+' → '+faces[r];
    });
    setCaption(label(role)+'重投落定　'+changed.join('　/　'));
    busy=false;render();offerObservation();
  }
  async function commit(){
    if(busy||screenLocked||stage==='resolve'||stage==='ready')return;
    if(preview){submit('lock',{plan:{...choice}});return;}
    busy=true;const generation=matchGeneration, role=actor(), phase=stage, card=chosenCard();
    plans[role]={...choice};
    if(card){
      const el=$('hand').querySelector('.card.selected');if(el)await fx.flip(el);
      if(generation!==matchGeneration)return;
    }
    if(mode==='local'&&seatIndex<2){seatIndex++;busy=false;hideForHandoff();return;}
    // Only resolve after all three seats have locked in their choice.
    const fn={fortune:engine.resolveFortune,strategy:engine.resolveStrategy,combat:engine.resolveCombat}[phase];
    const lines=fn(game,plans)||[];
    note(lines);choice={};
    if(phase==='combat'){
      summary=lines;stage='resolve';screenLocked=false;render();
      for(const hit of game.lastHits||[]){
        const kind=hit.broke?'break':'block';
        await fx.hit($('seat-'+hit.target),kind,$('seat-'+hit.attacker));
        if(generation!==matchGeneration)return;
      }
      const end=engine.result(game);fx.sound(end?(end.type==='loss'?'loss':'win'):'phase');
      busy=false;renderCommand();return;
    }
    busy=false;fx.sound('phase');beginPhase(phases[phases.indexOf(phase)+1]);
  }
  function rules(){
    const steps=[
      '每回合先补 2 张手牌，最多持有 5 张。三方从各自席位向方形骰盘投出一枚六面骰。飞出盘外或斜靠而无法判面的投掷作废，自动补掷。',
      '按日、月、星顺序，各自保留骰面或瞄准对手免费重投一次。用完免费机会后，可弃一张重投牌追加一次。即使已经行动过，你的骰子被撞翻也要改用新的朝上点数。',
      '每人可暗置一张运势牌，调整或保护有效点数。三方锁定后一起结算。席位上的箭头显示原始骰面与修正后的有效点数。',
      '每人可暗置一张战术牌，为攻防或结算做准备。两次出牌都可以跳过。',
      '暗选进攻一名对手或防守。日位进攻 +2，月位防御 +2，星位攻防各 +1。黑暗达到 2 时必须防守，本轮使用破暗可解除限制。',
      '三方一起揭晓。对同一目标的攻击按攻值由低到高依次消耗防御。破防者得 '+scoring().gain+' 光辉，目标加 1 黑暗。未破防时攻击者加 1 黑暗'+(scoring().blockGain?'，格挡者得 '+scoring().blockGain+' 光辉':'')+'。三人全防则各加 1 黑暗。'
    ];
    const list=roundSteps.map(([,title],i)=>'<li><b>'+title+'</b> · '+steps[i]+'</li>').join('');
    openSheet('rules','RULEBOOK','<h2>星盘手册</h2><p>率先达到 <b>7 光辉</b> 获胜。任一席达到 <b>4 黑暗</b>，全员落败。同轮先判黑暗，多席同时达成光辉目标则平局。</p><ol>'+list+'</ol><p>本局采用'+scoring().name+'，夺辉破防获得 '+scoring().stealGain+' 光辉。三人同屏时，秘密决定前请交接设备。</p>'+button('back','回到牌桌'));
    on('back',closeSheet);
  }
  function settings(){
    let nextMode=mode,nextHuman=human,nextFormat=format;
    const show=()=>{
      openSheet('settings','TABLE SETTINGS','<h2>对局设置</h2><p>开启新局会清空当前对局。</p><h3>参与方式</h3>'+options([['solo','单人对两位 AI'],['local','三人同屏轮流']],nextMode,'mode')+(nextMode==='solo'?'<h3>你的位阶</h3>'+options(roles.map(r=>[r,label(r)+' · '+passive[r]]),nextHuman,'role'):'<p>请三位玩家共用此设备。秘密出牌前会出现交接屏。</p>')+'<h3>计分规则</h3>'+options(Object.entries(engine.formats).map(([id,f])=>[id,f.name]),nextFormat,'format')+'<p>破防 +'+engine.formats[nextFormat].gain+' 光辉，成功格挡 +'+engine.formats[nextFormat].blockGain+' 光辉。</p>'+button('start-new','开启新局')+button('cancel','继续当前对局','secondary'));
      dialog.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{nextMode=b.dataset.mode;show();});
      dialog.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{nextHuman=b.dataset.role;show();});
      dialog.querySelectorAll('[data-format]').forEach(b=>b.onclick=()=>{nextFormat=b.dataset.format;show();});
      on('start-new',()=>startMatch(nextMode,nextHuman,nextFormat));on('cancel',closeSheet);
    };show();
  }
  on('history',()=>openSheet('history','PUBLIC RECORD','<h2>公开记录</h2><ol class="history-list">'+log.map(l=>'<li><small>R'+two(l.round)+'</small> '+l.text+'</li>').join('')+'</ol>'));
  on('rules',rules);on('settings',settings);on('close',closeSheet);
  dialog.addEventListener('cancel',e=>{if(dialogType==='handoff')e.preventDefault();});
  function audioLabel(){$('sound').textContent=soundOn?'音效开':'音效关';$('sound').setAttribute('aria-pressed',soundOn);}
  on('sound',()=>{soundOn=!soundOn;if(!preview)store.write('sound',soundOn);fx.audio(soundOn);audioLabel();if(soundOn)fx.sound('press');});
  function unlockAudio(){
    if(soundOn)fx.audio(true);
    document.removeEventListener('pointerdown',unlockAudio);
    document.removeEventListener('keydown',unlockAudio);
  }
  document.addEventListener('pointerdown',unlockAudio);
  document.addEventListener('keydown',unlockAudio);
  function pickSeat(role){
    const select=selectionForSeats();
    if(!select?.roles.includes(role))return false;
    if(select.action==='aim')aim=role;
    else choice.target=role;
    fx.sound('press');renderCommand();
    return true;
  }
  $('seats').addEventListener('click',event=>{
    const pick=event.target.closest('button[data-pick]');
    if(pick&&pickSeat(pick.dataset.pick))pick.focus({preventScroll:true});
  });
  const diceCanvas=$('dice-table');
  const skyCanvas=$('tray-sky');
  let skySize='', skyTimer;
  function paintSky(){
    const {width,height}=skyCanvas.getBoundingClientRect();
    const size=[width,height,Math.min(window.devicePixelRatio||1,2)].join('/');
    if(!width||!height)return;
    if(size!==skySize){
      window.TrayNightSky.paint(skyCanvas);
      skySize=size;
    }
  }
  function queueSkyResize(){
    clearTimeout(skyTimer);
    skyTimer=setTimeout(paintSky,90);
  }
  paintSky();
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(queueSkyResize).observe(skyCanvas);
  window.addEventListener('resize',queueSkyResize);
  diceCanvas.addEventListener('click',()=>{if(stage==='ready'&&!busy)roll();});
  diceCanvas.addEventListener('keydown',event=>{
    if(stage==='ready'&&!busy&&(event.key==='Enter'||event.key===' ')){
      event.preventDefault();roll();
    }
  });
  tray.attach(diceCanvas);
  $('seal').innerHTML=art.seal();audioLabel();
  function receiveView(view,error){
    if(view.you!==requestedSeat)return;
    const before=snapshot;
    const changedRound=!before||view.round!==before.round;
    const changedPhase=changedRound||before.stage!==view.stage||before.actor!==view.actor;
    snapshot=view;game=view;human=view.you;format=view.format;stage=view.stage;
    faces=view.faces;summary=view.summary;log=view.log;busy=false;
    if(changedPhase){
      choice={};aim=stage==='observe'&&view.actor===human?chooseAim(human):null;
    }
    if(!before||changedRound)tray.reset();
    arrangeSeats();
    const cast=view.roll;
    launching=cast?cast.entries.map(d=>d.seat):[];
    launchTarget=cast?.targetSeat||null;
    if(cast){
      if(before?.roll?.id!==cast.id){
        tray.playRecorded(cast.replay,{startedAt:cast.startedAt,onImpact:fx.impact,onLaunch:seat=>fx.launch([seat],seatMap)});
      }
      setCaption(launchTarget?label(launching[0])+'瞄准'+label(launchTarget)+'重投。':'三方开骰，等待落定。');
    }else{
      if(changedRound||before?.roll||!before)tray.restore(view.dice);
      setCaption(error||view.log.at(-1)?.text||'三席就位，等待开骰。');
    }
    document.querySelector('main').hidden=false;
    render();
    if(stage==='resolve'&&before&&before.stage!=='resolve'){
      const sequence=async()=>{
        for(const hit of view.lastHits){
          if(snapshot.round!==view.round||snapshot.stage!=='resolve')break;
          await fx.hit($('seat-'+hit.target),hit.broke?'break':'block',$('seat-'+hit.attacker));
        }
      };
      sequence();
    }
  }
  if(preview){
    mode='preview';human=requestedSeat;document.body.classList.add('player-preview');
    $('views').hidden=true;$('settings').hidden=true;
    document.querySelector('main').hidden=true;
    document.title=label(human)+' · 日月星';
    window.addEventListener('message',event=>{
      if(event.source===parent&&event.data?.type==='astral-view')receiveView(event.data.view,event.data.error);
    });
    parent.postMessage({type:'astral-ready'},'*');
  }else{
    startMatch('solo','sun');
    on('views',()=>{location.hash='compare';});
  }
})();
