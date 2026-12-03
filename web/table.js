'use strict';
(() => {
  const engine = window.AstralEngine;
  const art = window.SolarArt;
  const fx = window.AstroFX;
  const tray = window.DiceTable;
  const arrival = window.TableArrival;
  const $ = id => document.getElementById(id);
  const roles = ['sun', 'moon', 'star'];
  const names = {sun:'日',moon:'月',star:'星',observe:'重投',fortune:'运势',strategy:'战术',combat:'攻防',resolve:'结算'};
  const roundSteps = [
    ['opening','开骰'],['observe','重投'],['fortune','运势牌'],['strategy','战术牌'],['combat','攻防'],['resolve','结算']
  ];
  const phases = roundSteps.map(([id])=>id);
  const passive = {sun:'进攻 +2',moon:'防御 +2',star:'攻防 +1'};
  const store = {read(key,defaultValue){try{return JSON.parse(localStorage.getItem('astral.'+key))??defaultValue;}catch{return defaultValue;}},write(key,value){try{localStorage.setItem('astral.'+key,JSON.stringify(value));}catch{}}};
  const dialog = $('dialog');
  let format='standard';
  const scoring = () => engine.formats[format];
  let game, mode='solo', human='sun', stage='ready', seatIndex=0, faces={}, trayCaption='', aim=null;
  let plans={}, choice={}, log=[], screenLocked=false, busy=false, soundOn=store.read('sound',true)===true;
  let summary=[], matchGeneration=0, dialogType='';
  const starterLineup={sun:'fool',moon:'temperance',star:'magician'};
  let matchLineup=null;
  let viewSeat=null, seatMap, launching=[], launchTarget=null, priorFaces={};
  const requestedSeat=new URLSearchParams(location.hash.slice(1)).get('seat');
  const preview=window.parent!==window && roles.includes(requestedSeat);
  if(preview && requestedSeat!=='sun')soundOn=false;
  let snapshot=null, previewSuspended=false;
  const privatePhases=['fortune','strategy','combat'];
  const living=()=>engine.activeRoles(game);
  const opponents=role=>living().filter(other=>other!==role);
  const fieldName=()=>living().length===2?'两席':'三席';
  const diceCount=()=>living().length===2?'两枚':'三枚';
  const isSpectator=()=>mode!=='local'&&!living().includes(human);
  function mayAct(){
    if(!preview)return true;
    if(!snapshot||busy)return false;
    if(privatePhases.includes(stage))return !isSpectator()&&!snapshot.locked.includes(human);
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
  const actor = () => preview?human:stage==='observe'||mode==='local'?(living()[seatIndex]||living()[0]||'sun'):human;
  const label = r => names[r]+'位';
  const characterMark = id => '<span class="character-mark" data-arcana="'+id+'" aria-hidden="true">'+window.TarotArt.mark(id)+'</span>';
  const two = n => String(n).padStart(2,'0');
  const here = () => byRole(actor());
  const button=(id,text,cls='primary',disabled=false)=>'<button type="button" class="'+cls+'" id="'+id+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
  const on=(id,handler)=>{const el=$(id);if(el)el.onclick=handler;};
  function note(lines){(Array.isArray(lines)?lines:[lines]).filter(Boolean).forEach(text=>log.push({round:game.round,text}));}
  function openSheet(type,kicker,html,closable=true){
    dialogType=type;$('dialog-kicker').textContent=kicker;$('dialog-content').innerHTML=html;$('close').hidden=!closable;
    const heading=$('dialog-content').querySelector('h2');
    if(heading)heading.id='dialog-title';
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
  function markReroll(before,after){
    clearTimeout(tipTimer);
    priorFaces=Object.fromEntries(roles.filter(role=>Number.isInteger(before[role])&&before[role]!==after[role]).map(role=>[role,before[role]]));
    if(!Object.keys(priorFaces).length)return;
    tipTimer=setTimeout(()=>{priorFaces={};refreshSeatControls();},1500);
  }
  function selectionForSeats(){
    if(busy||screenLocked||!mayAct()||isSpectator())return null;
    const r=actor();
    if(stage==='observe'&&(mode==='local'||r===human))return {
      roles:opponents(r), selected:aim, verb:'瞄准', action:'aim'
    };
    if(stage==='combat'){
      const options=engine.combatOptions(game,r);
      if((options.mustAttack||choice.action==='attack')&&!options.double)
        return {roles:opponents(r),selected:choice.target,verb:'选择攻击目标',action:'target'};
    }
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
      tile.dataset.active=String(active===role&&living().includes(role));
      const badge=tile.querySelector('.seat-turn');
      const locked=preview&&privatePhases.includes(stage)&&snapshot.locked.includes(role);
      badge.hidden=!(stage==='observe'&&active===role)&&!locked;
      badge.textContent=locked?'已锁定':'掌骰';
      tile.dataset.picked=String(available&&select.selected===role);
      tile.classList.toggle('releasing',launching.includes(role));
      tile.classList.toggle('aimed-at',launchTarget===role);
      const die=$('die-'+role),previous=priorFaces[role],raw=faces[role],effective=byRole(role).die;
      const showChange=previous!==undefined&&raw===effective&&!launching.length&&['observe','fortune'].includes(stage);
      tile.classList.toggle('tipped',showChange);
      if(showChange)die.dataset.prior=previous;else delete die.dataset.prior;
      die.setAttribute('aria-label',!living().includes(role)?label(role)+'已出局':showChange?label(role)+'骰面由 '+previous+' 变为 '+raw:raw==null?label(role)+'待投':label(role)+'骰面 '+raw+'，有效点数 '+effective);
      const pick=tile.querySelector('.seat-pick');
      pick.hidden=!available;
      if(available){
        pick.setAttribute('aria-label',select.verb+'：'+label(role));
        pick.setAttribute('aria-pressed',String(select.selected===role));
      }
    }

  }
  function dieText(role){
    if(!living().includes(role))return '—';
    const raw=faces[role],effective=byRole(role).die;
    return raw==null?'—':raw===effective?String(raw):raw+' → '+effective;
  }
  function renderTable(){
    arrangeSeats();
    if(stage==='ready')tray.showReady(living());
    $('round').innerHTML='第 <b>'+two(game.round)+'</b> 回合';
    $('mode-name').textContent=(game.players.some(p=>p.character)?'人物局':scoring().name)+' / '+(preview?label(human)+'视角':mode==='solo'?'单人对双 AI':'三人同屏');
    $('seats').innerHTML=['left','right','near'].map(place=>{
      const role=seatMap[place],p=byRole(role),who=preview?(role===human?'你':'对手'):mode==='solo'?(role===human?'你':'AI'):'玩家 '+(roles.indexOf(role)+1);
      const out=!living().includes(role);
      const count=preview?p.handCount:p.hand.length+(stage==='combat'&&p.tactic?1:0);
      const person=p.character&&engine.characters[p.character];
      const identity=person?'<span class="seat-character" data-spent="'+Boolean(p.abilityUsed)+'" title="'+person.name+' · '+person.ability+' · '+(p.abilityUsed?'本局已用':'本局可用一次')+'">'+characterMark(p.character)+person.name+'<small>'+(p.abilityUsed?'已用':'未用')+'</small></span>':'';
      const backs=place==='near'||out?'':'<div class="opponent-hand" aria-label="手牌 '+count+' 张">'+
        '<i aria-hidden="true"></i>'.repeat(count)+'<small>'+count+' 张</small></div>';
      const attacks=stage==='resolve'?(game.lastHits||[]).filter(hit=>hit.attacker===role):[];
      const revealed=out?'<span class="seat-action">已出局</span>':stage==='resolve'?'<span class="seat-action">'+(attacks.length?'攻'+attacks.map(hit=>names[hit.target]).join('、'):'防守')+'</span>':'';
      return '<article class="seat" data-out="'+out+'" data-place="'+place+'" data-role="'+role+'" id="seat-'+role+'">'+
        '<div class="seat-portrait" title="'+label(role)+' · '+passive[role]+'">'+art.role(role)+'</div><div class="seat-info"><div class="seat-name"><b>'+label(role)+'</b><small>'+who+'</small>'+(place==='near'&&!person?'<span class="seat-trait">'+passive[role]+'</span>':'')+'<span class="seat-turn" hidden>掌骰</span></div>'+
        '<div class="seat-stats"><span title="存活席先达 7 光辉获胜"><svg class="glyph" aria-hidden="true"><use href="#ico-sun"/></svg>光辉 <strong>'+p.light+'</strong></span><span title="自己的黑暗达到 4 时出局"><svg class="glyph" aria-hidden="true"><use href="#ico-eclipse"/></svg>黑暗 <strong>'+p.dark+'</strong></span></div></div>'+
        '<div class="seat-die" id="die-'+role+'"></div>'+identity+backs+revealed+'<button class="seat-pick" type="button" data-pick="'+role+'" hidden></button></article>';
    }).join('');
    roles.forEach(role=>{
      const el=$('die-'+role);
      el.textContent=dieText(role);
    });
    refreshSeatControls();
    setCaption(trayCaption);
    const step=stage==='ready'||stage==='rolling'?(preview&&snapshot.roll?.targetSeat?'observe':'opening'):stage;
    const current=roundSteps.findIndex(([id])=>id===step);
    $('track').innerHTML=roundSteps.map(([id,title],i)=>
      '<li data-step="'+id+'"'+(i===current?' class="active" aria-current="step"':i<current?' class="done"':'')+'><span>'+title+'</span></li>'
    ).join('');
  }
  function canUse(c,p){
    if(stage==='observe')return p.role===actor() && c.id===engine.observeOptions(game,p.role).extraCardId;
    return engine.cards[c.type].phase===stage&&(c.type!=='splitlight'||p.die>=2)&&(c.type!=='darkflow'||p.dark>0);
  }
  function hideHand(){return screenLocked||(mode==='local'&&['ready','rolling','observe','resolve'].includes(stage));}
  const shownHands=new Map();
  const shortEffect={
    reroll:'免费重投后，可再投一次', skylight:'自己的有效点数 +1', moonshadow:'对手有效点数 −1，最低为 1',
    starshield:'挡下本轮的月影与蚀峰', splitlight:'将骰点分配给攻与防', breakdark:'解除本轮进攻限制',
    doublestar:'攻值均分给在场对手', purify:'自己的黑暗 −1', darkflow:'把 1 黑暗转给对手',
    shatter:'进攻时，目标防御 −1', gloryseize:'破防时，额外光辉 +1',
    orbit:'自己的骰点向 4 靠近至多 2 点', wane:'对手原骰为 5 或 6 时 −2',
    allin:'进攻 +2，被挡时额外 +1 暗', thorn:'防守时，首次格挡令攻方再 +1 暗',
    levy:'击穿光辉高于你的对手，使其 −1 辉', echo:'防守遭到进攻，存活则补 1 张牌'
  };
  function makeHandCard(c){
    const d=engine.cards[c.type],el=document.createElement('button');
    el.type='button';el.className='card';
    el.dataset.card=c.id;el.dataset.type=c.type;el.dataset.phase=d.phase;
    el.setAttribute('aria-label',d.name+'，'+names[d.phase]+'牌，'+d.description);
    el.title=d.description;
    el.innerHTML='<span class="card-art">'+art.card(c.type)+'<span class="card-status" aria-hidden="true" hidden></span></span>'+
      '<span class="card-copy"><small>'+names[d.phase]+'牌</small><b>'+d.name+'</b><span class="card-effect">'+shortEffect[c.type]+'</span></span>';
    return el;
  }
  function renderHand(){
    const p=preview||mode==='solo'?byRole(human):here(),hidden=hideHand(),hand=$('hand');
    if(isSpectator()){
      $('hand-title').textContent='旁观席';$('hand-count').textContent=label(human)+'已出局';
      hand.innerHTML='<p class="hand-note">你的手牌已收起，可以继续观看公开骰面和战报。</p>';
      return;
    }
    hand.classList.toggle('opening-hand',faces[p.role]==null);
    $('hand-title').textContent=preview||mode==='solo'?'你的手牌':hidden?'暗置手牌':label(actor())+'手牌';
    $('hand-count').textContent=hidden?'暂时盖牌':p.hand.length+' / 5 张';
    if(hidden||!p.hand.length){
      if(!hidden)shownHands.delete(p.role);
      hand.innerHTML='<p class="hand-note">'+(hidden?'交接时手牌已盖住。':'手牌已用完，下回合补牌。')+'</p>';
      return;
    }
    const held=new Set(p.hand.map(c=>c.id)),previous=shownHands.get(p.role),existing=new Map(),fresh=[];
    for(const el of [...hand.children]){
      const id=Number(el.dataset.card);
      if(held.has(id))existing.set(id,el);else el.remove();
    }
    p.hand.forEach((c,index)=>{
      const el=existing.get(c.id)||makeHandCard(c);
      if(hand.children[index]!==el)hand.insertBefore(el,hand.children[index]||null);
      const playable=mayAct()&&canUse(c,p)&&!busy,selected=choice.card===c.id;
      el.disabled=!playable;el.classList.toggle('selected',selected);
      el.setAttribute('aria-pressed',String(selected));
      const status=el.querySelector('.card-status');
      status.hidden=!playable;status.textContent=selected?'已选':'可用';
      if(!previous?.has(c.id))fresh.push(el);
    });
    shownHands.set(p.role,held);
    arrival.deal(fresh);
  }
  $('hand').addEventListener('click',event=>{
    const el=event.target.closest('button[data-card]');
    if(!el||el.disabled||busy||screenLocked||!mayAct())return;
    const c=here().hand.find(card=>card.id===Number(el.dataset.card));
    if(!c)return;
    if(stage==='observe'){tossAgain();return;}
    if(choice.card===c.id){choice={};renderHand();renderCommand();return;}
    chooseCard(c);
  });
  function chooseCard(c){
    choice=c.type==='purify'?{card:c.id,target:actor()}:{card:c.id};fx.sound('card');renderHand();renderCommand();
    if(window.innerWidth<=730 && $('command').getBoundingClientRect().top<0)
      $('command').scrollIntoView({block:'nearest'});
  }
  function options(items,selected,attr='option'){
    return '<div class="choices">'+items.map(([value,title])=>'<button type="button" data-'+attr+'="'+value+'" aria-pressed="'+(value===selected)+'" class="'+(value===selected?'selected':'')+'">'+title+'</button>').join('')+'</div>';
  }
  function bindOptions(attr,fn){
    $('command').querySelectorAll('[data-'+attr+']').forEach(el=>el.onclick=()=>{
      if(busy||screenLocked||!mayAct())return;
      const value=el.getAttribute('data-'+attr);
      const hadFocus=document.activeElement===el;
      fn(value);
      if(hadFocus)$('command').querySelector('[data-'+attr+'="'+value+'"]')?.focus({preventScroll:true});
    });
  }
  function targetChoices(allowed,selected,attr='target'){
    return options(allowed.map(role=>[role,
      '<i class="turn-sigil" data-role="'+role+'">'+art.role(role)+'</i>'+label(role)+
      (attr==='aim'?'<span class="target-face">'+faces[role]+' 点</span>':'')
    ]),selected,attr);
  }
  function chosenCard(){return here().hand.find(c=>c.id===choice.card);}
  function cardTargets(type){return engine.cards[type].target==='opponent'?opponents(actor()):[];}
  const heading=(title,text='')=>'<div class="turn-heading"><h2>'+title+'</h2>'+(text?'<p>'+text+'</p>':'')+'</div>';
  const actions=(first,second='')=>'<div class="turn-actions">'+first+second+'</div>';
  function abilityCue(p){
    if(p.character==='fool')
      return '用「踏空」须单攻一席，若全桌只有你出手，被挡时可免去 1 黑暗。';
    if(p.character==='temperance')return '用「持衡」后选择防守，本轮自己的防御额外 +2。';
    if(p.character==='magician'){
      const use=p.dark>=2?'计算防御':'计算攻防';
      return '你的有效点数是 '+p.die+'，用「翻面」可按 '+(7-p.die)+' 点'+use+'。';
    }
    return '';
  }
  function abilityButton(p,option){
    const person=engine.characters[p.character];
    const detail=p.abilityUsed||option.available?'':option.reason;
    const selected=Boolean(choice.ability);
    return '<button id="ability" class="ability-option" type="button" aria-pressed="'+selected+'" '+
      (option.available?'':'disabled')+'>'+characterMark(p.character)+'<span class="ability-copy"><span class="ability-title"><strong>'+person.ability+'</strong><small>'+person.name+
      ' · '+(p.abilityUsed?'本局已用':selected?'已选 · 暗置即消耗':'每局一次')+'</small></span>'+(detail?'<span class="ability-detail">'+detail+'</span>':'')+'</span></button>';
  }
  function scoreCell(total,change){
    const delta=change?(change>0?'+':'−')+Math.abs(change):'';
    return '<td><span class="score-cell"><b>'+total+'</b><small class="score-delta" title="本轮变化">'+delta+'</small></span></td>';
  }
  function settlement(){
    const end=engine.result(game), personal=mode!=='local';
    const scores='<table class="outcome-scores" aria-label="本轮结算后各席积分及净变化"><thead><tr><th scope="col">席位</th><th scope="col">光辉</th><th scope="col">黑暗</th></tr></thead><tbody>'+
      game.players.map(p=>{
        const net=game.scoreChanges?.[p.role]||{};
        return '<tr data-role="'+p.role+'"'+(personal&&p.role===human?' class="score-self"':'')+'><th scope="row"><i class="turn-sigil" data-role="'+p.role+'">'+art.role(p.role)+'</i>'+label(p.role)+
          (personal&&p.role===human?'<small class="score-you">你</small>':'')+(!living().includes(p.role)?'<small class="score-you">出局</small>':'')+'</th>'+scoreCell(p.light,net.light)+scoreCell(p.dark,net.dark)+'</tr>';
      }).join('')+'</tbody></table>';
    const hits=game.lastHits||[];
    const hit=(personal&&hits.find(h=>h.attacker===human||h.target===human))||hits[0];
    const decisive=hit?label(hit.attacker)+'攻'+label(hit.target)+'，'+hit.attack+' 攻对 '+hit.defense+' 防，'+(hit.broke?'破防成功。':'被格挡。'):'在场各席都选择了防守，各加 1 黑暗。';
    const newlyOut=game.eliminatedThisRound||[], outNames=newlyOut.map(label).join('、');
    const title=!end?(outNames?outNames+'出局':'本轮结算'):end.type==='loss'?'无人存活':end.type==='tie'?'同辉平局':label(end.roles[0])+'获胜';
    const reason=!end?(newlyOut.length?living().map(label).join('、')+'继续对局。':''):end.type==='loss'?'':living().length===1?label(end.roles[0])+'成为最后的在场席位。':end.roles.map(label).join('、')+'达到 '+scoring().win+' 光辉。';
    const text=decisive+(newlyOut.length?outNames+'达到 '+scoring().loss+' 黑暗。':'')+reason;
    const breakdown=game.players.some(p=>p.abilityActive)?'攻防与本领明细':'攻防明细';
    const outcomes=game.abilityOutcomes||[];
    const reports=outcomes.length?'<ul class="ability-reports" aria-label="本轮人物本领结果">'+outcomes.map(item=>
      '<li>'+characterMark(item.character)+'<span>'+item.text+'</span></li>').join('')+'</ul>':'';
    return heading(title,text)+reports+scores+'<details class="round-breakdown"><summary>'+breakdown+'</summary><ol class="summary-lines">'+
      summary.map(line=>'<li>'+line+'</li>').join('')+'</ol></details>';
  }
  const board=()=>$('single-stage');
  function showLanding(physicalFaces,previous={},roller=null){
    const changes=roller ? roles.filter(r=>r!==roller&&Number.isInteger(previous[r])&&Number.isInteger(physicalFaces[r])&&previous[r]!==physicalFaces[r])
      .map(role=>({role,from:previous[role],to:physicalFaces[role]})) : [];
    if(changes.length)fx.turnover(board(),roller,changes);
    else fx.land(board(),physicalFaces);
  }
  let presentationId=0;
  function cancelPresentation(){presentationId++;fx.reset();}
  function fortuneCards(state){
    return (state.fortuneReveals||[]).map(e=>({...e,name:engine.cards[e.type].name,target:['moonshadow','wane'].includes(e.type)?e.target:null}));
  }
  function tactics(state){
    return state.players.flatMap(p=>{
      if(p.tactic){
        const hit=state.lastHits?.find(h=>h.attacker===p.role);
        const target=p.tactic==='darkflow'?p.tacticTarget:['shatter','levy'].includes(p.tactic)?hit?.target:null;
        return [{role:p.role,type:p.tactic,name:engine.cards[p.tactic].name,target}];
      }
      if(p.abilityActive)return [{role:p.role,character:p.character,name:engine.characters[p.character].ability}];
      return [];
    });
  }
  function showBoard(){
    const box=board().getBoundingClientRect();
    if(box.bottom<innerHeight*.32 || box.top>innerHeight*.75)board().scrollIntoView({block:'center',behavior:'instant'});
  }
  async function showdown(state){
    const id=++presentationId;
    const cards=tactics(state);
    if(cards.length)await fx.reveal(board(),'combat',cards);
    if(id!==presentationId)return;
    if(!state.lastHits?.length){
      const seats=state.players.filter(p=>p.die>0).map(p=>p.role);
      await fx.standoff(board(),seats);
      return;
    }
    for(const hit of state.lastHits||[]){
      if(id!==presentationId)return;
      await fx.hit($('seat-'+hit.target),hit.broke?'break':'block',$('seat-'+hit.attacker),true,hit);
    }
  }
  function renderLockProgress(place){
    let progress=place.querySelector('.lock-progress');
    if(!progress||progress.dataset.phase!==stage){
      const waiting=fieldName()+'锁定后'+(stage==='strategy'?'进入攻防，战术在攻守揭晓时公开。':'一起揭晓。');
      place.innerHTML=heading('等待锁定',waiting)+'<ul class="lock-progress" aria-label="在场席位锁定进度">'+
        living().map(role=>'<li data-role="'+role+'"><i class="turn-sigil" aria-hidden="true" data-role="'+role+'">'+art.role(role)+'</i><span>'+label(role)+'</span><small></small></li>').join('')+'</ul>';
      progress=place.querySelector('.lock-progress');progress.dataset.phase=stage;
    }
    place.querySelector('h2').textContent=isSpectator()?'旁观 · '+names[stage]:busy?'正在锁定':'你的决定已锁定';
    for(const tile of progress.children){
      const locked=snapshot.locked.includes(tile.dataset.role);
      if(tile.dataset.locked===String(locked))continue;
      tile.dataset.locked=String(locked);
      tile.querySelector('small').textContent=locked?'已锁定':'选择中';
    }
  }
  function allDefenseRisk(){
    return stage==='strategy'&&living().some(role=>byRole(role).dark>=scoring().loss-1);
  }
  function renderCommand(){
    const place=$('command'),active=document.activeElement;
    const ownedFocus=place.contains(active)&&active.matches(':focus-visible');
    const phaseChanged=place.dataset.phase!==stage||place.dataset.round!==String(game.round);
    drawCommand(place);
    place.dataset.round=String(game.round);
    const title=place.querySelector('.turn-heading h2');
    if(phaseChanged&&!screenLocked&&!document.hidden&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      title?.animate?.([{opacity:.6,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:175,easing:'ease-out'});
    }
    if(!ownedFocus||active.isConnected||dialog.open)return;
    let next=null;
    if(!phaseChanged){
      if(active.id)next=$(active.id);
      else {
        const key=['action','target','aim'].find(key=>active.dataset[key]);
        if(key)next=place.querySelector('[data-'+key+'="'+active.dataset[key]+'"]');
      }
    }
    if(!next||next.disabled){
      next=title;
      if(next)next.tabIndex=-1;
    }
    next?.focus({preventScroll:true});
  }
  function drawCommand(place){
    refreshSeatControls();
    const canvas=$('dice-table'),ready=stage==='ready'&&!busy&&mayAct();
    canvas.setAttribute('role',ready?'button':'img');
    canvas.tabIndex=ready?0:-1;
    canvas.style.cursor=ready?'pointer':'default';
    if(!ready&&!busy&&stage!=='rolling')canvas.setAttribute('aria-label','中央骰盘，点数见玩家席位');
    if(ready)canvas.setAttribute('aria-label','点击中央骰盘，掷出'+diceCount()+'骰子');
    const r=actor(),p=here(), meta=$('active-seat');
    const watching=stage==='rolling'||busy||(preview&&!mayAct())||(mode==='solo'&&stage==='observe'&&r!==human);
    meta.dataset.state=screenLocked?'waiting':stage==='resolve'?'result':watching?'waiting':'active';
    meta.textContent=screenLocked?'交接中':isSpectator()?'已出局 · 旁观':stage==='resolve'?'公开战报':watching?'牌桌动态':
      (mode==='local'?label(r)+'行动':'你的行动')+' · '+(stage==='ready'?'开骰':names[stage]);
    place.dataset.phase=stage;
    if(screenLocked){place.innerHTML=heading('请交接设备');return;}
    if(!preview&&busy&&stage==='fortune'&&game.phase==='strategy'){
      const open=fortuneCards(game).map(e=>label(e.role)+'「'+e.name+'」').join('、');
      place.innerHTML=heading('运势揭晓',open+'。');
      return;
    }
    if(stage==='rolling'){
      const target=preview?snapshot.roll?.targetSeat:launchTarget;
      const roller=preview?snapshot.roll?.entries[0]?.seat:launching[0];
      place.innerHTML=heading(target?label(roller)+'重投'+names[roller]+'骰':diceCount()+'骰子入场',target?'瞄准'+label(target)+'，等待碰撞落定。':'骰子停稳后，'+label(living()[0])+'先决定是否重投。');
      return;
    }
    if(preview&&stage!=='resolve'&&!mayAct()){
      if(privatePhases.includes(stage)){
        renderLockProgress(place);
      }else{
        place.innerHTML=heading(stage==='ready'?'等待'+label(snapshot.actor)+'开骰':label(snapshot.actor)+'掌骰',stage==='ready'?fieldName()+'就位。':'正在决定重投或保留，停稳点数全桌共享。');
      }
      return;
    }
    if(stage==='ready'){
      place.innerHTML=heading(fieldName()+'开骰')+
        actions(button('roll',isSpectator()?'观看开骰':'掷出'+diceCount()+'骰子','primary',busy));
      on('roll',roll);return;
    }
    if(stage==='observe'){
      const budget=engine.observeOptions(game,r), other=opponents(r);
      const aiTurn=mode==='solo'&&r!==human;
      if(busy||aiTurn){
        place.innerHTML=heading(label(r)+(busy?'重投中':'掌骰'),busy?'瞄准'+label(launchTarget||aim)+'，等待落定。':'正在决定重投或保留。');
        return;
      }
      place.innerHTML=heading('瞄准重投',budget.free?'本轮可免费重投一次。撞翻对手也会改变其点数。':'可消耗一张重投牌，再投最后一次。')+
        '<div class="turn-field"><small>瞄准目标</small>'+targetChoices(other,aim,'aim')+'</div>'+
        actions(button('reroll',budget.free?'重投'+names[r]+'骰':'使用重投牌'),button('keep','保留 '+faces[r]+' 点','secondary'));
      bindOptions('aim',target=>{aim=target;renderCommand();});
      on('reroll',tossAgain);on('keep',()=>{if(preview){submit('keep');return;}note(label(r)+'保留当前骰面。');advanceObserver();});
      return;
    }
    if(stage==='resolve'){
      const end=engine.result(game);
      if(!place.querySelector('.outcome-scores')){
        const canReplay=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const replay=canReplay?button('replay-duel','回看交锋','secondary',busy):'';
        place.innerHTML=settlement()+(preview&&snapshot.actor!==human?'<p class="turn-wait">等待'+label(snapshot.actor)+(end?'开始新局':'开启下一回合')+'。</p>'+replay:
          actions(button('next',end?'再开一局':'进入下一回合','primary',busy),replay));
        on('next',()=>{if(preview){submit('next');return;}if(end){startMatch(mode,human);}else newRound();});
        on('replay-duel',()=>{if(busy)return;cancelPresentation();showBoard();showdown(game);});
      }
      if($('next'))$('next').disabled=busy;
      if($('replay-duel'))$('replay-duel').disabled=busy;
      return;
    }
    if(isSpectator()){
      place.innerHTML=heading('旁观 · '+names[stage],fieldName()+'正在锁定决定。');
      return;
    }
    if(stage==='combat'){
      const v=engine.combatOptions(game,r),enemies=opponents(r);
      const action=v.mustAttack?'attack':v.canAttack?choice.action:'defend';
      const attack=action==='attack', ready=Boolean(action)&&(!attack||choice.target||v.double);
      const share=choice.split??Math.max(1,Math.floor(p.die/2));
      const split=attack&&v.split?'<label class="split-choice">进攻分配 <select id="split">'+
        Array.from({length:p.die-1},(_,i)=>'<option value="'+(i+1)+'" '+(share===i+1?'selected':'')+'>'+(i+1)+'</option>').join('')+
        '</select><small>实际进攻 '+(v.attack-p.die+share)+' · 防御 '+(v.defend-share)+'</small></label>':'';
      const power=v.split?share+(v.attack-p.die):v.double?v.attack/enemies.length:v.attack;
      const actionLabel=v.double&&enemies.length>1?'双攻':v.split?'分攻':'进攻';
      let desc=!v.canAttack?'黑暗已达 2，本轮须防守。':'有效点 '+p.die+' · '+passive[r]+(v.double?(enemies.length===1?' · 双星全部攻值用于'+label(enemies[0])+'。':' · 双星平分攻值。'):v.split?' · 分光可保留防御。':'。'+fieldName()+'同时揭晓。');
      if(v.mustAttack)desc='「踏空」已暗置。选择一席单攻，实际攻值 '+power+'。';
      if(p.abilityActive&&p.character==='magician')
        desc='「翻面」已暗置。有效点 '+p.die+' → 战斗点 '+v.combatDie+'，再计'+passive[r]+'。'+(!v.canAttack?'黑暗锁定防守。':'');
      if(p.abilityActive&&p.character==='temperance')
        desc='「持衡」已暗置，本轮防守额外 +2。'+desc;
      if(p.abilityActive)desc=characterMark(p.character)+desc;
      place.innerHTML=heading('暗置攻防',desc)+(v.canAttack&&!v.mustAttack?options([['attack',actionLabel+' <b>'+power+'</b>'],['defend','防守 <b>'+v.defend+'</b>']],action,'action'):'')+
        (attack&&!v.double?'<div class="turn-field"><small>攻击目标</small>'+targetChoices(enemies,choice.target)+'</div>':'')+
        split+actions(button('commit',!v.canAttack?'锁定防守 · '+v.defend:'锁定攻防','primary',busy||!ready));
      bindOptions('action',value=>{choice={action:value};renderCommand();});
      bindOptions('target',target=>{choice.target=target;renderCommand();});
      const sel=$('split');
      if(sel)sel.onchange=()=>{choice.split=Number(sel.value);renderCommand();$('split')?.focus({preventScroll:true});};
      on('commit',()=>{choice.action=action;commit();});return;
    }
    const eligible=p.hand.some(c=>canUse(c,p)),card=chosenCard();
    const option=stage==='strategy'&&p.character?engine.abilityOptions(game,r):null;
    const usingAbility=Boolean(option?.available&&choice.ability);
    const targets=card?cardTargets(card.type):[];
    const prompt=card?engine.cards[card.type].description:option?.available?abilityCue(p):
      eligible?'从手牌选一张，或留到下一轮。':'本阶段没有可用牌，可以直接继续。';
    let title=option?'暗置战术':'暗置'+names[stage]+'牌';
    if(option?.available)title=usingAbility||!eligible?'暗置人物本领':'战术牌或本领';
    if(card)title=engine.cards[card.type].name;
    const skipLabel=option?'本轮跳过':'保留手牌';
    const risk=allDefenseRisk()?'<p class="all-defense-risk" id="all-defense-risk" role="note">若'+fieldName()+'都防守，各加 1 黑暗。'+living().filter(role=>byRole(role).dark===scoring().loss-1).map(label).join('、')+'当前有 3 黑暗，结算达到 4 将出局。</p>':'';
    place.innerHTML=heading(title,prompt)+risk+(option?abilityButton(p,option):'')+
      (targets.length?'<div class="turn-field"><small>生效目标</small>'+targetChoices(targets,choice.target)+'</div>':'')+
      (usingAbility||card?actions(button('commit',usingAbility?'暗置'+engine.characters[p.character].ability:'暗置这张牌','primary',busy||(targets.length>0&&!choice.target)),button('pass',skipLabel,'secondary',busy)):
        actions(button('pass',eligible||option?.available?skipLabel:'继续','primary',busy)));
    if(risk)place.querySelectorAll('.turn-actions button').forEach(b=>b.setAttribute('aria-describedby','all-defense-risk'));
    on('ability',()=>{
      if(!option?.available||!mayAct()||busy)return;
      choice=usingAbility?{}:{ability:true};
      fx.sound('card');renderHand();renderCommand();$('ability').focus({preventScroll:true});
    });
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
    if(mode==='solo')opponents(human).forEach(r=>{plans[r]=engine.ai(game,r,phase);});
    if(mode==='local'){hideForHandoff();return;}
    if(isSpectator()){render();resolvePhase(phase,matchGeneration);return;}
    const canInvoke=phase==='strategy'&&here().character&&engine.abilityOptions(game,actor()).available;
    if(phase!=='combat'&&!canInvoke&&!allDefenseRisk()&&!here().hand.some(c=>canUse(c,here()))){
      // Empty decisions can pass automatically unless a public risk needs to be seen.
      render();commit();return;
    }
    render();
  }
  function newRound(){
    cancelPresentation();
    clearTimeout(tipTimer);priorFaces={};launching=[];launchTarget=null;
    faces={};aim=null;seatIndex=0;stage='ready';
    tray.reset();arrangeSeats();
    engine.startRound(game,{physical:true});seatIndex=0;stage='ready';plans={};choice={};summary=[];busy=false;screenLocked=false;
    setCaption(living().map(r=>names[r]).join('、')+'就位，等待开骰。');
    note(fieldName()+'补牌，准备掷骰。');render();
  }
  function startMatch(nextMode,nextHuman,nextFormat=format,lineup=matchLineup,showEntry=true){
    const cast=lineup&&showEntry?arrival.capture(dialog):[];
    matchGeneration++;fx.reset();arrival.stop();shownHands.clear();
    if(dialog.open)closeSheet();
    mode=nextMode;human=nextHuman;format=nextFormat;matchLineup=lineup?{...lineup}:null;
    game=engine.create(Math.random,format,matchLineup);log=[];newRound();
    if(showEntry){
      window.scrollTo({top:0,behavior:'instant'});
      arrival.enter(cast);
    }else arrival.stop();
  }
  function visibleTray(){
    const el=$('dice-table'), rect=el.getBoundingClientRect();
    if(rect.top<0||rect.bottom>innerHeight)el.scrollIntoView({block:'center',behavior:'instant'});
  }
  function chooseAim(role){
    return opponents(role).sort((a,b)=>faces[b]-faces[a])[0];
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
    const decision=engine.aiObservation(game,role);
    if(decision.reroll){aim=decision.target;await tossAgain();}
    else {note(label(role)+'保留当前骰面。');advanceObserver();}
  }
  function advanceObserver(){
    seatIndex++;
    if(seatIndex>=living().length){
      engine.endObserve(game);beginPhase('fortune');return;
    }
    offerObservation();
  }
  async function castDice(entries,targetSeat){
    const generation=matchGeneration;
    fx.dismissBanner();
    try{
      const result=await tray.throwDice(entries,{targetSeat,...throwSounds});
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
  const throwSounds={
    onWindup:(seats,remainingMs)=>fx.prepareThrow(seats,seatMap,remainingMs),
    onLaunch:seat=>fx.launch([seat],seatMap),
    onImpact:fx.impact
  };
  async function roll(){
    if(busy||stage!=='ready')return;
    arrival.stop();
    if(preview){submit('open');return;}
    const seats=living();
    busy=true;stage='rolling';launching=seats;setCaption(fieldName()+'开骰 · 等待骰子落定');renderCommand();
    visibleTray();
    const result=await castDice(seats.map(seat=>({seat})));
    if(!result)return;
    launching=[];faces={...result.values};engine.applyOpeningFaces(game,faces);
    const line='开骰落定 · '+seats.map(r=>label(r)+' '+faces[r]).join(' / ');
    setCaption(line);note(line);
    showLanding(faces);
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
    launching=[];launchTarget=null;markReroll(before,result.values);
    const lines=engine.applyReroll(game,role,card,result.values);
    faces={...result.values};note(lines);
    const changed=living().filter(r=>r===role||before[r]!==faces[r]).map(r=>{
      const prefix=r===role?'':'碰撞 · ';
      return prefix+label(r)+' '+before[r]+' → '+faces[r];
    });
    setCaption(label(role)+'重投落定　'+changed.join('　/　'));
    showLanding(faces,before,role);
    busy=false;render();offerObservation();
  }
  async function commit(){
    if(busy||screenLocked||stage==='resolve'||stage==='ready')return;
    if(preview){submit('lock',{plan:{...choice}});return;}
    busy=true;const generation=matchGeneration, role=actor(), phase=stage, card=chosenCard();
    plans[role]={...choice};
    if(card){
      const pressed=$('commit');
      if(pressed){
        pressed.setAttribute('aria-disabled','true');
        pressed.textContent='正在暗置';
      }
      if($('pass'))$('pass').disabled=true;
      const el=$('hand').querySelector('.card.selected');if(el)await fx.flip(el,undefined,true);
      if(generation!==matchGeneration)return;
    }
    if(mode==='local'&&seatIndex<living().length-1){seatIndex++;busy=false;hideForHandoff();return;}
    await resolvePhase(phase,generation);
  }
  async function resolvePhase(phase,generation){
    busy=true;
    const fn={fortune:engine.resolveFortune,strategy:engine.resolveStrategy,combat:engine.resolveCombat}[phase];
    const lines=fn(game,plans)||[];
    note(lines);choice={};
    if(phase==='fortune'&&game.fortuneReveals?.length){
      if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)showBoard();
      renderCommand();
      await fx.reveal(board(),'fortune',fortuneCards(game));
      if(generation!==matchGeneration)return;
    }
    if(phase==='combat'){
      summary=lines;stage='resolve';screenLocked=false;
      if(game.eliminatedThisRound.length)setCaption(game.eliminatedThisRound.map(label).join('、')+'本轮出局。');
      render();
      if((game.lastHits.length||tactics(game).length)&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)showBoard();
      await showdown(game);
      if(generation!==matchGeneration)return;
      const end=engine.result(game);fx.sound(end?(end.type==='loss'?'loss':'win'):'phase');
      busy=false;renderCommand();return;
    }
    busy=false;fx.sound('phase');beginPhase(phases[phases.indexOf(phase)+1]);
  }
  function rules(tab='flow'){
    const steps=[
      '每回合在场各席先补 2 张手牌，最多持有 5 张，再从各自席位向方形骰盘投出一枚六面骰。飞出盘外或斜靠而无法判面的投掷作废，自动补掷。',
      '按日、月、星顺序，各自保留骰面或瞄准对手免费重投一次。用完免费机会后，可弃一张重投牌追加一次。即使已经行动过，你的骰子被撞翻也要改用新的朝上点数。',
      '每人可暗置一张运势牌，调整或保护有效点数。在场各席锁定后一起结算。席位上的箭头显示原始骰面与修正后的有效点数。',
      '每人可暗置一张战术牌，为攻防或结算做准备。两次出牌都可以跳过。',
      '暗选进攻一名对手或防守。日位进攻 +2，月位防御 +2，星位攻防各 +1。黑暗达到 2 时必须防守，本轮使用破暗可解除限制。',
      '在场各席一起揭晓。对同一目标的攻击按攻值由低到高依次消耗防御。破防者得 '+scoring().gain+' 光辉，目标加 1 黑暗。未破防时攻击者加 1 黑暗'+(scoring().blockGain?'，格挡者得 '+scoring().blockGain+' 光辉':'')+'。在场席位都防守时，各加 1 黑暗。'
    ];
    if(game.players.some(p=>p.character))steps[3]='可暗置一张战术牌，或声明本局唯一一次人物本领，也可以跳过。人物声明及目标在攻防一起揭晓，未触发也会用掉机会。';
    const list=roundSteps.map(([,title],i)=>'<li><b>'+title+'</b> · '+steps[i]+'</li>').join('');
    const sections={flow:'回合玩法',cards:'卡牌图鉴',people:'人物本领'};
    const tabs='<div class="manual-tabs">'+Object.entries(sections).map(([id,title])=>'<button type="button" id="manual-'+id+'" aria-pressed="'+(id===tab)+'">'+title+'</button>').join('')+'</div>';
    let content='<p>结算达到 <b>4 黑暗</b> 的席位出局。其余席位继续，最后留在场上的一席获胜。存活席也可凭 <b>7 光辉</b> 提前获胜，同时达标的存活席平局。</p><ol>'+list+'</ol><p>本局采用'+scoring().name+'，夺辉破防获得 '+scoring().stealGain+' 光辉。</p>';
    if(tab==='cards'){
      const additions=['orbit','wane','allin','thorn','levy','echo'];
      const all=Object.entries(engine.cards);
      const groups={all:'全部',new:'新增',observe:'重投',fortune:'运势',strategy:'战术'};
      const belongs=([id,card],key)=>key==='all'||(key==='new'?additions.includes(id):card.phase===key);
      const controls=Object.entries(groups).map(([key,name])=>'<button type="button" data-filter="'+key+'" aria-controls="manual-deck" aria-pressed="'+(key==='all')+'">'+
        name+' <span>'+all.filter(entry=>belongs(entry,key)).length+'</span></button>').join('');
      const ordered=[...all.filter(entry=>belongs(entry,'new')),...all.filter(entry=>!belongs(entry,'new'))];
      const catalog=ordered.map(([id,card])=>'<article class="manual-card" data-phase="'+card.phase+'" data-type="'+id+'" data-new="'+additions.includes(id)+'">'+
        '<div class="manual-art">'+art.card(id)+'</div><div class="manual-copy"><header><h3>'+card.name+'</h3><small>'+names[card.phase]+'牌</small></header><p>'+card.description+'</p></div></article>').join('');
      content='<div class="deck-filters" role="group" aria-label="筛选卡牌">'+controls+'</div><div class="manual-cards" id="manual-deck">'+catalog+'</div>';
    }
    if(tab==='people')content='<p>每人整局可发动一次本领。在战术阶段暗置，取代当轮战术牌，攻防时同时揭晓。即使条件落空，也会消耗这次机会。</p>'+Object.entries(engine.characters).map(([id,p])=>'<article class="person-rule"><div class="person-art">'+window.TarotArt.plate(id)+'</div><div><h3>'+p.name+'<span>'+p.ability+'</span></h3><p>'+p.description+'</p></div></article>').join('');
    openSheet('rules','RULEBOOK','<h2>玩法手册</h2>'+tabs+content+button('back','回到牌桌'));
    if(tab==='cards'){
      const filters=dialog.querySelector('.deck-filters');
      filters.onclick=event=>{
        const pressed=event.target.closest('button[data-filter]');
        if(!pressed)return;
        const filter=pressed.dataset.filter;
        filters.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===pressed)));
        dialog.querySelectorAll('.manual-card').forEach(el=>{
          el.hidden=filter!=='all'&&(filter==='new'?el.dataset.new!=='true':el.dataset.phase!==filter);
        });
      };
    }
    for(const id of Object.keys(sections))on('manual-'+id,()=>{rules(id);$('manual-'+id).focus();});
    on('back',closeSheet);
  }
  function compareAddress(lineup){
    return lineup?'#compare?lineup='+roles.map(role=>lineup[role]).join(','):'#compare';
  }
  function settings(openPeople=false){
    let nextMode=mode,nextHuman=human,nextFormat=format,withPeople=openPeople||!!matchLineup;
    let detailsOpen=false,dealt=false;
    const assignment={...(matchLineup||starterLineup)};
    const motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const motionAllowed=()=>!document.hidden&&!motionPreference.matches&&typeof Element.prototype.animate==='function';
    function stopMotion(){
      if(motionAllowed())return;
      dialog.querySelectorAll('.person-paper').forEach(face=>face.getAnimations?.().forEach(a=>a.cancel()));
    }
    document.addEventListener('visibilitychange',stopMotion);
    motionPreference.addEventListener('change',stopMotion);
    dialog.addEventListener('close',()=>{
      document.removeEventListener('visibilitychange',stopMotion);
      motionPreference.removeEventListener('change',stopMotion);
    },{once:true});
    function dealRoster(){
      if(!motionAllowed())return;
      const faces=Array.from(dialog.querySelectorAll('.person-paper'));
      const boxes=faces.map(face=>face.getBoundingClientRect());
      faces.forEach((face,i)=>{
        const side=i-1, offset=(boxes[1].left-boxes[i].left)*.92;
        const tilt=side*8-3;
        face.animate([
          {transform:'perspective(680px) translate('+offset+'px,19px) rotateX(15deg) rotateY('+side*12+'deg) rotate('+tilt+'deg) scale(.94)'},
          {transform:'none'}
        ],{duration:490+Math.abs(side)*70,delay:i*24,fill:'backwards',easing:'cubic-bezier(.21,.73,.2,1)'});
      });
    }
    function exchange(role,other){
      if(!other||role===other)return;
      const picked=$('assignment-'+role),partner=$('assignment-'+other);
      const outgoing=picked.previousElementSibling,incoming=partner.previousElementSibling;
      const moving=motionAllowed();
      const origins=moving?[incoming.getBoundingClientRect(),outgoing.getBoundingClientRect()]:[];
      [assignment[role],assignment[other]]=[assignment[other],assignment[role]];
      // Only the printed surfaces move. Both native controls keep their hit areas and focus.
      picked.before(incoming);
      partner.before(outgoing);
      picked.value=assignment[role];
      partner.value=assignment[other];
      if(!moving)return;
      [incoming,outgoing].forEach(face=>face.getAnimations().forEach(a=>a.cancel()));
      const targets=[picked.getBoundingClientRect(),partner.getBoundingClientRect()];
      [incoming,outgoing].forEach((face,i)=>{
        const from=origins[i],to=targets[i];
        const dx=(from.left+from.width/2)-(to.left+to.width/2);
        const dy=(from.top+from.height/2)-(to.top+to.height/2);
        const lift=i===0?-Math.min(17,to.width*.095):7;
        const lean=Math.sign(dx)*(i===0?7:-3);
        face.animate([
          {transform:'translate('+dx+'px,'+dy+'px)',zIndex:i===0?2:1},
          {transform:'perspective(640px) translate('+dx*.48+'px,'+(dy*.48+lift)+'px) rotateY('+lean*2+'deg) rotate('+lean+'deg)',zIndex:i===0?2:1,offset:.48},
          {transform:'none',zIndex:i===0?2:1}
        ],{duration:390,easing:'cubic-bezier(.33,.04,.22,1)'});
      });
    }
    function roster(){
      const cards=roles.map(role=>{
        const id=assignment[role],p=engine.characters[id];
        const choices=Object.entries(engine.characters).map(([key,item])=>'<option value="'+key+'"'+(key===id?' selected':'')+'>'+item.name+'</option>').join('');
        return '<div class="person-slot" data-seat="'+role+'"><label class="person-seat" for="assignment-'+role+'">'+art.role(role)+label(role)+'</label>'+
          '<div class="person-choice"><div class="person-paper"><div class="person-art">'+window.TarotArt.plate(id)+'</div>'+
          '<div class="person-name" aria-hidden="true">'+p.name+'</div></div>'+
          '<select id="assignment-'+role+'" aria-label="'+label(role)+'人物" aria-description="更换时与原席交换人物" data-assignment="'+role+'">'+choices+'</select></div></div>';
      }).join('');
      return '<section class="person-roster" aria-label="三席人物配位">'+cards+'</section>';
    }
    function castingGuide(){
      const descriptions=Object.values(engine.characters).map(p=>'<div><dt>'+p.name+' · '+p.ability+'</dt><dd>'+p.description+'</dd></div>').join('');
      return '<section class="casting-guide" id="casting-guide" aria-label="人物本领"'+(detailsOpen?'':' hidden')+'>'+
        '<p>点选牌面可交换人物。人物局采用入门计分，每人整局可用一次本领，取代当轮战术牌。</p><dl>'+descriptions+'</dl></section>';
    }
    function show(focus){
      const seats=options(roles.map(r=>[r,'<span class="setup-sigil">'+art.role(r)+'</span><b>'+label(r)+'</b><small>'+passive[r]+'</small>']),nextHuman,'role');
      const variants=options([['basic','基础局'],['people','人物入位']],withPeople?'people':'basic','variant');
      const scoringChoices=options(Object.entries(engine.formats).map(([id,f])=>[id,f.name]),nextFormat,'format');
      const participation='<h3>参与方式</h3>'+options([['solo','单人对两位 AI'],['local','三人同屏轮流']],nextMode,'mode')+
        (nextMode==='solo'?'<h3>你的席位</h3>'+seats:'<p>三位玩家共用此设备，秘密出牌前交接。</p>');
      const restart=stage==='ready'&&game.round===1?'':'<p class="restart-note">开启新局会替换当前单桌对局。</p>';
      const layout=withPeople?
        '<div class="casting-head"><h2>对局设置</h2>'+variants+
        '<button type="button" class="casting-help" id="casting-help" aria-label="人物本领" title="人物本领" aria-controls="casting-guide" aria-expanded="'+detailsOpen+'"><svg class="glyph" aria-hidden="true"><use href="#ico-book"/></svg><span>人物本领</span></button></div>'+
        castingGuide()+'<div class="casting"><div class="casting-main">'+roster()+
        '<section class="casting-options" aria-label="玩家设置">'+participation+'</section></div>'+
        '<div class="casting-footer"><a class="puzzle-link" href="puzzle.html" target="_blank" rel="noopener">残局 · 一攻之差</a>'+restart+'<div class="casting-actions">'+button('setup-compare','三席对照试玩','secondary')+button('start-new','开启人物局')+'</div></div></div>':
        '<h2>对局设置</h2>'+variants+participation+'<h3>计分规则</h3>'+scoringChoices+'<p>破防 +'+engine.formats[nextFormat].gain+' 光辉，成功格挡 +'+engine.formats[nextFormat].blockGain+' 光辉。</p>'+
        restart+button('start-new','开启新局')+button('cancel','回到牌桌','secondary');
      openSheet('settings','TABLE SETTINGS',layout);
      if(withPeople&&!dealt){dealt=true;dealRoster();}
      on('casting-help',()=>{
        detailsOpen=!detailsOpen;
        $('casting-guide').hidden=!detailsOpen;
        $('casting-help').setAttribute('aria-expanded',String(detailsOpen));
      });
      const bind=(attribute,change)=>dialog.querySelectorAll('[data-'+attribute+']').forEach(b=>b.onclick=()=>{
        change(b.dataset[attribute]);show('[data-'+attribute+'="'+b.dataset[attribute]+'"]');
      });
      bind('variant',value=>{withPeople=value==='people';});
      bind('mode',value=>{nextMode=value;});
      bind('role',value=>{nextHuman=value;});
      bind('format',value=>{nextFormat=value;});
      dialog.querySelectorAll('[data-assignment]').forEach(select=>select.onchange=()=>{
        const role=select.dataset.assignment,other=roles.find(r=>assignment[r]===select.value);
        exchange(role,other);
        select.focus({preventScroll:true});
      });
      on('start-new',()=>startMatch(nextMode,nextHuman,withPeople?'standard':nextFormat,withPeople?assignment:null));
      on('setup-compare',()=>{closeSheet();location.hash=compareAddress(assignment);});on('cancel',closeSheet);
      if(focus)dialog.querySelector(focus)?.focus({preventScroll:true});
    }
    show();
  }
  on('history',()=>openSheet('history','PUBLIC RECORD','<h2>牌桌战报</h2><ol class="history-list">'+log.slice().reverse().map(l=>'<li><small>第 '+two(l.round)+' 回合</small> '+l.text+'</li>').join('')+'</ol>'));
  on('rules',()=>rules());on('settings',()=>settings());on('close',closeSheet);
  dialog.addEventListener('cancel',e=>{if(dialogType==='handoff')e.preventDefault();});
  function audioLabel(){
    const control=$('sound');
    control.querySelector('use').setAttribute('href',soundOn?'#ico-audio':'#ico-mute');
    control.setAttribute('aria-pressed',soundOn);
    control.title=soundOn?'关闭音效':'打开音效';
  }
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
    const resuming=previewSuspended;
    previewSuspended=false;
    const before=snapshot;
    const newMatch=view.round===1&&view.stage==='ready'&&before?.stage==='resolve';
    const changedRound=!before||newMatch||view.round!==before.round;
    if(newMatch)shownHands.clear();
    if(changedRound){clearTimeout(tipTimer);priorFaces={};cancelPresentation();}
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
      if(resuming||before?.roll?.id!==cast.id){
        fx.dismissBanner();
        tray.playRecorded(cast.replay,{...throwSounds,startedAt:cast.startedAt,onWindup:resuming?undefined:throwSounds.onWindup});
      }
      setCaption(launchTarget?label(launching[0])+'瞄准'+label(launchTarget)+'重投。':fieldName()+'开骰，等待落定。');
    }else{
      if(before?.roll?.targetSeat&&!resuming&&!changedRound)markReroll(before.faces,view.faces);
      if(resuming||changedRound||before?.roll)tray.restore(view.dice);
      setCaption(error||view.log.at(-1)?.text||fieldName()+'就位，等待开骰。');
    }
    document.querySelector('main').hidden=false;
    render();
    if((!before||newMatch)&&stage==='ready')arrival.enter();
    if(!resuming&&!changedRound&&before?.roll&&!cast)showLanding(faces,before.faces,before.roll.targetSeat?before.roll.entries[0].seat:null);
    if(!resuming&&!changedRound&&before?.stage==='fortune'&&stage==='strategy')fx.reveal(board(),'fortune',fortuneCards(view));
    if(!resuming&&stage==='resolve'&&before&&before.stage!=='resolve'){
      cancelPresentation();showdown(view);
    }
  }
  if(preview){
    mode='preview';human=requestedSeat;document.body.classList.add('player-preview');
    $('views').hidden=true;$('settings').hidden=true;
    document.querySelector('main').hidden=true;
    document.title=label(human)+' · 日月星';
    window.addEventListener('message',event=>{
      if(event.source!==parent)return;
      if(event.data?.type==='astral-view')receiveView(event.data.view,event.data.error);
      else if(event.data?.type==='astral-suspended'){
        previewSuspended=true;arrival.stop();cancelPresentation();tray.reset();
      }
    });
    parent.postMessage({type:'astral-ready'},'*');
  }else{
    const opensCasting=location.hash==='#characters'||(!location.hash&&document.body.dataset.entry==='characters');
    const opensDesk=location.hash.startsWith('#compare')||(!location.hash&&(document.body.dataset.entry==='compare'||new URLSearchParams(location.search).get('views')==='3'));
    startMatch('solo','sun',format,null,!opensCasting&&!opensDesk);
    on('views',()=>{location.hash=compareAddress(matchLineup);});
    if(opensCasting)settings(true);
  }
})();
