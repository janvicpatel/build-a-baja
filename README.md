# Build-a-Baja

A catalog of Baja SAE part versions, grouped by subteam, plus a configurator that
builds a car and flags what else has to change.

## How it fits together

| Folder | What's in it |
|---|---|
| `src/data/` | **All the catalog content.** One YAML file per subteam, part, version and source. Rules live in `src/data/rules/`. |
| `src/content.config.ts` | The schema: what fields each file must have. A file that breaks it stops the build, so bad data never reaches the site. |
| `src/lib/configurator.js` | The rules engine. It only reads rules from the data; no part names are hard-coded. |
| `src/pages/` | The site pages: catalog home, subteam, part, version detail, and `/build` (the configurator). |
| `public/admin/` | Sveltia CMS, a form editor for the data (see "Editing" below). |
| `scripts/check-data.mjs` | Extra checks across files (every id points at something real). |
| `test/` | Tests for the rules engine, run against the real data. |

## Every value shows where it came from

Each number or claim is either `source: <source id>` (shown as a chip linking to
the source) or `est: true` with a `basis:` explaining the guess (shown as "est.").
Rules (provides / requires / conflicts) need a `source` or `guess: true`.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install        # once, downloads Astro
npm run dev        # opens a live preview at http://localhost:4321
npm test           # rules engine tests
npm run check-data # cross-file checks
npm run build      # full build into dist/, fails on any schema error
```

## Editing the catalog

- **Directly:** edit or add a YAML file under `src/data/` and open a pull request.
- **With the form editor:** go to `/admin` on the site. Edits are saved as pull
  requests (`editorial_workflow`), and people without write access can still propose
  changes (`open_authoring`). Signing in needs a GitHub token or a small sign-in
  service; see the Sveltia CMS docs.

Every pull request runs the checks and build in GitHub Actions, so you can see
whether an edit is valid before you merge it.

## Publishing

`.github/workflows/deploy.yml` publishes the site to GitHub Pages on every push to
`main`. One-time setup: in the repo on GitHub, open **Settings > Pages** and set
**Source** to **GitHub Actions**. The site will be at
https://janvicpatel.github.io/build-a-baja/.
