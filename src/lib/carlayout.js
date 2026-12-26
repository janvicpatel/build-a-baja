// 2D top view of a Baja car for the Build a car pages.
//
// Every part has a few simple shapes in car coordinates (front of the car at the
// top, 400 x 640 box). A drawing colours each part by its state:
//   chosen  - a version is picked (accent, or the subteam colour on the whole car)
//   pending - catalogued but not picked yet (dashed outline)
//   empty   - no versions in the catalog yet (faint)
//   context - belongs to another subteam (faint grey, for orientation)
// Some versions change the drawing, e.g. inboard vs outboard rear brakes; see VARIANTS.

const r = (x, y, w, h, extra = {}) => ({ t: 'rect', x, y, w, h, ...extra });
const c = (x, y, rad, extra = {}) => ({ t: 'circle', x, y, r: rad, ...extra });
const l = (...pts) => ({ t: 'line', pts });
const mirror = (s) => {
  const m = (x) => 400 - x;
  if (s.t === 'rect') return { ...s, x: m(s.x + s.w) };
  if (s.t === 'circle') return { ...s, x: m(s.x) };
  return { ...s, pts: s.pts.map(([x, y]) => [m(x), y]) };
};
const both = (...shapes) => [...shapes, ...shapes.map(mirror)];

/** Context that is always drawn: the engine (fixed by the rules). */
export const ENGINE = [r(150, 440, 72, 62, { rx: 4 })];

export const LAYOUT = {
  // ---------- Frame ----------
  'roll-cage-primary': { at: [300, 300], shapes: [l([110, 140], [290, 140], [312, 420], [88, 420], [110, 140])] },
  'roll-cage-secondary': { at: [300, 70], shapes: [l([130, 60], [270, 60]), l([130, 60], [110, 140]), l([270, 60], [290, 140])] },
  bumpers: { at: [290, 38], shapes: [l([140, 40], [260, 40]), l([130, 604], [270, 604])] },
  'tow-points': { at: [222, 26], shapes: [c(200, 30, 5), c(200, 614, 5)] },
  gussets: { at: [70, 150], shapes: both(l([110, 140], [126, 140], [111, 156], [110, 140])) },
  'mounting-tabs': { at: [70, 360], shapes: both(r(104, 250, 8, 8), r(104, 360, 8, 8)) },
  'skid-plate': { at: [118, 560], shapes: [r(140, 436, 120, 150, { rx: 3, outline: true })] },
  'drivetrain-cradle': { at: [300, 590], shapes: [l([120, 420], [130, 598], [270, 598], [280, 420])] },
  'suspension-pickups': { at: [65, 470], shapes: both(c(118, 112, 4), c(118, 150, 4), c(122, 440, 4)) },
  // ---------- Suspension-Steering ----------
  'wheels-tires': { at: [30, 70], shapes: both(r(40, 78, 42, 96, { rx: 8 }), r(40, 448, 42, 96, { rx: 8 })) },
  'front-a-arms': { at: [90, 196], shapes: both(l([118, 112], [92, 126], [118, 150])) },
  'rear-arms': { at: [92, 430], shapes: both(l([122, 440], [92, 490]), l([140, 420], [92, 500])) },
  shocks: { at: [140, 100], shapes: both(l([100, 122], [135, 100]), l([96, 480], [130, 452])) },
  knuckles: { at: [100, 100], shapes: both(r(84, 112, 10, 28), r(84, 482, 10, 28)) },
  hubs: { at: [30, 196], shapes: both(c(61, 126, 7), c(61, 496, 7)) },
  'ball-joints': { at: [128, 190], shapes: both(c(92, 120, 2.5), c(92, 132, 2.5)) },
  'tie-rods': { at: [150, 126], shapes: both(l([150, 140], [94, 136])) },
  'steering-rack': { at: [252, 152], shapes: [r(150, 136, 100, 9, { rx: 2 })] },
  'steering-column': { at: [210, 190], shapes: [l([200, 145], [200, 222])] },
  'steering-wheel': { at: [232, 240], shapes: [c(200, 238, 20)] },
  'sway-bars': { at: [290, 166], shapes: [l([118, 164], [282, 164])] },
  // ---------- Brakes ----------
  'pedal-box': { at: [236, 104], shapes: [r(168, 82, 64, 40, { rx: 3 })] },
  'master-cylinders': { at: [236, 76], shapes: [r(176, 66, 12, 14), r(212, 66, 12, 14)] },
  'balance-bar': { at: [160, 96], shapes: [l([170, 92], [230, 92])] },
  'brake-reservoirs': { at: [236, 56], shapes: [c(182, 58, 5), c(218, 58, 5)] },
  'brake-lines': { at: [140, 75], shapes: both(l([182, 66], [100, 84], [92, 112])) },
  'front-rotors': { at: [30, 60], shapes: both(r(86, 104, 4, 44)) },
  'front-calipers': { at: [112, 72], shapes: both(r(90, 102, 9, 12)) },
  'caliper-mounts': { at: [70, 82], shapes: both(r(95, 98, 5, 6)) },
  'rear-brake': { at: [250, 590], shapes: [r(196, 572, 8, 26)] }, // default: inboard on gearbox output
  // ---------- Drivetrain ----------
  'primary-cvt': { at: [278, 462], shapes: [c(240, 466, 16)] },
  'secondary-cvt': { at: [282, 530], shapes: [c(240, 528, 20)] },
  'cvt-belt': { at: [272, 498], shapes: [l([256, 466], [260, 528]), l([224, 466], [220, 528])] },
  'cvt-cover': { at: [272, 440], shapes: [r(214, 444, 52, 110, { rx: 18, outline: true })] },
  gearbox: { at: [150, 578], shapes: [r(170, 520, 60, 52, { rx: 3 })] },
  'cv-axle': { at: [106, 520], shapes: both(l([170, 546], [64, 496])) },
  'reverse-mechanism': { at: [130, 590], shapes: [r(158, 556, 12, 14), l([164, 556], [180, 300])] },
  'engine-mount': { at: [118, 448], shapes: [r(146, 436, 80, 70, { rx: 6, dash: true, outline: true })] },
  'throttle-linkage': { at: [228, 280], shapes: [l([224, 110], [226, 300], [214, 440])] },
  'fuel-tank': { at: [100, 410], shapes: [r(118, 426, 30, 38, { rx: 4 })] },
  exhaust: { at: [100, 600], shapes: [l([152, 486], [124, 560], [118, 596])] },
  intake: { at: [300, 450], shapes: [c(274, 428, 9), l([266, 432], [222, 452])] },
  'front-diff': { at: [250, 198], shapes: [r(186, 150, 28, 22)] },
  'transfer-case': { at: [258, 508], shapes: [r(190, 502, 20, 16)] },
  driveshaft: { at: [214, 330], shapes: [l([200, 172], [200, 502])] },
  // ---------- Electrical ----------
  'wiring-harness': { at: [320, 260], shapes: [l([118, 150], [100, 400], [190, 410], [290, 400], [282, 150])] },
  'kill-switches': { at: [252, 214], shapes: [c(232, 214, 5), c(304, 420, 5)] },
  'brake-light': { at: [176, 624], shapes: [r(186, 596, 28, 6)] },
  'reverse-alarm': { at: [264, 622], shapes: [c(246, 596, 4)] },
  battery: { at: [318, 392], shapes: [r(256, 396, 30, 20, { rx: 2 })] },
  'ignition-circuit': { at: [300, 360], shapes: [l([232, 214], [262, 300], [222, 450])] },
  'data-acquisition': { at: [140, 210], shapes: [r(170, 200, 26, 14, { rx: 2 })] },
  'transponder-mount': { at: [70, 300], shapes: [r(92, 296, 10, 10)] },
  // ---------- Ergo-Composites ----------
  seat: { at: [250, 330], shapes: [r(160, 270, 80, 112, { rx: 10 })] },
  'harness-mounts': { at: [130, 270], shapes: both(l([166, 384], [150, 404]), l([170, 276], [154, 262])) },
  'head-restraint': { at: [250, 394], shapes: [r(176, 388, 48, 10, { rx: 3 })] },
  firewall: { at: [320, 414], shapes: [l([94, 412], [306, 412])] },
  'body-panels': { at: [60, 260], shapes: both(l([104, 170], [94, 400])) },
  'belly-pan': { at: [130, 170], shapes: [r(118, 146, 164, 262, { rx: 4, dash: true, outline: true })] },
  'extinguisher-mounts': { at: [72, 230], shapes: [r(114, 222, 10, 22), r(276, 222, 10, 22)] },
  padding: { at: [150, 404], shapes: [r(160, 400, 12, 6), r(228, 400, 12, 6)] },
  'composite-layups': { at: null, shapes: [] },
};

/** Version-specific drawings that replace a part's default shapes. */
export const VARIANTS = {
  'rear-brake-outboard-polaris': both(r(86, 474, 4, 44), r(90, 470, 9, 12)),
  'rear-brake-inboard-colorado-2016': [r(242, 536, 6, 24)],
  'gearbox-oem-5speed-chain': [r(170, 512, 54, 44, { rx: 3 }), c(200, 576, 9), l([191, 548], [191, 576]), l([209, 548], [209, 576])],
  'cvt-electronic-primary': [c(240, 466, 16), r(258, 452, 14, 14)],
};

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

function shapeSvg(s, style) {
  const dash = style.dash || s.dash ? ` stroke-dasharray="${style.dash ?? '4 3'}"` : '';
  const common = `stroke="${style.stroke}" stroke-width="${style.width}"${dash}`;
  if (s.t === 'rect') return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.rx ?? 0}" fill="${style.fill}" ${common}/>`;
  if (s.t === 'circle') return `<circle cx="${s.x}" cy="${s.y}" r="${s.r}" fill="${style.fill}" ${common}/>`;
  return `<polyline points="${s.pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${common}/>`;
}

const STYLE = {
  chosen: (color) => ({ fill: color, stroke: 'var(--ink)', width: 1.4 }),
  pending: () => ({ fill: 'var(--paper)', stroke: 'var(--ink)', width: 1.2, dash: '4 3' }),
  empty: () => ({ fill: 'none', stroke: 'var(--soft)', width: 1, dash: '2 3' }),
  context: () => ({ fill: 'none', stroke: '#cfcdc6', width: 1 }),
};

/**
 * Draw the car.
 * parts: [{ id, name, state, color?, version?, label? }]
 *   state: 'chosen' | 'pending' | 'empty' | 'context'
 * Lines are drawn on top of filled shapes so thin parts stay visible.
 */
export function drawCar(parts, { labels = true, focus = null, title = '' } = {}) {
  const order = { context: 0, empty: 1, pending: 2, chosen: 3 };
  const sorted = [...parts].sort((a, b) => order[a.state] - order[b.state]);
  let body = ENGINE.map((s) => shapeSvg(s, { fill: 'var(--bg)', stroke: '#b9b7b0', width: 1 })).join('') +
    `<text x="186" y="474" text-anchor="middle" class="cl-ctx">engine</text>`;
  const fills = [], lines = [], tags = [];
  for (const p of sorted) {
    const def = LAYOUT[p.id];
    if (!def) continue;
    const shapes = (p.state === 'chosen' && p.version && VARIANTS[p.version]) || def.shapes;
    let st = STYLE[p.state](p.color ?? 'var(--accent)');
    if (p.state === 'chosen') {
      // lines can't show a fill, so chosen lines use the colour as their stroke
      st = { ...st };
    }
    const isFocus = focus === p.id;
    if (p.problem) st = { ...st, stroke: 'var(--bad)', width: st.width + 1 };
    const g = shapes.map((s) => {
      const asLine = (s.t === 'line' || s.outline) && p.state === 'chosen';
      const style = asLine ? { ...st, fill: 'none', stroke: p.problem ? 'var(--bad)' : p.color ?? 'var(--accent)', width: s.outline ? 2 : 3 } : st;
      return shapeSvg(s, isFocus ? { ...style, width: style.width + 1.5 } : style);
    }).join('');
    const wrap = `<g data-part="${esc(p.id)}"${isFocus ? ' class="cl-focus"' : ''}><title>${esc(p.name)}${p.versionName ? `: ${esc(p.versionName)}` : ''}</title>${g}</g>`;
    (shapes.some((s) => s.t !== 'line' && !s.outline) ? fills : lines).push(wrap);
  }
  // Labels sit in gutters left and right of the car, spread out so they never
  // overlap, with a hairline to the part.
  const G = 150; // gutter width
  const labelled = sorted.filter((p) => labels && p.label && LAYOUT[p.id]?.shapes.length && (p.state === 'chosen' || p.state === 'pending'));
  const anchor = (p) => {
    const sh = ((p.state === 'chosen' && p.version && VARIANTS[p.version]) || LAYOUT[p.id].shapes)[0];
    if (sh.t === 'rect') return [sh.x + sh.w / 2, sh.y + sh.h / 2];
    if (sh.t === 'circle') return [sh.x, sh.y];
    const m = sh.pts[Math.floor(sh.pts.length / 2)];
    return m;
  };
  for (const side of ['left', 'right']) {
    const items = labelled.map((p) => ({ p, a: anchor(p) }))
      .filter(({ a }) => (side === 'left' ? a[0] < 200 : a[0] >= 200))
      .sort((x, y) => x.a[1] - y.a[1]);
    let y = 20;
    for (const it of items) {
      y = Math.max(y + 16, Math.min(it.a[1], 640 - 16 * (items.length - items.indexOf(it))));
      const tx = side === 'left' ? -G + 8 : 400 + 10;
      const lx = side === 'left' ? -8 : 404;
      tags.push(`<polyline points="${it.a[0]},${it.a[1]} ${side === 'left' ? 30 : 370},${y} ${lx},${y}" fill="none" stroke="var(--ink)" stroke-width="0.5" opacity=".55"/>` +
        `<text x="${tx}" y="${y + 3}" class="cl-label cl-${it.p.state}${it.p.problem ? ' cl-bad' : ''}">${it.p.problem ? '⚠ ' : ''}${esc(it.p.label)}</text>`);
    }
  }
  body += lines.filter((g) => !g.includes('stroke-width="3"')).join('') + fills.join('') + lines.filter((g) => g.includes('stroke-width="3"')).join('') + tags.join('');
  const vb = labelled.length ? `${-G} 0 ${400 + 2 * G} 640` : '0 0 400 640';
  return `<svg class="car" viewBox="${vb}" role="img" aria-label="${esc(title || 'Car top view')}" xmlns="http://www.w3.org/2000/svg">` +
    `<text x="200" y="14" text-anchor="middle" class="cl-ctx">FRONT</text>${body}</svg>`;
}
