import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { checkBuild } from '../src/lib/configurator.js';
import { partProblems, makeLater } from '../src/lib/buildstate.js';
import { makePlanner } from '../src/lib/fixplan.js';
import { withCustom, clean } from '../src/lib/custom.js';
import { designFeedback } from '../src/lib/feedback.js';

// Load the real seed data the same way the site does.
const dir = (d) => join(import.meta.dirname, '../src/data', d);
const loadDir = (d) =>
  Object.fromEntries(readdirSync(dir(d)).filter((f) => f.endsWith('.yaml'))
    .map((f) => [f.replace(/\.yaml$/, ''), parse(readFileSync(join(dir(d), f), 'utf8'))]));
const loadList = (f) =>
  Object.fromEntries(parse(readFileSync(join(dir('rules'), f), 'utf8')).map(({ id, ...rest }) => [id, rest]));

const catalog = {
  subteams: loadDir('subteams'),
  parts: loadDir('parts'),
  versions: loadDir('versions'),
  capabilities: loadList('capabilities.yaml'),
  checks: loadList('checks.yaml'),
};

const good = {
  'primary-cvt': 'cvt-gaged-gx9',
  gearbox: 'gearbox-ucdavis-2stage-spur',
  'cv-axle': 'axle-polaris-ranger-cv',
  'rear-brake': 'rear-brake-inboard-shimano',
  'pedal-box': 'pedal-box-wilwood-340-13831',
  'master-cylinders': 'master-cylinders-tilton-78-625',
  'brake-reservoirs': 'brake-reservoirs-remote-colorado',
  'brake-lines': 'brake-lines-uc-2017',
  'caliper-mounts': 'caliper-mounts-colorado-2021',
  'front-calipers': 'front-calipers-wilwood-ps1',
  'front-rotors': 'front-rotors-polaris-5244314',
  'front-a-arms': 'front-a-arms-utah-2024',
  'rear-arms': 'rear-arms-colorado-2021-linked',
  shocks: 'shocks-fox-float-air',
  knuckles: 'knuckles-colorado-2021-cnc',
  hubs: 'hubs-polaris-oem',
  'ball-joints': 'ball-joints-synergy-uniball',
  'tie-rods': 'tie-rods-osu-2024-tube',
  'steering-rack': 'steering-rack-colorado-2016-fast',
  'steering-column': 'steering-column-polaris-oem',
  'steering-wheel': 'steering-wheel-nrg-quick-release',
  'wheels-tires': 'wheels-tires-carlisle-at489',
  'secondary-cvt': 'secondary-cvt-gaged-gx9',
  'cvt-belt': 'cvt-belt-maker-matched',
  'cvt-cover': 'cvt-cover-steel-band-rule',
  'engine-mount': 'engine-mount-colorado-2016',
  exhaust: 'exhaust-rehlko-oem',
  intake: 'intake-rehlko-oem-air-cleaner',
  'fuel-tank': 'fuel-tank-pyrotect-sfc1000',
  'throttle-linkage': 'throttle-linkage-pull-cable',
  'reverse-mechanism': 'reverse-mechanism-none',
  'roll-cage-primary': 'roll-cage-primary-4130-125x065',
  'roll-cage-secondary': 'roll-cage-secondary-4130-1x035',
  'drivetrain-cradle': 'drivetrain-cradle-nau-2015-rect',
  'skid-plate': 'skid-plate-hdpe',
  'mounting-tabs': 'mounting-tabs-1018-065',
  bumpers: 'bumpers-front-tube',
  'tow-points': 'tow-points-fixed-rear',
  'suspension-pickups': 'suspension-pickups-double-shear',
  battery: 'battery-sealed-lead-acid',
  'brake-light': 'brake-light-grote-54702',
  'kill-switches': 'kill-switches-polaris-4015321',
  'ignition-circuit': 'ignition-circuit-colorado-2021',
  'reverse-alarm': 'reverse-alarm-none',
  'transponder-mount': 'transponder-mount-aluminum-bracket',
  'wiring-harness': 'wiring-harness-deutsch',
  seat: 'seat-kirkey-aluminum',
  firewall: 'firewall-colorado-2021-6061',
  'body-panels': 'body-panels-haircell-abs',
  'belly-pan': 'belly-pan-aluminum',
  'extinguisher-mounts': 'extinguisher-mounts-dv8',
  'harness-mounts': 'harness-mounts-sfi-5pt',
  'head-restraint': 'head-restraint-frame-pad',
  padding: 'padding-sfi-45-2-sheet',
};

test('a complete UC Davis style build has no errors', () => {
  const r = checkBuild(good, catalog);
  assert.deepEqual(r.missingParts, []);
  assert.deepEqual(r.unmet, []);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.ok, true);
});

test('missing parts are reported as missing, not conflicts', () => {
  const r = checkBuild({ 'primary-cvt': 'cvt-gaged-gx9' }, catalog);
  assert.ok(r.missingParts.length >= 1);
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.ok, false);
});

test('inboard brake conflicts with a gearbox whose only mount is before the chain', () => {
  const r = checkBuild({ ...good, gearbox: 'gearbox-oem-5speed-chain' }, catalog);
  assert.ok(r.conflicts.some((c) => c.capability === 'gearbox.brake_mount.intermediate'));
  assert.ok(r.unmet.some((u) => u.needs.includes('gearbox.brake_mount.final_drive')));
  assert.equal(r.ok, false);
});

test('electronic CVT shows its unmet electrical requirements', () => {
  const { 'secondary-cvt': _sec, ...noSecondary } = good;
  const r = checkBuild({ ...noSecondary, 'primary-cvt': 'cvt-electronic-primary' }, catalog);
  const needs = r.unmet.flatMap((u) => u.needs);
  assert.ok(needs.includes('electrical.cvt_controller'));
  assert.ok(needs.includes('cvt.secondary'));
});

test('build_requires check fails without a rear brake', () => {
  const { 'rear-brake': _, ...noBrake } = good;
  const r = checkBuild(noBrake, catalog);
  assert.equal(r.checks.find((c) => c.id === 'build-has-rear-brake').status, 'fail');
});

test('numeric launch ratio check multiplies CVT max ratio by gearbox reduction', () => {
  const r = checkBuild(good, catalog);
  const c = r.checks.find((c) => c.id === 'overall-low-ratio');
  assert.notEqual(c.status, 'unknown');
  assert.equal(typeof c.value, 'number');
});

test('errors go on the part to change next, not the one already chosen', () => {
  const picks = { ...good, gearbox: 'gearbox-oem-5speed-chain' };
  const r = checkBuild(picks, catalog);
  // brake chosen first, gearbox last: the gearbox is the part to change
  const a = partProblems(r, catalog, picks, ['rear-brake', 'gearbox']);
  assert.ok(a.gearbox?.length);
  assert.equal(a['rear-brake'], undefined);
  // gearbox chosen first, brake last: the brake is the part to change
  const b = partProblems(r, catalog, picks, ['gearbox', 'rear-brake']);
  assert.ok(b['rear-brake']?.length);
  assert.ok(!(b.gearbox ?? []).some((m) => /inboard|rear brake/i.test(m)));
});

test('fix plan: a version whose need nobody provides is a dead end and never suggested', () => {
  const cat = withCustom(catalog, { versions: { 'custom-dead': clean({
    part: 'cvt-belt', name: 'Needs a thing nobody makes', requires: [{ capability: 'no.such.capability' }] }) } });
  const P = makePlanner(cat);
  assert.ok(P.deadEnd('custom-dead'));
  assert.match(P.explainDeadEnd('custom-dead'), /no catalogued part provides/);
});

test('fix plan: eCVT belt now has a complete path (Cal Poly eCVT + UCLA controller)', () => {
  const P = makePlanner(catalog);
  assert.equal(P.deadEnd('cvt-belt-gates-19g3450'), null);
  const picks = { ...good, 'cvt-belt': 'cvt-belt-gates-19g3450' };
  const { steps, found } = P.plan(picks, makeLater(catalog, picks, ['cvt-belt']));
  assert.ok(found);
  const final = { ...picks };
  for (const s of steps) final[s.part] = s.to;
  assert.equal(P.problems(final).length, 0);
});

test('fix plan: keeps the part chosen first and lists every follow-on change', () => {
  const P = makePlanner(catalog);
  const picks = { ...good, gearbox: 'gearbox-oem-5speed-chain' };
  for (const order of [['rear-brake', 'gearbox'], ['gearbox', 'rear-brake']]) {
    const { steps, found } = P.plan(picks, makeLater(catalog, picks, order));
    assert.ok(found);
    const final = { ...picks };
    for (const s of steps) final[s.part] = s.to;
    assert.equal(P.problems(final).length, 0);
    if (order[0] === 'gearbox') assert.ok(!steps.some((s) => s.part === 'gearbox'));
  }
});

test('custom design: feedback names missing capabilities and does the gearing math', () => {
  const design = clean({
    part: 'gearbox', name: 'Our secret 2-stage',
    specs: { reduction: { value: 14, unit: ':1' } },
    provides: [{ capability: 'gearbox.output.rear' }], // forgot the brake mount
  });
  const cat = withCustom(catalog, { versions: { 'custom-test': design } });
  const { items, steps } = designFeedback(cat, good, 'custom-test');
  const titles = items.map((i) => i.title).join('\n');
  // the inboard rear brake needs a mount on the final drive, which gearboxes usually provide
  assert.match(titles, /needs Brake mount on final drive\. Parts like yours usually provide it/);
  // 3.9 x 14 = 54.6, outside 30-45, and it says what reduction would fit
  const math = items.find((i) => /Launch/i.test(i.title) || /launch/i.test(i.detail ?? ''));
  assert.ok(math, titles);
  assert.match(math.fixes.join(' '), /between 7\.69 and 11\.54/);
  // the plan never changes the design itself
  assert.ok(!steps.some((s) => s.part === 'gearbox'));
});

test('custom design that matches a good gearbox fits', () => {
  const v = catalog.versions['gearbox-ucdavis-2stage-spur'];
  const cat = withCustom(catalog, { versions: { 'custom-x': clean({ ...v, name: 'Clone' }) } });
  const { items } = designFeedback(cat, good, 'custom-x');
  assert.equal(items.filter((i) => i.level === 'bad' || i.level === 'warn').length, 0, items.map((i) => i.title).join('\n'));
});
