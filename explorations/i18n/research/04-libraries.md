---
type: Research
title: "i18n libraries for a Vite, React and Effect application on Cloudflare Workers, late 2026"
description: "Reads the npm registry, GitHub and each library's own documentation for fourteen i18n libraries and the MessageFormat 2 standard, and holds a comparison table, a judgement of each against this repository's shape, and the choices left for Benjamin."
from: explorations/i18n
---

# i18n libraries for a Vite, React and Effect application on Cloudflare Workers, late 2026

## What was read, and how

Versions, release dates and weekly downloads come from the npm registry on 2026-12-03
(`https://registry.npmjs.org/<package>` and `https://api.npmjs.org/downloads/point/last-week/<package>`; the week
ends 2026-12-02). Repository health comes from the GitHub API (`https://api.github.com/repos/<owner>/<repo>`: stars,
last push, open issues). Behaviour claims come from each library's documentation, cited inline. Bundle sizes were not
measured for this report: every size below is the project's own claim or "Not verified". Another report covers General
Translation and `gt-react` in depth; it appears here only for comparison.

## What the repository asks of a library

Five facts about this repository decide most of the comparison.

1. **Words are data in shared packages, set once.** The review region's words are a schema value with defaults,
   `ReviewWords.make({})` (`packages/review/src/Region/ReviewWords.data.ts`, `packages/review/src/Region/values/`),
   and the import's status words are one `as const` table, `importWords`
   (`packages/catalog/web/src/internal/format.tsx`). Failures become words in one place, `sayError`
   (`packages/client/src/SayError.rules.ts`, `SayError.runtime.ts`, `SayError.schema.ts`). A library that wants
   strings written inline in JSX and extracted later works against this; one that turns a keyed table into typed
   functions works with it.
2. **The same words run in the browser, in the Worker and in the CLI.** The server runs "the same pure review
   function as the preview" (`CLAUDE.md`, "Rules for an import"), the review rules live in domain packages
   (`packages/catalog/domain/src/Review/CellReading.rules.ts`), and the tooling CLI formats numbers too
   (`packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts`). The library must run with no React and no DOM.
3. **The Worker serves concurrent requests, so the locale cannot be a module global.** Effect code wants the locale
   from a `Context` service. The Worker runs with `nodejs_compat` (`apps/inventory/wrangler.jsonc`, compatibility date
   2026-11-01), which provides `AsyncLocalStorage` on Workers
   (https://developers.cloudflare.com/workers/runtime-apis/nodejs/asynclocalstorage/). A library whose only server
   story is `AsyncLocalStorage` would work, but it would hold the locale beside Effect's context rather than in it.
4. **Laws are enforced by `bun run check`.** Linting is oxlint (`package.json` pins `oxlint` 1.95.0;
   `packages/*/package.json` `lint` scripts), with one ESLint-compatible JS plugin already loaded
   (`.oxlintrc.shadcn.jsonc`, `"jsPlugins": ["@shadcn/lint"]`). There is no ESLint. Oxlint's JS plugins are alpha
   and "most existing ESLint plugins should work out of the box", with no type-aware rules and some API still
   missing (https://oxc.rs/docs/guide/usage/linter/js-plugins.html).
5. **Number formatting is hard-coded.** `Intl.NumberFormat(` appears 18 times across 16 files (counted with `rg`), in
   domain rules (`packages/catalog/domain/src/Reading/SheetLayout.rules.ts`), screens
   (`packages/catalog/web/src/ItemsPage.screen.tsx`) and the UI kit
   (`packages/foundation/ui-system/ui/src/components/data-grid/data-grid-utils.ts`). Whatever library is chosen, the
   locale for these must come from the same place as the locale for messages.

The stack is React 19.3 and TypeScript 7.0 (`package.json`), Vite, Effect v4.

## The standard underneath: MessageFormat 2

- **MF2 is a stable Unicode standard.** CLDR 47 moved the MessageFormat 2.0 specification from Final Candidate to
  Stable; only the `:string`, `:number` and `:integer` functions were stable then, the others Draft
  (https://blog.unicode.org/2025/03/unicode-cldr-47-release-messageformat-2.html). CLDR's download table dates CLDR 47
  2025-03-13 (https://cldr.unicode.org/index/downloads/cldr-47). The current LDML text says functions not marked Draft
  are Stable under the stability policy (https://www.unicode.org/reports/tr35/49/tr35-messageFormat.html).
- **ICU ships it.** ICU 76 shipped MF2 as a tech preview in ICU4J and ICU4C, and ICU 77 integrates CLDR 47
  (search summary of the Unicode/ICU blogs, https://blog.unicode.org/search/label/message%20format%202; the ICU 77
  detail is Not verified against the ICU release notes). MessageFormat 2 "is built directly into ICU4C, ICU4J, and
  soon, ECMA-402" (https://messageformat.unicode.org/).
- **`Intl.MessageFormat` is still TC39 Stage 1.** The proposal's last listed presentation is a February 2024 Stage 1
  update, and it says "the exact shape of `MessageData` is still being discussed"
  (https://github.com/tc39/proposal-intl-messageformat). The repository was last pushed 2025-05-12 (GitHub API). No
  browser or Workers runtime ships `Intl.MessageFormat`; a library is needed for years yet. (Inference from Stage 1.)
- **`messageformat` 4.x is the JavaScript MF2 implementation.** Version 4.1.0, 2026-10-12; 4.0.0 was 2025-11-25;
  930,436 downloads a week; no runtime dependencies (npm registry). Its API is "current as of the LDML 48.2" spec
  (March 2026), it can serve as a polyfill for the proposed `Intl.MessageFormat`, and it exposes `MessageFormat`,
  `parseMessage`, `stringifyMessage`, `validate` and `visit` (https://github.com/messageformat/messageformat/tree/main/mf2/messageformat).
  The ICU MF1 line continues separately as `@messageformat/core` 3.4.1 (npm registry).

Consequence: in late 2026 a team can author MF2 today, but only Paraglide (through its inlang plugins) and the bare
`messageformat` package treat it as a first-class format among the libraries below; FormatJS, Lingui, use-intl and
i18next (with `i18next-icu`) are ICU MF1. Nothing found says any of the four plans an MF2 switch (Not verified).

## Comparison table

Downloads are the week ending 2026-12-02. "Global" means the default usage reads a module-level current locale.

| Library | Latest, date | Weekly downloads | Health (GitHub) | Format | Authoring model | Key / param types | Outside React, no global | Catalogs and TMS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| i18next + react-i18next | 27.2.10 (2026-11-27); 18.0.3 (2026-11-19) | 36.6 M; 27.1 M | 8,674 stars, pushed 2026-12-01, 1 open issue | Own `{{x}}` JSON v4; ICU via `i18next-icu` 2.7.1 | Keys + JSON catalogs | Keys typed by declaration merging; selector API `t($ => $.ns.key)` | Yes: `createInstance`, `cloneInstance`, `getFixedT(lng)`; default export is a global | JSON native; most TMSs read it |
| FormatJS (`@formatjs/intl`, `react-intl`) | 6.2.1 (2026-11-23); react-intl 12.2.3 (2026-12-01) | 5.2 M; 4.8 M | 14,761 stars, pushed 2026-12-03, 6 open | ICU MF1 (`intl-messageformat` 12.2.1) | Ids + `defaultMessage` in source, extracted by `@formatjs/cli` 6.23.2 | Typed message values (`formatMessage<Values>`, TS 5.4+); key typing Not verified | Yes: `createIntl({locale, messages})` returns a plain object | JSON; CLI formatters for TMSs (Not verified which) |
| Lingui | 6.12.0 (2026-11-03) | core 2.7 M | 5,942 stars, pushed 2026-12-01, 59 open | ICU MF1 | Source strings via macros, extracted to catalogs, compiled | Via macros; key typing not a goal (Not verified) | `setupI18n()` gives instances; default `i18n` is a global | PO (`@lingui/format-po`), JSON, CSV |
| Paraglide JS (inlang) | 3.2.2 (2026-11-10); 3.0.0 2026-11-03 | 1.3 M | repo `opral/paraglide-js` (API returned nothing; Not verified) | inlang message format; MF2-shaped variants; ICU MF1 by plugin | Keyed messages compiled to one ESM function each | Keys and params compile-time typed | Server: `paraglideMiddleware` + `AsyncLocalStorage`; per-call locale Not verified for 3.x | inlang JSON, i18next JSON, XLIFF, ICU via plugins |
| use-intl (next-intl core) | 4.15.1 (2026-11-12) | 10.6 M | `amannn/next-intl` 4,399 stars, pushed 2026-12-03, 52 open | ICU MF1 | Keys + JSON catalogs | Typed via `AppConfig` augmentation (Not verified on the core page) | Yes: `createTranslator({locale, messages})`; "don't rely on global configuration" | JSON |
| typesafe-i18n | 5.27.1 (2026-02-11) | 86.7 K | Author died in 2023; repo moved to `codingcommons` | Own | Keyed TS dictionaries + generator | Fully typed | Yes (`i18nObject`) | TS files; JSON importer |
| Tolgee SDK | `@tolgee/core` 7.3.1 (2026-11-11), `@tolgee/react` 7.3.0 | 223 K; 135 K | `tolgee/tolgee-js` 261 stars, pushed 2026-12-02 | ICU MF1 | Keys, in-context editing against Tolgee's platform | Keys typed from exported data (Not verified) | `Tolgee()` instances (Not verified) | Tolgee platform; JSON, XLIFF, PO export (Not verified) |
| gt-react (General Translation) | 11.4.24 (2026-11-19) | 452 K | `generaltranslation/gt` 1,108 stars, pushed 2026-12-03, 157 open | Own (JSX children as source) | Source JSX wrapped in `<T>`, translated by GT's service | See report on GT | See report on GT | GT platform |
| Fluent (`@fluent/bundle`) | 0.19.1 (2025-04-02); `@fluent/react` 0.15.2 (2023-08-01) | 121 K; 16.6 K | 1,010 stars, pushed 2026-05-22, 88 open | Fluent FTL (MF2's main ancestor) | Keys + `.ftl` files | None built in | Yes: `new FluentBundle(locale)` | FTL; Pontoon, few others |
| messageformat 4 (MF2) | 4.1.0 (2026-10-12) | 930 K | 1,778 stars, pushed 2026-11-09, 23 open | MF2 (LDML 48.2) | Bring your own: keys + catalogs | None built in (compile-step would supply it) | Yes: `new MessageFormat(locale, source)` | Any; MF2 XLIFF mapping Not verified |
| wuchale | 0.26.7 (2026-09-19) | 13.5 K | 424 stars, pushed 2026-11-30, 29 open | Own; compiled to keyless arrays | Plain source text extracted at build, no code changes | N/A (no keys) | Server concurrency not documented | PO by default, JSON adapter |
| intlayer | 9.9.6 (2026-12-02) | 120 K | 868 stars, pushed 2026-12-03, 8 open | Own content declarations | Per-component `.content.ts` files | Typed | Not verified | Own; JSON export Not verified |
| Lingo.dev | 0.138.14 (2026-12-02) | 70 K | 5,397 stars, pushed 2026-12-02, 18 open | Translates other formats | CLI/compiler that machine-translates catalogs | N/A | N/A (a pipeline, not a runtime) | Many file formats (https://lingo.dev/en/compiler did not describe the compiler) |
| rosetta | 1.1.0 (2020-06-29) | 61 K | Unmaintained since 2020 | Own templates | Keys + objects | None | Yes, tiny instance | JSON |

Sources for the table, row by row, beyond the npm registry and GitHub API: i18next instance API
https://www.i18next.com/overview/api#createinstance; FormatJS https://formatjs.github.io/docs/intl/; Lingui v6
https://lingui.dev/releases/migration-6 and https://lingui.dev/ref/core; Paraglide https://paraglidejs.com/ and
https://cdn.jsdelivr.net/npm/@inlang/paraglide-js@3.2.2/README.md; use-intl
https://next-intl.dev/docs/environments/core-library; typesafe-i18n https://github.com/ivanhofer/typesafe-i18n; wuchale
https://github.com/wuchalejs/wuchale; messageformat https://github.com/messageformat/messageformat/tree/main/mf2/messageformat.
Tolgee, intlayer, Fluent and rosetta rows rest on registry and GitHub numbers only; their behaviour cells marked
"Not verified" were not read from their docs.

### Lint and extraction tooling

| Need | Tool | Status |
| --- | --- | --- |
| Hard-coded string in JSX | `eslint-plugin-i18next` 6.1.5 (2026-06-28), 2.57 M a week | ESLint plugin; under oxlint only through alpha `jsPlugins` (https://oxc.rs/docs/guide/usage/linter/js-plugins.html); not tested here |
| Lingui misuse, untranslated text | `eslint-plugin-lingui` 0.16.0 (2026-09-17), 567 K a week | Same; not tested |
| Extraction, unused and missing keys (i18next) | `i18next-cli` 1.96.1 (2026-12-01), 1.7 M a week; `i18next-parser` 9.4.0 | Maintained; `i18next-cli` is the newer one (npm registry) |
| Extraction (FormatJS) | `@formatjs/cli` 6.23.2 (2026-12-01), 1.2 M a week | Maintained |
| Missing translations, lint of messages (Paraglide) | `@inlang/cli` 3.9.0 (2026-12-03); `paraglide-js init` writes a `check:i18n` script (changelog, https://raw.githubusercontent.com/opral/paraglide-js/main/CHANGELOG.md) | Maintained |
| Biome / oxlint native i18n rules | None found | No native rule for hard-coded strings in Biome 2.6.10 or oxlint 1.96.0 was found (Not verified beyond a search of their plugin pages) |

In this repository a hard-coded-string law can also be a check in the repository's own CLI, as other laws are
(`CLAUDE.md`, "Commands only"; `docs/laws.md`), which avoids depending on alpha JS-plugin support at all.

### Tree-shaking, bundle cost and lazy loading with Vite

- **Paraglide** compiles each message to an ESM function, so "unused translations are eliminated by your bundler";
  but "unused-message tree-shaking alone does not remove inactive locales", and per-locale builds are experimental
  (https://paraglidejs.com/). A user testimonial there claims 40 KB to about 2 KB; the project says "There is no fixed
  percentage saving for every app" (same page). Since 3.x the Vite plugin uses virtual modules in builds and locale
  modules in dev (changelog, https://raw.githubusercontent.com/opral/paraglide-js/main/CHANGELOG.md).
- **i18next, use-intl, FormatJS** ship a runtime plus whole catalogs; per-locale and per-route splitting is done by
  the app (dynamic `import()` of a JSON file per locale and namespace, e.g. `i18next-resources-to-backend` 1.3.0,
  2.2 M a week, npm registry). FormatJS can precompile messages with its CLI to drop the parser (Not verified for
  12.x). Runtime sizes Not verified.
- **Lingui** compiles catalogs to JS at build time (`lingui compile`, the Vite plugin 6.12.0 requires Vite 6.3+), so
  no parser ships (https://lingui.dev/releases/migration-6).
- **messageformat 4** parses MF2 at runtime unless the app precompiles; its size is Not verified.

## Each library against this repository

**i18next.** The largest ecosystem by far and safe on a server when used as `createInstance` plus `getFixedT(lng)`
(https://www.i18next.com/overview/api#createinstance). Against this repository: its default export is a mutable global
that `changeLanguage` changes for everyone, so a law would have to forbid the default import; its own interpolation
format is not ICU or MF2 without a plugin; its key types come from declaration-merging the JSON resources, which puts
the type of the words outside the schema. It works, but it brings a plugin system and a second configuration model
next to Effect's. Falls away on fit, not on quality.

**FormatJS.** `createIntl({ locale, messages })` returns a plain object holding every formatter, recreated when the
locale changes (https://formatjs.github.io/docs/intl/): that is exactly a value an Effect `Layer` can build per
request and a `Context` service can hand out, with no global. ICU MF1 is the format most TMSs and General
Translation already accept (Not verified for GT). Its authoring model (ids with `defaultMessage` in source, extracted
by the CLI) can be bent to "words as data" with `defineMessages` tables. Message-value types exist; key typing is
weaker than Paraglide's. A real candidate.

**Lingui.** Well maintained (v6 2026-04-22, 6.12 on 2026-11-03), compiled catalogs, PO files that translators like,
and a lint plugin. But its centre is source strings in macros, its default `i18n` is a global, and independent
instances need `setupI18n` plus a `runtimeConfigModule` for the macros (https://lingui.dev/ref/core). Macros are a
Babel/SWC transform, a second compiler beside Vite and TypeScript 7. Falls away: its best feature, writing English
inline, is the opposite of this repository's words-set-once tables.

**Paraglide JS.** Keyed messages compiled to typed functions, so a missing key or wrong parameter is a type error
("Typos become compile errors", https://paraglidejs.com/), which matches a law culture; the generated functions run
anywhere JavaScript runs (the README lists vanilla JS/TS, https://cdn.jsdelivr.net/npm/@inlang/paraglide-js@3.2.2/README.md).
Catalogs can be XLIFF, i18next JSON or ICU through plugins. Two cautions. First, its documented server story is
`paraglideMiddleware` and `AsyncLocalStorage` (same README): it works on Workers with `nodejs_compat`, but the locale
then lives in Paraglide's store, not in an Effect service; whether 3.x message functions accept a per-call locale
(as 2.x did, from memory) is Not verified and is the first thing to check. Second, the `main` changelog records an
unreleased 3.3.0 that relicenses under "copyright General Translation, Inc." and makes `init` offer General
Translation as the machine-translation provider (https://raw.githubusercontent.com/opral/paraglide-js/main/CHANGELOG.md).
That reads as General Translation now owning Paraglide (Inference; the ownership change itself is Not verified). For
Benjamin, who has a GT account, it means Paraglide plus GT is one vendor's pipeline. A real candidate.

**use-intl core.** `createTranslator({ locale, messages })` and `createFormatter` take everything as arguments and
"don't rely on global configuration" (https://next-intl.dev/docs/environments/core-library); ICU MF1; 10.6 M a week,
mostly through next-intl. It is FormatJS's niche with a smaller API. It overlaps FormatJS too closely to keep both:
if the ICU path is chosen, the choice between the two is a detail (use-intl is lighter, FormatJS has the extraction
CLI and the larger tool chain).

**typesafe-i18n.** The closest prior art to "typed words as data", but its author, Ivan Hofer, is recorded as
"(1995-2023)" and the repository moved to `codingcommons` (https://github.com/ivanhofer/typesafe-i18n); one release in
2026 (5.27.1, 2026-02-11, npm registry). Falls away on maintenance.

**Tolgee.** Its value is the hosted in-context editor; the SDK is a client of that platform, at 223 K a week. Falls
away unless Benjamin chooses Tolgee as the TMS, which competes with his GT account.

**gt-react.** Covered by the General Translation report. Its model (JSX children as source, translated by GT's
service) is source-string authoring, the same mismatch as Lingui with the extra dependency on a service at build or
run time. Paraglide is the GT-aligned route that keeps keyed words.

**Fluent.** MF2's ancestor and a clean instance API, but `@fluent/react` has not released since 2023-08-01 and the
core since 2025-04-02 (npm registry); FTL is supported by few TMSs. Falls away; MF2 is its successor.

**messageformat 4 (MF2) with an own Effect service.** No dependencies, the stable Unicode standard, and the API that
`Intl.MessageFormat` will likely take (https://github.com/messageformat/messageformat/tree/main/mf2/messageformat).
It is a formatter, not a framework: catalogs, typing of keys and parameters, extraction and lint would be this
repository's own, built as a schema (each message a schema-described value), a `Context.Service` (`Words` or
`Locale`) and a check in the repository CLI. That is the most work and the best fit to schema-first Effect code, and
the words-as-data tables already exist (`packages/review/src/Region/ReviewWords.data.ts`). Only `:string`, `:number`
and `:integer` were Stable at CLDR 47; date and other functions were Draft
(https://blog.unicode.org/2025/03/unicode-cldr-47-release-messageformat-2.html), so their status at LDML 48 must be
checked before relying on them (Not verified). A real candidate.

**wuchale, intlayer, Lingo.dev, rosetta.** wuchale extracts plain text with no code changes into PO
(https://github.com/wuchalejs/wuchale): clever, 13.5 K a week, pre-1.0, server concurrency undocumented. intlayer is
young and puts content in per-component files, against shared word tables. Lingo.dev is a translation pipeline, not a
runtime, and its compiler page did not describe the compiler (https://lingo.dev/en/compiler). rosetta has not
released since 2020. All fall away.

## The real candidates

1. **Paraglide JS 3**: typed compiled functions, MF2-shaped messages, XLIFF, and General Translation built in. Risk:
   locale through `AsyncLocalStorage` rather than an Effect service, until per-call locale is confirmed.
2. **MF2 through `messageformat` 4 behind an own Effect service**: the standard, no global, words stay schema data;
   the repository builds types, extraction and lint itself.
3. **An ICU MF1 instance library (FormatJS `createIntl`, or use-intl `createTranslator`)**: the mature, TMS-friendly
   middle; no global; weaker key typing than Paraglide.

The others fall away for one of four reasons: a source-string authoring model against keyed word tables (Lingui,
gt-react, wuchale), a global-first runtime with its own plugin world (i18next), maintenance (typesafe-i18n, Fluent,
rosetta), or being a platform or pipeline rather than a library (Tolgee, Lingo.dev, intlayer).

None of the three decides the non-UI surfaces alone. The ontology's labels (`packages/ontology/src/Project.rules.ts`,
`const language = "en"`), schema `title`/`description` annotations and OpenAPI text are build-time data and need a
generator that reads the same catalogs; Effect's `SchemaIssue` formatter hooks are the seam for validation messages
(`~/YeeBois/references/effect/effect/packages/effect/SCHEMA.md`, lines 6590-6850). Any of the three can feed those,
since all three expose plain functions; that is covered by the other reports.

## Gaps

- Bundle sizes of each runtime were not measured. Not verified.
- Whether Paraglide 3.x message functions take a per-call `{ locale }` option. Not verified.
- Whether General Translation owns Paraglide (only the unreleased changelog's copyright line was read). Not verified.
- Whether `eslint-plugin-i18next` or `eslint-plugin-lingui` run under oxlint's alpha `jsPlugins`. Not tested.
- MF2 function stability at LDML 48 (date, time, currency). Not verified.
- Tolgee, intlayer, Fluent behaviour cells were not read from their documentation.

## What this leaves for Benjamin to decide

1. **Which message format do the catalogs use?**
   - MF2 (Unicode stable since CLDR 47; future `Intl.MessageFormat`). **Recommended**: authored once, it will not need
     a migration when the platform ships it, and Paraglide and `messageformat` 4 both speak it.
   - ICU MF1 (what FormatJS, Lingui, use-intl and most TMSs speak today).
   - The library's own format (i18next JSON v4, inlang native).
2. **Which runtime carries the words?**
   - Paraglide JS 3, with a spike first to confirm per-call locale so an Effect `Locale` service can pass it.
     **Recommended**: typed keys and parameters as compile errors suit `bun run check`, it runs in every package, and
     it lines up with his General Translation account.
   - `messageformat` 4 behind an own `Words` service, catalogs as schema data, own extraction and lint.
   - FormatJS `createIntl` (or use-intl `createTranslator`) built per request in a `Layer`.
3. **Where does the current locale live on the server?**
   - In an Effect `Context` service set per request, passed explicitly to message functions. **Recommended**: no
     ambient state, testable, and the same service feeds the 18 `Intl.NumberFormat` calls.
   - In the library's `AsyncLocalStorage` store (Paraglide's default), bridged from the Effect service.
4. **How is "no hard-coded string" enforced?**
   - A check in the repository's own CLI, run by `bun run check`. **Recommended**: matches how other laws are
     enforced and does not depend on oxlint's alpha JS plugins.
   - `eslint-plugin-i18next` (or `eslint-plugin-lingui`) loaded through oxlint `jsPlugins`, after a test.
   - No lint; review only.
