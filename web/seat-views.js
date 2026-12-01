/* The three panels show public information from one match. Input stays with the current player. */
(() => {
  'use strict';
  function create(container,roles,names,onRoll,onPick) {
    const panels=roles.map((seat,i)=>{
      function seatButton(role,position){
        const title=names[role]+(position==='near'?'位视角':'位');
        return '<button type="button" class="camera-seat '+position+'" data-camera-pick="'+role+'" disabled>'+
          '<i aria-hidden="true">'+window.SolarArt.role(role)+'</i><b>'+title+'</b><span class="camera-value"></span>'+
          (position==='near'?'<small class="camera-record"></small>':'')+'</button>';
      }
      const panel=document.createElement('article');
      panel.className='camera-panel';
      panel.setAttribute('aria-label',names[seat]+'位视角');
      panel.innerHTML='<canvas class="camera-sky" aria-hidden="true"></canvas>'+
        '<canvas class="camera-feed" data-camera="'+seat+'"></canvas><span class="opening-cue" aria-hidden="true">点击开骰</span>'+
        '<div class="camera-chips">'+seatButton(roles[(i+1)%3],'left')+
        seatButton(roles[(i+2)%3],'right')+seatButton(seat,'near')+'</div>';
      container.append(panel);
      return {seat,panel,canvas:panel.querySelector('.camera-feed'),sky:panel.querySelector('.camera-sky'),
        buttons:Array.from(panel.querySelectorAll('[data-camera-pick]'))};
    });
    container.addEventListener('click',event=>{
      const button=event.target.closest('button[data-camera-pick]');
      if(button&&!button.disabled)onPick(button.dataset.cameraPick);
      else if(event.target.matches('canvas[role="button"]'))onRoll();
    });
    container.addEventListener('keydown',event=>{
      if(event.target.matches('canvas[role="button"]')&&['Enter',' '].includes(event.key)){
        event.preventDefault();onRoll();
      }
    });
    function update({ready,values,players,active,select,near}){
      for(const item of panels){
        item.panel.classList.toggle('primary-camera',item.seat===near);
        item.canvas.tabIndex=ready?0:-1;
        item.canvas.setAttribute('role',ready?'button':'img');
        item.canvas.setAttribute('aria-label',names[item.seat]+'位视角，'+(ready?'点击开骰':'中央骰盘'));
        const self=players.find(p=>p.role===item.seat);
        item.panel.querySelector('.camera-record').textContent='光 '+self.light+' · 暗 '+self.dark;
        for(const button of item.buttons){
          const role=button.dataset.cameraPick, available=Boolean(select?.roles.includes(role));
          button.disabled=!available;
          button.classList.toggle('acting',active===role);
          button.setAttribute('aria-pressed',String(available&&select.selected===role));
          const value=values[role]||'—';
          button.querySelector('.camera-value').textContent=value;
          const record=role===item.seat?'，光辉 '+self.light+'，黑暗 '+self.dark:'';
          button.setAttribute('aria-label',(available?select.verb+'，':'')+names[role]+'位，'+(value==='—'?'待投':'点数 '+value)+record);
        }
      }
    }
    function paintSkies(source,order){
      if(container.hidden||!order)return;
      for(const item of panels){
        const target=item.sky,box=target.getBoundingClientRect();
        if(!box.width||!box.height)continue;
        const dpr=Math.min(window.devicePixelRatio||1,2);
        const w=Math.max(1,Math.round(box.width*dpr)),h=Math.max(1,Math.round(box.height*dpr));
        const angle=item.seat===order.near?0:(item.seat===order.left?-1:1)*2*Math.PI/3;
        const key=[w,h,angle,source.width,source.height].join('/');
        if(key===item.skyKey)continue;
        target.width=w;target.height=h;
        const g=target.getContext('2d');
        if(!g)continue;
        const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
        const scale=Math.max((w*c+h*s)/source.width,(w*s+h*c)/source.height);
        const dw=source.width*scale,dh=source.height*scale;
        g.translate(w/2,h/2);g.rotate(angle);g.drawImage(source,-dw/2,-dh/2,dw,dh);
        item.skyKey=key;
      }
    }
    return {panels,update,paintSkies};
  }
  window.SeatViews=Object.freeze({create});
})();
