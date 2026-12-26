// Build a car: work out, step by step, what the user has to change.
//
// checkBuild() says what is wrong. This file says how to fix it:
//   "Change Rear brake setup to X. Then choose Y for Reverse alarm."
// It tries small sets of changes (fewest first) and keeps the parts the user
// settled first, changing the part chosen later when it has a choice.
// It also spots dead ends: versions that can never be completed with what is
// in the catalog today (for example an eCVT, because no CVT controller is
// catalogued yet), so it never suggests them.

import { checkBuild } from './configurator.js';

const MAX_CHANGES = 6;
const BUDGET = 4000; // build checks per plan, so the page stays fast

export function makePlanner(catalog) {
  const { versions, parts, capabilities } = catalog;
  const capLabel = (c) => capabilities[c]?.label ?? c;
  const partName = (p) => parts[p]?.name ?? p;
  const vName = (v) => versions[v]?.name ?? v;
  // "an electronically controlled CVT", "a CVT controller"
  const aNeed = (label) => { const l = /^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label; return `${/^[aeiou]/i.test(l) ? 'an' : 'a'} ${l}`; };

  const byPart = {};
  const providers = {};
  for (const [vid, v] of Object.entries(versions)) {
    (byPart[v.part] ??= []).push(vid);
    for (const p of v.provides ?? []) (providers[p.capability] ??= []).push(vid);
  }

  // Dead ends: a version is a dead end if one of its needs has no provider
  // (on another part) that can itself be completed. Returns the chain that
  // explains why, or null if it can be completed.
  const memo = {};
  function deadEnd(vid, seen = new Set()) {
    if (vid in memo) return memo[vid];
    if (seen.has(vid)) return null; // a loop: assume fine
    seen.add(vid);
    const v = versions[vid];
    let why = null;
    for (const r of v.requires ?? []) {
      const caps = r.anyOf ?? [r.capability];
      const cands = caps.flatMap((c) => providers[c] ?? []).filter((w) => versions[w].part !== v.part);
      if (cands.length === 0) { why = [{ version: vid, needs: caps.map(capLabel).join(' or '), none: true }]; break; }
      const sub = cands.map((w) => deadEnd(w, seen));
      if (sub.every(Boolean)) { why = [{ version: vid, needs: caps.map(capLabel).join(' or '), via: cands[0] }, ...sub[0]]; break; }
    }
    seen.delete(vid);
    memo[vid] = why;
    return why;
  }

  /** "X needs A, which only Y provides. Y needs B, and no catalogued part provides that yet." */
  function explainDeadEnd(vid) {
    const chain = deadEnd(vid);
    if (!chain) return '';
    return chain.map((s, i) => {
      const who = i === 0 ? vName(s.version) : 'That';
      if (s.none) return `${who} needs ${aNeed(s.needs)}, and no catalogued part provides one yet.`;
      return `${who} needs ${aNeed(s.needs)}, which only ${vName(s.via)} (${partName(versions[s.via].part)}) gives you.`;
    }).join(' ');
  }

  function problems(picks) {
    const r = checkBuild(picks, catalog);
    return [
      ...r.conflicts.map((c) => ({ kind: 'conflict', ...c, part: versions[c.version].part, withParts: c.with.map((w) => versions[w].part) })),
      ...r.unmet.map((u) => ({ kind: 'unmet', ...u, part: versions[u.version].part })),
    ];
  }

  /**
   * @param picks  { partId: versionId }
   * @param later  (a, b) => true if part a should change rather than part b
 * @param pinned parts the plan must not change (e.g. the user's own design)
   * @returns { steps: [{ part, from, to, choose, reason, keepWhy, alternatives }], found }
   */
  function plan(picks, later, { pinned = new Set() } = {}) {
    const start = problems(picks);
    if (start.length === 0) return { steps: [], found: true };
    let budget = BUDGET;

    const movesFor = (p, cur, changed) => {
      const moves = [];
      // cost 1 to change the part chosen later, 2 to change one the user settled first
      const swap = (part, reason, others, cost) => {
        if (changed.has(part) || pinned.has(part)) return;
        for (const w of byPart[part] ?? []) if (w !== cur[part] && !versions[w].custom && !deadEnd(w)) moves.push({ part, to: w, reason, others, cost });
      };
      if (p.kind === 'unmet') {
        const reason = `${p.versionName} (${partName(p.part)}) needs ${p.needsLabel}.`;
        const reasonSelf = `${p.versionName} needs ${p.needsLabel}.`;
        const prov = [...new Set(p.needs.flatMap((c) => providers[c] ?? []))].filter((w) => versions[w].part !== p.part && !versions[w].custom && !deadEnd(w));
        const provMoves = prov.filter((w) => !changed.has(versions[w].part) && !pinned.has(versions[w].part))
          .map((w) => ({ part: versions[w].part, to: w, reason, others: [p.part], cost: later(versions[w].part, p.part) ? 1 : 2 }));
        const provLater = provMoves.some((m) => m.cost === 1);
        const provParts = [...new Set(prov.map((w) => versions[w].part))];
        if (provLater) { moves.push(...provMoves); swap(p.part, reasonSelf, provParts, 2); }
        else { swap(p.part, reasonSelf, provParts, 1); moves.push(...provMoves); }
      } else {
        const sides = [p.part, ...p.withParts];
        sides.sort((a, b) => (later(a, b) ? -1 : later(b, a) ? 1 : 0));
        sides.forEach((s, i) => {
          const other = sides.filter((x) => x !== s).map((x) => `${vName(cur[x])} (${partName(x)})`).join(', ');
          swap(s, `${vName(cur[s])} can't be used with ${other}.`, sides.filter((x) => x !== s), i === 0 ? 1 : 2);
        });
      }
      return moves;
    };

    // cheapest plan first: try every plan costing 1, then 2, and so on
    function dfs(cur, left, changed, steps) {
      if (--budget < 0) return null;
      const probs = problems(cur);
      if (probs.length === 0) return steps;
      if (left <= 0 || steps.length >= MAX_CHANGES) return null;
      for (const m of movesFor(probs[0], cur, changed)) {
        if (m.cost > left) continue;
        const next = { ...cur, [m.part]: m.to };
        const got = dfs(next, left - m.cost, new Set([...changed, m.part]), [...steps, { ...m, from: cur[m.part] }]);
        if (got) return got;
      }
      return null;
    }

    let steps = null;
    for (let c = 1; c <= 2 * MAX_CHANGES && !steps && budget > 0; c++) steps = dfs({ ...picks }, c, new Set(), []);
    if (!steps) return { steps: [], found: false };

    // Final build, then the other versions that would also work at each step.
    const final = { ...picks };
    for (const s of steps) final[s.part] = s.to;
    for (const s of steps) {
      s.choose = !picks[s.part];
      s.alternatives = (byPart[s.part] ?? []).filter((w) => w !== s.to && w !== picks[s.part] && !versions[w].custom && !deadEnd(w)
        && problems({ ...final, [s.part]: w }).length === 0);
      if (!s.choose) {
        s.keepWhy = whyNotKeep(picks, s.part);
        if (s.keepWhy && s.keepWhy.startsWith(vName(picks[s.part]))) { s.reason = s.keepWhy; s.keepWhy = ''; }
        const kept = (s.others ?? []).filter((o) => picks[o] && later(s.part, o) === false && later(o, s.part));
        if (!s.keepWhy && kept.length) {
          s.keepWhy = `Changing ${kept.map(partName).join(' and ')} instead would take more changes elsewhere.`;
        }
      }
    }
    return { steps, found: true };
  }

  // Why the user's current pick for this part can't stay.
  function whyNotKeep(picks, part) {
    const vid = picks[part];
    const dead = explainDeadEnd(vid);
    if (dead) return dead;
    for (const p of problems(picks)) {
      if (p.kind === 'unmet' && p.part === part) {
        const prov = [...new Set(p.needs.flatMap((c) => providers[c] ?? []))].filter((w) => versions[w].part !== part);
        if (prov.length && prov.every((w) => deadEnd(w))) {
          return `${vName(vid)} needs ${aNeed(p.needsLabel)}, which only ${vName(prov[0])} gives you. ${explainDeadEnd(prov[0]).replace(vName(prov[0]), 'That')}`;
        }
      }
    }
    return '';
  }

  return { plan, deadEnd, explainDeadEnd, problems };
}
