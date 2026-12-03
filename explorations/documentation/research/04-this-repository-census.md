---
type: Research
title: This repository's documentation, counted
description: What inventory-import's own rules say about JSDoc, module headers and comments, which of them a command enforces, and a census of the 1,500 source modules under apps/ and packages/ at 79d29c24, covering export coverage, every tag in use, the @category values, dual overloads, examples, line comments and the stale-prone content in comments, with each unresolved path classified.
tags: [documentation, census, research]
---

# This repository's documentation, counted

Read on 2026-12-03 in the worktree `.claude/worktrees/documentation` at `79d29c24` (branch `documentation/exploration`,
cut from `origin/main`). Every count below comes from a throwaway census that is not committed. It parsed each file
with the TypeScript compiler API that ts-morph bundles, collected every comment through the leading and trailing
comment ranges of each node, and counted top-level `export` statements. Grep cross-checks are given where they were
run.

## What was measured, and what was left out

- **In scope: 1,500 code files** (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`) that git tracks
  under a `src/` folder anywhere in `apps/` or `packages/`. That includes `packages/tooling/tool/cli/src` (the
  repository's CLI, the "tooling") and `apps/inventory/cli/src`. Together they hold 267,583 lines.
- **Left out:**
  - 826 code files outside `src/`: tests, `test/support`, and the one or two config files each workspace has.
  - 3 generated files (`generated/`, `*.gen.*` or `*.d.ts`).
  - 61 of the kit's hashed files. Those are the `files` entries of the four `vendor.json` manifests under
    `packages/foundation/`, which the laws also skip (`leavesHashedKit`,
    `packages/tooling/tool/cli/src/commands/Laws/internal/kit.ts:1-9`).
  - `vendor/` and `node_modules/`.
- **Counted but reported apart:** the vendored ui components and hooks
  (`packages/foundation/ui-system/ui/src/components/` and `.../hooks/`), which `docs/standards/idioms.md:79-81` names
  as exempt from the header rule.
- **Not read:**
  - Test files.
  - Markdown, except the rule pages named below.
  - `docs/laws.md` beyond the laws about comments, headers and doc examples.
  - The `goals/reference-grade/PLAN.md` steps after step 10, apart from the lines grep returned.
  - beep-effect's docgen and Effect's `Schema.ts`. Sibling reports cover those.
- **Tools:**
  - The worktree has no `node_modules`. The census read the primary clone's `node_modules` (read only) for the
    parser.
  - Nothing was installed and nothing in the primary clone was changed.

## The rules as written

| Rule | Where | Held by |
| --- | --- | --- |
| Every export in a contract, domain or host package, `src/api` and `src/server` has a JSDoc block: what it is for, then the rule it protects; never restate the type | `docs/building.md:230-231`, `docs/standards/engineering.md:134-135` | Review only: "Check: read the exports of a changed file" (`engineering.md:135`). No law reads export JSDoc. A search of `packages/tooling/tool/cli/src` for an export-doc check found none. |
| Every exported schema has `.annotate({ description })`; `annotateKey` with `messageMissingKey` on optional or unclear API fields | `docs/building.md:232-234`, `engineering.md:136-139` | The OpenAPI document "has a description on each schema" (`engineering.md:139`), a review check |
| `@example` on exported pure helpers whose use is not obvious, with a real value from the sample data | `docs/building.md:235`, `engineering.md:135` | Review |
| Every source module opens with a JSDoc header that ends in `@packageDocumentation`, never with `//`, and has no `@since` | `docs/building.md:236-240`, `docs/standards/idioms.md:52-81` (ID-2), `docs/laws.md:145-150` | `module-headers:check`, a law in `bun run check`: `packages/tooling/tool/cli/src/commands/Laws/IdiomRules.check.ts:58-67` (`leavesHashedKit: true`), logic in `Laws/internal/idiomsCode.ts:251-294` (`isHeader` at `:265`, `headersBroken` from `:294`) |
| Explain *why* and what was rejected; no commented-out code; no `TODO` without a name and a reason; no `@author` | `docs/building.md:242-243` | Review |
| `@category` and `@since` only on the exports of a model's block files, "and nowhere else" (decision 18 of module-taxonomy, 2026-11-28) | `docs/building.md:243-245`, `idioms.md:55-56` | Nothing. The census below finds both tags far outside block files. Decision 18 (`explorations/module-taxonomy/DECISIONS.md:397-404`) was asked when the tags sat in 50 files of `packages/catalog/model/src` and records "no other package's files carry them"; it rejected both "Tags on every export, everywhere" and "strip them". Today 537 in-scope files carry `@category`. |
| No comment turns off a linter or compiler rule | `docs/laws.md:163-171` | `silenced:check` |
| No `throw` or `try` statement, in code or in the code of a doc comment's `@example` or fence | `docs/standards/no-try.md:59-64`, `docs/standards/no-throw.md:55` | `try:check` and `throw:check`. `Laws/internal/tryCode.ts:294-330` (`examplesOf`) parses each example as a module. This is the only command that reads an example's code at all. |
| Docgen-grade JSDoc ("categories, versions, examples that compile") "is what production would add" | `engineering.md:140` | Stated as out of scope |
| Effect's E11 (`@since` and `@stability` on every public module, `@category` on every export) and E12 (strip `@internal`) | `docs/standards/internals.md:206-208` | Declined in the public-surface audit: "Not part of this audit"; E12 because "Nothing here is published or emits" |

The goals:

- **public-surface** settles exports and `internal/` but leaves doc tags out (`internals.md:206`).
- **reference-grade** asks for a generated map, `docs/reference.md`, written by a command from the module kinds,
  laws and standards. Its step 10 is "todo" (`goals/reference-grade/PLAN.md:29`). Its SPEC asks that "every rule of a
  standard names its check, or says a person judges it" (`goals/reference-grade/SPEC.md:34`, `:135-136`). Neither
  goal reads JSDoc.

## Exports and their JSDoc

- **8,794 exported declarations**, counted one per variable declarator. Another 140 `export { … }` statements are
  re-exports and are not counted.
  - 1,690 of the 8,794 are `export declare namespace X { Encoded }` blocks, which the schema rules require.
- **8,249 carry a JSDoc block** (93.8%). Without the namespaces: 6,690 of 7,104 (94.2%).
- **545 have none:**
  - **246** in the vendored ui components (41 of their 287 exports are documented).
  - **299** in our own code. The largest counts are `packages/catalog/web` 113, `packages/tooling/tool/cli` 73,
    `packages/catalog/domain` 39, `packages/catalog/host` 30, `packages/review` 18 and `packages/foundation/ui-system/ui`
    outside the vendored folders 9.
  - **The written rule** (contract, domain or host packages, `src/server`) is broken at least 70 times:
    `catalog/domain` 39, `catalog/host` 30, `catalog/contract` 1. One instance is
    `packages/catalog/domain/src/CatalogRows.memory.ts:28` (`export class MemUpload`). In `src/server` there is
    `apps/inventory/src/server/Model.route.ts:146`.
- **By kind, undocumented:**
  - 131 variable statements.
  - 123 function declarations. Many are overload signatures, which the census counts one by one.
  - 93 type aliases, 38 interfaces, 27 classes, 2 default exports.
  - 131 `export declare namespace` blocks (1,559 of the 1,690 have a JSDoc block). Checker's note: the first version
    of this list left these out, so its kinds summed to 414, not 545.
- **Module headers:** 1,437 JSDoc blocks carry `@packageDocumentation`. All 64 files without one are vendored ui
  components (`xargs grep -L @packageDocumentation`), so the header law holds.
- **Schema annotations**, by grep over the 1,500 files, counting lines: 1,015 `.annotate(`, 3,705 `annotateKey(`,
  6,241 `description:`, 392 `identifier:`, 144 `title:`, 106 `examples:` and 35 `messageMissingKey`. These are a
  documentation source that already exists beside the JSDoc.

## JSDoc tags in use

There are 13,815 JSDoc blocks in all: 1,437 headers, 8,249 on exports, and the rest on members and unexported
declarations. Block tags, counted at the start of a line:

| Tag | Count | Note |
| --- | ---: | --- |
| `@category` | 2,935 | 60 distinct values (below) |
| `@since` | 754 | in 164 files; every one reads `0.0.0` |
| `@example` | 716 | 82 fenced blocks in all; most examples are one line, e.g. `@example skipKeyOf({ rowNumber: 8, part: 2 }) // "row-8.2"` (`packages/catalog/domain/src/Draft/ImportBatches.rules.ts:85`) |
| `@param` | 73 | |
| `@returns` | 50 | |
| `{@link …}` (inline) | 172 | no `{@linkcode}` or `{@linkplain}` |
| `@see` | 1 | |
| `@packageDocumentation` | 1,434 tag lines (1,437 blocks hold it, a few inline in one-line headers; 1,436 files) | |
| `@typeParam`, `@internal`, `@deprecated`, `@author`, `@throws` | 0 each | |

Bold section headers inside JSDoc, Effect's layout, from grep in 150 files (322 lines in all; `xargs grep -hE
'^\s*\*\s*\*\*(Details|Example|Gotchas|When to use)\*\*'` over the in-scope list):

| Header | Count |
| --- | ---: |
| `**Details**` | 207 |
| `**Example** (…)` | 80, e.g. `apps/model/src/Bindings.rules.ts:41` |
| `**Gotchas**` | 35 |
| `**When to use**` | 0 |

66 of the `Example` and `Gotchas` lines are in `packages/catalog/domain`.

**`@category`, the 60 values:**

| Count | Values |
| ---: | --- |
| 100 or more | models 873, schemas 619, rules 544 |
| 20 to 99 | errors 94, behavior 91, rendering 81, commands 70, constants 67, services 64, layers 60, use-cases 38, rejections 33, utilities 22, events 20 |
| 10 to 19 | ids 19, readers 19, sometimes 16, behaviour 14, handlers 14, codecs 13, configuration 13, programs 12, formatting 12, metrics 10 |
| 5 to 9 | invariants 9, parsing 9, ports 8, references 7, stacks 7, data 7, constructors 6, queries 5, aggregates 5, combinators 5, tree 5 |
| 2 to 4 | settings 4, decisions 4, tasks 4, cli-commands 4, projections 3, sentences 2, relations 2, guards 2, middleware 2, predicates 2 |
| 1 each | getters, streams, views, sagas, policies, runners, instances, loggers, reporters, secrets, equivalence, words, annotations, validation, detection |

What the values show:

- Two spellings of one category: `behavior` 91 and `behaviour` 14.
- Two names for one kind: `commands` and `cli-commands`.
- Values that name a test property rather than a kind, such as `sometimes`
  (`packages/catalog/domain/src/Catalog.rules.ts:319`).
- Files outside the model's blocks that carry `@category`, by suffix, in scope: `.value.ts` 79, `.schema.ts` 64,
  `.rules.ts` 56, `.check.ts` 53, `.command.ts` 45 (mostly the CLI's), `.task.ts` 37, `.service.ts` 23. Against
  that, the block kinds: `.event.ts` 19, `.transition.ts` 9, `.union.ts` 6, `.state.ts` 5, `.aggregate.ts` 5. So
  the rule "nowhere else" (`docs/building.md:243-245`) is not what the code does, and no law reads it.

## `dual` and its overloads

- **1,603 `dual(` calls** in scope. By package: `tooling/tool/cli` 473, `foundation/ui-system/ui` 260,
  `catalog/domain` 251, `catalog/web` 163, `review` 76, `catalog/host` 74, `ontology` 70, the rest under 52 each.
- **434 are the initialiser of an exported constant;** 382 of those have a JSDoc block.
- 1,428 calls have their overloads written as a type literal of call signatures, holding **2,856 call signatures.
  None has a JSDoc block of its own** (0 of 2,856). The other 175 calls take their type from elsewhere, such as an
  interface member or an inferred type.
- Today one block sits above the whole `const`, and some prose names both forms. Three examples:
  - `apps/inventory/src/server/Security.rules.ts:111-121`: one JSDoc for `withSecurityHeaders`, whose prose says
    "Data-first (`withSecurityHeaders(response, request)`) or piped (`Effect.flatMap(withSecurityHeaders(request))`)".
    The two signatures under it are bare.
  - `packages/catalog/contract/src/Import/values/SavedDecisions.value.ts:27-37`: one JSDoc for `decisionOfRow`, with
    one inline `@example` of the data-first form only (`decisionOfRow({}, "row-7").place.kind // "open"`). Both
    signatures are bare.
  - `packages/catalog/domain/src/Answer/Answerer.port.ts:76-83`: `AnswererShape.ask` has a one-line doc on the
    member, "One structured answer, decoded through `schema`…". Its two generic call signatures are bare. The
    `dual` that implements it in the `off` layer (`:92`) has none.
- Unexported duals usually carry a one-line JSDoc or none at all, e.g. `findColumn` with none
  (`packages/catalog/domain/src/Assistant/TableView.rules.ts:38-43`) and `prepare` with a one-liner
  (`packages/foundation/modeling/csv/src/Csv.ts:81-85`).

## Examples: how many, and whether anything runs them

- 716 `@example` tags and 82 fenced blocks in doc comments. 307 files hold at least one.
  - 588 of the 716 `@example` tags are one line (`expr // result`, no imports); 128 run on. Only 3 hold a fence.
  - The fences belong to the other form: the 80 `**Example** (…)` headers, each followed by a fence. So the repository
    writes two example shapes side by side, and the one-line shape would have to become a module before any checker
    could compile it.
- **Nothing compiles, type-checks or runs them.**
  - No `vitest` config sets `includeSource`, and no in-scope file has an `import.meta.vitest` fence (rg over
    `vitest*.ts` and `*.config.*`: 0 hits).
  - The only commands that parse an example are `try:check` and `throw:check`, which look for a statement and do not
    run anything (`no-try.md:59-64`). Reference-grade accepted that they can miss some examples (item 15,
    `goals/reference-grade/PLAN.md:471`).
- For contrast, the kit's hashed files hold **305 `import.meta.vitest` fences in 24 files**, e.g.
  `packages/foundation/modeling/identity/src/packages.ts:896`. That is beep-effect's runnable form. It does not run
  here either, because no config includes source files.

## Comments that are not JSDoc

| Kind | Count | Example |
| --- | ---: | --- |
| `//` line comments | 4,129 (grep `^\s*//` gives the same 4,129) | |
|   explanations | 4,006 | `apps/inventory/src/web/Preload.browser.ts:72` |
|   section banners (`// ---` 64, `// --` 26, `// ──` 8, `// ===` 0) | 98 (corrected from 95 by the checker; the three forms first listed give 72) | `packages/foundation/modeling/csv/src/Csv.ts:75` (`// ── reading ──…`) |
|   tool directives (`// @ts-`, `// oxlint-`, `// eslint-`, `/// <reference`) | 20 | in the vendored ui components, which `silenced:check` exempts |
|   empty `//` | 5 | |
| `/* */` blocks that are not JSDoc | 7 | 2 directives, 5 others |

The 4,006 explanation comments are 1.5% of 267,583 lines.

## Stale-prone content in comments

These were counted inside every comment (JSDoc, line and block) by the census's regexes. The regexes count
mentions, not defects. An example of each, with its location (the line given is the line where the comment starts;
the quoted words may sit a few lines below it):

| What | Mentions | Example |
| --- | ---: | --- |
| Dates `20\d\d-\d\d-\d\d` | 533 | `apps/inventory/src/server/Model.layer.ts:24`: "(Benjamin, 2026-11-29, …)" |
| "Benjamin" | 325 | `apps/inventory/cli/src/commands/Journey/TwoReviewers.rules.ts:18`: "the behaviour Benjamin chose" |
| `goals/…` | 213 | `apps/inventory/src/web/Root.component.tsx:20`: "(goals/atoms)" |
| "step N" | 154 | `packages/catalog/domain/src/Import/values/OutcomeWord.value.ts:1`: "(goals/schema-and-unions, step 5, after order 4)" |
| "decision N" | 164 | `apps/model/src/Session.layer.ts:112`: "(… is decision 50, open)" |
| `explorations/…` | 81 | `apps/model/src/HostedModel.schema.ts:1` |
| PR numbers `#\d+` | 7 | `packages/tooling/tool/cli/src/commands/Pr/Reverts.schema.ts:1`: "#255 and #256" |
| "until …" (the, it, step, upstream, a release) | 169 | mostly plain prose about time, not promises |
| "because" | 130 | mostly a reason the code needs, e.g. `apps/inventory/src/web/lib/Settings.config.ts:16` |
| "legacy" | 15 | `packages/catalog/domain/src/Draft/ImportActivity.rules.ts:1` |
| "temporary" | 8 | the literal temporary folder of ROBOT, not a hedge (`packages/ontology/src/ReasonMachine.service.ts:1`) |
| "for now" | 3 | two mean "now" (`Preload.browser.ts:72`, `Session.runtime.ts:71`) |
| `TODO`, `FIXME`, `HACK`, `XXX` | 0 | matches reference-grade's baseline, "no `TODO`" (`goals/reference-grade/SPEC.md:54-56`) |
| History phrases ("moved from", "renamed from", "formerly", "ported from", "copied from") | 63 lines | `packages/review/src/Region/ToolButton.component.tsx:3`: "Moved from `internal/region/ToolButton.tsx`." |
| "before/after/until/once step", "the old", "was called" | 41 lines | `packages/tooling/tool/cli/src/commands/Laws/internal/eventPropsCode.ts:12` |
| Agent names ("Claude", "Codex"; added by the checker) | 45 and 19 | no other person's name from a fixed list (Effect's authors, Sutton) appears |

- **1,020 comment lines in 420 of the 1,500 files** hold at least one date, `goals/` or `explorations/` path, step
  or decision number, PR number or "Benjamin". That is grep over comment-shaped lines; there are 54,559 such lines. (Checker's recount, with step
  and decision matched in either case: 1,037 lines in 421 files, `xargs grep -HnE '^\s*(//|/\*|\*)'` then `grep -E
  '\b20[0-9]{2}-[0-9]{2}-[0-9]{2}\b|goals/|explorations/|\b[Ss]tep [0-9]+|\b[Dd]ecision [0-9]+|#[0-9]+|Benjamin'`.)
- **An example of the decay Benjamin fears:** `packages/catalog/domain/src/values/ActStanding.value.ts:103` says
  "step 9 of schema-and-unions moves those bodies here" in the future tense. That step reads "done" in
  `goals/schema-and-unions/PLAN.md:30`.
- **An example of a comment carrying a decision's provenance instead of a link:**
  `packages/catalog/domain/src/Catalog.rules.ts:312-314` ends "(Benjamin, 2026-11-22: "Yes, one per command")".

### File paths in comments, checked on disk

- **692 path mentions, 371 distinct.** The census counted every token that looks like `dir/…/name.ext` with a
  source, data or document extension, then checked each distinct path mechanically. A path counts as found if it
  exists relative to the repository root, the file's folder, or any parent folder up to the root.
- **239 resolve, 132 do not.** These totals depend on the path pattern: the checker's own pattern (scoped names
  such as `@alchemy.run/…` allowed, more extensions) gives 736 mentions, 396 distinct, 229 resolving and 167 not, the
  extra misses being mostly `node_modules/…` and `@alchemy.run/…` paths, which cannot resolve in a worktree with no
  `node_modules`. The 132, classified by a second pass:

| Class | Count | Examples |
| --- | ---: | --- |
| Placeholder in an explanation (`a.ts`, `packages/x/…`, `src/x.ts`) | 49 | `packages/x/src/a.ts` |
| Outside this repository (`node_modules/effect/src/…`, `.patterns/…`, `references/…`, `effect/…`) | 13 | `node_modules/effect/src/http/HttpRouter.ts` |
| Basename exists somewhere else in the repository (moved, or relative to a folder the census did not try) | 33 | `packages/tooling/tool/cli/src/Repo.schema.ts:101` names `Laws/Kinds.schema.ts` |
| No file of that name anywhere in the repository | 37 | see below |

The 37 "no such name" mix four cases:

- **Provenance of files since moved:** 12 headers in `packages/review/src`, e.g.
  `packages/review/src/Region/WorkList.atoms.ts:1` names `internal/WorkList.tsx`.
- **Illustrations inside law code:** e.g. `Laws/internal/blocksCode.ts:85`, `./Opened.event.ts`.
- **Upstream files:** e.g. `packages/tooling/tool/cli/src/commands/Infra/PlanCheck.check.ts:10`, Alchemy's
  `Cli/LoggingCli.ts`.
- **Genuinely stale references:**
  - `packages/infra/src/Inventory.stack.ts:297` names "the app's `src/server/Models.ts`". The file is
    `apps/inventory/src/server/Models.service.ts`.
  - `packages/catalog/contract/src/Staging/Staged.read.ts:21` gives a command over `test/server/Scale.http.test.ts`.
    No tracked file matches `Scale*test`.
  - The headers of `OrDie.check.ts`, `Unions.check.ts`, `Waits.check.ts`, `Diagnostics.check.ts` and
    `EventProps.check.ts` (all in `packages/tooling/tool/cli/src/commands/Laws/`) name `ledgers/<law>.json` files,
    and none exists today. For example, `OrDie.check.ts:14` says "`ledgers/or-die.json`, in each package"; of the
    66 tracked ledger files, none is `or-die.json`.

So at least 7 of the 371 distinct paths (2%) are verified stale. Up to 70 (19%) do not resolve as written, if the
placeholders and external paths are set aside. The 239 that resolve were not checked for whether they still say
the right thing.

## Tooling: docgen, TypeScript, ts-morph

- **docgen is neither installed nor configured.**
  - `rg -i docgen` over every `package.json` and `*.json`: 0 hits.
  - `find . -name docgen.json` outside `node_modules`: 0.
  - The only code hits are the kit's identity composer for beep-effect's own `@beep/repo-docgen` package
    (`packages/foundation/modeling/identity/src/packages.ts:93`, `:892-905`).
  - The only rule that mentions it is `engineering.md:140`.
- **TypeScript is `~7.0.2`** (root catalog, `package.json:221`); `7.0.2` is installed.
  - Its `lib/` holds 5 files (`tsc.js`, `getExePath.js`, `version.cjs` and two `.d.ts`). Its `exports` map `.` to
    `./lib/version.cjs`, plus unstable entry points: `./unstable/sync`, `./unstable/async`, `./unstable/fs`,
    `./unstable/proto` and an `./unstable/ast` family (`is`, `factory`, `utils`, `scanner`, `visitor`, `clone`).
    **It has no classic `ts` compiler API for a JavaScript tool to import**; a parser and a checker API exist only
    under `unstable/`.
  - Type checks run through `@effect/tsgo` 0.74.1 (`package.json:183`; `"prepare": "effect-tsgo patch …"`,
    `package.json:82`).
- **ts-morph 28.0.0 is present**, but only as a dependency of the CLI (`packages/tooling/tool/cli/package.json:104`).
  - It is used by `SchemaIdioms/SchemaIndexExtract.task.ts:22-23`, which already reads JSDoc: each export's summary
    sentence and `@category` (`statementDoc`, `:203-216`; `jsDocSummary`, `:168`), reused by
    `EffectIdioms/EffectIdiomsExtract.task.ts:30`. It reads the installed `effect` package, not our source, but it is
    a JSDoc reader this repository already owns.
  - It bundles its own TypeScript, 6.0 (`versionMajorMinor = "6.0"` in `@ts-morph/common/dist/typescript.js`). That
    is the TypeScript a ts-morph-based docgen would parse with here, not the 7.0 that checks the code.

## Findings

1. 93.8% of 8,794 exported declarations carry JSDoc. 299 of ours lack one, at least 70 of them where
   `docs/building.md:230` requires one, and no law checks it.
2. The module-header law holds: all 1,436 non-vendored source modules have a `@packageDocumentation` header.
3. `@category` is on 2,935 places in 537 files, with 60 values (spelling and synonym splits included), many in files
   the written rule excludes; decision 18 was taken when only the model's 50 files carried them. `@since` is on 754
   places, every one `0.0.0`.
4. 2,856 overload signatures of `dual` functions carry no JSDoc of their own. 382 of the 434 exported duals have one
   block for both forms.
5. 716 `@example` tags and 82 fences, and nothing compiles or runs them. 588 of the tags are one-line
   `expr // result` forms; the fences sit under 80 `**Example**` headers. The kit's 305 runnable fences do not run
   here either.
6. `@param` 73, `@returns` 50, `@see` 1, `{@link}` 172, `@typeParam` 0. Effect's bold headers appear 322 times;
   `**When to use**` appears 0 times.
7. 1,020 comment lines in 420 files carry dates, goal, step or decision references, PR numbers or "Benjamin". There
   is no `TODO`, `FIXME` or `HACK`.
8. 132 of 371 distinct paths in comments do not resolve as written. At least 7 are verified stale, and 12 more name
   files since moved.
9. docgen is absent. TypeScript 7.0.2 has no classic JS compiler API, only `unstable/` entry points. ts-morph 28 is
   present with its own TypeScript 6.0, and the CLI already uses it to read JSDoc summaries and `@category`
   (`SchemaIndexExtract.task.ts`).

## Checker's notes

Re-derived on 2026-12-03 with a fresh census (TypeScript parser from ts-morph's bundle, comments gathered from
every node's leading and trailing ranges) and grep. Matched as written: 1,500 files and 267,583 lines (1,564 tracked
code files under `src/`, less 61 hashed kit files and 3 generated); 8,794 exports, 8,249 documented, 1,690
namespaces; the 545 undocumented by package; `@category` 2,935 with the same 60 values and counts; `@since` 754, all
`0.0.0`; `@example` 716; `@param` 73; `@returns` 50; `@see` 1; 1,603 `dual` calls with the same package split; 1,428
with a type literal holding 2,856 signatures, 0 documented; 434 exported, 382 documented; 4,129 line comments, 7
non-JSDoc blocks, 13,815 JSDoc blocks; dates 533 (`\b` on both sides), "Benjamin" 325, PR numbers 7, `TODO` 0; 64
header-less files, all vendored; 305 kit fences in 24 files; docgen absent; TypeScript 7.0.2, `@effect/tsgo` 0.74.1,
ts-morph 28.0.0 with TypeScript 6.0; the stale examples (`Inventory.stack.ts:297`, `Staged.read.ts:21`, the five
`ledgers/*.json` headers, `ActStanding.value.ts:103`). Corrected in place: the header-law line range, the
`Answerer.port.ts` lines, the undocumented-namespace row, the bold-header total, the banner count, TypeScript 7's
entry points, Question 1's share. Small deviations left as the researcher's: `{@link` 173 by grep against 172,
`@since` in 163 files against 164, "decision N" 164 against 167 (lower case) or 178 (either case).

Left open, too large for a check: whether the 239 paths that resolve still say the right thing, and how many of the
130 "because" and 4,006 explanation comments excuse code rather than explain it; both need a reading, not a count.

## Questions for Benjamin

1. **Should a law hold JSDoc on exports?** Today the rule is review only, with 299 of ours undocumented.
   - (a) **(Recommended)** A law over every export of ours, outside the vendored ui. 96% of those (8,208 of 8,507)
     already have one, so the law costs 299 blocks, and the reference site needs every page filled.
   - (b) A law over the scope as written: contract, domain and host packages, `src/api` and `src/server`, about 70
     places.
   - (c) Keep it a review question.
2. **Should provenance stay in code comments?** There are 1,020 lines with dates, goal steps, decision numbers and
   PR numbers.
   - (a) **(Recommended)** Ban bare dates, step, PR and decision numbers in comments. Allow only a link to a
     decision file, which a law checks for existence. The decision files already carry the date and the voice, and
     the comment stays true when a plan moves on.
   - (b) Ban all provenance in comments; `git blame` and the decision logs hold it.
   - (c) Keep as is and let an agent loop prune.
3. **Should decision 18 of module-taxonomy be reopened for `@category` and `@since`?** Today: 60 category values in
   537 files, all 754 `@since 0.0.0`, and a rule that says "block files only". Decision 18 rejected both "every
   export, everywhere" and "strip them", when only the model's 50 files carried the tags; (a) and (b) supersede it.
   - (a) **(Recommended)** A closed `@category` list, one spelling per kind, that a law checks on every export of
     ours; drop `@since` everywhere, the model's block files included, until a package is published. A reference site
     groups by category, and a version that is `0.0.0` in all 754 places carries nothing.
   - (b) Effect's form in full: `@since` and `@category` on every export, `@since` kept at `0.0.0` for now.
   - (c) Keep decision 18 as written and strip the tags from the files outside a model's blocks.
4. **How should examples be proven?** 716 examples are never compiled, and 588 of them are one-line
   `expr // result` forms with no imports, so any option means rewriting them as small modules.
   - (a) **(Recommended)** docgen's own example type-check, run in CI. It is the same tool that would build the
     site, so one pass proves the examples and writes the pages.
   - (b) beep-effect's `import.meta.vitest` fences with `includeSource`. They run, but are tests inside the source.
   - (c) Leave examples unchecked and fewer.
