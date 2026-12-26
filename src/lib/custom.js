// Your designs: part versions a team describes themselves.
//
// They are kept only in this browser (localStorage). Nothing is uploaded, so a
// team can describe a design they don't want to publish. Export/import a JSON
// file to share them inside the team.
//
// A design has the same shape as a catalog version, so the rules engine and
// the fix planner treat it like any other version:
//   { part, name, summary, specs: { key: { value, unit } },
//     provides: [{ capability }], requires: [{ capability, reason? }],
//     conflicts: [{ capability, reason? }], custom: true }

const KEY = 'build-a-baja:custom:v1';

export function loadCustom() {
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' && data.versions ? data : { versions: {} };
  } catch {
    return { versions: {} };
  }
}

export function saveCustom(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
}

export const newCustomId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const isCustom = (id) => typeof id === 'string' && id.startsWith('custom-');

/** Catalog plus the user's designs. Returns a new object; the original is untouched. */
export function withCustom(catalog, custom = loadCustom()) {
  const versions = { ...catalog.versions };
  for (const [id, v] of Object.entries(custom.versions ?? {})) {
    if (isCustom(id) && catalog.parts[v.part]) versions[id] = clean(v);
  }
  return { ...catalog, versions };
}

/** Keep only well-formed fields, so a hand-edited or imported file can't break the pages. */
export function clean(v) {
  const caps = (xs) => (Array.isArray(xs) ? xs : [])
    .filter((x) => x && typeof x.capability === 'string')
    .map((x) => ({ capability: x.capability, ...(x.reason ? { reason: String(x.reason) } : {}) }));
  const specs = {};
  for (const [k, s] of Object.entries(v.specs ?? {})) {
    if (!s || s.value === '' || s.value === undefined || s.value === null) continue;
    specs[k] = { value: s.value, ...(s.unit ? { unit: s.unit } : {}) };
  }
  return {
    part: String(v.part),
    name: String(v.name || 'Untitled design').slice(0, 120),
    summary: String(v.summary ?? '').slice(0, 4000),
    version_type: 'custom',
    custom: true,
    specs,
    provides: caps(v.provides),
    requires: caps(v.requires),
    conflicts: caps(v.conflicts),
    updated: v.updated ?? null,
  };
}

/** Parse an exported file. Returns the designs in it, with fresh ids if they clash. */
export function parseImport(text, catalog) {
  const data = JSON.parse(text);
  const list = Object.values(data?.versions ?? {});
  const out = {};
  for (const v of list) {
    if (!v || !catalog.parts[v.part]) continue;
    out[newCustomId()] = clean(v);
  }
  return out;
}
