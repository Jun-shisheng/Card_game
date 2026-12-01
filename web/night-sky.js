(() => {
  'use strict';

  function randomStream(seed) {
    let state = seed;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  const noiseRandom = randomStream(469811);
  const lattice = Float32Array.from({ length: 256 * 256 }, noiseRandom);

  function noise(x, y) {
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    const left = cellX & 255;
    const right = (cellX + 1) & 255;
    const row = (cellY & 255) << 8;
    const nextRow = ((cellY + 1) & 255) << 8;
    let u = x - cellX;
    let v = y - cellY;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    const top = lattice[row + left] * (1 - u) + lattice[row + right] * u;
    const bottom = lattice[nextRow + left] * (1 - u) + lattice[nextRow + right] * u;
    return top * (1 - v) + bottom * v;
  }

  function cloudGrain(x, y) {
    return noise(x, y) * .51 + noise(x * 2.1 + 12, y * 2.1 - 23) * .27 +
      noise(x * 4.2 - 17, y * 4.2 + 31) * .15 + noise(x * 9.1, y * 9.1 + 8) * .07;
  }

  const bell = (value) => Math.exp(-value * value);
  const spine = (x) => .84 - .74 * x + .045 * Math.sin(x * 7 - 1);

  // Render diffuse light at cloud resolution. Stars use the full device resolution.
  function paintDust(context, width, height) {
    const plate = document.createElement('canvas');
    const reduction = Math.max(2.4, width / 610, height / 230);
    plate.width = Math.max(2, Math.ceil(width / reduction));
    plate.height = Math.max(2, Math.ceil(height / reduction));
    const pixels = plate.getContext('2d');
    const image = pixels.createImageData(plate.width, plate.height);
    const data = image.data;
    const aspect = Math.min(3.5, width / height);
    const dither = randomStream(102104);
    for (let i = 0; i < plate.width; i++) {
      const x = i / (plate.width - 1);
      const cloudX = x * aspect;
      const center = spine(x);
      const bulge = .34 + .62 * bell((x - .69) * 5) + .25 * bell((x - .13) * 5);
      const lane = .015 + .023 * Math.sin(x * 16);
      for (let j = 0; j < plate.height; j++) {
        const y = j / (plate.height - 1);
        const curl = noise(cloudX * 4.1 + 23, y * 4.1 - 7) - .5;
        const offset = y - center + curl * .10;
        const wide = bell(offset * 3.95);
        const calm = 1 - .26 * bell((x - .49) * 4.2) * bell((y - .52) * 4.6);
        const grain = cloudGrain(cloudX * 4.6 - curl * .94, y * 4.6 + curl);
        const fibres = noise(cloudX * 28 + curl * 2, y * 39 + grain * 11);
        const knots = Math.max(0, grain * 1.8 + fibres * .18 - .59);
        const cut = bell((offset - lane + (grain - .5) * .21) * 23);
        const stream = bell((offset + .015) * 10) +
          (.24 + .49 * grain) * bell((offset + .126 + curl * .055) * 16);
        const dust = bulge * knots * stream * (1 - .88 * cut) * calm;
        const haze = wide * (.18 + .88 * grain) * (1 - .39 * cut) * calm;
        const core = dust * bell((x - .67) * 4.1);
        const softLight = bell((x - .45) * 1.25) * bell((y - .38) * 1.22);
        const violet = bell((x - .84) * 3.1);
        const film = dither() * 1.6;
        const k = (j * plate.width + i) * 4;
        data[k] = 7 + 6 * softLight + haze * (11 + violet * 7) + dust * 33 + core * 28 + film;
        data[k + 1] = 18 + 10 * softLight + haze * 18 + dust * 42 + core * 19 + film;
        data[k + 2] = 28 + 13 * softLight + haze * (18 + violet * 7) + dust * 48 + core * 12 + film;
        data[k + 3] = 255;
      }
    }
    pixels.putImageData(image, 0, 0);
    context.drawImage(plate, 0, 0, width, height);
  }

  const starColors = ['201,222,250', '165,195,238', '226,230,244', '246,220,190', '189,206,249'];
  function point(context, x, y, radius, color, light) {
    context.fillStyle = 'rgba(' + color + ',' + light + ')';
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function brightStar(context, x, y, size, color) {
    const glow = context.createRadialGradient(x, y, 0, x, y, size * 10);
    glow.addColorStop(0, 'rgba(' + color + ',.46)');
    glow.addColorStop(.17, 'rgba(' + color + ',.19)');
    glow.addColorStop(.48, 'rgba(' + color + ',.06)');
    glow.addColorStop(1, 'rgba(' + color + ',0)');
    context.fillStyle = glow;
    context.fillRect(x - size * 10, y - size * 10, size * 20, size * 20);
    context.save();
    context.translate(x, y);
    context.rotate(.15);
    context.fillStyle = 'rgba(' + color + ',.71)';
    context.beginPath();
    context.moveTo(0, -5.3 * size);
    context.lineTo(size * .34, -size * .35);
    context.lineTo(4.4 * size, 0);
    context.lineTo(size * .34, size * .35);
    context.lineTo(0, 5.3 * size);
    context.lineTo(-size * .34, size * .35);
    context.lineTo(-4.4 * size, 0);
    context.lineTo(-size * .34, -size * .35);
    context.closePath();
    context.fill();
    context.restore();
    point(context, x, y, size * .8, '247,250,255', .96);
  }

  function paintStars(context, width, height) {
    const random = randomStream(216244);
    const population = Math.min(2600, Math.ceil(width * height / 390));
    const normal = () => Math.sqrt(-2 * Math.log(Math.max(1e-8, random()))) * Math.cos(Math.PI * 2 * random());
    for (let i = 0; i < population; i++) {
      const x = random();
      const inArm = i % 3 !== 0;
      const y = inArm ? spine(x) + normal() * (.064 + .067 * random()) : random();
      if (y < 0 || y > 1) continue;
      const gap = y - spine(x) - .015 - .023 * Math.sin(16 * x);
      if (inArm && random() < .74 * bell(gap * 22)) continue;
      const rank = random() ** 4;
      const radius = .32 + rank * (inArm ? .53 : .77);
      const color = starColors[Math.floor(random() * starColors.length)];
      point(context, x * width, y * height, radius, color, .24 + .60 * rank + random() * .16);
    }
    const scale = Math.min(1.42, Math.max(.88, height / 310));
    for (const [x, y, mag, color] of [
      [.125, .695, .78, starColors[0]], [.292, .345, .89, starColors[1]],
      [.649, .245, 1.03, starColors[3]], [.838, .61, .77, starColors[2]],
    ]) brightStar(context, x * width, y * height, mag * scale, color);
  }

  // Engraved circles and constellation plates occupy the shoulders around the felt.
  function starChart(g, width, height) {
    const tau = 2 * Math.PI;
    const cx = width / 2, cy = height * .51;
    const radius = Math.min(height * .66, width * .56);
    g.save();
    g.translate(cx, cy);
    g.scale(1, .89);
    function arc(r, a, b, color, weight) {
      g.strokeStyle = color; g.lineWidth = weight;
      g.beginPath(); g.arc(0, 0, r, a, b); g.stroke();
    }
    arc(radius, 0, tau, 'rgba(193,168,115,.32)', .8);
    arc(radius + 5, 0, tau, 'rgba(182,167,133,.12)', .7);
    arc(radius * 1.35, 0, tau, 'rgba(141,165,160,.13)', .7);
    g.strokeStyle = 'rgba(202,178,130,.44)'; g.lineWidth = .8; g.beginPath();
    for (let i = 0; i < 120; i++) {
      const a = tau * i / 120, x = Math.cos(a), y = Math.sin(a);
      const tick = i % 10 === 0 ? 11 : i % 5 === 0 ? 6 : 3;
      g.moveTo(radius * x, radius * y); g.lineTo((radius-tick) * x, (radius-tick) * y);
    }
    g.stroke(); g.restore();
    if (width < height * 1.65) return;
    const scale = Math.min(height * .46, (width - radius * 1.9) * .4);
    if (scale < 60) return;
    function constellation(cx, cy, points, paths, rings) {
      const at = i => [cx + points[i][0]*scale, cy + points[i][1]*scale];
      g.lineWidth = .85; g.strokeStyle = 'rgba(180,192,182,.42)'; g.beginPath();
      for (const path of paths) path.forEach((i,j) => {
        const [x,y] = at(i);
        if (!j) g.moveTo(x,y); else g.lineTo(x,y);
      });
      g.stroke();
      for (let i=0;i<points.length;i++) {
        const [x,y] = at(i), r = rings.includes(i) ? 2 : 1.35;
        point(g,x,y,r,'240,226,198',.86);
        if (rings.includes(i)) {
          g.strokeStyle = 'rgba(213,188,140,.54)'; g.lineWidth = .8;
          g.beginPath(); g.arc(x,y,r+3.1,0,tau); g.stroke();
        }
      }
    }
    // The Dipper's handle and bowl, and the five primary points of Cassiopeia.
    constellation(width*.173,height*.56,[[-.47,-.13],[-.28,-.17],[-.14,-.05],[.05,.02],[.16,.20],[.42,.17],[.44,-.035]],
      [[0,1,2,3,4,5,6,3]], [1,6]);
    constellation(width*.828,height*.48,[[-.40,-.10],[-.23,.17],[-.04,-.055],[.17,.035],[.36,-.20]],
      [[0,1,2,3,4]], [0,3]);
  }

  function paint(canvas) {
    if (!canvas) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    paintDust(context, width, height);
    paintStars(context, width, height);
    starChart(context, width, height);
  }

  window.TrayNightSky = { paint };
})();
