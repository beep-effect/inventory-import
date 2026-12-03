---
type: Research
title: "Effect's docgen: what it parses, checks and prints, and what it cannot do"
description: "@effect/docgen 4.2.0 read from source at Effect commit 07c9262e (docgen last touched b16fde22, 2026-12-02): export kinds, overloads, tags, checks, config, Markdown output, example runs, monorepo wiring, held against Benjamin's documentation wishes. Notes that Effect's own CI now gates JSDoc with @effect/jsdocs and @effect/doctest, not docgen."
from: explorations/documentation
---

# Effect's docgen

Read from `~/YeeBois/references/effect/effect/packages/tools/docgen` (package `@effect/docgen` 4.2.0,
`package.json:3`), checkout at commit `07c9262e` (2026-12-03); the docgen folder was last changed in `b16fde22`
(2026-12-02, `git log -1 -- .`). Nothing was installed or built. One probe was run: `node -e` against docgen's own
`doctrine` dependency, to see what it does with `@param`, `@returns` and `@typeParam` (result in "Tags" below).
All paths below are relative to that folder unless they start with `packages/` or `~`.

Source size (`wc -l src/*.ts README.md schema.json`): Parser 734, Core 625, Configuration 379, Printer 375,
Domain 348, CLI 244, Checker 244 (2,949 for these seven), plus `bin.ts` 22, `index.ts` 28, README 157, schema 113:
3,269 in all. Tests: 93 `it`/`it.effect` cases (Parser 60, Core 14, Configuration 12, Checker 7;
`grep -cE '\bit(\.[a-z]+)*\(' test/*.ts`). [Checker's correction: the report had said 3,353 lines and 101 cases,
which neither count reproduces.] The README credits `docs-ts` as its ancestor (`README.md:29-31`).

## How a run goes

`Core.program` (`src/Core.ts:596-625`): glob `srcDir/**/*.ts` minus `exclude` (`Core.ts:70-82`), parse every file
into a `Domain.Module` with ts-morph (`Parser.ts:725-734`), then fork two fibers in parallel: one checks the
modules and then type-checks and runs the examples, the other writes the Markdown (`Core.ts:602-622`). The run
fails if either fails. Parsing uses ts-morph 28.0.0 (`node_modules/ts-morph/package.json:3`, `package.json:68`),
whose bundled compiler is TypeScript 6.0 (`@ts-morph/common/dist/typescript.js`, `versionMajorMinor = "6.0"`), not
the peer `typescript`, built with `strict: true, moduleResolution: "node"` merged with `parseCompilerOptions` (`Parser.ts:692-717`).

## What it parses

One `Domain.Module` per file holds seven lists (`Domain.ts:96-133`): classes, interfaces, functions, type aliases,
constants, exports, namespaces. Only exported declarations are kept, and a block tagged `@internal` or `@ignore` is
dropped (`Parser.ts:117-119`), except on re-exports: `parseExportSpecifier` and `parseExportStar` never call
`shouldIgnore`, so an `@internal` `export { x } from` or `export * from` is still printed and checked
(`Parser.ts:375-408`).

| Kind | What is taken | Where |
| --- | --- | --- |
| Interface | the whole declaration text as the signature (`id.getText()`), so member comments appear only as raw text inside the code block | `Parser.ts:121-137` |
| Function | `export function` and an exported `const` whose initializer is a function expression or arrow | `Parser.ts:241-283` |
| Constant | an exported `const` whose initializer is **not** function-like | `Parser.ts:350-373` |
| Type alias | `type Name<params> = <type node text>` | `Parser.ts:285-322` |
| Class | constructor signature, instance and static methods, non-static non-private properties | `Parser.ts:483-625` |
| Export | each `export { a } from`, and `export * [as ns] from` with a generated description | `Parser.ts:375-431` |
| Namespace | its interfaces, type aliases and nested namespaces only | `Parser.ts:433-478` |
| Module doc | the `/** */` before the first statement | `Parser.ts:630-641` |

Consequences for how Effect code is written:

- **A `dual` export is a Constant, not a Function.** Effect writes `export const map: { <A, B>(f…): …; <A, E, R, B>(self…, f…): … } = internal.map`
  (`packages/effect/src/Effect.ts:2581-2584`). The initializer is an identifier, not a function expression, so
  `parseConstants` takes it (`Parser.ts:359-363`). `packages/effect/src/*.ts` holds 916 `= dual(` calls (grep count).
- **Signatures are the checker's type text**, printed on one line with `NoTruncation` (`Parser.ts:158-167`). Comments
  inside a type literal do not survive that, so JSDoc written on one call signature of a `dual` is lost. The
  comments are there to read: a probe with TypeScript 6.0.3 (`ts.getJSDocCommentsAndTags` on each
  `CallSignatureDeclaration` of `export const map: { /** Data-last. */ <A,B>(…): …; /** Data-first. */ <A,B>(…): … }`)
  returned each signature's own block; docgen simply never asks.
- **`export declare const x: T` is skipped**: both the function and constant filters require an initializer
  (`Parser.ts:255`, `Parser.ts:360`).
- **Not parsed at all**: enums, `export default`, functions and constants inside a namespace, getters and setters,
  static properties (`Parser.ts:532-543`), and a class's `extends` clause (the class signature is only
  `declare class Name<T> { constructor }`, `Parser.ts:562-581`). A `class X extends Schema.Class<X>(…)({ fields })`
  therefore prints no fields.
- `@internal` on a property inside a type is cut out of the printed type text by string replacement
  (`Parser.ts:169-183`).

### Overloads

Each overloaded function, and each overloaded class method, is one entry whose JSDoc is the **first overload's**
(`Parser.ts:185-189`, `Parser.ts:485-488`); every overload's signature is joined into one type literal. The test
"should handle overloadings" shows the output: one heading, one description, one signature
`{ (a: Int, b: Int): …; (a: number, b: number): … }` (`test/Parser.test.ts:738-764`). The README states it: "No,
`docgen` will use the documentation provided for the first overload" (`README.md:151-153`). No overload's own JSDoc
reaches the output.

## Tags

`parseComment` runs `doctrine.parse(text, { unwrap: true })`, groups tags by title and keeps **only each tag's
`description` string** (`Parser.ts:63-89`). `Domain.Doc` names seven fields (description, since, deprecated,
examples, category, throws, sees) and also keeps every tag, named ones included, in a `tags` record
(`Parser.ts:103-115`, `Domain.ts:47-88`).

| Tag | What docgen does with it | Where |
| --- | --- | --- |
| `@since` | required when `enforceVersion` (default `true`); printed as `Since v<x>`; any text accepted, no semver check | `Checker.ts:59-68`, `Printer.ts:102-107` |
| `@category` | groups exports under `# <category>` on the page; untagged → `utils`; several values joined with `, `; never checked | `Printer.ts:281`, `Printer.ts:318-325` |
| `@example` | each printed as `**Example**` + a `ts` fence; its fences type-checked and optionally run | `Printer.ts:95-100`, `Core.ts:241-246` |
| `@deprecated` | title struck through; **the deprecation message is not printed** | `Printer.ts:120-124` |
| `@throws` | printed as a **Throws** list | `Printer.ts:93` |
| `@see` | printed as a **See** list; `{@link x label}` becomes `` `label` `` | `Printer.ts:126-131`, `test/Parser.test.ts:352-385` |
| `{@link}` in a description | replaced by backticked text; no link, no target check | `Printer.ts:39-44`, `Printer.ts:60-70` |
| `@internal`, `@ignore` | entry dropped | `Parser.ts:117-119` |
| `@param`, `@returns`, `@typeParam`, `@stability`, any other | kept in `Doc.tags`, never read by the printer or the checker | `Parser.ts:113`, `Printer.ts:143-159` |

The probe of docgen's `doctrine` on a block with `@param self the input`, `@param {number} n count`,
`@returns the result`, `@typeParam A element`: doctrine yields `{title:"param", name:"self", description:"the input"}`;
`parseComment` keeps only `"the input"`, so **the parameter name is discarded** (`Parser.ts:79-84`). `@typeParam`
comes back as a generic tag with `description: "A element"`, the name not split out.

## Checks

`Checker.checkModules` (`Checker.ts:215-244`) runs three checks, each gated by a switch, on functions, classes,
constants, interfaces, type aliases, namespaces and exports (`Checker.ts:28-71`):

1. `enforceDescriptions` (default `false`): a description exists (`Checker.ts:37-45`).
2. `enforceExamples` (default `false`): at least one `@example` **tag** (`Checker.ts:48-56`). A fence written in
   the description, as Effect writes `**Example** (Title)` blocks, does not count.
3. `enforceVersion` (default `true`): at least one `@since` (`Checker.ts:59-68`). Class members are exempt
   (`Checker.ts:99-107`).

The module's own doc block is never checked (`checkModule` does not pass `module.doc`, `Checker.ts:215-234`). There
is no check of category presence or values, tag order, section headings, link targets, `@param` names against the
signature, `@since` format, or staleness. Errors carry a Babel code frame at the declaration (`Checker.ts:13-21`).

The other check is the examples' compile (below): a `tsc` failure fails the run (`Core.ts:394-398`).

## Configuration

`docgen.json` is decoded with `ConfigurationSchema` (`Configuration.ts:45-106`), published as `schema.json`
(113 lines; `additionalProperties: false`). Fourteen keys:

| Key | Default | Note |
| --- | --- | --- |
| `projectHomepage` | `homepage` in `package.json` | `Configuration.ts:288` |
| `srcLink` | `<homepage>/blob/main/src/` | the `[Source]` link base, `Configuration.ts:289` |
| `srcDir` / `outDir` | `src` / `docs` | |
| `theme` | `mikearnaldi/just-the-docs` | Jekyll remote theme, `Configuration.ts:29` |
| `enableSearch` | `true` | written to `_config.yml` |
| `enforceDescriptions` / `enforceExamples` / `enforceVersion` | `false` / `false` / `true` | |
| `tscExecutable` | `tsc` | for the examples' compile |
| `runExamples` | `false` | run with `tsx`; missing from the README's interface (`README.md:113-128`) though in the schema |
| `exclude` | `[]` | globs |
| `parseCompilerOptions` / `examplesCompilerOptions` | `{}` (falls back to a built-in default) | an object or a tsconfig path, read with `tsconfck` (`Configuration.ts:203-254`) |

Every key but `tscExecutable` is also a CLI flag (`CLI.ts:21-157`; `--homepage`, `--srcLink`, `--src`, `--out`,
`--no-enforce-version`, `--disable-search`, `--run-examples`, `--parse-tsconfig-file`, …), and the flag falls back
to an environment variable `DOCGEN_<CONSTANT_CASE>` of its config key (so `DOCGEN_SRC`, `DOCGEN_OUT`), which beats
`docgen.json` (`Configuration.ts:360-379`). `tscExecutable` has no flag and no environment variable: it comes from
`docgen.json` or is `tsc` (`Configuration.ts:339-342`). Precedence is inconsistent: for `srcDir`, `outDir` and
`runExamples` the `docgen.json` value beats the flag (`Configuration.ts:324-337`). [Checker's correction: the
report had said every key is a flag.] The source carries
`// TODO: this is invoked twice` on the config reader (`Configuration.ts:187`).

## Examples: how they are compiled and run

`getExampleFiles` (`Core.ts:223-341`) collects fenced blocks from both the description and each `@example` tag of
every module, class, member, interface, type alias, constant, function, namespace and export. A fence counts when
its info string starts with `ts` or `typescript` and does not contain `skip-type-checking` (`Core.ts:192-218`); an
unclosed fence is a warning, not an error (`Core.ts:200-205`). Each becomes
`<outDir>/examples/<n>-<module-path>-<kind>-<name>-<i>.ts` (`Core.ts:251-259`), plus an `index.ts` importing all of
them (`Core.ts:346-356`) and a `tsconfig.json` from `examplesCompilerOptions` (`Core.ts:439-452`). Then
`tsc --noEmit --project <that tsconfig>` (`Core.ts:375-399`); with `runExamples`, `tsx --tsconfig … index.ts`, all
examples in one process (`Core.ts:404-430`); the folder is deleted before and after (`Core.ts:131`, `Core.ts:149`).
Assertions are whatever the example calls (the README suggests Node's `assert`, `README.md:99`). Output of a run is
not captured into the docs, whatever the schema's `runExamples` description says (`Configuration.ts:87-91`).

## What it prints

Markdown only, for a Jekyll site with the just-the-docs theme. Files (`Core.ts:454-593`):

- `<outDir>/index.md` (front matter `title: Home`, `nav_order: 1`) and `<outDir>/modules/index.md` (`title: Modules`,
  `has_children: true`, `permalink: /docs/modules`, `nav_order: 2`), written only if absent (`Core.ts:96-110`,
  `Core.ts:462-498`).
- `<outDir>/_config.yml`: `remote_theme`, `search_enabled`, `aux_links`; an existing file is patched by regex
  (`Core.ts:500-547`).
- `<outDir>/modules/<path>.ts.md` per source module, all `*.ts.md` deleted first (`Core.ts:582-593`).

A module page (`Printer.ts:312-362`, `Core.ts:560-580`): front matter `title: <file name>`, `nav_order: <index>`,
`parent: Modules`; `## <Module> overview` with the module description; a `## Exports Grouped by Category` table of
contents from `@effect/markdown-toc`; then one `# <category>` per category, sorted by name, each export sorted by
name. Each entry prints, in this fixed order (`Printer.ts:151-158`): heading (`##`, `###` for members and nested
namespace items, `####` from the second nesting level, `Printer.ts:109-118`; struck through if deprecated, suffixed `(class)`, `(interface)`, `(type alias)`, `(namespace)`,
`(method)`, `(static method)`, `(property)` or `(namespace export)`), description, **Throws**, each **Example**,
**See**, **Signature** (a `ts` fence), `[Source](<srcLink><file>#L<line>)` (`Printer.ts:133-141`), `Since v<x>`.
The source link uses only the file's base name (`getBaseName()`, `Printer.ts:139`) on a `blob/main` default
(`Configuration.ts:289`), so a module in a subfolder links to the wrong path and no link is pinned to a commit.
Under the default theme every fence's info string in a description is cut to its first word
(`Printer.ts:50-58`, `:66-68`): Effect's `ts import.meta.vitest` prints as `ts`.
The whole page goes through Prettier at print width 120 (`Printer.ts:342-375`).

There is **no JSON or other machine-readable model**: `Domain.Module` lives in memory and only Markdown is written
(`Core.ts:454-460`). There is no HTML output; HTML is left to Jekyll and the theme.

## How it is wired in the Effect monorepo

- docgen moved into the monorepo with v4 (`CHANGELOG.md:179`: "`@effect/docgen` now lives in this repository") and
  is a root devDependency (`package.json:53` of the repo root).
- **Effect does not run it on itself.** `find . -name docgen.json -not -path "*/node_modules/*"` counts 0; no root
  script calls `docgen` (root `package.json:5-41`). Its own tests run as a Vitest project (`vitest.config.ts:261`).
  A different, private tool does run: `@effect/ai-docgen` ("Generates docs for the clankers",
  `packages/tools/ai-docgen/package.json:5-7`), root script `ai-docgen` = `effect-ai-docgen ai-docs/src -o LLMS.md`
  (root `package.json:37`), and CI fails when its output is not committed (`check.yml:33-38`). Not read further;
  it is the agent-facing counterpart to an API reference.
- What gates Effect's JSDoc in CI is `pnpm jsdocs --check` (`.github/workflows/check.yml:29`), the private
  `@effect/jsdocs` tool configured by `jsdocs.config.json` (output `.data/jsdocs.json`), and `pnpm doctest`
  (`check.yml:309-320`), which runs fences marked `ts import.meta.vitest` as Vitest tests (`vitest.docs.ts`,
  `packages/tools/doctest/README.md`).
- TypeScript: docgen pins `typescript ^6.0.3` as a devDependency and a peer range `>=5.8.2 <7.0.0`
  (`package.json:73`, `:81`; installed 6.0.3); the repo root is on `typescript ^7.0.2` (root `package.json:87`,
  installed 7.0.2) and type-checks with `effect-tsgo` (root `package.json:24`). Docgen's peer range excludes the
  root's own TypeScript.
- How effect.website consumes any of this was not found in source: the website is not in the local references, and
  a grep for `jsdocs.json` finds only `jsdocs.config.json` and the tool's test. The published reference itself
  (fetched 2026-12-03: https://effect.website/docs/v4/api/effect/Effect) shows, per export, an anchored heading,
  `Since`, a source link pinned to a commit, a short line, **When to use** / **Details** / **Gotchas** / **See**
  subheadings with See entries as hyperlinks to other exports, a signature with a `dual`'s forms in one
  `declare const` block, and titled examples with `// =>` output, grouped by category (`#category-collecting`).
  docgen's Markdown cannot produce that page (no sections, links flattened to backticks, `blob/main` links), so the
  site is built from something else, most likely the `@effect/jsdocs` model; the page does not say which. Not
  verified. The package index (`/docs/v4/api`) lists `@effect/docgen` only as a Tooling package.

### The tool Effect does run: @effect/jsdocs (read in part)

Outside this report's subject, but it is where Effect's documentation standard actually lives, and it matches
Benjamin's examples. `packages/tools/jsdocs/src/Jsdocs.ts` is 3,598 lines; I read lines 1-500, 1100-1230,
1470-1575 and grepped the rest. It:

- Writes a **JSON model**: one `JSDocApi` record per public API with `id`, `kind`, `apiFqn`, `signature`, source
  range, a sectioned description `{ short, whenToUse, details, gotchas }`, titled examples, tags and import guidance
  (`Jsdocs.ts:96-101`, `:109-113`, `:380-410`). It skips work when an input hash matches (`bin.ts`).
- **Validates the section layout**: the headings `**When to use**`, `**Details**`, `**Gotchas**` in that order, at
  most once, before examples (`Jsdocs.ts:1106`, `:1180-1200`); a one-paragraph short description; exactly one blank
  line between sections; **When to use** must start "Use to", "Use when", "Use as" or "Use with" (`:1110`,
  `:1218-1228`); examples as `**Example** (Title)` with unique titles (`:1165-1176`).
- **Resolves `@see {@link}` targets** to public APIs (`Resolved` / `Unresolved: not-found | ambiguous`,
  `Jsdocs.ts:327-343`) and reports `unresolved-link`, `url-link`, `undocumented-see-target` (grep lines 2737-2755).
- **Allows only** `@deprecated`, `@see`, `@stability`, `@category`, `@since` on a declaration (plus `@default` on a
  member), in that order (`Jsdocs.ts:480-487`, `:1486-1530`). `@example` is refused ("use a canonical **Example**
  (Title) section", `:1497-1501`) and so is every other tag, **`@param`, `@returns` and `@typeParam` included**. It
  requires `@category` and a semver `@since` on each declaration (`:1557-1575`). 37 distinct diagnostic codes, 64
  call sites (grep).
- Counts in `packages/effect/src/*.ts` (grep, 149 files): `@param` 0, `@returns` 0, `@example` 18,
  `**Example**` 3,129 lines (3,009 of them at `^ \* \*\*Example\*\*`, the rest indented inside namespaces),
  `@stability` 5,183.
- For a `dual`, it reduces the call signatures to representative ones keyed by shape, including whether the
  signature returns a function (`"curried"` vs `"direct"`, `Jsdocs.ts:2981-2995`, `:3015-3030`). It still keeps one
  description per export; I did not find per-signature JSDoc in what I read.

Benjamin's cited blocks follow this layout: `DateFromString` has the short line, **When to use**, **Details**, three
`@see {@link …}`, then `@stability stable`, `@category schemas`, `@since 3.10.0` (`packages/effect/src/Schema.ts:9718-9744`);
`StringFromUriComponent` has **Details** and `**Example** (Decoding URI component strings)` with a
`ts import.meta.vitest` fence (`Schema.ts:10455-10492`).

## What docgen cannot do that Benjamin's wishes need

| Wish | docgen today |
| --- | --- |
| Each overload of a `dual` documented separately | No. One entry, first overload's JSDoc (`README.md:151-153`); a `dual` const's per-signature comments are lost in the type text (`Parser.ts:158-167`). |
| Strict layout: **When to use**, **Details**, **Gotchas**, **Example (…)** | No. The description is one opaque string (`Domain.ts:48`); nothing reads headings. `@effect/jsdocs` does this. |
| `@see` / `@link` used deliberately and checked | No. Links become backticked text (`Printer.ts:39-44`); no target resolution. `@effect/jsdocs` resolves them. |
| Consistent `@param`, `@returns`, `@typeParam` | Parsed but never printed or checked, and the `@param` name is thrown away (`Parser.ts:79-84`, probe above). `@effect/jsdocs` forbids all three. |
| `@since` consistent | Presence only, any text (`Checker.ts:59-68`). |
| A semantic `@category` taxonomy | Free text, default `utils`, never checked (`Printer.ts:281`). |
| Examples that are meaningful and kept working | Type-checked; run only with `runExamples`, all in one `tsx` process; no assertion convention, no per-example result (`Core.ts:404-430`). |
| A stale-doc loop | Nothing: no model to diff, no staleness or path/date check. |
| Schema and Alchemy annotations as a source | Not read. Class signatures omit `extends`, so a `Schema.Class` prints no fields (`Parser.ts:562-581`). |
| HTML site | No; Markdown for Jekyll just-the-docs only (`Core.ts:462-547`). |
| A machine-readable model for an "effect ui" site | No JSON output (`Core.ts:454-460`). `@effect/jsdocs` writes one. |

## What I did not read

- docgen: `src/bin.ts`, `src/index.ts`, `src/internal/`, `CHANGELOG.md` beyond two grep hits, the bodies of
  `test/Core.test.ts`, `test/Configuration.test.ts`, `test/Checker.test.ts` and most of `test/Parser.test.ts`
  (read 350-385 and 580-764).
- `@effect/jsdocs` beyond the line ranges named above, and its tests; `@effect/doctest` beyond its README's first
  60 lines and `vitest.docs.ts`.
- effect.website's source (not present locally), so how the site consumes docs is unknown.
- beep-effect's extended docgen. `find` lists `.beep/docgen` folders in at least 10 beep-effect packages and apps;
  I opened none of them. Its differences from Effect's docgen belong in a separate report.
- https://ui.effect.website/ was fetched by the checker (2026-12-03): it is the "Introducing Effect UI" launch
  article (public preview, 2026-11-26) for a frontend library on Effect and the Elm Architecture, with live examples;
  it is not an API reference and says nothing of how API docs are produced. "A reference on effect ui" therefore
  means a site built with Effect UI, rendered from whatever model the doc tool emits; docgen emits none.

## Questions for Benjamin

1. **What should the inventory-import documentation tool be built from?**
   - (a) **Model on `@effect/jsdocs`: extract a JSON model (sections, titled examples, resolved `@see`), check it,
     and render the site from the model (Recommended).** It already validates the section layout and resolves links,
     and a model is what a site, an agent loop and staleness diffs all read; docgen has none of the three. Effect's
     own published reference shows the sections and linked See entries that docgen's Markdown cannot carry.
   - (b) Extend beep-effect's docgen fork further. Keeps one tool across repos, but every wish above is new work on a
     parser that throws away overload docs and `@param` names.
   - (c) Use docgen as is for Markdown now and decide later. Cheapest today; produces a site without the layout or
     link checks he asked for.

2. **`@param`, `@returns`, `@typeParam`: Effect forbids them; he asked for "consistent use" of them
   (`CAPTURE.md:33`) and also for Effect's layout. Which rule wins for a `dual`'s parameters?**
   - (a) **Require them where the signature has the thing, and check each name against the signature
     (Recommended).** His stated wish, and a name check is the only thing that keeps them from going stale.
   - (b) Forbid them as Effect does, and put parameter meaning in **Details**. Matches the upstream check exactly;
     loses per-parameter text.
   - (c) Allow but do not require. Inconsistent, which he named as a worry.

3. **Where do per-overload docs of a `dual` live?**
   - (a) **A JSDoc block on each call signature inside the exported type literal, with the export's own block as the
     summary (Recommended).** Keeps one export and one name; needs an extractor that reads per-signature comments,
     which neither docgen nor the part of `@effect/jsdocs` I read does. TypeScript 6.0.3 does return each call
     signature's own block for this shape (checker's probe, "Consequences" above).
   - (b) One block per export with a titled **Example** per form (data-first, data-last). Works with `@effect/jsdocs`
     today; the forms are not documented separately.
   - (c) Split each form into its own named export. Separate docs for free, at the cost of the `dual` API shape the
     repository's laws require.

4. **How are examples written and run?**
   - (a) **`**Example** (Title)` in the description with fences run by a doctest runner as tests, with `// =>`
     assertions (Recommended).** This is his cited `Schema.ts` form and what Effect's CI runs (`check.yml:309-320`).
   - (b) `@example` tags type-checked by docgen, run optionally with `tsx`. Already works with docgen; no assertions,
     one process, and `@effect/jsdocs` refuses the tag.
   - (c) Type-check every fence, run none. Cheapest; an example can compile and still show the wrong result.
