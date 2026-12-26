// Cross-file checks that Astro's schema can't do on its own:
// every referenced id exists, spec keys match the part, numeric checks point at real specs.
// Usage: node scripts/check-data.mjs   (needs: npm i yaml)
import { readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { parse } from 'yaml';

const root = new URL('../src/data/', import.meta.url).pathname;
const loadDir = (d) => Object.fromEntries(
  readdirSync(join(root, d)).filter((f) => f.endsWith('.yaml'))
    .map((f) => [basename(f, '.yaml'), parse(readFileSync(join(root, d, f), 'utf8'))]));
const loadList = (f) => Object.fromEntries(parse(readFileSync(join(root, f), 'utf8')).map((x) => [x.id, x]));

const subteams = loadDir('subteams'), sources = loadDir('sources'), parts = loadDir('parts'), versions = loadDir('versions');
const caps = loadList('rules/capabilities.yaml'), checks = loadList('rules/checks.yaml');
const errors = [], warnings = [];
const need = (set, id, where) => { if (id && !(id in set)) errors.push(`${where}: unknown id "${id}"`); };

for (const [id, c] of Object.entries(caps)) need(subteams, c.subteam, `capability ${id}`);
for (const [id, p] of Object.entries(parts)) {
  need(subteams, p.primary_subteam, `part ${id}`);
  (p.subteams ?? []).forEach((s) => need(subteams, s, `part ${id}`));
}
const providers = new Set();
for (const [id, v] of Object.entries(versions)) {
  const w = `version ${id}`;
  need(parts, v.part, w);
  v.sources.forEach((s) => need(sources, s, w));
  const keys = new Set((parts[v.part]?.spec_fields ?? []).map((f) => f.key));
  for (const [k, val] of Object.entries(v.specs ?? {})) {
    if (!keys.has(k)) errors.push(`${w}: spec "${k}" is not a spec_field of part ${v.part}`);
    need(sources, val.source, `${w} spec ${k}`);
  }
  // every source id cited anywhere in the version must exist and be listed in `sources`
  const cited = new Set(JSON.stringify(v).match(/"source":"([^"]+)"/g)?.map((m) => m.slice(10, -1)));
  cited.forEach((s) => { need(sources, s, w); if (!v.sources.includes(s)) warnings.push(`${w}: cites ${s} but doesn't list it in sources`); });
  for (const r of v.provides ?? []) { need(caps, r.capability, w); providers.add(r.capability); }
  for (const r of [...(v.requires ?? []), ...(v.conflicts ?? [])])
    (r.anyOf ?? [r.capability]).forEach((c) => need(caps, c, w));
}
for (const [id, c] of Object.entries(checks)) {
  need(caps, c.capability, `check ${id}`);
  for (const term of c.product_of ?? []) {
    const [part, key] = term.split('.');
    need(parts, part, `check ${id}`);
    if (parts[part] && !parts[part].spec_fields.some((f) => f.key === key)) errors.push(`check ${id}: ${part} has no spec ${key}`);
  }
}
for (const id of Object.keys(caps)) if (!providers.has(id)) warnings.push(`capability ${id}: nothing in the catalog provides it yet`);

warnings.forEach((m) => console.log('warn ', m));
errors.forEach((m) => console.log('ERROR', m));
console.log(`${Object.keys(versions).length} versions, ${Object.keys(caps).length} capabilities: ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
