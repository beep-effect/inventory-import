---
type: Standard
title: Engineering targets
description: How the code is designed, tested, documented and measured, the server's rules for data, and how close development stays to production.
tags: [effect, cloudflare]
status: stable
reach: kit
---

My engineering rules are in `CLAUDE.md` and [patterns](../patterns.md). This page adds what they leave out.

## Working

Measure the edit hook by version. Its 95th percentile must stay below 5 seconds elapsed and 1 GiB
peak resident memory. The hook applies safe fixes and checks defaults, shapes and idioms, including
the proved by-file laws. The shared type server has a limit of its own, 2 GiB on DankStation, and
[replaces its compiler](../../goals/back-pressure/history/2026-12-29-the-checker-replaces-its-compiler.md) before it reaches it.
CI keeps its checks and the orchestrator sends red job lines to the
[owning session](../agents.md#when-a-check-refuses) on its minute timer.

- **It runs from the README with one command and no key.** After workstation setup, `bun install && bun run dev`
  reaches the first screen with a local test account. Check: on a fresh clone with no `.dev.vars`, follow the one-time
  [workstation setup](../local-development.md) and run the command.
- **Look before building**: this project, a module it does not have yet, then a reference repository I named
  (`CLAUDE.md` "Use what exists before building"). Check: the write-up's reuse table names what was used.
- **Design in this order**: Schema, then the `Context.Service` contract, then the Layer, the handler and the screen.
  Commit the contract before splitting work between agents. Check: `git log` shows the contract committed before
  the first screen.
- **Commit at each working step with `bun run check` green**; never leave the app broken between commits. Check:
  CI passes on every commit pushed.
- **Check every Effect API against the Effect 4 source** (`node_modules/effect/src`) before using it; never write
  Effect 3 from memory. Check: `bun run beep check types` passes, and no import names `@effect/platform`.
- **Effect's collections, never `Map` or `Set`**, in every code file, as a value or as a type: `HashMap` and `HashSet`
  for a value handed on (React state included), `MutableHashMap` and `MutableHashSet` for one a function fills and
  reads. `WeakMap` and `WeakSet` stay where an entry must go with its key; Effect has no weak collection. `HashMap` and
  `HashSet` keep no insertion order, and all four compare objects by their fields: [the laws](../laws.md) say what to
  do about each. Check:
  `bun run check` (`collections:check`).
- **No deprecated API is used**, a library's or our own ([deprecated APIs](deprecated-apis.md)). Check: `bun run
  check` (`deprecated:check`).
- **No spread loses what it copies**: a class instance is copied with `Struct.assign`, never spread
  ([misused spread](misused-spread.md)). Check: `bun run check` (`misused-spread:check`).
- **No `try` statement**, in any code file or a doc comment's example: `Effect.try` or `Effect.tryPromise` with a
  typed `catch` inside an Effect, `Result.try` or `Option.liftThrowable` outside one, `Effect.ensuring` or
  `Effect.acquireUseRelease` for a `finally` ([no try statement](no-try.md)). `apps/inventory/public/theme-init.js`
  is the one file allowed one. Check: `bun run check` (`try:check`).
- **No `throw` statement**, in any code file or a doc comment's example: `Effect.fail` or `Effect.die` with a tagged
  error inside an Effect, a `Result` or an `Option` outside one; a test double that must fail as the platform does
  calls `throwInTest` from `@beep/test-throw` ([no throw statement](no-throw.md)). The vendored kits are not read.
  Check: `bun run check` (`throw:check`).
- **`bun` is the only package manager** (`bun run`, `bun install`, `bunx`). Check: `packageManager` in
  `package.json` names bun, and `bun.lock` is the only lockfile.
- **Migrations before features**, and **deployable at every commit**, deployed only when I ask. Check: `bun run
  db:reset` applies a feature's tables before its screen exists, and `bun run build` passes.

## The server

- **The API is versioned**: the HttpApi sits behind `v1`, in its folder (`src/api/v1/`) and in its path
  (`/api/v1`). Sign-in's own routes (`/api/auth/*`) are never versioned. Check: every contract path starts with it.
- **Every query and mutation has its inputs and outputs decoded by an Effect Schema** (`SqlSchema`, `Model`), never
  a type cast on a raw row. Check: no `sql<...>` result is used without a Schema.
- **Errors are values**: a failure a caller can act on is a `Schema.TaggedError` in the function's type, everything
  else a defect. Check: no `throw` and no class extending `Error` in a context's contract, domain or host package, `src/api` or `src/server`.
- **Writes that must land together are one batch, and running a write twice adds nothing** (`D1Client.batch`,
  `INSERT ... ON CONFLICT ... DO NOTHING`). Check: a test sends the same write twice and finds one row.
- **Every string in a payload is bounded and every number is finite or an integer** (`Schema.isMaxLength`,
  `Schema.Finite`, `Schema.Int`). Check: no unbounded `Schema.String` in a payload.
- **Nothing the person sees is faked**: a real SQLite database (D1) with real tables, and indexes that fit the
  queries. Check: each list query's `EXPLAIN QUERY PLAN` uses an index.

## Tests

- **`@effect/vitest`**: `it.effect` with `layer(...)` for services, test layers for integration tests (the real HTTP
  contract against a test Layer), never `Effect.provide` inside the test. Check: `bun run check:full` passes.
- **Property tests from Schemas** (`it.prop` or `it.effect.prop`, which take Schemas as arbitraries) for rules that
  hold for every input: cents read from digits, a key normalised twice equals once, outcome counts add up to the
  rows. Check: at least one property test for the import's main rule.
- **Anything timed is tested on `TestClock`**, never with a real wait: `TestClock` wherever our code reads `Clock`.
  vi's fake timers are used only where a library reads the real clock (the atom registry's idle sweep, `Atom.swr`,
  `Atom.debounce`, the vendored one-timer, Better Auth), scoped to that test, and the test says which in a comment.
  Check: `bun run beep laws waits`, part of `bun run check`: no `Effect.sleep` or `setTimeout`
  in a test, no `DateTime.nowUnsafe` in source (what it does not see is in [laws](../laws.md)). Its ledger
  (`ledgers/waits.json`, in each package) recorded the files that waited or read the wall clock. A line goes in
  the commit that fixes its file, and none is added
  ([a law for real waits](../../explorations/effect-test-services/decisions/2026-11-29-a-law-for-real-waits-with-a-ledger.md)).
  I chose to leave its exceptions list empty
  ([the waits law ends with no exception](../../explorations/effect-test-services/decisions/2026-11-30-the-law-ends-with-no-exception.md)).
  A failed test ends on its first try.
- **What a command or a log prints is tested through `TestConsole`**, which `it.effect` already provides: the test
  reads `TestConsole.logLines` or `errorLines`. `Effect.logError` lands in `logLines`, not `errorLines`, and the lines
  are shared by the tests of an `it.layer` block. A command's output is tested at its seams (`emit`, `check run`,
  `check affects`, `laws scripts-hook`, `infra`, the root command and `bin.main.ts`'s closing sentence), not one test
  per command: the rules' pure render tests already pin the words
  ([command output tested at the seams](../../explorations/effect-test-services/decisions/2026-11-29-command-output-tested-at-the-seams.md)).
  `sayError` writes no line by itself: it hands a failure to the reporting the app installs, and its test holds that
  a failure said twice is handed over once (`packages/client/test/Reference.test.ts`), with no console spy for it
  ([sayError spies, fixed and once asserted](../../explorations/effect-test-services/decisions/2026-11-29-sayerror-spies-fixed-and-once-asserted.md),
  written when it still logged).
  A test of an `it.layer` block marks the console first and reads only what its run printed (`consoleMark`,
  `linesSince` and `printedSince` in `packages/tooling/tool/cli/test/support/console.ts`; `logMark` and `loggedSince` in the
  server's harness). Check: each seam has a test that reads `TestConsole`, in `packages/tooling/tool/cli/test`
  (`Report`, `CheckAffects`, `CheckSummary`, `Scripts`, `Infra`, `Root` and `Ending`, for `bin.main.ts`'s
  `sayEnding`), and `packages/client/test/Reference.test.ts` holds the one hand-over; `SayError.test.ts` spies on no
  `console.error`.
- **A new codec test uses `effect/testing/TestSchema`**: a round trip where the codec is not lossy on purpose,
  `decoding` and `encoding` cases where it is ([schema-first](schema-first.md), SF-7, which accepts both forms: the
  existing "generates only valid values" tests stay until each is touched). Check: SF-7's.
- **A test's limit is a guard against a hang, sized for the slowest machine that runs the check**, and is one
  decision: `vitest.shared.ts` at the root (30 s for a test, 60 s for a hook, 120 s for a `*.slow.test.ts`), which
  every package's `vitest.config.ts` spreads in. A test never asserts how long something took on the clock; a budget
  is held in processor time (`packages/tooling/tool/cli/test/Startup.test.ts`).
- **Test files share loaded modules only where their order does not matter.** Vitest loads every module again for each
  file. `sharedModules` in `vitest.shared.ts` turns that off for a project; the fast tests of the catalog's, access and
  usage domains, the CLI and six modeling packages take it. Packages with screens do not, since their modules keep state. Check before giving it to
  a project: `vitest run --no-isolate --sequence.shuffle.files` passes for several values of `--sequence.seed`.
- **A pull request runs what its change can fail** (`goals/change-classification`). CI's plan job allocates each
  partition by its profile rule (`bun run beep check profile <job>`'s) and leaves out, with a stated skip, one whose
  change is documents only or reaches nothing it runs; the jobs of their own a pull request starts beside the check
  (the preview and the Fallow audit) are jobs of `fleet-ci.yml` the plan lists in `started`,
  and one it leaves out takes no runner: Markdown under `docs/`, `goals/`, `explorations/`, the root's
  `decisions/`, `.agents/` or at the root is a document, unless a package's task names it as an input; any file the
  command does not know is code. Tracked root files outside workspaces (`.oxlintrc*`, `.oxfmtrc.json`,
  `vitest.shared.ts`, `.fallowrc.jsonc`, `alchemy.run.ts`, `tsconfig.json`, and the remaining root config files) are
  mapped in `rootSettings` (`CheckProfile.schema.ts`) to the task kinds (`TaskKind`) and explicit workspace tasks
  (`TaskRead`) they reach, so a change to `.oxlintrc.json` runs only lint, the root laws and the CLI's third set of
  tests, which reads it, without other tests, builds, proofs, or deploys; an unmapped root file still runs everything
  and is named by `bun run beep ci relevance`. Weekly CI waste tracking (`bun run beep ci relevance-weekly`) reads its
  7-day window in short steps each `03:17 UTC` night and opens or comments on an advisory `ci-relevance` issue on Mondays
  UTC if irrelevant minutes exceed 10% or documents-only median exceeds 5 billed minutes. On
  documents only no package task runs and no preview is deployed. The root laws run on every change: in the plan job
  when documents alone changed, on a pull request, in the merge queue and on `main` alike, and in the `laws` job
  otherwise. A change to the install (`package.json`, `tsconfig.base.json`, `turbo.json`), any workspace's `turbo.json`, a
  workflow or action that asks for the plan (`askingWorkflows`) or the rule files themselves (`ruleFiles` in
  `CheckProfile.schema.ts`, held true by a test of their imports) runs everything, and so does every non-queue push to main. A workspace's `package.json` is a change to that workspace,
  read on the base's graph and the branch's together; the root's runs everything. `bun.lock` reaches the workspaces
  whose resolved packages changed, and runs everything when it reaches the root's own tools or a section the root
  manifest writes changed (`goals/check-selection`, step 4). A job added to a workflow is added to the `jobs` table in
  `CheckProfile.schema.ts`, and a rule that skips more is replayed over merged history first
  (`bun run beep check replay --last 100`, from the branch that holds it).
  Saved callers run in Domain verification when the app is reached or the change is unreadable, and for every merge
  group that changed more than documents. On a documents-only pull request the plan runs domain verification itself, and
  the gate accepts the skipped job only after that step succeeds. A merge group or a queue push of documents alone runs
  no domain verification: a document cannot change its result, and the night checks every domain.
  Matrix jobs check their selectors against HEAD on main and on a release branch, and origin/main on other refs.
  When workflow support lands after a run starts, push again or rerun all jobs. Rerunning only failed jobs keeps
  the earlier version of the called workflow.
- **Package checks run three tasks at a time by default.** The CLI (`rest-longest`), the catalog's domain
  (`rest-catalog-domain`), the CLI's second and third test sets (`cli-tests-second`, `cli-tests-third`), and the
  catalog's screens (`web`) run three tasks and three test workers.
  The app (`rest-app`) runs two tasks and three test workers, and its tests of the page (`app-tests-second`) take a
  runner's three. The slowest modeling packages (`rest-modeling-heavy`) run
  two tasks and two test workers, the app's companions (`rest-app-companions`) and the other workspaces
  (`rest-others`) three tasks and two test workers, and the agent record (`rest-agent-record`) two tasks and four test
  workers.
  Other package checks use one test worker. The entry point
  `.github/workflows/ci.yml` calls `.github/workflows/fleet-ci.yml` on `main`, and a release branch calls its own
  copy. The latter reads each partition's width and worker count from the partition table and sets `--continue` so a
  failed task leaves the others running.
  A runner writes the generated tests of every package once, in one process (`@inventory/patches#generated:write`),
  before any package's type-check, tests or build. The documentation site's build reads the published modules alone.
  Slow tests use two workers per task, and the app's four named sets (`SLOW_SET`: `first`, `second`, `third`, `fourth`)
  use three. With one worker the app ran its slow files one after another on
  one core of four (`goals/ci-speed`, step 15).
  The plan assigns work to runners. The `parts` matrix runs `bun run beep check packages` for eleven groups
  selected by `--part`. They cover the CLI (`rest-longest`), the catalog's domain (`rest-catalog-domain`), drivers
  without `@beep/github-actions` and with `@beep/epistemics` (`rest-drivers`), the other modeling packages with three
  packages moved from `rest-others` (`rest-modeling`), the slowest modeling packages with four more moved from it
  (`rest-modeling-heavy`), the documentation site (`rest-docs`), the app alone but for its page's tests (`rest-app`),
  its longest companions with `@beep/github-actions` (`rest-app-companions`), the agent record (`rest-agent-record`),
  five short packages (`rest-short`) and the remaining packages (`rest-others`). A change that
  reaches the fast tests of the agent record, the model app, the patches or the review region, or of the client, the
  vocabulary or the catalog's contract, also runs `rest-app`'s, so the `UiVerification` step runs for it.
  The app's fast tests are two sets: `test` holds the files that share the modules a worker has loaded, and
  `test:second` (`app-tests-second`) the tests of the page, which each load their own.
  The matrix also runs the catalog screens, browser journeys and the CLI's second and third sets of fast tests
  (`test:second` and `test:third`; the first, `test`, runs with `rest-longest`). The CLI's `vitest.config.ts` splits
  tests by file glob. Its `test/TestSets.test.ts` checks that each file belongs to exactly one set. The start-up
  test runs last in `test:second`, alone, because its processor time grows with the tests beside it.
  Seven partitions cover the slow tests. Four split the app's files into named sets (`slow-app-first`, `slow-others`
  holding `second` and the live test, `slow-app-third`, and `slow-app-fourth`).
  The app's `test/support/SlowSets.data.ts` assigns each slow file to one runner. `test/SlowSets.test.ts` compares all
  four lists with the files on disk, so a missing or repeated file fails the fast tests. Two more split the other
  workspaces' slow tests: `slow-grid` (`@beep/app-map` without `Attack.slow.test.ts`, the smaller packages, and the
  `DataGrid` extra) and
  `slow-cli-access` (`@beep/repo-cli` and `@inventory/access-host`). A change that reaches those two packages' slow
  tests also runs `slow-grid`, so the grid is typed on for it. The seventh (`slow-app-map-attack`) runs
  `@beep/app-map`'s `Attack.slow.test.ts` through `test:slow:second` with the `SystemChrome` extra, whose
  `test/SlowSets.test.ts` checks that each slow file belongs to exactly one set.
  Three browser runners split the journeys whenever the two reviewers run: `two-reviewers` (`TwoReviewers`,
  `Username`), `journeys-second` (`ImportSeries`, which reads the API reference first) and `journeys-third` (`BrowserAccounts`,
  `BrowserHandoff`).
  The `model` matrix runs the proofs, the search of the access model (`verify-access`) and of the other models
  (`verify`, all three at once), the two fold sets and the two mutant samples. The fold's files are in two sets, `fold` and `fold:second`, split by file glob in the web package's `vitest.config.ts`; its
  `test/Review/FoldSets.test.ts` checks that each file belongs to exactly one. The catalog domain's mutant sample
  (`mutants-catalog`, with `--jobs 4`) shares a runner with the proofs, which start when it ends; the other packages'
  mutant samples run in `mutants`.
  The `reason` matrix runs the ontology reasoner. The laws matrix runs the seven documentation laws
  with `check laws --shard documentation`: one TypeScript pass writes every package's model, then one process checks
  them all. The companion check reads the current workspace
  in parallel on its own runner.
  The root laws run by partition with `check laws --part <partition>`.
  `laws-promises` and `laws-ledgers` each run one long law, the second the ledger comparisons. `laws-scratch` runs the
  scratchpad checks, the configs of the tests' projects and `shared-laws:check`, which parses each file once for
  twenty laws and reports each rule separately. `laws-code` runs most laws that parse the code alone, `laws-heavy` the
  short schema laws with five of those, and `laws-configs` every other project's config. `laws-root` takes every
  remaining root law and, on a push, compares the bans’ ledgers again with the last passing push. A change of documents
  alone runs it and no other part, so a law that reads a document belongs there (`test/LawDocuments.test.ts`).
  The plan puts short parts on one runner while their work stays within the job's ceiling (`packingCeilings`: 140 seconds
  for the laws, 170 for the other parts, 190 for the model's checks): a job is held to five minutes at its 95th
  percentile, setup included. On the merge queue's push to `main`, the partitions whose every result the shared cache
  holds only fetch them, so the plan packs those by the seconds that takes (`replay` in the table, under
  `replayCeiling`: 130 seconds of work), those with a reason to run alone among them
  ([decision](../../explorations/ci-sharding/decisions/2026-12-29-jobs-that-only-fetch-results-share-runners-on-main.md)).
  A partition with one result missing keeps the runner it has on any other run, less the partitions there that only fetch. So do the laws and the browser journeys,
  which the plan never asks about. `ci work` runs a runner's partitions one after another, each at its own width, and the job's time limit
  is the sum of theirs, so a result lost before it is fetched is made again there. `bun run beep ci census --ceiling 300` names each job of `ci.yml` that takes longer;
  `--workflow fallow.yml` (or `hold.yml`, `reference.yml`) reads another workflow's jobs instead. A fifth to a third of
  a long job is setup. The rest is mostly one kind of work: the app's slow tests against a real database, the
  documentation laws' one TypeScript pass, a law that parses the whole repository, or a browser journey
  ([times](../../goals/five-minute-jobs/history/2026-12-25-the-first-scheduled-nights.md#where-the-longest-jobs-time-goes)).
  A slow test file that grows makes its set longer, so deal the sets again (`SlowSets.data.ts`) when the census names one.
  The CLI runs at most four root laws at once on four cores. With ten scans together the runner had
  just 1.1 GiB available at its lowest in run 51472294207. `schema-operations` reads the tree
  with one TypeScript program after another and frees each before the next (`programLimits` in
  `schemaOperationsCode.ts`). `laws-operations` still has a runner of its own, and where the first stage combines
  partitions that law runs alone after the others finish. On a pull request, while no cache is shared, the longest properties run fewer times (`PROPERTY_RUNS=short`, read in
  `vitest.shared.ts` and hashed by the `test` task); a merge group, a push and the nightly leave it unset and run
  today's counts. The search of the catalog's model (`verify`) runs today's counts on every event, a pull request
  included. Every job reads turbo's results from beep-effect's cache Worker, team `inventory`, once the repository's
  stack has written its settings (`packages/infra/src/TurboCache.rules.ts`): a pull request only reads; a merge group runs the
  check's tasks again with `--force` and writes, through an environment only main and the merge queue's branches
  (`gh-readonly-queue/main/*`) may use, so a result a pull request replayed from a workstation is made again on CI
  before it reaches main. The queue then pushes the group's own commit to main, and that push selects the partitions
  and tasks the landed diff reaches, replays them from the shared cache, and only reads (a group of documents alone runs its laws in the plan job, which writes
  nothing, so its push runs again the laws those documents changed); a push to main the queue did not make (its pusher is not `github-merge-queue[bot]`, or is missing)
  forces and writes as a group does; a release branch only reads. The proofs replay on every run, and the nightly forces
  them. Before the stack has written the settings, each run keeps turbo's local cache. A job given more
  than that is timed over several runs first. The runner has four cores; turbo's own ten tasks at once, each test run with a worker per core, made tests
  several times slower than they are (ten at once on four pinned cores: 117 s, and red on three tests' limits).
  To see what the runner sees:
  `VITEST_MAX_WORKERS=1 taskset -c 0-3 bun run check:full -- --force --continue --concurrency=2` (green three times
  in a row on four pinned cores, 168 to 192 s, and once on two, 342 s; the table is in the exploration's
  `DECISIONS.md`, 2026-11-22).
  **The plan, first stage, and nightly backstop** (`goals/ci-plan`, step 3; `goals/check-selection`, steps 1–5). The
  work is the partition table (`packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts`, its schemas in
  `CiPartition.schema.ts`): for each partition its name, the required name it answers to, what it runs and on which
  settings, the profile rule that says which change reaches it, its weight in seconds and, where it keeps a runner
  alone, the reason. The first job of `fleet-ci.yml`, "The plan of this run" (`timeout-minutes: 15`), runs
  `bun run beep ci plan --github [--pr <n>] HEAD^1`: pull requests, merge groups (against
  `GROUP_BASE`: the group ahead, or `main`), and merge-queue landing pushes onto `main` (`QUEUE_PUSH == 'true'`, against `PUSH_BASE` / `HEAD^1`) allocate each
  partition and task their change reaches by profile rules and declared `turbo.json` task inputs/dependencies
  (`TaskSpec` in `TaskInputs.schema.ts`, with `!test/**` keeping unit tests off `transit`/`build` and `apps/docs`
  `test:reference` separated from `build`; passing via `PLAN` to `beep check packages --part`), with workspace
  manifests, workspace `turbo.json` exceptions, `bun.lock`, non-rule CLI files, root settings, and
  `decisions/`/`.agents/` markdown separated cleanly from run-everything; nights allocate every partition but the
  pull request's own, and non-queue pushes the same but the night's scan for similar functions. When documents alone
  changed (`runsLawsInPlan`), `plan` connects to the shared cache read-only and runs the selected root laws itself, on a pull request, in a merge group
  (forced there) and on a queue push (which also compares the ledgers with the last passing push), and no other job
  starts. Every other run keeps the `laws` matrix. `ci plan --github` writes the plan's computed marks
  (`lane:documents`/`lane:selected`/`lane:full`, `skipped:*`) and partition tables to `GITHUB_STEP_SUMMARY` and mirrors
  the managed labels onto same-repo pull requests (advisory only; no gate reads labels). On a queue push it first asks turbo,
  with the read-only cache and `--dry=json`, which partitions have every result stored (`CiReplays.task.ts`), and prints
  those and why each other one has work. No shared cache, a turbo that fails, an answer it cannot read or 40 seconds
  spent leave the runners as on any other run. Each allocated second-stage
  runner derives the plan again (`bun run beep ci plan --verify <partition>`) and fails on any gap. "Check, test and
  build" and "Proofs and search of the model" pass a job skipped by the plan and fail on a failed `plan` or any planned
  job that failed, was cancelled, or never reported; a push to `main` starts neither, since nothing waits for them there. Every night at 03:17 UTC (and on `workflow_dispatch`), `ci.yml`
  runs every task forced on `main` including the similar-code scan of the whole repository, in eight parts
  (`similar-code-night`: `ci similar-code-full --part <n>` + `ci similar-code --report`), which lists the pairs that have
  no verdict and fails for none of them; a red
  night opens or updates the `main-nightly` issue and blocks `bun run beep pr merge` until a green night clears it.
  The proofs workflow reports failures on `proofs-nightly`. Only scheduled or dispatched runs on `main` report
  to either issue. Once every required job passes, including all matrix shards, the workflow comments with the
  passing run and closes each labelled issue unless GitHub Actions reported a newer failure there.
  A failed turn of the mutants' rotation goes on `proofs-rotation`, which a person closes once that turn passes: the
  next night runs other mutants.
  `bun run beep laws ci-partitions` refuses a table that leaves a package task or a half of the laws out or holds one
  twice, and `bun run check:changed` and the pre-push hook run the plan's first stage alone (`firstStage`).
- **Off CI, a check is as wide as its host allows, never a fixed count.** Every check that starts turbo goes through
  the check's runner (`check changed`, `check laws`, `check packages`, `check types`, `check proofs`, the root's
  `bun run test`, `bun run lint` and `bun run build` (`check tests`, `check lint`, `check build`), and the tiers
  `bun run check`, `bun run beep check run --tier ci` and `bun run check:full`), which gives each turbo run two widths: the tasks turbo starts at once
  (`--concurrency`) and the workers each vitest run starts (`VITEST_MAX_WORKERS`, set for every task; vitest reads no percentage from it, so `50%` there is passed over). Each is taken,
  first found: a width the caller gave (`-- --concurrency=<n>`, and CI's above), the environment (`TURBO_CONCURRENCY`,
  `VITEST_MAX_WORKERS`, each on its own), the host's budget file (`~/.config/beep/host-budget.json`,
  `fleet-host-budget/v1`, which the workstation fleet writes; one missing or not valid is passed over), and last the
  host itself: of the CPUs the process may use (`os.availableParallelism()`, which honours a CPU quota and a cpuset),
  15% (at least one) is left to the host, a run uses at most the rest, 16, and one CPU per 1.5 GiB of memory past 4
  GiB; turbo starts about its square root (at least two) and each vitest run shares the rest. A 12-CPU host with 48 GiB
  runs three tasks at once with three workers each; four CPUs run two with one. Turbo's own ten at once, each test
  run with a worker per core, drove a 12-CPU host to a load of 27 (2026-12-03). The first line of the run says each
  width and where it came from. Those widths are for a run that holds a host slot. Where the budget file names both
  `agent_pool_cpus` and `run_cpus`, the host has `max(1, floor(agent_pool_cpus / run_cpus))` slots, shared with
  beep-effect: the oldest runs hold them and a later one waits, saying so, for at most an hour. A run that waited the
  hour out, and every run on a host whose budget names no such counts, shares the widths instead. CI never waits.
  A slot also reserves memory. Each run file states the most memory its run expects to hold, taken from the check
  records: the largest peak of any run of the same kind since the twentieth-newest one in which turbo's counts say it
  ran at least one task (of all of them where fewer are known). A run that only replayed the cache or stopped before
  any task therefore never pushes a heavy one out, and one stopped while turbo worked, which leaves no counts, still
  counts with what it held. A command that is not turbo counts every run as one that worked. Where no run is known to
  have worked the peak is at least 12 GiB, and it is 12 GiB where none was measured or the run is not recorded. A run
  starts beside others only when the memory available, less what the started runs have yet to take, covers its own
  expected peak and leaves 8 GiB spare. The memory available is read before and after what those runs hold, and the
  lower reading counts. The record is the one beep-effect's runs write (`beep-host-run/v1`) with two keys added. A run
  of beep-effect that holds a slot counts as 12 GiB, one that is part of another live run counts once with that run,
  and a light one reserves nothing. Runs start in the order they arrived, so a small run never overtakes a large one
  that is waiting. That holds among this repository's runs only: beep-effect's look at the slots alone, so one of them
  can start past a run here that waits for memory. With no other run started a run goes ahead whatever its peak, so
  one larger than the host still starts. The wait counts toward the same hour, after which the run says so and goes
  ahead beside the others. The 24 GiB memory floor may still hold it then, and that wait has no limit. A run whose
  process has died gives its reservation back at the next reading.
  Each run is a file under `~/.cache/beep/host-runs/` (`<pid>-<random>`, there while the run waits or goes, touched every
  five minutes; one whose process is gone, or untouched for two hours, is removed by the next reader), and a run
  without a slot that starts beside others takes its part
  of turbo's width times vitest's, so two runs on that 12-CPU host start two tasks with two workers each and four
  start two with one. A width is never raised, a run whose caller named turbo's width is taken as it is, and a run
  already going keeps the widths it started with. A caller may also name ceilings, `BEEP_TURBO_CEILING` and
  `BEEP_VITEST_CEILING`: maxima, applied after the sharing, so a run gets the lower of its ceiling and its part, and
  the environment, the budget file and the sharing may lower one and never raise it. A caller's `--concurrency` is still
  protected from host sharing. For `check laws --part`, the CLI also caps each turbo invocation at the lowest
  width among the partitions supplying its laws. A separate run of ledger laws keeps its own limit. The
  pre-push hook is one run for the whole push, in one file from its start to its end: each step, which runs with the
  clone's own `HOME`, is counted as the push through `BEEP_HOST_RUN` (the push's file, taken only when it is a
  `<pid>-<random>` file in a `host-runs` folder, so no other folder is ever swept) and reads the budget file
  `BEEP_HOST_BUDGET` names, and its widths are ceilings, never exact. `BEEP_HOST_SLOT` repeats the
  file of a run that holds a slot, so its steps keep the full widths and never wait. Turbo lets these three through
  unhashed (`passThroughEnv`); the two ceilings are in no `turbo.json` list. Four runs each as wide as the host kept its CPU pressure above 75%
  under a 10-CPU quota (2026-12-03). `VITEST_MAX_WORKERS` is let through by turbo and not hashed (`passThroughEnv` in
  `turbo.json`), and turbo's width is not hashed, so no width changes a cache key. CI names both of its widths in each
  step the runner starts (the `laws` job turbo's ten and one test worker), so the host's never replace them (`packages/tooling/tool/cli/test/HostBudget.test.ts`);
  `HostBudget.schema.ts` holds the rule. A `vitest run` started outside the runner (by hand, in a package) is bounded
  by `vitest.shared.ts`: with no `VITEST_MAX_WORKERS` and not on GitHub's runner, every project of the run starts 4
  workers, at most the CPUs less one; Vitest's own default is a worker for every CPU but one, 47 to 63 on a 64-CPU
  host. `VITEST_MAX_WORKERS=<n>` and `--maxWorkers=<n>` still win, since Vitest applies both after the config. The
  budget file is not read for a bare run: a config could read a file only with a Promise or `node:fs`.
  Before starting Turbo, the workstation runner reads available memory and free swap from `/proc/meminfo`.
  Below 24 GiB available it reports the reading and checks again every five seconds. Above the floor it can lower
  the shared Turbo task count using a budget of 3 GiB per task. The estimate includes the task's test workers.
  A caller can set the floor in GiB with `BEEP_MEMORY_FLOOR_GIB`. A hook step uses its push's host budget and
  waits up to ten minutes. A hosted CI job uses its explicit widths and has no workstation floor by default.
  The hook runs the first stage of the plan for the prospective merge, its law partitions, and `ci preflight` every
  check selected, in a lease-owned clone. Its short temporary
  directory holds Turbo's restore manifests when the hook replays shared archives. The receipt records each
  step's replay count and the total for the push. [Publication checks](../publication.md)
  Every such run also leaves a record, on a workstation and on GitHub's runner alike: `bun run check`, `check:changed`, `check run`, `check laws`,
  `check packages`, `check types`, `check proofs`, `bun run test`, `lint` and `build`, `ci preflight` and the pre-push hook (the push and each of its
  steps) append a `Started` and an `Ended` line to `~/.cache/beep/check-records/<host>.ndjson` (`XDG_CACHE_HOME` in
  place of `~/.cache` when it is set; past 8 MiB the file moves to an archive beside it, three kept). A record holds
  what ran, the worktree and commit, start and end, each width and where it came from, the other runs beside it, the
  CPU seconds of the run's process and every descendant it reaped (a descendant left running past its parent is not
  counted), the most memory the tree held at one sample (sampled from `/proc` every 2 s, so a peak between two samples is missed; "not measured" with the reason where there is none, never a zero), the
  least memory the host had available, turbo's tasks and replays, its heaviest programs (a CLI process with its command, such as
  `laws schema-operations`), and how the run ended, and the run prints it in one
  line at its end. `bun run beep check history` lists the records (`--summary` gives medians by kind and label), and
  `bun run beep check baseline` repeats a case of the check-footprint baseline under a label (`--dry` starts nothing).
  Recording never changes a check: a record that cannot be written is one sentence on standard error and the run's
  exit, output and widths are as before. A check job on GitHub's runner records too, and its log ends with the one
  `Recorded` line (wall time, CPU seconds, peak memory); `BEEP_CHECK_RECORD=0` turns recording off,
  `BEEP_CHECK_LABEL` labels runs, and a hook step's own check never records itself (`BEEP_CHECK_RECORDED_BY`, or
  `BEEP_CHECK_RECORD=0` when the push is not recorded); no `BEEP_` name is in the global `env` or any task's `env` of
  a `turbo.json`, so none changes a cache key (`passThroughEnv` may let one through, unhashed;
  `packages/tooling/tool/cli/test/TurboCache.test.ts`). The CLI's own tests run with `BEEP_CHECK_RECORD=0`.
- **No test re-asserts what the types or another test already prove.** Check: each test names the rule it protects.

## Documentation

- **A doc block on every export, written to [the documentation standard](documentation.md)**: a lead on what it is
  for, **When to use**, **Details** and **Gotchas** where they say something, titled examples that the test tier runs,
  one `@category` of the thirteen, and no date, name, path or step in any comment. Run the checks listed beside each rule
  and review the prose and examples on changed exports.

- **`$I.annotate("Name", { description })` in every exported plain schema's pipe**, and `annotateKey` (with `messageMissingKey` where a
  person can see it) on API payload fields a person can leave out and on fields whose name is unclear. The
  descriptions reach the OpenAPI document and the model's JSON Schema. Check: the OpenAPI document has a description
  on each schema.
- **Required on every new schema**: everything the starter brought already has them. The description is also the
  lead of the schema's doc block, written there by a fixer ([documentation.md](documentation.md), DOC-11).
- **The API reference works**: the HttpApi's Scalar page (`HttpApiScalar`) in development, the OpenAPI document in
  production. Check: in `bun run dev`, `/api/v1/docs` lists every endpoint; under `bun run start` it answers 404
  and `/api/v1/openapi.json` answers.

## Measured

- **Lighthouse Accessibility, Best Practices and SEO at 100**; Performance measured and reported with its cause.
  Check: `bun run lighthouse` prints all four categories, and the write-up gives each one.
- **Logs, traces and metrics** as far as the platform allows ([settings, logs and traces](config-and-logs.md)).
  Check: the write-up names what did not work, and why.

## Development close to production

- **Development runs as production does as far as it can**: the Worker in workerd, a local D1, the API's headers.
  Check: `bun run dev` serves the API with its production headers.
- **`bun run start` is the parity check for headers**: the production build, served with every header
  ([security](security.md)). Check: `curl -sI` against the HTTPS URL printed by `bun run start`.
- **Ordinary development uses trusted HTTPS.** Check: open the URL Portless prints under `bun run dev` in the
  browser with the workstation CA installed.
