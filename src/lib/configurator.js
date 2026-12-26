// Build-a-Baja configurator rules engine.
//
// Rules are data (see src/data). This file only knows how to read them:
//   - each version lists capabilities it `provides`, `requires` and `conflicts` with
//   - a `requires` entry is { capability } or { anyOf: [capabilities] }
//   - build-level checks (src/data/rules/checks.yaml) are either
//       build_requires: the whole build must provide a capability
//       numeric: the product of some spec values must sit inside a target range
//
// Same idea as the earlier checker prototype: a part that is not picked yet
// shows up as "missing", never as a conflict.

/**
 * @param {Record<string,string>} build  part id -> version id
 * @param {object} catalog  { parts, versions, capabilities, checks } as plain objects keyed by id
 */
export function checkBuild(build, catalog) {
  const { parts, versions, capabilities, checks } = catalog;
  const label = (cap) => capabilities[cap]?.label ?? cap;

  const selected = Object.entries(build)
    .filter(([, v]) => v)
    .map(([part, id]) => ({ part, id, version: versions[id] }))
    .filter((s) => s.version);

  // Who provides what in this build.
  const providedBy = new Map();
  for (const s of selected) {
    for (const p of s.version.provides ?? []) {
      if (!providedBy.has(p.capability)) providedBy.set(p.capability, []);
      providedBy.get(p.capability).push(s.id);
    }
  }
  const has = (cap) => providedBy.has(cap);

  // A part with no catalogued versions yet can't be chosen, so it isn't "missing".
  const hasVersions = new Set(Object.values(versions).map((v) => v.part));
  const missingParts = Object.entries(parts)
    .filter(([id, p]) => p.required_in_build && !build[id] && hasVersions.has(id))
    .map(([id, p]) => ({ part: id, name: p.name }));

  const unmet = [];
  const conflicts = [];
  for (const s of selected) {
    for (const r of s.version.requires ?? []) {
      const options = r.anyOf ?? [r.capability];
      if (!options.some(has)) {
        unmet.push({
          version: s.id,
          versionName: s.version.name,
          needs: options,
          needsLabel: options.map(label).join(' or '),
          reason: r.reason,
          source: r.source,
          guess: Boolean(r.guess),
        });
      }
    }
    for (const c of s.version.conflicts ?? []) {
      if (has(c.capability)) {
        conflicts.push({
          version: s.id,
          versionName: s.version.name,
          with: providedBy.get(c.capability).filter((v) => v !== s.id),
          withNames: providedBy.get(c.capability).map((v) => versions[v]?.name ?? v),
          capability: c.capability,
          capabilityLabel: label(c.capability),
          reason: c.reason,
          source: c.source,
          guess: Boolean(c.guess),
        });
      }
    }
  }

  const checkResults = Object.entries(checks).map(([id, c]) => {
    const base = { id, label: c.label, severity: c.severity, message: c.message, source: c.source, guess: Boolean(c.guess) };
    if (c.kind === 'build_requires') {
      return { ...base, status: has(c.capability) ? 'pass' : 'fail' };
    }
    if (c.kind === 'numeric') {
      let product = 1;
      for (const term of c.product_of ?? []) {
        const v = specValue(term, build, versions);
        if (v === undefined) return { ...base, status: 'unknown', note: `needs ${term}` };
        product *= v;
      }
      const { min, max } = c.target.value;
      const value = Math.round(product * 100) / 100;
      return { ...base, value, target: { min, max }, status: value >= min && value <= max ? 'pass' : 'fail' };
    }
    return { ...base, status: 'unknown', note: `unknown check kind ${c.kind}` };
  });

  const blocking =
    missingParts.length > 0 ||
    unmet.length > 0 ||
    conflicts.length > 0 ||
    checkResults.some((r) => r.status === 'fail' && r.severity === 'error');

  return { ok: !blocking, missingParts, unmet, conflicts, checks: checkResults };
}

/** "part.specKey[.min|.max]" -> number, or undefined if not available. */
export function specValue(term, build, versions) {
  const [part, key, bound] = term.split('.');
  const version = versions[build[part]];
  const spec = version?.specs?.[key];
  if (!spec) return undefined;
  const v = spec.value;
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object' && bound in v) return v[bound];
  return undefined;
}
