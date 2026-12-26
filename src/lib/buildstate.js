// Build a car: the user's picks, kept in the browser between pages.
// { picks: { partId: versionId }, done: { subteamId: true }, order: [partId, ...] }
// order lists picked parts from first chosen to last chosen.

const KEY = 'build-a-baja:build:v1';
let memory = { picks: {}, done: {}, order: [] };

export function loadBuild() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) memory = { picks: {}, done: {}, order: [], ...JSON.parse(raw) };
  } catch {}
  return memory;
}

export function saveBuild(state) {
  memory = state;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}

export function clearBuild() {
  saveBuild({ picks: {}, done: {}, order: [] });
}

export const SUBTEAM_COLORS = {
  brakes: '#ff7a29',
  drivetrain: '#3e7bfa',
  electrical: '#f2c230',
  'ergo-composites': '#2fa36b',
  frame: '#9a98a3',
  'suspension-steering': '#9b5de5',
};

/** Parts a subteam owns, split into ones you can pick and ones with no versions yet. */
export function subteamParts(catalog, subteam) {
  const withVersions = new Set(Object.values(catalog.versions).map((v) => v.part));
  const own = Object.entries(catalog.parts)
    .filter(([, p]) => p.primary_subteam === subteam)
    .sort(([, a], [, b]) => Number(b.required_in_build) - Number(a.required_in_build) || a.name.localeCompare(b.name));
  return {
    pickable: own.filter(([id]) => withVersions.has(id)),
    empty: own.filter(([id]) => !withVersions.has(id)),
  };
}

/** Is every required, catalogued part of this subteam picked? */
export function subteamComplete(catalog, subteam, picks) {
  return subteamParts(catalog, subteam).pickable.every(([id, p]) => !p.required_in_build || picks[id]);
}

/** Issues from checkBuild() that involve this subteam. */
export function issuesFor(result, catalog, subteam) {
  const partOf = (versionId) => catalog.parts[catalog.versions[versionId]?.part]?.primary_subteam;
  const capTeam = (cap) => catalog.capabilities[cap]?.subteam;
  return {
    unmet: result.unmet.filter((u) => partOf(u.version) === subteam || u.needs.some((c) => capTeam(c) === subteam)),
    conflicts: result.conflicts.filter((c) => partOf(c.version) === subteam || c.with.some((v) => partOf(v) === subteam)),
  };
}

/**
 * Returns later(a, b): true if part a is the one to change rather than part b.
 * A part not chosen yet comes next; then the part chosen more recently
 * (order); otherwise the part later in the build (subteam order, then the
 * order of the dropdowns on the subteam page).
 */
export function makeLater(catalog, picks, order = []) {
  const buildIndex = {};
  const teams = Object.entries(catalog.subteams ?? {}).sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0)).map(([id]) => id);
  for (const t of teams) for (const [pid] of subteamParts(catalog, t).pickable) buildIndex[pid] = Object.keys(buildIndex).length;
  return (a, b) => {
    if (!picks[a] !== !picks[b]) return !picks[a];
    const ia = order.indexOf(a), ib = order.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia > ib;
    return (buildIndex[a] ?? 1e9) > (buildIndex[b] ?? 1e9);
  };
}

/**
 * Which parts need attention, and why. Returns { partId: [message, ...] }.
 *
 * Each problem is shown on the part the user should change next, not on the
 * part they already settled. "Next" means: a part not chosen yet, or else the
 * part chosen most recently (order), or else the part later in the build
 * (subteam order, then the order of the dropdowns on the subteam page).
 * - conflict: flag the later of the two parts
 * - unmet need: flag the parts that could supply it if they come later;
 *   otherwise flag the part that has the need
 * - failed whole-car check: flag the parts that could supply what is missing
 */
export function partProblems(result, catalog, picks, order = []) {
  const out = {};
  const add = (pid, msg) => { if (pid) (out[pid] ??= []).includes(msg) || out[pid].push(msg); };
  const partOfVersion = (vid) => catalog.versions[vid]?.part;
  const partName = (pid) => catalog.parts[pid]?.name ?? pid;
  const capLabel = (c) => catalog.capabilities[c]?.label ?? c;
  const providers = (caps) => {
    const set = new Set();
    for (const v of Object.values(catalog.versions)) {
      if ((v.provides ?? []).some((p) => caps.includes(p.capability))) set.add(v.part);
    }
    return [...set];
  };

  const later = makeLater(catalog, picks, order);
  const chosen = (pid) => `${partName(pid)}: ${catalog.versions[picks[pid]]?.name ?? 'not chosen'}`;
  const list = (xs) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

  for (const c of result.conflicts) {
    const sides = [partOfVersion(c.version), ...c.with.map(partOfVersion)];
    const pick = sides.reduce((x, y) => (later(y, x) ? y : x));
    add(pick, `Clashes with ${list(sides.filter((p) => p !== pick).map(chosen))}. Pick another version.`);
  }
  for (const u of result.unmet) {
    const self = partOfVersion(u.version);
    const prov = providers(u.needs).filter((p) => p !== self);
    const next = prov.filter((p) => later(p, self));
    if (next.length) {
      for (const pid of next) add(pid, `${chosen(self)} needs ${u.needsLabel}. ${picks[pid] ? 'Pick' : 'Choose'} a version that provides it.`);
    } else {
      const have = prov.filter((p) => picks[p]).map(partName);
      add(self, `Needs ${u.needsLabel}${have.length ? `, which your ${list(have)} ${have.length > 1 ? "don't" : "doesn't"} provide` : ''}. Pick another version.`);
    }
  }
  for (const k of result.checks.filter((k) => k.status === 'fail')) {
    const cap = catalog.checks[k.id]?.kind === 'build_requires' && catalog.checks[k.id].capability;
    if (!cap) continue;
    for (const pid of providers([cap])) if (picks[pid]) add(pid, `The car needs ${capLabel(cap)}. Pick a version that provides it.`);
  }
  return out;
}
