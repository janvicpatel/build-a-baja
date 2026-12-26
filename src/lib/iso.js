// Tiny isometric drawing kit for the catalog's schematics.
//
// A scene is a list of solids in 3D (x right-back, y left-back, z up). Each solid
// becomes flat polygons; we sort them back to front and emit SVG. No libraries.
//
// Styles: 'part' = the thing the page is about (accent), 'ctx' = surrounding parts
// (light grey), 'dark' = small hardware, 'warn' = something that breaks a rule.

const C = Math.cos(Math.PI / 6);
const S = Math.sin(Math.PI / 6);

export const project = ([x, y, z]) => [(x - y) * C, (x + y) * S - z];
const depth = (pts) => pts.reduce((s, [x, y, z]) => s + x + y + z * 0.5, 0) / pts.length;

const FILL = {
  part: ['var(--sx-accent)', 'var(--sx-accent-2)', 'var(--sx-accent-3)'],
  ctx: ['var(--sx-ctx)', 'var(--sx-ctx-2)', 'var(--sx-ctx-3)'],
  dark: ['var(--sx-dark)', 'var(--sx-dark-2)', 'var(--sx-dark)'],
  white: ['var(--sx-paper)', 'var(--sx-paper-2)', 'var(--sx-paper-3)'],
  warn: ['var(--sx-warn)', 'var(--sx-warn)', 'var(--sx-warn)'],
};

/** Axis-aligned box. Only the three faces facing the viewer are drawn. */
export function box([x, y, z], [w, d, h], style = 'ctx') {
  const f = FILL[style];
  const P = (a, b, c) => [x + a * w, y + b * d, z + c * h];
  return [
    { pts: [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)], fill: f[0] }, // top
    { pts: [P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1)], fill: f[1] }, // +x face
    { pts: [P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)], fill: f[2] }, // +y face
  ];
}

/** Points of a circle of radius r around `axis` ('x' | 'y' | 'z') at centre c. */
function ring(axis, [cx, cy, cz], r, n = 40) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const a = r * Math.cos(t), b = r * Math.sin(t);
    out.push(axis === 'x' ? [cx, cy + a, cz + b] : axis === 'y' ? [cx + a, cy, cz + b] : [cx + a, cy + b, cz]);
  }
  return out;
}

/**
 * Cylinder (or cone, if r2 differs) along an axis, from centre c over length len.
 * Drawn as back cap, side quads, front cap; the scene sort handles overlaps.
 */
export function cyl(axis, c, len, r, style = 'ctx', r2 = r, n = 40) {
  const f = FILL[style];
  const end = axis === 'x' ? [c[0] + len, c[1], c[2]] : axis === 'y' ? [c[0], c[1] + len, c[2]] : [c[0], c[1], c[2] + len];
  const a = ring(axis, c, r, n), b = ring(axis, end, r2, n);
  const polys = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const pts = [a[i], a[j], b[j], b[i]];
    // light from the top: shade by how much the quad faces up
    const up = (a[i][2] + a[j][2]) / 2 - c[2];
    polys.push({ pts, fill: up > 0 ? f[0] : f[1], stroke: 'none', seam: true });
  }
  // the cap nearer the viewer is the one at the larger coordinate
  polys.push({ pts: a, fill: f[2], cap: true });
  polys.push({ pts: b, fill: f[2], cap: true, front: true });
  return polys;
}

/** A disc with a hole look: thin cylinder plus a darker hub. */
export function disc(axis, c, r, t, style = 'part', hub = 0.25) {
  const off = (v) => (axis === 'x' ? [c[0] + v, c[1], c[2]] : axis === 'y' ? [c[0], c[1] + v, c[2]] : [c[0], c[1], c[2] + v]);
  return [...cyl(axis, c, t, r, style), ...cyl(axis, off(t), t * 0.6, r * hub, 'dark')];
}

/** A straight line in 3D (belts, chains, wires, shafts drawn thin). */
export function line(a, b, { stroke = 'var(--sx-ink)', width = 1.4, dash } = {}) {
  return [{ line: [a, b], stroke, width, dash }];
}

/** Render solids to an SVG string. labels: [{ at:[x,y,z], text, dx, dy }]. */
export function render(parts, { labels = [], title = '', note = 'NOT TO SCALE', pad = 30 } = {}) {
  const polys = parts.flat(Infinity);
  // Sort back to front. Caps sit just in front of or behind their side quads.
  const key = (p) => (p.line ? depth(p.line) + 0.01 : depth(p.pts) + (p.cap ? (p.front ? 0.02 : -0.02) : 0));
  polys.sort((a, b) => key(a) - key(b));

  const all = polys.flatMap((p) => (p.line ?? p.pts).map(project));
  labels.forEach((l) => all.push(project(l.at)));
  let minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
  let minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
  const span = Math.max(maxX - minX, (maxY - minY) * 1.6);
  const k = 440 / span; // scale to roughly 520px wide
  const W = 640, H = Math.max(300, Math.round((maxY - minY) * k + pad * 2 + 70));
  const ox = (W - (maxX - minX) * k) / 2 - minX * k;
  const oy = (H - (maxY - minY) * k) / 2 - minY * k + 6;
  const P = (pt) => {
    const [x, y] = project(pt);
    return [+(x * k + ox).toFixed(1), +(y * k + oy).toFixed(1)];
  };

  const body = polys.map((p) => {
    if (p.line) {
      const [[x1, y1], [x2, y2]] = p.line.map(P);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${p.stroke}" stroke-width="${p.width}"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''} stroke-linecap="round"/>`;
    }
    const d = p.pts.map(P).map(([x, y]) => `${x},${y}`).join(' ');
    // side quads of cylinders get a hairline in their own colour to hide seams
    const stroke = p.seam ? `stroke="${p.fill}" stroke-width="0.6"` : 'stroke="var(--sx-ink)" stroke-width="1" stroke-linejoin="round"';
    return `<polygon points="${d}" fill="${p.fill}" ${stroke}/>`;
  }).join('');

  const tags = labels.map((l) => {
    const [x, y] = P(l.at);
    const tx = x + (l.dx ?? 40); let ty = y + (l.dy ?? -40);
    const w = l.text.length * 6.6 + 16;
    const left = (l.dx ?? 40) < 0;
    const bx = Math.min(Math.max(left ? tx - w : tx, 16), W - w - 16);
    ty = Math.min(Math.max(ty, 24), H - 40);
    return `<g class="sx-tag"><line x1="${x}" y1="${y}" x2="${Math.min(Math.max(tx, bx), bx + w)}" y2="${ty}" stroke="var(--sx-ink)" stroke-width="0.8"/>` +
      `<circle cx="${x}" cy="${y}" r="2.2" fill="var(--sx-ink)"/>` +
      `<rect x="${bx}" y="${ty - 10}" width="${w}" height="20" fill="var(--sx-paper)" stroke="var(--sx-ink)" stroke-width="0.8"/>` +
      `<text x="${bx + 8}" y="${ty + 4}">${esc(l.text)}</text></g>`;
  }).join('');

  const m = 10, c = 12; // crop marks
  const corners = [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]
    .map(([x, y, sx, sy]) => `<path d="M${x} ${y + sy * c}V${y}H${x + sx * c}" fill="none" stroke="var(--sx-ink)" stroke-width="1.2"/>`).join('');

  return `<svg class="schematic" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)} schematic" xmlns="http://www.w3.org/2000/svg">` +
    `<rect width="${W}" height="${H}" fill="var(--sx-paper)"/>${grid(W, H)}${corners}${body}${tags}` +
    `<text class="sx-sheet" x="${m + 8}" y="${H - m - 8}">${esc(`PLAN SHEET · ${title} · ${note}`.toUpperCase())}</text></svg>`;
}

function grid(W, H) {
  // faint isometric guide lines, like drafting paper
  let s = '';
  for (let i = -H; i < W + H; i += 28) {
    s += `<line x1="${i}" y1="0" x2="${i + H * 1.732}" y2="${H}"/><line x1="${i}" y1="0" x2="${i - H * 1.732}" y2="${H}"/>`;
  }
  return `<g stroke="var(--sx-grid)" stroke-width="0.5">${s}</g>`;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
