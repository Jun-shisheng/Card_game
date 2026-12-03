/* Celestial tabletop effects. Gameplay supplies every result. */
(() => {
  'use strict';

  const tau = Math.PI * 2;
  const quiet = () => document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const effects = new Set();
  const voices = new Set();
  let audioContext, master, enabled = false;
  let overlay, noiseBuffer;

  // All timelines settle on tab suspension or explicit cancellation as well as natural completion.
  function timeline(ms, frame, finish) {
    let request, timeout, done, resolve;
    const promise = new Promise(accept => { resolve = accept; });
    const start = performance.now();
    function stop(cancelled = false) {
      if (done) return;
      done = true;
      cancelAnimationFrame(request);
      clearTimeout(timeout);
      effects.delete(stop);
      try { finish(cancelled); } finally { resolve(); }
    }
    function tick(now) {
      if (done) return;
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      if (t === 1 || quiet()) stop();
      else {
        frame(t);
        request = requestAnimationFrame(tick);
      }
    }
    effects.add(stop);
    timeout = setTimeout(stop, ms + 160);
    if (quiet()) stop();
    else { frame(0); request = requestAnimationFrame(tick); }
    return { promise, cancel: () => stop(true) };
  }

  function audio(on) {
    enabled = Boolean(on);
    if (!enabled) stopVoices();
    if (enabled) {
      const Constructor = window.AudioContext || window.webkitAudioContext;
      if (Constructor && !audioContext) {
        try {
          audioContext = new Constructor();
          master = audioContext.createGain();
          master.gain.value = .23;
          const limiter = audioContext.createDynamicsCompressor();
          limiter.threshold.value = -9;
          limiter.knee.value = 5;
          limiter.ratio.value = 8;
          limiter.attack.value = .002;
          limiter.release.value = .085;
          master.connect(limiter);
          limiter.connect(audioContext.destination);
        } catch { audioContext = undefined; }
      }
      if (audioContext && audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    }
    if (master) master.gain.setTargetAtTime(enabled ? 0.23 : 0, audioContext.currentTime, 0.012);
    return enabled && Boolean(audioContext);
  }

  function stopVoices() {
    for (const voice of voices) voice.stop();
    voices.clear();
  }

  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) stopVoices();
  });

  function note(frequency, duration, delay, volume, type = 'sine', endPitch = frequency, pan = 0, attack) {
    if (!enabled || !audioContext || audioContext.state !== 'running') return;
    const at = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch, at + duration);
    envelope.gain.setValueAtTime(0.0001, at);
    if (attack===undefined) envelope.gain.exponentialRampToValueAtTime(volume, at+.007);
    else envelope.gain.linearRampToValueAtTime(volume, at+Math.min(attack,duration*.8));
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(envelope);
    const output = connectAt(envelope, pan);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.02);
    voices.add(oscillator);
    oscillator.onended = () => {
      voices.delete(oscillator); oscillator.disconnect(); envelope.disconnect(); output?.disconnect();
    };
  }

  function sound(cue) {
    if (cue === 'press') note(650, 0.08, 0, 0.14, 'sine', 490);
    if (cue === 'card') { note(440, 0.19, 0, 0.21, 'triangle'); note(660, 0.33, 0.065, 0.19); }
    if (cue === 'phase') { note(329.63, 0.30, 0, 0.23); note(493.88, 0.39, 0.10, 0.19); }
    if (cue === 'win' || cue === 'loss') {
      const chord = cue === 'win' ? [392, 493.88, 587.33, 783.99] : [349.23, 329.63, 261.63, 196];
      chord.forEach((hz, i) => note(hz, 0.65, i * 0.105, 0.24));
    }
  }

  function connectAt(source, pan) {
    if (!audioContext.createStereoPanner) {source.connect(master);return null;}
    const output=audioContext.createStereoPanner();
    output.pan.value=Math.max(-0.92,Math.min(0.92,pan));
    source.connect(output);output.connect(master);return output;
  }
  function sift(duration,delay,low,high,gain,pan,attack) {
    if(!enabled||!audioContext||audioContext.state!=='running')return;
    if(!noiseBuffer){
      noiseBuffer=audioContext.createBuffer(1,Math.ceil(audioContext.sampleRate*.6),audioContext.sampleRate);
      const channel=noiseBuffer.getChannelData(0);
      let sample=325193;
      for(let i=0;i<channel.length;i++){
        sample=(Math.imul(sample,1664525)+1013904223)>>>0;
        channel[i]=sample/2147483648-1;
      }
    }
    const at=audioContext.currentTime+delay;
    const source=audioContext.createBufferSource(), filter=audioContext.createBiquadFilter(), env=audioContext.createGain();
    source.buffer=noiseBuffer;filter.type='bandpass';filter.Q.value=1.2;
    filter.frequency.setValueAtTime(low,at);filter.frequency.exponentialRampToValueAtTime(high,at+duration);
    env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(gain,at+attack);
    env.gain.exponentialRampToValueAtTime(.0001,at+duration);
    source.connect(filter);filter.connect(env);const output=connectAt(env,pan);
    source.start(at);source.stop(at+duration+.01);
    voices.add(source);
    source.onended=()=>{voices.delete(source);source.disconnect();filter.disconnect();env.disconnect();output?.disconnect();};
  }
  const seatPitch = {sun:146.83, moon:220, star:329.63};
  function sealSound(phase,entries) {
    if (!enabled || document.hidden || !entries.length) return;
    const fortune=phase==='fortune';
    // A quiet movement of the dial precedes its teeth engaging as the engraving appears.
    sift(.24,0,370,fortune?1220:930,.21,0,.145);
    entries.forEach((entry,i)=>{
      const root=seatPitch[entry.role]||220,at=.24+i*.055;
      note(root*(fortune?4:2),.32,at,.145,'sine',root*(fortune?4:2),0,.026);
      note(root*(fortune?6.04:3.04),.15,at+.016,.055,'sine',root*(fortune?6:3),0,.026);
    });
  }
  function combatSound(role,broke,targetPan=0,impactAt=0,originPan=0,releaseAt=0) {
    if (!enabled || document.hidden) return;
    if (releaseAt>0) {
      const flight=impactAt-releaseAt;
      const pitch=seatPitch[role]||220;
      note(pitch*.80,releaseAt,.012,.115,'sine',pitch,originPan,releaseAt*.6);
      if (role==='sun') {
        sift(.36,releaseAt*.24,320,1560,.44,originPan,.22);
        note(110,.22,releaseAt,.21,'triangle',147,originPan,.024);
        sift(.20,releaseAt+flight*.20,1450,3300,.48,originPan*.4+targetPan*.6,.055);
      } else if (role==='moon') {
        note(330,.30,releaseAt*.3,.105,'sine',392,originPan,.15);
        sift(.18,releaseAt,2250,860,.44,originPan,.038);
        sift(.17,releaseAt+flight*.42,790,2840,.47,(originPan+targetPan)*.5,.045);
        note(294,.20,releaseAt+flight*.42,.15,'sine',587,targetPan,.025);
      } else {
        [659.26,880,1318.51].forEach((pitch,i)=>{
          const pan=originPan+(targetPan-originPan)*i/3;
          const at=releaseAt+flight*i*.30;
          note(pitch,.15,at,.17,'sine',pitch*1.005,pan,.022);
          sift(.031,at,2600,1540,.22,pan,.008);
        });
      }
    }
    // Reduced-motion playback goes directly to its result, so use a softer onset there.
    const onset=impactAt>0 ? .012 : .045;
    if (broke) {
      note(151,.21,impactAt,.43,'sine',63,targetPan,onset);
      sift(.12,impactAt,2150,420,.66,targetPan,onset);
      [2680,1770,1120].forEach((pitch,i)=>{
        sift(.07,impactAt+.035+i*.047,pitch,pitch*.66,.40/(i+1),targetPan,.013);
      });
    } else {
      note(466.16,.36,impactAt,.35,'sine',466.16,targetPan,onset);
      note(1157,.21,impactAt,.17,'sine',1157,targetPan,onset+.004);
      sift(.09,impactAt,3000,1450,.46,targetPan,onset);
      note(699.23,.23,impactAt+.085,.16,'triangle',933,(targetPan+originPan)*.5,.023);
    }
  }
  function prepareThrow(seats,orientation,remainingMs) {
    if (!enabled || quiet() || !seats.length || remainingMs<160) return;
    const single=seats.length===1,seat=seats[0];
    const pan=single?(orientation.left===seat?-.72:orientation.right===seat?.72:0):0;
    const length=Math.min(.4,remainingMs/1000);
    const pitch=single?seatPitch[seat]:180;
    note(pitch*.85,length,0,.075,'sine',pitch,pan,length*.6);
    sift(length,0,380,1100,.17,pan,length*.67);
  }
  function launch(seats,orientation) {
    const stereo={[orientation.left]:-.82,[orientation.right]:.82,[orientation.near]:0};
    seats.forEach(seat=>{
      const pan=stereo[seat]||0;
      sift(.11,0,2400,680,seat===orientation.near?.28:.21,pan,.012);
    });
  }
  // Materials and impact energy come directly from the rigid-body contacts.
  const lastContact=new Map();
  function impact(event, pan = event.x/4) {
    if (!enabled || event.speed < 0.4) return;
    const time=performance.now(), kind=event.kind;
    const pair=kind+'-'+event.seats.join('-');
    if(time-(lastContact.get(pair)??-1000)<29)return;
    lastContact.set(pair,time);
    const strength=Math.min(1,event.speed/22)**.65;
    const hard=Math.max(0,Math.min(1,(event.speed-8)/19));
    const pitch=1+.06*Math.sin(event.x*3.2+event.z*1.7);
    if(kind==='dice'){
      sift(.028,0,5100*pitch,1950*pitch,strength*(1.2+.65*hard),pan,.001);
      note(1510*pitch,.044,0,strength*.67,'triangle',1010*pitch,pan);
      note(485*pitch,.066,.002,strength*.53,'sine',308*pitch,pan);
    }else if(kind==='wall'){
      sift(.039,0,3000*pitch,810*pitch,strength*1.35,pan,.0015);
      note(327*pitch,.076,0,strength*.82,'triangle',193*pitch,pan);
    }else{
      sift(.037,0,1830*pitch,550*pitch,strength*.76,pan,.002);
      note(206*pitch,.077,0,strength*.72,'sine',118*pitch,pan);
    }
    // The tray resonates on hard surface strikes; the later, quiet taps stay dry.
    if(kind!=='dice' && hard>.12)
      note(138*pitch,.10,.003,hard*.78,'sine',81*pitch,pan*.66);
  }
  const flipping = new WeakMap();
  function flip(el, reveal, faceDown = false) {
    if (typeof reveal !== 'function') reveal = () => {};
    if (el && flipping.has(el)) flipping.get(el).cancel();
    sound('card');
    if (!el || quiet()) { reveal(); return Promise.resolve(); }
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight) { reveal(); return Promise.resolve(); }
    const back = document.createElement('div');
    back.setAttribute('aria-hidden','true');
    back.className = 'sealed-card-back';
    Object.assign(back.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
    const imprint = document.createElement('span');
    imprint.style.cssText='width:28px;height:28px;opacity:.8';
    imprint.innerHTML=window.SolarArt.seal();
    back.append(imprint);
    (document.fullscreenElement || document.body).append(back);
    const before = { opacity:el.style.opacity, transform:el.style.transform, willChange:el.style.willChange };
    let revealed = false;
    const unveil = () => { if (!revealed) { revealed=true; reveal(); } };
    el.style.willChange = 'transform,opacity';
    const job = timeline(faceDown ? 250 : 395,t => {
      const ease = t*t*(3-2*t);
      const scale = .92 + .08*Math.abs(Math.cos(Math.PI*ease));
      const angle = (faceDown ? 1-ease : ease)*180;
      if (ease>=.5) unveil();
      if (angle < 90) {
        el.style.opacity='0';
        back.style.display='grid';
        back.style.transform='perspective(640px) rotateY('+angle+'deg) scale('+scale+')';
      } else {
        back.style.display='none';
        el.style.opacity=before.opacity;
        el.style.transform='perspective(640px) rotateY('+(angle-180)+'deg) scale('+scale+')';
      }
    },cancelled => {
      back.remove();
      Object.assign(el.style,before);
      flipping.delete(el);
      if (!cancelled) unveil();
    });
    flipping.set(el,job);
    return job.promise;
  }

  const seatNames = {sun:'日位',moon:'月位',star:'星位'};
  let activeBanner=null;
  function dismissBanner() {
    activeBanner?.cancel();
    activeBanner=null;
  }
  function banner(board,kind,html,ms) {
    dismissBanner();
    if (!board || quiet()) return Promise.resolve();
    const el=document.createElement('div');
    el.className='table-flash fx-'+kind;
    el.setAttribute('aria-hidden','true');
    el.innerHTML=html;
    board.append(el);
    activeBanner=timeline(ms,t=>{
      const ramp=Math.min(1,t*ms/220,(1-t)*ms/160);
      const show=ramp*ramp*(3-2*ramp);
      el.style.opacity=String(show);
      el.style.setProperty('--arrival',String(1-show));
    },()=>{el.remove();activeBanner=null;});
    return activeBanner.promise;
  }
  function turnover(board,roller,changes) {
    if (!board || !changes.length || quiet()) return Promise.resolve();
    const pips=['','5','37','357','1379','13579','134679'];
    const face=n=>'<span class="turn-face" aria-hidden="true">'+[...pips[n]].map(i=>'<i style="grid-area:'+(1+Math.floor((i-1)/3))+'/'+(1+(i-1)%3)+'"></i>').join('')+'</span>';
    const slips=changes.map(({role,from,to})=>'<div class="turn-slip" data-role="'+role+'"><small>'+seatNames[role][0]+'骰</small>'+
      '<div>'+face(from)+'<b>→</b>'+face(to)+'</div></div>').join('');
    note(783.99,.13,0,.17,'sine',783.99);
    note(1046.5,.26,.085,.16,'sine',1046.5);
    return banner(board,'turnover','<small>'+seatNames[roller]+'重投 · 碰撞翻面</small><div class="turn-slips">'+slips+'</div>',1280);
  }
  const instrumentFace = `
    <circle r="49" class="dial-glass"/><g fill="none" stroke="currentColor">
    <circle r="50" opacity=".52" stroke-width=".7"/>
    <circle r="46" stroke-width="3.2" stroke-dasharray=".65 4.167" opacity=".52"/>
    <circle r="41" stroke-width=".5" opacity=".38"/>
    <g class="dial-index"><path d="M0-51l-2.6-4h5.2z M0 51l-2.6 4h5.2z" fill="currentColor"/>
    <path d="M-54 0h10m88 0h10 M-38-38l5 5m66 66 5 5" opacity=".66"/></g>
    <g class="dial-probe"><path d="M0-12v-29" stroke-width=".8"/><circle cy="-36" r="1.6" fill="currentColor" stroke="none"/></g></g>`;
  const engravingStar = '<path d="M0-8Q.8-1.3 6 0Q1 1 0 9Q-.8 1-6 0Q-1-1 0-8Z" fill="var(--spark)" stroke="none"/>';
  const sunHatch = '<path d="M-19-4q19-10 38-2m-37 7q19-9 37-1m-32 7q15-6 29-1" fill="none" stroke="var(--ink)" stroke-width="1.3" opacity=".64"/>';
  let sealNumber=0;
  function lunarTransit(id, peak) {
    const sun = peak ? '<circle cy="-8" r="15" fill="var(--spark)"/>' : '<circle r="23" fill="var(--spark)"/>'+sunHatch;
    const disc = peak ? '<circle r="14" cy="-8"/>' : '<circle r="23"/>';
    return '<defs><clipPath id="'+id+'"><circle r="39"/></clipPath></defs><g clip-path="url(#'+id+')">'+
      '<path d="M-33 9L34-17 M-33 13l64-24" class="engrave-fine"/>'+sun+
      '<g class="transit-shadow" fill="var(--ink)" stroke="currentColor" stroke-width="1.1">'+disc+'</g>'+
      (peak ? '<path d="M-44 30L-21 1l8 8L2-22l23 29 8-8 16 33Z" fill="var(--ink)" stroke="currentColor" stroke-width="1.5"/><path d="M-13 9L2-22-2-5 3-8 0 0l4-1-15 19M2-22l13 35M-21 1l2 11" class="engrave-fine"/>'
      : '<path d="M-31-12a34 34 0 0 1 28-21m16 62a33 33 0 0 0 17-18" class="engrave-fine"/><g class="transit-glint" transform="translate(15 -16)">'+engravingStar+'</g>')+'</g>';
  }
  const seals = {
    moonshadow:id=>lunarTransit(id,false), wane:id=>lunarTransit(id,true),
    shatter:()=>`<g stroke="var(--spark)" stroke-width="1.4" stroke-linejoin="round">
      <g class="plate-half half-west"><path d="M-23-20Q-10-19 0-27L-4-9 2-5-6 4-3 8-9 22Q-22 12-23-2Z" fill="var(--metal)"/>
      <path d="M-19-15q7 1 12-3m-12 8v8q1 11 9 17m-7-21 5-3m-3 7 4-2" class="engrave-fine"/></g>
      <g class="plate-half half-east"><path d="M0-27Q10-19 23-20v18Q22 16 0 28l-9-6 6-14-3-4 8-9-6-4Z" fill="var(--ink)"/>
      <path d="M7-20q7 5 12 4v14Q18 12 4 21" class="engrave-fine"/></g></g>
      <path class="cut-trace" pathLength="1" d="M-27 32L15-26l14-10" fill="none" stroke="var(--spark)" stroke-width="2.3"/>
      <g class="shatter-splinters" fill="currentColor"><path d="M5-9l12-6-6 5zM-8 8l-12 5 8-6zM8-15l3-9 2 4zM-4 7l4 8-4-3z"/></g>`,
    orbit:()=>`<g fill="none" stroke="currentColor"><ellipse rx="34" ry="13" transform="rotate(-30)"/><ellipse rx="33" ry="12" transform="rotate(48)" opacity=".56"/>
      <g class="orbit-arm"><path d="M-31 0h62" stroke-width=".55"/><circle cx="-31" r="2.3" fill="currentColor"/><circle cx="31" r="2" fill="var(--spark)"/></g></g>
      <g class="orbit-die"><path d="M0-13l13 7v14L0 15l-13-7V-6Z" fill="var(--metal)" stroke="var(--spark)"/><path d="M-13-6L0 1l13-7M0 1v14" class="engrave-fine"/>
      <path d="M-4-7l1.6-.8L-.8-7l-1.6.9zm4-2 1.6-.9 1.6.9-1.6.9zm1 4 1.6-.9 1.6.9-1.6.9zm4-2 1.6-.9 1.6.9-1.6.9z" fill="var(--spark)"/></g>`,
    allin:()=>`<g stroke="currentColor" fill="var(--metal)"><path d="M-20 17a20 6 0 0 0 40 0v6a20 6 0 0 1-40 0z"/><ellipse cy="17" rx="20" ry="6"/>
      <g class="falling-chip"><path d="M-20 9a20 6 0 0 0 40 0v6a20 6 0 0 1-40 0z"/><ellipse cy="9" rx="20" ry="6"/><path d="M-13 13v5m6-3v5m13-5v5m7-7v5" class="engrave-fine"/></g></g>
      <g class="stake-blade"><path d="M4-29l2 2-6 16-2-1zM-7-13l11 4-1.5 2-11-4Z" fill="currentColor"/><path d="M-5-9l5 2-11 20 2-11Z" fill="var(--spark)"/></g>`,
    thorn:()=>`<g class="thorn-grow" stroke="currentColor" stroke-width="1.2" fill="var(--metal)"><path d="M-26-13l13 11-4-19L-4-5 0-28 6-6l13-13-5 18 14-12-10 27q-18 7-37-1Z"/>
      <path d="M-23-8l12 16 2-7 7 6 4-15 3 15 9-5-2 10" fill="var(--ink)"/>
      <path d="M-29 17q24 9 53-5m-46 9q22 7 44-3" fill="none"/></g><path class="cut-trace" pathLength="1" d="M-31 8q32 30 61-6" fill="none" stroke="var(--spark)" stroke-width="1.4"/>`,
    levy:()=>`<path d="M-30-19L5-2" stroke="currentColor" stroke-dasharray="1 3"/><g class="severed-ray"><path d="M5-2l18 11" class="engrave-fine"/><g transform="translate(25 10)">`+engravingStar+`</g></g>
      <g fill="none" stroke="currentColor" stroke-width="1.7"><g class="shear-upper"><ellipse cx="-16" cy="12" rx="5" ry="7"/><path d="M-12 8L18-24Q17-17-6 10Z" fill="var(--spark)"/></g>
      <g class="shear-lower"><ellipse cx="-7" cy="20" rx="5.5" ry="6.5"/><path d="M-7 13L19-19Q16-10-3 14Z" fill="var(--metal)"/></g><circle cx="1" cy="0" r="2.5" fill="var(--ink)"/></g>`,
    echo:()=>`<g class="bell-ring" fill="var(--metal)" stroke="var(--spark)" stroke-width="1.5"><circle cy="-22" r="4" fill="none"/>
      <path d="M-19 12q7-6 7-20a12 12 0 0 1 24 0q0 14 7 20l-1 3q-16 5-36 0z"/><ellipse cy="14" rx="17" ry="3" fill="var(--ink)"/><circle cy="17" r="3.5"/></g>
      <g class="echo-wave" fill="none" stroke="currentColor"><path d="M-21-12a27 27 0 0 0-1 22m46-22a27 27 0 0 1 0 22"/><path d="M-27-17a34 34 0 0 0-1 31m55-31a34 34 0 0 1 1 31" opacity=".6"/></g>`
  };
  function sealFigure(e) {
    const id='seal-window-'+(++sealNumber);
    let mark;
    if (seals[e.type]) mark=seals[e.type](id);
    else if (e.character) {
      const art=window.TarotArt?.mark(e.character)||'';
      mark='<g class="tarot-sigil '+e.character+'"><svg x="-24" y="-24" width="48" height="48" viewBox="0 0 24 24">'+art.replace(/^<svg[^>]*>|<\/svg>$/g,'')+'</svg></g>';
    } else {
      const art=window.SolarArt?.card(e.type)||'';
      mark='<defs><clipPath id="'+id+'"><circle r="36"/></clipPath></defs><g clip-path="url(#'+id+')"><g class="stamp-plate"><svg x="-77" y="-40" width="154" height="80" viewBox="0 0 144 74">'+art.replace(/^<svg[^>]*>|<\/svg>$/g,'')+'</svg></g></g>';
    }
    return '<svg class="seal-art" viewBox="-56 -56 112 112" aria-hidden="true">'+instrumentFace+'<g class="seal-impression">'+mark+'</g></svg>';
  }
  function reveal(board,phase,entries) {
    if (!entries?.length || !board || quiet()) return Promise.resolve();
    const stamps=entries.map(e=>{
      const aimed=e.target && e.role!==e.target;
      const seat=seatNames[e.role]+(aimed?' → '+seatNames[e.target]:'');
      return '<div class="flash-plate" data-role="'+e.role+'" data-sign="'+(e.character||e.type)+'">'+sealFigure(e)+
        '<strong>'+e.name+'</strong><small>'+seat+'</small></div>';
    }).join('');
    sealSound(phase,entries);
    return banner(board,'reveal','<small class="flash-caption">'+(phase==='fortune'?'运势揭晓':'战术揭晓')+'</small><div class="flash-plates">'+stamps+'</div>',entries.length>1?1420:1230);
  }
  function land(board,faces) {
    const seats=Object.keys(seatNames).filter(role=>Number.isInteger(faces?.[role]));
    if (!seats.length) return Promise.resolve();
    const totals=seats.map(role=>'<span class="land-reading" data-role="'+role+'"><i>'+window.SolarArt.role(role)+'</i><span>'+seatNames[role][0]+'</span><b>'+faces[role]+'</b></span>').join('');
    return banner(board,'land','<small>骰面落定</small><div>'+totals+'</div>',870);
  }
  function standoff(board,seats) {
    const iris=Array.from({length:6},(_,i)=>'<g transform="rotate('+i*60+')"><path class="iris-leaf" d="M0-30a30 30 0 0 1 26 15L4 4l-5-8 13-13Z"/></g>').join('');
    return banner(board,'verdict standoff','<svg aria-hidden="true" viewBox="-34 -34 68 68"><circle r="32"/>'+iris+'</svg><small>'+seats.map(role=>seatNames[role]).join(' · ')+'</small><b>全防</b><span>在场各席各加 1 黑暗</span>',1050);
  }
  const strikes = new Set();
  let paintRequest = null;

  function paintStrikes() {
    paintRequest = null;
    if (!strikes.size) { if (overlay) overlay.remove(); overlay = null; return; }
    if (!overlay) {
      overlay = document.createElement('canvas');
      overlay.setAttribute('aria-hidden','true');
      overlay.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483001';
      (document.fullscreenElement || document.body).append(overlay);
    }
    const ratio = Math.min(2,window.devicePixelRatio || 1);
    const w = Math.max(1,innerWidth), h = Math.max(1,innerHeight);
    if (overlay.width !== Math.round(w*ratio) || overlay.height !== Math.round(h*ratio)) {
      overlay.width = Math.round(w*ratio); overlay.height = Math.round(h*ratio);
    }
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,w,h);
    for (const strike of strikes) {
      if (!strike.el.isConnected) strike.el=strikeAnchor(strike.board.querySelector('#seat-'+strike.target)) || strike.el;
      if (!strike.from.isConnected) strike.from=strikeAnchor(strike.board.querySelector('#seat-'+strike.role)) || strike.from;
      if (!strike.el.isConnected || !strike.from.isConnected) continue;
      const bounds=strike.board.getBoundingClientRect(), target=pointAt(strike.el);
      const origin=pointAt(strike.from);
      ctx.save();
      ctx.beginPath();
      ctx.rect(bounds.left,bounds.top-3,bounds.width,Math.max(bounds.bottom,target.y+28,origin.y+28)-bounds.top+4);
      ctx.clip();
      window.AstralStrikes.draw(ctx,{...strike,...target,origin,bounds});
      ctx.restore();
    }
  }
  function queuePaint() {
    if (paintRequest === null) paintRequest = requestAnimationFrame(paintStrikes);
  }
  function pointAt(el) {
    const r=el.getBoundingClientRect();
    return {x:r.left+r.width*.5,y:r.top+r.height*.5};
  }
  function strikeAnchor(node) {return node?.querySelector('.seat-portrait,.puzzle-seat-head svg') || node;}
  function hit(el,kind='break',attackerEl,soundEnabled=true,hitInfo) {
    if (!el) return Promise.resolve();
    const board=el.closest('.table-stage,.puzzle-table');
    if (!board) return Promise.resolve();
    const from=strikeAnchor(attackerEl || el),to=strikeAnchor(el);
    const role=hitInfo?.attacker || attackerEl?.dataset.role || 'sun';
    const motion=!quiet(),timing=window.AstralStrikes.timing;
    if (soundEnabled) {
      const pan=node=>Math.max(-1,Math.min(1,2*pointAt(node).x/Math.max(1,innerWidth)-1));
      combatSound(role,kind!=='block',pan(to),motion?timing.contact/1000:0,pan(from),motion?timing.release/1000:0);
    }
    if (!motion) return Promise.resolve();
    const strike={el:to,from,board,role,target:hitInfo?.target || el.dataset.role,kind,t:0};
    const info=hitInfo ? document.createElement('div') : null;
    if(info){
      info.className='table-flash fx-verdict '+kind;
      info.setAttribute('aria-hidden','true');
      info.innerHTML='<small>'+seatNames[hitInfo.attacker]+'进攻　→　'+seatNames[hitInfo.target]+'</small><b>'+
        (kind==='break'?'破防':'格挡')+'</b><span>'+hitInfo.attack+' 攻　/　'+hitInfo.defense+' 防</span>';
      info.style.opacity='0';board.append(info);
    }
    strikes.add(strike);
    return timeline(timing.duration,t=>{
      strike.t=t;
      const elapsed=t*timing.duration;
      if(info) info.style.opacity=String(Math.max(0,Math.min(1,(elapsed-timing.contact)/85,(timing.duration-elapsed)/130)));
      queuePaint();
    },()=>{
      info?.remove();
      strikes.delete(strike);
      if (strikes.size) queuePaint();
      else {
        if (paintRequest!==null) cancelAnimationFrame(paintRequest);
        paintStrikes();
      }
    }).promise;
  }

  function reset() {
    stopVoices();
    for (const stop of Array.from(effects)) stop(true);
  }

  window.AstroFX = Object.freeze({flip,hit,reveal,land,turnover,dismissBanner,standoff,sound,prepareThrow,launch,impact,audio,reset});
})();
