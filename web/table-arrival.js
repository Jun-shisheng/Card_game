/* The shared table always renders its live state underneath these short transitions. */
(() => {
  'use strict';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const active=new Set();
  const ease='cubic-bezier(.18,.74,.24,1)';
  const enabled=()=>!reduced.matches&&!document.hidden&&typeof Element.prototype.animate==='function';

  function move(element,frames,duration,delay=0,cleanup){
    const animation=element.animate(frames,{duration,delay,easing:ease,fill:'backwards'});
    active.add(animation);
    const finish=()=>{active.delete(animation);cleanup?.();};
    animation.onfinish=finish;
    animation.oncancel=finish;
  }
  function stop(){
    for(const animation of active)animation.cancel();
    active.clear();
    document.querySelectorAll('.flying-arcana').forEach(card=>card.remove());
  }
  reduced.addEventListener('change',()=>{if(reduced.matches)stop();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('resize',()=>{if(active.size)stop();});

  function capture(dialog){
    if(!enabled()||!dialog.open)return [];
    const bounds=dialog.getBoundingClientRect();
    return [...dialog.querySelectorAll('.person-slot')].flatMap(slot=>{
      const paper=slot.querySelector('.person-paper');
      const rect=paper.getBoundingClientRect();
      if(!rect.width||rect.top<bounds.top||rect.bottom>bounds.bottom)return [];
      return [{role:slot.dataset.seat,rect,art:paper.querySelector('.person-art').outerHTML+paper.querySelector('.person-name').outerHTML}];
    });
  }

  function fly(card,crest,index){
    const start=card.rect,end=crest.getBoundingClientRect();
    if(!end.width||end.bottom<=0||end.top>=innerHeight)return;
    const dx=end.left+end.width/2-start.left-start.width/2;
    const dy=end.top+end.height/2-start.top-start.height/2;
    const scale=Math.min(end.width/start.width,end.height/start.height);
    const tilt=Math.sign(dx)*9;
    const paper=document.createElement('div');
    paper.className='person-paper flying-arcana';
    paper.setAttribute('aria-hidden','true');
    paper.style.left=start.left+'px';paper.style.top=start.top+'px';
    paper.style.width=start.width+'px';paper.style.height=start.height+'px';
    paper.innerHTML=card.art;
    document.body.append(paper);
    move(paper,[
      {transform:'translate(0,0) scale(1)',opacity:.94},
      {offset:.52,transform:'translate('+dx*.46+'px,'+(dy*.46-26)+'px) rotate('+tilt+'deg) scale(.64)',opacity:.93},
      {transform:'translate('+dx+'px,'+dy+'px) rotate(0) scale('+scale+')',opacity:0}
    ],470,index*35,()=>paper.remove());
  }

  function enter(cards=[]){
    if(!enabled()||!document.querySelector('.table-stage').offsetWidth)return;
    move(document.getElementById('tray-sky'),[{opacity:.45},{opacity:1}],560);
    move(document.getElementById('dice-table'),[{opacity:.66,scale:'.98'},{opacity:1,scale:'1'}],440);
    document.querySelectorAll('.seat').forEach((seat,index)=>{
      const crest=seat.querySelector('.seat-portrait');
      const card=cards.find(item=>item.role===seat.dataset.role);
      if(card){
        fly(card,crest,index);
        move(crest,[{scale:'1'},{offset:.4,scale:'1.12'},{scale:'1'}],220,300+index*35);
      }else{
        const offset=seat.dataset.place==='near'?'0 12px':seat.dataset.place==='left'?'-15px 0':'15px 0';
        move(seat,[{translate:offset,opacity:.35},{translate:'0 0',opacity:1}],330,index*34);
      }
    });
  }

  function deal(cards){
    if(!cards.length||!enabled())return;
    cards.forEach((card,index)=>move(card,[
      {translate:(24+index*7)+'px 13px',rotate:'7deg',scale:'.86',opacity:.25},
      {offset:.72,translate:'-2px -1px',rotate:'-1deg',scale:'1',opacity:1},
      {translate:'0 0',rotate:'0deg',scale:'1',opacity:1}
    ],335,index*48));
  }
  window.TableArrival=Object.freeze({capture,enter,deal,stop});
})();
