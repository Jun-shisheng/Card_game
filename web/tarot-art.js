/* Original two-ink character plates. All three share one paper stock. */
(function (global) {
  'use strict';

  const paper = '#f2ebd9';
  const ink = '#24332f';
  const gold = '#bf8237';
  const jade = '#4e897b';
  const clay = '#b9654d';

  function shape(fill, d) {
    return '<path fill="' + fill + '" d="' + d + '"/>';
  }

  function stroke(color, width, d) {
    return '<path fill="none" stroke="' + color + '" stroke-width="' + width +
      '" stroke-linecap="round" stroke-linejoin="round" d="' + d + '"/>';
  }

  function disk(color, x, y, r) {
    return '<circle fill="' + color + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
  }

  function glint(color, x, y, r) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + r + ')">' +
      shape(color, 'M0-1Q.1-.1 .8 0Q.1.1 0 1Q-.1.1-.8 0Q-.1-.1 0-1Z') + '</g>';
  }

  // Engraved numerals are paths so the offline and mobile prints stay identical.
  const numbers = {
    fool: 'M75 9.4c-4.2 0-4.2 9.2 0 9.2s4.2-9.2 0-9.2Z',
    temperance: 'M64 10l6 8m-6 0 6-8m3.1 0h3.6m-1.8 0v8m-1.8 0h3.6m2.4-8 3.2 8 3.2-8',
    magician: 'M72.5 10H77.5M75 10V18m-2.5 0h5'
  };

  function wanderer() {
    return (
      // Sun, horizon and the rock under the traveller's heel.
      disk(gold, 104, 62, 21) +
      stroke(gold, 1, 'M85 42a28 28 0 0 1 45 27m-2 5-1 2') +
      shape(ink, 'M14 141l16-2 15 1 14-3 12 1 8 3-12 6-7 3-4 9-9 1-13 15H14Z') +
      stroke(paper, .9, 'M18 146l20-1 13-2m-23 17 12-10 8-2m-9 9 5-5') +
      stroke(gold, .95, 'M77 165h39m-15-4h25') +
      // Stepping leg and the trailing leg are distinct at thumbnail size.
      shape(ink, 'M54 101l10 3-4 18 7 12 7 1q3 1 2 4l-13-1-12-16Z') +
      shape(ink, 'M62 102l9-3 5 14 15 4 4-1q3 0 2 2l-5 4-21-4Z') +
      stroke(paper, 1.1, 'M64 108l4 7m-14 8 7 11') +
      // Pointed travelling cloak, bent upper arm, profile and windswept scarf.
      shape(ink, 'M57 76q6-2 12 3l6 14 4 12q-7-1-13 2l-10 3-12-4-11 1q11-9 15-18Z') +
      shape(gold, 'M56 78l8-1q-6 8-19 15l-16 3 8-5-8 1q15-4 27-13Z') +
      stroke(paper, 1.1, 'M59 88q-3 8-11 14m14-10-4 9') +
      shape(ink, 'M65 79l6-5 6 8 12-2 4-4 2 1-1 4-4 3-15 4-7-5Z') +
      shape(ink, 'M61 68q1-8 9-7 5 .4 5 5l3 4-3 1q-1 4-5 4l-2 6-7-3 3-6Z') +
      shape(gold, 'M58 67q4-9 10-10l4-4 3 8 3 2q-6-1-13 4l-5 2Z') +
      // A small tied bundle hangs from the staff.
      stroke(ink, 1.6, 'M36 71l54 9') +
      shape(ink, 'M43 72l4 2-1 4q5 5 3 9-2 4-8 2-6-2-4-6 1-3 6-6Z') +
      stroke(paper, .9, 'M42 83q-2 3 0 4') +
      glint(ink, 36, 55, 3.1)
    );
  }

  function cup(x, y, angle) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + angle + ')">' +
      shape(ink, 'M-15-13h30Q14-1 8 4q-3 3-6.4 4v10l6.2 3q1 .5 1.2 2H-9q.2-1.5 1.2-2l6.2-3V8Q-13 4-15-13Z') +
      stroke(paper, 1, 'M-11-9h22M-10-5q2 6 7 8') +
      shape(jade, 'M-17-15q17-2.5 34 0l-1 3h-32Z') +
      '</g>';
  }

  function measure() {
    return (
      // Two cups and one continuous poured ribbon, descending left to right.
      stroke(jade, .9, 'M19 82a35 35 0 0 1 38-43m37 119a32 32 0 0 0 33-39') +
      shape(jade, 'M68 78C94 77 66 98 79 110c5 5 15 8 18 17l-5 1c-2-5-10-8-17-13-18-13 8-33-8-35Z') +
      stroke(jade, 1.2, 'M73 75c19 3 4 22 9 29 3 6 10 8 15 14') +
      cup(48, 71, 63) +
      cup(96, 141, -7) +
      // A crescent counterbalances the upper goblet; a ripple grounds the lower one.
      shape(jade, 'M103 42a12.5 12.5 0 1 1-11.9 17.2A13.3 13.3 0 0 0 103 42Z') +
      stroke(ink, .9, 'M35 137q9-3 18 0t18 0m-31 4q6-2 12 0t12 0') +
      glint(ink, 94, 47, 3.4) +
      disk(jade, 74, 42, 1.25)
    );
  }

  function illusionist() {
    return (
      // Two partial orbits frame the six-faced die, with the wrist as counterweight.
      stroke(clay, 1.1, 'M49 73c-8-3-8-8-3-14 10-12 29-21 49-22m15 2c9 4 4 12-4 19') +
      glint(clay, 109, 39, 4.8) +
      '<g transform="rotate(-13 77 63)">' +
      shape(ink, 'M55 53l21-12 21 12v24L76 89 55 77Z') +
      shape(clay, 'M56.5 53l19.5-11 19.5 11L76 64.5Z') +
      shape(paper, 'M77 66l18.5-10.7v20.8L77 86.7Z') +
      stroke(paper, 1.2, 'M56.2 54.3l19 11.1v21') +
      disk(paper, 76, 53, 2.35) + disk(paper, 60.5, 62, 1.65) +
      disk(paper, 66, 69.7, 1.65) + disk(paper, 71.4, 77, 1.65) +
      disk(ink, 81.2, 78.5, 1.55) + disk(ink, 91.4, 61.1, 1.55) +
      '</g>' +
      // The open palm catches the die. Paper cuts articulate the fingertips.
      shape(ink, 'M39 137l11-13q8-10 7-20l-2-11q-.6-4 2-4 3 .1 5 5l4 11q1 4 6 1l15-10 9-8q4-3 6-.7 1 2-3.5 6.5l-12 12 16-10 9-6q4-2 5 1t-4 7l-20 15 16-8 6-3q4-1 4 2-.3 3-5 6l-19 13 11-4q4-2 6 0 1 2-4 5l-19 12q-7 5-17 8l-15 12Z') +
      stroke(paper, 1, 'M65 112q1 8-2 12m8-9q3 4 2 8m8-6 6-4') +
      shape(clay, 'M18 161l26-32 20 18-22 27H18Z') +
      shape(ink, 'M41 132l4-5 22 18-4 5Z') +
      stroke(paper, 1.05, 'M25 162l17-20m-14 27 7-8') +
      glint(ink, 113, 144, 3.8) + disk(clay, 121, 137, 1.25)
    );
  }

  const faces = {
    fool: wanderer,
    temperance: measure,
    magician: illusionist
  };

  const marks = {
    fool: disk('currentColor', 16, 6.4, 3.1) +
      shape('currentColor', 'M2 13l6-.6 5 1.1-3 2.1-2 .5L5.5 20H2Z') +
      stroke('currentColor', 1.5, 'M10 7l2 2.5 3-.7m-3 .7-2 2.8m2-2.8 1.7 2.4 3.1.6'),
    temperance: shape('currentColor', 'M3.2 5.2l8.5-2q1.1 5.4-2.7 6.9l.6 2 2.1.3.2.9-5.1 1.2-.2-.9 1.5-1.2-.5-2.1q-3.1.1-4.4-5.1Zm9.7 8.4h8.5q-.4 4.5-3.5 5.2v1.5l2 .8v.9h-5.4v-.9l2-.8v-1.5q-3.3-.8-3.6-5.2Z') +
      stroke('currentColor', 1.4, 'M12.3 4.4c4.7 0 .9 6.2 4.8 7.2'),
    magician: stroke('currentColor', 1.5, 'M7 7l6-3.2L19 7v6.7l-6 3.4-6-3.4Zm.2 0L13 10.3 18.7 7M13 10.4v6.2M3.6 12q-2.2 2.9-.1 4.2c2.7 1.8 9.5.4 15-3.4m1.4-1.2 1.1-.9') +
      disk('currentColor', 13, 7.3, .95)
  };

  function svg(viewBox, content, className) {
    return '<svg class="' + className + '" xmlns="http://www.w3.org/2000/svg" viewBox="' +
      viewBox + '" aria-hidden="true" focusable="false">' + content + '</svg>';
  }

  function plate(id) {
    if (!Object.hasOwn(faces, id)) return '';
    return svg('0 0 150 190', '<rect width="150" height="190" fill="' + paper + '"/>' +
      stroke(ink, 1.05, numbers[id]) + faces[id](), 'tarot-plate');
  }

  function mark(id) {
    return Object.hasOwn(marks, id) ? svg('0 0 24 24', marks[id], 'tarot-mark') : '';
  }

  global.TarotArt = Object.freeze({ plate, mark });
})(window);
