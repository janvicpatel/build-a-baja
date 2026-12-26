// Turns a fix plan (fixplan.js) into what the Build a car pages show:
// a numbered list of steps, and a note under each dropdown that has to change.

import { makePlanner } from './fixplan.js';
import { makeLater, partProblems } from './buildstate.js';
import { checkBuild } from './configurator.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const planners = new WeakMap();
const plannerFor = (catalog) => { if (!planners.has(catalog)) planners.set(catalog, makePlanner(catalog)); return planners.get(catalog); };

/**
 * @returns { found, steps, notes: { partId: html }, problemParts: Set }
 *   notes: what to show under that part's dropdown
 */
export function fixFor(catalog, picks, order = []) {
  const planner = plannerFor(catalog);
  const later = makeLater(catalog, picks, order);
  // never suggest swapping out the user's own design: change the other parts around it
  const pinned = new Set(Object.entries(picks).filter(([, vid]) => catalog.versions[vid]?.custom).map(([pid]) => pid));
  const { steps, found } = planner.plan(picks, (a, b) => (pinned.has(a) ? false : pinned.has(b) ? true : later(a, b)), { pinned });
  const v = (id) => catalog.versions[id]?.name ?? id;
  const notes = {};
  if (found) {
    steps.forEach((s, i) => {
      const num = steps.length > 1 ? `Step ${i + 1} of ${steps.length}: ` : '';
      const alt = s.alternatives.length ? ` (or ${s.alternatives.map((a) => `<b>${esc(v(a))}</b>`).join(' or ')})` : '';
      notes[s.part] = `<div class="fix-do">⚠ ${num}${s.choose ? 'Choose' : 'Change to'} <b>${esc(v(s.to))}</b>${alt}</div>` +
        `<div class="fix-why">${esc(s.reason)}${s.keepWhy ? ' ' + esc(s.keepWhy) : ''}</div>`;
    });
  } else {
    // No plan within the search limit: fall back to plain flags.
    const r = checkBuild(picks, catalog);
    for (const [pid, msgs] of Object.entries(partProblems(r, catalog, picks, order))) {
      notes[pid] = msgs.map((m) => `<div class="fix-do">⚠ ${esc(m)}</div>`).join('');
    }
  }
  return { found, steps, notes, problemParts: new Set(Object.keys(notes)) };
}

/** Numbered steps. `here` is the subteam page we're on (or null on the hub). */
export function stepsHtml(steps, catalog, { here = null, linkFor } = {}) {
  const v = (id) => catalog.versions[id]?.name ?? id;
  const items = steps.map((s) => {
    const part = catalog.parts[s.part];
    const team = part?.primary_subteam;
    const teamName = catalog.subteams[team]?.name ?? team;
    const where = team === here
      ? `<b>${esc(part.name)}</b>`
      : `<a href="${linkFor(team)}">${esc(teamName)}</a> › <b>${esc(part.name)}</b>`;
    const alt = s.alternatives.length ? ` (or ${s.alternatives.map((a) => esc(v(a))).join(' or ')})` : '';
    const what = s.choose ? `choose <b>${esc(v(s.to))}</b>${alt}` : `change <s>${esc(v(s.from))}</s> to <b>${esc(v(s.to))}</b>${alt}`;
    return `<li><div>${where}: ${what}.</div><div class="fix-why">Why: ${esc(s.reason)}${s.keepWhy ? ' ' + esc(s.keepWhy) : ''}</div></li>`;
  });
  return `<ol class="fix-steps">${items.join('')}</ol>`;
}

/** Versions that can't be completed with what's in the catalog today, with the reason. */
export function deadEnds(catalog) {
  const planner = plannerFor(catalog);
  return Object.fromEntries(Object.keys(catalog.versions)
    .filter((id) => planner.deadEnd(id)).map((id) => [id, planner.explainDeadEnd(id)]));
}
