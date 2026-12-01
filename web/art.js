/* A single two-colour printing plate for each celestial symbol. */
(function (global) {
  'use strict';
  function svg(view, marks) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'" aria-hidden="true" focusable="false">'+marks+'</svg>';
  }
  const crescent = '<path d="M6-14A15 15 0 1 0 15 9A16 16 0 0 1 6-14Z" fill="currentColor"/>';
  const stellar = '<path d="M0-16Q2-2 12 0Q2 2 0 16Q-2 2-12 0Q-2-2 0-16Z" fill="currentColor"/>';
  const sun = '<circle r="7" fill="currentColor"/><path d="M0-16v4M0 12v4M-16 0h4m24 0h4M-11-11l3 3m16 16 3 3M11-11l-3 3m-16 16-3 3" fill="none" stroke="currentColor" stroke-width="2"/>';
  const figures = {
    reroll: '<path d="M-13 8A15 15 0 1 1 8 13M-9 15l-5-6 7-2"/><rect x="-6" y="-6" width="12" height="12" rx="2"/><circle r="1.5" fill="currentColor"/>',
    skylight: sun,
    moonshadow: crescent,
    starshield: '<path d="M0-16q7 5 13 5V-1q0 11-13 18Q-13 10-13-1v-10q6 0 13-5Z"/><path d="m0-8 2 6 5 2-5 2-2 6-2-6-5-2 5-2Z" fill="currentColor" stroke="none"/>',
    splitlight: '<path d="M-10 9 0-12 11 9ZM-19 -1h13m10 4 13-1M7 6l10 4M7 9l9 10"/>',
    breakdark: '<path d="m-4 2 18-19-7 23-8 2ZM-12 1 2 14m-8-7-10 10m-4-3 7 7"/>',
    doublestar: '<g transform="translate(-7 -4) scale(.8)">'+stellar+'</g><g transform="translate(9 5) scale(.6)">'+stellar+'</g>',
    purify: '<path d="M0-17C-2-9-12-2-12 6a12 12 0 0 0 24 0C12-2 2-9 0-17Z"/><path d="M-6 5q0 6 5 7"/>',
    darkflow: '<path d="M-17-6q8-9 17-1t17-1M-17 2q8-9 17-1t17-1M-17 10q8-9 17-1t17-1"/>',
    shatter: '<path d="M-1-15q-6 5-13 4v12q1 8 9 13l3-11-5-4 6-7ZM5-14q5 3 11 3v10q0 10-14 18l4-13-4-4 5-8Z"/>',
    gloryseize:'<path d="m-14 7-3-20 10 8 7-11 7 11 10-8-3 20ZM-12 12h24"/>'
  };
  function role(id) {
    return svg('-18 -18 36 36',id==='sun'?sun:id==='moon'?crescent:stellar);
  }
  function card(id) {
    return svg('0 0 120 64','<g transform="translate(60 32)" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">'+(figures[id]||stellar)+'</g>');
  }
  function seal() {
    return svg('0 0 36 36','<rect width="36" height="36" rx="10" fill="#273e37"/><circle cx="12" cy="18" r="5.8" fill="#f0eee4"/><path d="M19 11a7.7 7.7 0 1 1 0 14 9 9 0 0 0 0-14Z" fill="#f0eee4"/>');
  }
  global.SolarArt=Object.freeze({role,card,seal});
})(globalThis);
