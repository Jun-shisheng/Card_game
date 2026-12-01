/* The physical die is authoritative. Render and game use the same final quaternion. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vendor/cannon-es.js'));
  else root.DiceTable = factory(root.CANNON);
})(globalThis, function (C) {
  'use strict';
  const TAU = Math.PI * 2, DT = 1 / 120;
  const HALF = 0.51, W = 3.95, D = 3.38, GRAVITY = 24, FRAME_DEPTH=6.35;
  const roles = ['sun', 'moon', 'star'];
  const places=['near','left','right'];
  const defaults={near:'sun',left:'moon',right:'star'};
  let seats={...defaults};
  const slotFor=(order,seat)=>places.find(p=>order[p]===seat);
  function validated(order) {
    if(!order)return {...defaults};
    const all=places.map(slot=>order[slot]);
    if(new Set(all).size!==3||all.some(role=>!roles.includes(role)))throw new TypeError('The table must have three distinct seats.');
    return Object.fromEntries(places.map(slot=>[slot,order[slot]]));
  }
  const names = {sun:'日',moon:'月',star:'星'};
  const materials = {
    sun:  ['#deaa90','#c38b74','#a46d59','#49332d','#6b483b'],
    moon: ['#c1d7df','#9bb8c6','#7895a5','#2d404c','#485d67'],
    star: ['#c4b5d1','#ab99b8','#8d7b9d','#45374c','#5e4e67']
  };
  const V = (x,y,z) => new C.Vec3(x,y,z);
  const faces = [
    {n:V(1,0,0),u:V(0,0,-1),v:V(0,-1,0),p:3},
    {n:V(-1,0,0),u:V(0,0,1),v:V(0,-1,0),p:4},
    {n:V(0,1,0),u:V(1,0,0),v:V(0,0,1),p:1},
    {n:V(0,-1,0),u:V(1,0,0),v:V(0,0,-1),p:6},
    {n:V(0,0,1),u:V(1,0,0),v:V(0,-1,0),p:2},
    {n:V(0,0,-1),u:V(-1,0,0),v:V(0,-1,0),p:5}
  ];
  const upper = q => faces.reduce((a,b) => q.vmult(a.n).y > q.vmult(b.n).y ? a : b);
  const clamp = (x,l,h) => Math.max(l,Math.min(h,x));
  const Q = a => new C.Quaternion(...a);
  const arr = q => [q.x,q.y,q.z,q.w];
  const centered = {sun:-1.65,moon:0,star:1.65};
  const halfWidth = aspect => W+Math.round(Math.max(0,(Number.isFinite(aspect)?aspect*FRAME_DEPTH/2.24:W)-W)*10)/10;

  function seedRandom(seed) {
    let n = seed >>> 0;
    return () => {
      n = (n + 0x6d2b79f5) | 0;
      let x = Math.imul(n ^ (n >>> 15), 1 | n);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randomQuaternion(rand) {
    const a=rand(),b=TAU*rand(),c=TAU*rand(),r=Math.sqrt(1-a),s=Math.sqrt(a);
    return new C.Quaternion(r*Math.sin(b),r*Math.cos(b),s*Math.sin(c),s*Math.cos(c));
  }
  // Static presentation after a spell changes the displayed number.
  function poseFor(value,yaw=0.2) {
    const face=faces.find(f=>f.p===value)||faces[2];
    const q=new C.Quaternion().setFromVectors(face.n,V(0,1,0));
    return new C.Quaternion().setFromAxisAngle(V(0,1,0),yaw).mult(q);
  }
  function snapshot(body) {
    const {x,y,z}=body.position;
    return {seat:body.seat,value:upper(body.quaternion).p,x,y,z,q:arr(body.quaternion)};
  }
  function cleanEntries(entries) {
    const byRole=new Map();
    for (const e of entries || []) if (e && roles.includes(e.seat)) byRole.set(e.seat,e);
    return [...byRole.values()];
  }

  function run(entries, options={}, capture=false) {
    entries=cleanEntries(entries);
    const rand=seedRandom(options.seed ?? Math.floor(Math.random()*4294967296));
    const jitter=a=>(rand()*2-1)*a;
    const arenaWidth=halfWidth(options.aspect);
    const order=validated(options.seats);
    const previous=cleanEntries(options.previous);
    const active=new Set(entries.map(e=>e.seat));
    const world=new C.World({gravity:V(0,-GRAVITY,0),allowSleep:true});
    world.solver.iterations=18;
    const dieMat=new C.Material('die'),felt=new C.Material('felt'),rail=new C.Material('rail');
    for(const [mat,friction,restitution] of [[felt,.34,.51],[rail,.29,.77],[dieMat,.40,.88]]) {
      world.addContactMaterial(new C.ContactMaterial(dieMat,mat,{friction,restitution,
        contactEquationStiffness:8e7,contactEquationRelaxation:3}));
    }
    function fixture(kind,x,y,z,sx,sy,sz,material) {
      const b=new C.Body({mass:0,material,shape:new C.Box(V(sx,sy,sz)),position:V(x,y,z)});
      b.kind=kind; world.addBody(b);
    }
    fixture('floor',0,-.2,0,arenaWidth+1,.2,D+1,felt);
    for(const s of [-1,1]) {
      fixture('wall',s*(arenaWidth+.15),2,0,.15,2.5,D+.3,rail);
      fixture('wall',0,2,s*(D+.15),arenaWidth+.3,2.5,.15,rail);
    }
    const bodies=[],events=[],frames=[],launches=[],thrown=[];
    const lastImpact=new Map();
    let time=0;
    function collisions(self,event) {
      const other=event.body;
      if(other.seat && roles.indexOf(other.seat)<roles.indexOf(self.seat))return;
      const speed=Math.abs(event.contact.getImpactVelocityAlongNormal());
      if(speed < (other.seat ? .22 : .62))return;
      const kind=other.seat?'dice':other.kind;
      const key=self.seat+'-'+(other.seat||kind);
      if(time-(lastImpact.get(key)??-1)<.062)return;
      lastImpact.set(key,time);
      const offset=event.contact.bi===self?event.contact.ri:event.contact.rj;
      events.push({kind,speed,time,seats:other.seat?[self.seat,other.seat]:[self.seat],
        x:self.position.x+offset.x,y:self.position.y+offset.y,z:self.position.z+offset.z});
    }
    function body(seat) {
      const b=new C.Body({mass:1,shape:new C.Box(V(HALF,HALF,HALF)),material:dieMat,
        sleepSpeedLimit:.13,sleepTimeLimit:.12,linearDamping:.065,angularDamping:.12});
      b.seat=seat;
      b.addEventListener('collide',e=>collisions(b,e));
      bodies.push(b);world.addBody(b);return b;
    }
    for(const p of previous.filter(p=>!active.has(p.seat))) {
      const b=body(p.seat);
      b.position.set(p.x??centered[p.seat],p.y??HALF,p.z??0);
      b.quaternion.copy(p.q ? Q(p.q) : poseFor(p.value));
      // A retained cube must participate with its true inverse mass on the first impact.
      b.allowSleep=false;
    }
    const opponent=previous.find(p=>p.seat===options.targetSeat&&!active.has(p.seat)) ||
      previous.find(p=>!active.has(p.seat));
    for(const entry of entries) {
      const b=body(entry.seat);
      const slot=slotFor(order,entry.seat),near=slot==='near';
      let x=near?jitter(.16):(slot==='left'?-1:1)*(arenaWidth-1.02);
      let z=near?D-1.02:-D+1.24;
      const height=near?.95:.98;
      let tx=jitter(.24),tz=-.19+jitter(.15),flight=.735+jitter(.017);
      let arrival=1.78+jitter(.13);
      if(entries.length===1 && opponent) {
        // Aimed throws still come from this player's own rim.
        const targetX=opponent.x??centered[opponent.seat], targetZ=opponent.z??0;
        if(near&&Math.hypot(targetX-x,targetZ-z)<2.6)x+=(targetX<0?1:-1)*Math.min(1.60,arenaWidth*.23);
        if(!near&&Math.abs(targetX-x)<2.0)z=clamp(z+1.23,-D+.77,D-.77);
        const dx=targetX-x,dz=targetZ-z,length=Math.hypot(dx,dz)||1;
        const miss=(rand()<.5?-1:1)*(.13+rand()*.29);
        tx=targetX+(-dx*.25-dz*miss)/length;tz=targetZ+(-dz*.25+dx*miss)/length;
        if(length<5.7){
          const cushion=near?-D+.73:D-.73;
          tz=cushion+(cushion-tz)/.81;
        }
        // Land ahead of the opponent to transfer momentum into its side, not its top.
        flight=clamp(.54+Math.hypot(tx-x,tz-z)*.014,.57,.80);arrival=-.73;
      }
      x+=jitter(.06); z+=jitter(.06);
      b.position.set(x,height,z);
      b.quaternion.copy(randomQuaternion(rand));
      const vy=(arrival-height+.5*GRAVITY*flight*flight)/flight;
      b.velocity.set((tx-x)/flight,vy,(tz-z)/flight);
      b.angularVelocity.set(jitter(18),jitter(15),jitter(18));
      launches.push({seat:entry.seat,slot,x,y:height,z,vx:b.velocity.x,vy,vz:b.velocity.z,maxY:height,pathLength:0});
      thrown.push(b);
    }
    const sample=()=>bodies.map(snapshot);
    if(capture)frames.push(sample());
    let stable=0;
    for(let step=1;step<=600;step++) {
      time=step*DT;world.step(DT);
      for(let i=0;i<thrown.length;i++){
        const b=thrown[i],l=launches[i];l.maxY=Math.max(l.maxY,b.position.y);
        l.pathLength+=b.position.distanceTo(b.previousPosition);
      }
      if(capture && step%2===0)frames.push(sample());
      // Four resting contacts can occasionally balance a cube on a corner of another.
      // Let gravity finish the roll, nudging an ambiguous cocked die only after it stops.
      const slow=bodies.every(b=>b.velocity.lengthSquared()<.02&&b.angularVelocity.lengthSquared()<.032);
      if(time>.85&&slow)stable++;else stable=0;
      if(stable>=14) {
        const cocked=bodies.find(b=>b.quaternion.vmult(upper(b.quaternion).n).y<.94);
        if(cocked&&time<3.95){
          cocked.wakeUp();
          cocked.applyImpulse(V(jitter(.42),.83,jitter(.42)),V(.30,0,.26));stable=0;
        }else break;
      }
    }
    const dice=sample();
    const values=Object.fromEntries(dice.map(d=>[d.seat,d.value]));
    const changed=previous.filter(p=>!active.has(p.seat)&&values[p.seat]!==p.value).map(p=>p.seat);
    return {dice,values,changed,frames,events,time,arenaHalfWidth:arenaWidth,seats:order,launches,contacts:events.filter(e=>e.kind==='dice').length,
      floorBounces:events.filter(e=>e.kind==='floor').length,wallBounces:events.filter(e=>e.kind==='wall').length};
  }

  const SIGNS=[-1,1], bevel=.885;
  const shells=[];
  // Small bevels catch the light between adjacent surfaces.
  for(let i=0;i<3;i++)for(const a of SIGNS)for(const b of SIGNS){
    const j=(i+1)%3,k=(i+2)%3, n=[0,0,0];n[i]=a;n[j]=b;
    const verts=[[1,bevel,-bevel],[1,bevel,bevel],[bevel,1,bevel],[bevel,1,-bevel]].map(s=>{
      const v=[0,0,0];v[i]=a*s[0];v[j]=b*s[1];v[k]=s[2];return V(...v);
    });
    shells.push({n:V(...n).unit(),verts});
  }
  for(const a of SIGNS)for(const b of SIGNS)for(const c of SIGNS) {
    shells.push({n:V(a,b,c).unit(),verts:[V(a,b*bevel,c*bevel),V(a*bevel,b,c*bevel),V(a*bevel,b*bevel,c)]});
  }
  const pips=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[1,-1],[-1,1],[1,1]],
    [[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],[[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]];
  const textures=new Map();
  function texture(seat,value) {
    const key=seat+'-'+value;
    if(textures.has(key))return textures.get(key);
    const tile=document.createElement('canvas');tile.width=tile.height=144;
    const g=tile.getContext('2d'),p=materials[seat];
    const bg=g.createLinearGradient(0,0,144,144);
    bg.addColorStop(0,p[0]);bg.addColorStop(.72,p[1]);bg.addColorStop(1,p[1]);
    g.fillStyle=bg;g.fillRect(0,0,144,144);
    if(value>=1&&value<=6) {
      for(const [dx,dy] of pips[value]) {
        const x=72+dx*32,y=72+dy*33,r=value===1?13:10;
        // Light grazes the lower lip of a recessed pip.
        g.fillStyle='rgba(255,249,236,.50)';
        g.beginPath();g.arc(x,y+1.5,r+.5,0,TAU);g.fill();
        const inset=g.createLinearGradient(x,y-r,x,y+r);
        inset.addColorStop(0,p[3]);inset.addColorStop(.77,p[4]);inset.addColorStop(1,p[4]);
        g.fillStyle=inset;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
      }
    } else {
      g.fillStyle=p[4];g.textAlign='center';g.textBaseline='middle';g.font='bold 78px Georgia,serif';
      g.fillText(String(value),72,75);
    }
    textures.set(key,tile);return tile;
  }
  let canvas,ctx,observer,width=1,height=1,display=[],rest=[],playback;
  let lastThrow=null,viewWidth=W,restWidth=W,finalMarks=[];
  const up=.76,front=Math.sqrt(1-up*up),eye=17;
  function project(p) {
    const depth=up*(p.y-.52)+front*p.z;
    const perspective=eye/(eye-depth);
    const scale=Math.min(width/(2.24*viewWidth),height/FRAME_DEPTH)*perspective;
    return {x:width*.5+p.x*scale,y:height*.51+(up*p.z-front*(p.y-.52))*scale,scale};
  }
  function path(points) {
    ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
  }
  function groundMark(d) {
    const altitude=Math.max(0,d.y-HALF);
    const p=project(V(d.x+.11+altitude*.29,.005,d.z+.08+altitude*.31));
    const radius=p.scale*(.68+altitude*.21);
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.62);
    const grad=ctx.createRadialGradient(0,0,0,0,0,radius);
    grad.addColorStop(0,'rgba(4,11,16,'+(.57/(1+altitude*.7))+')');
    grad.addColorStop(.50,'rgba(3,10,14,'+(.33/(1+altitude))+')');grad.addColorStop(1,'rgba(3,10,14,0)');
    ctx.fillStyle=grad;ctx.fillRect(-radius,-radius,radius*2,radius*2);ctx.restore();
  }
  function drawOne(d,activeLight=0) {
    const q=Q(d.q),cols=materials[d.seat],center=V(d.x,d.y,d.z);
    const localPoint=v=>project(q.vmult(v).scale(HALF).vadd(center));
    const camera=V(-center.x,eye*up-center.y,eye*front-center.z).unit();
    for(const facet of shells) {
      const n=q.vmult(facet.n);
      if(n.dot(camera)<=.005)continue;
      path(facet.verts.map(localPoint));
      ctx.fillStyle=cols[2];ctx.fill();
      const lit=clamp((-.42*n.x+.79*n.y+.43*n.z+1)*.5,0,1);
      ctx.globalAlpha=lit*.90;ctx.fillStyle=cols[0];ctx.fill();ctx.globalAlpha=1;
      if(activeLight>0){
        const spec=Math.max(0,-.28*n.x+.86*n.y+.42*n.z);
        ctx.fillStyle='rgba(255,251,222,'+(activeLight*.60*spec**8)+')';ctx.fill();
      }
    }
    const actual=upper(q).p;
    for(const face of faces) {
      const normal=q.vmult(face.n);
      if(normal.dot(camera)<=.005)continue;
      const verts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>localPoint(
        face.n.vadd(face.u.scale(x*bevel)).vadd(face.v.scale(y*bevel))));
      const [a,b,,c]=verts;
      path(verts);ctx.fillStyle=cols[1];ctx.fill();ctx.save();ctx.clip();
      // Tangent projection of this small face on the perspective camera plane.
      ctx.transform((b.x-a.x)/144,(b.y-a.y)/144,(c.x-a.x)/144,(c.y-a.y)/144,a.x,a.y);
      const val=face.p===actual && d.override!==undefined ? d.override : face.p;
      ctx.drawImage(texture(d.seat,val),0,0,145,145);
      const shade=clamp(.38-(.38*normal.y-.12*normal.x+.08*normal.z),0,.45);
      ctx.fillStyle='rgba(18,16,31,'+shade+')';ctx.fillRect(0,0,146,146);
      if(activeLight>0){
        const sheen=clamp(-normal.x*.41+normal.y*.77+normal.z*.48,0,1)**8;
        ctx.fillStyle='rgba(255,244,220,'+activeLight*sheen*.20+')';ctx.fillRect(0,0,146,146);
      }
      ctx.restore();
    }
  }

  const emission={
    sun:{tint:'#ff852d',core:'#fff1ac',rgb:'255,106,32'},
    moon:{tint:'#59daff',core:'#ecffff',rgb:'49,194,255'},
    star:{tint:'#cf76ff',core:'#ffe6ff',rgb:'190,84,255'}
  };
  const glowTiles=new Map();
  function glow(x,y,rx,ry,seat,strength) {
    if(rx<.5||ry<.5||strength<.012)return;
    let tile=glowTiles.get(seat);
    if(!tile){
      tile=document.createElement('canvas');tile.width=tile.height=96;
      const g=tile.getContext('2d'),rgb=emission[seat].rgb;
      const grad=g.createRadialGradient(48,48,0,48,48,48);
      for(const [at,a] of [[0,.94],[.19,.69],[.48,.28],[1,0]])grad.addColorStop(at,'rgba('+rgb+','+a+')');
      g.fillStyle=grad;g.fillRect(0,0,96,96);glowTiles.set(seat,tile);
    }
    ctx.globalAlpha=clamp(strength,0,1);ctx.drawImage(tile,x-rx,y-ry,rx*2,ry*2);ctx.globalAlpha=1;
  }
  function makeShow(frames,result,previous,active) {
    const strongest=result.events.filter(e=>e.kind==='dice'&&e.speed>3).sort((a,b)=>b.speed-a.speed)[0];
    const groundPulse=strongest||result.events.find(e=>e.kind==='floor'&&e.speed>5);
    const tracks=frames[0].map((d,i)=>({seat:d.seat,i,active:active.some(e=>e.seat===d.seat)}));
    const hits=result.events.filter(e=>e.kind==='dice'||e.speed>(e.kind==='wall'?1.55:2)).map((e,i)=>{
      const major=e===strongest;
      const prng=seedRandom(173+i*3329+Math.round(e.time*3217));
      const count=e.kind==='dice'?(major?56:20):e.kind==='wall'?16:7;
      const particles=Array.from({length:count},(_,k)=>({
        angle:TAU*(k+prng()*.74)/count,speed:.55+prng()*1.3,
        size:.48+prng()*.9,linger:.55+prng()*.45,offset:prng()*.1,
        seat:e.seats[k%e.seats.length],twist:prng()*TAU,elevation:prng()*1.6-.45
      }));
      return {e,major,groundPulse:e===groundPulse,particles,rotation:prng()*.7-.35};
    });
    const marks=result.changed.map(seat=>({seat,from:previous.find(p=>p.seat===seat).value,to:result.values[seat]}));
    return {frames,tracks,hits,strongest,marks,time:result.time};
  }
  function prism(x,y,size,angle,color) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=color;ctx.beginPath();
    ctx.moveTo(-size,0);ctx.lineTo(-size*.12,-size*.16);ctx.lineTo(0,-size*.65);
    ctx.lineTo(size*.13,-size*.16);ctx.lineTo(size,0);ctx.lineTo(size*.12,size*.14);
    ctx.lineTo(0,size*.65);ctx.lineTo(-size*.12,size*.14);ctx.closePath();ctx.fill();ctx.restore();
  }
  function ribbon(points,weight,lane,phase) {
    const right=[],left=[];
    for(let i=0;i<points.length;i++){
      const p=points[i],next=points[Math.min(i+1,points.length-1)],prev=points[Math.max(i-1,0)];
      const dx=next.x-prev.x,dy=next.y-prev.y,m=Math.hypot(dx,dy)||1,u=i/(points.length-1);
      const nx=-dy/m,ny=dx/m,w=p.scale*weight*u**.70;
      const offset=lane*p.scale*.32*Math.sin(u*7+phase)*(1-u*.68);
      left.push({x:p.x+nx*(offset+w),y:p.y+ny*(offset+w)});
      right.push({x:p.x+nx*(offset-w),y:p.y+ny*(offset-w)});
    }
    path(left.concat(right.reverse()));ctx.fill();
  }
  function afterimage(show,track,t) {
    const f=Math.min(show.frames.length-1,Math.floor(t*60));
    const lookback=track.seat==='moon'?44:38;
    const positions=[];
    for(let i=Math.max(0,f-lookback);i<f;i+=2)positions.push(project(show.frames[i][track.i]));
    positions.push(project(show.frames[f][track.i]));
    if(positions.length<2)return;
    const first=positions[0],last=positions[positions.length-1],s=last.scale;
    const dist=positions.reduce((v,p,i)=>i?v+Math.hypot(p.x-positions[i-1].x,p.y-positions[i-1].y):0,0);
    const strength=clamp((dist/s-.12)*.8,0,1);
    if(strength<.03)return;
    const {rgb,tint,core}=emission[track.seat];
    const grad=ctx.createLinearGradient(first.x,first.y,last.x+.1,last.y+.1);
    grad.addColorStop(0,'rgba('+rgb+',0)');grad.addColorStop(.26,'rgba('+rgb+',.23)');
    grad.addColorStop(.76,tint);grad.addColorStop(1,core);
    ctx.fillStyle=grad;
    ctx.globalAlpha=.19*strength;ribbon(positions,.67,0,t*8);
    ctx.globalAlpha=.88*strength;ribbon(positions,.31,0,t*10);
    ctx.globalAlpha=.93*strength;ribbon(positions,.075,1,t*10);ribbon(positions,.035,-1,t*11+.8);
    ctx.globalAlpha=.84*strength;ctx.fillStyle=core;ribbon(positions,.037,0,t*8);
    ctx.globalAlpha=1;
    // A pool of moving colour on the felt anchors each airborne wake to the table.
    for(let i=Math.max(0,f-lookback);i<=f;i+=7){
      const d=show.frames[i][track.i],floor=project({x:d.x,y:.01,z:d.z});
      const weight=1-(f-i)/lookback;
      glow(floor.x,floor.y,floor.scale*(.84+d.y*.16),floor.scale*.44,track.seat,strength*weight*.48);
    }
    for(let i=1;i<positions.length;i++){
      const p=positions[i],u=i/positions.length;
      const j=(Math.max(0,f-lookback)+i*2)*3.33;
      const x=p.x+Math.sin(j*7.1)*s*.55*(1-u*.58);
      const y=p.y+Math.cos(j*2.6)*s*.46*(1-u*.58);
      ctx.globalAlpha=strength*(.24+.66*u);
      if(track.seat==='star'){
        prism(x,y,s*(.034+.073*u),j*.06,core);
        if(i%3===0){ctx.strokeStyle=tint;ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(x,y);ctx.stroke();}
      }
      else if(track.seat==='moon'){
        const dx=(last.x-first.x)*.047,dy=(last.y-first.y)*.047,len=Math.hypot(dx,dy)||1;
        ctx.fillStyle=i%3?core:tint;ctx.beginPath();ctx.moveTo(x-dx,y-dy);
        ctx.lineTo(x-dy/len*s*.026,y+dx/len*s*.026);ctx.lineTo(x+dx*.54,y+dy*.54);ctx.closePath();ctx.fill();
      }else{
        // Embers peel off the hot core in tapered tongues.
        const prev=positions[i-1];ctx.fillStyle=i%3?tint:core;ctx.beginPath();
        ctx.moveTo(prev.x,prev.y);ctx.quadraticCurveTo(x,y+s*.11,x,y);
        ctx.quadraticCurveTo(x-s*.04,y-s*.06,prev.x,prev.y);ctx.fill();
        ctx.beginPath();ctx.arc(x,y,s*(.016+.029*u),0,TAU);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
    glow(last.x,last.y,s*.94,s*.83,track.seat,.62*strength);
  }
  function launch(show,track,t) {
    if(!track.active||t>.43)return;
    const a=project(show.frames[0][track.i]),next=project(show.frames[Math.min(5,show.frames.length-1)][track.i]);
    const strength=(1-t/.43)**1.2,angle=Math.atan2(next.y-a.y,next.x-a.x),s=a.scale;
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(angle);
    const gradient=ctx.createLinearGradient(-s*1.8,0,s*.45,0);
    gradient.addColorStop(0,'rgba('+emission[track.seat].rgb+',0)');gradient.addColorStop(.72,emission[track.seat].tint);
    gradient.addColorStop(1,emission[track.seat].core);
    for(const lane of [-1,0,1]){
      ctx.globalAlpha=strength*(lane?.62:.91);ctx.fillStyle=gradient;ctx.beginPath();
      ctx.moveTo(-s*(lane?2.3:2.9),s*lane*.43);ctx.lineTo(s*.58,s*lane*.10);
      ctx.lineTo(-s*.70,s*lane*.35+s*.039);ctx.closePath();ctx.fill();
    }
    // A short transverse pressure cone stays at the player's release point.
    for(let i=0;i<3;i++){
      ctx.globalAlpha=strength*(.82-i*.13);ctx.strokeStyle=i===0?emission[track.seat].core:emission[track.seat].tint;
      ctx.lineWidth=Math.max(1,s*(.042-i*.007));ctx.beginPath();
      ctx.ellipse(-s*(.17+i*.22+t*.6),0,s*(.2+i*.04),s*(.58+i*.15+t*1.3),0,-1.45,1.45);ctx.stroke();
    }
    ctx.restore();
  }
  function groundSparks(hit,q,strength) {
    // Light runs across the table under the contact before the last fragments fade.
    const travel=1-(1-q)**2, base=hit.major?3.8:1.8;
    const opacity=Math.sin(Math.PI*q)**.8*strength;
    const samples=hit.major?7:4;
    for(let i=0;i<samples;i++){
      const k=hit.particles[Math.floor(i*hit.particles.length/samples)];
      const radius=.20+base*travel*(.72+k.size*.22);
      const angle=k.angle+travel*(.28+k.size*.16);
      const sweep=(.045+.09*k.size)*Math.sin(Math.PI*q);
      const ground=a=>project({x:hit.e.x+radius*Math.cos(a),y:.025,z:hit.e.z+radius*Math.sin(a)});
      const tail=ground(angle-sweep),mid=ground(angle-sweep*.5),tip=ground(angle);
      ctx.globalAlpha=opacity*.46;ctx.strokeStyle=emission[k.seat].tint;
      ctx.lineWidth=Math.max(.65,tip.scale*.016*k.size);
      ctx.beginPath();ctx.moveTo(tail.x,tail.y);ctx.quadraticCurveTo(mid.x,mid.y,tip.x,tip.y);ctx.stroke();
      ctx.globalAlpha=opacity*.80;
      prism(tip.x,tip.y,Math.max(1.1,tip.scale*.07*k.size)*(1-q*.40),.12,emission[k.seat].core);
    }
    ctx.globalAlpha=1;
  }
  function impact(hit,age,frontLayer) {
    const {e,major,particles}=hit;
    const isDice=e.kind==='dice',isRail=e.kind==='wall';
    const duration=isDice?(major?.74:.45):isRail?.42:.32;
    if(age<0||age>duration)return;
    const q=age/duration,fade=(1-q)**1.30,p=project(e),s=p.scale;
    const strength=clamp(e.speed/(isDice?8:6),.22,1);
    const seat=e.seats[0],tint=emission[seat].tint,core=emission[seat].core;
    const travel=1-(1-q)**2.5;
    ctx.save();
    if(!frontLayer) {
      const radius=s*((major?3.53:isDice?1.65:isRail?1.18:.82)*travel+.12);
      glow(p.x,p.y,s*(major?3.65:1.25)*(1+q),s*(major?2.2:.84),seat,fade*strength*(isDice?1:.65));
      if(isDice){
        const ground=project({x:e.x,y:0,z:e.z});
        const pulse=Math.max(0,q-.055),reach=.32+(major?4.65:1.9)*(1-(1-pulse)**2);
        glow(ground.x,ground.y,ground.scale*reach*1.05,ground.scale*reach*.68,e.seats[1]||seat,fade*.55*strength);
        ctx.globalAlpha=fade*strength*(major?.81:.42);
        ctx.strokeStyle=emission[e.seats[1]||seat].tint;ctx.lineWidth=Math.max(1.0,s*.038*fade);
        ctx.beginPath();
        for(let i=0;i<=44;i++){
          const a=i*TAU/44,g=project({x:e.x+Math.cos(a)*reach,y:.035,z:e.z+Math.sin(a)*reach});
          if(i===0)ctx.moveTo(g.x,g.y);else ctx.lineTo(g.x,g.y);
        }
        ctx.stroke();
      }
      if(hit.groundPulse)groundSparks(hit,q,strength);
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(hit.rotation);ctx.scale(1,isDice?.60:isRail?.50:.34);
      ctx.strokeStyle=tint;ctx.globalAlpha=fade*.8*strength;ctx.lineWidth=Math.max(1,s*.039*fade);
      ctx.beginPath();ctx.arc(0,0,radius,0,TAU);ctx.stroke();
      if(isDice){
        ctx.strokeStyle=core;ctx.lineWidth=Math.max(.75,s*.016);
        for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(0,0,radius*1.13,i*2.17+q,i*2.17+q+1.18);ctx.stroke();}
      }
      ctx.restore();
    }else{
      for(let i=0;i<particles.length;i++){
        const k=particles[i],life=clamp((q-k.offset)/k.linger,0,1);
        if(life<=0||life>=1)continue;
        const a=k.angle;
        const d=.10+(1-(1-life)**2)*(major?3.55:isDice?1.75:1.13)*k.speed;
        const world={x:e.x+Math.cos(a)*d,y:Math.max(.04,e.y+d*k.elevation-2.85*life*life),z:e.z+Math.sin(a)*d};
        const point=project(world),x=point.x,y=point.y;
        const delta=Math.hypot(x-p.x,y-p.y)||1,dx=(x-p.x)/delta,dy=(y-p.y)/delta;
        const len=s*k.size*(isDice?.43:.19)*(1-life);
        ctx.globalAlpha=(1-life)**.75*strength;
        ctx.strokeStyle=i%3?emission[k.seat].tint:'#fff4d9';
        ctx.lineWidth=Math.max(.62,s*(i%4?.021:.042)*(1-life));
        ctx.beginPath();ctx.moveTo(x-dx*len,y-dy*len);ctx.lineTo(x,y);ctx.stroke();
        if(isDice&&i%5===0)prism(x,y,s*.09*k.size*(1-life),k.twist,emission[k.seat].core);
      }
      if(isDice&&age<.15){
        ctx.globalAlpha=(1-age/.15)*strength;
        prism(p.x,p.y,s*(major?1.87:.80)*(1-q),hit.rotation,'#fff7d8');
        if(major){
          const streak=ctx.createLinearGradient(p.x-s*4,p.y,p.x+s*4,p.y);
          streak.addColorStop(0,'transparent');streak.addColorStop(.40,tint);streak.addColorStop(.5,'#fffce7');
          streak.addColorStop(.60,emission[e.seats[1]||seat].tint);streak.addColorStop(1,'transparent');
          ctx.fillStyle=streak;ctx.fillRect(p.x-s*4,p.y-1.3,s*8,2.6);
        }
      }
    }
    ctx.restore();
  }
  function marks(dice,changes,alpha) {
    if(!changes.length||alpha<=0)return;
    ctx.save();
    for(const change of changes) {
      const d=dice.find(item=>item.seat===change.seat&&item.value===change.to);if(!d)continue;
      const p=project(d),s=p.scale,y=clamp(p.y-s*.79,13,height-13),x=clamp(p.x,26,width-26);
      const label=change.from+' → '+change.to;
      ctx.font='bold '+Math.max(11,Math.min(16,s*.24))+'px system-ui, sans-serif';
      const w=ctx.measureText(label).width+12,h=Math.max(16,s*.32);
      ctx.globalAlpha=.90*alpha;ctx.fillStyle='#1e2632';ctx.fillRect(x-w/2,y-h/2,w,h);
      ctx.fillStyle=emission[d.seat].tint;ctx.fillRect(x-w/2,y+h/2-1,w,1);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fcf3e5';ctx.fillText(label,x,y+.25);
    }
    ctx.restore();
  }
  function render(dice, show, t=0) {
    display=dice;
    if(!ctx || !canvas)return;
    ctx.clearRect(0,0,width,height);
    ctx.save();
    let light=0;
    if(show){
      light=Math.min(1,.42+t*5,Math.max(0,(show.time-t)*3.6));
      const wash=ctx.createRadialGradient(width*.5,height*.50,height*.16,width*.5,height*.50,width*.58);
      wash.addColorStop(0,'rgba(6,12,26,0)');wash.addColorStop(1,'rgba(3,8,19,.28)');
      ctx.fillStyle=wash;ctx.globalAlpha=light;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1;
      const peak=show.strongest,age=peak?t-peak.time:Infinity;
      if(age>=-.075&&age<.34){
        const eyePoint=project(peak);
        const zoom=age<0?(1+age/.075)*.034:.068*(1-age/.34)**1.6;
        ctx.translate(eyePoint.x,eyePoint.y);ctx.scale(1+zoom,1+zoom);ctx.translate(-eyePoint.x,-eyePoint.y);
        if(age>=0&&age<.19){
          const kick=(1-age/.19)**2*Math.min(8,height*.022);
          ctx.translate(Math.cos(age*146)*kick,Math.sin(age*113)*kick*.65);
        }
      }
      ctx.save();ctx.globalCompositeOperation='screen';
      for(const tr of show.tracks){launch(show,tr,t);afterimage(show,tr,t);}
      for(const hit of show.hits)impact(hit,t-hit.e.time,false);
      ctx.restore();
    }
    for(const die of dice)groundMark(die);
    if(show&&t>show.time-.32){
      const closing=clamp((t-show.time+.32)/.32,0,1);
      ctx.save();ctx.globalCompositeOperation='screen';
      for(const die of dice){
        const p=project(V(die.x,0,die.z));
        glow(p.x,p.y,p.scale*1.08,p.scale*.60,die.seat,Math.sin(closing*Math.PI)*.51);
      }
      ctx.restore();
    }
    const ordered=[...dice].sort((a,b)=>(a.y-b.y)*up+(a.z-b.z)*front);
    ordered.forEach(d=>drawOne(d,light));
    if(show){
      ctx.save();ctx.globalCompositeOperation='screen';ctx.lineCap='round';
      for(const hit of show.hits)impact(hit,t-hit.e.time,true);
      ctx.restore();
      marks(dice,show.marks,clamp((t-show.time+.22)*7,0,1));
    }else marks(dice,finalMarks,1);
    ctx.restore();
  }
  function resize() {
    if(!canvas)return;
    const bounds=canvas.getBoundingClientRect(),dpr=Math.min(2.5,globalThis.devicePixelRatio||1);
    width=Math.max(1,bounds.width);height=Math.max(1,bounds.height);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    if(ctx)ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    if(!playback){
      const nextWidth=halfWidth(width/height);
      rest=fitPositions(rest,restWidth,nextWidth);viewWidth=restWidth=nextWidth;
      render(rest);
    }else render(display);
  }
  function fitPositions(dice,from,to) {
    if(from===to)return dice;
    return dice.map(d=>({...d,x:d.x*(to-HALF)/(from-HALF)}));
  }
  function attach(el) {
    if(el===canvas)return;
    if(observer)observer.disconnect();
    canvas=el;ctx=el?el.getContext('2d'):null;
    if(!el)return;
    resize();
    if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(resize);observer.observe(el);}
    updateLabel();
  }
  function updateLabel(){
    if(canvas)canvas.setAttribute('aria-label',rest.length?
      '中央骰盘，'+rest.map(d=>names[d.seat]+'位 '+d.value+' 点').join('、'):'中央骰盘，等待投掷');
  }
  function read(){return rest.map(d=>({...d,q:[...d.q]}));}
  function cancel(){if(playback)playback(true);}
  function waitingSpot(seat) {
    const slot=slotFor(seats,seat),spread=restWidth*.38;
    return {x:slot==='near'?0:slot==='left'?-spread:spread,z:slot==='near'?1.38:-1.05};
  }
  function setSeats(next) {
    const valid=validated(next);
    if(places.every(slot=>seats[slot]===valid[slot]))return;
    seats=valid;
    for(const die of rest)if(die.waiting)Object.assign(die,waitingSpot(die.seat));
    if(!playback)render(rest);
  }
  function set(entries) {
    cancel();
    for(const e of cleanEntries(entries)) {
      if(!Number.isInteger(e.value))continue;
      let d=rest.find(v=>v.seat===e.seat);
      if(!d){d={seat:e.seat,...waitingSpot(e.seat),y:HALF,q:arr(poseFor(e.value)),value:e.value,waiting:true};rest.push(d);}
      if(d.value!==e.value) d.q=arr(poseFor(e.value,Math.atan2(Q(d.q).vmult(V(1,0,0)).z,1)*-.5+.22));
      d.value=e.value;
      d.override=e.value<1||e.value>6?e.value:undefined;
    }
    updateLabel();render(rest);
  }
  function reset(){cancel();rest=[];lastThrow=null;finalMarks=[];updateLabel();render(rest);}
  function remove(seat){cancel();rest=rest.filter(d=>d.seat!==seat);finalMarks=finalMarks.filter(m=>m.seat!==seat);updateLabel();render(rest);}
  function simulate(entries,options={}) {const {frames,...result}=run(entries,{...options,seats:options.seats??seats});return result;}
  function throwDice(entries,options={}) {
    cancel();entries=cleanEntries(entries);
    if(!entries.length)return Promise.resolve({cancelled:false,values:Object.fromEntries(rest.map(d=>[d.seat,d.value])),dice:read(),events:[],contacts:0,floorBounces:0,wallBounces:0,changed:[]});
    const quiet=()=>typeof document==='undefined'||document.hidden||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fast=quiet()||!canvas;
    const aspect=options.aspect ?? (canvas?width/height:undefined);
    viewWidth=halfWidth(aspect);
    const previous=fitPositions(read(),restWidth,viewWidth);
    const {frames,...result}=run(entries,{...options,seats:options.seats??seats,aspect,previous},!fast);
    const complete=()=>{
      restWidth=canvas?halfWidth(width/height):result.arenaHalfWidth;
      rest=fitPositions(result.dice,result.arenaHalfWidth,restWidth);viewWidth=restWidth;
      finalMarks=result.changed.map(seat=>({seat,from:previous.find(d=>d.seat===seat).value,to:result.values[seat]}));
      lastThrow=result;updateLabel();render(rest);return {...result,cancelled:false};
    };
    if(fast)return Promise.resolve(complete());
    const show=makeShow(frames,result,previous,entries);
    canvas.setAttribute('aria-label','骰子正在同盘投掷');
    return new Promise(resolve=>{
      let raf,timer,nextEvent=0;
      const start=performance.now();
      const base=clamp(result.time*1000,1930,2280);
      const hold=show.strongest?72:0,slowExtra=show.strongest?170:0;
      const freeze=Math.min(result.time-.14,(show.strongest?.time??.72)+.035);
      const before=clamp(freeze*1110,470,base*.56),afterRate=(base-before)/(result.time-freeze);
      const scope=afterRate*.11;
      const duration=base+hold+slowExtra+150;
      function sceneTime(elapsed) {
        if(elapsed<=before)return elapsed*freeze/before;
        if(elapsed<=before+hold)return freeze;
        if(elapsed<=before+hold+scope+slowExtra)return freeze+.11*(elapsed-before-hold)/(scope+slowExtra);
        return Math.min(result.time,freeze+(elapsed-before-hold-slowExtra)/afterRate);
      }
      function done(cancelled=false) {
        if(playback!==done)return;
        playback=null;cancelAnimationFrame(raf);clearTimeout(timer);
        if(cancelled){viewWidth=restWidth;render(rest);updateLabel();resolve({cancelled:true});}
        else resolve(complete());
      }
      function tick(now) {
        if(playback!==done)return;
        const elapsed=Math.max(0,now-start),time=sceneTime(elapsed);
        if(quiet()){done();return;}
        const frame=frames[Math.min(frames.length-1,Math.floor(time*60))];
        render(frame,show,time);
        while(nextEvent<result.events.length&&result.events[nextEvent].time<=time) {
          const event=result.events[nextEvent++];
          if(options.onImpact)options.onImpact(event);
          if(playback!==done)return;
        }
        if(elapsed>=duration)done();else raf=requestAnimationFrame(tick);
      }
      playback=done;timer=setTimeout(done,duration+180);
      for(const entry of entries)options.onLaunch?.(entry.seat);
      tick(start);
    });
  }
  return Object.freeze({attach,throwDice,setSeats,set,read,remove,reset,simulate,get lastThrow(){return lastThrow;}});
});
