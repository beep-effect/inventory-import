---
type: Research
title: "Engines for fixes and what the checks cost"
description: "How the repository's six repairs are written today, what oxlint 1.95, oxc-parser 0.161, ts-morph 28, ast-grep and @effect/tsgo 0.74.1 can each do for a fix, what the laws cost in CI and on the workstation by the records, and the engine this packet should write safe fixes and codemods on."
---

# Engines for fixes and what the checks cost

Read on 2026-12-05 at `a0e1fa240` (branch `explorations/codemods`), from the files, the installed packages of the
primary clone and the oxc, ast-grep and Effect documentation online. Nothing was run: no law, check, test, tool or
benchmark. Every time and memory figure below is copied from a record or from GitHub's job timestamps, with its
source. Where a claim comes from memory and not from a file or a page, it says "unverified".

## In short

- Every repair that exists is written the same way: parse with `oxc-parser` (or the compiler API through ts-morph for
  the documentation fixes), collect `{start, end, text}` edits from the tree's spans, splice them into the text, and
  write it. Two of the six format afterwards; three have a test that a second run changes nothing.
- oxlint's JS plugins at the pinned 1.95.0 have ESLint's fixer API, and `--fix` applies their fixes. They do not see
  types ("Oxlint does not offer any parser services"), and they cannot hold a ledger compared with `main`, which is
  what 46 of the laws do.
- `@effect/tsgo` already reports, as type-check errors, diagnostics that overlap about a dozen of our laws. Its quick
  fixes are reachable only through a language-server client: its `diagnostics` command has no fix flag.
- The 46 ledger laws already run in one process and still parse every file once a law. The root-laws job takes a
  median of 7 min 42 s in CI over the last ten successful runs. No law's parse time, nor the edit hook's time, was ever
  recorded on its own.
- Recommendation: write safe syntax fixes on the house pattern, as a `fix` beside `offsets` on the `ListedSpec`
  harness the laws already share, behind one edit applier and one oxfmt pass. Keep type-dependent fixes out of the
  hook. Build the one-parse runner in the first goal only as far as the hook needs it. Moving all the laws to one pass
  comes after.

## 1. What exists

### The repairs, one by one

| Command | Engine | How it edits | Formats after | Second run tested |
| --- | --- | --- | --- | --- |
| `laws imports --write` | oxc-parser | Edits by span, spliced latest-first; refuses overlapping edits | No. `lint:fix` and the hook format later | No test of a second run found ([EffectImports.test.ts](../../../packages/tooling/tool/cli/test/EffectImports.test.ts) tests one repair) |
| `laws sort-imports --fix` | oxlint built-in `sort-imports` | oxlint's own fixer | Yes, oxfmt runs after | oxlint's to hold |
| `laws type-imports --fix` | oxlint built-in `import/consistent-type-specifier-style` | oxlint's own fixer | Yes, oxfmt runs after | oxlint's to hold |
| `laws identity --write` | oxc-parser | Edits by span, applied with a cursor; parses the result again | Yes, `bun run format -- <edited>` | Yes |
| `laws encoded --write` | generator (writes whole test files) | Writes a generated file | Yes, through oxfmt's stdin | Yes (a run after the write is clean) |
| `docs fix categories\|leads\|tags` | ts-morph's `ts` compiler API for ranges | String splice in the doc comment | No | Yes ("The second repair must leave every byte of the first intact") |
| `scripts rewrite` | regular expressions | `Str.replace` over the text | No | Yes ("second run changing nothing") |
| `lint fix` | oxlint `--fix` (nested configs, type-imports, sort-imports), then oxfmt | Child processes on the changed files | Yes, oxfmt is its last step | Not tested as a whole |

Sources, row by row:

- `imports`: [EffectImports.check.ts:236-241](../../../packages/tooling/tool/cli/src/commands/Laws/EffectImports.check.ts)
  runs `repairCode` and `repairPaths` and writes the text if it changed. `editedText`
  ([effectImportsCode.ts:661](../../../packages/tooling/tool/cli/src/commands/Laws/internal/effectImportsCode.ts))
  applies edits "the latest first so each place is read before the text moves; none when two edits overlap".
- `sort-imports` and `type-imports`: [Tools.data.ts:27-55](../../../packages/tooling/tool/cli/src/Tools.data.ts) (oxlint
  with `-c .oxlintrc.sort-imports.jsonc --fix`), and
  [ToolLaws.command.ts](../../../packages/tooling/tool/cli/src/commands/Laws/ToolLaws.command.ts) (`--fix` runs
  `[tools.sortImportsFix, tools.format]`). The rules: [.oxlintrc.sort-imports.jsonc:13](../../../.oxlintrc.sort-imports.jsonc),
  [.oxlintrc.type-imports.jsonc:13](../../../.oxlintrc.type-imports.jsonc).
- `identity`: the `Edit` type and overlap test at
  [identityFix.ts:103-147](../../../packages/tooling/tool/cli/src/commands/Laws/internal/identityFix.ts), the second
  parse at line 1574, formatting at [Identity.check.ts:65-70](../../../packages/tooling/tool/cli/src/commands/Laws/Identity.check.ts),
  second-run tests at [IdentityFix.test.ts:434-436](../../../packages/tooling/tool/cli/test/IdentityFix.test.ts) and
  [Identity.test.ts:147](../../../packages/tooling/tool/cli/test/Identity.test.ts).
- `encoded`: oxfmt on stdin at [Encoded.check.ts:70-82](../../../packages/tooling/tool/cli/src/commands/Laws/Encoded.check.ts),
  a clean second run at [Encoded.test.ts:100-110](../../../packages/tooling/tool/cli/test/Encoded.test.ts).
- `docs fix`: [DocMaintenance.command.ts:21-44](../../../packages/tooling/tool/cli/src/commands/Docs/DocMaintenance.command.ts),
  the splices in [DocFix.rules.ts:118-158](../../../packages/tooling/tool/cli/src/commands/Docs/DocFix.rules.ts) (it
  imports `Node, createWrappedNode, ts` from ts-morph at line 16), the write at
  [DocMaintenance.task.ts:125](../../../packages/tooling/tool/cli/src/commands/Docs/DocMaintenance.task.ts), the
  idempotence test at [DocMaintenance.test.ts:3, 113-114](../../../packages/tooling/tool/cli/test/DocMaintenance.test.ts).
- `scripts rewrite`: [RootScripts.rules.ts:27-104](../../../packages/tooling/tool/cli/src/commands/RootScripts/RootScripts.rules.ts),
  [RootScripts.test.ts:2-4](../../../packages/tooling/tool/cli/test/RootScripts.test.ts).
- `lint fix`: the steps at [LintFix.schema.ts:105-140](../../../packages/tooling/tool/cli/src/commands/Lint/LintFix.schema.ts),
  run one after another at [LintFix.task.ts](../../../packages/tooling/tool/cli/src/commands/Lint/LintFix.task.ts).

Two other laws take `--write` but do not repair code: `defaults --write` lowers its baseline
([Laws.command.ts:322-343](../../../packages/tooling/tool/cli/src/commands/Laws/Laws.command.ts)), and the locale laws'
`--write` writes an opening ledger (line 1540).

### What the laws are written on

The README's first count ("about 26 parse with `oxc-parser`, about 15 use `ts-morph`") needs a correction:

- **26 files** of `Laws/` call `parseSync`, `parsedAs`, `readProgram` or `readStatements`; 14 of them import
  `oxc-parser` directly, the rest through `tryCode.ts` (`rg -l "readProgram|readStatements|parseSync"`).
- **One parse helper** carries most of them: `parsedAs` and `readProgram` in
  [tryCode.ts:832-860](../../../packages/tooling/tool/cli/src/commands/Laws/internal/tryCode.ts).
- **One harness** carries the ledger laws: `ListedSpec` in
  [listed.ts:73](../../../packages/tooling/tool/cli/src/commands/Laws/internal/listed.ts). Each law there is a
  name, its words, its ledger, what it leaves out, and `offsets(read)(program)`, a pure function from a parsed tree to
  the offsets that break it. The harness parses each file itself (line 495). About 55 declarations are typed
  `ListedSpec`.
- **ts-morph**: one law file, [DocOverloads.check.ts:14](../../../packages/tooling/tool/cli/src/commands/Laws/DocOverloads.check.ts),
  and eight more source files outside `Laws/` (the documentation extractor and fixer, the schema index, the Alchemy
  ceiling), with three tests. Twelve files in all, not fifteen.
- **oxlint**: ten root `.oxlintrc.*.jsonc` profiles and twelve nested `.oxlintrc.json` files, one a package. Seven laws
  run oxlint through `oxlintReport.ts`.

### Helpers a new fix could reuse

- `parsedAs` / `readProgram` and the node helpers (`nodes`, `nodesIn`, `syntaxNodeTypes`, `identifierName`) in
  `tryCode.ts`; `nodesOf` and `children` in `shapesCode.ts`; `bare`, `isNamed`, `isTest` in `idiomsCode.ts`.
- `ListedSpec`, `listedLaw` and `listedLawOf` in `listed.ts`: the place for a `fix` beside `offsets`.
- `editedText` in `effectImportsCode.ts:661` and the cursor applier in `identityFix.ts:103-147`. These are two appliers
  for the same job, and the first goal should make them one.
- `lineOf`/`linesOf` (`lines.ts`), `silencings` (`directives.ts`), the ledger compare (`ledger.ts`), the source budget
  and `Unread` (`budget.ts`).
- `ReadOnce` ([ReadOnce.service.ts](../../../packages/tooling/tool/cli/src/commands/Check/ReadOnce.service.ts)): it
  reads each file's text once for the 46 ledger laws, and by its own header deliberately does not keep the trees,
  "since every law holding every tree at once would cost the memory this goal bounds".

## 2. The candidate engines

### Pinned versions

From [package.json](../../../package.json) (catalog, lines 103-147), the CLI's
[package.json:130-133](../../../packages/tooling/tool/cli/package.json) and `bun.lock`:

| Package | Version |
| --- | --- |
| `oxlint` | 1.95.0 |
| `oxlint-tsgolint` | 7.0.2009 |
| `tsrs` | 7.1.0-beta.tsrs5 |
| `oxfmt` | 0.81.0 |
| `oxc-parser` (CLI) | 0.161.0 (the lock also holds 0.141.0 and 0.148.0 for other dependents) |
| `ts-morph` | 28.0.0, with `@ts-morph/common` 0.29.1, which bundles **TypeScript 6.0** (`versionMajorMinor = "6.0"` in its `dist/typescript.js`) |
| `typescript` | ~7.0.2 (installed 7.0.2) |
| `@effect/tsgo` | 0.74.1; `prepare` runs `effect-tsgo patch --typescript --oxlint --tsrs` ([package.json:32](../../../package.json)) |
| `effect` | 4.2.0 |
| `@shadcn/lint` (a JS plugin) | 0.2.5 |
| ast-grep | not installed |

The ts-morph row matters: ts-morph's types come from its own bundled TypeScript 6.0 compiler, not from the TypeScript
7 / tsrs that type-checks the repository and runs the Effect diagnostics. A ts-morph fix reads types from a second
compiler.

### oxlint

**Built-in rules with fixes, as used here.** The two the repository applies with `--fix` are `sort-imports` and
`import/consistent-type-specifier-style`. The others in the root profiles are `import/no-cycle`,
`no-restricted-imports`, `no-restricted-properties`, `typescript/consistent-type-assertions`,
`typescript/no-non-null-assertion`, `react/only-export-components`, `typescript/no-deprecated`,
`typescript/no-floating-promises`, `typescript/await-thenable` and `typescript/no-misused-promises`. As far as I know
none of these has a fix that keeps behaviour, though a few offer suggestions (unverified: the per-rule fix markers sit
in oxlint's binary and rule pages, which I did not read one by one).

**Custom rules with fixers.** At 1.95.0, yes. The plugin API ships as the `oxlint/plugins-dev` export
(`node_modules/oxlint/package.json`). Its types give
ESLint's `Fixer` (`replaceText`, `replaceTextRange`, `insertTextBefore`, `removeRange`), `fix` and `suggest` on a
report, `meta.fixable` and `meta.hasSuggestions`, `create` or `createOnce`, a `scopeManager`, comments and tokens, and
a `RuleTester` (`node_modules/oxlint/dist/plugins-dev.d.ts:3262-3289, 4245-4412, 4582`). The docs say fixes and
suggestions from JS plugins are applied: `--fix` applies fixes, `--fix-suggestions` applies suggestions, and
`--fix-dangerously` applies dangerous fixes ([JS Plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins.html),
[Automatic fixes](https://oxc.rs/docs/guide/usage/linter/automatic-fixes),
[JS Plugins Alpha](https://oxc.rs/blog/2026-03-11-oxlint-js-plugins-alpha.html)). The three flags appear in the
native binding's strings. `jsPlugins` is already used, in
[.oxlintrc.shadcn.jsonc:18](../../../.oxlintrc.shadcn.jsonc).

**Types.** A JS plugin rule cannot read types. The type file says it outright: "Oxlint does not offer any parser
services" (`plugins-dev.d.ts:3822-3826`), and `lint.js:11811` freezes `parserServices` as `{}`. The docs agree:
custom type-aware rules for JS plugins are not supported, and the TypeScript-ESLint rules are built into oxlint's own
type-aware mode instead ([JS Plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)).

**Type-aware mode.** Built-in type-aware rules run on tsgolint, or on tsrs when it is installed, and fix with
`--type-aware --fix` ([Type-Aware Linting](https://oxc.rs/docs/guide/usage/linter/type-aware),
[Type-Aware Alpha](https://oxc.rs/blog/2025-12-08-type-aware-alpha),
[tsrs](https://oxc.rs/blog/2026-11-17-faster-type-aware-linting-with-tsrs)). The binding also refuses
`--type-check-only` with any fix flag. Here, `deprecated-apis` and `promises` use it (`"options": { "typeAware": true }`).

**Known limits for us.**

- JS plugins are labelled alpha.
- A plugin runs in oxlint's JS runtime, not in an Effect program. It cannot compare a ledger with `main`, apply a
  named exception list with its reasons, or report `Unread` the way the laws do (`budget.ts`, `ledger.ts`).
- The deprecated-apis law exists because oxlint "passes over a file its config ignores, drops a finding a comment or
  an `overrides` entry turns off ... each without a word"
  ([DeprecatedApis.check.ts:9-16](../../../packages/tooling/tool/cli/src/commands/Laws/DeprecatedApis.check.ts)).
  Every law moved into oxlint would need that same wrapper.

**Speed.** One oxlint process parses each file once for all its rules, in Rust, on every core. JS plugin rules add a
transfer of the AST to JS and a JS visit. I found no recorded number for that here. The closest record is
`assertions:check`, oxlint over the tree with two built-in rules: 58.6 s inside the one-process ledger run, the slowest
law there ([step 9](../../../goals/check-footprint/history/2026-12-05-step-9-two-exceptions.md)), on a shared
four-core runner.

### The house pattern: an oxc-parser walk and a text splice

**What it does.** `parseSync` gives an ESTree-shaped program with `start`/`end` spans and comments. A law walks it with
its own helpers. A repair makes edits by span and splices them in, then formats with oxfmt where it bothers to.

**What it does well.**

- It is already an Effect program inside a command (commands-only holds).
- It sits beside the law that finds the places, so the fix and the refusal read the same offsets.
- It is pure (`offsets` takes a program and returns numbers), so a fix can be a pure function `program → Edit[]`,
  tested by text before, text after and a second run.

**What it lacks.**

- No types.
- No editor feedback beyond what the hook prints.
- One parse a law: the harness parses again for each spec.
- Two edit appliers, and no shared overlap or conflict rule between laws that edit the same file.

oxc-parser 0.161.0 also ships a `Visitor` class (`node_modules/oxc-parser/src-js/index.d.ts:13`). The laws do not use
it; they walk with their own `nodes`/`children`.

### ts-morph

**What it adds.** Types, and a manipulation API (it can rename a symbol across files with a project).

**What it costs.**

- **Program size.** The audit measured one package's TypeScript program at about 2,900 files loaded, peaking at
  0.5 GiB before checking ([AUDIT.md, "The heavy tasks"](../../../goals/check-footprint/AUDIT.md)). That is a tsrs/tsc
  program, not a ts-morph one; no ts-morph run was ever timed here. The `doc-inputs` tasks, which build a TypeScript
  program for each tsconfig of a package, are the nearest recorded relatives: 41 of them sit in the floor every check
  pays (same section).
- **A second compiler.** It runs TypeScript 6.0 while the repository checks with 7, so a type it reads can differ from
  the one CI judges (the risk is inferred, not observed).

It is the only engine here that both sees types and can write, from inside a command.

### ast-grep

Not installed. What it adds, from its docs:

- Rules in YAML with a pattern, a `fix`, and `transform` and `rewriters` for building the replacement
  ([Rewrite Code](https://ast-grep.github.io/guide/rewrite-code.html),
  [Transformation](https://ast-grep.github.io/reference/yaml/transformation.html),
  [Rewriter](https://ast-grep.github.io/reference/yaml/rewriter.html); rewriters are marked experimental).
- One scan applies many rules.

What it lacks:

- Types (tree-sitter syntax only; unverified beyond the docs' silence on types).
- Our ledgers and exceptions.
- A runtime in this repository: it would be a new dependency and a second rule language beside TypeScript. Run from a
  `*.command.ts` it fits commands-only, and its YAML files would be data, not scripts.

It is good at upgrade-style rewrites (`$A.foo($B)` → `$A.bar($B)`), and nothing we have parses that pattern.

### The Effect language service (@effect/tsgo)

**What runs today.** The repository runs the patched tsrs/tsgo with the Effect plugin. `tsconfig.base.json` sets
almost every Effect diagnostic to `"error"` with no per-file overrides ([tsconfig.base.json:94-202](../../../tsconfig.base.json):
"every rule is an error everywhere, tests included"). They fail the type-check, not a law.

**Overlap with laws.** These diagnostics already cover ground near a law (rule names from
`node_modules/@effect/tsgo/README.md:81-249`):

| Law | Effect diagnostic near it |
| --- | --- |
| `try` | `tryCatchInEffectGen` (only inside a generator) |
| `promises` | `newPromise`, `asyncFunction`, `promiseInEffectSuccess`, `promiseAllInEffect` |
| `waits` | `globalTimers`, `globalDate` (the law is about tests and `DateTime.nowUnsafe`, so the overlap is partial) |
| native arrays and strings | `preferEffectArray`, `preferEffectString`, `preferEffectRecord` |
| `deprecated-apis` | `outdatedApi` (v3 to v4 removals and renames only), set to error at line 202 |
| `imports` | `preferNamespaceImport`, `preferBarrelImport`, and "the import quick fixes" (README:442) |
| no global `Error` | `extendsNativeError`, `globalErrorInEffectFailure`, `globalErrorInEffectCatch` |
| `or-die` / `die` | `catchDieToOrDie` |

**Quick fixes.** The service has them, and the README names the import quick fixes and `effectFnOpportunity`'s
quick-fix variants (README:386, 442). Which other diagnostics carry one is not in the README's table, and I did not
check rule by rule (unverified).

**Applying them from a command.** Not possible with the shipped CLI. Its `diagnostics` command takes `--file`,
`--project`, `--format` (json, pretty, text, github-actions), `--strict`, `--severity`, `--progress`, `--lspconfig`
and `--list-files`, and nothing that writes (`node_modules/@effect/tsgo/dist/effect-tsgo.cjs:211240-211254`). A fix
applied from a command would mean driving the language server as an LSP client (code actions, then apply the edits),
which nothing here does today.

**The refactors** (`asyncAwaitToFn`, `effectGenToFn`, `typeToEffectSchemaClass` and the others, README:251-276) are
editor actions too.

### Upgrade codemods

**What Effect ships.** I found no codemod. Effect's v3 to v4 path is a written migration guide with import and API
rename maps, an API-diff tool mentioned in a recap, and agent skills built on the guide
([MIGRATION.md](https://raw.githubusercontent.com/Effect-TS/effect/main/MIGRATION.md),
[v4 beta July recap](https://effect.website/blog/effect-v4beta-july-recap)). The installed `effect` 4.2.0 carries no
migration data; its `dist` holds three `@deprecated` tags in all.

**What `deprecated-apis` reads.** It runs oxlint's `typescript/no-deprecated`, which reads each symbol's `@deprecated`
JSDoc. It has no table, and nothing machine-readable in it names the replacement.

**One table for both.** A rename table could drive a refusal and a repair, but it would be a new, third thing: a
`*.data.ts` of `{module, old, new}` rows, decoded by a schema. A law refuses the old names and a command rewrites them
(an import specifier or a member access, which is syntax-only for a plain rename). It would not replace
`no-deprecated`, which covers every library's deprecations with no table, and it would duplicate `outdatedApi` for the
v3 to v4 moves the Effect plugin already knows.

### Comparison

| | oxlint built-in | oxlint JS plugin | House pattern (oxc-parser + splice) | ts-morph | ast-grep | Effect LS quick fixes |
| --- | --- | --- | --- | --- | --- | --- |
| Can express a fix | only its own rules | yes, ESLint fixer | yes | yes, with manipulation | yes, YAML `fix` | yes, in the editor |
| Sees types | type-aware rules only | no | no | yes (TS 6.0) | no | yes (TS 7 / tsrs) |
| One parse for many rules | yes | yes | not today (one a spec); a runner can make it so | one program for all | yes | yes |
| Editor feedback | yes (oxc language server) | yes, per the docs | no | no | yes (its LSP; not set up) | yes |
| One file, fast | yes | yes (unmeasured) | yes, one parse (unmeasured) | no: a program is a package | yes | no: a program |
| Fits commands-only | through `Tools.data.ts` | yes, as config plus a plugin module the CLI owns | yes | yes | through a command | no command can apply them |
| Ledgers, exceptions, `Unread` | no | no | yes | yes | no | no |
| Cost to move existing laws | none to stay | rewrite 26 files and the harness as plugins, and wrap each for ledgers | none; add `fix` per spec | n/a | rewrite as YAML, lose the ledger semantics | n/a |

## 3. What the checks cost today

### How the laws are grouped

- The CLI's [turbo.json](../../../packages/tooling/tool/cli/turbo.json) holds 88 `*:check` tasks.
- `lawTasks` replaces the 46 laws that compare their ledger with `main` with one task, `ledger-laws:check`, which runs
  them one after another in one process over `ReadOnce`
  ([CheckLaws.command.ts:57-86](../../../packages/tooling/tool/cli/src/commands/Check/CheckLaws.command.ts),
  [step 9](../../../goals/check-footprint/history/2026-12-05-step-9-two-exceptions.md)).
- `longestLaws` starts `promises:check` and `ledger-laws:check` at once in a turbo run of their own (lines 83-86; the
  comment there says `promises` takes 182 to 192 s, and `dual` alone 105 to 164 s).
- The other laws are a fresh `bun` each: 0.25 s of CPU and about 70 MiB to start the CLI, "lists the tree and parses
  every code file again" ([AUDIT.md, "The floor every check pays"](../../../goals/check-footprint/AUDIT.md)).

### Recorded times

| What | Figure | Source |
| --- | --- | --- |
| The laws one after another on the workstation | 314 s of CPU, most 3 to 5 s each | AUDIT.md, floor (from ci-speed) |
| `promises:check` | never cached, median 62 s over 430 runs; 56 s wall, 264 s CPU, 5 GiB private alone | AUDIT.md; [the baseline](../../../goals/check-footprint/history/2026-12-05-the-baseline.md) |
| `ledger-laws:check`, one CI run | 418 s, against 1,543 s of task time when the 46 ran as tasks ten at a time | step 9 |
| Slowest of the 46 in that run | `assertions` 58.6 s (oxlint), `cause-string` 45.0 s, `dual` 38.9 s, `decision-pointers` 22.4 s, `die` 15.6 s, `block-files` 15.4 s, `fn-return` 13.2 s, `atom-builds` 12.6 s; most others under 10 s | step 9, the run's log |
| The root laws on the workstation (pre-push step) | 1 min 47 s wall, 776 s CPU, 8.5 GiB private (most 9.2) | the baseline |
| The documentation laws (pre-push step) | 2 min 16 s wall, 537 s CPU, 5.7 GiB | the baseline |
| `check:changed`, one file changed | 2 min 36 s wall, 1,281 s CPU, 9.4 GiB | the baseline |

### CI, read on 2026-12-05

I read the job times of the last ten successful runs of `ci.yml` (`gh run list --workflow ci.yml --status success
--limit 10`, `gh run view <id> --json jobs`) and six failed ones from the last twenty. All twenty of the latest runs
were pull requests from 16:08 to 16:52 UTC; 12 failed, 7 were cancelled, and none was green.

| Job | Successful runs: wall time | All 16 completed |
| --- | --- | --- |
| The root laws | 343 to 714 s, median 462 s (7 min 42 s) | median 506 s, longest 914 s |
| The documentation laws | 139 to 386 s, median 357 s | median 355 s |
| Check, test and build of the CLI and the catalog's domain | | median 486 s |
| Check, test and build (all but the two longest) | | median 437 s |

In the merge group run 47521068772, the root laws' step "Run the selected laws" took 574 of the job's 599 s. Setup
(checkout, node, bun, install) took 23 s.

### Not recorded

- Any law's time split into reading, parsing and judging.
- Any law's own peak memory (the recorder measures whole runs).
- The time of one parse of one file.
- The edit hook's wall time.
- oxlint's cost with a JS plugin.
- ts-morph's time or memory on this tree.
- Which laws are slowest outside the 46: CI keeps turbo's times ("Keep turbo's times" is a step), but I did not read
  those artifacts.

## 4. The edit hook

**What it does now.** [.claude/settings.json](../../../.claude/settings.json) runs five commands after an edit:

- After `Edit|Write|MultiEdit`, four, each with a 20 s timeout: `laws format-hook`, `hook defaults`, `hook shapes` and
  `hook idioms`.
- After `Edit|Write`, one with a 5 s timeout: `hook schema-idiom`.

Each is a fresh `bun` starting `bin.main.ts`. `format-hook` runs the checkout's oxfmt on the one file and "never
refuses and never fails" ([FormatHook.task.ts:1-8, 62-96](../../../packages/tooling/tool/cli/src/commands/Laws/FormatHook.task.ts)).
`hook idioms` and `hook schema-idiom` parse the file with oxc-parser (`IdiomHook.rules.ts`,
`SchemaIdiomsHook.task.ts`). So one edit already pays five CLI starts, about 1.25 s of CPU and about 350 MiB by the
audit's per-start figures, and at least two parses of the same file. That is an estimate from those figures; nobody
measured it.

**The budget.** The repository states none besides the harness timeouts (20 s and 5 s). The decision of 2026-12-05
says the packet must measure it first
([the decision](../decisions/2026-12-05-safe-fixes-run-in-the-edit-hook-and-lint-fix.md)). I found the hooks only in
`.claude/settings.json`: no other harness's hook file in this checkout names them.

**What safe fixes in the hook would need.**

- One process for the edited file: read once, parse once with `parsedAs`, run every safe fix's `program → Edit[]`,
  apply them through one applier that refuses overlaps, run oxfmt once, then answer the idiom and shape findings from
  the same tree. This folds the four 20 s hooks into one start.
- A fixed point: after the edits, parse again and run the fixes once more. Anything that still edits is a bug of a fix,
  as `identityFix` already checks with its second parse.
- The hook's rule kept: it never refuses and never fails. A fix that throws, or edits that overlap, leave the file as
  formatted.

**What must stay out of it.**

- Any type program (ts-morph, tsrs, the Effect diagnostics, oxlint's type-aware mode). Each costs a package's program,
  seconds and hundreds of MiB.
- Any fix that reads another file.
- Any ledger compare with `main` (a git read and a ledger parse).
- Every reviewed codemod.

## 5. Recommendation

- **Safe syntax fixes: the house pattern.** Add an optional `fix: (read) => (program) => ReadonlyArray<Edit>` to
  `ListedSpec`, beside `offsets`. Make `editedText` and the identity applier one module. Every safe fix runs in two
  places: the hook's one-parse pass, and a `laws fix [files]` command that `lint:fix` calls before oxfmt. Each fix has
  the three tests the identity fix has: text before, text after, a second run that changes nothing.
- **Safe type-dependent fixes.** Where oxlint has a built-in type-aware rule with a safe fix, use it in `lint:fix`.
  Otherwise use ts-morph, in `lint:fix` only, over the changed files' package, and never in the hook. Write few of
  these, because ts-morph reads types from TypeScript 6.0. Start with none, and add one only when a census shows a
  refusal that cannot be repaired from syntax and comes up often.
- **Reviewed codemods.** One `*.command.ts` per codemod, on the house pattern, with ts-morph where it needs types. Each
  is run as a sweep whose pull request is its output alone ([sweeps](../../../docs/standards/sweeps.md)). Do not adopt
  ast-grep for this.
- **Upgrade codemods.** When the next re-pin moves an API: a rename table as a `*.data.ts` with its schema, one
  command that rewrites imports and member accesses from it on the house pattern, and the same table read by a law that
  refuses the old names until the sweep lands. `typescript/no-deprecated` stays the general refusal. `outdatedApi`
  covers v3 to v4.
- **One pass for the existing laws.** Not in the first goal. The first goal builds the one-parse runner only for the
  specs that carry a `fix`, which is what the hook needs. Running all of `ledger-laws:check` over one parse a file
  (every spec's `offsets` on each tree, then dropping the tree, which keeps `ReadOnce`'s memory rule) is a later goal,
  measured against the 418 s record. Most of the 46 take under 10 s, and what makes the job long is a few heavy laws,
  `promises` beside it, and the documentation chain. Parsing once a file would not fix those.

**The strongest argument against.** oxlint's JS plugins already offer what the house pattern would have to build:

- one parse for every rule, in a process that already runs on every core;
- fixes and suggestions applied by `--fix` and `--fix-suggestions`;
- editor feedback through oxc's language server, which an agent's edit never gets from a hook line;
- a `RuleTester`.

Every fix we write on our own harness is a rule we may rewrite later if the laws move to oxlint, and the 2026-12-05
decision already names "one faster engine" as the later goal. If that engine is oxlint, writing fixes now as
oxlint-plugin rules, for the syntax-only laws that keep no ledger, avoids writing them twice.

The answer, for now: those plugins are alpha, they cannot see types, and they cannot hold the ledgers, exceptions and
`Unread` reports that 46 laws rest on. Moving would wrap every law in the same machinery `deprecated-apis` needed. A
fix written as a pure `program → Edit[]` over an ESTree program is close to an oxlint fixer's shape (`replaceTextRange`
by span), so a later move is a port, not a rewrite.

## 6. Needs Benjamin

1. **On which engine are the safe syntax fixes written?**
   - **On the laws' own harness, a `fix` beside `offsets` (recommended).** The fixes sit beside the code that finds
     the places, keep ledgers and exceptions, and run in one process in the hook. No new dependency. A later move to
     oxlint is a port of span edits.
   - **As oxlint JS plugin rules.** One parse, editor feedback and `--fix` come free. It is alpha with no types, and
     every law with a ledger needs a wrapper, as `deprecated-apis` does.
   - **As ast-grep YAML rules.** It is short for pattern rewrites, but a new dependency and a second rule language, with
     no types and no ledgers.
2. **How does the edit hook carry the safe fixes?**
   - **Fold `format-hook`, `hook defaults`, `hook shapes` and `hook idioms` into one command that parses the file once,
     fixes, formats and reports (recommended).** One CLI start in place of four, about 1 s of CPU less an edit by the
     audit's figures (an estimate). The hook still never refuses.
   - **Add the fixes to `format-hook` only.** It is the smallest change, but the file is parsed again by each of the
     other hooks and one more start is paid.
   - **Leave the hooks as they are; fixes go in `lint:fix` only.** That reverses part of the answered decision, so it
     would need a superseding one.
3. **May a safe fix that needs types run anywhere unasked?**
   - **Only in `lint:fix` and in sweeps, never in the hook (recommended).** A type program costs seconds and hundreds
     of MiB, and ts-morph's TypeScript 6.0 is not the compiler CI judges with.
   - **Also in the hook, under a time budget to be measured.** Fewer refusals reach the agent, but the hook is slow on
     every edit and types may disagree with CI's.
   - **Nowhere until the faster engine.** Only syntax fixes for now; repairs that need types stay hand work.
4. **When do the existing oxc-parser laws move to one parse a file?**
   - **After the first goal, as its own goal measured against the 418 s record (recommended).** The first goal builds
     the one-parse runner only for the specs with a fix. The records show the job's length comes from a few heavy laws,
     not from parsing.
   - **In the first goal.** It is one design with no rework, but the first goal grows and the repairs wait.
   - **Not at all; the 46 stay one parse a law.** This keeps `ReadOnce`'s design as it is.

## What I read and what I did not

**Read:**

- The packet's README and four decisions.
- The `Laws/` folder by `rg`, with `tryCode.ts`, `listed.ts`, `effectImportsCode.ts`, `identityFix.ts`,
  `EffectImports.check.ts`, `Identity.check.ts`, `Encoded.check.ts`, `DeprecatedApis.check.ts` and
  `FormatHook.task.ts` in part.
- `ToolLaws.command.ts`, `Laws.command.ts` in part, `Tools.data.ts`, `LintFix.schema.ts`, `LintFix.task.ts`,
  `DocMaintenance.command.ts`, `DocFix.rules.ts` in part, `RootScripts.rules.ts` in part, `CheckLaws.command.ts` and
  `ReadOnce.service.ts` in part.
- The ten root oxlint profiles' rules, `tsconfig.base.json`'s Effect plugin block, and `.claude/settings.json`'s
  hooks.
- `goals/check-footprint/AUDIT.md` (the floor, heavy tasks and CI sections), its history files for the baseline and
  step 9.
- The installed `oxlint`, `oxc-parser`, `@ts-morph/common` and `@effect/tsgo` type files, README and CLI bundle in
  part.
- The oxc, ast-grep and Effect pages linked above.
- `gh` job times for 16 CI runs.

**Not read:**

- Every law end to end.
- turbo's kept times in CI artifacts.
- The per-rule fix markers of oxlint's built-in rules and of the Effect diagnostics.
- The tsrs documentation.
- ts-morph's own documentation.
- Any law's tests beyond those named.

Nothing was run, so every speed claim about one parse, about JS plugins and about ts-morph on this tree is a
prediction, not a measurement.
