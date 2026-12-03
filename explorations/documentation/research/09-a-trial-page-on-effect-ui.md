---
type: Research
title: "A trial page on effect/ui"
description: "A prerendered reference page for one real dual of this repository, built on effect/ui 4.2.0 from a small JSDocApi-shaped model in a scratchpad experiment: it builds, prerenders, hydrates, carries JSON-LD and a Markdown twin; what the repository's checks and laws say of it, what effect/ui lacks for a reference site, and the risk of its churn."
from: explorations/documentation
---

# A trial page on effect/ui

Built and read on 2026-12-03 in the worktree `.claude/worktrees/documentation` (branch `documentation/exploration`,
at `79d29c24`). The Effect checkout is at `07c9262e` (2026-12-03). Paths starting `scratchpad/` are the experiment
`scratchpad/experiments/documentation-site/`, made with `bun run scratch:new documentation-site --template screen`
(the React files of the template deleted). Nothing is committed.

**Short answer: it can live here.** The page built, prerendered to static HTML, hydrated, and switched themes in a
headless browser. The type-check accepts the Elm update. One Effect diagnostic, `missingPipeableSignature`, fires on
every exported effect/ui component, and today's root profile allows no exception; exporting the component inside a
record avoids it. Put in an `apps/docs`, the same code trips 13 of the root laws, almost all fixable by writing the
code the way the laws ask. Two need a decision: a kind ending for the server entry, and whether view helpers must be
`dual`.

## What was built

| File | Lines (`wc -l`) | What it is |
| --- | --- | --- |
| `Reference.model.json` | 146 | Hand-made model of four exports of `@inventory/catalog-contract`: `fileProblemTitle` (the dual, `packages/catalog/contract/src/Staging/values/FileProblem.value.ts:73-78`), `fileProblemTitles`, `FileProblemKind`, `decisionOfRow` |
| `Reference.schema.ts` | 73 | Effect Schema of the model: `description {short, whenToUse, details, gotchas}`, `examples [{title, body, code}]`, `see` with `Resolved`/`Unresolved`, `tags {category, since, stability, deprecated, default}`, `source`, as in Effect's `JSDocApi` (`packages/tools/jsdocs/src/Jsdocs.ts:96-113, 327-404`), plus our `overloads [{form, signature, short, example}]` for the decision on duals |
| `Reference.rules.ts` | 178 | Paths, the table of contents, the Markdown twin, `llms.txt`, the JSON-LD |
| `Highlight.rules.ts` | 51 | A TypeScript tokenizer whose kinds map to theme-token classes |
| `ReferencePage.component.ts` | 233 | The page: `Html.component` with model `{ dark }`, message `ClickedTheme`, `head`, `view` |
| `entry.server.ts` | 38 | One `HttpRouter.route` per API, `prerender` as an Effect of paths |
| `web.main.ts` | 32 | `HtmlHydrate.hydrate` on the prerendered page |
| `vite.config.ts` | 39 | `@tailwindcss/vite`, `HtmlServerVite.plugin`, and our plugin writing `.md` twins and `llms.txt` |
| `index.html`, `site.css` | 12, 3 | The shell (`<!--app-html-->`), and `@import "@inventory/ui/theme.css"` |
| `DocumentationSite.test.ts` | 49 | 4 tests: the update, a `Story` of the page, the model's examples against the real export, the twins |
| `ComponentExport.probe.ts` | 15 | Probe of how a component export escapes the diagnostic |

**effect/ui in the installed package.** `node_modules/effect/package.json` is `"version": "4.2.0"`. Its export map
has 55 keys; the ui ones are `./ui`, `./ui/testing`, `./ui/html`, `./ui/html/testing`, `./ui/kit`, two type-only
entries (`./ui/html/MarkdownContent`, `./ui/html/HtmlServerViteDocument`) and three `null` internals
(`node -e` over the exports). Every module is also reachable by its own path through the wildcard `"./*":
"./dist/*.js"`, so `import * as Html from "effect/ui/html/Html"` and `import * as HtmlServerVite from
"effect/ui/html/HtmlServerVite"` resolve. That is the form `docs/standards/effect-imports.md` requires, and
`bun run beep laws imports` passed over the copy with `apps/docs` (`check-imports OK 2367 files`). Effect's own
examples import from the folder (`import { Html } from "effect/ui/html"`, `examples/ui/counter/src/Counter.ts`), which
the law would refuse.

## Did it build and prerender

Command, from `scratchpad/`: `../node_modules/.bin/vite build --config experiments/documentation-site/vite.config.ts`
(Vite 8.4.1). Client: 255 modules, 176 ms; SSR: 9 modules, 15 ms; wall time 0.716 s. Output in
`experiments/documentation-site/.state/dist` (the config's `root` is the experiment folder; git-ignored, `.gitignore:42`).
Checker's re-run: same 255 and 9 modules, every byte count below identical, 388 ms and 17 ms:

| File | Bytes |
| --- | --- |
| `reference/inventory/catalog-contract/Staging/values/FileProblem/fileProblemTitle.html` | 15,389 |
| `.../FileProblemKind.html`, `.../fileProblemTitles.html`, `reference/inventory/catalog-contract/Import/values/SavedDecisions/decisionOfRow.html` | 6,525, 5,291, 6,423 |
| `.../fileProblemTitle.md` (twin) and the other three twins | 2,050; 691, 352, 441 |
| `llms.txt` | 903 |
| `assets/index-*.js` (the one client bundle) | 293,631 (105.08 kB gzip) |
| `assets/index-*.css` | 14,429 (3.99 kB gzip) |
| two font files | 45,712 and 40,404 |

The prerendered head holds `<html lang="en">`, `<title>`, `<meta name="description">`, `<link rel="canonical">`,
`<link rel="alternate" type="text/markdown">` and one `<script type="application/ld+json">` with a schema.org
`APIReference` (`grep -o '<script[^>]*>'` on the page: the module script, the ld+json, the state JSON). JSON-LD is
built in: `HtmlHead.jsonLd` (`node_modules/effect/dist/ui/html/HtmlHead.d.ts:312`) escapes `<` and prints a canonical
form. It is used at `ReferencePage.component.ts:102`.

**The twin needed our own plugin.** The prerender writes every route to `<path>.html` and fails on any status but 200
and 404 (`packages/effect/src/ui/html/HtmlServerVite.ts:602-615`), so a `.md` route cannot be prerendered; the twins
and `llms.txt` are emitted by a 14-line `generateBundle` plugin in `vite.config.ts`, as the launch page does for
`article.md` (`examples/ui/launch/vite.config.ts:178-201`).

The client bundle is 294 kB for a page whose only behaviour is a theme button: it carries the Markdown parser, Schema
and the renderer. A reference site that needs no client state could skip hydration and ship no script.

## What the browser showed

`vite preview --port 5281`, Playwright at 1400 x 1000. Screenshots: `.scratch/shots/docs-trial-light.png` (full page),
`.scratch/shots/docs-trial-dark.png`.

- `/reference/inventory/catalog-contract/Staging/values/FileProblem/fileProblemTitle`: title "fileProblemTitle ·
  @inventory/catalog-contract". Left, a grey sidebar with the package name, two module names, and four exports in
  JetBrains Mono, "fileProblemTitle" with a grey pill (`aria-current="page"`, 1 on the page). Centre: the module path,
  `fileProblemTitle` as the `h1`, the summary, "rules · stable", then Signature, When to use, Details, Gotchas,
  Overloads (data-last and data-first, each with its signature, one line and its example), Examples, See also (two
  underlined links), and "Source: packages/catalog/contract/src/Staging/values/FileProblem.value.ts:73". Right: "On
  this page" with the seven section links; the seven `section` elements carry ids `signature` ... `see-also`, their
  `h2` headings none (`browser_evaluate`: `section[id]` 7, `h2[id]` 0).
- Code: keywords bold ink, strings and numbers in `--brand` green, capitalised names in `--sidebar-ring` green,
  comments muted italic. `=>` is drawn as a ligature arrow, since JetBrains Mono's ligatures are on (the launch page
  turns them off with `[font-variant-ligatures:none]`, `examples/ui/launch/src/components/Code.ts`). The long import
  line in Examples runs past the box and scrolls.
- Inline code inside prose is a muted chip; "( `problem` and `todo` )" shows a gap before and after the chips.
- Clicked "Dark theme": `<html class="dark">`, the page background read `rgb(9, 9, 11)`, the button now reads "Light
  theme". So hydration adopted the prerendered DOM and the Elm update ran in the browser.
- Console: one error, `favicon.ico` 404. `curl`: the twin `.md` 200 `text/markdown` 2,050 bytes; `llms.txt` 200
  `text/plain` 903 bytes; `decisionOfRow` 200 `text/html`; an unknown path 404.

Not seen: the page with JavaScript off (the HTML is complete without it, by `curl`, but not looked at), keyboard focus.

Phone width (added by the checker, 390 x 844): the three-column grid is fixed at `16rem_minmax(0,1fr)_12rem` and is not
responsive; the computed columns are `256px 0px 192px`, so the content column collapses to nothing and the page
scrolls sideways to 786 px (`.scratch/shots/docs-trial-phone-390-check.png`). An `apps/docs` needs a responsive layout
before it ships.

## The type-check and the Elm update

`bun run scratch:check` (the root profile, `tsrs`, every Effect diagnostic an error):

- First run, on the first draft: 47 errors (counted from the output): 33 `preferEffectArray` or `preferEffectString`,
  5 `missingPipeableSignature`, 3 `schemaSync`, 2 `schemaNumber`, 1 `globalJson`, 1 `anyUnknownInErrorContext` and 2
  TypeScript errors (`Layer.mergeAll` with a spread; a `string` where `HttpRouter` wants `` `/${string}` ``). All but
  one were fixed by writing Effect's way (`effect/Array`, `effect/String`, `dual`, `S.Finite`, `decodeUnknownEffect`,
  `HttpRouter.addAll` with an Effect of routes); two more (`preferTypedSchemaDecoder`, `missingReturnYieldStar`)
  appeared on the way and were fixed.
- **The Elm update type-checks.** `update: ($, message) => $.set(update($.model, message))`
  (`ReferencePage.component.ts:92`) with the pure, dual `update` beside it passes, and so does the record form
  `update: { Clicked: ($) => $.evolve({ n: (n) => n + 1 }) }` (`ComponentExport.probe.ts`). The `Story` test sends
  `ClickedTheme` and reads `story.model.dark` (`DocumentationSite.test.ts:24-31`); `bun run scratch:test
  documentation-site` passed 4 of 4 in 321 ms.
- **What remains: 1 error.** `missingPipeableSignature` on `export const ReferencePage = Html.component(...)`
  (`ReferencePage.component.ts:85`): a component is a function of `(h, options)`, so the diagnostic reads it as a
  helper of two values with no data-last form. The root profile sets it to `"error"` (`tsconfig.base.json:188`), and
  "Every package extends it, with no exception and no `overrides`" (`docs/laws.md:18`). The probe exports a component
  inside a record (`export const Components = { Hello }`) and the diagnostic is silent on it. So either every
  component module exports a record, or the profile gains its first override.
- In an `apps/docs` with `"module": "NodeNext"` from the base, the JSON import needs `with { type: "json" }`: 4
  `TS1543` errors (`tsrs -p apps/docs/tsconfig.json` in the copy below). Trivial. (The checker's copy, `include: ["src"]`,
  found 2, on `entry.server.ts:13` and `web.main.ts:13`; the other two presumably come from files outside `src`.)

## Which laws it trips

The scratchpad is read by three checks only (`docs/scratchpad.md`, "What the rest of the repository does with it"):
`keys:check OK`, `private-paths:check OK`, `boundaries:check OK 35 workspaces`.

To see what a real `apps/docs` meets, I copied the tree (`git archive HEAD`) to the session scratchpad, put the
experiment's files in `apps/docs/src`, `apps/docs/test` and `apps/docs/` with a `package.json` and `tsconfig.json`,
committed it in a throwaway git repository there, and ran 32 laws by `bun packages/tooling/tool/cli/src/bin.main.ts laws
<name>`. 8 laws that keep ledgers (`component-names`, `props-types`, `atom-builds`, `readonly`, `diagnostics`, `module-folders`,
`pattern-keys`, `fast-refresh`) failed with no `apps/docs` line because the copy has no `main` to compare with
("neither origin/main nor main is here", `component-names`); those are not counted as findings.

| Law | Findings in `apps/docs` | What it wants | Exception needed? |
| --- | --- | --- | --- |
| `schema-types` | 13 | `export type X` and a written-out `Encoded` beside each schema | No: write them |
| `opaque-structs` | 9 | every named `S.Struct` an `S.Opaque` class | No |
| `empty-checks` | 9 | `A.isReadonlyArrayEmpty` instead of `.length === 0` | No |
| `dual` | 7 | every named function of two values dual, the view helpers `CodeBlock(h, code)`, `Prose(h, text)`, `Section(h, ...)` among them (`ReferencePage.component.ts:43-75`; the other three are `apiOf` at :37 and `when`, `prose` at `Reference.rules.ts:48, 63`, plain helpers) | **Yes, or write each view helper as a dual.** `docs/laws.md:185` excepts a React hook and a callback, not an effect/ui view helper; `h` first is effect/ui's own convention |
| `module-headers` | 6 | a header closed by `@packageDocumentation` | No |
| `type-imports` | 4 | `import type` statements | No (`--fix`) |
| `block-files` | 1 | `entry.server.ts`: "ends .server.ts, which is no kind in the registry" | **Yes: a kind for the server entry**, or a name the registry has. `web.main.ts` and `.component.ts` passed |
| `native-arrays`, `tags`, `unions`, `sort-imports`, `fn-return`, `literal-aliases` | 1 each | `A.fromIterable`, `O.match` on `_tag`, `S.toTaggedUnion`, sorted names, `Effect.fnUntraced` in the test, `LiteralKit` | No |
| `imports`, `collections`, `runs`, `promises`, `throw`, `try`, `scripts`, `boundaries`, `exports`, `silenced`, `screens` | 0 | | |

Lints, with the root configs over `apps/docs/src`: the design-system lint `.oxlintrc.shadcn.jsonc` found 2
(`no-arbitrary-values` on `text-[0.9em]` and `grid-cols-[16rem_minmax(0,1fr)_12rem]`): it reads class strings in
`.class("...")` calls too, so the theme rules hold on effect/ui code. `.oxlintrc.web.jsonc` (hand-rolled `button`,
`input`) and `.oxlintrc.atoms.jsonc` found 0: both read JSX and React hooks, and effect/ui has neither. So:

- **Atoms law, React hooks:** not tripped, and not applicable. An effect/ui component's state is its Model, and
  `docs/ui.md` ("State is atoms") names `@effect/atom-react`. The decision already says the React-only laws do not
  read this app; in fact they do not see it at all, so no exception is needed, only a sentence.
- **Raw button/input law:** not tripped, and blind. `h.button` or the kit's `Button.Button(h, ...)` is not JSX. A
  docs app has one button (the theme); the rule "Compose them. Do not add another UI library" (`docs/ui.md:16`) is
  the one needing the written exception the decision names.
- **Commands only:** `vite build` as a package script is allowed (`apps/inventory/package.json` "build": "tsc -b &&
  vite build && ..."). The twin plugin is code in `vite.config.ts`, not a script, and `scripts:check` passed. Making
  the model (`bun run beep docs ...`) would be a command, per the decision on the tool.
- **Module headers, block files, effect imports:** as in the table; effect imports pass by the per-module paths.

## Routing, search, versioning

- **Routing.** The trial routes with plain `HttpRouter.route` per page and full-page links; `prerender` is an Effect
  of the same paths (`entry.server.ts`). effect/ui's typed `Route`/`Router` is for in-app navigation and was not
  needed. With `base` other than `/`, nested pages need an absolute base (`HtmlServerVite.ts:58-61`). One HTML file per
  export, at `/reference/<package>/<module>/<export>`.
- **Search.** Not built. effect/ui has no index; the kit has `Autocomplete`, `Combobox` and `Dialog` (research 06).
  The model already gives an index: id, name, module, `short`. A static JSON of those, about 150 bytes an export by
  the twins' sizes, fed to the kit's `Combobox` would need hydration on every page. Pagefind over the built HTML is
  the other static route, and a new dependency.
- **Versioning.** No package publishes (`docs/releasing.md:25`); the model records a commit (`"commit":
  "79d29c24"` in the trial). The cheapest is one reference per deploy stage, as research 06 recommends; a folder per
  release tag needs the old models kept.

## What effect/ui lacks for a reference site, and what filled it

| Need | effect/ui 4.2.0 | Filled in the trial by |
| --- | --- | --- |
| Prerender, head, JSON-LD, Markdown parse and view | Yes | `HtmlServerVite`, `HtmlHead.jsonLd`, `MarkdownParser.parseMarkdown` + `Markdown.view` |
| Code highlighting | No | `Highlight.rules.ts`, 51 lines (a regex tokenizer; Shiki would be a new dependency, not installed: `find node_modules -maxdepth 3 -name shiki` found nothing) |
| Table of contents | No; headings get no ids (open issue #11459) | `sections` (`Reference.rules.ts:51-59`, 9 lines) and an `aside` in the view |
| Sidebar | Headless parts only | about 30 lines of the view |
| Markdown twin, `llms.txt` | No (prerender writes `.html` only) | `toMarkdown` (72 lines, `Reference.rules.ts:67-138`), `llmsTxt` (20 lines), a 14-line Vite plugin |
| Prose styling | Unstyled default views | 2 view overrides (`ReferencePage.component.ts:63-66`) |
| Theme tokens, dark mode | None | `@import "@inventory/ui/theme.css"`, `HtmlHead.htmlClass("dark")`; no syntax-colour tokens exist in `theme.css`, so code reuses `--brand` and `--sidebar-ring` |

Everything hand-made in the trial: 869 lines over 12 files, `NOTE.md` aside (`wc -l`), of which 146 are the model's JSON, 49 the test
and 15 the probe; about 660 lines of code for four pages, a twin each, `llms.txt` and JSON-LD.

## The risk of an unstable module

- Every module is `@stability unstable` (`node_modules/effect/dist/ui/index.d.ts:2`); the changelog says its API "may
  change in minor releases" (research 06).
- Churn since the release: 27 commits touch `packages/effect/src/ui` between the `effect@4.2.0` tag and `07c9262e`,
  53 files changed, 4,157 insertions, 1,249 deletions (`git log`, `git diff --stat`); 63 commits touching it since 2026-12-01.
  The module is 133,144 lines (`wc -l` over `src/ui/**/*.ts`).
- GitHub, 2026-12-03 (`gh issue list -R Effect-TS/effect --search '"effect/ui" in:title'`): 18 open of 116 so far; 37
  pull requests with "ui" in the title merged since 2026-12-01, 8 open. Open issues that touch exactly what this site
  uses: 5 on Markdown (#11455 to #11459, among them "headings get no ids for `#anchor` links"), 3 on `HtmlHydrate`
  (#11437, #11439, #11440, form fields only), #11441 ("`ssr` succeeds when the root crashes in the server render"),
  #11411 (the `production` import condition, "without it the dev checks and hot-reload runtime ship"), and two
  open-redirect reports on routing (#11398, #11399). Open pull request #11448 changes `HtmlServer.document`; open
  #11450 ("prevent protocol-relative open redirects in Route and canonical") touches the canonical link this page sets.
- effectcn: still no licence (`gh repo view Effect-TS/effectcn --json licenseInfo`: `null`), 3 stars, and its
  `package.json` still pins the archived `@effect/ui@9a74c827` snapshots and `effect 4.1.6`. The trial used none of it.
- What a break would cost here: the surface the trial touches is `Html.component`, `HtmlServer.renderToHtml`,
  `HtmlServerVite.plugin`, `HtmlHydrate.hydrate`, `HtmlHead`, `Markdown.view`, `MarkdownParser.parseMarkdown`,
  `Button` and `Story`: 9 entry points. The model, the twins, `llms.txt` and the JSON-LD are plain functions and
  survive a change of framework, as the decision's "Reverse" line says.

## What I did not read or run

- `bun run check` over a real `apps/docs`: not run; the laws were run one by one over a copy, and 8 ledger laws
  could not compare with `main` there. The type-check of `apps/docs` ran in the copy (5 errors: 1
  `missingPipeableSignature`, 4 JSON import attributes).
- A deploy: neither `Cloudflare.Website.StaticSite` nor `Website.EffectUI` was tried.
- effect/ui's `Route`/`Router`, `BrowserRouter`, the kit's `Combobox`, and the launch page's `LaunchPage.ts` beyond
  its head and code window. effectcn's source beyond its `package.json` (research 06 read its README).
- The page with JavaScript off, and by keyboard (phone width: see "What the browser showed").
- Whether `HtmlHydrate` is worth its 294 kB here: a no-script build was not tried.

## Questions for Benjamin

1. **How is an effect/ui component exported, given `missingPipeableSignature` is an error everywhere?**
   - (Recommended) Each component file exports a record of its components (`export const Components = { Page }`),
     which the diagnostic leaves alone, as the probe showed. No exception to the profile.
   - Give `apps/docs` the profile's first override, `missingPipeableSignature` off for `*.component.ts`: the code reads
     as Effect's examples do, but `docs/laws.md:18` loses "no exception and no `overrides`".
   - Ask upstream for the diagnostic to skip `Html.component` values, and hold the app until it does.
2. **Must an effect/ui view helper `(h, x) => ...` be `dual`?**
   - (Recommended) Add "an effect/ui view helper taking `h` first" beside the React hook and the callback in the
     dual law's exceptions: `h` is the framework's argument, not the subject, and a data-last form is never called.
   - Write every view helper with `dual(2, ...)`: no new exception, about 5 lines of ceremony per helper.
   - Take one record argument (`CodeBlock({ h, code })`): passes the law, departs from every effect/ui example.
3. **Does the reference ship a client script?**
   - (Recommended) No hydration: static HTML, the theme from `prefers-color-scheme` in CSS, no 294 kB bundle; search,
     when built, a separate small island. The pages are documents.
   - Hydrate every page as the trial did: the theme button and a kit `Combobox` search work, at 105 kB gzip a page.
4. **What highlights code?**
   - (Recommended) Shiki at build time, as the launch page does, with two syntax tokens added to `theme.css` for both
     themes: a real grammar, no script shipped; one new dev dependency.
   - Keep a hand tokenizer like the trial's 51 lines: no dependency, wrong on anything past simple TypeScript.

## Checked by a second reader

2026-12-03, against the same heads (`79d29c24`, Effect `07c9262e`). Re-derived 24 claims; 17 held as written, 7 were
corrected in place (the output folder, `decisionOfRow`'s module path, where the section ids sit, four line citations,
the file count 13 to 12). Re-run: the build (identical module counts and bytes), `scratch:check` (the one
`missingPipeableSignature` at `ReferencePage.component.ts:85`), `scratch:test` (4 of 4), the three scratchpad checks,
the export map (55 keys, the ui entries and the `./*` wildcard), `@stability unstable` and `jsonLd` in the shipped
types, the cited Effect source lines, the churn (27 commits, 53 files, +4,157/-1,249, 133,144 lines), GitHub (18 open of
116 issues, 37 merged and 8 open PRs, effectcn licence `null`, 3 stars, pins `@effect/ui@9a74c827` and `effect 4.1.6`,
`Effect-TS/ui` archived), and 17 of the laws over a fresh copy with `apps/docs`: every count in the table matched
(`imports` read 2,368 files there). Seen in the headless browser: the title, 1 `aria-current`, the theme button turning
the page `rgb(9, 9, 11)` and reading "Light theme", the twin 200 `text/markdown`, `llms.txt` 200 `text/plain`, an unknown
path 404; and the phone-width collapse added above.
