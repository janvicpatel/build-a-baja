// build-a-baja content collections (Astro 5+).
// Every displayed value is a SourcedValue: it either cites a source id or is
// marked est: true with a short basis. The site shows a source chip or "est.".
import { defineCollection, reference, z } from 'astro:content';
import { glob, file } from 'astro/loaders';

const yaml = (dir: string) => glob({ pattern: '**/*.yaml', base: `./src/data/${dir}` });

// ---------- shared building blocks ----------

const sourceRef = reference('sources');

/** A value with provenance. Exactly one of `source` or `est` must be set. */
const sourced = <T extends z.ZodTypeAny>(value: T) =>
  z
    .object({
      value,
      unit: z.string().optional(),
      source: sourceRef.optional(),
      /** Page, table or slide inside the source, e.g. "Table 16". */
      locator: z.string().optional(),
      est: z.literal(true).optional(),
      /** Required when est: why we believe this number. */
      basis: z.string().optional(),
      note: z.string().optional(),
    })
    // Unknown keys usually mean unquoted text was cut at a comma, so fail the build.
    .strict()
    .refine((v) => Boolean(v.source) !== Boolean(v.est), {
      message: 'Give exactly one of `source` or `est: true`',
    })
    .refine((v) => !v.est || Boolean(v.basis), {
      message: 'Estimated values need a `basis`',
    });

const num = sourced(z.number());
const range = sourced(z.object({ min: z.number(), max: z.number() }));
const text = sourced(z.string());

const money = sourced(
  z.object({
    amount: z.number(),
    /** Set when the source gives a range; `amount` is then the low end. */
    amount_max: z.number().optional(),
    currency: z.string().default('USD'),
    year: z.number().int().optional(),
  }),
);

/** A rule statement. Rules are data: the configurator never hard-codes them. */
const ruleEntry = z
  .object({
    capability: reference('capabilities'),
    /** Why this rule exists; shown as a tooltip. */
    reason: z.string().optional(),
    source: sourceRef.optional(),
    /** true = our inference, not stated by a source. Shown as "guess". */
    guess: z.literal(true).optional(),
  })
  .strict()
  .refine((r) => Boolean(r.source) || r.guess === true, {
    message: 'A rule needs a `source` or `guess: true`',
  });

/** `requires` entries may be one capability, or anyOf a list. */
const requirement = z.union([
  ruleEntry,
  z.object({
    anyOf: z.array(reference('capabilities')).min(2),
    reason: z.string().optional(),
    source: sourceRef.optional(),
    guess: z.literal(true).optional(),
  }).refine((r) => Boolean(r.source) || r.guess === true, {
    message: 'A rule needs a `source` or `guess: true`',
  }),
]);

const subteamId = reference('subteams');

// ---------- collections ----------

const subteams = defineCollection({
  loader: yaml('subteams'),
  schema: z.object({
    name: z.string(),
    description: z.string(),
    order: z.number().int(),
  }),
});

const sources = defineCollection({
  loader: yaml('sources'),
  schema: z.object({
    title: z.string(),
    kind: z.enum([
      'team_report', 'team_website', 'capstone_report', 'presentation',
      'rulebook', 'vendor', 'paper', 'forum', 'interview', 'team_member', 'other',
    ]),
    publisher: z.string(), // team, university, company or SAE
    /** Optional only for personal knowledge (kind team_member or interview). */
    url: z.string().url().optional(),
    year: z.number().int().optional(),
    accessed: z.coerce.date(),
    /** People or team credited for the original work. */
    credits: z.array(z.string()).default([]),
    note: z.string().optional(),
  }),
});

const parts = defineCollection({
  loader: yaml('parts'),
  schema: z.object({
    name: z.string(),
    primary_subteam: subteamId,
    /** Other subteams that touch this part (shared ownership). */
    subteams: z.array(subteamId).default([]),
    description: z.string(),
    /** Configurator: must every build pick a version of this part? */
    required_in_build: z.boolean(),
    /** Keys of `specs` that versions of this part should fill, in display order. */
    spec_fields: z.array(
      z.object({ key: z.string(), label: z.string(), unit: z.string().optional() }),
    ),
    diagram: z.string().optional(),
  }),
});

const versions = defineCollection({
  loader: yaml('versions'),
  schema: z.object({
    part: reference('parts'),
    name: z.string(),
    version_type: z.enum([
      'off_the_shelf',        // commercial unit used as bought
      'off_the_shelf_tuned',  // commercial unit, tuned in-house
      'oem_donor',            // pulled from a production ATV/UTV
      'custom_mechanical',
      'custom_electronic',
      'generic_pattern',      // a common design approach, not one team's unit
    ]),
    summary: z.string(),
    /** Keyed specs; keys match the part's spec_fields. */
    specs: z.record(z.string(), z.union([num, range, text])).default({}),
    cost: money.optional(),
    manufacturing: text.optional(),
    materials: z.array(text).default([]),
    teams_used: z.array(
      z.object({ team: z.string(), years: z.coerce.string(), source: sourceRef, note: z.string().optional() }),
    ).default([]),
    pros: z.array(text).default([]),
    cons: z.array(text).default([]),
    provides: z.array(ruleEntry).default([]),
    requires: z.array(requirement).default([]),
    conflicts: z.array(ruleEntry).default([]),
    sources: z.array(sourceRef).min(1),
    diagram: z.string().optional(),
    /** Open questions for the data owner; hidden on the public page. */
    open_questions: z.array(z.string()).default([]),
  }),
});

/** Vocabulary of everything a version can provide, require or conflict with. */
const capabilities = defineCollection({
  loader: file('./src/data/rules/capabilities.yaml'),
  schema: z.object({
    label: z.string(),
    subteam: subteamId,
    description: z.string(),
  }),
});

/** Build-level rules: whole-car requirements and numeric checks across parts. */
const checks = defineCollection({
  loader: file('./src/data/rules/checks.yaml'),
  schema: z.object({
    label: z.string(),
    kind: z.enum(['build_requires', 'numeric']),
    /** build_requires: every build must provide this capability. */
    capability: reference('capabilities').optional(),
    /**
     * numeric: product of the listed spec values, compared with a range.
     * Each term is "<part id>.<spec key>[.min|.max]".
     */
    product_of: z.array(z.string()).optional(),
    target: range.optional(),
    severity: z.enum(['error', 'warning']),
    message: z.string(),
    source: sourceRef.optional(),
    guess: z.literal(true).optional(),
  }),
});

export const collections = { subteams, sources, parts, versions, capabilities, checks };
