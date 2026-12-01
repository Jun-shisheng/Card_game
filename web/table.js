'use strict';
(() => {
  const engine = window.AstralEngine;
  const art = window.SolarArt;
  const fx = window.AstroFX;
  const tray = window.DiceTable;
  const $ = id => document.getElementById(id);
  const roles = ['sun', 'moon', 'star'];
  const phases = ['observe','fortune','strategy','combat','resolve'];
  const names = {sun:'日',moon:'月',star:'星',observe:'观星',fortune:'运势',strategy:'天弈',combat:'攻防',resolve:'结算'};
  const passive = {sun:'进攻 +2',moon:'防御 +2',star:'攻防 +1'};
  const fallback = {fortune:'可从手牌中暗置一张运势牌。三方选好后，公开有效点数。',strategy:'可从手牌中暗置一张战术牌，改变接下来的攻防。'};
  const store = {read(key,defaultValue){try{return JSON.parse(localStorage.getItem('astral.'+key))??defaultValue;}catch{return defaultValue;}},write(key,value){try{localStorage.setItem('astral.'+key,JSON.stringify(value));}catch{}}};
  const dialog = $('dialog');
  let format='standard';
  const scoring = () => engine.formats[format];
  let game, mode='solo', human='sun', stage='ready', seatIndex=0, faces={}, trayCaption='', aim=null;
  let plans={}, choice={}, log=[], screenLocked=false, busy=false, soundOn=store.read('sound',true)===true;
  let summary=[], matchGeneration=0, dialogType='';
  let viewSeat=null, seatMap, launching=[], launchTarget=null, tippedRoles=[];
  let tipTimer;
  const byRole = role => game.players.find(p => p.role===role);
  const actor = () => stage==='observe'?roles[seatIndex]:mode==='solo'?human:roles[seatIndex];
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
    const near=mode==='solo'?human:privatePhase?actor():'sun';
    if(near===viewSeat)return;
    const i=roles.indexOf(near);
    viewSeat=near;
    seatMap={near,left:roles[(i+1)%3],right:roles[(i+2)%3]};
    tray.setSeats(seatMap);
  }
  function selectionForSeats(){
    if(busy||screenLocked)return null;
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
    const active=!screenLocked&&['observe','fortune','strategy','combat'].includes(stage)?actor():null;
    for(const role of roles){
      const tile=$('seat-'+role);
      if(!tile)continue;
      const available=Boolean(select?.roles.includes(role));
      tile.dataset.active=String(active===role);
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
  function renderTable(){
    arrangeSeats();
    $('round').innerHTML='第 <b>'+two(game.round)+'</b> 回合';
    $('mode-name').textContent=scoring().name+' / '+(mode==='solo'?'单人对双 AI':'三人同屏');
    $('seats').innerHTML=['left','right','near'].map(place=>{
      const role=seatMap[place],p=byRole(role),who=mode==='solo'?(role===human?'你':'AI'):'玩家 '+(roles.indexOf(role)+1);
      const backs=place==='near'?'':'<div class="opponent-hand" aria-label="手牌 '+p.hand.length+' 张">'+
        '<i aria-hidden="true"></i>'.repeat(p.hand.length)+'<small>'+p.hand.length+' 张</small></div>';
      const attacks=stage==='resolve'?(game.lastHits||[]).filter(hit=>hit.attacker===role):[];
      const revealed=stage==='resolve'?'<span class="seat-action">'+(attacks.length?'攻'+attacks.map(hit=>names[hit.target]).join('、'):'防守')+'</span>':'';
      return '<article class="seat" data-place="'+place+'" data-role="'+role+'" id="seat-'+role+'">'+
        '<div class="seat-portrait">'+art.role(role)+'</div><div class="seat-info"><div class="seat-name"><b>'+label(role)+'</b><small>'+who+'</small></div>'+
        '<div class="seat-stats"><span title="先达 7 点光辉获胜">☀ 光辉 '+p.light+'</span><span title="任一方达到 4 点黑暗，全员落败">◐ 黑暗 '+p.dark+'</span></div></div>'+
        '<div class="seat-die" id="die-'+role+'"></div>'+backs+revealed+'<button class="seat-pick" type="button" data-pick="'+role+'" hidden></button></article>';
    }).join('');
    roles.forEach(role=>{
      const el=$('die-'+role);
      const raw=faces[role],effective=byRole(role).die;
      el.textContent=raw==null?'—':raw===effective?String(raw):raw+' → '+effective;
      el.setAttribute('aria-label',raw==null?label(role)+'待投':label(role)+'骰面 '+raw+'，有效点数 '+effective);
    });
    refreshSeatControls();
    setCaption(trayCaption);
    const current=stage==='ready'||stage==='rolling'?0:phases.indexOf(stage);
    $('track').innerHTML=phases.map((p,i)=>'<span class="'+(i===current?'active':i<current?'done':'')+'">'+two(i+1)+' '+names[p]+'</span>').join('');
  }
  function canUse(c,p){
    if(stage==='observe')return p.role===actor() && c.id===engine.observeOptions(game,p.role).extraCardId;
    return engine.cards[c.type].phase===stage&&(c.type!=='splitlight'||p.die>=2)&&(c.type!=='darkflow'||p.dark>0);
  }
  function hideHand(){return screenLocked||(mode==='local'&&['ready','rolling','observe','resolve'].includes(stage));}
  function renderHand(){
    const p=mode==='solo'?byRole(human):here(),hidden=hideHand();
    $('hand-title').textContent=mode==='solo'?'你的手牌':hidden?'暗置手牌':label(actor())+'手牌';
    $('hand-count').textContent=hidden?'暂时盖牌':p.hand.length+' / 5 张';
    if(hidden){$('hand').innerHTML='<p class="hand-note">交接时手牌已盖住。</p>';return;}
    if(!p.hand.length){$('hand').innerHTML='<p class="hand-note">手牌已用完，下回合补牌。</p>';return;}
    $('hand').innerHTML=p.hand.map(c=>{
      const d=engine.cards[c.type], playable=canUse(c,p)&&!busy;
      return '<button type="button" class="card '+(choice.card===c.id?'selected':'')+'" data-phase="'+d.phase+'" data-card="'+c.id+'" aria-pressed="'+(choice.card===c.id)+'" aria-label="'+d.name+'，'+names[d.phase]+'牌，'+d.description+'" '+(playable?'':'disabled')+'><div class="card-art">'+art.card(c.type)+'</div><div class="card-copy"><small>'+names[d.phase]+'牌</small><b>'+d.name+'</b><p>'+d.description+'</p></div></button>';
    }).join('');
    $('hand').querySelectorAll('[data-card]').forEach((el,i)=>el.onclick=()=>{
      if(busy||screenLocked)return;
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
    const canvas=$('dice-table'),ready=stage==='ready'&&!busy;
    canvas.setAttribute('role',ready?'button':'img');
    canvas.tabIndex=ready?0:-1;
    canvas.style.cursor=ready?'pointer':'default';
    if(ready)canvas.setAttribute('aria-label','点击中央骰盘，三方开骰');
    const place=$('command'),r=actor(), p=here();
    $('active-seat').textContent=screenLocked?'交接中':stage==='resolve'?'公开结算':(mode==='local'&&stage==='ready'?'公开桌面':label(r)+' · '+passive[r]);
    const header=(title,text)=>'<h2>'+title+'</h2><p>'+text+'</p>';
    if(screenLocked){place.innerHTML='<h2>请交接设备</h2>';return;}
    if(stage==='ready'||stage==='rolling'){
      
      place.innerHTML=header('三方入盘',stage==='rolling'?'等待三枚骰子停稳。':'点击骰盘开骰。停稳后，三方轮流选择重投。')+
        button('roll',stage==='rolling'?'等待落定…':'掷骰','primary',busy);
      on('roll',roll);return;
    }
    if(stage==='observe'){
      const budget=engine.observeOptions(game,r), other=roles.filter(s=>s!==r);
      const aiTurn=mode==='solo'&&r!==human;
      const settled=busy&&trayCaption.includes('重投落定');
      const title=label(r)+(settled?'掷骰落定':busy?'投骰中':'掌骰');
      const text=settled?trayCaption:busy?'骰子仍在运动，停稳后公布全桌点数。':aiTurn?'正在观察全桌骰面。':
        budget.free?'每轮可免费重投一次。被撞翻的骰子按新点数结算。':'可消耗一张重投牌再投一次，也可交给下一位。';
      place.innerHTML=header(title,text);
      if(busy||aiTurn)return;
      place.innerHTML+='<small>瞄准的骰子</small>'+options(other.map(s=>[s,label(s)+' · '+faces[s]+' 点']),aim,'aim')+
        button('reroll',budget.free?'重投'+names[r]+'骰':'使用重投牌再投')+button('keep','保留点数','secondary');
      bindOptions('aim',r=>{aim=r;renderCommand();});
      on('reroll',tossAgain);on('keep',()=>{note(label(r)+'保留当前骰面。');advanceObserver();});
      return;
    }
    if(stage==='resolve'){
      const result=engine.result(game);
      const title=result?(result.type==='loss'?'群星俱暗':result.type==='tie'?'同辉平局':label(result.roles[0])+'独赢'):'本轮已揭晓';
      let desc=result?(result.type==='loss'?result.roles.map(label).join('、')+'达到 4 点黑暗，全员落败。':result.roles.map(label).join('、')+'达到 7 点光辉。'):'已按攻值从低到高结算，同一目标的防御依次消耗。';
      place.innerHTML=header(title,desc)+ '<ul class="summary-lines">'+summary.map(v=>'<li>'+v+'</li>').join('')+'</ul>'+
        button('next',result?'再开一局':'进入下一回合','primary',busy);
      on('next',()=>{if(result){startMatch(mode,human);}else newRound();});return;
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
    place.innerHTML=header(names[stage]+'阶段',fallback[stage])+
      (!eligible.length?'<p class="aside-note">本阶段无可用手牌。</p>':'')+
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
    tray.set(roles.map((seat,i)=>({seat,value:[3,5,2][i]})));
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
  async function roll(){
    if(busy||stage!=='ready')return;
    const generation=matchGeneration;
    busy=true;stage='rolling';launching=[...roles];setCaption('三方开骰 · 等待骰子落定');renderCommand();
    visibleTray();
    const result=await tray.throwDice(roles.map(seat=>({seat})),{onImpact:fx.impact,onLaunch:seat=>fx.launch([seat],seatMap)});
    if(result.cancelled||generation!==matchGeneration)return;
    launching=[];faces={...result.values};engine.applyOpeningFaces(game,faces);
    const line='开骰落定 · '+roles.map(r=>label(r)+' '+faces[r]).join(' / ');
    setCaption(line);note(line);
    stage='observe';seatIndex=0;busy=false;offerObservation();
  }
  async function tossAgain(){
    if(busy||stage!=='observe')return;
    const role=actor(), budget=engine.observeOptions(game,role);
    if(!budget.free&&budget.extraCardId==null)return;
    const target=aim||chooseAim(role), before={...faces}, generation=matchGeneration;
    busy=true;launching=[role];launchTarget=target;setCaption(label(role)+'朝'+label(target)+'的骰子抛出');renderCommand();
    visibleTray();
    const result=await tray.throwDice([{seat:role}],{targetSeat:target,onImpact:fx.impact,onLaunch:seat=>fx.launch([seat],seatMap)});
    if(result.cancelled||generation!==matchGeneration)return;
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
    renderTable();renderLog();renderCommand();
    await pause(680);
    if(generation!==matchGeneration||stage!=='observe'||actor()!==role)return;
    busy=false;offerObservation();
  }
  async function commit(){
    if(busy||screenLocked||stage==='resolve'||stage==='ready')return;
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
        await fx.hit($('seat-'+hit.target),hit.broke?'break':'block',$('seat-'+hit.attacker));
        if(generation!==matchGeneration)return;
      }
      const end=engine.result(game);fx.sound(end?(end.type==='loss'?'loss':'win'):'phase');
      busy=false;renderCommand();return;
    }
    busy=false;fx.sound('phase');beginPhase(phases[phases.indexOf(phase)+1]);
  }
  function rules(){
    openSheet('rules','RULEBOOK','<h2>星盘手册</h2><p>三位争先达到 <b>7 光辉</b>。任一位达到 <b>4 黑暗</b>，全员落败。同轮先判黑暗，多位同时达标则平局。</p><ol><li><b>观星</b> · 三枚 D6 抛入同一骰盘。按日、月、星顺序，每位可保留点数或免费重投一次，再花一张重投牌可追加一次。瞄准对手只是投掷方向；任何被撞翻的骰子都按新的朝上面计点。</li><li><b>运势</b> · 秘密改变或保护有效点数。各玩家席位用箭头显示从物理骰面到修正点数的变化，每阶段每人最多一张牌。</li><li><b>天弈</b> · 暗置战术，准备干预攻防或黑暗。</li><li><b>攻防</b> · 选目标进攻，或专心防御。日攻 +2，月守 +2，星攻守各 +1。黑暗达 2 时须防守，破暗可解锁进攻。</li><li><b>结算</b> · 对同一位的攻击按点数升序消耗防御。攻大于剩余防御则破防，攻击者得 '+scoring().gain+' 光辉，对方得 1 黑暗。未破防时攻击者得 1 黑暗'+(scoring().blockGain?'，格挡者得 '+scoring().blockGain+' 光辉':'')+'。三人全防，每人加 1 黑暗。</li></ol><p>本局采用'+scoring().name+'，夺辉破防获得 '+scoring().stealGain+' 光辉。每轮各补 2 张至上限 5 张。本机三人模式用交接屏保护暗置选择。</p>'+button('back','回到牌桌'));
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
  on('sound',()=>{soundOn=!soundOn;store.write('sound',soundOn);fx.audio(soundOn);audioLabel();if(soundOn)fx.sound('press');});
  function unlockAudio(){
    if(soundOn)fx.audio(true);
    document.removeEventListener('pointerdown',unlockAudio);
    document.removeEventListener('keydown',unlockAudio);
  }
  document.addEventListener('pointerdown',unlockAudio);
  document.addEventListener('keydown',unlockAudio);
  $('seats').addEventListener('click',event=>{
    const pick=event.target.closest('button[data-pick]');
    if(!pick)return;
    const select=selectionForSeats(),role=pick.dataset.pick;
    if(!select?.roles.includes(role))return;
    if(select.action==='aim')aim=role;
    else choice.target=role;
    fx.sound('press');renderCommand();
    $('seat-'+role).querySelector('.seat-pick')?.focus({preventScroll:true});
  });
  const diceCanvas=$('dice-table');
  const skyCanvas=$('tray-sky');
  let skySize='', skyTimer;
  function paintSky(){
    const {width,height}=skyCanvas.getBoundingClientRect();
    const size=[width,height,Math.min(window.devicePixelRatio||1,2)].join('/');
    if(!width||!height||size===skySize)return;
    window.TrayNightSky.paint(skyCanvas);
    art.horizon(skyCanvas,width,height);
    skySize=size;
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
  $('seal').innerHTML=art.seal();audioLabel();startMatch('solo','sun');
})();
