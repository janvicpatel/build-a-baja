import { getCollection } from 'astro:content';

let cached;

/** Load every collection once and index by id. Used by pages at build time. */
export async function loadCatalog() {
  if (cached) return cached;
  const names = ['subteams', 'sources', 'parts', 'versions', 'capabilities', 'checks'];
  const lists = await Promise.all(names.map((c) => getCollection(c)));
  const byId = (list) => Object.fromEntries(list.map((e) => [e.id, e.data]));
  cached = Object.fromEntries(names.map((n, i) => [n, byId(lists[i])]));
  return cached;
}

/** References come back as { collection, id }; flatten them to plain ids. */
export const refId = (r) => (r && typeof r === 'object' ? r.id : r);

/**
 * How well documented a version is: count of values that cite a source,
 * plus a little credit for more sources and teams. Best-documented first.
 */
export function docScore(v) {
  const values = [
    ...Object.values(v.specs ?? {}),
    v.cost, v.manufacturing, ...(v.materials ?? []), ...(v.pros ?? []), ...(v.cons ?? []),
  ].filter(Boolean);
  const sourced = values.filter((x) => x.source).length;
  return sourced + 0.5 * (v.sources?.length ?? 0) + 0.25 * (v.teams_used?.length ?? 0);
}

/** Plain-JSON copy of the catalog for the browser-side configurator. */
export function toClientCatalog(cat) {
  const flatten = (obj) =>
    JSON.parse(JSON.stringify(obj, (k, val) =>
      val && typeof val === 'object' && 'collection' in val && 'id' in val ? val.id : val));
  return flatten({
    subteams: cat.subteams,
    parts: cat.parts,
    versions: cat.versions,
    capabilities: cat.capabilities,
    checks: cat.checks,
    sources: Object.fromEntries(
      Object.entries(cat.sources).map(([id, s]) => [id, { title: s.title, publisher: s.publisher, year: s.year, url: s.url }]),
    ),
  });
}

export function formatValue(sv) {
  if (!sv) return '';
  const v = sv.value;
  const unit = sv.unit ? (sv.unit.startsWith(':') ? sv.unit : ` ${sv.unit}`) : '';
  if (v && typeof v === 'object' && 'amount' in v) {
    const money = (n) => `$${n.toLocaleString('en-US')}`;
    const amt = v.amount_max ? `${money(v.amount)} to ${money(v.amount_max)}` : money(v.amount);
    return `${amt}${v.year ? ` (${v.year})` : ''}`;
  }
  if (v && typeof v === 'object' && 'min' in v) return `${v.min} to ${v.max}${unit}`;
  return `${v}${unit}`;
}

export const versionTypeLabel = {
  off_the_shelf: 'Off the shelf',
  off_the_shelf_tuned: 'Off the shelf, tuned in-house',
  oem_donor: 'OEM donor part',
  custom_mechanical: 'Custom mechanical',
  custom_electronic: 'Custom electronic',
  generic_pattern: 'Common design pattern',
};
