// Feedback on one of the user's own designs, given the rest of their build.
//
// Answers, in plain words:
//   - what the design needs that the build doesn't give it (and which parts would)
//   - what it clashes with
//   - what other parts need from it that it doesn't provide
//   - the numbers: for each numeric check it takes part in, the value it gives
//     and the range of its own spec that would pass with the other parts
//   - what else in the build would have to change, keeping the design as is

import { checkBuild, specValue } from './configurator.js';
import { makePlanner } from './fixplan.js';
import { makeLater } from './buildstate.js';

const fmt = (n) => (Math.round(n * 100) / 100).toString();

/** Spec fields of a part, with whether each one is a range ({min, max}) in the catalog. */
export function specFieldsFor(catalog, part) {
  const fields = catalog.parts[part]?.spec_fields ?? [];
  const isRange = (key) => Object.values(catalog.versions).some((v) =>
    v.part === part && v.specs?.[key]?.value && typeof v.specs[key].value === 'object' && 'max' in v.specs[key].value);
  const numericTerms = new Set(Object.values(catalog.checks ?? {})
    .filter((c) => c.kind === 'numeric').flatMap((c) => c.product_of ?? [])
    .filter((t) => t.startsWith(part + '.')).map((t) => t.split('.')[1]));
  return fields.map((f) => ({ ...f, range: isRange(f.key), usedInMath: numericTerms.has(f.key) }));
}

/** Capabilities that catalogued versions of this part provide / require / conflict with. */
export function usualCapabilities(catalog, part) {
  const out = { provides: new Set(), requires: new Set(), conflicts: new Set() };
  for (const v of Object.values(catalog.versions)) {
    if (v.part !== part || v.custom) continue;
    for (const k of ['provides', 'requires', 'conflicts']) {
      for (const r of v[k] ?? []) for (const c of r.anyOf ?? [r.capability]) out[k].add(c);
    }
  }
  return out;
}

/**
 * @param catalog  catalog that already includes the design (withCustom)
 * @param picks    the user's build (the design is put in place of whatever is picked for its part)
 * @returns { items: [{ level: 'bad'|'warn'|'ok'|'info', title, detail?, fixes?: [] }], steps, testPicks }
 */
export function designFeedback(catalog, picks, id, order = []) {
  const { versions, parts, capabilities } = catalog;
  const v = versions[id];
  const part = v.part;
  const capLabel = (c) => capabilities[c]?.label ?? c;
  const partName = (p) => parts[p]?.name ?? p;
  const vName = (x) => versions[x]?.name ?? x;
  const planner = makePlanner(catalog);
  const usual = usualCapabilities(catalog, part);
  const test = { ...picks, [part]: id };
  const r = checkBuild(test, catalog);
  const items = [];
  const byPartAll = groupByPart(versions);

  // Providers of any of these capabilities, grouped by part, best known first.
  const providersOf = (caps) => {
    const byPart = {};
    for (const [w, x] of Object.entries(versions)) {
      if (x.part === part || x.custom || planner.deadEnd(w)) continue;
      if ((x.provides ?? []).some((p) => caps.includes(p.capability))) (byPart[x.part] ??= []).push(w);
    }
    return byPart;
  };
  const pickList = (byPart) => Object.entries(byPart).map(([p, ws]) =>
    `${test[p] ? 'Change' : 'Choose'} ${partName(p)}${test[p] ? ` (now ${vName(test[p])})` : ''} to ${ws.slice(0, 3).map(vName).join(' or ')}${ws.length > 3 ? ` (or ${ws.length - 3} more)` : ''}.`);

  // 0. Can the design ever be completed?
  const dead = planner.deadEnd(id) && planner.explainDeadEnd(id);
  if (dead) items.push({ level: 'bad', title: 'This design can’t be completed with today’s catalog.', detail: dead,
    fixes: ['Untick the need that nothing provides, if your design can work without it.'] });

  // 1. What the design needs and doesn't get.
  for (const u of r.unmet.filter((u) => u.version === id)) {
    const byPart = providersOf(u.needs);
    items.push({
      level: 'bad',
      title: `Your design needs ${u.needsLabel}, and nothing in your build provides it.`,
      fixes: Object.keys(byPart).length
        ? [...pickList(byPart), 'Or untick it under “Needs from other parts” if your design doesn’t really need it.']
        : ['No catalogued part provides this yet. Untick it if your design can do without it.'],
    });
  }

  // 2. Clashes.
  for (const c of r.conflicts) {
    if (c.version === id) {
      const others = c.with.filter((w) => w !== id);
      items.push({ level: 'bad', title: `Your design can’t be used with ${others.map((w) => `${vName(w)} (${partName(versions[w].part)})`).join(', ')}.`,
        detail: `You marked it as not working with ${capLabel(c.capability)}, and ${others.length > 1 ? 'those provide' : 'that provides'} it.`,
        fixes: [...others.map((w) => {
          const alts = byPartAll[versions[w].part]
            .filter((x) => x !== w && !versions[x].custom && !(versions[x].provides ?? []).some((p) => p.capability === c.capability) && !planner.deadEnd(x));
          return alts.length ? `Change ${partName(versions[w].part)} to ${alts.slice(0, 3).map(vName).join(' or ')}.` : `Every catalogued ${partName(versions[w].part)} provides ${capLabel(c.capability)}, so your design needs to work with it.`;
        }), `Or untick ${capLabel(c.capability)} under “Doesn’t work with” if your design copes with it.`] });
    } else if (c.with.includes(id)) {
      items.push({ level: 'bad', title: `${vName(c.version)} (${partName(versions[c.version].part)}) can’t be used with ${capLabel(c.capability)}, which your design provides.`,
        detail: c.reason, fixes: [`Untick ${capLabel(c.capability)} under “Provides” if your design doesn’t actually do that.`, `Or change ${partName(versions[c.version].part)}.`] });
    }
  }

  // 3. What other parts need from a part like this, and the design doesn't give.
  const before = picks[part] && picks[part] !== id ? new Set((versions[picks[part]]?.provides ?? []).map((p) => p.capability)) : new Set();
  for (const u of r.unmet.filter((u) => u.version !== id)) {
    if (!u.needs.some((c) => usual.provides.has(c) || before.has(c))) continue;
    const other = versions[u.version].part;
    const alts = byPartAll[other]
      .filter((x) => x !== u.version && !versions[x].custom && !planner.deadEnd(x)
        && !checkBuild({ ...test, [other]: x }, catalog).unmet.some((m) => m.version === x));
    items.push({
      level: 'bad',
      title: `${vName(u.version)} (${partName(other)}) needs ${u.needsLabel}. Parts like yours usually provide it, but your design doesn’t.`,
      detail: u.reason,
      fixes: [`If your design does provide it, tick ${u.needsLabel} under “Provides”.`,
        alts.length ? `Or change ${partName(other)} to ${alts.slice(0, 3).map(vName).join(' or ')}, which work without it.` : `Every catalogued ${partName(other)} needs this, so your design has to provide it.`],
    });
  }
  for (const k of r.checks.filter((k) => k.status === 'fail' && catalog.checks[k.id]?.kind === 'build_requires')) {
    const cap = catalog.checks[k.id].capability;
    if (!(usual.provides.has(cap) || before.has(cap))) continue;
    items.push({ level: 'bad', title: `The car needs ${capLabel(cap)}, and your design is the part that usually provides it.`, detail: k.message,
      fixes: [`If your design does this, tick ${capLabel(cap)} under “Provides”. Otherwise another part has to.`] });
  }

  // 4. The numbers.
  for (const [cid, c] of Object.entries(catalog.checks ?? {})) {
    if (c.kind !== 'numeric') continue;
    const terms = c.product_of ?? [];
    const mine = terms.filter((t) => t.startsWith(part + '.'));
    if (!mine.length) continue;
    const label = (t) => {
      const [p, key, bound] = t.split('.');
      const f = parts[p]?.spec_fields?.find((x) => x.key === key);
      return `${p === part ? 'your ' : `${partName(p)} `}${(f?.label ?? key).replace(/ \(.*\)$/, '').toLowerCase()}${bound ? ` (${bound})` : ''}`;
    };
    const vals = terms.map((t) => specValue(t, test, versions));
    const { min, max } = c.target.value;
    const unit = c.target.unit ?? '';
    const missingMine = mine.filter((t) => specValue(t, test, versions) === undefined);
    if (missingMine.length) {
      items.push({ level: 'info', title: `Enter ${missingMine.map(label).join(' and ')} to check ${c.label.toLowerCase()}.`,
        detail: `${c.label} = ${terms.map(label).join(' × ')}, and should be ${min}–${max}${unit}.` });
      continue;
    }
    const missingOther = terms.filter((t, i) => !t.startsWith(part + '.') && vals[i] === undefined);
    if (missingOther.length) {
      items.push({ level: 'info', title: `Pick a ${missingOther.map((t) => partName(t.split('.')[0])).join(' and ')} with a known ${missingOther.map((t) => label(t).replace(/^\S+ /, '')).join(', ')} to check ${c.label.toLowerCase()}.` });
      continue;
    }
    const value = vals.reduce((a, b) => a * b, 1);
    const ok = value >= min && value <= max;
    const othersProduct = vals.reduce((a, b, i) => (terms[i].startsWith(part + '.') ? a : a * b), 1);
    const math = `${terms.map((t, i) => `${fmt(vals[i])} (${label(t)})`).join(' × ')} = ${fmt(value)}${unit}. Target ${min}–${max}${unit}.`;
    const fixes = [];
    if (!ok && mine.length === 1) {
      const lo = min / othersProduct, hi = max / othersProduct;
      fixes.push(`With your other parts, ${label(mine[0])} should be between ${fmt(lo)} and ${fmt(hi)}.`);
      const other = terms.find((t) => !t.startsWith(part + '.'));
      const myVal = vals[terms.indexOf(mine[0])];
      const rest = othersProduct / vals[terms.indexOf(other)];
      if (other) fixes.push(`Or keep your design and use ${label(other)} between ${fmt(min / (myVal * rest))} and ${fmt(max / (myVal * rest))}.`);
    }
    items.push({ level: ok ? 'ok' : (c.severity === 'error' ? 'bad' : 'warn'), title: `${c.label}: ${fmt(value)}${unit} ${ok ? 'is inside' : 'is outside'} the target.`,
      detail: `${math}${c.guess || c.target.est ? ' (The target range is an estimate, not from a source yet.)' : ''}`, fixes });
  }

  // 5. Everything else that would have to change, keeping the design.
  const later = makeLater(catalog, test, order);
  const { steps, found } = planner.plan(test, (a, b) => (a === part ? false : b === part ? true : later(a, b)), { pinned: new Set([part]) });
  if (!items.some((i) => i.level === 'bad' || i.level === 'warn')) {
    items.unshift({ level: 'ok', title: Object.keys(picks).length > 1
      ? 'Your design fits with everything in your build.'
      : 'No problems found. Pick parts in Build a car to check it against a whole car.' });
  }
  return { items, steps: found ? steps : [], found, testPicks: test };
}

function groupByPart(versions) {
  const out = {};
  for (const [id, v] of Object.entries(versions)) (out[v.part] ??= []).push(id);
  return out;
}
