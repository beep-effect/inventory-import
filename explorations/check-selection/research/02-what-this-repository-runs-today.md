---
type: Research
title: "What this repository runs today: check selection, measured"
description: "How inventory-import chooses checks for a change, locally and on CI, traced through the code at f2888a7f0, with 2026-12-05's pull-request, merge-queue and cancelled runs measured, the owner's binding decisions, and the gaps ordered by size."
---

# What this repository runs today

Read at `origin/main` `f2888a7f0` and measured with `gh` on 2026-12-05, the busiest day on record (196 pull requests
merged, 994 pull-request runs of CI). Every claim says where it comes from: **read in source** (code or workflow YAML
at that commit), **read in a doc** (a goal packet, a decision, `docs/`), or **measured** (GitHub's API, with the
command under "How to count again"). No check, test or build was run for this report.

## The short answer

Selection here is a per-job yes or no, decided by one classifier (`beep check profile <job>`) that every CI job asks
for itself after it has a runner, a full checkout and an install. It is sound and conservative, and it does skip: on a
code change the proofs, `reason`, `web` and `two-reviewers` are skipped where the dependency graph says they cannot be
reached. But three things the classifier does not touch decide most of the cost and most of the wait:

1. **Runs that are thrown away.** 625 of 994 pull-request runs on 2026-12-05 were cancelled by a newer push, each after
   about 38 job-minutes. That is more compute than every completed pull-request run put together.
2. **The same tree checked three times.** A pull request's run, its merge group (every job, no profile) and the push
   to `main` (every job, `--force`) all check the merge that lands.
3. **The root laws.** Two law jobs run on every pull request, documents included, for 7.5 and 5 minutes, and replay
   15% and 5% of their tasks. They are the critical path of a documents-only run, which takes 8 to 9 minutes against
   a decided target of under 3.

And time to certainty is set by the wait for a runner, not by the work: the median green pull-request run took 39.6
minutes from push to both required gates, of which its longest job was 8.2.

## 1. Where checks are selected by change

### `beep check profile <job> <base>` (CI's one classifier)

**Read in source:** `packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts` (pure rules) and
`CheckProfile.command.ts` (I/O).

- **Input.** `git merge-base HEAD <base>`, then `git diff --name-only` from it plus untracked files
  (`CheckChange.task.ts`); every workspace's `package.json` (name, folder, scripts, dependency names); and every
  `turbo.json`'s inputs that start at the root (`$TURBO_ROOT$/…`), so a file a package task reads from outside its
  folder counts as that package's. The root laws' own inputs are left out, since they run on every change anyway.
  CI passes `HEAD^1` as the base: the first parent of GitHub's merge commit.
- **Order of rules.** No changed file at all: `Unreadable`, run. Any path on the always-run list: `Rules`, run. Any
  path that is no document and in no workspace and no task's input: `Unknown`, run. All documents: `Documents`. Else
  `Code`, and the job's rule decides.
- **The always-run list** (`alwaysRun`): `Install` entries `package.json`, `bun.lock`, `tsconfig.base.json`,
  `turbo.json`, `.bun-version`, `.tool-versions`, `bunfig.toml`, `vendor/`, `packages/patches/`; `Rules` entries any
  file named `package.json` in any folder, `.github/workflows/`, and the whole folder
  `packages/tooling/tool/cli/src/commands/Check/`.
- **The documents table** (`documents`): `.md` files under `docs/`, `goals/` or `explorations/`, or at the root.
  Nothing else. Markdown in `packages/` or `apps/` is code; so is a document a task names as an input.
- **Job rules** (`jobs`): `rest` is `RootLaws` (runs on every code change; on documents runs only the root laws);
  `fallow` is `EveryCodeChange`; `web` names `@inventory/catalog-web`; `slow` is every workspace with `test:slow` or
  `test:live`; `prove`, `verify`, `fold` (also asked by `mutants`) and `reason` are every workspace with that script;
  `two-reviewers` names ten workspaces; `preview` names the app, the model app and `@beep/infra`. A `Reaches` job runs
  when a changed file is in, or read by a task of, a workspace its subjects depend on at any depth.
- **Output.** Three lines: `check:profile <job>: <sentence>`, `documents=<bool>`, `run=<bool>`. A workflow step reads
  the last two into `$GITHUB_OUTPUT`; the work steps run on `!= 'false'`, so a skip follows only an answer that said
  so, and a command that fails fails the job.
- **Granularity.** Per job, at workspace level. There is no per-task or per-file selection: inside a job, narrowing
  comes only from turbo's cache. No workflow uses `--filter=...[base]` or `--affected`.
- **Safety rules.** An unreadable diff, an unknown path, a manifest, a workflow or the classifier's folder runs
  everything; a push to `main` or a release branch and a merge group never ask and run everything; a job that skips
  still ends `success`, so the two required gates never see `skipped`.

### `bun run check:changed` (local, before each commit)

**Read in source:** `CheckChanged.command.ts`, `CheckChanged.schema.ts`. It asks turbo, not the profile:
`turbo ls --filter=[<merge-base with origin/main>]` lists changed packages; `installChanged` (the profile's `Install`
entries) widens to every package. The plan is one turbo command: `check` and `lint` of changed packages and their
dependents (`--filter=...[base]`), `test` and `prove` of the changed packages only, and **every root law** whatever
changed. A documents-only change runs the root laws alone. Root laws are listed by `lawTasks` (`CheckLaws.command.ts`).

### `bun run check` (local, before a push by the docs' older rule)

**Read in source:** root `package.json` runs `check run --tier loop`: `turbo run check lint test prove` over every
package plus every law (`CheckTier.schema.ts`, `CheckLaws.command.ts`). No selection; the shared cache replays.

### `beep check affects <base> <subjects…>`

**Read in source:** `CheckAffects.command.ts`, `CheckAffects.schema.ts`. Same graph walk and always-run list as the
profile, for named workspaces. **Read in a doc:** `goals/repository-acceptance/PLAN.md` says `two-reviewers`
moved to `check profile` on 2026-11-30; no workflow calls `check affects` now (`rg` over `.github/`).

### The pre-push hook, `beep ci preflight` and `beep pr ready`

**Read in source:** `lefthook.yml` runs `.lefthook/pre-push/publication` (the CLI with `BEEP_GIT_PRE_PUSH=1`, which
becomes `ci pre-push`); `Ci/PrePush.task.ts` fetches `main`, clones into a lease folder, builds the merge of the
pushed head with it (`git merge-tree`), installs, and runs the plan of `Ci/PrePushPlan.task.ts`. The plan asks
`check profile` for all ten jobs on that merge and runs, as local steps:

| Always | When `rest` is code | When the job's profile says run |
| --- | --- | --- |
| both law shards (`check laws --shard documentation`, `--shard root`) | the two package halves as CI has them, the static reference; the catalog web check whether or not `web` runs | slow halves and the data grid; the five browser journeys; prove; verify (`PROPERTY_RUNS=short`); fold and mutants; reason; the fallow audit; the preview's production build and a Wrangler dry run |

Then "remaining workstation check tasks": the loop tier's `check`, `lint`, `test` and `prove` that no CI step above
covered. For a documents-only push that is `turbo run check lint test prove` over every package, which CI does not
run for the same change. `beep ci preflight <ref>` runs the same plan without pushing; `beep pr ready` runs it and
marks the draft ready only on a pass (`Pr/PrPublication.task.ts`). The hook's turbo steps read the workstation's
shared cache through links and never write it (`prepareStepCache`).

### `beep push` and `beep pr merge`

**Read in source:** `beep push` is `git push` of the current feature branch, so it runs the hook unless
`--no-verify` (`Pr/Push.command.ts`, `Push.rules.ts`); `docs/publication.md` says to use `--no-verify` "when hosted CI
is the authorized check". `beep pr merge` selects nothing: it refuses on a red `main` (unless the body says
`Mends main:`), on a red or running job of the pull request's own run, and on a moved head, and otherwise enqueues the
head (`Pr/PrMerge.rules.ts`, `mergeVerdict`). Every job counts, not only the two required ones. Since
`2026-12-04-check-footprint-the-merge-queue-checks-the-merge-not-the-workstation`, it no longer re-checks the merge
on the workstation where `main` has a queue.

## 2. The workflows

**Read in source**, all `runs-on: ubuntu-latest` (4 cores; **read in a doc**, `ci.yml` comments). The organisation is
on GitHub's Team plan (`gh api orgs/beep-effect`), whose limit of 60 concurrent jobs the check-footprint AUDIT names.
The repository is public, so Actions minutes cost no money; "billable" below means GitHub's rounding of each job up
to a whole minute, as a measure of runner time.

`ci.yml`, on `push` to `main` and `release/**`, `pull_request` and `merge_group`:

| Job (matrix) | Runs | Asks the profile | Skips its work when |
| --- | --- | --- | --- |
| `rest` ×2: CLI and catalog domain; all other packages but catalog-web | `beep check packages` = `turbo run check lint test build`; the other half also the docs static reference (Chromium) and a startup recording | `rest` | `documents=true` |
| `laws` ×2: root (10 wide); documentation (2 wide) | `beep check laws --shard …`; on a push, the ledger laws again against the last passing push | never | never |
| `web` | `turbo run check lint test --filter=@inventory/catalog-web` | `web` | `run=false` |
| `slow` ×2: app's slow tests half 1/2; everything else's `test:slow test:live` half 2/2 plus the data grid in Chrome | turbo, two workers | `slow` (both halves ask the same) | `run=false` |
| `two-reviewers` | five browser journeys on the local two-Worker stack; no turbo, so no replay | `two-reviewers` | `run=false` |
| `model` ×4: prove, verify, fold, mutants:sample | `turbo run <part> --concurrency=2`; verify with `PROPERTY_RUNS=short` on a pull request | `prove`, `verify`, `fold`, `fold` | `run=false` |
| `reason` | ROBOT reasoner, Java, `cache: false` | `reason` | `run=false` |
| `check` "Check, test and build" (required) | waits for `rest`, `laws`, `web`, `slow`, `two-reviewers`; red unless each is `success` | | never skipped |
| `proofs` "Proofs and search of the model" (required) | waits for `model` | | never skipped |

- **Only `pull_request` asks.** Every profile step has `if: github.event_name == 'pull_request'`, so a merge group and
  a push run every job in full. The file says so: "No step asks what a group changes, so every job runs in full."
- **`main` forces.** On a push to `main` every turbo step adds `--force` and writes the shared cache through the
  `turbo-cache-write` environment; every other run reads only.
- **Concurrency.** A pull request's new push cancels its run in progress; a merge group is keyed by its head commit's
  message, so a rebuild of one pull request's group cancels the older; a push to `main` has a group per run and is
  never cancelled by GitHub.
- **Caching.** The shared turbo cache is active: `TURBO_CACHE_API` (beep-effect's Worker) and `TURBO_CACHE_TEAM`
  (`inventory`) are set since 2026-12-03 (`gh variable list`). `actions/cache` keeps only the reasoner's jar.

The other workflows:

| Workflow | Trigger | Selection |
| --- | --- | --- |
| `deploy.yml` `preview` | each pull request push | asks `check profile preview`; skips the Alchemy plan and deploy on `run=false`. Staging and production run from `workflow_run` of CI on `main` and release branches |
| `fallow.yml` `audit` | each pull request push | asks `check profile fallow` (every code change); the badge on a push; mutation and similar-code nightly |
| `hold.yml` `Not held` | pull request and `merge_group` | reads labels; installs to do it |
| `proofs-nightly.yml` | 08:23 UTC daily | everything with `--force`; the slow mutant alone |
| `reference.yml` | CI completed on `main` | moves the reference point |
| `auth-integration.yml` | manual | trial stage |

Required checks (**measured**, `gh api …/rulesets/28105025`): the two gate names only; not strict (a branch need not
be up to date). The merge queue: `ALLGREEN`, `MERGE`, `max_entries_to_build` 5, `max_entries_to_merge` 5, 60-minute
response timeout.

## 3. Turbo and the root laws

**Read in source**, root `turbo.json`: `global.inputs` are `.bun-version`, `.tool-versions`, `bunfig.toml` and the
patches; `envMode` is strict. `check`, `lint`, `test` and `build` depend on `transit` and `encoded:write` and
`examples:write`; `transit` depends on `^transit` and `@inventory/patches#patches:installed`, so a package's hash
holds the source of everything it imports. `test:live` and `reason` are never cached. Everything else is cacheable.

The laws are tasks of `@beep/repo-cli` (`packages/tooling/tool/cli/turbo.json`). `check laws --shard root` runs them
in two turbo invocations side by side: the two longest (`promises:check`; `ledger-laws:check`, which runs the 46
ledger laws in one process one after another) and the rest. `--shard documentation` runs
`doc-ledgers:check`, which depends on `doc-findings` of 45 packages, each of which depends on every package's
`docs:model`. Of the law tasks in that `turbo.json`, by their declared inputs (**read in source**, a throwaway
reading of the file):

| Inputs | Cached | Never cached | Examples |
| --- | ---: | ---: | --- |
| None named: every file under the root | 0 | 15 | `words`, `scripts`, `private-paths`, `tracked-ignored`, `switch`, `ledger-laws` |
| Code and configuration only (no `.md` can match) | 21 | 37 | `boundaries`, `cycles`, `tags`, `identity`, `model-inputs`; never cached: `dual`, `unions`, `readonly`, `defaults` |
| Markdown or any file | 11 | 3 | `format`, `keys`, `conflict-markers`, `docs`, `imports`; never cached: `provenance`, `decision-pointers`, `module-folders` |

Never cached means the law reads something turbo cannot hash: a ledger compared with `main`, the git index, or (for
`promises:check`) installed types. That is the decision
`explorations/ideal-architecture/decisions/2026-12-03-preserve-the-existing-cache-exceptions.md`.

Which laws could, in principle, be scoped to changed files:

- **Per file by nature.** The AST laws, cached or ledgered: `dual`, `unions`, `readonly`, `collections`, `throw`,
  `try`, `imports`, `sort-imports`, `type-imports`, `words` and most of the 46 ledger laws. A ledger is a map from file
  path to a count (`packages/tooling/tool/cli/ledgers/*.json`, read), so a per-file check against `main`'s count for
  the changed files is possible. A documents-only change touches none of their inputs.
- **Whole repository by nature.** `boundaries` and `cycles` (the import graph), `lockfile`, `version-sync`,
  `config-sync`, `configs`, `tracked-ignored`, `private-paths`, `keys` (the key scan), `workflow-fingerprints`,
  `patches:prove`, `fallow-projects`. These can still replay from the cache when their inputs are unchanged.
- **Type-aware.** `promises:check` builds a program over installed types; scoping it needs a program anyway.

## 4. The goal packets and the decisions that bind a redesign

| Packet | Status (`bun run beep goals done <slug>`) | Built | Not built |
| --- | --- | --- | --- |
| `goals/change-classification` | complete | `check profile`, one always-run list and documents table, per-job skips in CI, preview and fallow follow the profile, `check replay` over history (20 named reds, none caused by the skip) | merge groups and pushes are not classified (non-goal) |
| `goals/ci-speed` | not complete: one box, `check:full` at every commit | jobs split, proofs in parallel, seeds pinned, strict env, median longest job 420 s target met | the cache acceptance moved to ci-cache |
| `goals/ci-cache` | not complete: two boxes | shared cache on the Worker, `main` writes, pull requests read, a change to one package replays the rest (#828: 129 of 136 in `rest`) | the 403 for another team not sent; "documents replay every cacheable task" read once (24 of 28, #826), local half not read |
| `goals/local-ci-parity` | complete | the hook checks the prospective merge with the CI selection, drafts with evidence | |
| `goals/check-footprint` | active, steps 8, 9, 11 doing, 13 todo, three pull requests open | recorder, budget, hook cleanup, the hook reads the shared cache, merge-group cancellation | the push targets (15 minutes; 5 for documents), the second baseline |
| `explorations/change-taxonomy` | four decisions answered 2026-12-04 | none in code | labels as computed marks, scope plus a kind trailer, a `beep` commit check |

**Binding decisions** (all `answered`; paths under `explorations/ideal-architecture/decisions/` unless named):

| Decision | What it binds | File |
| --- | --- | --- |
| Skip by kind of change; the profile only, no change atoms; relevance by the workspace graph, not `--affected` alone ("cannot skip a job before its runner, checkout and install are paid") | a redesign may not bring beep-effect's atom route without a new decision | `2026-11-29-change-classification-round-one-skip-by-kind-of-change-the.md` |
| Documents-only runs **every** root law and no package task; a document is markdown in three folders or the root; anything unknown is code; every job but `rest` may skip on code; `rest` always runs with turbo narrowing inside | the laws are not to be subset for documents | `…round-two-what-a-document-is-what-it.md` |
| Main always runs everything; a change to the rules (table, classifier source, workflows, every manifest) runs everything; preview and fallow follow; replay over history before enforcing | | `…round-three-main-a-change-to-the-rules.md` |
| Each job asks for itself, after its install, and ends `success`; the gates never learn `skipped`; unreadable runs everything, a crash is red; `check:changed` before a commit and `check` before a push stay | a first classify job was rejected | `…round-four-where-the-profile-is-asked.md` |
| A documents-only run ends in under 3 minutes (was 2 min 12 s); skipping laws a document cannot fail was rejected | | `2026-11-29-change-classification-a-documents-only-run-ends-in-under-3-minutes.md` |
| Main's push forces the check's tasks; only `main`'s push and the workstation write the cache; pull requests read; `main`'s runs are not cancelled | | `explorations/ideal-architecture/DECISIONS.md`, "CI speed" entries; `goals/ci-speed/SPEC.md` |
| The uncached laws stay uncached when their inputs are unchanged, except `promises:check` (reopened) and the process the ledger laws run in | | `2026-12-03-preserve-the-existing-cache-exceptions.md`, `2026-12-04-check-footprint-which-uncached-laws-are-reopened.md` |
| A merge queue keeps `main` green; pull requests merge through the gate; the queue, not the workstation, checks the merge | | `2026-11-30-a-merge-queue-keeps-main-green.md`, `2026-11-30-pull-requests-merge-through-a-check-at-merge.md`, `2026-12-04-check-footprint-the-merge-queue-checks-the-merge-not-the-workstation.md` |
| The queue builds five groups at once | | `2026-12-05-check-footprint-build-five-merge-groups-at-once.md` |
| The pre-push hook runs the PR-equivalent checks on the merge with fresh `main`; keeps the workstation checks; reads the shared cache and writes nothing | | `2026-12-03-local-checks-before-pr-publication.md`, `2026-12-04-check-footprint-what-the-pre-push-hook-may-replay.md` |

Not decided by anyone: whether a merge group asks the profile (the queue arrived after the classification decisions,
which speak of pull requests and pushes only), whether the classifier's own folder or only its rule files are on the
always-run list (round three says "the classifier's source"; the code lists the whole `Check/` folder), and whether
the root `decisions/` and `.agents/` folders are documents.

## 5. Measured on CI

### The samples

- **Green pull-request runs:** the 60 latest `ci.yml` runs on `pull_request` with conclusion `success`, created
  2026-12-05 09:19 to 16:42 UTC, 44 pull requests. Most fall while the merge queue was busy.
- **Red pull-request runs:** the 60 latest with conclusion `failure`, 12:45 to 16:29 UTC. Every one failed on a root
  law that was red on `main` too (`main` at `f2888a7f0` failed; 59 of 60 had "The root laws" red), and the queue was
  idle, so runners were free. Their timings show the same work without the queue's wait.
- **Merge groups:** the 20 latest `merge_group` runs that finished (19 green, 1 red), 10:13 to 12:45 UTC.
- **Cancelled pull-request runs:** the 100 latest, 13:18 to 16:34 UTC.

End to end is run creation to the later of the two required gates finishing. "Work" is the first job's start to the
same point. "Longest job" is the definition the owner chose for ci-speed's 420 s box. A job "ran" when its work step
was not `skipped`. Cache counts are the sums of turbo's `Cached: N cached, M total` lines in each job's log.

### Time to certainty and cost by class

A pull request is classed from its final file list (`gh api …/pulls/<n>/files`), so a run on an earlier head may
have seen fewer files. Order: anything on the always-run list or outside every workspace is root config; then app;
then tooling only; then one package; documents are markdown outside `packages/` and `apps/`.

Green runs (**measured**):

| Class | Runs | End to end, median / p90 (min) | Work, median (min) | Longest job, median (min) | Billable job-min, median / sum | Replayed |
| --- | ---: | --- | ---: | ---: | --- | ---: |
| documents | 3 | 38.3 / 67.0 | 24.9 | 6.9 | 55 / 133 | 52% |
| tooling | 12 | 40.4 / 84.7 | 24.9 | 8.8 | 49 / 579 | 40% |
| one package | 24 | 39.6 / 81.3 | 22.1 | 7.3 | 48.5 / 1,214 | 54% |
| several packages | 1 | 35.9 | 19.7 | 9.1 | 51 / 51 | 66% |
| app | 3 | 34.2 / 36.7 | 25.3 | 8.2 | 45 / 134 | 56% |
| root config | 17 | 44.3 / 83.0 | 26.2 | 8.5 | 63 / 1,059 | 35% |
| all | 60 | 39.6 / 82.4 | 23.8 | 8.2 | 51.5 / 3,170 | 46% |

The median job waited 13.4 minutes for a runner; the first job of a run waited 6.9. In the red sample, with the
queue idle, the same work took 10.6 minutes end to end at the median (p90 82.3, the tail being the first runs after
the queue drained), its longest job 9.8, and the median wait was 0. So with free runners a run is its longest job,
about 8 to 10 minutes; with the queue busy it is four times that.

The same runs by what CI's own classifier said (`rest`'s profile line in each log), both samples together where
the green sample is thin:

| Profile | Runs | End to end, median (min) | Longest job, median (min) | Billable job-min, median |
| --- | ---: | ---: | ---: | ---: |
| `Code` (green) | 37 | 39.4 | 8.2 | 48 |
| `Rules` (green) | 19 | 35.5 to 76.9 | 8.4 to 8.6 | 63 to 74.5 |
| `Unknown` (both) | 11 | 10.6 | 9.5 | 63 |
| `Documents` (both) | 7 | 9.3 | 8.2 | 25 |

Of the 120 pull-request runs, 58 ran everything because of the always-run list or an unknown path: `bun.lock` 12,
`packages/tooling/tool/cli/src/commands/Check/` 13, a `package.json` 11, `.github/workflows/` 9, `turbo.json` 1,
`packages/patches/` 1; and unknown paths under `.agents/` 7 and the root `decisions/` 4. In the green sample alone it
was 22 of 60, 11 of them for the `Check/` folder.

### Which jobs ran, by class

Green runs, job ran / runs (**measured**):

| Class | rest ×2 | laws ×2 | web | slow ×2 | two-reviewers | prove | verify | fold | mutants | reason |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| documents | 2/3 | 3/3 | 2/3 | 2/3 | 2/3 | 2/3 | 2/3 | 2/3 | 2/3 | 2/3 |
| tooling | 12/12 | 12/12 | 6/12 | 12/12 | 6/12 | 6/12 | 6/12 | 6/12 | 6/12 | 6/12 |
| one package | 24/24 | 24/24 | 23/24 | 24/24 | 24/24 | 9/24 | 9/24 | 23/24 | 23/24 | 0/24 |
| app | 3/3 | 3/3 | 0/3 | 3/3 | 3/3 | 0/3 | 0/3 | 0/3 | 0/3 | 0/3 |
| root config | 17/17 | 17/17 | 17/17 | 17/17 | 17/17 | 17/17 | 17/17 | 17/17 | 17/17 | 17/17 |
| merge groups | 20/20 | 20/20 | 20/20 | 20/20 | 20/20 | 20/20 | 20/20 | 20/20 | 20/20 | 20/20 |

The two "documents" runs that ran everything touched `.agents/` or `decisions/`. Of the six tooling runs that ran
web and the proofs, three had a `Check/` file in the run's own diff, and three changed a CLI file that the root's
`encoded:write` names as an input; such an `Every` read reaches every job, so `prove` ran too and replayed in half a
second, though `prove` does not depend on `encoded:write`.

A skipped job still took a runner for about 30 seconds (median 0.47 to 0.68 minutes): checkout of the whole history,
setup, install and the profile.

Per job when it ran, green pull-request runs and merge groups (**measured**, minutes):

| Job | PR median | PR p90 | PR max | Group median | Replayed on PR `Code` runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| laws, root | 7.5 | 9.4 | 12.9 | 8.3 | 254 of 1,702 (15%) |
| rest, CLI and catalog domain | 5.7 | 8.2 | 9.1 | 7.8 | 270 of 407 (66%) |
| slow 2/2 and the grid | 5.4 | 6.6 | 7.9 | 6.3 | 185 of 333 (56%) |
| verify | 5.3 | 6.2 | 6.4 | 6.1 | 12 of 36 |
| laws, documentation | 5.0 | 6.1 | 6.5 | 5.8 | 270 of 5,007 (5%) |
| fold | 4.6 | 6.8 | 7.3 | 4.8 | 3 of 54 (6%) |
| slow 1/2, the app | 4.4 | 5.7 | 5.9 | 4.3 | 8 of 74 (11%) |
| mutants sample | 4.4 | 6.2 | 6.7 | 4.9 | 135 of 216 |
| rest, all other packages | 3.1 | 6.9 | 10.6 | 4.8 | 6,969 of 7,792 (89%) |
| two-reviewers | 1.9 | 2.1 | 5.6 | 2.0 | no turbo |
| web | 1.6 | 2.1 | 2.2 | 1.7 | 41 of 162 |
| reason | 1.2 | 1.3 | 1.4 | 1.2 | never cached |
| prove | 0.6 | 1.5 | 1.8 | 1.3 | 18 of 36 |

The slowest five, by median when they run: the root laws (7.5), `rest`'s CLI half (5.7), the second slow half (5.4),
verify (5.3) and the documentation laws (5.0). The two law jobs are the only ones that run on every pull request.

Inside a documents-only run (#1251, run 47504003614, turbo's own summaries, **measured**): the root shard's main
group ran 43 tasks in 197 s with **0** replayed, though 21 of the cached laws read no markdown; the other group ran
`ledger-laws:check` for 382 s and `promises:check` for 316 s, side by side. The documentation shard ran 135 tasks in
109 s and replayed 88. Why the cacheable laws miss is inferred, not shown: their inputs are root-wide code globs, so
any merge to `main` changes their hash, `main` merged about every five minutes that day, and `main`'s push writes the
cache only when its run reaches the task, 25 to 35 minutes after the merge (check-footprint AUDIT).

### The merge queue against the pull request

| | Pull request (green, median) | Merge group (median) |
| --- | ---: | ---: |
| Billable job-minutes | 51.5 | 67 |
| Jobs doing work | 13 of 13 on `Rules`, fewer on `Code` | 13 of 13, always |
| Replayed | 46% | 28.5% |
| End to end | 39.6 | 33.1 (p90 51.6) |
| First job's wait | 6.9 | 6.8 |

The group checks the pull request merged with the groups ahead of it, which the pull request's run did not see, so it
is not a pure repeat. But it repeats every job the profile had skipped, replays less, and the push to `main` that
follows runs every job again with `--force` on the same tree (the check-footprint AUDIT: 65.7 runner-minutes, on a
commit its group had passed in 7 of 7). On 2026-12-05: 117 groups green, 4 red, 53 cancelled as rebuilt; 96 pushes to
`main` green, 33 red, 29 cancelled (`gh run list --event merge_group`, `--branch main --event push`).

### What a day cost

On 2026-12-05 until about 16:45 UTC (**measured** counts, **estimated** minutes from the sample means):

| Runs | Count | Job-minutes each (sample) | Job-minutes |
| --- | ---: | ---: | ---: |
| Pull request, cancelled by a newer push | 625 | 38.3 (100 runs) | about 23,900 |
| Pull request, completed | 367 | about 49 (44.6 green, 53.6 red) | about 18,000 |
| Merge group, completed | 121 | 58.6 (20 runs) | about 7,100 |
| Push to `main`, completed | 129 | 65.7 (AUDIT) | about 8,500 |
| Total | | | about 57,500 |

The plan's 60 concurrent jobs give about 60,300 job-minutes in those 16.75 hours, so the pool was close to full, which
is what the 13-minute median wait says. Cancelled runs alone were 57% of the pull-request compute: 5.1 pull-request
runs for each merged pull request, 3.2 of them thrown away. Not counted: cancelled groups and pushes, the preview,
fallow, hold and deploy workflows.

### The heuristic for "ran and could not have been affected"

Two readings, both **measured** on the samples above, both estimates of what a narrower rule would have skipped:

- The `Check/` folder: 13 runs ran everything only because a file there changed. The workspace graph (every
  `package.json`'s dependencies, walked to any depth) shows no tooling package in the closure of `web`,
  `two-reviewers`, the proofs or `reason`, so those jobs could not have been reached through the graph. They used
  236.7 job-minutes in those 13 runs, 18 a run. Since 2026-12-01, 138 commits touched that folder and 22 touched the
  profile's own files (`CheckProfile.*`, `CheckChange.task.ts`).
- The app's slow half: on 9 of 37 green `Code` runs it ran though no changed workspace is in `@inventory/app`'s
  closure (14.9 job-minutes); `slow`'s one profile covers both halves, and its subjects include `@beep/repo-cli` and
  `@beep/app-map`, so every CLI change runs the app's slow tests too.

## 6. Local: what a push and `check:changed` cost

All **read in a doc** (`goals/check-footprint/PLAN.md` baseline, label `baseline-20261205-node22`, and AUDIT):

| Case | Wall, median | CPU | Memory | Runs |
| --- | --- | ---: | --- | ---: |
| `check:changed`, one file in a package nothing depends on | 2m 36s (2m 34s to 3m 52s) | 1,281 s | 9.4 GiB | 10 |
| `bun run check`, warm | 1m 50s | 701 s | 6.4 GiB | 14 |
| A push of one Markdown file (hook) | 12m 9s (11m 35s to 12m 9s) | 2,542 s | 8.5 GiB | 3 |
| A push of a code change (hook) | not measured in the baseline; 28 to 33 min from nine clones of 2026-12-03, 665 to 692 tasks, 0 replayed | | | 9 |
| `check:changed` on eight Markdown files | 3m 50s, 459 tasks, 0 replayed | | | 1 |

What each runs (**read in source**):

| | Documents only | One package |
| --- | --- | --- |
| `check:changed` | every root law and the documentation chain; no package task | check and lint of the package and its dependents, its own tests and proofs, every root law |
| pre-push hook | both law shards, then `turbo run check lint test prove` over every package (the "remaining" loop tasks) | both law shards; both package halves and the static reference; the catalog web check; every job the profile selects, slow tests and browser journeys included; fallow; the preview build and dry run |
| CI | both law jobs; eleven jobs that start and skip | both law jobs, `rest`, and the jobs the profile selects |

So the same work runs up to three times before a change lands (`check:changed`, the hook, CI), and twice more after
(the group, the push to `main`). The hook replayed nothing until check-footprint step 7 (doing) gave it the shared
cache. `docs/publication.md` allows `--no-verify` where hosted CI is the authorized check.

## 7. The gaps, by size

Sizes are job-minutes a day at 2026-12-05's volume unless marked; each is an estimate from the samples above.

**Waste** (no recorded decision asks for it):

1. **Runs cancelled by a newer push: about 23,900 job-minutes a day, 57% of pull-request compute.** 625 of 994 runs
   started, took a median of 35 and a mean of 38 job-minutes, and were thrown away. Selection cannot fix this; when a
   run starts and what it starts with can. Every job installs before it asks anything, so even a run cancelled after
   one minute has paid 13 runners.
2. **Merge groups ask nothing: about 2,300 job-minutes a day.** A group bills 67 against 48 for a pull request's
   `Code` run; 121 groups. The group's diff against its first parent (the group ahead, or `main`) is as readable as a
   pull request's; no decision says groups run everything, and the `ci.yml` comment only states it. Each group also
   waits a median 6.8 minutes for its first runner, and five groups of 15 jobs are 75 jobs against a pool of 60.
3. **The documentation shard on every code change: about 5 minutes on every run, 5% replayed.** `doc-findings` of
   every package depends on every package's `docs:model` (the links law reads them all), so one changed package
   re-runs 45 packages' findings. The shard takes 5.0 minutes on a code run and 2.4 on the documents-only run that
   replayed 88 of 135, so about 3 job-minutes a run; over 367 completed and 121 group runs about 1,500 a day.
   check-footprint step 8 is changing the chain, not this edge.
4. **The classifier's whole folder is on the always-run list: about 18 job-minutes a run it touches.** 13 of 120 runs;
   the decision names "the classifier's source", and 22 of 138 commits to the folder touched it. At the day's rate
   (about one run in nine), about 700 job-minutes a day, and those runs also skip nothing on the queue.
5. **The root `decisions/` and `.agents/` are unknown paths: about 38 job-minutes a run.** 11 of 120 runs ran
   everything (median 63 billable) where a documents run bills 25. `CLAUDE.md` requires product decisions there (191
   files). The only task that reads them, `decision-pointers:check`, is a root law and runs anyway. About 450
   job-minutes a day; no time to certainty, since the root laws set the critical path either way.
6. **The app's slow half on changes that cannot reach the app: about 1.7 job-minutes a run it touches.** 9 of 37 code
   runs. One profile per half would skip it; a small saving.
7. **The browser journeys never replay.** `two-reviewers` has no turbo task and no inputs, so 1.9 minutes on 53 of 60
   green runs, about 2 job-minutes each, whatever changed inside its ten workspaces.
8. **An input every workspace's task reads reaches every job.** A file the root's `encoded:write` names (CLI files such
   as `Laws/Boundaries.check.ts`) is an `Every` read, and `changeProfile` lets it reach every job, `prove`, `verify`
   and `reason` included, though their tasks do not depend on `encoded:write`. The work then replays in seconds; the
   cost is a runner, setup and install for each such job, about a minute each.

**Deliberate**, each a recorded decision a redesign would have to reopen:

9. **The push to `main` re-runs everything with `--force`: about 8,500 job-minutes a day.** Decided (ci-speed's "CI
   speed" entries; change-classification round three) so that `main` writes the cache from CI and a wrong skip turns
   `main` red within one run. Since the queue exists, the group has already run every job on that exact tree; the
   push's remaining value is the cache write and the release branches.
10. **The root laws on documents: 7 to 9 minutes, the whole critical path of a documents-only run.** Round two chose
   every root law for documents, and the under-3-minutes decision rejected skipping the laws a document cannot fail.
   That decision's target is now missed by three times: 6.1 to 11.7 minutes over seven documents-only runs, against
   2 min 12 s when it was made. Of the root shard's tasks, 37 never-cached and 21 cached laws read no markdown;
   `ledger-laws:check` (382 s) and `promises:check` (316 s) alone set the floor. Ledgers are per file, so a documents
   change provably leaves those counts as they are.
11. **The root laws on code: 7.5 minutes and 15% replayed on every pull request.** Root-wide inputs plus about 130
    merges a day mean the cacheable laws rarely find their hash, and the ledger laws are never cached by decision.
    Per-file scoping of the AST and ledger laws has no decision for or against; the caching exceptions do.
12. **Every manifest, `bun.lock` and every workflow run everything.** 33 of 120 runs. Round three put every manifest on
    the list so a pull request cannot loosen its own graph; `bun.lock` is an install input. A manifest change could be
    read as a change to its own workspace on the head's graph, but that is what round three turned down.
13. **Each job installs before it asks.** A skipped job costs about 30 seconds of a runner and a whole minute billed:
    eleven per documents run, 131 in the 60 green runs. Round four chose this over a first classify job; under a full
    pool the cost is the wait for a runner, not the 30 seconds.
14. **`rest` always runs on code.** Round two: "`rest` always runs, with turbo narrowing inside it." Its other half
    replays 89% and still takes 3.1 minutes, most of it setup and fetching what it replays.
15. **The hook runs the whole loop tier on a documents push** (12 minutes on the workstation), where CI runs only the
    laws. The publication decisions ask the hook to keep the workstation checks; the extra tasks are those, not CI's.
16. **Five merge groups at once.** Chosen on 2026-12-05 over two; it raises throughput and fills the pool.

## How to count again

The aggregation was a throwaway reading in a scratch folder, not committed. The data comes from these calls, all on
`beep-effect/inventory-import`:

```sh
# runs: pull requests (success, failure, cancelled), merge groups, pushes to main
gh run list -R beep-effect/inventory-import --workflow ci.yml --event pull_request --status completed -L 700 \
  --json databaseId,conclusion,createdAt,headBranch
gh run list -R beep-effect/inventory-import --workflow ci.yml --event merge_group -L 300 --json conclusion,createdAt
gh run list -R beep-effect/inventory-import --workflow ci.yml --branch main --event push -L 300 --json conclusion,createdAt
# jobs of one run: created_at, started_at, completed_at, conclusion, and each step's conclusion ("skipped")
gh api "repos/beep-effect/inventory-import/actions/runs/<run>/jobs?per_page=100"
# a run's pull request (empty for some runs: then gh pr list --head <branch> --state all)
gh api repos/beep-effect/inventory-import/actions/runs/<run> --jq '.pull_requests[].number'
# the files of a pull request, for its class
gh api --paginate "repos/beep-effect/inventory-import/pulls/<n>/files?per_page=100" --jq '.[].filename'
# what the profile said and what turbo replayed, from one job's log
gh api --allow-escape-sequences repos/beep-effect/inventory-import/actions/jobs/<job>/logs \
  | grep -aE 'check:profile|Cached: '
# turbo's per-task times of one run's law jobs
gh run download <run> -R beep-effect/inventory-import -n turbo-runs-laws -n turbo-runs-documentation
# merged pull requests and the plan's settings
gh pr list -R beep-effect/inventory-import --state merged --search "merged:2026-12-05" -L 300 --json number --jq length
gh api repos/beep-effect/inventory-import/rulesets/28105025 --jq '.rules[]'
```

Billable minutes are each job's `completed_at - started_at` rounded up to a minute; the two gate jobs and the
`Fallow` check run that the jobs API lists beside them are excluded from the per-job tables and included in the run
totals only where they are jobs of `ci.yml` (the gates are). Wait is `started_at - created_at` of each job.

## Not measured

- The preview deploy, the fallow audit and the hold job: their runs were not read.
- Cancelled merge groups and cancelled pushes to `main`: counted, not timed.
- A day other than 2026-12-05. That day had the queue at five, a red `main` from about 12:45 UTC, and the highest
  merge rate the repository has had; a quieter day would show less waiting and fewer cancellations.
- Each run's own diff. Classes come from each pull request's final file list; the profile lines from the logs are
  each run's own and were used where they disagree.
- Whether the cacheable root laws miss for the reason given. It is inferred from their inputs and the merge rate, not
  shown with `turbo run --dry=json` against `main`'s hashes.
- Anything on the workstation: the local numbers are check-footprint's, not new.
