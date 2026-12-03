/* The physical die is authoritative. Render and game use the same final quaternion. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vendor/cannon-es.js'));
  else root.DiceTable = factory(root.CANNON);
})(globalThis, function (C) {
  'use strict';
  // Three physics substeps per recorded frame keep fast corner and rail hits resolved.
  const TAU = Math.PI * 2, SUBSTEPS = 3, DT = 1 / (60 * SUBSTEPS);
  const HALF = .455, W = 3.55, D = W, GRAVITY = 65, RAIL_HEIGHT=2.45;
  const DIE_GROUP=1, FLOOR_GROUP=2, RAIL_GROUP=4;
  const roles = ['sun', 'moon', 'star'];
  const places=['near','left','right'];
  const windupDuration=entries=>entries.length===1?350:450;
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
    sun:  ['#e8b87d','#cd995d','#ab7946','#493326','#6d4c34'],
    moon: ['#d4e3e5','#a4bfc8','#7c9da7','#2a414b','#445c66'],
    star: ['#cfbfdd','#ac96bb','#90759f','#43344c','#5e4967']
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

  class DiceContactSolver extends C.GSSolver {
    solve(dt,world){
      for(const contact of world.contacts) {
        const speed=Math.abs(contact.getImpactVelocityAlongNormal());
        const point=contact.bi.position,offset=contact.ri;
        let x=point.x+offset.x,z=point.z+offset.z;
        if(contact.bi.seat&&contact.bj.seat){
          const local=contact.bi.vectorToLocalFrame(offset);
          x=local.x*3+local.y;z=local.z*3;
        }
        // A fixed patch of felt or cushion behaves consistently. Faster impacts lose
        // slightly more energy, and a quiet resting contact produces no bounce.
        const grain=.014*Math.sin(x*2.17+z*.76)*Math.cos(z*1.53-x*.63);
        const loss=.030*Math.min(1,speed/18);
        const compression=clamp((speed-.34)/.84,0,1);
        contact.restitution=clamp(contact.restitution+grain-loss,0,.90)*compression;
      }
      return super.solve(dt,world);
    }
  }

  function cast(entries, options, rand, capture, attempt) {
    const jitter=a=>(rand()*2-1)*a;
    const order=validated(options.seats);
    const previous=cleanEntries(options.previous);
    const active=new Set(entries.map(e=>e.seat));
    const world=new C.World({gravity:V(0,-GRAVITY,0),allowSleep:true,solver:new DiceContactSolver()});
    world.solver.iterations=18;
    const dieMat=new C.Material('die'),felt=new C.Material('felt');
    const rails=['west','north','east','south'].map(name=>new C.Material(name));
    const surfaces=[[felt,.24,.55],[dieMat,.25,.77]];
    // Fixed cushion tolerances: repeated impacts at the same rail use the same material.
    rails.forEach((rail,i)=>surfaces.push([rail,.20,[.86,.89,.85,.88][i]]));
    for(const [mat,friction,restitution] of surfaces) {
      world.addContactMaterial(new C.ContactMaterial(dieMat,mat,{friction,restitution,
        contactEquationStiffness:8e7,contactEquationRelaxation:3}));
    }
    function fixture(kind,x,y,z,sx,sy,sz,material) {
      const b=new C.Body({mass:0,material,shape:new C.Box(V(sx,sy,sz)),position:V(x,y,z),
        collisionFilterGroup:kind==='wall'?RAIL_GROUP:FLOOR_GROUP,collisionFilterMask:DIE_GROUP});
      b.kind=kind; world.addBody(b);
    }
    fixture('floor',0,-.2,0,W+.19,.2,D+.19,felt);
    for(const s of [-1,1]) {
      fixture('wall',s*(W+.095),RAIL_HEIGHT/2,0,.095,RAIL_HEIGHT/2,D+.19,rails[s+1]);
      fixture('wall',0,RAIL_HEIGHT/2,s*(D+.095),W+.19,RAIL_HEIGHT/2,.095,rails[s+2]);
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
      const sign=(event.contact.bi===self?1:-1)*(other.seat?1:-1);
      const n=event.contact.ni;
      events.push({kind,speed,time,seats:other.seat?[self.seat,other.seat]:[self.seat],
        normal:{x:n.x*sign,y:n.y*sign,z:n.z*sign},
        x:self.position.x+offset.x,y:self.position.y+offset.y,z:self.position.z+offset.z});
    }
    function body(seat,retained=false) {
      const b=new C.Body({mass:1,shape:new C.Box(V(HALF,HALF,HALF)),material:dieMat,
        sleepSpeedLimit:.065,sleepTimeLimit:.36,linearDamping:.035,angularDamping:.082,
        collisionFilterGroup:DIE_GROUP,collisionFilterMask:DIE_GROUP|FLOOR_GROUP|RAIL_GROUP});
      b.seat=seat;
      b.addEventListener('collide',e=>collisions(b,e));
      bodies.push(b);
      if(retained)world.addBody(b);
      return b;
    }
    for(const p of previous.filter(p=>!active.has(p.seat))) {
      const b=body(p.seat,true);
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
      const side=slot==='left'?-1:1;
      // Each seat casts into a uniformly sampled disk in the middle of the felt.
      const x=near?jitter(1.05):side*(14.85+jitter(1.00));
      const z=near?11.90+jitter(.57):-8.65+jitter(.72);
      const releaseHeight=2.02+jitter(.35);
      const azimuth=TAU*rand(),radius=1.18*Math.sqrt(rand());
      let tx=radius*Math.cos(azimuth),tz=radius*Math.sin(azimuth);
      let flight=(near?.55:slot==='left'?.66:.63)+jitter(.065);
      let arrival=.54;
      if(entries.length===1 && opponent && attempt<3) {
        const targetX=opponent.x??centered[opponent.seat], targetZ=opponent.z??0;
        const dx=targetX-x,dz=targetZ-z,length=Math.hypot(dx,dz)||1;
        const offset=(rand()<.5?-1:1)*(.08+rand()*.43);
        tx=clamp(targetX+(-.23*dx-offset*dz)/length,-W+1.15,W-1.15);
        tz=clamp(targetZ+(-.23*dz+offset*dx)/length,-D+1.15,D-1.15);
        if(near?targetZ>1.20:side*targetX>1.20) {
          const bankX=!near;
          const edge=bankX?-side*(W-.57):near?-D+.57:D-.57;
          const target=bankX?tx:tz,origin=bankX?x:z;
          const mirror=edge+(edge-target)/.79;
          const cut=(edge-origin)/(mirror-origin);
          const ratio=cut*.87; // land just before reaching the cushion
          tx=clamp(x+((bankX?mirror:tx)-x)*ratio,-W+1.25,W-1.25);
          tz=clamp(z+((bankX?tz:mirror)-z)*ratio,-D+1.25,D-1.25);
        }
        flight=clamp(Math.hypot(tx-x,tz-z)/(23.4+jitter(2.15)),.45,.84);
        arrival=.28;
      }
      // Solve the vertical launch position for clearance over the incoming rail.
      // The rail already collides during entry, including a cube's trailing corner.
      const cornerRadius=Math.sqrt(3)*HALF, inset=W-cornerRadius;
      const crossing=(from,to)=>Math.abs(from)<=inset?0:(from-Math.sign(from)*inset)/(from-to);
      const u=Math.max(crossing(x,tx),crossing(z,tz)), remaining=1-u;
      const arcLift=.5*GRAVITY*flight*flight*u*remaining;
      const clearanceHeight=(RAIL_HEIGHT+cornerRadius+.08-arrival*u-arcLift)/remaining;
      const height=clamp(clearanceHeight,releaseHeight,5.50);
      b.position.set(x,height,z);
      b.quaternion.copy(randomQuaternion(rand));
      const vy=(arrival-height+.5*GRAVITY*flight*flight)/flight;
      b.velocity.set((tx-x)/flight*1.016,vy,(tz-z)/flight*1.016);
      // Topspin follows the throw direction. A sideways wrist twist keeps the
      // roll off-axis, so corners catch the felt and exchange spin with travel.
      const tumble=.60+rand()*.38;
      b.angularVelocity.set(b.velocity.z*tumble/HALF+jitter(6),jitter(15),-b.velocity.x*tumble/HALF+jitter(6));
      const delay=entries.length===1?0:rand()*.21;
      launches.push({seat:entry.seat,slot,x,y:height,z,delay,vx:b.velocity.x,vy,vz:b.velocity.z,
        wx:b.angularVelocity.x,wy:b.angularVelocity.y,wz:b.angularVelocity.z,maxY:height,pathLength:0});
      thrown.push(b);
    }
    if(launches.length){
      const first=Math.min(...launches.map(launch=>launch.delay));
      for(const launch of launches)launch.delay-=first;
    }
    const sample=()=>bodies.map(snapshot);
    if(capture)frames.push(sample());
    let stable=0;
    for(let step=1;step<=9/DT;step++) {
      time=step*DT;
      for(let i=0;i<thrown.length;i++){
        const b=thrown[i];
        if(!b.world&&time-DT>=launches[i].delay)world.addBody(b);
      }
      world.step(DT);
      if(bodies.some(b=>b.position.y<-.30))return null;
      for(let i=0;i<thrown.length;i++){
        const b=thrown[i],l=launches[i];if(!b.world)continue;
        l.maxY=Math.max(l.maxY,b.position.y);
        l.pathLength+=b.position.distanceTo(b.previousPosition);
      }
      if(capture && step%SUBSTEPS===0)frames.push(sample());
      // Persist through the last rock. A genuinely supported tilted die is read
      // from its highest face in situ, without adding an impulse to pick a number.
      const slow=bodies.every(b=>b.velocity.lengthSquared()<.005&&b.angularVelocity.lengthSquared()<.009);
      if(time>1&&slow)stable++;else stable=0;
      if(stable>=36)break;
    }
    if(stable<36||bodies.some(b=>{
      b.updateAABB();
      const {lowerBound,upperBound}=b.aabb;
      return lowerBound.x < -W-.012||upperBound.x>W+.012||lowerBound.z < -D-.012||upperBound.z>D+.012||
        b.position.y<HALF-.025||b.position.y>HALF+.14||b.quaternion.vmult(upper(b.quaternion).n).y<.98;
    }))return null;
    const dice=sample();
    const values=Object.fromEntries(dice.map(d=>[d.seat,d.value]));
    const changed=previous.filter(p=>!active.has(p.seat)&&values[p.seat]!==p.value).map(p=>p.seat);
    return {dice,values,changed,frames,events,time,arenaHalfWidth:W,arenaHalfDepth:D,dieHalfExtent:HALF,seats:order,launches,contacts:events.filter(e=>e.kind==='dice').length,
      floorBounces:events.filter(e=>e.kind==='floor').length,wallBounces:events.filter(e=>e.kind==='wall').length};
  }

  function run(entries,options={},capture=false) {
    entries=cleanEntries(entries);
    const rand=seedRandom(options.seed??Math.floor(Math.random()*4294967296));
    for(let voidThrows=0;voidThrows<32;voidThrows++){
      const roll=cast(entries,options,rand,capture,voidThrows);
      if(roll)return {...roll,voidThrows};
    }
    const failure=new Error('投掷未能落在骰盘内。');
    failure.code='DICE_NO_VALID_LANDING';
    throw failure;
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
  // The six faces and twenty bevels share the same twenty-four physical corners.
  const meshVertices=[],vertexLookup=new Map();
  function vertexIndex(v){
    const key=[v.x,v.y,v.z].join(',');
    if(!vertexLookup.has(key)){
      vertexLookup.set(key,meshVertices.length);
      meshVertices.push(v.scale(HALF));
    }
    return vertexLookup.get(key);
  }
  function corners(face,reach){
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      face.n.vadd(face.u.scale(u*reach)).vadd(face.v.scale(v*reach)));
  }
  for(const shell of shells)shell.indices=shell.verts.map(vertexIndex);
  for(const face of faces){
    face.indices=corners(face,bevel).map(vertexIndex);
    face.footprint=corners(face,.95).map(v=>v.scale(HALF));
    face.ghost=corners(face,.94).map(v=>v.scale(HALF));
  }
  // Composite diffuse and specular once per facet, in the same sRGB space as Canvas.
  const bevelColors=Object.fromEntries(roles.map(role=>{
    const rgb=hex=>[1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16));
    const dark=rgb(materials[role][2]),light=rgb(materials[role][0]),gloss=[255,250,233];
    const colors=Array.from({length:32*32},(_,index)=>{
      const diffuse=(index>>5)/31*.90,shine=(index%32)/31;
      const channels=dark.map((base,i)=>Math.round((base+(light[i]-base)*diffuse)*(1-shine)+gloss[i]*shine));
      return 'rgb('+channels.join(',')+')';
    });
    return [role,colors];
  }));
  const pips=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[1,-1],[-1,1],[1,1]],
    [[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],[[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]];
  const textures=new Map();
  function texture(seat,value) {
    const key=seat+'-'+value;
    if(textures.has(key))return textures.get(key);
    const tile=document.createElement('canvas');tile.width=tile.height=144;
    const g=tile.getContext('2d'),p=materials[seat];
    const bg=g.createLinearGradient(0,0,144,144);
    bg.addColorStop(0,p[0]);bg.addColorStop(.58,p[0]);bg.addColorStop(1,p[1]);
    g.fillStyle=bg;g.fillRect(0,0,144,144);
    // A thin polished lip survives at phone scale. All faces share one softbox in world space.
    g.lineWidth=2;g.strokeStyle='rgba(251,247,228,.34)';g.strokeRect(1,1,142,142);
    if(value>=1&&value<=6) {
      for(const [dx,dy] of pips[value]) {
        const x=72+dx*33,y=72+dy*33,r=value===1?14.5:11.5;
        // Light grazes the lower lip of a recessed pip.
        g.fillStyle='rgba(255,249,236,.50)';
        g.beginPath();g.arc(x,y+2,r+.8,0,TAU);g.fill();
        const inset=g.createLinearGradient(x,y-r,x,y+r);
        inset.addColorStop(0,'#252936');inset.addColorStop(.37,p[3]);inset.addColorStop(1,p[4]);
        g.fillStyle=inset;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
      }
    } else {
      g.fillStyle=p[4];g.textAlign='center';g.textBaseline='middle';g.font='bold 78px Georgia,serif';
      g.fillText(String(value),72,75);
    }
    textures.set(key,tile);return tile;
  }
  let canvas,mainView,observer,viewer=null,extraViews=[],rest=[],playback;
  let lastThrow=null,finalMarks=[],lastFrame={dice:[],show:null,t:0};
  const elevation=70*Math.PI/180, up=Math.sin(elevation),front=Math.cos(elevation),eye=25;
  const focusY=.52;
  const emission={
    sun:{tint:'#ff852d',core:'#fff1ac',rgb:'255,106,32'},
    moon:{tint:'#59daff',core:'#ecffff',rgb:'49,194,255'},
    star:{tint:'#cf76ff',core:'#ffe6ff',rgb:'190,84,255'}
  };
  const glowTiles=new Map();
  let shadowTile;
  function softShadow(){
    if(shadowTile)return shadowTile;
    const tile=document.createElement('canvas');tile.width=tile.height=128;
    const g=tile.getContext('2d');
    const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'rgba(0,4,9,.68)');
    grad.addColorStop(.48,'rgba(0,4,8,.37)');
    grad.addColorStop(1,'rgba(0,4,8,0)');
    g.fillStyle=grad;g.fillRect(0,0,128,128);
    shadowTile=tile;return tile;
  }
  const keyLight=V(-.66,.77,-.18).unit();
  function makeShow(frames,result,previous) {
    const strongest=result.events.filter(e=>e.kind==='dice'&&e.speed>4).sort((a,b)=>b.speed-a.speed)[0];
    const hits=[];
    for(const e of result.events){
      const threshold=e.kind==='dice'?3:e.kind==='wall'?3.8:5.4;
      if(e.speed<threshold)continue;
      const major=e===strongest;
      const energy=clamp((e.speed-threshold)/19,0,1);
      const random=seedRandom(173+hits.length*3329+Math.round(e.time*3217));
      const index=clamp(Math.floor(e.time*60),1,frames.length-1);
      const die=frames[index].find(d=>d.seat===e.seats[0]);
      const before=frames[index-1].find(d=>d.seat===e.seats[0]);
      const other=e.kind==='dice'?frames[index].find(d=>d.seat===e.seats[1]):null;
      let nx=other?other.x-die.x:die.x-before.x;
      let nz=other?other.z-die.z:die.z-before.z;
      // Older recorded matches have contact points but no solver normal.
      if(e.normal && e.kind!=='floor' && Math.hypot(e.normal.x,e.normal.z)>.06){
        nx=e.normal.x;nz=e.normal.z;
      }else if(e.kind==='wall'){
        const xWall=Math.abs(Math.abs(e.x)-W)<Math.abs(Math.abs(e.z)-D);
        nx=xWall?-Math.sign(e.x):0;nz=xWall?0:-Math.sign(e.z);
      }
      const length=Math.hypot(nx,nz)||1;
      nx/=length;nz/=length;
      const bearing=Math.atan2(nz,nx);
      const n=e.kind==='floor'?0:Math.round(energy*(major?16:7));
      const particles=Array.from({length:n},(_,i)=>{
        const tangent=(i%2===0?1:-1)*Math.PI/2;
        const a=bearing+tangent*(e.kind==='wall'?.75:1)+(random()-.5)*1.35;
        const speed=(3.2+random()*5.8)*(.56+.44*energy);
        return {vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:1.3+random()*2.7,
          duration:.15+random()*(major?.25:.12),size:.045+random()*.075,spin:8+random()*14,seat:e.seats[i%e.seats.length]};
      });
      hits.push({e,major,energy,nx,nz,particles});
    }
    const marks=result.changed.map(seat=>({seat,from:previous.find(p=>p.seat===seat).value,to:result.values[seat]}));
    return {frames,hits,marks,seats:result.seats,time:result.time};
  }
  function createView(canvas,seat=null,personal=false){
    const ctx=canvas.getContext('2d');
    let width=0,height=0,unit=1,center=0,slot,boardPlate;
    let sinYaw=0,cosYaw=1,cameraPoint,frontWalls;
    const viewUnit=()=>unit;
    function setCamera(order){
      const next=seat?slotFor(order,seat):'near';
      if(next===slot)return;
      slot=next;
      const yaw=slot==='near'?0:slot==='left'?-TAU/3:TAU/3;
      sinYaw=Math.sin(yaw);cosYaw=Math.cos(yaw);
      cameraPoint=V(eye*front*sinYaw,focusY+eye*up,eye*front*cosYaw);
      frontWalls=[cameraPoint.z < -D,cameraPoint.x > W,cameraPoint.z > D,cameraPoint.x < -W];
      fit();boardPlate=null;
    }
    function cameraPlane(p){
      const x=cosYaw*p.x-sinYaw*p.z, z=sinYaw*p.x+cosYaw*p.z;
      const dy=p.y-focusY;
      const perspective=eye/(eye-up*dy-front*z);
      return {x:x*perspective,y:(up*z-front*dy)*perspective,perspective};
    }
    function fit(){
      if(!seat){
        // The main phone canvas includes its two far seats along the upper edge.
        const top=width<600?Math.min(84,height*.29):0;
        unit=width<600?
          Math.min(width/(2*(W+.65)),(height-top-Math.min(37,height*.12))/(2.03*D)):
          Math.min(width/(2*(W+.65)),height/(2.49*D));
        center=width<600?top+unit*.90*D:height*.495;
        return;
      }
      // Fit this player's projected rim between the far and near seat labels.
      const points=[];
      for(const sx of SIGNS)for(const sz of SIGNS)for(const y of [-.19,RAIL_HEIGHT]){
        points.push(cameraPlane({x:sx*(W+.19),y,z:sz*(D+.19)}));
      }
      const half=Math.max(...points.map(p=>Math.abs(p.x)));
      const low=Math.min(...points.map(p=>p.y)),high=Math.max(...points.map(p=>p.y));
      const insetX=Math.min(12,width*.038);
      const top=personal&&width<600?Math.min(84,height*.29):Math.min(38,Math.max(25,height*.095));
      const bottom=personal&&width<600?Math.min(37,height*.12):Math.min(46,Math.max(29,height*.12));
      unit=Math.max(.01,Math.min((width-2*insetX)/(2*half),(height-top-bottom)/(high-low)));
      center=top+(height-top-bottom)*.5-unit*(low+high)*.5;
    }
    function project(p) {
      const q=cameraPlane(p);
      return {x:width*.5+unit*q.x,y:center+unit*q.y,scale:unit*q.perspective};
    }
    function path(points) {
      ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
    }
    function squareCorners(extra,y) {
      const x=W+extra,z=D+extra;
      return [[-x,-z],[x,-z],[x,z],[-x,z]].map(([x,z])=>project({x,y,z}));
    }
    function drawSquare() {
      const density=canvas.width/width;
      if(boardPlate?.width===width&&boardPlate?.height===height&&boardPlate?.density===density){
        ctx.drawImage(boardPlate.image,boardPlate.x,boardPlate.y,boardPlate.w,boardPlate.h);
        return;
      }
      const lip=.20, outer=squareCorners(.19,lip),foot=squareCorners(.19,-.19);
      const inside=squareCorners(0,lip),floor=squareCorners(0,0);
      const glassRim=squareCorners(0,RAIL_HEIGHT);
      const margin=Math.ceil(viewUnit()*.58)+2;
      const edges=[...outer,...glassRim];
      const x=Math.floor(Math.min(...edges.map(p=>p.x)))-margin;
      const y=Math.floor(Math.min(...edges.map(p=>p.y)))-margin;
      const w=Math.ceil(Math.max(...edges.map(p=>p.x))-x)+margin;
      const h=Math.ceil(Math.max(...foot.map(p=>p.y))-y)+margin;
      const image=document.createElement('canvas');
      image.width=Math.ceil(w*density);image.height=Math.ceil(h*density);
      const g=image.getContext('2d');
      g.setTransform(image.width/w,0,0,image.height/h,0,0);g.translate(-x,-y);
      function polygon(points,fill,line,strokeWidth=.75) {
        g.beginPath();g.moveTo(points[0].x,points[0].y);
        for(let i=1;i<points.length;i++)g.lineTo(points[i].x,points[i].y);
        g.closePath();
        if(fill){g.fillStyle=fill;g.fill();}
        if(line){g.strokeStyle=line;g.lineWidth=strokeWidth;g.stroke();}
      }
      function segment(a,b,color,thickness) {
        g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);
        g.strokeStyle=color;g.lineWidth=thickness;g.stroke();
      }
      const unit=viewUnit();
      const at=(x,z)=>project({x,y:.006,z});
      g.save();g.shadowColor='rgba(0,4,10,.78)';g.shadowBlur=unit*.37*density;g.shadowOffsetY=unit*.18*density;
      polygon(foot,'#101c23');g.restore();
      const light=at(-1.62,-1.25);
      const felt=g.createRadialGradient(light.x,light.y,0,light.x,light.y,unit*8.2);
      felt.addColorStop(0,'#294a50');felt.addColorStop(.47,'#1e3d44');felt.addColorStop(1,'#11292f');
      polygon(floor,felt);
      // The nap and inlay share the die's world plane; all of this is baked once per view.
      g.save();g.clip();
      const grain=seedRandom(3462);
      g.strokeStyle='rgba(196,215,194,.14)';g.lineWidth=Math.max(.42,unit*.009);g.beginPath();
      for(let i=0;i<2200;i++){
        const x=(grain()*2-1)*W,z=(grain()*2-1)*D;
        const p=at(x,z),q=at(x+.006+grain()*.019,z-.011);
        g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);
      }
      g.stroke();
      const ring=(r,a,b,color,thickness)=>{
        g.strokeStyle=color;g.lineWidth=thickness;g.beginPath();
        const count=Math.ceil((b-a)*22);
        for(let k=0;k<=count;k++){
          const t=a+(b-a)*k/count,p=at(Math.cos(t)*r,Math.sin(t)*r);
          if(k)g.lineTo(p.x,p.y);else g.moveTo(p.x,p.y);
        }
        g.stroke();
      };
      const fine=Math.max(.55,unit*.012), radial=(r,a)=>at(Math.cos(a)*r,Math.sin(a)*r);
      const inlay='rgba(204,180,124,.53)', ghost='rgba(175,186,157,.24)';
      polygon(squareCorners(-.23,.006),null,'rgba(197,178,130,.40)',fine);
      ring(2.76,0,TAU,inlay,fine);
      ring(2.67,0,TAU,ghost,fine);
      for(let i=0;i<72;i++){
        const a=TAU*i/72;
        const tick=i%6===0?.19:i%3===0?.11:.064;
        segment(radial(2.67,a),radial(2.67-tick,a),i%6===0?inlay:ghost,fine);
      }
      // Three index marks register the fixed sun, moon and star chairs.
      for(let i=0;i<3;i++){
        const a=Math.PI/2+i*TAU/3;
        polygon([radial(2.94,a),radial(2.8,a-.024),radial(2.8,a+.024)],'#ae9a6c');
      }
      const emblem=.47;
      ring(emblem,0,TAU,ghost,fine);
      for(let i=0;i<8;i++){
        const a=i*TAU/8,r=i%2?.28:.60;
        polygon([radial(r,a),radial(.105,a-.60),at(0,0)],'rgba(194,168,112,.39)');
        polygon([radial(r,a),at(0,0),radial(.105,a+.60)],null,'rgba(195,180,137,.29)',fine*.8);
      }
      g.restore();
      for(let side=0;side<4;side++){
        const next=(side+1)%4;
        polygon([outer[side],outer[next],foot[next],foot[side]],['#3c392e','#393629','#292b24','#444539'][side]);
        polygon([inside[side],inside[next],floor[next],floor[side]],['#48432c','#252d27','#26302a','#565444'][side]);
        const alloy=g.createLinearGradient(outer[side].x,outer[side].y,outer[next].x,outer[next].y);
        alloy.addColorStop(0,'#aa9567');alloy.addColorStop(.15,'#756851');alloy.addColorStop(.53,'#948363');
        alloy.addColorStop(.75,'#686153');alloy.addColorStop(1,'#bbab87');
        polygon([outer[side],outer[next],inside[next],inside[side]],alloy);
        segment(outer[side],outer[next],'rgba(219,205,174,.75)',Math.max(.6,unit*.017));
        segment(inside[side],inside[next],'rgba(232,218,179,.76)',Math.max(.65,unit*.018));
      }
      for(const side of [0,1,2,3]){
        if(frontWalls[side])continue;
        const next=(side+1)%4;
        polygon([inside[side],inside[next],glassRim[next],glassRim[side]],'rgba(155,192,207,.058)');
        segment(glassRim[side],glassRim[next],'rgba(195,221,231,.43)',Math.max(.65,unit*.016));
        segment(inside[side],glassRim[side],'rgba(189,211,217,.24)',Math.max(.55,unit*.013));
      }
      // Corner inlays and sparse measuring marks give the physical limits a visible outline.
      for(const signX of [-1,1])for(const signZ of [-1,1]){
        const x=signX*(W-.14),z=signZ*(D-.14),at=(x,z)=>project({x,y:.01,z});
        const corner=at(x,z);
        for(const end of [at(x-signX*.43,z),at(x,z-signZ*.43)]){
          segment(corner,end,'rgba(217,192,143,.72)',Math.max(.8,unit*.023));
        }
        const bolt=project({x:signX*(W+.095),y:lip+.008,z:signZ*(D+.092)});
        g.fillStyle='#e5d0a4';g.beginPath();g.arc(bolt.x,bolt.y,Math.max(.85,unit*.035),0,TAU);g.fill();
      }
      for(const sign of [-1,1])for(let i=-2;i<=2;i++){
        const offset=i*.255,tick=i===0?.13:.061;
        const base=D-.17,at=(x,z)=>project({x,y:.012,z});
        segment(at(offset,sign*base),at(offset,sign*(base-tick)),'rgba(191,207,210,.45)',Math.max(.65,unit*.018));
        segment(at(sign*base,offset),at(sign*(base-tick),offset),'rgba(191,207,210,.45)',Math.max(.65,unit*.018));
      }
      boardPlate={width,height,density,image,x,y,w,h};
      ctx.drawImage(image,x,y,w,h);
    }
    function drawFrontGlass(){
      const lower=squareCorners(0,.20),rim=squareCorners(0,RAIL_HEIGHT);
      for(let side=0;side<4;side++){
        if(!frontWalls[side])continue;
        const next=(side+1)%4;
        path([lower[side],lower[next],rim[next],rim[side]]);
        ctx.fillStyle='rgba(174,207,219,.045)';ctx.fill();
        ctx.beginPath();ctx.moveTo(rim[side].x,rim[side].y);ctx.lineTo(rim[next].x,rim[next].y);
        ctx.strokeStyle='rgba(202,222,223,.39)';ctx.lineWidth=Math.max(.65,viewUnit()*.016);ctx.stroke();
      }
    }
    function groundMark(d,opacity=1) {
      const p=project({x:d.x+.40*d.y,y:.004,z:d.z+.29*d.y});
      const altitude=Math.max(0,d.y-HALF),radius=p.scale*(HALF*2.05+altitude*.24);
      ctx.globalAlpha=opacity/(1+altitude*.65);
      ctx.drawImage(softShadow(),p.x-radius,p.y-radius*up,radius*2,radius*2*up);
      ctx.globalAlpha=opacity;
      if(altitude>HALF*1.2)return;
      const q=Q(d.q),contact=(1-altitude/(HALF*1.2))**2;
      ctx.save();ctx.beginPath();
      for(const face of faces){
        const n=q.vmult(face.n);
        if(n.y-.40*n.x-.29*n.z<=0)continue;
        // A rocking die casts a different footprint on every frame.
        const corners=face.footprint.map(v=>{
          const a=q.vmult(v);
          return project({x:d.x+a.x+.40*(d.y+a.y),y:.006,z:d.z+a.z+.29*(d.y+a.y)});
        });
        corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
      }
      // The soft penumbra is already present; only the tight, rotating contact print remains.
      ctx.fillStyle='rgba(1,5,9,'+(.31*contact)+')';
      ctx.fill();ctx.restore();
    }
    function drawOne(d) {
      const q=Q(d.q),cols=materials[d.seat],center=V(d.x,d.y,d.z);
      const vertices=meshVertices.map(v=>project(q.vmult(v).vadd(center)));
      const camera=cameraPoint.vsub(center).unit();
      const halfVector=camera.vadd(keyLight).unit();
      for(const facet of shells) {
        const n=q.vmult(facet.n);
        if(n.dot(camera)<=.005)continue;
        path(facet.indices.map(i=>vertices[i]));
        const lit=clamp((-.42*n.x+.79*n.y+.43*n.z+1)*.5,0,1);
        const spec=Math.max(0,n.dot(halfVector));
        const shine=spec>.62?.97*spec**10:0;
        ctx.fillStyle=bevelColors[d.seat][Math.round(lit*31)*32+Math.round(shine*31)];ctx.fill();
      }
      const actual=d.override!==undefined?upper(q).p:0;
      for(const face of faces) {
        const normal=q.vmult(face.n);
        if(normal.dot(camera)<=.005)continue;
        const verts=face.indices.map(i=>vertices[i]);
        const [a,b,,c]=verts;
        path(verts);ctx.fillStyle=cols[1];ctx.fill();ctx.save();ctx.clip();
        // Tangent projection of this small face on the perspective camera plane.
        ctx.transform((b.x-a.x)/144,(b.y-a.y)/144,(c.x-a.x)/144,(c.y-a.y)/144,a.x,a.y);
        const val=face.p===actual && d.override!==undefined ? d.override : face.p;
        ctx.drawImage(texture(d.seat,val),0,0,145,145);
        const shade=clamp(.42-.48*normal.dot(keyLight),0,.56);
        ctx.fillStyle='rgba(18,16,31,'+shade+')';ctx.fillRect(0,0,146,146);
        const sheen=clamp(normal.dot(halfVector),0,1)**12;
        if(sheen>.025){
          const offset=normal.x*46+normal.z*26,strip=ctx.createLinearGradient(-16+offset,0,144+offset,30);
          strip.addColorStop(0,'rgba(255,252,239,0)');strip.addColorStop(.24,'rgba(255,252,239,'+.57*sheen+')');
          strip.addColorStop(.60,'rgba(255,252,239,'+.12*sheen+')');strip.addColorStop(1,'rgba(255,252,239,0)');
          ctx.fillStyle=strip;ctx.fillRect(0,0,146,146);
        }
        ctx.restore();
      }
    }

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
    // Keep the width of the wake in table units so all three seats see the
    // same engraving when the camera rotates. Every spine sample is a real pose.
    function drawWake(show,index,body,exposure) {
      const first=Math.max(0,index-10), spine=[];
      const die=show.frames[index][body], palette=emission[die.seat];
      for(let frame=first;frame<=index;frame++){
        const d=show.frames[frame][body];
        const before=show.frames[Math.max(first,frame-1)][body];
        const after=show.frames[Math.min(index,frame+1)][body];
        const dx=after.x-before.x,dz=after.z-before.z,length=Math.hypot(dx,dz);
        if(length<.005)continue;
        spine.push({x:d.x,y:d.y,z:d.z,nx:-dz/length,nz:dx/length});
      }
      if(spine.length<3)return;
      function edge(widthAt) {
        return spine.map((v,i)=>{
          const offset=widthAt(i/(spine.length-1));
          return project({x:v.x+v.nx*offset,y:v.y,z:v.z+v.nz*offset});
        });
      }
      const core=edge(()=>0), tail=core[0],head=core[core.length-1];
      if(Math.hypot(head.x-tail.x,head.y-tail.y)<head.scale*.75)return;
      function stroke(points,weight,width,style) {
        ctx.globalAlpha=weight*exposure;ctx.strokeStyle=style;ctx.lineWidth=Math.max(.65,head.scale*width);
        ctx.beginPath();points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.stroke();
      }
      function ribbon(left,right,weight) {
        path(left.concat(right.slice().reverse()));ctx.globalAlpha=weight*exposure;
        ctx.fillStyle=taper;ctx.fill();
      }
      const taper=ctx.createLinearGradient(tail.x,tail.y,head.x,head.y);
      taper.addColorStop(0,'rgba('+palette.rgb+',0)');
      taper.addColorStop(.24,'rgba('+palette.rgb+',.63)');
      taper.addColorStop(.80,palette.tint);taper.addColorStop(1,palette.core);
      ctx.save();ctx.globalCompositeOperation='screen';ctx.lineJoin='round';ctx.lineCap='round';
      const swell=u=>Math.sin(Math.PI*u)*(.25+.75*u);
      if(die.seat==='sun'){
        // The outer solar prominences fold back into one broad gold filament.
        for(const sign of [-1,1]){
          const corona=edge(u=>sign*(.34*u+swell(u)*(.69+.18*Math.sin(TAU*u))));
          const inner=edge(u=>sign*(.23*u+.16*swell(u)));
          ribbon(corona,inner,.43);stroke(corona,.85,.038,taper);
          stroke(inner,.85,.050,taper);
        }
        stroke(core,.60,.095,taper);
      }else if(die.seat==='moon'){
        // Alternating crescents have one sharp horn and a silver leading edge.
        for(const sign of [-1,1]){
          const rim=edge(u=>sign*(.12*u+.88*swell(u)));
          const inside=edge(u=>sign*(.12*u+.28*swell(u)));
          ribbon(rim,inside,.73);stroke(rim,1,.032,taper);
        }
      }else{
        const chain=edge(u=>Math.sin(u*Math.PI*3)*swell(u)*.63);
        const nodes=[0,.28,.55,.77,1].map(u=>chain[Math.round(u*(chain.length-1))]);
        stroke(nodes,.92,.044,taper);
        for(let i=1;i<nodes.length-1;i++){
          const node=nodes[i],r=head.scale*(i===2?.12:.074);
          ctx.globalAlpha=(.48+.16*i)*exposure;ctx.fillStyle=palette.core;
          ctx.beginPath();ctx.moveTo(node.x,node.y-r*1.45);ctx.lineTo(node.x+r*.27,node.y-r*.27);
          ctx.lineTo(node.x+r,node.y);ctx.lineTo(node.x+r*.27,node.y+r*.27);
          ctx.lineTo(node.x,node.y+r*1.45);ctx.lineTo(node.x-r*.27,node.y+r*.27);
          ctx.lineTo(node.x-r,node.y);ctx.lineTo(node.x-r*.27,node.y-r*.27);
          ctx.closePath();ctx.fill();
        }
      }
      ctx.restore();
    }
    function afterimages(show,t){
      const index=Math.min(show.frames.length-1,Math.floor(t*60));
      if(index<2)return;
      const current=show.frames[index],prior=show.frames[index-1];
      for(let i=0;i<current.length;i++){
        const d=current[i],last=prior[i];
        const speed=60*Math.hypot(d.x-last.x,d.z-last.z,d.y-last.y);
        const exposure=clamp((speed-4.5)/13.5,0,1);
        if(exposure>.025)drawWake(show,index,i,exposure);
      }
    }
    function struckRail(e,q,seat) {
      const sideX=Math.abs(Math.abs(e.x)-W)<Math.abs(Math.abs(e.z)-D);
      const plane=sideX?W:D,along=sideX?D:W;
      const edge=Math.sign(sideX?e.x:e.z)*(plane+.07),center=sideX?e.z:e.x;
      const at=v=>project({x:sideX?edge:v,y:.215,z:sideX?v:edge});
      const spread=.18+(1.05+clamp(e.speed/15,0,1.5))*(1-(1-q)**2);
      const middle=at(clamp(center,-along,along));
      ctx.save();ctx.globalAlpha=(1-q)**1.6*clamp(e.speed/12,.14,.72);
      for(const sign of [-1,1]){
        const end=at(clamp(center+sign*spread,-along,along));
        if(Math.hypot(end.x-middle.x,end.y-middle.y)<.2)continue;
        const line=ctx.createLinearGradient(middle.x,middle.y,end.x,end.y);
        line.addColorStop(0,emission[seat].core);line.addColorStop(.34,emission[seat].tint);
        line.addColorStop(1,'rgba('+emission[seat].rgb+',0)');
        ctx.strokeStyle=line;ctx.lineWidth=Math.max(.9,middle.scale*.062*(1-q)+.4);
        ctx.beginPath();ctx.moveTo(middle.x,middle.y);ctx.lineTo(end.x,end.y);ctx.stroke();
        // Successive scale divisions ignite as the impulse travels along this rail.
        if(e.speed>7){
          ctx.strokeStyle=emission[seat].core;ctx.lineWidth=Math.max(.8,middle.scale*.031);
          ctx.beginPath();
          for(let k=1;k<=8;k++){
            const offset=k*.23;if(offset>spread)break;
            const alongRail=center+sign*offset;
            if(Math.abs(alongRail)>along)break;
            const base=at(alongRail),h=k%3===0?.33:.16;
            const top=project({x:sideX?edge:alongRail,z:sideX?alongRail:edge,y:.215+h*(1-q)});
            ctx.moveTo(base.x,base.y);ctx.lineTo(top.x,top.y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    function contactDial(hit,q) {
      const {e,energy}=hit;
      const center=project(e), bearing=Math.atan2(hit.nz,hit.nx);
      const ease=1-(1-q)**3, radius=.28+(.90+energy*1.25)*ease;
      const intensity=Math.min(1,q*26+.3)*(1-q)**.83*(.38+.62*energy);
      const point=(a,r)=>project({x:e.x+r*Math.cos(a),y:e.y,z:e.z+r*Math.sin(a)});
      const arc=(from,to,r,n)=>{
        for(let k=0;k<=n;k++){
          const p=point(from+(to-from)*k/n,r);
          if(k===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
        }
      };
      ctx.save();ctx.lineCap='butt';
      for(const [i,seat] of e.seats.entries()){
        const axis=bearing+Math.PI*i, material=emission[seat];
        const sweep=axis+(1-ease)*.56;
        ctx.globalAlpha=intensity;ctx.strokeStyle=material.core;ctx.lineWidth=Math.max(.9,center.scale*.043);
        ctx.beginPath();arc(sweep-1.38,sweep-.17,radius,15);arc(sweep+.17,sweep+1.38,radius,15);ctx.stroke();
        ctx.strokeStyle=material.tint;ctx.lineWidth=Math.max(.8,center.scale*.021);
        ctx.beginPath();arc(axis-1.22,axis+1.22,radius*.88,24);
        for(let k=-6;k<=6;k++){
          const theta=axis+k*.217;
          const outer=point(theta,radius*1.06),inner=point(theta,radius*(k%3===0?.86:.98));
          ctx.moveTo(inner.x,inner.y);ctx.lineTo(outer.x,outer.y);
        }
        ctx.stroke();
        const pointer=[point(axis,radius*1.23),point(axis-.07,radius*1.08),point(axis+.07,radius*1.08)];
        path(pointer);ctx.fillStyle=material.core;ctx.fill();
      }
      ctx.restore();
    }
    function impact(hit,age,foreground) {
      const {e,energy,particles}=hit;
      const duration=hit.major?.47:e.kind==='wall'?.33:.25;
      if(age<0||age>duration)return;
      const q=age/duration,fade=(1-q)**2,seat=e.seats[0];
      ctx.save();
      if(foreground){
        const p=project(e);
        if(e.kind!=='floor'&&age<.10&&energy>.22){
          const flash=(1-age/.10)**1.5;
          const reach=p.scale*(.23+.57*energy)*(hit.major?1.52:1);
          const n=e.normal??{x:hit.nx,y:0,z:hit.nz};
          const normal=project({x:e.x+n.x,y:e.y+n.y,z:e.z+n.z});
          ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(normal.y-p.y,normal.x-p.x)+Math.PI/2);
          if(e.kind==='dice'){
            glow(0,reach*.28,reach*1.34,reach*.67,e.seats[0],flash*.82);
            glow(0,-reach*.28,reach*1.34,reach*.67,e.seats[1],flash*.82);
          }else glow(0,0,reach*1.4,reach*.72,seat,flash*.78);
          ctx.fillStyle='#fff7df';ctx.globalAlpha=flash*(.55+.43*energy);
          ctx.beginPath();ctx.moveTo(-reach,0);ctx.lineTo(0,-reach*.15);
          ctx.lineTo(reach,0);ctx.lineTo(0,reach*.15);ctx.closePath();ctx.fill();ctx.restore();
        }
        for(const k of particles){
          if(age>=k.duration)continue;
          const pos=t=>project({x:e.x+k.vx*t,z:e.z+k.vz*t,y:Math.max(.014,e.y+k.vy*t-9*t*t)});
          const head=pos(age),tail=pos(Math.max(0,age-.038));
          const fade=1-age/k.duration,dx=head.x-tail.x,dy=head.y-tail.y;
          const angle=Math.atan2(dy,dx)+age*k.spin, size=p.scale*k.size*(.4+.6*fade);
          ctx.strokeStyle=emission[k.seat].tint;ctx.lineWidth=Math.max(.8,size*.48);
          ctx.globalAlpha=fade*.62;ctx.beginPath();ctx.moveTo(tail.x,tail.y);ctx.lineTo(head.x,head.y);ctx.stroke();
          ctx.globalAlpha=fade*(.45+energy*.51);ctx.fillStyle=emission[k.seat].core;
          ctx.save();ctx.translate(head.x,head.y);ctx.rotate(angle);
          ctx.beginPath();ctx.moveTo(size*1.4,0);ctx.lineTo(-size*.85,size*.55);ctx.lineTo(-size*.4,-size*.52);ctx.closePath();ctx.fill();ctx.restore();
        }
      }else{
        if(e.kind==='wall')struckRail(e,q,seat);
        if(hit.major && e.kind==='dice')contactDial(hit,q);
        path(squareCorners(0,0));ctx.clip();
        const soil=project({x:e.x,y:.008,z:e.z}),radius=soil.scale*HALF*(1.0+.95*energy);
        glow(soil.x,soil.y,radius*(1+q*.75),radius*.76,seat,fade*(.10+energy*.55));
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
    function windupMarks(launches,progress) {
      // Pin each set of graduations to the actual throw line on the felt.
      const ease=progress*progress*(3-2*progress);
      const ink=Math.min(1,progress/.32)*(1-Math.max(0,(progress-.86)/.14)*.68);
      ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
      for(const l of launches){
        const edgeTime=(start,velocity,limit)=>Math.abs(start)>limit?(Math.sign(start)*limit-start)/velocity:0;
        const crossing=Math.max(edgeTime(l.x,l.vx,W-.44),edgeTime(l.z,l.vz,D-.44));
        const x=l.x+l.vx*crossing,z=l.z+l.vz*crossing,len=Math.hypot(l.vx,l.vz);
        const nx=l.vx/len,nz=l.vz/len,glint=emission[l.seat];
        const point=(forward,across)=>project({x:x+nx*forward-nz*across,y:.022,z:z+nz*forward+nx*across});
        const stroke=(points,color,weight,alpha)=>{
          ctx.strokeStyle=color;ctx.lineWidth=Math.max(.8,unit*weight);ctx.globalAlpha=alpha*ink;
          ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
        };
        const reach=.12+.34*ease;
        for(const sign of [-1,1]){
          const gap=.19+.48*(1-ease);
          const wing=(step,ahead=0)=>point(.19-.48*step**2+ahead,sign*(gap+.76*step));
          stroke(Array.from({length:13},(_,i)=>wing(i/12)),glint.tint,.041,.84);
          for(let i=0;i<=4;i++)stroke([wing(i/4),wing(i/4,i%2===0?-.13:-.075)],glint.core,.024,.72);
        }
        stroke([point(-.21,0),point(reach,0)],glint.core,.048,.85);
        stroke([point(reach-.16,-.13),point(reach,0),point(reach-.16,.13)],glint.core,.032,.88);
      }
      ctx.restore();
    }
    function paint(dice, show, t,windup) {
      if(!ctx||!width||!height)return;
      ctx.clearRect(0,0,width,height);
      ctx.save();
      if(show){
        // A short recoil travels along the impact normal in this player's camera.
        let strongest=0,kickX=0,kickY=0;
        for(const hit of show.hits){
          const age=t-hit.e.time;
          if(age<0||age>.105||hit.energy<.45||(!hit.major&&hit.e.kind!=='wall'))continue;
          const a=age/.105,weight=hit.energy*(hit.major?1:.48)*(1-a)**2;
          if(weight<=strongest)continue;
          strongest=weight;
          const {e,nx,nz}=hit;
          const origin=project(e),end=project({x:e.x+nx,y:e.y,z:e.z+nz});
          const norm=Math.hypot(end.x-origin.x,end.y-origin.y)||1;
          const pulse=(Math.cos(a*TAU)*weight)*Math.min(5.5,unit*.12);
          kickX=pulse*(end.x-origin.x)/norm;kickY=pulse*(end.y-origin.y)/norm;
        }
        if(strongest)ctx.translate(kickX,kickY);
      }
      drawSquare();
      if(windup)windupMarks(windup.launches,windup.progress);
      if(show){
        ctx.save();ctx.globalCompositeOperation='screen';
        for(const hit of show.hits)impact(hit,t-hit.e.time,false);
        ctx.restore();
      }
      ctx.save();path(squareCorners(0,0));ctx.clip();
      for(const die of dice){
        const opacity=windup?.seats.includes(die.seat)?1-windup.progress:1;
        groundMark(die,opacity);
      }
      ctx.restore();
      if(show)afterimages(show,t);
      const ordered=[...dice].sort((a,b)=>(a.y-b.y)*up+((a.x-b.x)*sinYaw+(a.z-b.z)*cosYaw)*front);
      if(windup){
        ctx.save();
        for(const die of ordered){
          ctx.globalAlpha=windup.seats.includes(die.seat)?1-windup.progress:1;
          drawOne(die);
        }
        ctx.restore();
      }else ordered.forEach(drawOne);
      drawFrontGlass();
      if(show){
        ctx.save();ctx.globalCompositeOperation='screen';ctx.lineCap='round';
        for(const hit of show.hits)impact(hit,t-hit.e.time,true);
        ctx.restore();
        if(t>=show.time)marks(dice,show.marks,1);
      }else if(!windup)marks(dice,finalMarks,1);
      ctx.restore();
    }
    function inView(die) {
      const q=Q(die.q);
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const sx of SIGNS)for(const sy of SIGNS)for(const sz of SIGNS){
        const v=q.vmult(V(sx*HALF,sy*HALF,sz*HALF));
        const p=project({x:die.x+v.x,y:die.y+v.y,z:die.z+v.z});
        left=Math.min(left,p.x);right=Math.max(right,p.x);
        top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
      }
      return right>=0&&bottom>=0&&left<=width&&top<=height;
    }
    function resize(){
      const bounds=canvas.getBoundingClientRect();
      width=bounds.width;height=bounds.height;
      if(width<1||height<1)return;
      const dpr=Math.min(seat?2:2.5,globalThis.devicePixelRatio||1);
      const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      if(ctx)ctx.setTransform(w/width,0,0,h/height,0,0);
      fit();
    }
    const panAt=point=>clamp((cosYaw*point.x-sinYaw*point.z)/(W*(Math.abs(cosYaw)+Math.abs(sinYaw))),-1,1);
    return {canvas,seat,resize,setCamera,paint,inView,panAt};
  }
  function liveViews(){return extraViews.length?extraViews:mainView?[mainView]:[];}
  function repaint(){
    const {dice,show,t,windup}=lastFrame,order=windup?.order??show?.seats??lastThrow?.seats??seats;
    for(const view of liveViews()){
      view.setCamera(order);view.paint(dice,show,t,windup);
    }
  }
  function render(dice,show=null,t=0,windup=null){
    lastFrame={dice,show,t,windup};repaint();
  }
  function watchViews(){
    observer?.disconnect();
    const views=liveViews();
    for(const view of views)view.resize();
    if(typeof ResizeObserver!=='undefined'){
      observer=new ResizeObserver(()=>{
        for(const view of liveViews())view.resize();
        repaint();
      });
      for(const view of views)observer.observe(view.canvas);
    }
    repaint();
  }
  function attach(el) {
    if(el===canvas)return;
    canvas=el;mainView=el?createView(el,viewer,viewer!==null):null;
    watchViews();updateLabel();
  }
  function setViewer(role) {
    if(role!==null&&!roles.includes(role))throw new TypeError('Unknown personal camera seat.');
    if(viewer===role)return;
    viewer=role;
    if(canvas){mainView=createView(canvas,viewer,viewer!==null);watchViews();}
  }
  function setViews(specs) {
    if(specs.length===extraViews.length&&specs.every((spec,i)=>
      spec.canvas===extraViews[i].canvas&&spec.seat===extraViews[i].seat))return;
    extraViews=specs.map(({canvas,seat})=>createView(canvas,seat));
    watchViews();
  }
  function updateLabel(){
    if(canvas)canvas.setAttribute('aria-label',rest.length?
      '中央骰盘，'+rest.map(d=>names[d.seat]+'位 '+d.value+' 点').join('、'):'中央骰盘，等待投掷');
  }
  function read(){return rest.map(d=>({...d,q:[...d.q]}));}
  function cancel(){if(playback)playback(true);}
  function waitingSpot(seat) {
    const slot=slotFor(seats,seat),spread=W*.42;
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
  function showReady(activeSeats) {
    // Display pieces on the felt before the cast. They have no scored faces or physics state.
    if(playback||rest.length)return;
    const showcase=[
      {seat:seats.near,x:.13,z:.78,face:5,yaw:-.23},
      {seat:seats.left,x:-1.06,z:-.48,face:2,yaw:.31},
      {seat:seats.right,x:1.03,z:-.68,face:3,yaw:-.43}
    ];
    render(showcase.filter(d=>!activeSeats||activeSeats.includes(d.seat)).map(d=>({...d,y:HALF,q:arr(poseFor(d.face,d.yaw))})));
  }
  function restore(dice){
    cancel();
    rest=cleanEntries(dice).map(d=>({...d,q:[...d.q]}));
    finalMarks=[];lastThrow=null;seats={...defaults};
    updateLabel();render(rest);
  }
  function remove(seat){cancel();rest=rest.filter(d=>d.seat!==seat);finalMarks=finalMarks.filter(m=>m.seat!==seat);updateLabel();render(rest);}
  function simulate(entries,options={}) {const {frames,...result}=run(entries,{...options,seats:options.seats??seats});return result;}

  // Only skip the part of a real flight in which every thrown cube is entirely
  // outside the camera. The recorded trajectory and its contact times stay intact.
  function entryCues(frames,entries,order) {
    const views=liveViews();
    for(const view of views)view.setCamera(order);
    return entries.map(entry=>{
      const index=frames[0].findIndex(d=>d.seat===entry.seat);
      const first=frames.findIndex(frame=>views.some(view=>view.inView(frame[index])));
      return {seat:entry.seat,time:Math.max(0,(first-4)/60)};
    }).sort((a,b)=>a.time-b.time);
  }
  function poseAt(frames,time) {
    const seek=Math.min(time*60,frames.length-1);
    const index=Math.floor(seek),blend=seek-index;
    const here=frames[index],next=frames[index+1];
    if(!next||blend<1e-4)return here;
    return here.map((a,i)=>{
      const b=next[i];
      return {...a,x:a.x+(b.x-a.x)*blend,y:a.y+(b.y-a.y)*blend,z:a.z+(b.z-a.z)*blend,
        q:arr(Q(a.q).slerp(Q(b.q),blend))};
    });
  }
  // Each personal page projects this same recording from its own chair. Only the
  // preview's match controller resolves the throw, including any invalid landings.
  function recordThrow(entries,options={}) {
    const previous=cleanEntries(options.previous);
    const castEntries=cleanEntries(entries);
    if(!castEntries.length)throw new TypeError('A recording needs at least one die.');
    const recording=run(castEntries,{...options,previous,seats:defaults},true);
    recording.previous=previous.map(({seat,value})=>({seat,value}));
    recording.windupMs=options.windup===false?0:windupDuration(castEntries);
    recording.beforeCast=previous.filter(d=>Array.isArray(d.q)).map(d=>({...d,q:[...d.q]}));
    return recording;
  }
  const quiet=()=>typeof document==='undefined'||document.hidden||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function playRecorded(recording,options={}) {
    cancel();
    const {frames,previous,beforeCast,...result}=recording;
    const cues=result.launches.map(l=>({seat:l.seat,time:l.delay})).sort((a,b)=>a.time-b.time);
    return play(frames,result,previous,cues,{...options,startedAt:options.startedAt??Date.now()},beforeCast);
  }
  function throwDice(entries,options={}) {
    cancel();entries=cleanEntries(entries);
    if(!entries.length)return Promise.resolve({cancelled:false,values:Object.fromEntries(rest.map(d=>[d.seat,d.value])),dice:read(),events:[],contacts:0,floorBounces:0,wallBounces:0,changed:[]});
    const fast=quiet()||!canvas;
    const previous=read();
    const {frames,...result}=run(entries,{...options,seats:options.seats??seats,previous},!fast);
    result.windupMs=fast?0:windupDuration(entries);
    const cues=fast?[]:entryCues(frames,entries,result.seats);
    return play(frames,result,previous,cues,options);
  }
  function play(frames,result,previous,cues,options,beforeCast){
    const shared=Number.isFinite(options.startedAt);
    const offset=shared?Date.now()-options.startedAt:0;
    const complete=()=>{
      rest=result.dice;
      finalMarks=result.changed.map(seat=>({seat,from:previous.find(d=>d.seat===seat).value,to:result.values[seat]}));
      lastThrow=result;updateLabel();render(rest);return {...result,cancelled:false};
    };
    // Older recordings begin with the flight and have no windup field.
    const windupMs=result.windupMs??0;
    if(quiet()||!canvas||offset>=windupMs+result.time*1000)return Promise.resolve(complete());
    const startTime=shared?0:cues[0].time;
    const show=makeShow(frames,result,previous);
    const windup={launches:result.launches,order:result.seats,seats:result.launches.map(l=>l.seat),progress:0};
    const held=beforeCast?.length?beforeCast:lastFrame.dice;
    canvas.setAttribute('aria-label','骰子正在同盘投掷');
    return new Promise(resolve=>{
      let raf,timer,nextEvent=0,nextCue=0,windupStarted=false;
      const start=performance.now()-offset;
      // The solve already includes a stable resting interval after the last turn.
      const duration=windupMs+(result.time-startTime)*1000;
      function done(cancelled=false) {
        if(playback!==done)return;
        playback=null;cancelAnimationFrame(raf);clearTimeout(timer);
        if(cancelled){render(rest);updateLabel();resolve({cancelled:true});}
        else resolve(complete());
      }
      function tick(now) {
        if(playback!==done)return;
        const elapsed=now-start;
        if(quiet()){done();return;}
        if(elapsed<windupMs){
          if(!windupStarted&&elapsed>=0){
            windupStarted=true;
            if(elapsed<100)options.onWindup?.(windup.seats,windupMs-elapsed);
            if(playback!==done)return;
          }
          windup.progress=Math.max(0,elapsed/windupMs);
          render(held,null,0,windup);
          raf=requestAnimationFrame(tick);return;
        }
        const time=Math.min(result.time,startTime+(elapsed-windupMs)/1000);
        render(poseAt(frames,time),show,time);
        while(nextCue<cues.length&&cues[nextCue].time<=time){
          const cue=cues[nextCue++];
          if(!shared||time-cue.time<.12)options.onLaunch?.(cue.seat);
          if(playback!==done)return;
        }
        while(nextEvent<result.events.length&&result.events[nextEvent].time<=time) {
          const event=result.events[nextEvent++];
          if(time-event.time<.12)options.onImpact?.(event,liveViews()[0]?.panAt?.(event));
          if(playback!==done)return;
        }
        if(elapsed>=duration)done();else raf=requestAnimationFrame(tick);
      }
      playback=done;timer=setTimeout(done,duration-offset+180);
      tick(performance.now());
    });
  }
  return Object.freeze({attach,setViews,setViewer,throwDice,recordThrow,playRecorded,restore,setSeats,set,read,remove,reset,showReady,simulate,get lastThrow(){return lastThrow;}});
});
