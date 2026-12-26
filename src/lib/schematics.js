// Schematic drawings for part versions, built from the iso kit.
//
// Each scene draws the part (accent colour) in context (grey neighbours), and
// tags it with values from the version's own specs, so the drawing updates when
// the data does. Which scene a version uses is listed in SCENE_BY_VERSION, with
// a per-part fallback.

import { box, cyl, disc, line, render } from './iso.js';

const fmt = (sv) => {
  if (!sv) return null;
  const v = sv.value;
  const unit = sv.unit ? (sv.unit.startsWith(':') ? sv.unit : ` ${sv.unit}`) : '';
  let s;
  if (v && typeof v === 'object' && 'amount' in v) s = `$${v.amount.toLocaleString('en-US')}${v.amount_max ? `–${v.amount_max.toLocaleString('en-US')}` : ''}`;
  else if (v && typeof v === 'object' && 'min' in v) s = `${v.min}–${v.max}${unit}`;
  else s = `${v}${unit}`;
  return sv.est ? `≈ ${s}` : s;
};
const tag = (at, text, dx, dy) => (text ? [{ at, text, dx, dy }] : []);

// ---------------- scenes ----------------

function cvtPair(v, { electronic = false } = {}) {
  const z = 3;
  const solids = [
    box([-4.4, -1.8, 0], [2.6, 3.0, 4.6], 'ctx'), // engine
    cyl('x', [-1.8, 0, z], 1.8, 0.22, 'dark'), // crankshaft
    // primary: fixed sheave, moving sheave, flyweight housing
    cyl('x', [0, 0, z], 0.55, 0.35, 'part', 1.7),
    cyl('x', [0.6, 0, z], 0.55, 1.7, 'part', 0.35),
    cyl('x', [1.15, 0, z], 0.6, 1.15, electronic ? 'dark' : 'part'),
    // secondary
    cyl('x', [0, 5.2, z], 0.55, 0.4, 'part', 2.1),
    cyl('x', [0.6, 5.2, z], 0.55, 2.1, 'part', 0.4),
    cyl('x', [1.15, 5.2, z], 0.5, 0.9, 'dark'),
    cyl('x', [-0.8, 5.2, z], 0.8, 0.22, 'dark'), // jackshaft out
    // belt
    line([0.57, 0, z + 1.2], [0.57, 5.2, z + 1.9], { width: 3 }),
    line([0.57, 0, z - 1.2], [0.57, 5.2, z - 1.9], { width: 3 }),
  ];
  const labels = [
    ...tag([0.6, 0, z + 1.7], fmt(v.specs?.ratio_range), 30, -46),
    ...tag([1.75, 0, z], fmt(v.specs?.weight), 60, -10),
    ...tag([0.6, 5.2, z - 2.1], fmt(v.cost), -40, 34),
  ];
  if (electronic) {
    solids.push(
      box([1.9, -1.2, z + 0.6], [1.2, 1, 1], 'part'), // actuator
      cyl('y', [2.5, -1.2, z + 1.1], -1.2, 0.35, 'dark'), // motor
      box([4.6, 2.2, 0], [1.6, 1.4, 0.7], 'white'), // controller (not catalogued)
      line([3.1, -0.7, z + 1.1], [5.4, 2.9, 0.7], { stroke: 'var(--sx-warn)', dash: '5 4', width: 1.6 }),
    );
    labels.push({ at: [5.4, 2.9, 0.7], text: 'needs controller, sensors, power', dx: -30, dy: 40 });
  }
  return { solids, labels };
}

function gearboxSpur(v) {
  const z = 4;
  const solids = [
    box([-0.5, -1.2, 0], [2.4, 8.6, 0.8], 'ctx'), // case floor
    cyl('x', [-1.6, 0, z], 1.0, 1.4, 'ctx'), // CVT secondary stand-in
    cyl('x', [-0.6, 0, z], 2.2, 0.16, 'dark'), // input shaft
    cyl('x', [-0.3, 2.3, z], 1.9, 0.16, 'dark'), // countershaft
    cyl('x', [-1.2, 5.0, z], 4.6, 0.2, 'dark'), // output shaft
    ...disc('x', [0, 0, z], 0.7, 0.45, 'part', 0.3),
    ...disc('x', [0, 2.3, z], 1.6, 0.45, 'part', 0.2),
    ...disc('x', [0.8, 2.3, z], 0.7, 0.5, 'part', 0.3),
    ...disc('x', [0.8, 5.0, z], 2.0, 0.5, 'part', 0.2),
    ...disc('x', [2.8, 5.0, z], 1.0, 0.12, 'white', 0.3), // brake flange
  ];
  const labels = [
    ...tag([0.8, 5.0, z + 2.0], fmt(v.specs?.reduction), 40, -40),
    ...tag([2.9, 5.0, z - 1.0], 'brake mount on final drive', 50, 30),
    ...tag([1.9, 7.4, 0.6], fmt(v.cost), -30, 40),
  ];
  return { solids, labels };
}

function gearboxChain(v) {
  const solids = [
    box([0, 0, 0], [2.2, 3, 3.2], 'part'), // OEM gearbox
    cyl('x', [-1.4, 1.5, 2.2], 1.4, 1.3, 'ctx'), // CVT secondary stand-in
    ...disc('x', [2.3, 1.5, 1.3], 0.55, 0.3, 'part', 0.35), // small sprocket
    cyl('x', [0.8, 7.2, 1.3], 3.4, 0.2, 'dark'), // output shaft
    ...disc('x', [2.3, 7.2, 1.3], 1.55, 0.3, 'part', 0.2), // big sprocket
    line([2.45, 1.5, 1.85], [2.45, 7.2, 2.85], { width: 2.4, dash: '3 2' }),
    line([2.45, 1.5, 0.75], [2.45, 7.2, -0.25], { width: 2.4, dash: '3 2' }),
    line([2.6, 1.5, 1.3], [3.6, 0.2, 2.6], { stroke: 'var(--sx-warn)', width: 1.4 }),
  ];
  const labels = [
    ...tag([2.3, 7.2, 2.85], fmt(v.specs?.reduction), 40, -34),
    { at: [3.6, 0.2, 2.6], text: 'rotor here = before final drive', dx: -20, dy: -60 },
    ...tag([0, 3, 0.4], fmt(v.cost), -40, 36),
  ];
  return { solids, labels };
}

function cvAxle(v) {
  const z = 1.4;
  const solids = [
    box([-2.6, -1.2, 0], [2, 2.4, 2.6], 'ctx'), // gearbox
    cyl('x', [-0.6, 0, z], 0.6, 0.45, 'dark'),
    cyl('x', [0, 0, z], 0.5, 0.75, 'part'), // inner CV housing
    cyl('x', [0.5, 0, z], 0.9, 0.7, 'part', 0.25), // boot
    cyl('x', [1.4, 0, z], 5.2, 0.2, 'part'), // shaft
    cyl('x', [6.6, 0, z], 0.9, 0.25, 'part', 0.7), // boot
    cyl('x', [7.5, 0, z], 0.5, 0.7, 'part'), // outer CV
    cyl('x', [8.0, 0, z], 0.7, 0.3, 'dark'), // stub
    ...disc('x', [8.7, 0, z], 1.1, 0.35, 'ctx', 0.4), // hub
  ];
  const labels = [
    ...tag([4, 0, z + 0.2], fmt(v.specs?.length ?? v.specs?.plunge), 30, -40),
    ...tag([7.5, 0, z + 0.7], fmt(v.specs?.weight), 30, -40),
    ...tag([0.2, 0, z - 0.75], fmt(v.cost), -40, 40),
  ];
  return { solids, labels };
}

function rearBrake(v, layout) {
  const z = 2.2, wx = 6.4;
  const solids = [
    box([-1.1, -1.1, 0.6], [2.2, 2.2, 2.6], 'ctx'), // gearbox
    cyl('x', [1.1, 0, z], wx - 1.6, 0.18, 'ctx'), // right half shaft
    cyl('x', [-wx + 0.5, 0, z], wx - 1.6, 0.18, 'ctx'), // left half shaft
    cyl('x', [wx - 0.5, 0, z], 1.2, 2.0, 'ctx'), // right wheel
    cyl('x', [-wx - 0.7, 0, z], 1.2, 2.0, 'ctx'), // left wheel
  ];
  const labels = [];
  const rotor = (x, r) => [...disc('x', [x, 0, z], r, 0.14, 'part', 0.35), box([x - 0.25, -0.35, z + r - 0.35], [0.65, 0.7, 0.6], 'dark')];
  const r = Math.min(1.4, (v.specs?.rotor_diameter?.value ?? 160) / 115);
  if (layout === 'outboard') {
    solids.push(rotor(wx - 1.9, r), rotor(-wx + 1.3, r));
    labels.push(...tag([wx - 1.9, 0, z + r], fmt(v.specs?.rotor_diameter) ?? 'rotor at each wheel', 30, -40));
  } else {
    const x = layout === 'right' ? 2.3 : 1.25;
    solids.push(rotor(x, r));
    labels.push(...tag([x, 0, z + r], fmt(v.specs?.rotor_diameter) ?? 'single inboard rotor', 30, -44));
    labels.push(...tag([x + 0.2, 0, z - r], fmt(v.specs?.caliper) ? `caliper: ${fmt(v.specs.caliper)}` : null, 40, 40));
  }
  labels.push(...tag([-wx - 0.1, 0, z - 2.0], fmt(v.cost), -30, 30));
  return { solids, labels };
}

// ---------------- mapping ----------------

const SCENE_BY_VERSION = {
  'cvt-electronic-primary': (v) => cvtPair(v, { electronic: true }),
  'gearbox-ucdavis-2stage-spur': gearboxSpur,
  'gearbox-oem-5speed-chain': gearboxChain,
  'rear-brake-outboard-polaris': (v) => rearBrake(v, 'outboard'),
  'rear-brake-inboard-colorado-2016': (v) => rearBrake(v, 'right'),
};
const SCENE_BY_PART = {
  'primary-cvt': (v) => cvtPair(v),
  gearbox: gearboxSpur,
  'cv-axle': cvAxle,
  'rear-brake': (v) => rearBrake(v, 'inboard'),
};

/** SVG markup for a version's schematic, or null if no scene fits its part. */
export function schematicFor(versionId, version, partId, partName) {
  const scene = SCENE_BY_VERSION[versionId] ?? SCENE_BY_PART[partId];
  if (!scene) return null;
  const { solids, labels } = scene(version);
  return render(solids, { labels, title: partName });
}
