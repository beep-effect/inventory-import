---
type: Research
title: "What each law reads: declared inputs against the code, law by law"
description: "Every law task of inventory-import at 7b8329955, its declared turbo inputs set beside the files, git objects and installed packages its code really reads, whether it judges a file alone, with a ledger compared with main, or across files, and what step 3 of check-selection can build on."
---

# What each law reads

Read at `origin/main` `7b8329955` on 2026-12-05. Every claim says where it comes from: **read in source** (the law's
code, `turbo.json`, a workflow, with file and line), **read in a doc**, or **measured** (a time someone recorded, with
where). **Inferred** marks a step of reasoning that no line shows. No check, law, test or turbo run was made for this
report; nothing was timed.

## The short answer

1. **91 law tasks.** `rootLaws` finds 91; `lawTasks` gives turbo 45 of them, one of which (`ledger-laws:check`) runs 46
   more in one process. CI's `laws` jobs run nothing outside `lawTasks`.
2. **74 declare inputs, 17 declare none** (16 in the tooling package's `turbo.json`, and `doc-ledgers:check`).
3. **60 are never cached, 31 are cached.** 21 of the 46 "ledger laws" compare nothing with main any more.
4. **29 laws read a file their inputs do not name**, beyond the 17 that name nothing. 4 of the 29 are cached, so turbo
   can replay a wrong verdict today: `collections`, `model-inputs`, `docs`, and `imports` (that one only when a file
   it reads appears).
5. **By class:** 35 judge each file alone (a); 22 judge each file alone against a ledger compared with main (b); 30
   need other files (c); 3 are not about files (d). `ledger-laws:check` is the 46 run together.
6. **Per file today:** 17 laws take file paths, and `laws shapes <file…>` covers `dual` and the shape rules. None of
   them compares a named file with main's ledger.

## How the list is made

**Read in source.** `rootLaws` (`packages/tooling/tool/cli/src/commands/Check/CheckLaws.command.ts:35`) takes every
`//#` task of the root `turbo.json` (there are none at this commit), `doc-ledgers:check` (the root's
`@beep/repo-cli#doc-ledgers:check`, `turbo.json:37`), and every task of `packages/tooling/tool/cli/turbo.json` that the
root does not also declare (`Turbo.schema.ts:470`). That makes 90 tasks of the tooling package (its 92 less `test` and
`test:slow`) and `doc-ledgers:check`: 91. `lawTasks` (`CheckLaws.command.ts:62`) drops the 46 names of `LedgerLaw`
(`LedgerLaws.schema.ts`), which `ledger-laws:check` runs one after another in one process
(`CheckLedgerLaws.task.ts:93`). That leaves 45. `check laws --shard documentation` runs `doc-ledgers:check` alone;
`--shard root` runs the other 44 (`CheckLaws.command.ts:96`).

**CI** (`.github/workflows/ci.yml:182-271`) runs `bun run beep check laws --shard <root|documentation>`, which is
`lawTasks`. On a push only, it runs 26 laws again by name against `LEDGER_BASE` (`ci.yml:265`): 24 of the 46, with
`promises:check` and `silenced:check`, which are already in `lawTasks`. No law runs in CI that `rootLaws` does not
list.

**What a law task's `inputs` mean.** A law is a task of `@beep/repo-cli`, so its globs start at the package; a law
names root files as `$TURBO_ROOT$/…` and its own source as `src/**` (comment at `turbo.json:4-10` of the tooling
package). A task that names no inputs is hashed on the package's own files, `packages/tooling/tool/cli/**`, and on the
root's `global.inputs`. That is turbo's default, **inferred** from how turbo documents tasks without `inputs`, not from
a line here. Report 02 described "none named" as "every file under the root"; that was true while the laws were root
tasks. For the 17 laws that name nothing, a selector that trusted `inputs` would run them only when the CLI changed.

**Abbreviations in the table.**

| Name | What it stands for |
| --- | --- |
| `CODE` | `$TURBO_ROOT$/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}` less installed, built, `.claude/worktrees`, `.agents` and the scratchpad, with the root `.gitignore`, `bun.lock` and `src/**` (for example `turbo.json:111`) |
| `AP` | the same glob kept to `{apps,packages}/**`, with `.gitignore` and `src/**` (for example `turbo.json:787`) |
| `KIT` | `packages/foundation/**/vendor.json`: the kit's manifests, whose hashed files a law leaves out (`internal/kit.ts:29-45`) |
| `L(x)` | `**/ledgers/x.json`: the ledger's root part and each package's |
| `PKG` | `{apps,packages}/**/package.json` |
| `RT` | the root `package.json` and `turbo.json` |
| `none` | no `inputs` |
| `main` | git objects at the ledger's base: `git merge-base HEAD origin/main`, or the first parent on `main`, or `LEDGER_BASE` in CI (`internal/ledger.ts:1257-1322`), read with `git ls-tree` and `git show` (`ledger.ts:1010-1040`) and `git diff --name-status -M` for renames (`ledger.ts:1334`) |
| `LIST` | `git ls-files -z --cached --others --exclude-standard`: every file git would commit (`internal/listed.ts:605-622`) |
| `UI` | the UI packages, found by walking `apps/` and `packages/` on disk for `package.json` (`Repo.service.ts:504-536`, `uiPackages.ts:259-285`) |

Turbo-file paths below are in `packages/tooling/tool/cli/turbo.json` unless they say otherwise; source paths are under
`packages/tooling/tool/cli/src/commands/`.

## Every law

"Paths" says whether the law takes a list of files today. Times are **measured** and quoted from where they were
written: "s9" is `goals/check-footprint/history/2026-12-05-step-9-two-exceptions.md` (one CI run, 47462549527, the 46
laws one after another in one process); "02" is report 02, section 7. No other law has a recorded time of its own.

### The 46 laws `ledger-laws:check` runs

| Law (turbo line) | Cached | Declared inputs | Really reads | Gap | Class | Paths | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `assertions` (19) | no | `.oxlintrc.assertions.jsonc`, `CODE` | the profile (`Laws/Assertions.check.ts:908`), `LIST` (950), `KIT` (971), `L(assertions)` (917), `L(unsafe-asserts)` (108, 1317), each decision an approval names, from git's index (1129-1160), `unsafeAssert.ts` (986), `main` (980, 1366) | ledgers, `KIT`, decision files | c: an approval holds only while its decision file says so | no | 58.6 s (s9) |
| `atom-builds` (40) | no | `AP`, `**/package.json`, `L(atom-builds)` | `git grep` for `perKey` over every `*.ts`/`*.tsx` (`AtomBuilds.check.ts:228-245`), workspaces, `UI` (299), the UI files, `main` (312) | none | c: where `Atom.family` may be called depends on the one package that exports `perKey` | no | 12.6 s (s9) |
| `atom-names` (58) | no | `{apps,packages}/**/*.atoms.{ts,tsx}`, `PKG`, `L(atom-names)` | `UI`, `.atoms.ts` files of UI packages (`AtomNames.check.ts:182-200`), `main` | none | b | no | 3.2 s (s9) |
| `block-files` (75) | no | `PKG`, src and test code, `L(block-files)`, `ledgers/block-files.reads.json` | workspaces, `UI`, each workspace's `src/` and `test/` walked on disk (`BlockFiles.check.ts:1700-1935`), both ledgers, `main` | none | c: a relation moves to "the package's `.model.ts` when exactly one file declares a model", and the state files are collected across every web package (1703-1731) | no | 15.4 s (s9) |
| `cause-string` (111) | no | `CODE` | `LIST` code less `.agents/`, `.codex/`, scratchpad, `vendor/` (`Shapes.check.ts:52`), `KIT` (`Failures.check.ts:78`) | `KIT` | a | yes | 45.0 s (s9) |
| `comment-paths` (159) | no | `CODE`, `KIT`, `L(comment-paths)` | code, `KIT`, `L(comment-paths)`, `main` (`Comments.check.ts:109-114, 318`) | none | b | no | 21.0 s (s9) |
| `component-names` (180) | no | `{apps,packages}/**/*.tsx`, `PKG`, `L(component-names)` | `UI`, UI source files (`ComponentNames.check.ts:66-72, 260`), `main` | none | b | no | 3.0 s (s9) |
| `decision-pointers` (272) | no | `CODE`, `KIT`, `**/decisions/*.md` | code, `KIT`, every `decisions/*.md` (`Comments.check.ts:234-245`), the code file each decision's `governs:` names (262-272) | none | c: a pointer in a code file holds only if one decision file has that slug and lists the file; a decision's `governs:` holds only if the code declares the name (`Comments.check.ts:172-195, 333-355`) | no | 22.4 s (s9) |
| `defaults` (292) | no | own code globs, `KIT`, `defaults-baseline.json` | own code (`Defaults.check.ts:447-470`), `KIT` (958), the baseline (89), `main`: its tree and the old text of a renamed file (1023-1039) | none | b | yes | 9.1 s (s9) |
| `diagnostics` (342) | no | `CODE` | code less what it leaves out (`Diagnostics.check.ts:301`), `L(diagnostics)` (77), `main` (323) | `L(diagnostics)` | b | no | 1.3 s (s9) |
| `die` (359) | no | `CODE` | as `cause-string` (`Failures.check.ts:165-171`) | `KIT` | a | yes | 15.6 s (s9) |
| `dual` (396) | no | `CODE` | code, `KIT`; three specs, none with a ledger (`Shapes.check.ts:60-66`; `ShapeRules.check.ts:270-298`) | `KIT` | a | via `laws shapes` | 38.9 s (s9); 203 s in a task of its own on main's push run 47461361454 (s9) |
| `empty-checks` (413) | no | `CODE` | code, `KIT` (`IdiomRules.check.ts:39-45`) | `KIT` | a | yes | 8.2 s (s9) |
| `event-props` (431) | no | `AP`, `**/package.json`, `L(event-props)` | `UI`, UI source (`EventProps.check.ts:64-70`), `main` | none | b | no | 1.6 s (s9) |
| `fast-refresh` (462) | no | none | `.oxlintrc.fast-refresh.jsonc` (`FastRefresh.check.ts:380`), `LIST` kept to five screen folders (`uiPackages.ts:156-169`), installed `node_modules/.bin/oxlint` (329), `L(fast-refresh)` (388), `main` | all | b | no | 0.5 s (s9) |
| `fn-return` (469) | no | `CODE` | code, `KIT` (`ShapeRules.check.ts:234-259`) | `KIT` | a | via `laws shapes` | 13.2 s (s9) |
| `hazards` (506) | no | `CODE`, `KIT` | code, `KIT` (`Comments.check.ts:125-130`) | none | a | no | 5.7 s (s9) |
| `literal-aliases` (576) | no | `CODE` | code, `KIT`, `L(literal-aliases)` (7 parts), `main` (`LoopLaws.check.ts:82-88`) | `L(literal-aliases)`, `KIT` | b | no | 7.9 s (s9) |
| `loggers` (627) | no | `CODE` | as `cause-string` (`Failures.check.ts:248-254`) | `KIT` | a | yes | 5.7 s (s9) |
| `metrics` (648) | no | `CODE` | as `cause-string` (`Failures.check.ts:309-314`) | `KIT` | a | yes | 6.2 s (s9) |
| `module-folders` (681) | no | `{apps,packages}/**/{src,test}/**`, `PKG`, `L(module-folders)` | workspaces, `UI`, `LIST`, `main` (`ModuleFolders.check.ts:247-364`) | none | c: a package's folders are judged against its manifest's `modules` | no | 0.8 s (s9) |
| `module-headers` (696) | no | `CODE` | code, `KIT` (`IdiomRules.check.ts:70-76`) | `KIT` | a | yes | 5.5 s (s9) |
| `native-arrays` (713) | no | `CODE` | code, `KIT` (`IdiomRules.check.ts:87-93`) | `KIT` | a | yes | 6.9 s (s9) |
| `opaque-structs` (752) | no | `CODE` | code, `KIT` (`ShapeRules.check.ts:372-378`) | `KIT` | a | no | 7.3 s (s9) |
| `option-identity` (769) | no | `CODE` | code, `KIT`, `L(option-identity)` (3 parts), `main` (`LoopLaws.check.ts:63-69`) | `L(option-identity)`, `KIT` | b | no | 6.4 s (s9) |
| `or-die` (787) | no | `AP`, `KIT`, `L(or-die)` | code under `apps/`, `packages/` less tests and `KIT`, `L(or-die)` (no part exists), `main` (`OrDie.check.ts:178-213`) | none | b | no | 5.3 s (s9) |
| `pattern-keys` (825) | no | `PKG`, `L(pattern-keys)` | `UI`, each package's manifest and a file it names (`PatternKeys.check.ts:398-420`), `main` | not read past line 420 | c: a key is judged against the kinds the package opens | no | 0.6 s (s9) |
| `props-types` (874) | no | `{apps,packages}/**/*.tsx`, `PKG`, `L(props-types)` | `UI`, UI `.tsx` files (`PropsTypes.check.ts:66-72, 239`), `main` | none | b | no | 0.6 s (s9) |
| `provenance` (892) | no | `CODE`, `KIT`, `goals/**`, `L(provenance)` | the goals' folder names from `LIST` (`Comments.check.ts:212`), code, `KIT`, `L(provenance)`, `main` (310) | none | c: a comment is refused if it names any goal there is, so a new goal folder can fail an unchanged file | no | 10.1 s (s9) |
| `readonly` (911) | no | `CODE` | code, `KIT`, `L(readonly)` (1 part), `main` (`Shapes.check.ts:77-83`) | `L(readonly)`, `KIT` | b | no | 6.6 s (s9) |
| `reporting` (956) | no | `CODE` | as `cause-string` (`Failures.check.ts:148-154`) | `KIT` | a | yes | 4.4 s (s9) |
| `runs` (973) | no | `CODE` | as `cause-string` (`Failures.check.ts:210-216`) | `KIT` | a | yes | 3.8 s (s9) |
| `schema-types` (991) | no | `CODE` | code, `KIT`; two specs, no ledger (`ShapeRules.check.ts:320-358`) | `KIT` | a | no | 9.5 s (s9) |
| `scopes` (1008) | no | `CODE` | as `cause-string` (`Failures.check.ts:340-345`) | `KIT` | a | yes | 4.4 s (s9) |
| `scripts` (1042) | no | none | the name of every file in `LIST` (`Scripts.check.ts:286`), the text of manifests and workflows (231, 259); no ledger (21-22) | all | c: an exception that names no file fails (`Scripts.check.ts:290`), a fact about the whole listing | no | 0.2 s (s9) |
| `service-shape` (1044) | no | `CODE` | code, `KIT` (`ShapeRules.check.ts:217-223`) | `KIT` | a | no | 5.3 s (s9) |
| `span-keys` (1095) | no | `CODE` | as `cause-string` (`Failures.check.ts:279-285`) | `KIT` | a | yes | 4.4 s (s9) |
| `squash` (1112) | no | `CODE` | as `cause-string` (`Failures.check.ts:55-61`) | `KIT` | a | yes | 4.4 s (s9) |
| `swallow` (1129) | no | `CODE` | as `cause-string` (`Failures.check.ts:89-95`) | `KIT` | a | yes | 4.7 s (s9) |
| `test-asserts` (1193) | no | `CODE` | code, `KIT`, `L(test-asserts)` (25 parts), `main` (`LoopLaws.check.ts:40-50`) | `L(test-asserts)`, `KIT` | b | no | 4.9 s (s9) |
| `test-bodies` (1210) | no | `CODE` | code, `KIT`, `L(test-bodies)` (4 parts), `main` (`LoopLaws.check.ts:100-105`) | `L(test-bodies)`, `KIT` | b | no | 4.8 s (s9) |
| `unchecked` (1300) | no | `AP`, `KIT`, `L(unchecked)` | as `or-die` (`Unchecked.check.ts:182-215`) | none | b | no | 3.3 s (s9) |
| `unions` (1319) | no | `AP`, `KIT`, `L(unions)` | code under `apps/`, `packages/` less tests, `KIT` and vendored UI, `L(unions)`, `main` (`Unions.check.ts:235-270`) | none | c: a place counts only if a word it compares is declared somewhere in the files read (`Unions.check.ts:252`, `placesIn` 200-214) | yes, `unionsFiles` (299), which reads every file when a word is compared | 3.2 s (s9) |
| `unrun-examples` (1337) | no | `CODE`, `KIT`, `L(unrun-examples-check)` | code, `KIT`, that ledger, `main` (`UnrunExamples.check.ts:25-56`) | none | b | no | 8.3 s (s9) |
| `waits` (1399) | no | `AP`, `KIT`, `L(waits)` | as `or-die`, with the law's exception table (`Waits.check.ts:225-260`) | none | b | no | 5.8 s (s9) |
| `words` (1417) | no | none | `UI`, UI source (`Words.check.ts:181-187, 256-287`), `L(words)`, `main` | all | b | no | 0.8 s (s9) |

`ledger-laws:check` (574): not cached, no inputs, runs the 46 above through one `Repo` read once (`ReadOnce.service.ts:36`):
**measured** 418 s in run 47462549527 (s9) and 382 s in report 02's sample (02, gap 10).

### The other 45 tasks

| Law (turbo line) | Cached | Declared inputs | Really reads | Gap | Class | Paths | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `alchemy` (16) | no | none | `vendor/alchemy/sources.json` and the files it lists (`Alchemy/AlchemyCheck.check.ts:34`), every workspace manifest from `git ls-files` (44-61), the root manifest, `bun.lock`, `vendor/alchemy/README.md` (100-126) | all | c: the pin, the overrides, every workspace's version, the lockfile and the README must agree | no | not measured |
| `boundaries` (91) | yes | `RT`, root code, `apps/**` and `packages/**` code and css, `PKG`, `scratchpad/package.json`, `src/**` | workspaces, root manifest and its `imports` (`Laws/Boundaries.check.ts:1546-1676`), each workspace's files walked on disk (1572), each manifest (1755), the scratchpad manifest (1580) | none found | c: the import graph | no | not measured |
| `ceilings` (128) | yes | `apps/*/strict-ceiling.json`, `packages/**/strict-ceiling.json`, `src/**`, `RT`; waits on `transit` | each package's `strict-ceiling.json` (`Quality/Ceilings.check.ts:156-174`) | none found | c: the ceilings must add up to at most 0 | no | not measured |
| `collections` (141) | **yes** | `CODE`, `RT` | code, `KIT` (`Laws/Collections.check.ts:23-29`, `leavesHashedKit: true`) | **`KIT`** | a | yes | not measured |
| `config-sync` (200) | yes | root, apps and packages `*.json(c)`, `.oxlintrc*`, `.oxfmtrc.json`, `.syncpackrc.json`, `vitest.config.ts`, three foundation sources, `bun.lock`, `RT`; waits on `transit` | root manifest, workspaces, `.syncpackrc.json`, tsconfigs, each workspace's manifest and folder entries, root and own `turbo.json`, `.oxfmtrc.json` (`ConfigSync/ConfigSync.task.ts:411-1108`) | none found | c | no | not measured |
| `configs` (229) | no | none | `tsrs -p tsconfig.config.json` (`Tools.data.ts:63`), then every committed tsconfig and source file (`Laws/EffectProjects.check.ts:259-283`), `tsconfig.base.json`, installed `node_modules/@effect/tsgo/schema.json` (26-27), `effect-tsgo` and `tsrs` per project (170, 236) | all | c: type-aware | no | not measured |
| `conflict-markers` (236) | yes | every file under the root less installed and built, `RT` | `git grep --untracked -I` over the tree (`Laws/ConflictMarkers.check.ts:219`), each hit's text (239) | none found | a | no | not measured |
| `cycles` (254) | yes | `.oxlintrc.cycles.jsonc`, `**/.gitignore`, `bun.lock`, code, tsconfigs, `**/package.json` | `oxlint -c .oxlintrc.cycles.jsonc .` (`Tools.data.ts:21-26`) | none found | c: the module graph | no | not measured |
| `deprecated` (317) | yes | profile, code, tsconfigs, manifests, `bun.lock`, installed manifests; waits on `patches:installed` | profile (`Laws/DeprecatedApis.check.ts:421`), `LIST` code (431), installed `tsgolint` and `oxlint` (440-470) with installed types | none found | c: type-aware | no | not measured |
| `direction-classes` (375) | no | none | `UI` (`Laws/Laws.command.ts:1545-1550`), UI code, `KIT`, `L(direction-classes)` (4 parts), `main` (`Laws/Locale.check.ts:87-94`) | all | b | no | not measured |
| `docs` (376) | **yes** | `DECISIONS.md`, `VERDICTS.md`, `decisions/**`, `docs/**`, `explorations/**`, `goals/**`, three CLI sources, `src/**`, `RT`; waits on `transit` | the corpus from `LIST` (`Docs/Corpus.service.ts:56-80`), `main`'s tree and old plans (`Decisions/Freeze.check.ts:361-375`, `Docs/PlanChanges.check.ts:591`), `apps/inventory/package.json` scripts (`Docs/CommandsPage.check.ts:58-66`, `CommandsPage.data.ts:152-154`), the help trees of `agent-record` and `app-map`, run from their sources (`Docs/Help.check.ts:74`, `Forward/Forward.data.ts:16-30`) | **`main`**; **`apps/inventory/package.json`**; **the `agent-record` and `app-map` sources** | c | no | not measured |
| `fallow-projects` (448) | yes | `.fallowrc.jsonc`, tsconfigs, `src/**`, `RT` | `.fallowrc.jsonc` (`Laws/FallowProjects.check.ts:207`), every committed tsconfig and its text (211-224) | none found | c | no | not measured |
| `format` (487) | yes | every file under the root less installed and built, `RT` | `oxfmt --check` (`Tools.data.ts:17`) | none found | a | no | not measured |
| `identity` (522) | yes | `src/**`, apps and packages source, `{package,vendor}.json` | workspaces, `git ls-files` (`Laws/Identity.check.ts:40-53`), each workspace's sources (116, 211), the resolved `@beep/identity` (60) | none found | c: each declaration's name comes from its package's composer | no | not measured |
| `imports` (534) | **yes** | apps and packages code, `PKG`, `packages/**/vendor.json`, root, `docs/` and `.claude/agents` markdown, `bun.lock`, `RT` | the same, `scripts/*.mjs` and `scripts/*.ts` (`Laws/EffectImports.check.ts:211`), and installed `effect` and `@effect/*` in every `node_modules` (149-191) | **`scripts/*`** (no such file today); installed packages, for which `bun.lock` stands (**inferred**) | c: an import path is judged against the workspaces and their files | yes | not measured |
| `internals` (550) | no | none | workspaces (`Laws/Internals.check.ts:208`), each manifest's `exports` (98-100), its `src`, `test`, `cli/src`, `cli/test` walked on disk (79, 104), `vendor.json` (147) | all | c: a package's exports against its files | no | not measured |
| `keys` (553) | yes | as `conflict-markers` | `git grep --untracked -I` over the tree (`Laws/Keys.check.ts:136`) | none found | a | no | not measured |
| `literal-case` (593) | yes | `AP`, `packages/**/vendor.json`, `.gitignore`, `bun.lock`, `src/**` | `KIT` (`Laws/LiteralCase.check.ts:190`), apps and packages code (191), vendored manifests (197) | none found | a (**inferred**: rule not read) | no | not measured |
| `locale-format` (605) | no | none | code less tooling, infra, the app's CLI and docs, `KIT`, `L(locale-format)` (6 parts), `main` (`Laws/Locale.check.ts:24-45`) | all | b | no | not measured |
| `lockfile` (610) | yes | `RT`, manifests, `packages/patches/**`, `vendor/alchemy/*.tgz`, `bun.lock`, `bunfig.toml`; waits on `transit` | the same, and `bun install --lockfile-only --offline` in a copy (`Deps/DepsLockfile.task.ts:277-319`), which reads bun's installed cache | none found (bun's cache is no file of the repository) | c | no | not measured |
| `logging-privacy` (643) | no | none | code less `shapesLeftOut`; four specs, no ledger, no kit (`Laws/LoggingPrivacy.check.ts:262-335`) | all | a | yes | not measured |
| `model-inputs` (667) | **yes** | `packages/**/{package.json,turbo.json}`, `packages/**/*.{ts,tsx}`, `src/**`, `RT` | workspaces (`Laws/ModelInputs.check.ts:603`), each package's `turbo.json` (736-739), **`mutants/mutants.json`** (751-753), `src/` walked (779) | **`mutants/mutants.json`** | c | no | not measured |
| `ontology-terms` (733) | yes | code `{ts,tsx,mjs}`, every `*.json`, manifests, `bun.lock`, `src/**`, `RT` | `Terms.vocab.ts`, `Terms.rules.ts`, `packages/ontology/enrolment.json` (`Laws/OntologyTerms.check.ts:67-78`), `git ls-files` (469), manifests and `vendor.json` (496, 629) | none found | c | no | not measured |
| `patches:check` (807) | no | none | `packages/patches` (`Patches/PatchesRead.task.ts:61-82`), the installed packages they patch (`PatchesCheck.check.ts:635`), the root `turbo.json` and each package's (752) | all | d: whether what is installed holds the patches | no | not measured |
| `patches:prove` (810) | yes | `packages/patches/**`, `vendor/alchemy/*.tgz`, `bun.lock`, `RT`, `src/**`; waits on `transit` | the same, copies of installed packages and installed `vitest` (`Patches/PatchesProve.task.ts:374-558`) | none found | d | no | not measured |
| `plural-helpers` (837) | no | none | as `locale-format`, `L(plural-helpers)` (6 parts) (`Laws/Locale.check.ts:56-61`) | all | b | no | not measured |
| `private-paths` (839) | no | none; waits on `transit` | `git grep --untracked -I` over every text file (`Laws/PrivatePaths.check.ts:185`), with an allow table in the source (38-42) | all | a | no | not measured |
| `promises` (846) | yes | profile, code, tsconfigs, manifests, `bun.lock`, installed manifests, `RT`, `src/**`; waits on `patches:installed` | profile (`Laws/Promises.check.ts:585`), the type-aware lint (608) | none found | c: type-aware | no | 343 s in run 47462549527 (s9); 316 s (02); 56 s wall alone on the workstation, three runs (`goals/check-footprint/PLAN.md:60`) |
| `refs` (931) | yes | `**/*.tsx` less vendored, `PKG`, `RT`, `src/**`; waits on `transit` | screen files from `git ls-files` (`Laws/RefCallbacks.check.ts:264`), workspaces (275), each file (280) | none found | a (**inferred**: rule not read) | no | not measured |
| `registry-order` (951) | yes | `RT`, `src/**` | root `package.json` and `turbo.json`, and the tooling package's two (`Laws/RegistryOrder.check.ts:181-202`) | none found (turbo adds the package's own two) | a: each file's names in order | no | not measured |
| `schema-messages` (989) | no | none | as `locale-format`, `L(schema-messages)` (3 parts) (`Laws/Locale.check.ts:72-77`) | all | b | no | not measured |
| `screens` (1025) | yes | `apps/inventory/{package.json,src/web/index.css,vite.config.ts}`, `packages/**/package.json`, `packages/**/src/**/*.tsx`, `RT`, `src/**`; waits on `transit` | the same (`Laws/Screens.check.ts:262-300`) | none found | c: the app's stylesheet and Vite config against every screen package | no | not measured |
| `silenced` (1062) | yes | `AP`, `RT`, `src/**` | apps and packages code (`Laws/Silenced.check.ts:170-180`) | none found | a | no | not measured |
| `sort-imports` (1077) | yes | profile, code, `bun.lock`, `RT` | `oxlint -c .oxlintrc.sort-imports.jsonc .` (`Tools.data.ts:28-33`) | none found | a (**inferred**) | no | not measured |
| `switch` (1146) | no | none | code less `.agents/` and the scratchpad (`Laws/Switch.check.ts:23`, `internal/statementLaw.ts:157-160`) | all | a | no | not measured |
| `tags` (1149) | yes | own code globs, `packages/**/vendor.json`, `RT`, `src/**` | own code and vendor manifests (`Laws/Tags.check.ts:270-298`) | none found | a (**inferred**) | no | not measured |
| `throw` (1235) | yes | `CODE` less the kit's folders | code less `throwLeftOut` (`Laws/Throw.check.ts:64-70`) | none found | a | no | not measured |
| `tracked-ignored` (1255) | no | none | `git ls-files --cached --ignored --exclude-standard` (`Laws/TrackedIgnored.check.ts:151`): git's index and every ignore rule | all | d: the index against the ignore rules | no | not measured |
| `try` (1261) | yes | `CODE`, `RT` | as `switch` (`Laws/Try.check.ts`) | none found | a | no | not measured |
| `type-imports` (1280) | yes | profile, code, `bun.lock`, `RT` | `oxlint -c .oxlintrc.type-imports.jsonc .` (`Tools.data.ts:42-47`) | none found | a (**inferred**) | no | not measured |
| `vendor` (1355) | yes | `packages/**/{vendor.json,package.json,src/**,test/**}`, `RT`, `src/**` | each `vendor.json` and the files it lists (`Vendor/VendorCheck.check.ts:513-581`); a beep-effect checkout only when one is named, which the task does not | none found | c: a manifest against its files | no | not measured |
| `version-sync` (1370) | yes | 22 globs: manifests, tsconfigs, workflows, docs, `bun.lock`, `RT` | not read past its inputs | not read | c (**inferred**) | no | not measured |
| `workflow-fingerprints` (1423) | yes | `.github/workflows/**`, `RT`, `src/**`; waits on `transit` | the workflows folder (`Laws/WorkflowFingerprints.check.ts:50`) against the fingerprints in the CLI's source (comment at 1-12) | none found | c: each workflow and its fingerprint in `src/**` must agree | no | not measured |
| `doc-ledgers` (root `turbo.json:37`) | no | none; waits on 48 `doc-findings` | each package's `.data/docs/<law>.json` (`Laws/DocLaw.task.ts:60, 210-216`), the sources it hashes (115), the documentation ledgers, `main` in CI's push step (`ci.yml:270-271`) | all, though its findings come from tasks that declare theirs | c: the links law's findings read every package's model (02, section 3) | no | not measured |

## Findings that need words

### The gaps, by name

**Cached, so a wrong replay is possible today:**

- `collections:check`: reads the kit's manifests to leave out the files they hash (`Collections.check.ts:29`,
  `kit.ts:29-45`). Its inputs (`turbo.json:141`) do not name `packages/foundation/**/vendor.json`. A manifest that
  lists one more file changes what the law reads, and turbo replays the old verdict.
- `model-inputs:check`: reads `mutants/mutants.json` (`ModelInputs.check.ts:751-753`). Its inputs (`turbo.json:667`)
  name `package.json`, `turbo.json` and `*.{ts,tsx}` under `packages/`, not that file.
- `docs:check`: compares the decisions and plans with `main` (`Freeze.check.ts:361`, `PlanChanges.check.ts:591`).
  Turbo cannot hash that, and the task is cached. It also reads `apps/inventory/package.json`
  (`CommandsPage.check.ts:58-66`), which its inputs do not name, and runs the `agent-record` and `app-map` CLIs from
  source (`Help.check.ts:74`). Only three CLIs' sources are named (`turbo.json:376`).
- `imports:check`: reads `scripts/*.mjs` and `scripts/*.ts` (`EffectImports.check.ts:211`), which its inputs do not
  name. No such file exists while `scripts:check` holds. It also reads the installed `effect` in every `node_modules`
  (149-191); `bun.lock` stands for that, as for `promises:check`.

**Not cached, so only a selector that trusts `inputs` would go wrong:**

- The 24 laws whose inputs are `CODE` alone. 23 of them read `KIT` (`leavesHashedKit: true`); `diagnostics` reads
  `L(diagnostics)` instead. Six also read a ledger that their inputs do not name: `readonly`, `test-asserts`,
  `option-identity`, `literal-aliases`, `test-bodies`, `diagnostics`. The other 18 read no ledger.
- `assertions:check`: does not name `L(assertions)`, `L(unsafe-asserts)`, `KIT`, or the decision files that approvals
  name.
- The 17 laws with no inputs: everything they read is a gap (next section).

**Shared by many, said once:**

- **Ledger routing reads every manifest's path.** A ledger law decides which package's part lists a file from the
  folders that hold a `package.json` (`ledger.ts:902-930`, `963-991`). So a new or removed `package.json` moves a
  file to another part. `comment-paths`, `provenance`, `unrun-examples`, `or-die`, `unchecked`, `unions`, `waits`,
  `assertions` and the six above do not name the manifests.
- **The law's own code beyond `src/**`.** A law runs the CLI and what it imports (`@beep/schema`, `@beep/utils` and the
  rest). Ten laws wait on `transit`, whose hash holds the source of what a package imports (02, section 3). The others
  do not, so a change to an imported library changes no input. This is **inferred** from `dependsOn`; no hash was
  compared.
- **`.gitignore` below the root.** Every law that lists with `--exclude-standard` (`listed.ts:612`) follows every
  `.gitignore` and `.git/info/exclude`. Most name only the root's; `cycles` names `**/.gitignore`.

### Twenty-one "ledger laws" compare nothing with main

`LedgerLaw` names 46 laws that "compare their ledger with main", and each is `cache: false` for that reason
("Its ledger is compared with main's", for example `turbo.json:396`). Twenty of them are `ListedSpec`s whose ledger is
`O.none()` (the sweep emptied and deleted it). With no ledger, `listedLawOf` reads no ledger and calls no
`ledgerAgainst` (`listed.ts:809, 859-860`). They are `cause-string`, `decision-pointers`, `die`, `dual`,
`empty-checks`, `fn-return`, `hazards`, `loggers`, `metrics`, `module-headers`, `native-arrays`, `opaque-structs`,
`reporting`, `runs`, `schema-types`, `scopes`, `service-shape`, `span-keys`, `squash`, `swallow`. The 21st is
`scripts`, whose ledger was deleted (`Scripts.check.ts:21-22`). Nothing these 21 read is outside the working tree,
the same position as `collections:check`, which is cached. The other 25 do read `main`.

The locale laws (`locale-format`, `plural-helpers`, `schema-messages`, `direction-classes`) also compare with main.
They are not in `LedgerLaw`, so each runs as a task of its own with no inputs.

### What makes a law cross-file

What a both-ways comparison would trip on, law by law, for the (c) laws that judge files one by one:

| Law | The fact from other files |
| --- | --- |
| `provenance` | the set of goal folder names (`Comments.check.ts:212`) |
| `decision-pointers` | every decision's slug and its `governs:` list, and the declarations those name |
| `unions` | the words declared anywhere in the files read |
| `atom-builds` | which one package exports `perKey` |
| `block-files` | how many files of a package declare a model, and the state files of every web package |
| `module-folders`, `pattern-keys`, `internals` | a package's manifest against its files |
| `assertions` | each approval's decision file, read from git's index |
| `scripts` | whether each exception still names a file |
| `workflow-fingerprints` | each workflow against its fingerprint in the CLI's source |
| `ceilings` | a sum over packages |

The whole-repository laws (`boundaries`, `cycles`, `configs`, `promises`, `deprecated`, `lockfile`, `alchemy`,
`config-sync`, `version-sync`, `docs`, `doc-ledgers`, `screens`, `imports`, `identity`, `ontology-terms`,
`fallow-projects`, `vendor`, `model-inputs`) read a graph, a program or a set of files that must agree.

### The 17 laws that name no inputs

Report 02 counted 15 at `f2888a7f0`. Two more appear here: `ledger-laws:check`, added by check-footprint step 9 on
2026-12-05 (s9), and `doc-ledgers:check`, which report 02 may have left out since it is declared at the root. Which of
the two report 02 lacked is **inferred**, not traced.

| Law | Narrowest truthful `inputs` | Or reads everything, because |
| --- | --- | --- |
| `alchemy` | `vendor/alchemy/**`, `package.json`, `**/package.json`, `bun.lock` | |
| `configs` | | a type-aware program: all code, every tsconfig, the installed types (`promises:check`'s set is the model) |
| `direction-classes`, `locale-format`, `plural-helpers`, `schema-messages` | `CODE`, `KIT`, `L(<law>)`, `PKG` (for `UI`) | |
| `fast-refresh` | `.oxlintrc.fast-refresh.jsonc`, the five screen folders' code, `L(fast-refresh)`, `bun.lock` | |
| `internals` | `PKG`, `vendor.json`, `{apps,packages}/**/{src,test,cli/src,cli/test}/**` | |
| `ledger-laws` | the union of the 46 laws' inputs | it is a container, not a law |
| `logging-privacy` | `CODE` | |
| `patches:check` | `packages/patches/**`, `bun.lock`, `**/turbo.json` | it reads installed packages, which no glob names |
| `private-paths` | every text file, as `keys:check` names it (`turbo.json:553`) | any file can hold a private path |
| `scripts` | | the name of every file (a new `.sh` anywhere) and every manifest and workflow; a glob hashes contents, not the list of names |
| `switch` | `CODE`, as `try:check` (`turbo.json:1261`) | |
| `tracked-ignored` | | git's index and every ignore rule |
| `words` | `AP`, `PKG`, `L(words)` | |
| `doc-ledgers` | its findings (task outputs) and the documentation ledgers | |

So 4 must stay "reads everything" (`configs`, `scripts`, `tracked-ignored`, `private-paths`, the last with
`keys:check`'s set). `patches:check` can name its files but also reads the installed packages. `ledger-laws:check` is a
union. The other 11 can name a set.

## What step 3 can build on

- **A per-file mode already exists for the listed laws.** `listedLawOf({ spec, only })` (`listed.ts:791-866`) reads
  only the named files. With files named, it refuses a new place and a listed file that grew. It leaves "a number
  that fell, and the ledger against main, to the run over the whole tree" (doc at `listed.ts:784-789`, code at 860).
  17 commands expose it as `laws <name> [file...]` (the `files` argument, `Laws.command.ts:137-140`): `cause-string`, `collections`, `die`,
  `empty-checks`, `loggers`, `logging-privacy`, `metrics`, `module-headers`, `native-arrays`, `reporting`, `runs`,
  `scopes`, `span-keys`, `squash`, `swallow`, `defaults`, `imports`. `laws shapes <file…>` (`Sweep.check.ts:264`)
  covers `dual` and the shape-rule laws, and `unionsFiles` (`Unions.check.ts:299`) covers `unions`. The edit hook runs
  defaults, shapes and the idioms on one file (`Hook/EditHook.task.ts:1-14`). None of them compares a named file with
  `main`'s ledger.
- **The comparison with main already works per file.** `ledgerAgainst` (`ledger.ts:1632`) takes a `files` list and
  reads `main` through `atBase(path, files)` (`ledger.ts:1655`, 1391), with renames from `git diff --name-status -M`
  (1334) and carried lines for a split (`ledger.ts:100-145, 453-530`). The moved-or-deleted case the decision asks
  about is handled there for a whole run; whether it holds when only the changed files are passed is not read.
- **One reading for many laws.** `readOnce` (`ReadOnce.service.ts:36-63`) caches `git ls-files`, every file's text and
  the workspaces for the 46 laws in one process; a per-file run inside it would share them.
- **`check:changed` does not narrow laws.** It runs `lawTasks` whole on every change (`CheckChanged.command.ts:63`,
  `CheckChanged.schema.ts:110, 152`). `changedSince` (`CheckChange.task.ts`) gives the changed paths since a base, with
  untracked files.
- **The profile already leaves the laws' inputs out.** `check profile` ignores the root laws' own inputs when it
  classifies a path (02, section 1). A law-level selector has no reader of law inputs to reuse yet.
- **`beep check replay`** (`CheckReplay.command.ts`) walks every commit of every merged pull request from
  `git log origin/main --first-parent --merges` and classifies it with today's profile beside how each job ended. It
  works per job, not per law; a both-ways law comparison would need a law-level rule and the law's verdict, neither of
  which it reads now.
- **A base is defined once.** The merge base with `origin/main`, the first parent on `main`, `LEDGER_BASE` in CI
  (`ledger.ts:1257-1322`): the same base a per-file run would compare with. **Inferred:** a (b) law whose inputs did
  not change since that base gives the verdict it gave at the base, so skipping it needs the base to have been green.

## Not measured / not read

- No law was run or timed. The times are the step-9 history's single CI run, report 02's sample and check-footprint's
  baseline. None exists for the 43 laws outside `ledger-laws:check` and `promises:check`.
- No `turbo run --dry=json` was made, so whether turbo hashes the package's files for a task with no inputs is turbo's
  documented default, not seen here.
- Rules read only by their file list, not their rule: `refs`, `tags`, `literal-case`, `sort-imports`, `type-imports`,
  `keys`; their class (a) is **inferred**. `version-sync` and `pattern-keys` past line 420 were not read.
- `block-files`, `assertions` and `docs:check` were read for what they open, not line by line; a cross-file read in a
  part not read would make a gap this report misses.
- Whether the 23 `KIT` gaps change any verdict today: they would if a manifest listed a file that breaks a rule. No
  manifest was compared.
- Whether `ledgerAgainst` handles a moved or deleted file correctly when given only the changed files.

## Questions this leaves

1. **The 21 laws in `LedgerLaw` that read nothing from main: what are they?**
   - Give them inputs and cache them, as `collections:check` is, and take them out of `ledger-laws:check`
     (recommended). They read only the working tree, so turbo can replay them, and they are the cheapest place to
     prove a per-file run. Cost: 21 `turbo.json` entries and a change to `LedgerLaw`; `ledger-laws:check` loses about
     222 s of its 418 s by their times in s9, and those laws then each start their own CLI.
   - Keep them in the one process but select them by inputs. This keeps the one reading of the tree; they are never
     replayed.
   - Leave them as they are.
2. **The four cached laws with gaps: fix them before step 3 or as part of it?**
   - A fix now, on its own pull request (recommended). A wrong replay is possible today, whatever step 3 does.
   - Inside step 3, with the rest of the inputs.
3. **How does a (b) law check changed files against main's ledger?**
   - Extend `listedLawOf`'s named-files mode to call `ledgerAgainst` with the named files, so a fall and a move are
     held per file (recommended). It reuses `atBase` and the rename reading, and 19 of the 22 (b) laws use one
     of two shapes (`listedLawOf`, `heldFindings`); `diagnostics`, `fast-refresh` and `defaults` have their own.
   - Run a (b) law whole when any of its inputs changed, and per file only in the edit hook. This is simpler and keeps
     the 7-minute laws on code changes.
4. **The 17 with no inputs: name sets now, or list them as reading everything?**
   - Name the narrowest sets above for 11, and list `configs`, `scripts`, `tracked-ignored`, `private-paths`,
     `patches:check` and `ledger-laws` as reading everything (recommended). The acceptance needs one or the other
     for each, and the 11 sets are short.
   - List all 17 as reading everything for now. Faster to land, but leaves them running on every change.
