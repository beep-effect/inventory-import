---
type: Plan
title: Idiom rules, plan
description: The order of the idiom-rules work, from the standards and the two laws to a sweep by package, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) has the rules, the objective and the acceptance. A step's status is `todo`, `doing` or `done`.
Progress shows as each law's ledger shrinking. A package is done when no ledger names it.

This packet was on branch `docs/idiom-rules-goal`, cut from `main` at `62379396`. Each later step gets its own
branch. Steps 2 and 3 are on `idiom-rules/standards-and-laws`, cut from `main` at `0845825a` (pull request #120).
Step 4 is on `idiom-rules/worked-example`, built on that branch; each later step is built on the one before it, so
none waits for a merge. Step 5 is on `idiom-rules/headers`. Step 7 is on `idiom-rules/agents-hooks`, built on step 5 while step 6's lanes ran,
since neither needs the other. Step 6 is on `idiom-rules/sweep`, built on step 7, with each lane's commit merged in
from its own branch (`idiom-rules/lane-<lane>`). Step 8 is on `idiom-rules/close`, built on step 6.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet | agent | done |
| 1 | Open questions answered and written in the decision log (round one, all three, 2026-11-29) | Benjamin | done |
| 2 | Standards: I1 to I3 with their checks, I1 beside SF-3 to SF-5 in `schema-first.md`; `building.md`'s "Comments and documentation" amended for I3; `docs/laws.md` and `docs/commands.md` name each law | agent | done |
| 3 | Laws, each with today's ledger and tests: `empty-checks:check` (I2, `.length` and `""`) and `module-headers:check` (I3), both `listedLaw`s over `oxc-parser`'s tree, as the shape-rules laws are | agent | done |
| 4 | Worked example by hand: Benjamin's three files (`PeopleStore.adapter.ts`, `data-table-state.ts`, `Imports.handler.ts`), then the rest of `packages/access` | agent | done |
| 5 | Header script: every `//` header becomes JSDoc, one package for each commit, then the script is deleted | agent | done |
| 6 | Lanes, one package each, for I2 read against I1 and for the 101 missing headers: catalog model, contract, host and web; review; ui (its own pieces, then the vendored components); foundation outside the hashed kit; ontology; client; usage; drivers; kernel; infra; patches; `apps/model`; `apps/inventory`; tooling last, since it holds the laws | volume pool, then agent | done |
| 7 | Agents and hooks: `backend.md`, `frontend.md` and `domain.md` told the rules; the edit hook names a new break | agent | done |
| 8 | Close: ledgers empty and deleted, `bun run check:full`, the messy sample seen on screen, the closing note | agent | done |
| — | An I1 move that changes what a person sees, or a model's lock file | Benjamin | — |
| — | Merging each pull request | Benjamin | — |

Step 3 comes before any sweep, so no count can rise while the sweep runs. Step 5 comes before step 6 so that a lane
writing a missing header does not also convert one: after step 5, every header the ledger names is a missing one.

## Current blocker

None. Every step is done, and #139 (step 6) and #142 (step 8) merged on 2026-11-29.

## Where steps 2 and 3 stand

Both are on branch `idiom-rules/standards-and-laws`, one pull request, since a standard that names a law which does
not exist yet would say what is not so. I1 is SF-10 in [schema-first.md](../../docs/standards/schema-first.md),
written after SF-5 and numbered last so SF-6 to SF-9 keep their numbers; I2 and I3 are
[idioms.md](../../docs/standards/idioms.md) (ID-1, ID-2). `docs/building.md`, "Comments and documentation", says JSDoc
where it said a file opens with its decision, and points at `PeopleStore.adapter.ts`, since the file it named
(`AccessTest.test-layer.ts`) has no header today. `docs/laws.md` and `docs/commands.md` name each law.

The ledgers, as the laws first counted them on `0845825a` with `main` at `3c16d138` merged in (in
`packages/tooling/tool/cli/ledgers/`), over 1,271 files:

| Law | Rule | Places | Files |
| --- | --- | --- | --- |
| `empty-checks:check` | I2 | 635 | 210 |
| `module-headers:check` | I3 | 810 | 810 |

Of the 810 header files, 691 open with a `//` comment, 102 source modules have none, 15 open with a JSDoc block that
has no `@packageDocumentation`, 1 with a `/* */` block, and 1 vendored component has its `//` header after
`"use client"` (`data-grid.tsx`). These agree with SPEC's counts on `62379396` within what main gained since. The
six files main gained after that count (by #112 and #119, merged in at `e3ab24c9`) are not ledgered: each had a `//`
header, now the same words as JSDoc with `@packageDocumentation`, so no new file starts in a ledger.

Checked: each law's test (`packages/tooling/tool/cli/test/IdiomRules.test.ts`) refuses a broken case and passes a
good one, for each case the acceptance names (a `.length` compared with zero, negated and used as a condition,
`A.length`, `""`, a `//` header, a missing header in `src`, and a header after `"use client"`), and over a repository
refuses a file its ledger does not name with the line to write; each law passes over the tree with its ledger. The
throwaway script that wrote the ledgers ran from the scratchpad and was not committed. `bun run check` passed (126 of 126 tasks), `bun run docs:check` passed, and `bun run check:full`
passed (137 of 137 tasks). Not checked: anything on screen, since nothing a person sees changed.

## Where step 4 stands

On `idiom-rules/worked-example`. Every place in Benjamin's three files and in `packages/access` was read against I1
first, and none was a rule on data that comes in, so each became I2's predicate:

- `PeopleStore.adapter.ts`: the three tests branch on the rows a write returned (`inserted`, `updated`, `unlinked`).
- `data-table-state.ts`: the parsed items, a single empty value in the address (`values.length === 1` stays, as a
  count of one by `===` is outside I2) and the built query string.
- `Imports.handler.ts`: the labels before the last one, and the empty keys dropped before the stored items are
  looked up.
- `packages/access`: a blank address setting read as none (`Auth.config.ts`, whose value is `"" | URL`, so the test
  is `P.isString`: the one text the union holds is the blank), the empty invited list read as closed
  (`SignUp.rules.ts`), blank words dropped from the SIGN_UP setting, the stored tab key, the slug stem, the empty
  test-accounts list (which shows a message, so a schema check would change what a person sees) and a test's
  address parts.

Every module in those files and in `packages/access` opens with a JSDoc header: 33 `//` headers turned into JSDoc in
the same words (three of them moved up from below the imports, where they had been written), and four written by
hand (`AuditEvents.screen.tsx`, `People.screen.tsx`, `internal/Session.decode.ts`, `internal/authWords.ts`). The
`encoded` law writes its drift tests' header, so its generator (`Encoded.check.ts`) now writes JSDoc and the five
drift tests were written again (seven, after main brought those of `catalog/host` and `review`).

| Law | Before | After step 4 |
| --- | --- | --- |
| `empty-checks:check` | 635 places in 210 files | 617 in 201 |
| `module-headers:check` | 810 files | 765 |

Checked: `bun run check:changed` passed (126 of 126 tasks), with the type-check confirming each predicate's pick.
Not checked on screen: nothing a person sees was meant to change, and step 8 looks at the messy sample.

## Where step 5 stands

On `idiom-rules/headers`, built on step 4. A throwaway script, run from the scratchpad over `oxc-parser`'s tree and
never committed, turned every header the ledger named into JSDoc in the same words, closed by `@packageDocumentation`:
a `//` block, the one `/* */` block, the one header after `"use client"` (`data-grid.tsx`, moved above it), and a `//`
header written below the imports (moved up). It touched only the first comment block and only files the ledger named.
One commit for each package, with `bun run check:changed` passing before each; `packages/drivers` and
`packages/foundation` are one commit each for their packages, since each package there holds 1 to 17 files. The
script was deleted after the last commit.

`module-headers:check` fell from 765 files to 87. Every one left is a source module with no header (72) or a first
JSDoc block with no `@packageDocumentation` (15), which step 6's lanes write by hand. `empty-checks:check` is
unchanged at 617 places.

Checked: `bun run check:changed` passed before each of the 18 commits and on the merge with step 4, and the script's
output was read over the whole tree as a dry run first (no tool pragma such as `@vitest-environment` among the
headers, no line longer than it was). Not checked on screen: comments change nothing a person sees.

## Where step 7 stands

On `idiom-rules/agents-hooks`. `.claude/agents/backend.md` (item 4 of what costs a fix cycle), `frontend.md` (a
section of its own) and `domain.md` (beside "Building one item", with the lock: a test inside an existing rule's
body is a lock change) state I1 to I3 and name both laws.

Both laws take files now (`bun run beep laws empty-checks <file>…`, `listedLawOf` in `internal/listed.ts`). Given
files, a law reads only those and refuses only a new place: one in a file its ledger does not name, or a listed
file's number that rose. A number that fell, and the ledger against main's, stay the whole tree's run, as with
`defaults`. The edit hook `.claude/hooks/idioms.sh`, beside `defaults.sh` in `.claude/settings.json`, runs both
over the file an `Edit`, `Write` or `MultiEdit` touched and hands the lines back with exit 2. `docs/laws.md` and
`docs/standards/idioms.md` say so.

Checked: `IdiomRules.test.ts` has a case for files (a new place in a named file is refused, a named listed file whose
number fell is not, and a file not named is not read), and its 11 tests pass. The hook was run by hand on a new file
in `packages/kernel/src` with `xs.length === 0` and no header: it printed both laws' lines and exited 2 (4.3 s); with
the predicate and a header it exited 0. Not checked: the hook firing from a live Claude Code edit, which needs this
branch's `.claude/settings.json` in the project the session opened.

## Where step 6 stands

On `idiom-rules/sweep`. Seven lanes ran on Codex `gpt-6.2-sol` medium, one worktree and branch each, from one brief:
catalog model; catalog web; review; ui; `apps/inventory` (no place was in `apps/model`); the small packages together
(catalog contract and host, client, drivers, foundation, infra, kernel, ontology, patches, usage); tooling last. Each
lane read every place against I1 before it chose I2, wrote the missing headers by hand, and wrote a report. The
agent read each report and diff, recounted the ledgers with the laws' own functions, ran `bun run check:changed` on
each lane and committed it, then merged the lanes and main.

`empty-checks:check` fell from 617 places in 201 files to 6 in 4. `module-headers:check` fell from 87 files to none.

The six places left, each for step 8 to put to Benjamin:

- **In a rule's body that `packages/catalog/model/test/Catalog.lock.json` holds**, so changing them changes the
  lock. There are four, not the three step 4 counted: `Undoing.transition.ts` has three comparisons with `""` (242,
  243 and 255) where step 4 saw two.
  - `src/Item/Item.transition.ts:105`: `events.length === 0` in `OnlyACreateRecordsOnAnItemNotStored`.
  - `src/Review/Undoing.transition.ts:242`, `:243` and `:255`: the blank undo-history marker.
- **A `.length` on something that is not a list or a text.** The law reads syntax, so it cannot tell these apart.
  - `packages/catalog/model/src/Review/CellReading.rules.ts:260`: `sizes.length <= 0`, where `length` is an item's
    measured length beside its width and height.
  - `packages/foundation/modeling/csv/src/internal/machine.ts:459`: `this.cells.length` on a `MutableList`, which
    has no emptiness predicate. Copying it into an array to test it would allocate on every record the parser reads.

Every other place became I2, including the ones on data that comes in where a non-empty schema would refuse what the
code handles today: a blank cell, an empty sheet, a blank search, an empty response body. Each lane's report names
those, and the commit of each lane says what moved. Two kinds of rewrite were not one-for-one with the brief's table:

- A union of the blank and something else is tested as `P.isString(x) && Str.isEmpty(x)` or `P.isString(url)`
  (`data-table-config.ts`, `sortable.tsx`, `Auth.config.ts`, `Settings.config.ts`). The ui lane had decoded the two
  ui ids with `S.NonEmptyString` inside the function that throws, which is a decode where no data comes in; the agent
  put the predicate back.
- `tour.tsx`'s `steps.length || 0` became `steps.length`, and `data-table.tsx`'s `length || 1` became
  `Math.max(length, 1)`: the same value for a count, with no `.length` as a condition.

Checked: `bun run check:changed` passed on each lane before its commit (the repo-cli tests timed out at 30 s under the
machine's load on the lanes' own runs and passed when rerun one at a time), the recount printed no rise, `git diff
main -- '*.lock.json'` is empty, and both laws pass on the merged branch. Not checked on screen: step 8 loads the
messy sample.

## Where step 8 stands

On `idiom-rules/close`. Benjamin answered the six places step 6 left ("idiom rules, round three" in the decision log),
each as the agent recommended:

- **The four lock-held places are predicates.** `Item.transition.ts:105` is `A.isReadonlyArrayEmpty(events)`, and
  `Undoing.transition.ts`'s three comparisons of `row.below` with `""` are `Str.isEmpty` and `Str.isNonEmpty`.
  `Catalog.lock.json` was written again by Verify (`UPDATE_VERIFY_LOCK=1 bun run verify` in the catalog model). Its
  diff is those three rules' `source` only. Each is stored as written now, so its indentation changed too, since the
  old text was stored indented.
- **The two non-list places are named exceptions** in `emptyChecksSpec`, each with one place and its reason:
  `CellReading.rules.ts` (an item's measured length) and csv's `internal/machine.ts` (a `MutableList`'s count).
- **Both ledgers are deleted.** No law could run without its ledger, so `ListedSpec.ledger` is an `Option` now
  (`internal/listed.ts`). With none, a law reads no list, refuses every place outside its exceptions, and compares
  nothing with main. The shape-rules and shapes laws give theirs as `O.some(…)`, and `laws lower` skips a law with
  none. `IdiomRules.test.ts` has a case for no ledger and one for an exception at its number and one past it. The
  files case now uses a spec with a ledger of its own. `docs/laws.md`, `docs/standards/idioms.md` and the edit
  hook's comment say there is no ledger.

Since #130, the catalog's model package is `packages/catalog/domain` (`@inventory/catalog-domain`). The paths this
plan gives under `packages/catalog/model` from steps 4 to 6 are there now, `Catalog.lock.json` and the exception for
`CellReading.rules.ts` among them.

Seen on screen, from this branch's dev server on port 5174 with a fresh local database:

- On Upload, "Use items_messy.csv" went straight to Review. It read "200 rows read · 20 values fixed for you",
  Needs a decision 24, Cannot import 21, Ready 155, All 200, and the button "Import 155, skip 45".
- The confirm dialog read "Import 155 items?" and "45 items won't be imported (Needs a decision 24, Cannot import
  21)". "Import 155 items" led to Result, which read Imported 155, Not imported 45, Already there 0, All 200, each
  left-out row with its reason (row 7 "Name is empty.", row 19 'Quantity on hand "12.5" is not a whole number.').
- Items read "155 items".
- The stored rows agree, read from that database: 155 rows in `item`, and in `importOutcome` 155 `created` and 45
  `notImported`.
- The screenshots are in `.scratch/shots/idiom-close-*.png`.

## Closing note

The goal is met, on `idiom-rules/close` (step 8), built on #139 (step 6); steps 2 to 5 and 7 are in main.

- **Done.**
  - The standards state I1 to I3, each with its check.
  - Two laws in `bun run check` hold I2 and I3 over every code file. Neither has a ledger now. The one list left is
    `empty-checks:check`'s two named exceptions, each Benjamin's.
  - Every emptiness test was read against I1 first. 617 places became predicates, one moved into a schema (the
    I1 moves list), and four lock-held places are predicates under a lock change Benjamin approved.
  - Every module opens with a JSDoc header.
  - The agents are told the rules, and the edit hook names a new break as the file is written.
- **Checked.**
  - `bun run check:full` passed on `idiom-rules/close` after #139's head was merged in (138 of 138 tasks).
    `bun run check:changed` passed before each commit.
  - `git diff main -- '*.lock.json'` names `Catalog.lock.json` only, the three rule sources Benjamin approved.
  - The messy sample stored 155 items through Confirm, seen on screen and read back from the database ("Where
    step 8 stands").
- **Not checked.**
  - The edit hook firing from a live Claude Code edit. It was run by hand in step 7.
  - A person reading every hand-written header. Each lane wrote its headers from the module, and the agent read
    the diffs, not every lead.
- **Benjamin's.** Merging #139 and #142: both merged on 2026-11-29.

## What the laws read

- **Files.** Every code file git would commit, except what the shapes laws leave out (`shapesLeftOut`: `.agents/`,
  `.codex/`, the scratchpad and `vendor/`) and the kit's hashed files (`leavesHashedKit`). The vendored ui
  components are read, unlike Stage D of the type-check. Benjamin's array example is one of them.
- **`empty-checks:check`.** A `.length` compared with `0`, or with `1` by `>=` or `<`, either way round. A
  `.length` negated, or used as the test of an `if`, a `?:`, a `while`, a `&&` or `||` operand or `Boolean(…)`. An
  optional chain (`xs?.length`) counts the same. `A.length(…)` and `Str.length(…)` compared the same way, and any
  `===`, `!==`, `==` or `!=` with the literal `""`. The law reads syntax only, so its words name both predicates. The
  type-check refuses `Str.isEmpty` on an array, so a wrong pick cannot pass.
- **`module-headers:check`.** The first comment in the file, past a hashbang and the directive comments I3 lets
  through. In any file, a `//` or a `/* */` there is a break. In a source module (not a test, not a config, not a
  vendored ui component), having no comment there is a break too, and so is a JSDoc block with no
  `@packageDocumentation`, whether it is a header missing its tag or the doc of the first declaration. Outside source
  modules such a block passes, as the first declaration's doc. A comment after an opening `"use client"` is a header
  in the wrong place and a break in any file. Fixed in step 3: a **test** is a file under a `test/`, `tests/` or
  `__tests__/` folder or named `*.test.*` or `*.spec.*`; a **configuration file** is one named `*.config.*`; the
  **vendored ui components** are `packages/foundation/ui-system/ui/src/components/` and `packages/foundation/ui-system/ui/src/hooks/`. Everything else is a
  source module, `vitest.shared.ts`, the `.d.ts` files and the scripts among them. The directives that may come
  before a header are `// @ts-…`, `// oxlint-…`, `// eslint-…` and `/// <reference …>`. Benjamin confirmed this scope, and I1 as SF-10
  after SF-5, on 2026-11-29 ("idiom rules, round two" in the decision log).

## How the sweep reads a place

For each place `empty-checks:check` names:

1. Is the test there because the data must not be empty (a payload, a stored row, a value from the file or the
   config)? Then it is I1: the schema where the data comes in gains `S.NonEmptyArray`, `S.NonEmptyString` or
   `.check(S.isNonEmpty())`, and the test is deleted. If the decode now refuses what the screen used to handle, or
   the schema is in a model with a lock file, stop and put it to Benjamin.
2. Otherwise it branches on a result the code just computed (as `PeopleStore.adapter.ts:149` does on the rows an
   insert returned). That is I2: the predicate replaces the test.

Each I1 move is listed below with its schema as the sweep makes it.

## I1 moves

- `packages/foundation/modeling/xlsx/src/XlsxAddress.schema.ts`: `ColumnLetters` is `S.NonEmptyString` before it is
  uppercased, and `columnFromLetters` no longer tests `letters.length === 0`. A blank column reference still reads as
  `None`, since the decode is `S.decodeOption`. Step 6, small-packages lane.

No other place was a rule on data that comes in whose schema could say it without refusing what the code or the
screen handles today.

## Choices made along the way

- The goal comes from `explorations/ideal-architecture`, as `shape-rules` and `defaults-at-boundaries` do. These are
  code rules for the packages that exploration designed and need no brief of their own.
- I1 has no law. A syntactic reader cannot tell a rule on data from a branch on a result, and a reader that guessed
  would flag the wrong places. I2's law makes the sweep look at each test once, and PLAN.md records what it decided.
- One law reads both arrays and strings. The fix depends on the type, which a syntactic reader does not have, and
  the type-check catches a wrong pick.
- The laws' `offsets` reader is given the file's path, text and comments beside its tree (`ListedSource` in
  `internal/listed.ts`), since I3 needs the comments and the path. The laws already there ignore them.
- `A.length` and `Str.length` are read by those names only, the ones `imports:check` fixes.
- Four places are in the source of a model's rules, which `packages/catalog/model/test/Catalog.lock.json` holds
  (three comparisons with `""` in `Undoing.transition.ts`, and `events.length === 0`; step 4 counted three). Changing them changes the lock, which is
  Benjamin's (SPEC, Non-goals), so the sweep leaves them in the ledger and step 8 puts them to him.
- A `//` header written below the imports is moved up and turned into JSDoc in the same words: it is the module's
  header in the wrong place, not a new one.
- The volume pool (Junie, JetBrains AI Pro) needs a fresh sign-in (`bun run beep accounts`, 2026-11-29: "JetBrains
  rotated the refresh token"), so step 6's lanes go to Codex `gpt-6.2-sol` medium, the next route.
- No law had deleted its ledger before. A missing ledger file was refused as a broken ledger, so the law states
  that it has none (`ledger: O.none()`) instead of treating a missing file as empty, which would hide a ledger lost
  by mistake.
- The counts in SPEC.md came from a throwaway `oxc-parser` reader run from the scratchpad, never committed. Step 3's
  laws count again and their ledgers are the record.
