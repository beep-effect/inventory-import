---
type: Research
title: "How beep-effect documents its code: its docgen, its JSDoc law and what is worth porting"
description: "Where beep-effect's docgen lives and what it adds over Effect's @effect/docgen 4.2.0, how it is run and gated, the JSDoc law, lint rules, skill and agent that sit around it, a census of its @category values and of how its dual functions are documented, and what porting each part to inventory-import would take. Read at beep-effect aaed3defc1a and Effect 07c9262e73."
from: explorations/documentation
---

# How beep-effect documents its code

Read in place at beep-effect `aaed3defc1a` (2026-12-03) and Effect `07c9262e73` (2026-12-03). Paths starting
`packages/`, `.patterns/`, `.claude/`, `standards/`, `goals/`, `apps/` or `tsdoc.json` are in beep-effect unless they
say otherwise; `effect:` means `~/YeeBois/references/effect/effect/`; `inventory:` means this worktree. Counts come from
`rg` or `git ls-files` over `packages/` with `node_modules`, `dist`, `test` and `docs` left out, unless a line says
otherwise.

Checked afterwards (2026-12-03) against beep-effect `624c3a4e747`, one commit later; it changes one file under
`packages/` (`git diff --stat aaed3defc1a HEAD -- packages`), so every count below holds at either commit. Numbers
marked "checked:" were corrected by that pass, with the command that gives them.

## 1. Where the docgen lives

- It is a fork kept in the repository, not a patch on the npm package: `@beep/repo-docgen` 0.0.2, private, at
  `packages/tooling/tool/docgen` (`package.json:2-6`). Its bin is `docgen` → `./src/bin.ts` (`package.json:39-41`).
- Size: 6,199 lines in 12 source files, against 2,999 lines in 9 files for Effect's `@effect/docgen` 4.2.0
  (`effect:packages/tools/docgen/package.json:3`; `wc -l` on both `src/`).
- Same module layout as Effect (`CLI`, `Checker`, `Configuration`, `Core`, `Domain`, `Parser`, `Printer`), plus
  `ProofManifest.ts` (575 lines), `Version.ts` (99) and `internal/JsonFile.ts` (60).
- Dependencies beyond Effect's: eight more beep workspace packages (`@beep/chalk`, `config-file`, `markdown`, `md`,
  `package-json`, `repo-tsconfig`, `repo-utils`, `tsconfig`) next to `@beep/identity`, `@beep/schema`, `@beep/utils`,
  and the same third-party core: `ts-morph` ^28, `doctrine` ^3, `@babel/code-frame` (`package.json` dependencies;
  root `package.json:162`, `:231`).

## 2. What it adds over Effect's docgen

Compared module by module (string literals, config keys, checker messages, overload handling).

| Area | Effect `@effect/docgen` | beep `@beep/repo-docgen` |
| --- | --- | --- |
| Checks inside docgen | Missing description, missing examples, missing `@since` (`effect:.../src/Checker.ts:42,53,65`) | The same three, same words (`src/Checker.ts:63,70,77`). No category check here; that lives in the repo CLI (section 3) |
| Config keys | 14 keys including `runExamples` (`effect:.../src/Configuration.ts:47-104`, `:87`) | Adds `include` (`src/Configuration.ts:155`), drops `runExamples`; keys decoded with `S.optionalKey` and defaults |
| Examples | Type-checked, and run when `runExamples` is set (`effect:.../src/Core.ts:138-147`) | Type-checked only; `.tsx` fences supported (`src/Core.ts:41`); running moved to a separate doctest (section 3). The CLI keeps `--validate-examples` as a compatibility flag that changes nothing (checked: `Docgen.command.ts:178-180`) |
| Lead from a schema annotation | none | When a block has no lead, or opens on a `**` section, docgen takes the lead from the export's `$I.annote*` description (`src/Parser.ts:9`, `:196-208`, `:505`; shared code in `packages/tooling/library/repo-utils/src/JSDoc/LeadSource.ts`, 264 lines, which imports `./JSDocSections.ts` and `@beep/utils`) |
| Proof manifest | none | `.beep/docgen/proof.json` per package with a fingerprint and status `current`/`missing`/`stale` (`src/ProofManifest.ts:107`, `:458`, `:531`), so a run can skip unchanged packages |
| Overloads | Reads JSDoc from the first overload of a function only (`effect:.../src/Parser.ts:186-188`) | Unchanged (`src/Parser.ts:308-310`, `:674`). Neither prints a doc per overload |
| Output | Jekyll markdown, `_config.yml`, theme `mikearnaldi/just-the-docs` | Unchanged (`src/Configuration.ts:49`, `src/Core.ts:679-739`). No HTML, no site |

Everything else (tags parsed: `since`, `category`, `example`, `deprecated`, `see`, `throws`, `ignore`, `internal`) is
the same in both Parsers.

## 3. How it is run and gated

- Root scripts: `docgen` = `bun run beep docgen local --full`, `docgen:local` = `bun run beep docgen local`,
  `docs:aggregate` = `beep-cli docgen aggregate` (root `package.json:360-362`).
- Per package: `"docgen": "bun run beep:docgen"`, `"beep:docgen": "bunx --bun --no-install docgen"`
  (`packages/foundation/modeling/schema/package.json:12`, `:24`), with a `docgen.json` beside it.
  `git ls-files` counts 201 `docgen.json` files, 7,176 lines in all (checked: `git ls-files | grep -c 'docgen\.json$'`
  gives 201 at both commits). 190 of the 201 carry the same `examplesCompilerOptions` block (checked: `jq -c
  '.examplesCompilerOptions'` on each, then `md5sum | sort | uniq -c`); with `srcLink` removed they still fall into
  26 distinct contents, two of which cover 163 files (`jq -c 'del(.srcLink)'`, same pipeline). md5 of the whole
  files: 200 distinct.
- Turbo task `docgen` (`turbo.json:6181`): depends on `transit` and `@beep/repo-docgen#transit`, cached, outputs
  `docs/**`, `.beep/docgen/**`, `.jsdoc-loop/generated-docs/**`.
- Output is aggregated into `docs/generated/` at the root, which is git-ignored (`.gitignore:82`); 4,415 `.md` files
  sit there locally, none tracked (`git ls-files | grep -c 'docs/modules/.*\.md$'` = 0). There is no hosted docs site:
  no workflow publishes it, and no file mentions `ui.effect.website` (`rg`, 0 hits).
- The repo CLI wraps docgen in ten subcommands: `status`, `init`, `generate`, `run`, `aggregate`, `local`, `analyze`,
  `check`, `quality`, `doctest {mark,verify}` (`packages/tooling/tool/cli/src/commands/Docgen/Docgen.command.ts:871-885`;
  10,048 lines in that folder; checked: `git ls-files packages/tooling/tool/cli/src/commands/Docgen | xargs wc -l`,
  the same at `aaed3defc1a`).
  - `quality` is report-only unless `--check`; it scores each export with a deterministic rubric or a `codex`
    advisory packet (`internal/quality/Quality.schemas.ts:80`, `Quality.service.ts:372,396`). Its 15 finding codes
    include `example-too-trivial`, `example-discards-result`, `example-lacks-observable-result`,
    `example-logs-export-symbol` and `missing-effects-for-effectful-symbol` (`Quality.schemas.ts:179-194`).
  - `doctest` turns examples into runnable vitest cases: fence info `ts import.meta.vitest name="<title>"` and
    `expr // => expected` assertions (`.patterns/jsdoc-documentation.md:343-366`); 3,394 such fences exist in
    `packages/`.
- CI: a `docgen` lane and a `doctest` lane in `.github/workflows/heavy.yml` (`:126`, `:263-267`, `:371`, `:387`),
  the docgen lane runs `--mode auto` on pull requests and `--mode full` on push; the doctest lane has no mode
  (`heavy.yml:263-271`).
- A JSDoc inventory and ratchet sit beside docgen: `bun run beep quality jsdoc-inventory` and
  `jsdoc-ratchet`, with a committed totals baseline that fails on growth (`standards/jsdoc-totals.regression-baseline.jsonc:1-35`).
  Its 28 rule codes (`packages/tooling/tool/cli/src/commands/Quality/internal/JSDocDocumentationInventory.ts:58-86`)
  include `section-out-of-order`, `invalid-when-to-use-prefix`, `undescribed-see`, `deprecated-requires-link`,
  `no-any-in-examples`, `missing-schema-annotation` and `restating-lead`. Totals in the committed baseline (generated
  2026-11-24, not a live run): `restating-lead` 507, `multiple-description-paragraphs` 139, `no-root-package-import`
  40, missing examples / categories / since 0 each (`:11-34`). "Missing categories 0" counts a missing tag, not a
  value outside the list (section 6).

## 4. The lint side

- No `eslint-plugin-jsdoc` or `eslint-plugin-tsdoc` in any `package.json` (`rg`, 0 hits). The rules were ported to
  repo-owned oxlint rules (goal `docs-lint-oxlint-rules`, completed): 14 rules in the `beep` plugin, among them
  `require-jsdoc`, `informative-docs`, `require-category-tag`, `require-param`, `require-returns`,
  `match-description`, `require-file-overview` and `tsdoc-syntax`
  (`packages/tooling/policy-pack/lint-rules/src/rules/docs.index.ts:28-42`). `tsdoc-syntax` runs Microsoft's TSDoc
  parser against `tsdoc.json` (`rules/tsdoc-syntax.ts:10-31`). Scope (checked: `.oxlintrc.docs.json` overrides):
  `tsdoc-syntax` alone runs on all of `apps/**` and `packages/**`, as a warning; the other 13 run only on
  `packages/tooling/*/*/src/**/*.ts` (`src/internal/**` ignored), five as errors and eight, `require-category-tag`
  among them, as warnings. `require-category-tag` checks that a tag is present, not its value
  (`rules/docs.ts:329-337`).
- `tsdoc.json` registers 13 custom tags: `@category`, `@since`, `@description`, `@private`, `@domain`, `@provides`,
  `@depends`, `@errors`, `@effects`, `@precondition`, `@postcondition`, `@invariant`, `@ignore` (`tsdoc.json:3-28`).
- **The comment law**, which answers Benjamin's "comments justify bad behaviour" worry directly: a comment grammar
  sorts every comment into 15 kinds and bans four (`prose`, `jsdoc-local`, `law-disable`, `bad-suppression`)
  (`packages/tooling/policy-pack/lint-rules/src/rules/comment-grammar.ts:53-67`, `:93`). The only allowed way to
  explain a hazard in code is a line `// decision: <slug>` that must name a file in the package's `decisions/`
  (`comment-grammar.ts:30-41`, `:657`). The law is blocking (`standards/comment-law/policy.jsonc:3`) with 76 packages
  still on a pending ledger (`git ls-files standards/comment-law/pending | wc -l`). Counts (checked): 984 lines that
  are exactly a pointer in `packages/` and `apps/` `.ts`/`.tsx` (`git grep -E '^\s*// decision: [a-z0-9][a-z0-9-]*\s*$'
  -- 'packages/**/*.ts' 'packages/**/*.tsx' 'apps/**/*.ts' 'apps/**/*.tsx' | wc -l`; 999 with any `// decision:`);
  436 tracked package/app decision files (`git ls-files 'packages/**/decisions/*.md' 'apps/**/decisions/*.md'`), all
  436 with a `governs:` field naming
  the code they bind (for example `packages/tooling/tool/docgen/decisions/2026-11-26-bin-exits-explicitly-on-success.md:1-8`).

## 5. The standard the skill and agent teach

The binding text is `.patterns/jsdoc-documentation.md` (484 lines); the skill
(`.claude/skills/jsdoc-annotation-specialist/SKILL.md`, 126 lines, plus three references, 462 lines) and the agent
(`.claude/agents/jsdoc-annotation-specialist.md`, 52 lines, pinned to `claude-opus-5-5`) teach it.

- **Layout.** One lead paragraph, then only the useful sections, in this order: `**When to use**` → `**Details**` →
  `**Gotchas**` → titled `**Example** (Title)` blocks, then tags (`SKILL.md:39-52`). "When to use" must open with
  `Use to`, `Use when`, `Use as` or `Use with`. One `ts` fence per Example, none loose. This is Effect's own grammar
  (goal `effect-jsdoc-quality`, completed). Use in `packages/`: 32,338 `**Example** (` headings, 10,399 `**Details**`,
  1,399 `**Gotchas**`, 274 `**When to use**`.
- **Carriers.** `@example` and `@remarks` are banned repo-wide (`SKILL.md:44-47`); 0 JSDoc lines carry either
  (`rg '^\s*\* @example'`, `'^\s*\* @remarks'`: 0 each).
- **Kind split.** Value-level exports must have an Example; pure type-level exports need prose only (`SKILL.md:61-66`).
- **Tags.** Fixed order of 12 groups, `@typeParam` first, `@category` and `@since` last
  (`references/conventions.md:91-106`). `@param`/`@returns`/`@throws` only when they add something the signature does
  not say; no `{type}`; `@typeParam` never `@template`; every `@see` needs a purpose phrase; every `@deprecated` a
  `{@link}` replacement (`SKILL.md:70-80`). In `packages/`: 6,439 `@param`, 4,232 `@returns`, 46 `@typeParam`,
  1,011 `@see`, 8,807 `{@link`, 349 `@effects` tag lines (checked: `rg -o '\{@link'` and `rg '^\s*\* @effects'` over
  `packages` with the usual exclusions).
- **`@since`.** Stays `0.0.0` until v1.0 (`references/conventions.md:116-117`): 46,468 of 47,040 `@since` tags read
  `0.0.0`, 562 read `0.1.0`.
- **Lead from annotations.** Annotated schemas, their same-name type companions and barrels take their lead from the
  `$I.annote*` description and must not restate it (`SKILL.md:31-35`; `goals/jsdoc-lead-single-source/README.md`:
  restating leads fell from 8,726 to 507). The lead source reads five method names only: `annote`, `annoteSchema`,
  `annoteClass`, `annoteError`, `annoteHttp` (`LeadSource.ts:21`). Nothing reads Alchemy resource annotations.
- **Dual.** "Document a `dual` operation once on the outer declaration unless its call forms have meaningfully
  different semantics" (`.patterns/jsdoc-documentation.md:404-405`). This is the opposite of Benjamin's ask.
- **Links.** "Link-target resolution is deferred to a follow-on goal" (`.patterns/jsdoc-documentation.md:280-281`):
  nothing checks that a `{@link X}` still names something.
- **Taxonomy.** A closed list of 80 kebab-case values in six groups (Core 22, Domain 11, Application and ports 18,
  Data boundaries 10, UI 7, Tooling 12), a `LiteralKit` schema
  (`packages/tooling/library/repo-utils/src/schemas/JSDocCategories.ts:35-115`, `:130`), 49 aliases mapped to a
  canonical value (`:210-260`) and 8 rejected values with a reason, such as `core`, `exports`, `modules`,
  `generated`, `presentation` (`:262-271`). The rule: the symbol's semantic role, not its file or layer
  (`.patterns/jsdoc-documentation.md:407-436`).
- **Agent contradiction.** The agent says `@remarks` is forbidden (`agents/jsdoc-annotation-specialist.md:22`) and,
  eight lines later, lists `@remarks` for invariants among the conditional tags (`:30`). It also says "Keep
  `@category`/`@since` consistent with the file's existing convention" (`:34`) and never names the closed list, while
  the skill points to `JSDocCategories.ts` (`SKILL.md:122`): the agent can copy a file's out-of-list category.
- **The loop's verdict.** Goal `jsdoc-worker-eval` (archived 2026-11-07) closed on: "Keep model-generated JSDoc
  advisory and read-only until deterministic policy and human acceptance gates approve changes"
  (`goals/jsdoc-worker-eval/README.md`). `docgen quality --score codex` emits advisory packets; nothing writes docs on
  its own.

## 6. Measured: `@category` in beep-effect

Over `packages/**/*.{ts,tsx}` (tooling included), trailing `@since` on one-line blocks stripped:

- 41,231 `@category` tags, 183 distinct values.
- 40,107 tags (97.3%) use 79 of the 80 canonical values; `tokens` is never used.
- 1,124 tags use 104 values outside the list: `operations` 316 (155 files in
  `packages/law-practice/server/src`), `elements` 288 (`packages/foundation/modeling/html`), `execution` 51,
  `exports` 35 and `re-exports` 32 (both on the rejected list), `schema` 32, `admission` 24, `planning` 19, and 96
  more with 17 or fewer. Checked split against `JSDocCategories.ts`: 361 tags in 7 values are accepted legacy
  aliases (`elements` 288, `schema` 32, `parsers` 17, `domain-logic` 13, `accessors` 7, `react` 3, `types` 1; aliases
  are allowed "only for untouched documentation", `.patterns/jsdoc-documentation.md:433-434`), 69 in 3 values are
  rejected (`exports`, `re-exports`, `generated` 2), and 694 in 94 values are simply unknown, `operations` first.
- Why they survive: the list is read only by `docgen analyze` and the report-only `docgen quality` rubric
  (`invalid-category`, `Quality.rubric.ts:297`; `rg -l 'JSDocCategor' packages` finds no other consumer), and no CI
  file or root script runs `docgen quality` (`rg 'docgen quality' .github package.json turbo.json`: 0 hits). The
  closed list is closed on paper only.
- Top ten (checked; the report's own command below gives these at both commits): `models` 13,271 (32.2% of all
  tags), `schemas` 3,521, `utilities` 2,495, `type-level` 2,345, `errors` 1,502, `constants` 1,456, `services` 1,330,
  `constructors` 1,317, `configuration` 1,059, `layers` 999.
- Full table: the command's output in this session; rerun with
  `rg -o --no-filename '@category\s+[^\n*]+' packages -g '*.ts' -g '*.tsx' -g '!**/node_modules/**' -g '!**/dist/**' -g '!**/test/**' -g '!**/docs/**' | sed -E 's/@category\s+//; s/\s*@since.*$//; s/\s+$//' | sort | uniq -c | sort -rn`.

For comparison, inventory-import today (checked at `79d29c24`, same command run over `inventory:packages`): 3,446
`@category` tags, 70 distinct values; top are `models` 944, `schemas` 627, `rules` 493, `configuration` 241,
`utilities` 125, `errors` 91, `behavior` 91, `rendering` 81. 842 tags in 34 values are not in beep's list, among
them `rules`, `behavior`, `rendering` and `rejections` (33). `apps/` holds 173 more tags, not in these figures.

## 7. Measured: how `dual` functions are documented

- 3,606 `dual(` calls in 1,127 files under `packages/` (checked: `rg -o '\bdual\('` and `rg -l`, usual exclusions).
- 1,787 exports have the shape `export const X: { overloads } = dual(...)` (or `= <ns>.dual(`); **3** of them put a
  JSDoc block on an individual overload signature (`AdmissionJournal.ts` `isAgedAdmissionJournalArchiveSegment`,
  `QualityScheduler.ts` `isAgedQuarantineEntry`, `observability/src/server/Layer.ts` `layerLocalLgtmServer`).
  Checked twice: a brace-matching scan of the type literal between `export const X: {` and `} = dual(`, and
  `awk` listing every indented `/**` whose enclosing top-level line is `export const X: {`. The original pass said
  1,743 and 6. A typical one is documented once on the outer declaration, with `@param` for the data-first form's
  arguments (`apps/practice-setup/src/build.ts:32-61`, `embeddedEntrySource`; in `apps/`, outside the scan).
- Effect itself, same scan over `effect:packages/effect/src` (also counting `= internal.x` implementations):
  **2** of 1,418 such exports document an overload separately, both in `PathFilter.ts` (`match`, `excludes`). The
  original pass said 72 of 1,409; neither method reproduces it. Effect documents `dual` once, like beep.
- Neither docgen would show those per-overload blocks: both read the declaration's JSDoc (section 2, Overloads).

## 8. Effect UI, the TS 6 decision and `apps/labs/api-docs`

- `apps/storybook/decisions/2026-12-03-typescript6-docgen.md` is about Storybook's component docgen (props tables),
  not API docs: Storybook 11 needs the TypeScript compiler API, the catalog `typescript` is 7.0 with no such API, so
  the Storybook app alone gets `@typescript/typescript6` 6.0.2 through `typescript.docgenSpecifier` (`:10-12`; root
  `package.json:51`, `:237`). It matters here only as a warning: a docs site that needs the TS compiler API on a
  TypeScript 7 repository needs a TS 6 copy or `ts-morph`'s own bundled compiler. inventory-import is on
  `typescript` ~7.0.2 (`inventory:package.json:221`). Whether `ts-morph` 28 works there was not tested.
- `apps/labs/api-docs` is an HTTP API reference, not a TypeScript one: a lab app serving Scalar pages for every
  `HttpApi` contract and committed OpenAPI spec (`apps/labs/api-docs/package.json:4`;
  `src/Docs.routes.ts:15-16` imports `HttpApiScalar` and `OpenApi`; `src/Catalog.ts:71-104` lists govinfo, runpod,
  ecfr and an ACP JSON Schema). inventory-import already does the same for its own API
  (`inventory:docs/standards/engineering.md:141-142`).
- No beep-effect file uses Effect UI.

## 9. What is worth porting, what is weak

Worth porting, in order of value to inventory-import:

1. **The comment law and decision pointers** (section 4). It is the mechanism for two of Benjamin's three worries:
   a comment cannot justify code, only point to a decision file that names the code it governs. inventory-import
   already writes decisions as `<date>-<slug>.md` files with frontmatter, so the pointer target exists.
2. **Lead from schema annotations** (`LeadSource.ts`, `Parser.ts:196-208`). inventory-import already requires
   `.annotate({ description })` on every exported schema (`inventory:docs/standards/engineering.md:136-139`); the
   annotation becomes the single source and a written lead that restates it is flagged. Its stop-word heuristic is
   calibrated on 13,800 leads (`goals/jsdoc-lead-single-source/SPEC.md:83`).
3. **The section grammar checks** from the inventory (`section-out-of-order`, `invalid-when-to-use-prefix`,
   `duplicate-section`, `empty-section`, `loose-ts-fence`, `undescribed-see`, `deprecated-requires-link`): exactly
   Benjamin's strict layout, as deterministic rules.
4. **The example rubric** (`example-too-trivial`, `example-lacks-observable-result`, `example-discards-result`) and
   **doctest** (`// => expected` assertions run in vitest). These turn "meaningful examples" into checks.
5. **The taxonomy machinery**, not its list: a closed `LiteralKit`, aliases with a target, rejected values with a
   reason.

Weak, measured against Benjamin's list:

- **Dual overloads**: the law says once (`.patterns/jsdoc-documentation.md:404`); 3 of 1,787 do more; docgen could not
  print more. Porting needs a docgen change in any case.
- **Stale references**: `{@link}` targets are not resolved (`:280-281`); paths and dates in prose are not checked by
  docgen (beep's `knowledge refs --check` covers host paths in docs, not JSDoc).
- **`@since`** carries no information: 98.8% read `0.0.0`.
- **Examples**: 88 `// example value` placeholders remain in `packages/` (38 files in `tooling/tool/cli`), and the
  docgen package's own examples are of the `console.log(X.is.x("x")) // true` kind (`src/ProofManifest.ts:28-37`), the
  pattern the agent calls a defect (`agents/jsdoc-annotation-specialist.md:23-25`).
- **Taxonomy**: closed on paper, 1,124 tags outside it (694 in values it does not know at all), because nothing that
  runs in CI checks the value; `models` takes 32.2%, so the top category does not separate anything.
- **Config duplication**: 201 `docgen.json`, 190 with the same compiler options pasted in each.
- **Output**: Jekyll markdown only; no HTML, no site, nothing on Effect UI.
- **The agent** contradicts itself on `@remarks` (section 5).

## 10. What porting would physically take

- inventory-import vendors four beep-effect packages (`@beep/types`, `identity`, `schema`, `utils`) from
  `27cb31276e3` with `bun run beep vendor sync`, each with a `vendor.json` of hashes and patches
  (`inventory:packages/tooling/tool/cli/src/commands/Vendor/VendorSubset.data.ts:22-27`;
  `inventory:packages/foundation/modeling/schema/vendor.json:1-8`). `docs/kit.md` is the UI kit and holds no
  beep-effect tooling.
- **Vendoring `@beep/repo-docgen` whole** pulls its eight extra beep packages (section 1) and, for the lead source,
  `@beep/repo-utils`' JSDoc module; the CLI wrapper (10,048 lines) and the inventory (another module tree) are bigger
  still and lean on beep's Git, Turbo and CI services. That is a large vendor closure for three features.
- **Starting from `@effect/docgen` 4.2.0** keeps the vendor closure at zero: the beep additions that matter are
  `include`, `.tsx` fences and the derived lead (`LeadSource.ts`, a 264-line module that also needs
  `JSDocSections.ts`, plus a 13-line change at `Parser.ts:196-208`). `@effect/docgen` 4.2.0 is on npm as `latest`
  and asks for `effect` ^4.2.0 and `@effect/platform-node` ^4.2.0 (checked:
  `curl -s https://registry.npmjs.org/@effect%2Fdocgen | jq '."dist-tags", .versions["4.2.0"].dependencies'`);
  inventory-import pins both at 4.2.0 (`inventory:package.json:179-184`). Not installed or run here.
- The per-package `docgen.json` copies need not be ported: inventory-import's `config-sync` already writes "the lists
  and paths that follow from the workspaces" and fails `bun run check` when they drift (`inventory:docs/sync-commands.md`),
  so one root config, or files it writes, replaces 201 hand-kept ones.
- inventory-import's own standard asks for "`@example` on pure helpers whose use is not obvious"
  (`inventory:docs/standards/engineering.md:134-135`), which beep's law bans repo-wide; adopting beep's layout means
  changing that line too.
- Either way, every run must be an `effect/cli` command on inventory-import's CLI (commands-only;
  `inventory:packages/tooling/tool/cli/src/commands/Docs/Docs.command.ts:43-97` already has `docs check` and
  `docs commands`), not a package script calling a bin.
- The per-overload output, `{@link}` resolution, a non-coarse taxonomy and an HTML/Effect UI site are new work under
  either base.

## What I did not read

- Effect UI (https://ui.effect.website/): not opened.
- beep's `Quality.subjects.ts` (1,046 lines), `Doctest.ts` (1,312), `Local.ts` (1,476) and most of
  `JSDocDocumentationInventory.ts`: read by headers, finding codes and command descriptions only.
- `.patterns/jsdoc-documentation.md` lines 1-277 and 451-484, and `references/annotation-patterns.md` and
  `agent-lifting-and-greps.md`: headings only.
- The `explorations/comment-law` and `goals/effect-jsdoc-quality` packets beyond their README status lines.
- `docs/generated/` contents and any page of the generated markdown.
- I did not run docgen, the inventory, the ratchet or any test; every count is from `rg`, `git ls-files`, `wc` or a
  read-only Python scan.

## Questions for Benjamin

1. **Which docgen to build on?**
   - (a) **Effect's `@effect/docgen` 4.2.0, with beep's derived lead, `include` and `.tsx` fences ported in**
     (recommended): no vendor closure; 4.2.0 is npm's `latest` and asks for the `effect` 4.2.0 inventory-import
     already pins; the three beep additions that matter are small.
   - (b) Vendor `@beep/repo-docgen` with its eight extra beep packages: gets the proof manifest and the CLI shape, at
     the cost of a large closure to keep in sync.
   - (c) Write a new generator on the `@effect/docgen` model that emits the data Effect UI needs: most work, most fit.
2. **How are `dual` call forms documented?**
   - (a) **One block per overload signature, each with its own Example, and docgen changed to print each**
     (recommended): it is what you asked for, and neither docgen shows per-overload docs today (3 of 1,787 beep
     exports and 2 of 1,418 Effect exports do it in source).
   - (b) One block on the outer declaration with one titled Example per call form (data-first and data-last): both
     forms are shown, and no docgen change is needed.
   - (c) beep's law: once on the outer declaration unless the forms differ in meaning.
3. **What does the `@category` list start from?**
   - (a) **beep's machinery (closed `LiteralKit`, aliases, rejected values with reasons) with a list designed from
     inventory-import's own 70 values, and the value checked by a blocking gate** (recommended): beep's list is
     closed only on paper (694 tags in values it does not know, no CI check), and its top value is too coarse (32.2%
     `models`).
   - (b) beep's 80 values as they are, with `rules`, `behavior`, `rendering`, `rejections` mapped onto them.
   - (c) Effect's free categories, no closed list.
4. **Does inventory-import keep `@since`?**
   - (a) **Drop the requirement (`enforceVersion: false`) until a package is published with a version**
     (recommended): in beep 98.8% of tags read `0.0.0` and say nothing.
   - (b) Require it as beep does, `0.0.0` until v1.
   - (c) Require real versions and check them against a release record.
