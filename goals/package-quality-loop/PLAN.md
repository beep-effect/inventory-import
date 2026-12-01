---
type: Plan
title: "Package quality loop, plan"
description: The order the packages go through the loop, bottom-up by dependency, what one round of review and fix is, how a package's pull request closes, and what is Benjamin's.
from: goals/quality
---

# Plan

[SPEC](SPEC.md) holds the objective, acceptance and the decisions of 2026-11-29. Status is one of `todo`, `waiting`,
`doing`, `done`.

**Current blocker:** none. Every package is through the loop (2026-12-01), and Benjamin answered all 27 questions of the [shortlist](shortlist.md) the same day, each the recommendation, each its own decision file (18 in `decisions/`, 9 in `explorations/ideal-architecture/decisions/`, each linked under its question). Building what they decided is later work, outside this goal.

## Step 0: where `main` stands

Once 139 and 133 are in `main`: `bun run check:full` on `main`, its commit written here as the step-0 sha, and each
ledger's count under `packages/tooling/tool/cli/ledgers/` written here, so the acceptance has numbers to compare.

**Step-0 sha:** `4e9f426d` (2026-11-29). `bun run check:full` passes there: 138 tasks, 6 min 50 s. The ledgers there, each the sum of its per-file counts: assertions 204,
diagnostics 0, dual 0, dual-generators 131, empty-checks 6, fast-refresh 55, fn-return 575, module-headers 0,
opaque-structs 151, promises 216, readonly 1142, schema-types 306, service-shape 120, unsafe-asserts 0.

## The packages

The waves follow `package.json` dependencies inside the workspace: a package goes in a wave after every package it
depends on. Packages in one wave run at once, at most four at a time. The vendored kit opens no pull request (answer
13), so it blocks nothing.

| Wave | Package | Pull request | Round | Status |
| --- | --- | --- | --- | --- |
| kit | `@beep/types`, `@beep/identity`, `@beep/utils`, `@beep/schema`: review only, a list for beep-effect: 137 confirmed of 172, in [beep-effect.md](beep-effect.md) | none | 1 | done |
| A | `@beep/unsafe-assert`, `@inventory/patches`, `@beep/vocabulary` (one pull request) | #190 | 2, 4, 4 | done |
| A | `@beep/better-auth` | #182 | 4 | done |
| A | `@beep/d1` | #180 | 4 | done |
| A | `@beep/openrouter` | #170 | 4 | done |
| A | `@beep/csv` | #186 | 4 | done |
| A | `@beep/xlsx` | #184 | 4 | done |
| A | `@inventory/ui` (not `src/components/`, answer 14), walked twice | #202 | 4 | done |
| A | `@beep/repo-cli` (`packages/tooling/tool/cli`) | #242 | 4 | done |
| B | `@inventory/kernel` | #247 | 4 | done |
| B | `@inventory/review`, walked once | #258 | 4 | done |
| C | `@inventory/access-contract` | #287 | 4 | done |
| C | `@inventory/catalog-contract` | #311 | 4 | done |
| C | `@inventory/usage-contract` | #305 | 4 | done |
| C | `@inventory/client` | #374 | 4 | done |
| D | `@inventory/access-domain` | #349 | 4 | done |
| D | `@inventory/catalog-domain` (session A) | #384 | 4 | done |
| D | `@inventory/usage-domain` (session A) | #352 | 4 | done |
| D | `@inventory/form` (`packages/foundation/ui-system/form`), not in the table until now | #379 | 4 | done |
| D | `@inventory/access-web`, walked once | #399 | 4 | done |
| D | `@inventory/ontology` (session B) | #371 | 4 | done |
| E | `@inventory/access-host` (session C) | #380 | 4 | done |
| E | `@inventory/catalog-host` (session A) | #388 | 4 | done |
| E | `@inventory/catalog-web` (session B, then this session), walked once | #443 | 4 | done |
| F | `@inventory/model-app` (`apps/model`) (session C) | #402 | 4 | done |
| G | `@beep/infra` (session C) | #410 (round 1), #434 (rounds 2 to 4, on Claude Opus 5.5) | 4 | done |
| H | `@inventory/app` (`apps/inventory`; its `scripts/` are gone since goals/commands-only), walked once | #469 | 4 | done |
| I | The root's scripts and configs: `alchemy.run.ts`, `vitest.shared.ts`, `turbo.json`, the `tsconfig` files (session C) | #447 | 3 | done |

The screen packages, walked in the browser before their pull request is opened (answer 10): `@inventory/ui`,
`@inventory/review`, `@inventory/access-web`, `@inventory/catalog-web`, `@inventory/app`.

## One round

A package's branch is `quality-loop/<package>` from `main`, in `.claude/worktrees/ql-<package>`. A round is:

1. **Review.** Four Codex `gpt-6.2-sol` medium sessions, each new, each read-only, one a lens:
   - effect-first: `.claude/skills/effect-first-development/SKILL.md` and `docs/standards/effect-imports.md`;
   - schema-first: `.claude/skills/schema-first-development/SKILL.md` and `docs/standards/schema-first.md` (SF-1 to
     SF-10);
   - crispen: `.claude/skills/crispen/SKILL.md`; its lens gives way to the other two where they disagree;
   - tests: the package's `test/` against `docs/building.md`, "Tests", and the rules of its `src/`. It looks for
     `@effect/vitest`, fixtures built from the schemas, test code held to the same three lenses, a rule with no case,
     and a test that passes on a field the screen or the server does not read.

   Each reads the package's README, `CLAUDE.md` and the standards its lens names. It writes its findings to
   `.scratch/ql/<package>/round-<n>/<lens>.md`, each with the file and line, the rule it rests on, the fix, and how to
   check it. It returns `0 findings` when it has none.
2. **Sort.** The orchestrator merges the four files into one list and sorts each finding into one of six kinds:
   - fix;
   - a question for Benjamin, when it would change what a person sees (answer 2);
   - a lock-held body (answer 8);
   - beep-effect, a finding in the vendored kit (answer 13);
   - a law candidate (answer 11);
   - rejected, when it has no evidence or no fix.
3. **Fix.** One Codex `gpt-6.2-sol` medium session edits the package, and the docs that name what it changed, for the
   "fix" kind only. It runs `bun run check:changed` and commits the round as `refactor(<package>): quality loop round
   <n>` (or `test:` when only tests changed).
4. **Again.** The next round's reviewers are new sessions on the new commit. The package stops at the first round whose
   review has no finding of the "fix" kind, or after round 4. What is left at round 4 is written in this plan under the
   package.

Then the package closes: `bun run check`, the browser walk for a screen package, push, `bun run beep pr open` with a
body that says what each round fixed, what was checked and what was not, then `gh pr merge <n> --merge --auto
--match-head-commit <sha>` (answer 9). The row above gets its pull request and the round it stopped at.

## The end: acceptance on `main`

Checked on `main` at 16b14fe6 (2026-12-01), after the last package pull request (#469) and the take-back fix (#473).

- **Every row `done`**, each with its pull request merged and the round it stopped at (the table above).
- **`bun run check:full`** passes on `main` at 16b14fe6, run in the walk's worktree: 181 tasks, 132 of them from turbo's cache, 8 min 47 s.
- **The walk**, on a fresh database (a new worktree, no `.alchemy` folder), `bun run dev` on ports 1340 and 1339 (1337 was another session's): "Use items_messy.csv" read "200 rows read · 20 values fixed for you", with Needs a decision 24, Cannot import 21, Ready 155. "Import 155, skip 45", then the dialog's "Import 155 items", then "Imported items_messy.csv" with Imported 155, Not imported 45, Already there 0, All 200. The Items page read "155 items". About two minutes after the confirm, "Take back this import" asked "Take back 155 items", and the result read "Took back items_messy.csv … removed 155 items", with the toast "Took back 155 items from items_messy.csv"; the Items page then read "0 items". The console held no error and no warning; the stack's log had no `DomainMoveFailed`. Not walked: the Match step's choices, a decision row by row, a second import of the same file.
- **The ledgers** have moved since step 0 from `packages/tooling/tool/cli/ledgers/` into each package's `ledgers/`. Summed over every package, each one step 0 counted reads lower or is gone: assertions 204 to 193, fast-refresh 55 to 47, readonly 1142 to 1129, unsafe-asserts 5 to 4 (the sum of its file, which step 0 wrote as 0). dual-generators (131), empty-checks (6), fn-return (575), opaque-structs (151), promises (216), schema-types (306) and service-shape (120) have no ledger part left on `main`, as diagnostics, dual and module-headers (each 0) do not. The laws added since (atom-builds, block-files, words and the rest) started after step 0, so they have nothing to compare.
- **The locks:** `git log 4e9f426d..main` on `Catalog.lock.json` and `Usage.lock.json` lists 15 commits, from the catalog's take-back and history work (catalog-13, -22, -23) and merges; none is this goal's.
- **The lists:** the beep-effect list ([beep-effect.md](beep-effect.md)), the questions and lock-held findings ([held.md](held.md)) and the law candidates (below) are in this packet; each question is in the [shortlist](shortlist.md), marked his.

## His to decide

Filled as the loop runs. Each holds the package, the file and line, the finding, and the change proposed.

### Questions (would change what a person sees)

86 from wave A, each with its file, line and proposed change in [held.md](held.md): csv 22, ui 20, xlsx 19,
vocabulary 10, openrouter 8, better-auth 5, d1 2. Each would change what a person sees or what the code does (the
verifier's call, not checked one by one); none was changed. Ten of csv's closed on 2026-11-29, when the code they
were in (the streaming channels and `Csv.decodeSchema`) was deleted, so 76 remain, csv 12. Two more went on the refresh after #222: the machine's state now keeps each cell's text and quotation flag together, and the streaming reader with its cumulative positions is gone; the header-row codec's half of a third stays, its streaming writer's half went. So 74 remain, csv 10, each cited at today's lines.

Wave A's repo-cli (#242) held 25 and wave B 26 (kernel 2, review 24), in the same file. Waves C and D so far held 58 (access-contract 6, catalog-contract 28, access-domain 9, ontology 15; usage-contract and usage-domain none), each re-cited against `main` after its pull request merged, and each still standing. The rest of waves C to E so far held 48 more (client 15, form 11, access-host 5, catalog-domain 6, catalog-host 2, access-web 9), re-cited against `main` on 2026-11-30 and each still standing; 34 had moved to other lines, none was fixed or gone. client's two Fallow warnings on #374 are written beside its findings. Waves F and G so far held 10 (model-app 3; infra 7, from its round 1 alone), re-cited against `main` on 2026-11-30 and each still standing; 7 had moved to other lines, none was fixed or gone. Infra's rounds 2 to 4 (#434) held 3 more, so infra holds 10; one of them, `SIGN_UP` installed as plain text, is answered by #437, which binds it as a secret (Benjamin, 2026-11-30), so 9 are open. catalog-web (#443) held 8, all from session B's round 1, re-checked against `main` when this session took it over and cited at #443's head. The app (#469) held 3, two of them changes to the published OpenAPI document; the root (#447) held 3 fixes its rounds made and reverted for reaching outside the wave's files, one a change to what turbo's cache keys on.

### Decided

- **A table-assistant prompt too long for the model is refused up front, at no cost** (2026-11-30, [decision](../../decisions/2026-11-30-a-table-too-large-for-the-model-is-answered-by-the-rules-for-free.md)): CodeRabbit's open thread on #388 (catalog-host) found that a full column catalog can make the prompt longer than the 100,000 characters the model service takes. The request then took a call from the day's allowance and died in `Answerer.adapter.ts` through `Effect.orDie`. Benjamin chose to refuse it before the allowance is touched, with the rules answering and saying why. Answered and fixed in #396 (merged f950d6a7).
- **A row unticked in a fix group stays unticked after a reload** (2026-11-29, [decision](../../decisions/2026-11-29-whether-a-row-unticked-in-a-fix-group-stays-unticked-after-a-reload.md)): review's walk found that a reload ticks it again, because saved progress has never stored ticks. Benjamin chose to save them; it is built in its own pull request, after #258.

### Rule bodies the lock holds

None yet.

### For beep-effect (the vendored kit)

137 findings confirmed in the kit (types 10, identity 39, utils 51, schema 37), each with its file, line and fix in
[beep-effect.md](beep-effect.md). Each becomes an issue or a pull request in beep-effect on his say-so.

### Law candidates (seen in three packages or more)

Eight, all from rounds on Claude Opus 5.5: one from infra's round 3, three from catalog-web's round 3, four from the app's rounds 2 and 3 (#469). Each is a pattern a reviewer saw as mechanical enough for `bun run check` to refuse. The counts are a trial `git grep`, not a law's own count, so they include some false positives: the first four on `main` at 1178f10d, after #443 merged, the last four on `main` at d0fcae1c (both 2026-11-30). The app's rounds saw the third one too (`effect-EF-APP-23`).

| Candidate | Seen first | Trial count on `main` | The law would print |
| --- | --- | --- | --- |
| A test narrows a `Result`, `Exit` or `Option` with `assertTrue(Result.isSuccess(x))` (and `isFailure`, `isSome`, `isNone`), then reads `x.success` by hand | infra, `packages/infra/test/StagePlan.test.ts:210` | 381 lines in 15 packages; catalog-web 118, the app 83, catalog-host 41 | `assertSuccess`, `assertFailure`, `assertSome` or `assertNone` with the expected value |
| A test asserts `expect(O.isSome(x)).toBe(true)` (and `Exit`, `Result`, `S` `.is*`, `true` or `false`) | catalog-web, `packages/catalog/web/test/Draft.state.test.ts:241` (fixed in round 4) | 314 lines in 28 packages; catalog-domain 69, repo-cli 62 (catalog-web 1, after its round 4) | the matching assert (`assertSome`, `assertNone`, `assertExitSuccess`, `assertExitFailure`, `assertTrue`) |
| `O.match(x, { onNone: () => y, onSome: identity })`, or `onSome: (a) => a`: always `O.getOrElse(x, () => y)` | catalog-web, `packages/catalog/web/src/Catalog.runtime.ts:104` | 343 lines in 22 packages; catalog-web 107, catalog-domain 37, repo-cli 32, ui 27 | `O.getOrElse` |
| An object literal typed as an `S.Opaque` or `S.Class` class, built by spreading one (`const opened: Draft = { ...draft, onScreen: true }`): the brand survives the spread, so only `X.make` should build one (SF-9, R6) | catalog-web, `packages/catalog/web/src/internal/draftEvents.ts:89` (now built with `Draft.make`, round 4) | not counted: it needs the types, so it is a typed lint law, not a `git grep` | the `X.make(...)` call to write |
| A `type` alias that is a union of string literals (`type Outcome = "ready" \| "left-out"`), outside a schema's `Encoded` namespace | the app, `apps/inventory/test/server/FailedWrites.slow.test.ts:71` | 226 lines in 22 packages; tooling 61, catalog-domain 29, modeling 25, catalog-contract 24 | `LiteralKit` from `@beep/schema`, and the type from it |
| `disableChecks: true` in a schema's `.make(...)`, which turns off the checks SF-7 rests on; the law would let it stand only under a comment naming the invalid case it builds on purpose | the app, `apps/inventory/test/server/MatchAtomic.slow.test.ts` (29 in that file) | 504 lines in 13 packages; catalog-web 172, catalog-domain 153, the app 107, catalog-host 44 | the comment to write, or `.make` without it |
| A test body that is an arrow returning a generator, `() => Effect.gen(...)` or `() => Effect.scoped(Effect.gen(...))` (the global rule: a function returning an effect generator is `Effect.fn` or `Effect.fnUntraced`) | the app, `apps/inventory/test/server/WhenLeft.slow.test.ts:113` | 66 test bodies in 5 packages; client 26, review 15, catalog-domain 14, modeling 7, the app 4 | `Effect.fnUntraced(function* () { ... }, Effect.scoped)` |
| `O.map(...)` or `O.flatMap(...)` as a statement, its result thrown away | the app, `apps/inventory/src/web/lib/Api.runtime.ts:95` (also `Document.rules.ts:203`, `Preload.browser.ts:58`) | not counted: telling a statement from a `pipe` argument needs a syntax scan, not a `git grep` | `if (O.isSome(x))` or `O.match` |

The first two are one rule in two spellings and could be one law. The last one and the Opaque spread need a syntax or typed scan. Each would be a new entry under `packages/tooling/tool/cli/ledgers/` with today's count, and that is Benjamin's to start (SPEC, answer 11).

## Choices made along the way

- **Main moves under the loop.** A package's branch merges `main` before its pull request. A conflict, or a new check
  from `main` failing on lines the loop wrote, gets one Codex lane that keeps `main`'s intent; it was needed for d1,
  better-auth, csv and ui. d1's `D1Error.at` became `D1Error.during` rather than an exception in `native-arrays:check`.
- **Tests that time out under load.** With the loop and other sessions at load 150 to 200 on 64 cores, repo-cli's git
  tests hit their 30 s limit. A failed check is tried once more; a round rolled back for a timeout alone is rerun.
- **Fallow's warnings on merged loop work** (the orchestrator session's ask) went in one follow-up, #199: the shared
  fast and slow vitest projects, xlsx's `columnLetters` reused by the catalog, `dateTokens` split (CRAP 224.4 to
  17.6), and the patch tests' prover fixtures left out of the clone report.
- **ui's browser fixture dropped.** The rounds added `packages/foundation/ui-system/ui/test/browser/`, which no check ran; Fallow failed on
  it as dead code, so #202 removed it and kept the vitest tests (ui had no `test` script before).
- **No local full check from wave C on** (Benjamin, 2026-11-29): a branch is pushed once `check:changed` passes, and
  CI's full check is the gate. Before that, a full check waited for a slot the orchestrator handed out.
- **Three sessions more** (Benjamin, via the orchestrator): from wave D the packages are shared among this session and
  three other sessions, each running the same driver on its own packages, one at a time and only once the packages it
  depends on have merged. Session A has usage-domain, catalog-domain, catalog-host; B has ontology, catalog-web; C has
  access-host, model-app, infra. The rows and the held findings stay with this session.
- **`@inventory/form` was missing from the table.** access-web depends on it; it ran as a wave D package.
- **access-web's walk found a defect the rounds had surfaced.** The sign-in screen gave `press(() => form.handleSubmit())` to an `Atom.fn` setter, and a setter given a function calls it as an updater, so the atom got TanStack's promise and failed with "f is not a function" while the sign-in still went out. On `main` that failure was a silent defect; round 1's typed press made every Sign in log "The sign-in form stopped before it was sent". #399 hands the atom the form instead, and the walk saw a clean console after it.
- **A model when Codex ran out** (2026-11-30): every Codex lane answered 429 until 2026-12-02 13:01, so infra's
  rounds 2 to 4 reviewed nothing. A round in which every lens fails now stops as `blocked` and does not count. Benjamin
  first chose Cursor's Opus 5.5 (`cursor-agent --model claude-opus-5-5-medium`), but that seat was out of Opus until
  12/11. He then said "just use opus": the driver's `QL_BACKEND=claude` runs every lane as headless Claude
  `claude-opus-5-5` medium with the same prompts, schemas and gates. Reviewers and the verifier may only read, the
  fixer does not commit (the driver does), and each round records its model, which the pull request's body names.
  Infra's rounds 2 to 4 are the first to run on it.
- **The driver stages before it checks.** client's first round was rolled back because the fixer deleted a file
  without staging the deletion, and `encoded:write` reads paths from the index. The round was recovered from its
  repair commit, and `check:changed` now runs after `git add -A`.
- **A merged branch is not pushed again.** access-domain's re-push after #349 had merged opened #356, which added
  nothing and was closed; the close step now stops when the branch's pull request has merged.
- **catalog-web changed hands** (2026-11-30): session B ran its rounds 1 and 2 on Codex, then stalled. This session took the package over on Claude Opus 5.5, left B's branch (`5db6411b`) untouched, merged `main` into a branch of its own (11 conflicts, `main`'s structure kept), re-checked B's 92 fixes against the merged code (91 present; one, `effect-CW-EF-07`, never applied) and ran rounds 3 and 4. Its walk on a fresh database read 200 rows, 155 Ready, 24 Needs a decision, 21 Cannot import, then "Import 155 items", then Imported 155, and the Items page "155 items". The live reads' WebSocket fails under plain Vite since #429 made `bun run dev` start Alchemy's stack; that is expected there and is not catalog-web's. The walk did not reach the Match step's choices, a decision row by row, Take back, or a second import of the same file.
- **The held findings are asked at the end** (Benjamin, 2026-11-30, by dialog: "Ranked shortlist at the end (Recommended)"): no held finding is asked while the waves run. At the final hand-back they go to him as a ranked shortlist, four questions a round, the recommendation first, with the law candidates. Anything live on a deployed stage, as `SIGN_UP` was, is said at once (it was asked and fixed in #437).
- **#443 merged with a job red** (2026-11-30): catalog-web's pull request merged under `gh pr merge --auto` while its fold job, which no rule required, was red, and `main` went red on it. Session C's #451 fixed the fold (`GroupDecided.byName` included). Since #456 every merge goes through `bun run beep pr merge <n> --wait --head <sha>`, which refuses while any job of the pull request's run or `main`'s last run is red; a pull request that mends `main` says `Mends main: <job>` in its body. The loop's close step no longer merges; the owning session runs the gate.
- **The app's take-back, refused locally, then fixed** (wave H, #469): the app's walk on a fresh database read 200 rows, 155 Ready, then "Import 155 items" and Imported 155, as catalog-web's did, but Take back answered 409, "still being written": locally the model's `CreateItemsWorkflow` retried `DomainMoveFailed` (a Durable Object that would not seal within 20 s), so the import never read as written. It was the same on `main` at e2f5ecc2, and CI's tests of take-back passed. The Alchemy domain uptake session fixed the local Worker provider in #473 (16b14fe6). The final walk below saw it work on `main`.
- **#469 merged with its run red** (2026-12-01, by Benjamin): the merge gate refused it, because "Slow tests and the data grid" was cancelled at its 15-minute limit and "Every part passed" failed with it. #472 raised the limit to 25 minutes, and `main` at afc6346f, with #469 in it, passed every job.
- **Root's rounds reverted three fixes for scope** (wave I, #447, session C): the `PROPERTY_RUNS` type and its cache key reach catalog-domain's test support and `turbo.json`'s cache, outside the wave's files; they are in `held.md`.
- **Screens outside a package's scope.** The ui walks noted things on catalog screens (the result names one "Not
  imported" part, not the five outcomes; "Clear the search" in the empty Items table drops focus). They are left for
  wave E (catalog-web).
