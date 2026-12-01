/* Engraved sky plates for the three seats and their cards. */
(function (global) {
  'use strict';
  function svg(view, marks, sizing='') {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'" '+sizing+' aria-hidden="true" focusable="false">'+marks+'</svg>';
  }

  const ink='var(--plate-ink,#182829)', brass='var(--plate-gold,#dfbd79)',
    light='var(--plate-light,#f8edd1)', tone='var(--plate-tone,#77978b)';
  function line(d,color=brass,width=.8,opacity=1) {
    return '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" opacity="'+opacity+'" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  function shape(d,color,edge='none',width=.8) {
    return '<path d="'+d+'" fill="'+color+'" stroke="'+edge+'" stroke-width="'+width+'" stroke-linejoin="round"/>';
  }
  function circle(x,y,r,color,edge='none',width=.7) {
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" stroke="'+edge+'" stroke-width="'+width+'"/>';
  }
  function star(x,y,r,color=light) {
    return '<g transform="translate('+x+' '+y+') scale('+r+')">'+shape('M0-1Q.12-.14 .72 0Q.12.14 0 1Q-.12.14-.72 0Q-.12-.14 0-1Z',color)+'</g>';
  }
  function rays(x,y,count,inner,long,short,color,width) {
    return '<g transform="translate('+x+' '+y+')" stroke="'+color+'" stroke-width="'+width+'">'+
      Array.from({length:count},(_,i)=>'<path transform="rotate('+(i*360/count)+')" d="M0 -'+inner+'V-'+(i%2?short:long)+'"/>').join('')+'</g>';
  }
  const sky=star(22,14,3.4)+star(115,25,3.2)+star(35,51,2.8)+
    [[12,36],[34,21],[42,7],[106,9],[127,46],[94,24],[23,58],[115,63],[17,11],[88,7]].map(([x,y])=>circle(x,y,.72,light)).join('');
  const orb=(x,y,r)=>circle(x,y,r,brass,light,1.1)+circle(x,y,r-2,'none',ink,.65);
  const crest='M47 19Q63 21 72 11Q81 21 97 19V39Q94 53 72 65Q50 53 47 39Z';
  const insetCrest='M51 23Q64 24 72 17Q80 24 93 23V38Q91 49 72 60Q53 49 51 38Z';
  const highlands=shape('M0 67L17 47 24 53 43 30 61 52 76 41 89 55 107 36 122 54 130 49 144 63V74H0Z',tone)+
    shape('M0 74L24 50 34 59 46 41 65 61 78 49 88 56 106 40 99 55 115 49 144 68V74Z',ink)+
    line('M5 69l13-14-4 9m15-10 5 4 9-19-9 12m20-1 11 13 12-14m16 13 12-16-4 10',brass,.7,.8);

  const plates={
    reroll(){
      const die=shape('M52 23L71 14 90 23 71 34Z',light,brass)+shape('M52 23L71 34V55L52 43Z',tone,brass)+
        shape('M71 34L90 23V44L71 55Z',ink,brass)+circle(71,24,2.5,ink)+
        circle(58,31,1.75,ink)+circle(65,44,1.75,ink)+circle(77,36,1.7,light)+circle(84,32,1.7,light)+circle(77,45,1.7,light)+circle(84,41,1.7,light);
      return line('M8 63Q36 72 77 55Q123 34 125 10M17 55Q39 62 59 51M31 65Q54 64 66 59',brass,1)+
        line('M21 57 54 37M28 59 51 44M36 59 52 48',tone,1)+
        '<g transform="rotate(-12 71 35)">'+die+'</g>'+star(92,19,5);
    },
    skylight(){
      return rays(75,34,30,16,45,29,brass,.8)+orb(75,34,13)+
        line('M64 36q12-9 22-2m-20 5q9-6 18-3m-15 5q7-4 12-3',ink,.72)+highlands;
    },
    moonshadow(){
      return circle(75,30,21,'none',tone,.7)+shape('M84 8A22 22 0 1 0 95 40A22 22 0 0 1 84 8Z',light,brass)+
        line('M73 13q-18 12-9 27q7 12 19 11m-14-9 3 2m-6-13 2-5',tone,.9)+star(91,20,6)+
        shape('M0 64Q16 59 30 49L38 51 56 41 52 48 67 51 77 57 84 55 93 61 113 50 117 53 144 36V74H0Z',tone)+
        shape('M0 60Q24 68 45 52L56 54 72 62 89 65 102 60 114 57 119 56 144 42V74H0Z',ink)+
        line('M8 66q28 3 43-13m-22 14 23-9m48 10 20-11 16-5',brass,.65,.8);
    },
    starshield(){
      return rays(72,36,30,29,44,35,tone,.75)+shape(crest,ink,brass,1.6)+line(insetCrest,light,.8)+
        shape('M72 18v41Q53 48 52 37V24Q64 24 72 18Z',tone)+line('M72 18V59',brass,.7)+
        star(72,37,18,light)+star(72,37,9,brass);
    },
    splitlight(){
      return line('M0 40L54 36M9 44 55 38M18 35l36-2',light,1.2)+
        shape('M52 52L69 15 95 47Z',tone,light,1.2)+shape('M69 15L74 51 95 47Z',ink,brass)+
        line('M58 49l11-26 1 25m2-22 14 18M54 36l20 6 15-5',brass,.8)+
        line('M89 37L144 7M91 39 144 25M92 42 144 44M94 44l50 20',brass,1)+
        line('M87 34l57-31m-50 42 46 24',tone,.75)+star(89,38,5);
    },
    breakdark(){
      return circle(68,36,24,'none',tone,.75)+circle(68,36,20,tone,brass)+circle(72,33,19,ink)+
        line('M24 66 56 48M29 68 52 57M87 15l16-9m-6 12 15-9',tone,.95)+
        shape('M53 51L90 12 80 38 59 55Z',light,brass)+shape('M57 51L86 18 62 52Z',tone)+
        line('M47 48l16 12m-8-8-12 12m-2-4 7 7',brass,2)+star(88,16,6);
    },
    doublestar(){
      return '<g transform="rotate(-19 72 37)"><ellipse cx="72" cy="37" rx="46" ry="16" fill="none" stroke="'+tone+'" stroke-width=".8"/>'+
        '<ellipse cx="72" cy="37" rx="33" ry="13" fill="none" stroke="'+brass+'" stroke-width=".7"/></g>'+
        rays(53,43,12,11,18,14,brass,.8)+star(53,43,16,light)+star(53,43,8,brass)+
        rays(88,31,12,10,16,13,tone,.8)+star(88,31,13,light)+star(88,31,6,brass);
    },
    purify(){
      return line('M71 5v5m-27 17 9 4m45-9-10 6m-51 9 12 1m51-1 9-2',tone,.85)+
        shape('M72 10C69 23 54 32 57 42C60 58 83 58 87 42C89 32 77 24 72 10Z',tone,light,1.3)+
        shape('M73 24C70 33 62 37 64 43Q66 51 73 49Q64 44 73 24Z',light)+star(82,35,5)+
        line('M40 55q31 12 64-1m-72 3q34 19 81-1m-95 4q44 22 111-2',brass,.75);
    },
    darkflow(){
      return circle(78,26,15,brass)+circle(81,23,14,ink)+circle(78,26,18,'none',tone,.6)+
        shape('M0 53Q25 68 47 45T81 40Q65 41 60 49Q73 45 82 49Q98 55 115 44Q128 35 144 42V74H0Z',tone)+
        shape('M0 63Q24 70 44 60Q54 54 71 51Q82 48 89 49Q78 53 75 57Q86 53 98 54Q119 57 144 46V74H0Z',ink)+
        line('M1 54q28 14 48-10q14-14 28-7m-44 22q13-4 23-14m-35 20q24 1 39-9m8 9q17-10 35-8t40-8m-59 17q27-7 45-7',brass,1);
    },
    shatter(){
      return line('M24 58l24-12m-18 18 21-14m44-30 23-13m-21 18 14-6',tone,.8)+
        shape('M47 20Q61 22 71 13L66 30 72 34 62 41 65 44 59 54Q47 44 47 35Z',tone,light,1.1)+
        shape('M78 19Q86 23 98 22V40Q92 53 71 63L77 46 72 41 81 35 76 30Z',ink,brass,1.2)+
        line('M51 24q9 1 15-4m-15 8v9q1 7 7 11m22 6q11-7 14-16V27m-14 4 4 3',brass,.8)+
        shape('M63 31l-3-8 5-2ZM78 49l9-6-6 9ZM48 51l-8 3 4-6Z',brass)+star(73,36,6);
    },
    gloryseize(){
      return rays(74,25,22,12,25,16,brass,.85)+orb(74,25,9)+
        shape('M43 39Q47 38 54 43L65 49 79 48 91 44Q96 43 97 45L88 54 76 61 58 64 49 70 37 58 46 51 37 44Q36 41 39 41L52 49Z',tone,light,1)+
        line('M49 53l12 4 17-3m-11 6 16-5m-39 9 9 5m-13-8 9 5',brass,.85)+star(94,34,4);
    }
  };

  const frame=line('M5 15V5H17M127 5H139V17M139 57V69H127M17 69H5V57',brass,.75,.85);
  function card(id) {
    return svg('0 0 144 74',sky+(plates[id]||plates.skylight)()+frame,'preserveAspectRatio="xMidYMid slice"');
  }
  const roleMarks={
    sun:rays(0,0,16,10,17,13,'currentColor',1.15)+circle(0,0,7.7,'currentColor')+
      line('M-5 1q5-4 10-1m-8 4q4-2 7-1',ink,.8),
    moon:shape('M5-13A14 14 0 1 0 14 6A14 14 0 0 1 5-13Z','currentColor')+
      line('M-4-7q-9 11 4 16',ink,.75)+star(8,-6,4,'currentColor'),
    star:'<g transform="rotate(45)">'+star(0,0,12,'currentColor')+'</g>'+star(0,0,18,'currentColor')+star(0,0,7,ink)
  };
  function role(id) { return svg('-19 -19 38 38',roleMarks[id]||roleMarks.star); }
  function seal() {
    return svg('0 0 48 48',line('M24 1 45 13v22L24 47 3 35V13Z','#dabc80',1)+
      '<g transform="rotate(-28 24 24)"><ellipse cx="24" cy="24" rx="18" ry="10" fill="none" stroke="#dcbd83" stroke-width="1"/></g>'+
      circle(23,24,10,'#d7b574')+shape('M26 14a10 10 0 0 0 3 18 10 10 0 0 1-3-18Z','#fff1cd')+
      star(37,15,5,'#f8e8bc')+circle(10,34,1.3,'#e9c891'));
  }
  global.SolarArt=Object.freeze({role,card,seal});
})(globalThis);
