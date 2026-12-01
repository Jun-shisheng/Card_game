/* Celestial tabletop effects. Gameplay supplies every result. */
(() => {
  'use strict';

  const tau = Math.PI * 2;
  const quiet = () => document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const effects = new Set();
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
    if (enabled) {
      const Constructor = window.AudioContext || window.webkitAudioContext;
      if (Constructor && !audioContext) {
        try {
          audioContext = new Constructor();
          master = audioContext.createGain();
          master.connect(audioContext.destination);
        } catch { audioContext = undefined; }
      }
      if (audioContext && audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    }
    if (master) master.gain.setTargetAtTime(enabled ? 0.23 : 0, audioContext.currentTime, 0.012);
    return enabled && Boolean(audioContext);
  }

  function note(frequency, duration, delay, volume, type = 'sine', endPitch = frequency, pan = 0) {
    if (!enabled || !audioContext || audioContext.state !== 'running') return;
    const at = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch, at + duration);
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + 0.007);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(envelope);
    const output = connectAt(envelope, pan);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.02);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); output?.disconnect(); };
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
    source.onended=()=>{source.disconnect();filter.disconnect();env.disconnect();output?.disconnect();};
  }
  function launch(seats,orientation) {
    const stereo={[orientation.left]:-.82,[orientation.right]:.82,[orientation.near]:0};
    seats.forEach((seat,i)=>{
      const pan=stereo[seat]||0;
      const theme={sun:[310,2350,135],moon:[680,3980,191],star:[550,3300,166]}[seat];
      const near=seat===orientation.near;
      sift(near?.52:.42,i*.025,theme[0],theme[1],near?.48:.37,pan,.13);
      note(theme[2],.18,i*.025,.26,'sine',52,pan);
      sift(.28,.18,theme[1],520,.17,pan*.4,.018);
    });
  }
  // Materials and impact energy come directly from the rigid-body contacts.
  const lastContact=new Map();
  function impact(event) {
    if (!enabled || event.speed < 0.7) return;
    const time=performance.now(), kind=event.kind;
    if(time-(lastContact.get(kind)??-1000)<54)return;
    lastContact.set(kind,time);
    const pan=event.x/4, strength=Math.min(.75,.12+event.speed*.052);
    if(kind==='dice'){
      sift(.066,0,2900,1080,strength*1.45,pan,.003);
      note(1560,.07,0,strength*.62,'triangle',670,pan);
      note(244,.11,0,strength*.48,'sine',76,pan);
      if(event.speed>3){
        note(95,.18,0,Math.min(.68,event.speed*.044),'sine',43,pan*.35);
        note(1090,.16,.061,.14,'sine',740,-pan*.64);
      }
    }else if(kind==='wall'){
      sift(.10,0,1670,370,strength,pan,.003);
      note(386,.10,0,strength*.55,'triangle',139,pan);
    }else{
      sift(.07,0,890,285,strength*.63,pan,.004);
      note(121,.12,0,strength*.75,'sine',53,pan);
    }
  }
  const flipping = new WeakMap();
  function flip(el, reveal) {
    if (typeof reveal !== 'function') reveal = () => {};
    if (el && flipping.has(el)) flipping.get(el).cancel();
    sound('card');
    if (!el || quiet()) { reveal(); return Promise.resolve(); }
    const rect = el.getBoundingClientRect();
    const back = document.createElement('div');
    back.setAttribute('aria-hidden','true');
    back.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;display:grid;place-items:center;' +
      'box-sizing:border-box;border:1px solid #394f46;border-radius:6px;background:#29483e;';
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
    const job = timeline(395,t => {
      const ease = t*t*(3-2*t);
      const scale = .92 + .08*Math.abs(Math.cos(Math.PI*ease));
      const angle = ease*180;
      if (angle < 90) {
        el.style.opacity='0';
        back.style.transform='perspective(640px) rotateY('+angle+'deg) scale('+scale+')';
      } else {
        back.style.display='none';
        unveil();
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

  const colors = {break:'#b77550',block:'#547a90',dark:'#8a7097',light:'#c28d4d'};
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
    for (const strike of strikes) paintStrike(ctx,strike);
  }
  function queuePaint() {
    if (paintRequest === null) paintRequest = requestAnimationFrame(paintStrikes);
  }
  function pointAt(el) {
    const r = el.getBoundingClientRect();
    return { x:r.left+r.width*.5,y:r.top+r.height*.5,size:Math.min(68,Math.max(25,Math.min(r.width,r.height)*.47)) };
  }
  function paintStrike(ctx,s) {
    const t = s.t, c = colors[s.kind];
    const arrival = s.origin ? .34 : 0;
    ctx.save();
    if (s.origin && t < .68) {
      const q = Math.min(1, t/arrival), tail = Math.max(0, q-.43+(Math.max(0,t-arrival)*1.62));
      const dx = s.x-s.origin.x, dy = s.y-s.origin.y;
      const fromX = s.origin.x+dx*tail, fromY=s.origin.y+dy*tail;
      const toX=s.origin.x+dx*q, toY=s.origin.y+dy*q;
      const grad=ctx.createLinearGradient(fromX,fromY,toX+.01,toY+.01);
      grad.addColorStop(0,'transparent');grad.addColorStop(.73,c);grad.addColorStop(1,c);
      ctx.lineCap='round'; ctx.strokeStyle=grad;
      ctx.beginPath();ctx.moveTo(fromX,fromY);ctx.lineTo(toX,toY);
      ctx.lineWidth=7;ctx.globalAlpha=.18;ctx.stroke();
      ctx.lineWidth=2;ctx.globalAlpha=.94;ctx.stroke();
    }
    if (t >= arrival) {
      const p = (t-arrival)/(1-arrival);
      const travel = 1-(1-p)*(1-p);
      const radius = s.size*(.22+travel*.88);
      ctx.translate(s.x,s.y);ctx.strokeStyle=c; ctx.fillStyle=c;
      ctx.globalAlpha=(1-p)*.9;ctx.lineWidth=.7+1.8*(1-p);
      ctx.beginPath();
      if (s.kind === 'block') {
        for (let i=0;i<6;i++) {
          const a = i*tau/6+Math.PI/6;
          if (i===0) ctx.moveTo(Math.cos(a)*radius,Math.sin(a)*radius);
          else ctx.lineTo(Math.cos(a)*radius,Math.sin(a)*radius);
        }
        ctx.closePath();
      } else ctx.arc(0,0,radius,0,tau);
      ctx.stroke();
    }
    ctx.restore();
  }
  function hit(el,kind='break',attackerEl) {
    if (!el) return Promise.resolve();
    if (!(kind in colors)) kind='break';
    const strong = kind==='break' || kind==='dark';
    note(strong?165:523,.25,attackerEl ? .15 : 0,.35,'triangle',strong?69:392);
    note(strong?660:784,.33,.20,.15);
    if (quiet()) return Promise.resolve();
    const strike={...pointAt(el),kind,t:0,origin:attackerEl ? pointAt(attackerEl) : null,};
    strikes.add(strike);
    return timeline(strike.origin ? 640 : 420,t=>{strike.t=t;queuePaint();},()=>{
      strikes.delete(strike);
      if (strikes.size) queuePaint();
      else {
        if (paintRequest!==null) cancelAnimationFrame(paintRequest);
        paintStrikes();
      }
    }).promise;
  }

  function reset() {
    for (const stop of Array.from(effects)) stop(true);
  }

  window.AstroFX = Object.freeze({flip,hit,sound,launch,impact,audio,reset});
})();
