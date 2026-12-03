---
type: Research
title: "General Translation read from its documentation"
description: "What General Translation's documentation, source repository, npm packages and pricing say about authoring, translating, storing and serving translations, and which of this repository's surfaces it covers."
from: explorations/i18n
---

# General Translation read from its documentation

Read on 2026-12-03 from the documentation index at https://generaltranslation.com/en-US/docs/llms.txt, the full
documentation dump it links (https://generaltranslation.com/en-US/llms-full.txt, 418 pages), the pricing pages, a
shallow clone of https://github.com/generaltranslation/gt at commit `0cbd172` (2026-12-03), the npm registry, the
GitHub issue tracker, Hacker News search and web search. Nothing was installed and no account was used: every claim
about behaviour is what the documentation or source says, not what was run.

## In one paragraph

General Translation (GT) is an MIT-licensed set of i18n libraries (React, Next.js, TanStack Start, React Native,
Vue, Node, Python) plus a paid AI translation service, a CLI and a dashboard. Strings are written inline in the
source language (`<T>` around JSX, `gt('…')`, `t('…')`, `msg('…')`) or kept in a keyed dictionary; the `gt` CLI
scans the code, sends the strings to GT's API, and by default writes one JSON file per locale into the repository.
Those files can be bundled and loaded with a `loadTranslations` callback, so production need not touch GT's CDN.
The libraries can run on hand-supplied translations, and `gt generate` writes templates without calling the API.
It fits the Vite SPA. It does not know Effect Schema, OpenAPI or Turtle: those surfaces reach it only as JSON,
YAML, Markdown or TypeScript files through the CLI, or as strings through the `generaltranslation` core API.

## Packages, repository and release cadence

| Package | Role | Latest (date) | Licence | Downloads, last week |
| --- | --- | --- | --- | --- |
| `gt-react` | React runtime: `<T>`, hooks, `t`, SPA init | 11.4.24 (2026-11-19) | MIT | 452,257 |
| `gt-next` | Next.js runtime | 11.4.24 (2026-11-19) | MIT | 246,850 |
| `gt-tanstack-start` | TanStack Start runtime | 11.4.24 (2026-11-19) | MIT | 3,476 |
| `gt-node` | Server strings, per-request locale | 1.0.46 (2026-11-19) | MIT | 47,335 |
| `gt-i18n` | "Pure JS", "runtime agnostic" base runtime | 1.0.45 (in repo) | MIT | Not checked |
| `generaltranslation` | Core: API client, formatting, locale helpers | 9.5.13 (2026-11-19) | MIT | 572,204 |
| `gt` (alias `gtx-cli`) | CLI | 2.28.6 (2026-12-03) | MIT | 429,327 / 51,465 |
| `@generaltranslation/compiler` | Bundler plugin (Vite, webpack, Rollup, …) | 1.3.70 (2026-11-19) | MIT | 239,859 |
| `@generaltranslation/icu` | "Dependency-free ICU MessageFormat" | 0.1.2 (in repo) | MIT | Not checked |
| `locadex` | Cloud agent that opens localization PRs | 1.0.265 (2026-12-03) | MIT | 1,154 |
| `@generaltranslation/mcp` | Older local MCP package | 1.0.9 (2026-08-14) | MIT | 33 |

Sources: https://registry.npmjs.org/gt-react, https://registry.npmjs.org/gt-next,
https://registry.npmjs.org/gt-tanstack-start, https://registry.npmjs.org/gt-node,
https://registry.npmjs.org/generaltranslation, https://registry.npmjs.org/gt, https://registry.npmjs.org/gtx-cli,
https://registry.npmjs.org/@generaltranslation/compiler, https://registry.npmjs.org/locadex,
https://registry.npmjs.org/@generaltranslation/mcp, https://api.npmjs.org/downloads/point/last-week/gt-react (and the
same endpoint per package); `gt-i18n` and `@generaltranslation/icu` from `packages/i18n/package.json` and
`packages/icu/package.json` in https://github.com/generaltranslation/gt. The `gt` npm name was created in 2012 and
reused, so its download count may include traffic unrelated to GT (inference; Not verified).

- The monorepo is MIT, created 2024-11-19, 1,108 stars, 58 forks, 157 open issues and pull requests, last push
  2026-12-03 — https://api.github.com/repos/generaltranslation/gt.
- Release cadence is very high: since 2026-09-03 `gt-react` and `gt-next` published 50 versions each, the CLI 82,
  `generaltranslation` 39 — https://registry.npmjs.org/gt-react, https://registry.npmjs.org/gt.
- One web search result claims `gt-react-native` is FSL-1.1-ALv2; the registry today says MIT for 11.4.24 —
  https://registry.npmjs.org/gt-react-native/latest. The conflict is likely an older version (Not verified).
- The `gt-react` package depends on `@generaltranslation/react-core`, `generaltranslation` and `gt-i18n`; `gt-node`
  on `generaltranslation` and `gt-i18n` (`packages/react/package.json`, `packages/node/package.json` in the repo).
- Weekly download counts of `gt-react` (452k) far exceed the visible community (no independent discussion found,
  see Complaints). They likely include `gt-next` installs pulling it in and CI installs (inference).

## How strings are authored

GT's own model is "source text is the key": you write English in the code and the tooling extracts it.

| Form | Where | What it looks like | Source |
| --- | --- | --- | --- |
| `<T>` | JSX | `<T><h1>Welcome</h1><p>…</p></T>`, whole subtree translated as a unit | https://generaltranslation.com/en-US/docs/react/react-spa-quickstart |
| Variable components | Inside `<T>` | `<Var>`, `<Num>`, `<Currency currency="EUR">`, `<DateTime>`, `<RelativeTime>` | https://generaltranslation.com/en-US/docs/react/guides/formatting-variables |
| `<Plural>`, `<Branch>` | Inside `<T>` | `<Plural n={count} one={…} other={…}/>`; `<Branch branch={plan} free={…} pro={…}>` | https://generaltranslation.com/en-US/docs/react/guides/handling-plurals-and-branches |
| `useGT()` | Hook | `gt('Welcome back, {name}!', { name })` with ICU placeholders, `$context`, `$id` | https://generaltranslation.com/en-US/docs/react/guides/translating-strings |
| `t()` | Module scope (SPA) | `t('Home')` or tagged `t\`Hello, ${name}!\`` | https://generaltranslation.com/en-US/docs/react/reference/functions/t-function |
| `msg()` + `useMessages()` | Constants, enums, errors | `const STATUS = { active: msg('Active') }` then `m(STATUS[s])` | https://generaltranslation.com/en-US/docs/react/guides/translating-strings |
| Dictionary + `useTranslations()` | Keyed copy | `t('home.title')`; `t.obj('nav.links')` | https://generaltranslation.com/en-US/docs/react/guides/translating-with-dictionaries |
| `getGT`, `msg`/`getMessages`, `tx` | `gt-node` server | `gt('Hello, {name}!', …)`, `m(NOT_FOUND)`, `await tx(\`Status: ${s}\`)` | https://generaltranslation.com/en-US/docs/node/guides/translating-strings |

- Strings passed to `gt()` must be string literals, not template literals or concatenation, so the CLI can extract
  them — https://generaltranslation.com/en-US/docs/react/guides/translating-strings.
- Inline conditionals inside `<T>` break extraction; `<Branch>` replaces them —
  https://generaltranslation.com/en-US/docs/react/guides/handling-plurals-and-branches.
- `gt-react` "supports ICU message format" for variables in `useGT` —
  https://generaltranslation.com/en-US/docs/react/reference/hooks/use-gt. The repo ships its own ICU parser,
  `@generaltranslation/icu` (`packages/icu/package.json`).
- `tx` does not take ICU placeholders; values are embedded before the call, and a cache miss makes a network
  request — https://generaltranslation.com/en-US/docs/node/guides/translating-strings.
- A dictionary lookup of an unknown id throws at run time —
  https://generaltranslation.com/en-US/docs/react/guides/translating-with-dictionaries.
- Type safety of keys: no page documents typed dictionary keys or a compile-time check of ids. `gt validate` is the
  offered check: it scans `<T>`, `useGT`, `useTranslations` and dictionaries for syntax errors without calling the
  API and exits non-zero — https://generaltranslation.com/en-US/docs/cli/reference/commands/validate. Typed keys:
  Not verified (none found).
- Lint rules exist for `gt-react` (for example `no-data-attrs-on-branch`) —
  https://generaltranslation.com/en-US/docs/react/reference/lint-rules.

## How translation happens

Three modes, each documented:

1. **Build time (the production path).** `gt translate` reads `gt.config.json`, scans `src`, `app`, `pages` and
   `components` by default, sends new or changed content to the API, and writes the result. Run it in CI before the
   build. It only translates content whose source changed, preserves local edits, and `--force` re-translates
   everything at a charge — https://generaltranslation.com/en-US/docs/cli/guides/generating-translations.
2. **Development hot reload.** With `@generaltranslation/compiler` in Vite and a project key restricted to
   "Runtime translation" in `.env.local`, editing a string fetches a fresh development translation. Keys must never
   reach a deployed bundle — https://generaltranslation.com/en-US/docs/react/guides/developing-spa-translations.
3. **Runtime on demand.** `tx` in `gt-node`, and `translate`/`translateMany` in the core library, call the API at
   run time; they need a project ID and API key —
   https://generaltranslation.com/en-US/docs/node/guides/translating-strings,
   https://generaltranslation.com/en-US/docs/platform/core/guides/translating-strings.

The CLI also translates whole files independent of the React SDK (JSON, YAML, MDX/Markdown, TypeScript/JavaScript,
HTML, plain text, PO/POT, Android XML, `.strings`, `.stringsdict`, `.xcstrings`, `.resx`, SRT, Lottie, SVG) —
https://generaltranslation.com/en-US/docs/cli/llms.txt. JSON from `next-intl` and `i18next` keeps its own syntax
(ICU, or `{{name}}`) — https://generaltranslation.com/en-US/docs/cli/reference/formats/json-files. TypeScript files
are translated as whole files into a per-locale directory (`scripts/[locale]/**/*.ts`), reusing unchanged strings in
static data exports — https://generaltranslation.com/en-US/docs/cli/reference/formats/ts-js-files.

The underlying models are third-party: the core API names `ANTHROPIC`, `OPENAI`, `XAI` and `GOOGLE` as
providers, and choosing one is Enterprise-only — https://generaltranslation.com/en-US/llms-full.txt (core
`TranslateOptions`, `modelProvider`).

## Where translations are stored

- **In the repository, by default.** `files.gt.output` (for example `src/_gt/[locale].json`) receives one file per
  locale; "the CLI does not publish to the CDN with this configuration" —
  https://generaltranslation.com/en-US/docs/cli/reference/formats/gt-jsx-files. Only one output file per locale is
  possible there (same page). GTJSON output is sorted by key for stable diffs —
  https://generaltranslation.com/en-US/docs/cli/reference/formats/json-files.
- **On GT's CDN, optionally.** `gt translate --publish` also publishes; the project must enable the CDN —
  https://generaltranslation.com/en-US/docs/cli/guides/generating-translations. Without a `loadTranslations`
  callback, the runtime loads from the CDN when a `projectId` is present —
  https://generaltranslation.com/en-US/docs/react/guides/spa/configuring-vite-spa. The defaults in source are
  `https://cdn.gtx.dev` and `https://api.gtx.dev` (`packages/core/src/settings` in the repo, grep of the clone).
- **On GT's platform, always when the API is used.** Source and translated files and a translation cache count
  against "Data Storage" (1 GB free) — https://generaltranslation.com/pricing/usage.md. Local edits can be sent back
  with `gt save-local` — https://generaltranslation.com/en-US/docs/cli/reference/commands/save-local.
- `cacheUrl` can point at your own host, or `null` disables remote loading —
  https://generaltranslation.com/en-US/docs/react/reference/config,
  https://generaltranslation.com/en-US/docs/node/guides/configuring.

## What leaves the machine, and to whom

- To GT's API (`api.gtx.dev`): every extracted source string, the `context`/`$context` props, keyed metadata
  (`context`, `maxChars`, and `sourceCode` — up to five snippets per file of the lines before and after the
  string), glossary and custom prompts — https://generaltranslation.com/en-US/docs/cli/reference/keyed-metadata,
  https://generaltranslation.com/pricing/usage.md.
- Onward to "vendors that provide artificial intelligence services"; the privacy policy (updated 2026-10-07) names
  none, says the service is hosted in the United States, defers customer-content retention to the contract and DPA,
  and does not address training on customer content — https://generaltranslation.com/legal/privacy-policy.
- In development, the browser holds a runtime-only key and calls the API for hot reload —
  https://generaltranslation.com/en-US/docs/react/guides/developing-spa-translations.
- In production with local files: no CDN request is made —
  https://generaltranslation.com/en-US/docs/react/guides/storing-translations. Whether the runtime sends any
  telemetry: a grep of `packages/core/src`, `packages/react/src`, `packages/react-core/src` and
  `packages/i18n/src` for telemetry or analytics found nothing; the only `fetch` in `gt-i18n` is the remote
  translation loader and `tx` (`packages/i18n/src/i18n-cache/translations-manager/translations-loaders/`). No
  network trace was taken: Not verified at run time.

## What works without their service

- The libraries are MIT and open source — https://github.com/generaltranslation/gt.
- `gt generate` "does not call the General Translation API": it writes the default-locale template and merges new
  entries into each target file, keeping existing values and removing stale ones, for you to translate yourself —
  https://generaltranslation.com/en-US/docs/cli/reference/commands/generate. It is registered only when the CLI
  detects one of the SDKs (same page).
- `gt validate` and `gt translate --dry-run` run without the API —
  https://generaltranslation.com/en-US/docs/cli/reference/commands/validate,
  https://generaltranslation.com/en-US/docs/cli/guides/generating-translations.
- Formatting and locale helpers (`formatNum`, `formatCurrency`, `formatDateTime`, `getLocaleDirection`, …) "need no
  API credentials" — https://generaltranslation.com/en-US/docs/platform/core/reference/runtime.
- Limits found in the tracker: the local-translation file shape was undocumented early on (#132, 2025, closed) —
  https://github.com/generaltranslation/gt/issues/132; `gt generate` collapsed spaces in a multi-line `<T>` so the
  message was never found at run time (#3115, open) — https://github.com/generaltranslation/gt/issues/3115; a
  malformed source could be dropped silently and its translations pruned (#3055, #3049, open) —
  https://github.com/generaltranslation/gt/issues/3055.

## Fit with this repository's runtimes

### The Vite + React single-page app

- Supported first-class: `initializeGTSPA()` in a bootstrap module with top-level `await`, then `import('./main')`;
  no provider needed; `index.html` points at the new entry —
  https://generaltranslation.com/en-US/docs/react/react-spa-quickstart. A Vite example lives at
  https://github.com/generaltranslation/gt/tree/main/examples/vite-spa.
- Locale comes from the `generaltranslation.locale` cookie and the browser; `<LocaleSelector>` writes the cookie and
  **reloads the page** to switch locale; module-level `t()` also needs a reload —
  https://generaltranslation.com/en-US/docs/react/react-spa-quickstart,
  https://generaltranslation.com/en-US/docs/react/reference/functions/t-function.
- The app's Vite config uses `react()` without the React Compiler (`apps/inventory/vite.config.ts`). That matters
  because the GT bundler plugin fails valid `<T>` under `react({ compiler: true })` (#3073, open) —
  https://github.com/generaltranslation/gt/issues/3073.
- The repository forbids `useState`, `useMemo`, `useEffect` in its own code and keeps state in atoms (`CLAUDE.md`,
  "UI, in short"). GT's hooks (`useGT`, `useLocale`, …) would be library hooks, not own state; whether the check
  treats them as allowed: Not verified.
- UI words are already set once in tables (`packages/review/src/Region/ReviewWords.data.ts`,
  `packages/catalog/web/src/internal/format.tsx` `importWords`). GT's preferred `<T>`/inline style would scatter
  them back into components; its dictionary mode (`useTranslations('…')`) or `msg()` keeps them in tables.

### Server strings on Cloudflare Workers

- `gt-node` "requires Node.js 18 or later" and binds the request locale with `AsyncLocalStorage` from
  `node:async_hooks` — https://generaltranslation.com/en-US/docs/node/quickstart; confirmed in
  `packages/node/src/async-i18n-cache/AsyncConditionStore.ts` of the repo. Workers provide `AsyncLocalStorage`
  under `nodejs_compat`, which the app sets (`apps/inventory/wrangler.jsonc`). GT's docs never mention Workers;
  `gt-node` on Workers: Not verified.
- The documented local loader uses `node:fs` `readFile` —
  https://generaltranslation.com/en-US/docs/node/guides/storing-translations; on Workers a static JSON import would
  replace it (inference).
- `gt-i18n` states "This package should be runtime agnostic" (`packages/i18n/README.md`), but has no user
  documentation page in the index (https://generaltranslation.com/en-US/docs/llms.txt). A TanStack Start on
  Cloudflare report (#912, closed) concerned env access, not the runtime —
  https://github.com/generaltranslation/gt/issues/912.
- `msg()` + `getMessages()` is GT's documented pattern for "shared constants and errors" on the server —
  https://generaltranslation.com/en-US/docs/node/guides/translating-strings. It does not know branded
  `S.TaggedError` values; `sayError` (`packages/client/src/SayError.rules.ts`) would have to call it.

### Plain, non-React strings

- Through the SDKs: `msg`, `t`, `getGT` take literal English strings; nothing reads Effect Schema `title` or
  `description` annotations. Through the CLI: anything first written out as JSON, YAML, Markdown or TS. Through the
  API: `translateMany(['…'], 'es')` with per-entry `metadata.context` —
  https://generaltranslation.com/en-US/docs/platform/core/guides/translating-strings.
- Markdown and MDX docs are a supported CLI format —
  https://generaltranslation.com/en-US/docs/cli/reference/formats/mdx-md-files.

## Plurals, formatting, RTL, locales

- Plurals: `<Plural>` with CLDR categories; translators supply `zero`, `two`, `few`, `many` where a target needs them
  — https://generaltranslation.com/en-US/docs/react/guides/handling-plurals-and-branches. ICU `plural` in `useGT`
  strings (https://generaltranslation.com/en-US/docs/react/reference/hooks/use-gt); an ICU `offset` gap was fixed
  in November (#2827) — https://github.com/generaltranslation/gt/issues/2827.
- Numbers, currency (ISO 4217, no conversion), dates, relative time: components and core `format*` functions, with
  a per-call `locales` override — https://generaltranslation.com/en-US/docs/react/guides/formatting-variables,
  https://generaltranslation.com/en-US/docs/platform/core/llms.txt. They would replace the 13 hard-coded
  `Intl.NumberFormat("en-US")` calls in 12 files (for example `packages/catalog/web/src/ReviewStep.screen.tsx`).
- RTL: `useLocaleDirection()` returns `'ltr' | 'rtl'` for the `dir` attribute —
  https://generaltranslation.com/en-US/docs/react/reference/hooks/use-locale-direction. Layout mirroring is left to
  the app.
- Locale codes: BCP 47 with regions, including `en-GB`, the `ar-*` set and many more —
  https://generaltranslation.com/en-US/docs/platform/dashboard/reference/supported-locales.
- Negotiation: `getRequestLocale` reads `Accept-Language` —
  https://generaltranslation.com/en-US/docs/node/reference/functions/get-request-locale. A bare `en` did not match
  a configured `en-GB` (`determineLocale('en', ['en-GB','fr-FR'])` returned `undefined`), discussed and closed in
  #2553 — https://github.com/generaltranslation/gt/issues/2553. Current behaviour: Not verified.

## Context, glossary and review

- Per string: `context` prop on `<T>`, `$context` in `gt()`, `$id` as a stable editor id —
  https://generaltranslation.com/en-US/docs/react/guides/translating-strings.
- Per key in files: companion `{name}.metadata.json` with `context`, `maxChars` (best effort) and `sourceCode` —
  https://generaltranslation.com/en-US/docs/cli/reference/keyed-metadata.
- Organization-wide: Context Groups holding a Glossary (terms, definitions, per-locale translations, do-not-translate
  terms) and Custom Prompts (tone, formality, per-locale rules), importable and exportable as CSV/TSV/JSON —
  https://generaltranslation.com/en-US/docs/platform/dashboard/guides/defining-context-for-translations. The
  ontology's SKOS definitions could seed this glossary (inference).
- Review: a dashboard editor with side-by-side locales, inline edits, approve/unapprove, a one-language review queue
  with checks, and assignment. Translations are **auto-approved** until "Auto approve translations" is turned off —
  https://generaltranslation.com/en-US/docs/platform/dashboard/guides/reviewing-translations.
- MCP: a hosted server at `https://api.gtx.dev/mcp` (streamable HTTP, OAuth or bearer key) for project data and
  Context Management — https://generaltranslation.com/en-US/docs/overview/for-coding-agents.
- Locadex, the cloud agent, opens localization pull requests on GitHub and can auto-merge them —
  https://generaltranslation.com/en-US/docs/platform/locadex/llms.txt. This repository's merge rules (`CLAUDE.md`,
  "How we work") would forbid its auto-merge.

## Pricing as of 2026-12-03

| Item | Rate | Source |
| --- | --- | --- |
| Starter plan | $0/month; unlimited projects, users, languages | https://generaltranslation.com/pricing.md |
| Free allowance | 5M platform credits per rolling 30 days; $1 = 1M credits | https://generaltranslation.com/en-US/docs/platform/dashboard/guides/managing-billing |
| File/build translation | $0.50 per 1,000 input tokens, every format | https://generaltranslation.com/pricing/usage.md |
| Context surcharge | + $0.20 per 1,000 input tokens per 1,000 context tokens | https://generaltranslation.com/pricing/usage.md |
| Live (runtime) translation | $0.20 per 1,000 input tokens; cached requests free | https://generaltranslation.com/pricing/usage.md |
| CDN | $0.00 per request | https://generaltranslation.com/pricing/usage.md |
| Storage | 1 GB free, then $10 per GB-month | https://generaltranslation.com/pricing/usage.md |
| Locadex | $5 per LCU | https://generaltranslation.com/pricing/usage.md |
| Enterprise | Custom; SSO, RBAC, webhooks, SOC 2, ISO 27001, human linguists, model choice | https://generaltranslation.com/pricing.md |

- Worked example from GT: one Markdown file of 1,000 input tokens with 3,000 context tokens costs $1.10 —
  https://generaltranslation.com/pricing/usage.md.
- The free allowance is $5 of credit, about 10,000 input tokens at the base rate with no context (arithmetic). The
  billing page shows rates "for each target locale", so cost likely multiplies by locales (inference; Not verified).
- Previously translated content is free; only new content is charged (same page). Partner credits run $1,000 to
  $10,000 — https://generaltranslation.com/en-US/docs/platform/dashboard/guides/managing-billing.

## Lock-in and the exit path

- Low at the data layer: translations are plain JSON in the repository, the libraries are MIT, and `gt generate`
  plus local loaders run with no account (sections above).
- Higher at the authoring layer: `<T>`, `<Var>`, `<Branch>`, `msg()` and source-text-as-key are GT's own forms.
  Leaving means keeping the MIT runtime fed with self-made translations, or rewriting call sites. How GTJSON keys
  entries (content hash or `$id`) was not read: Not verified.
- Lowest lock-in path: author with a standard library (i18next, Paraglide, plain ICU JSON) and use GT's CLI only as
  the translation engine; GT documents that path —
  https://generaltranslation.com/en-US/docs/cli/guides/generating-translations,
  https://generaltranslation.com/en-US/docs/integrations/paraglide/quickstart.
- Platform-side state (glossary, prompts, approvals, history) is exportable for Context Groups as CSV —
  https://generaltranslation.com/en-US/docs/platform/dashboard/guides/defining-context-for-translations; export of
  approvals and history: Not verified.

## Known complaints

- No independent review was found on Reddit, Hacker News or X. Hacker News has only promotional posts (for example
  https://news.ycombinator.com/item?id=49365219, https://news.ycombinator.com/item?id=43187551, none with
  comments). Web search returned only vendor and aggregator pages. X was not searched directly: Not verified.
- The tracker is busy and candid, often with issues filed by the maintainers' own review:
  - React Compiler conflict in Vite (#3073, open) — https://github.com/generaltranslation/gt/issues/3073.
  - `gt validate` prints "Success!" when a file was skipped (#3051, open) —
    https://github.com/generaltranslation/gt/issues/3051.
  - `--dry-run` still does real work on `gt stage`, `enqueue`, `upload` (#3050, open) —
    https://github.com/generaltranslation/gt/issues/3050.
  - The provider sends the whole locale dictionary, not a subset (#2592, open) —
    https://github.com/generaltranslation/gt/issues/2592.
  - Language switch flicker in the web provider (#3097, open) — https://github.com/generaltranslation/gt/issues/3097.
- Churn: major version 11 moved several packages together, and setup guidance changed within it —
  https://generaltranslation.com/en-GB/blog/gt-react_v11_0_0.

## Which of the owner's surfaces it covers

| Surface (where it lives here) | Out of the box | Through CLI file translation or API | Not at all |
| --- | --- | --- | --- |
| UI text (`ReviewWords.data.ts`, `format.tsx`, screens) | Yes: `gt-react` in the Vite SPA | — | — |
| Number, date, currency formatting (13 `Intl` calls) | Yes: components and core `format*` | — | — |
| Error messages (`packages/client/src/SayError.*`) | Partly: `msg()` + `useMessages` in the browser; `gt-node` on the server, Workers Not verified | — | Typed `S.TaggedError` awareness |
| Schema `title`/`description` annotations (84 `*.schema.ts`) | No | Yes, after a command writes them to JSON (with `.metadata.json` context) or via `translateMany` | Direct reading of Effect Schema |
| OpenAPI annotations (`apps/inventory/src/api/v1/Api.contract.ts`) | No | Yes, as JSON/YAML of the annotations, same as schemas | An OpenAPI-aware format |
| Ontology labels (`packages/ontology`, `Project.rules.ts` `language = "en"`) | No | Yes, labels exported as JSON, translated, then projected as `rdfs:label "…"@es-MX` by our generator | Turtle/RDF as a file format; a TS vocabulary module in place |
| Markdown docs | — | Yes: MD/MDX format | — |
| effect/cli tooling output | No | Only by exporting its strings | Direct support |

Repository facts in the table: `packages/ontology/src/Project.rules.ts` line 128; `packages/client/src/`
holds `SayError.rules.ts`, `SayError.runtime.ts`, `SayError.schema.ts`; `Intl.NumberFormat("en-US")` counted by
`rg` in this worktree. Any of the CLI routes would be an `effect/cli` command, never a script (`CLAUDE.md`,
"Commands only, never a script").

## What this leaves for Benjamin to decide

1. **What role does General Translation play?**
   - (a) Translation engine only: our own catalogs (JSON per surface, made by commands), GT's CLI fills them,
     results committed; runtime stays ours or a standard library. **Recommended**: it covers every surface (UI,
     errors, schemas, OpenAPI, ontology labels, docs) through one path, keeps Effect and schema-first ownership of
     the words, and leaves only the vendor's translation step to replace.
   - (b) Full stack: `gt-react` in the SPA, `gt-node` on the Worker, CLI and dashboard. Fastest for UI text, but
     non-React surfaces still need (a), and `gt-node` on Workers is unverified.
   - (c) Not at all: another service or library (see the packet's other reports).
2. **Where do translations live in production?**
   - (a) Committed JSON in the repository, bundled; no CDN, no runtime key. **Recommended**: reviewable in pull
     requests, works on Workers without network calls, and matches "Prove it, then say it".
   - (b) GT's CDN: updates without redeploy, at the cost of a runtime dependency and of words changing unreviewed.
3. **Who approves a machine translation before it ships?**
   - (a) Auto-approve off in the dashboard plus review in the pull request diff. **Recommended**: the dashboard
     default auto-approves everything, and an import app's words decide what a person does to their data.
   - (b) Auto-approve on; spot-check in the pull request only.
   - (c) Human linguists (Enterprise).
4. **How are UI words authored?**
   - (a) Keep the word tables (`defaultReviewWords`, `importWords`) as keyed catalogs. **Recommended**: the repository
     already sets words once; keyed tables stay schema-describable and checkable, where `<T>` scatters them.
   - (b) Move to GT's inline `<T>`/`gt()` style, accepting source-text keys and GT-specific components.
5. **May source snippets leave the machine as context?**
   - (a) Only strings plus written `context` and glossary, no `sourceCode` metadata. **Recommended**: the code is
     public anyway, but the smaller payload keeps cost and exposure down; revisit if quality suffers.
   - (b) Allow `sourceCode` snippets for better disambiguation.
