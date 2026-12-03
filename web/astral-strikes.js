/* Engraved celestial weapons. All coordinates are in the attacker's line of sight. */
(function (root) {
  'use strict';
  const PI=Math.PI, TAU=2*PI;
  const timing=Object.freeze({release:580,contact:1040,duration:1570});
  const palettes={
    sun:{ink:'#ff8c39',edge:'#ffd474',core:'#fff7ca'},
    moon:{ink:'#69c9db',edge:'#a5f4ff',core:'#f0ffff'},
    star:{ink:'#ae83ff',edge:'#d8b8ff',core:'#fff0ff'}
  };
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
  const out=x=>1-(1-clamp(x))**3;
  function stroke(g,color,width) {g.strokeStyle=color;g.lineWidth=width;g.stroke();}
  function polygon(g,points,fill,edge,width=1) {
    g.beginPath();g.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)g.lineTo(points[i][0],points[i][1]);
    g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(edge)stroke(g,edge,width);
  }
  function circle(g,x,y,r,color,width=1,start=0,end=TAU) {
    g.beginPath();g.arc(x,y,r,start,end);stroke(g,color,width);
  }
  function radiance(g,x,y,r,color) {
    const light=g.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,color+'a6');light.addColorStop(.24,color+'54');light.addColorStop(1,color+'00');
    g.fillStyle=light;g.fillRect(x-r,y-r,2*r,2*r);
  }
  function sparkle(g,x,y,r,color) {
    polygon(g,[[x+r,y],[x+r*.17,y+r*.17],[x,y+r*.90],[x-r*.17,y+r*.17],
      [x-r,y],[x-r*.17,y-r*.17],[x,y-r*.90],[x+r*.17,y-r*.17]],color);
  }
  function crescent(g,x,y,r,angle,colors) {
    g.save();g.translate(x,y);g.rotate(angle);g.scale(r,r);
    g.beginPath();g.moveTo(-.27,-1.13);g.bezierCurveTo(1.05,-.82,1.12,.71,-.48,1.06);
    g.bezierCurveTo(.37,.66,.34,-.46,-.27,-1.13);g.closePath();
    g.fillStyle=colors.edge;g.fill();stroke(g,colors.core,.048);
    g.beginPath();g.moveTo(-.05,-.84);g.quadraticCurveTo(.86,0,-.16,.82);stroke(g,colors.ink,.046);
    g.restore();
  }
  function segment(g,x1,y1,x2,y2,color,width) {
    g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);stroke(g,color,width);
  }
  function eclipse(g,r,p,c) {
    // Black lens against an exposed corona, with a bright bead on the contact edge.
    const a=p*.8,rad=r*(.29+.16*smooth(p));
    radiance(g,0,0,r*1.52,c.ink);
    g.fillStyle='#13232c';g.beginPath();g.arc(0,0,rad,0,TAU);g.fill();
    circle(g,0,0,rad,c.core,2.6);circle(g,0,0,rad*1.32,c.edge,.9,a,a+PI*1.54);
    for(let i=0;i<16;i++){
      const b=i*TAU/16+a,len=(i%4===0?1.16:i%2===0?.92:.70)*r;
      segment(g,Math.cos(b)*(rad+4),Math.sin(b)*(rad+4),Math.cos(b)*len,Math.sin(b)*len,c.edge,i%4===0?2.2:1);
    }
    sparkle(g,Math.cos(a)*rad,Math.sin(a)*rad,rad*.38,c.core);
  }
  function windup(g,role,r,p,c) {
    const charge=smooth(p);
    if(role==='sun'){
      const radius=r*(1.27-.60*charge);
      for(let i=0;i<2;i++){
        const a=PI*i-.72+charge*.69;
        circle(g,0,0,radius,c.edge,1.25,a,a+(.21+.58*charge)*PI);
      }
      g.globalAlpha*=charge*.86;
      eclipse(g,r*(.72+.28*charge),charge,c);
    }else if(role==='moon'){
      const tip=r*(.42+.41*charge),draw=r*(.07+.60*charge);
      // The bow limbs open before the two strings are pulled back toward the seat.
      g.beginPath();g.moveTo(r*.17,-tip);g.quadraticCurveTo(r*(.60+.20*charge),0,r*.17,tip);
      stroke(g,c.edge,1.7);
      g.beginPath();g.moveTo(r*.17,-tip);g.lineTo(-draw,0);g.lineTo(r*.17,tip);stroke(g,c.core+'bc',1.1);
      for(const sign of [-1,1]){
        crescent(g,r*.16,sign*tip,r*(.19+.13*charge),sign*(.58+.27*charge)+(sign<0?PI:0),c);
      }
    }else{
      const knots=[[-.47,.19],[.04,-.38],[.53,.09],[.92,-.18]];
      for(let i=0;i<knots.length;i++){
        const strength=smooth((p-i*.16)/.26);
        if(!strength)continue;
        const [x,y]=knots[i];
        g.save();g.globalAlpha*=strength;
        if(i) segment(g,r*knots[i-1][0],r*knots[i-1][1],r*x,r*y,c.edge+'b0',1.3);
        sparkle(g,r*x,r*y,r*(i%2===0?.16:.21),c.core);
        g.restore();
      }
    }
  }
  function aim(g,L,r,charge,c) {
    // A pair of brackets settles over the opponent before any outcome is shown.
    const radius=r*(.82+.31*(1-charge));
    g.translate(L,0);
    for(const a of [0,PI]){
      const angle=a+(1-charge)*.27;
      circle(g,0,0,radius,c.edge,1.4,angle-.53,angle+.53);
      segment(g,Math.cos(angle)*(radius+2),Math.sin(angle)*(radius+2),
        Math.cos(angle)*(radius+5),Math.sin(angle)*(radius+5),c.edge,1.15);
    }
  }
  function sun(g,L,r,q,c) {
    const x=L*q;
    const length=Math.min(x,Math.max(r*3.1,L*.32));
    // The jet punches through two solar apertures. Their corona opens in its wake.
    for(const f of [.19,.44]){
      const age=(q-f)/.55;
      if(age<=0 || age>=1)continue;
      g.save();g.translate(f*L,0);g.scale(.32,1);
      g.globalAlpha*=Math.sin(PI*age)*.92;
      const radius=r*(.26+.52*out(age));
      circle(g,0,0,radius,c.edge,2.5);circle(g,0,0,radius*1.18,c.ink,1.8,-1.1,3.5);
      for(let i=0;i<12;i++){
        const a=i*TAU/12;
        segment(g,radius*1.23*Math.cos(a),radius*1.23*Math.sin(a),radius*1.42*Math.cos(a),radius*1.42*Math.sin(a),c.edge,1.4);
      }
      g.restore();
    }
    const glow=g.createLinearGradient(x-length,0,x+.01,0);
    glow.addColorStop(0,c.ink+'00');glow.addColorStop(.72,c.ink+'85');glow.addColorStop(1,c.core);
    polygon(g,[[x-length,0],[x-length*.37,-r*.22],[x,0],[x-length*.37,r*.22]],glow);
    // A faceted spear with two gold vanes and fine, tapered wake lines.
    const tip=Math.min(length,r*1.8);
    polygon(g,[[x+.12*r,0],[x-tip*.72,-r*.24],[x-tip*.54,-r*.055],[x-tip*1.1,0],[x-tip*.54,r*.055],[x-tip*.72,r*.24]],c.edge,c.core,.8);
    segment(g,x-length,0,x+.12*r,0,c.core,2.1);
    for(const sign of [-1,1]){
      const y=sign*r*.16;
      segment(g,Math.max(0,x-length*1.18),y*2.1,x-tip*.62,y,c.edge,1.2);
    }
    radiance(g,x,0,r*.55,c.edge);
  }
  function moon(g,L,r,q,c,bow) {
    for(const sign of [-1,1]){
      const spread=bow*(sign>0?1:-.52);
      const curve=f=>Math.sin(PI*f)*spread;
      const tail=Math.max(0,q-.44);
      g.beginPath();
      for(let i=0;i<=20;i++){
        const f=tail+(q-tail)*i/20;
        if(i===0)g.moveTo(f*L,curve(f));else g.lineTo(f*L,curve(f));
      }
      const wake=g.createLinearGradient(tail*L,0,q*L+.01,0);
      wake.addColorStop(0,c.ink+'00');wake.addColorStop(.70,c.ink+'b0');wake.addColorStop(1,c.core);
      stroke(g,wake,4);stroke(g,wake,1.4);
      const x=q*L,y=curve(q);
      radiance(g,x,y,r*.74,c.ink);
      const tangent=Math.atan2(PI*spread*Math.cos(PI*q),L);
      crescent(g,x,y,r*(sign>0?.70:.51),tangent+sign*(.60+q*2.5),c);
    }
  }
  const nodes=[[0,0],[.21,.59],[.39,-.30],[.59,1],[.76,.28],[1,0]];
  function starLine(g,L,r,q,c,bow,t) {
    const at=(a,b,f)=>[L*(a[0]+(b[0]-a[0])*f),bow*(a[1]+(b[1]-a[1])*f)];
    const sections=nodes.length-1;
    for(const start of [1,3]){
      if(t<.10+start*.025)continue;
      const a=nodes[start],b=nodes[start+2];
      segment(g,a[0]*L,a[1]*bow,b[0]*L,b[1]*bow,c.ink+'41',.8);
    }
    for(let i=0;i<sections;i++){
      const a=nodes[i],b=nodes[i+1],progress=clamp(q*sections-i),x=a[0]*L,y=a[1]*bow;
      if(t>i*.025+.035){
        segment(g,x,y,b[0]*L,b[1]*bow,c.edge+'50',.8);
        circle(g,x,y,r*.10,c.edge+'90',.9);
      }
      if(progress<=0)continue;
      const [xx,yy]=at(a,b,progress);
      segment(g,x,y,xx,yy,c.ink+'60',5.4);
      segment(g,x,y,xx,yy,c.core,1.6);
      sparkle(g,x,y,r*(i%2===0?.21:.29),c.edge);
      if(progress<1 || i===sections-1){
        radiance(g,xx,yy,r*.90,c.ink);
        sparkle(g,xx,yy,r*.52,c.core);
        circle(g,xx,yy,r*.34,c.edge,1.2,PI*.16+t,PI*1.44+t);
      }
    }
  }
  // Pieces share exact vertices. The dial separates along the same seams that light up at impact.
  const dial=[[ -1,0],[-.82,-.62],[-.30,-.97],[.36,-.96],[.86,-.53],[1,.04],[.80,.66],[.25,.99],[-.43,.90],[-.88,.44],
    [-.51,-.25],[.09,-.37],[.21,.11],[-.18,.29],[.51,.50]];
  const plates=[[0,1,2,11,10],[2,3,4,12,11],[4,5,6,14,12],[6,7,8,13,12,14],[8,9,0,10,13],[10,11,12,13]]
    .map(ids=>{
      const points=ids.map(id=>dial[id]);
      const x=points.reduce((total,p)=>total+p[0],0)/points.length;
      const y=points.reduce((total,p)=>total+p[1],0)/points.length;
      return {points,x,y};
    });
  function fracture(g,r,p) {
    const force=out((p-.07)/.93),c='#ffbd81';
    radiance(g,r*.1,0,r*(1.3+force),'#fa9346');
    plates.forEach(({points,x,y},i)=>{
      g.save();g.scale(r,r);
      g.translate(force*(x*(.7+(i%3)*.44)+.44),force*y*(.82+(i%4)*.37));
      g.translate(x,y);g.rotate((i%2===0?1:-1)*force*(.33+i*.09));g.translate(-x,-y);
      polygon(g,points,i%3===0?'#c1814bb3':'#835837a8','#ffe5ae',1.2/r);
      g.clip();
      circle(g,0,0,.79,c,1.8/r);
      circle(g,.08,-.10,.40,'#f8d297',.9/r);
      segment(g,-.7,.85,.74,-.8,'#e9be7f',1/r);
      for(let k=0;k<16;k++){
        const a=k*TAU/16;
        segment(g,.84*Math.cos(a),.84*Math.sin(a),.91*Math.cos(a),.91*Math.sin(a),c,1.05/r);
      }
      g.restore();
    });
    // Splinters follow the incoming momentum, biased out the far side.
    for(let i=0;i<11;i++){
      const a=(((i*7)%11)-5)*.29;
      const len=r*(.66+force*(1.55+(i%4)*.37)),x=Math.cos(a),y=Math.sin(a);
      segment(g,(len-r*.19)*x,(len-r*.19)*y,len*x,len*y,c,1+(i%2));
    }
  }
  function repel(g,r,p,c,deflect) {
    const grow=out(p),rr=r*(.78+.30*Math.sin(PI*grow));
    radiance(g,0,0,rr*1.8,'#7ee8ed');
    g.save();g.scale(.52,1);g.rotate(-.22+p*.35);
    const facets=Array.from({length:8},(_,i)=>[rr*Math.cos(i*TAU/8),rr*Math.sin(i*TAU/8)]);
    polygon(g,facets,'#87dfed39','#d8ffff',2);
    circle(g,0,0,rr*.86,'#86ebf0',1.5);circle(g,0,0,rr*1.13,'#a3e4ef',1.1);
    for(let i=0;i<24;i++){
      const a=i*TAU/24,b=rr*(i%3===0?.93:1.01);
      segment(g,Math.cos(a)*b,Math.sin(a)*b,Math.cos(a)*rr*1.08,Math.sin(a)*rr*1.08,'#dafafa',1);
    }
    g.restore();
    // A visible kink at the shield, then a smaller projectile leaving on a new bearing.
    const q=out(clamp((p-.035)/.85)),run=r*3.45;
    const x=-run*q,y=deflect*run*q*(.55+.28*q);
    const tail=Math.max(0,q-.47),tx=-run*tail,ty=deflect*run*tail*(.55+.28*tail);
    segment(g,tx,ty,x,y,c.edge+'70',5);
    segment(g,tx,ty,x,y,c.core,1.7);
    if(q>.04){sparkle(g,x,y,r*.22*(1-q*.44),c.core);}
    sparkle(g,-rr*.35,0,r*.43*(1-p), '#eeffff');
  }
  function draw(g,s) {
    const dx=s.x-s.origin.x,dy=s.y-s.origin.y,L=Math.hypot(dx,dy);
    if(L<1)return;
    const t=s.t,angle=Math.atan2(dy,dx),c=palettes[s.role]||palettes.sun;
    const r=Math.max(18,Math.min(46,L*.11,s.bounds.width*.087));
    // Push the wider path and the rebound toward the felt for each rotated player's view.
    const side=(dx*(s.bounds.top+s.bounds.height*.5-s.origin.y)-dy*(s.bounds.left+s.bounds.width*.5-s.origin.x))>=0?1:-1;
    const bow=side*Math.min(L*.18,r*1.73);
    const elapsed=t*timing.duration;
    const charge=clamp(elapsed/timing.release);
    const flight=clamp((elapsed-timing.release)/(timing.contact-timing.release)),q=smooth(flight);
    g.save();
    g.translate(s.origin.x,s.origin.y);g.rotate(angle);
    g.lineCap='round';g.lineJoin='round';
    if(elapsed<timing.release+260){
      g.save();g.globalAlpha=smooth(charge/.48)*(.36+.64*smooth(charge))*smooth((timing.release+260-elapsed)/260);
      windup(g,s.role,r,charge,c);
      g.restore();
    }
    if(elapsed<timing.contact){
      g.save();g.globalAlpha=.6*smooth((charge-.25)/.58)*(1-.65*flight);
      aim(g,L,r,smooth(charge),c);g.restore();
    }
    if(elapsed>timing.release && elapsed<timing.contact+180){
      g.save();g.globalAlpha=smooth((elapsed-timing.release)/55)*smooth((timing.contact+180-elapsed)/180);
      if(s.role==='star')starLine(g,L,r,q,c,bow,flight);
      else if(s.role==='moon')moon(g,L,r,q,c,bow);
      else sun(g,L,r,q,c);
      g.restore();
    }
    if(elapsed<timing.contact && flight>.44){
      g.save();g.translate(L,0);g.globalAlpha=.68*smooth((flight-.44)/.49);
      g.scale(s.kind==='block'?.52:1,1);
      const radius=r*(s.kind==='block'?.83:.77);
      circle(g,0,0,radius,'#c3f2ee',1.8);
      for(let n=0;n<4;n++)circle(g,0,0,radius*.87,'#c3f2ee',1,n*PI/2+t,n*PI/2+t+.95);
      g.restore();
    }
    if(elapsed>=timing.contact){
      const p=clamp((elapsed-timing.contact)/(timing.duration-timing.contact));
      g.translate(L,0);g.globalAlpha=clamp((1-p)/.36);
      if(s.kind==='block')repel(g,r*.98,p,c,side);
      else fracture(g,r*.78,p);
    }
    g.restore();
  }
  root.AstralStrikes=Object.freeze({draw,timing});
})(window);
