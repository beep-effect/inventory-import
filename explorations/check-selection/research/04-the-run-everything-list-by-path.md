---
type: Research
title: "The run-everything list, path by path: what each of the four narrowings needs"
description: "For check-selection step 4: today's always-run rules quoted with their lines, what a manifest, bun.lock, the classifier's folder and the two document folders do now, the last 300 merged pull requests counted by path, five lockfile merges worked by workspace, the plan's rule files, the readers of decisions/ and .agents/, and what beep check replay must gain before any of the four reads 0."
---

# The run-everything list, path by path

Read at `origin/main` `7b8329955` (2026-12-05 13:48 -0600) in a worktree off it. History is the last 300 merged pull
requests on `main`'s first-parent line, #1008 (2026-12-03 18:20 -0600) to #1360. ci-plan's unmerged
`origin/ci-plan/plan-table` (`d8c6f2256`) was read with `git show`. Each claim is marked as **measured** (counted
from git with the command under "How to count again"), **read in source** (code or configuration at that commit),
**estimated** (counted with a stated approximation) or **inferred** (reasoned, not shown). No check, test, law, turbo
run or type check was run. `beep check replay --help` and `beep check profile --help` could not run either: the
worktree has no install ("Cannot find module '@beep/identity/Identity'"), and the help text was read from
`Check.command.ts` instead.

## Summary

1. Today all four paths run every job: a manifest and `bun.lock` through `alwaysRun`, any file of `Check/` through
   its folder entry, and `decisions/*.md` and `.agents/**/*.md` as unknown paths (A).
2. Of 300 merges, 79 hit the always-run list. The four rules would take about 43 of them off "run everything"; 70
   still run it, mostly for `.github/`, `scratchpad/`, `.fallowrc.jsonc`, the root manifest and `.agents/` files that
   are not markdown (B, **estimated**).
3. `bun.lock` never changed alone: 0 of 33. 17 of the 33 also changed the root `package.json`, which stays on the
   list. The lockfile rule frees a run only when the manifest rule does too.
4. A removed edge cannot hide a dependant: the removal is in the dependant's own manifest, which the manifest rule
   already counts as changed. What the union adds is placement: files of a deleted or moved workspace, and scripts
   the branch removed (B, **inferred**).
5. Reading `bun.lock` per workspace is computable from the lock alone, with one exception: a change that reaches the
   root workspace `""` reaches the tools every task runs, so it runs everything. A partial parser exists already
   (`BunLock` in `Patches/PatchesRead.task.ts`) (C).
6. The classifier's rules live in three files of `Check/` and five outside it that no rule names today
   (`Turbo.schema.ts`, `Repo.service.ts`, `Repo.schema.ts`, `Laws/ModelInputs.check.ts`, `Text.schema.ts`). A change
   to those five runs only `rest` and `fallow` now, since nothing depends on `@beep/repo-cli` (D).
7. Nothing under `decisions/` is read by a package task. Under `.agents/`, `@beep/repo-cli`'s `test` reads both
   generated idiom indexes but names only one as an input. That gap must close before `.agents/**/*.md` counts as a
   document (E).
8. `check replay` replays the code it runs from, so a proposed rule can be replayed from the branch that holds it.
   It still needs per-commit manifests and locks, and a window: today it would make about 6,423 GitHub requests,
   more than the 5,000-an-hour limit (F).

## A. Today's rules, exactly

**Read in source**, `packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts`:

```ts
// CheckProfile.schema.ts:174-187
export const alwaysRun: ReadonlyArray<AlwaysRunPath> = [
  file("package.json", "Install"),
  file("bun.lock", "Install"),
  file("tsconfig.base.json", "Install"),
  file("turbo.json", "Install"),
  file(".bun-version", "Install"),
  file(".tool-versions", "Install"),
  file("bunfig.toml", "Install"),
  folder("vendor/", "Install"),
  folder("packages/patches/", "Install"),
  AlwaysRunPath.cases.Named.make({ name: "package.json", kind: "Rules" }),
  folder(".github/workflows/", "Rules"),
  folder("packages/tooling/tool/cli/src/commands/Check/", "Rules")
]
```

Matching is by exact path (`File`), prefix (`Folder`) or base name (`Named`) (`holds`, lines 192-197). The documents
table is `{ folders: ["docs/", "goals/", "explorations/"], extensions: [".md"] }` (lines 278-281). `isDocumentIn`
counts a path as a document when it ends in `.md` and either has no `/` or starts with a listed folder (lines
288-292). `installChanged` is true for any changed path that holds an `Install` entry (lines 233-236). Only
`check:changed` and `check affects` read it.

`changeProfile` (lines 907-990) works in this order:

1. No changed file: `Unreadable`, run (915-920).
2. The first changed path on the always-run list: `Rules`, run, with the entry's kind (921-930). This comes before
   any placing, so a single listed path decides the change.
3. Every path is placed (`place`, 881-894). Task reads come first (`taskReads`, glob by glob). Then the owner, the
   workspace whose folder is the longest prefix (`ownerOf`, 843-851). A path with either is `Code`. Otherwise it is
   `Document` by the table, or `Unknown`.
4. Any `Unknown`: run (932-938).
5. All `Document`: `rest` runs the root laws only and every other job skips (942-945).
6. `Code`: `RootLaws` and `EveryCodeChange` jobs run (948-953). A `Reaches` job runs when a placed path is read by an
   `Every` task or touches a workspace in `reachedFrom(subjects)`: the subjects and all their dependencies, at any
   depth (858-871, 962-989). Subjects are the named workspaces plus every workspace that has one of the job's
   scripts.

The facts come from the working tree of the commit CI checked out (`CheckProfile.command.ts:155-195`). `workspacePackages`
(`CheckChange.task.ts:44-64`) reads `repo.workspaces`, which walks `apps/` and `packages/` to depth 4. It takes every
folder holding a `package.json` and skips `node_modules` and dot folders (`Repo.service.ts:505-535`); it does not read
the root's `workspaces` globs. Each workspace contributes its name, its folder, its script names and
`Manifest.dependencyNames`: the keys of `dependencies`, `devDependencies` and `peerDependencies`. It does not read
`optionalDependencies` (`Repo.schema.ts:270-271`), and no manifest has any (**measured**). `taskReadsOf`
(`CheckProfile.command.ts:107-148`) turns every `$TURBO_ROOT$/…` input into a `TaskRead`. It drops the root's own laws
(`//#…`, lines 120-123) and `@beep/repo-cli`'s laws (`lawsOf`, the keys of its `turbo.json` that the root does not
define, lines 133-140), because those run on every change. Only the head's side is read. Nothing reads the base
commit's manifests, `turbo.json` files or `bun.lock`. CI runs the classifier from the pull request's own checkout
(`ci.yml:97-103`, `bun run --silent beep check profile rest "$BASE"` with `BASE: HEAD^1`).

Each path the task names, as `changeProfile` decides it today:

| Path | Step that decides | Result |
| --- | --- | --- |
| `packages/review/package.json` (any non-root manifest) | 2, `Named` `package.json`, `Rules` (line 184) | every job: "a skip is decided by a package.json" |
| `package.json` (root) | 2, `File`, `Install` (line 175; it is found before the `Named` entry) | every job: "every install reads package.json" |
| `bun.lock` | 2, `File`, `Install` (line 176) | every job |
| `packages/tooling/tool/cli/src/commands/Check/<any>` | 2, `Folder`, `Rules` (line 186) | every job, a test file of the folder or `CheckReplay.schema.ts` alike |
| `decisions/x.md` | 4: no entry, no owner, no task read (`docs:check` and `decision-pointers:check` read `decisions/` but are `@beep/repo-cli` laws, so they are dropped), and `isDocument` is false because `decisions/` is no listed folder | `Unknown`, every job |
| `.agents/**/*.md` | 4, the same way | `Unknown`, every job |
| `.agents/skills/schema-first-development/references/schema-index/*.md` | 3: `@beep/repo-cli#test` names it (`packages/tooling/tool/cli/turbo.json:1189`) | `Code` touching `@beep/repo-cli`: `rest` and `fallow` run |

The test file holds the unknown case for `.agents/tsconfig.json` and `.agents/skills/a/tool.ts`
(`test/CheckProfile.test.ts:207-223`). It holds `bun.lock` and a non-root manifest as `Rules`/`Install` (lines 70-71
and 197-201). It has no case for `decisions/` and none for `.agents/**/*.md`.

**ci-plan's branch.** On `origin/ci-plan/plan-table` (read, unmerged), `CiPartition.schema.ts` defines `Partition`
with `reach: PartitionReach`, which is `Every` (the root laws) or `Profiled { job }`. `CiPlan.rules.ts`'s `planFor`
allocates a `Profiled` partition by `profileOfRead(job)(change)`, the same `changeProfile`. Every non-pull-request
event allocates everything. `CheckProfile.schema.ts` gains `ChangeRead`, whose `Read` case holds one `packages` list,
one `taskReads` and the `changedFiles` (diff lines 1021-1121). The table is `Check/CiPartitions.data.ts`, inside the
folder on the list; the law over it is `Laws/CiPartitions.check.ts`, task `ci-partitions:check`, which reads every
`package.json` and the CLI's `src/**`. Step 4 adds to `ChangeRead`; it makes no second change record.

## B. Manifests

### What in a `package.json` changes another workspace's checks

| Field | What it changes | Read by the profile? | Reaches beyond its own workspace? |
| --- | --- | --- | --- |
| `dependencies`, `devDependencies`, `peerDependencies` | graph edges; what is installed | yes, names only, head only | an added edge is in the head graph. A removed edge is in the remover's own manifest, which counts as that workspace's change (**inferred**, below) |
| `optionalDependencies` | edges | no | none in the repository today (**measured**) |
| `scripts` | what turbo runs there; which `Reaches` jobs have it as a subject | names only, head only | a removed `prove` drops the workspace from `prove`'s subjects on the head graph |
| `exports`, `imports`, `main`, `types` | what dependants resolve | no (`Manifest` decodes `exports` and `imports` for other rules) | dependants: a job whose subject depends on the workspace reaches it anyway, since `reachedFrom` walks subject to dependency |
| `name` | every edge to it | yes | its dependants' manifests change with it, or the install fails |
| `beep` block | the repository's own rules (`BeepBlock`) | no | **inferred**: read by laws, and laws always run |
| root `workspaces` | which folders bun and turbo treat as workspaces | no: the profile walks folders | everything (**inferred**) |
| root `catalog`, `overrides`, `patchedDependencies`, `trustedDependencies` | what every workspace installs | no | the lock records each (C). `trustedDependencies` also changes which install scripts run |
| root `engines`, `packageManager` | Node and bun for everything | no | everything; the lock cannot say (**inferred**) |
| root `scripts` | `bun run beep` is how CI calls the classifier and every partition | no | everything (**inferred**) |
| a package `turbo.json` (12 files, not manifests) | its tasks' `inputs`, `dependsOn`, `cache` | inputs from the root, yes, head only | owned by its workspace, so a change is that workspace's change; not on the list |

**The root `package.json` is a rule file, not a workspace's manifest.** It is no `ProfilePackage`: the walk covers only
`apps/` and `packages/`. It is on the list as `Install` (line 175). Over the 300 merges its changes were `catalog` 10
times, `patchedDependencies` 6, `overrides` 4, `devDependencies` 3, `scripts` 3 and `workspaces` once (**measured**,
counted per merge in which the field's JSON value differs). `scratchpad/package.json` also matches the `Named` entry
but is no workspace (root `workspaces` globs, read).

**Where a branch could hide a dependant (inferred).** A job runs when a changed path touches a workspace in
`deps*(subjects)`. To remove the edge A → B, a branch must edit A's manifest. Under the manifest rule that touches A,
and A is still in the reach of every job that reached B through it, since those jobs reach A first. So removing an
edge cannot hide anything that was reached through it. The head graph does lose in three cases:

1. **A deleted or moved workspace.** Its files are in no head workspace, so they are `Unknown` and run everything:
   safe, but it runs too much. #1018 (`af435945a`) deleted `packages/foundation/modeling/identity-next` and removed 35
   edges to it. It is the only merge of the 300 that removed a workspace edge (**measured**). Placing paths by `main`'s
   folders as well makes them that workspace's change.
2. **A removed script.** A branch that drops `prove` from W's manifest removes W from `prove`'s subjects on the head
   graph. W is touched but no longer a subject, so `prove` could skip. The union keeps W a subject. Running `prove`
   then does nothing for W, so this is about the rule's honesty more than its risk.
3. **A renamed workspace.** Its dependants are touched too, since their manifests change, but the old name is the
   one the union keeps.

**What the union needs that is missing.** Today the base side is not read at all. The union needs `main`'s workspace
list and manifests at the merge base: `git ls-tree -r --name-only <base> -- apps packages` filtered to `package.json`
at depth 4 or less, plus `git show <base>:<path>` for each. Packages are merged by name: folders and scripts are
unioned, and edges are unioned. `ChangeRead.Read` then holds the union in its one `packages`, or a second field if the
sentence should say which side an edge came from. That is a question below. Only the head's `turbo.json` inputs are
read, and the same self-cover argument applies to them: a package's `turbo.json` belongs to its workspace. The root
`turbo.json` stays on the list.

### Counts over the last 300 merged pull requests

**Measured**, `git diff --name-only <merge>^1 <merge>` for each of the 300 (commands below):

| What the merge changed | Merges |
| --- | ---: |
| a non-root `package.json` | 51 |
| the root `package.json` | 19 |
| `bun.lock` | 33 |
| `bun.lock` with no manifest | 0 |
| `bun.lock` as the only file | 0 |
| `bun.lock` with non-root manifests and not the root's | 16 |
| a non-root manifest with neither the lock nor the root manifest | 20 |
| a file under `commands/Check/` | 20 |
| a file under `commands/Check/` that holds rules (the three of D) | 5 |
| only `decisions/**/*.md` or `.agents/**/*.md` plus today's documents (and at least one of the two) | 7 |
| only today's documents | 48 |
| touched `decisions/` | 29 |
| touched `.agents/` | 21, 6 of them with a file that is not markdown |

The first always-run path that decided each of the 79 merges that hit the list: a non-root `package.json` 28,
`bun.lock` 17, `.github/workflows/` 16, `Check/` 13, `packages/patches/` 3, root `package.json` 2.

The fields of the non-root manifests that changed, counted per manifest file per merge: `scripts` 127,
`dependencies` 74, `exports` 32, `devDependencies` 23, a manifest added 6, removed 1, `beep` 2, `description` 1,
`version` 1.

The files of `Check/` that changed, by merge: `CheckRunner.task.ts` 7, `ProcessTable.schema.ts` 7,
`CheckHistory.schema.ts` 6, `HostBudget.service.ts` 6, `HostBudget.schema.ts` 5, `CheckLaws.command.ts` 5,
`CheckRecord.schema.ts` 5, `CheckAffects.schema.ts` 4, `CheckProfile.command.ts` 4, `CheckProfile.schema.ts` 4,
`ProcessTable.service.ts` 4, `CheckTier.schema.ts` 4, `Check.command.ts` 4, and 18 others at 3 or fewer;
`CheckChange.task.ts` 2.

**What the four rules would free (estimated).** I approximated "runs everything" from the file list alone. A path is
counted unknown when it is outside `apps/` and `packages/`, no document and on no list entry. This ignores
`Every`-task reads such as `vitest.shared.ts`, which count as unknown on both sides. With today's rules, 113 of 300
merges run everything. With the four (non-root manifests off the list, `bun.lock` by the lock, `Check/` reduced to the
three rule files, `decisions/` and `.agents/` markdown as documents), 43 leave and 70 stay. The first path that keeps
each of the 70: `.github/` 13, `scratchpad/` 11, `.fallowrc.jsonc` 10, root `package.json` 8, `.agents/` files that
are not markdown 6, `.claude/` 5, `packages/patches/` 5, `.syncpackrc.json` 3, `ledgers/` 2, root `turbo.json` 2,
others 5. None of the 16 lock merges without the root manifest reaches the root workspace (C). These are merges, not
runs. Report 02 counted runs (58 of 120). The PLAN's "about one run in four" is not contradicted by 43 of 300 merges
(14%), but it was not measured here either.

## C. `bun.lock` by workspace

### Its shape

**Read in source**, `bun.lock` at `7b8329955`, 3,411 lines of JSON with trailing commas, `"lockfileVersion": 2`,
`"configVersion": 0`:

- `workspaces`: 49 entries keyed by folder. `""` is the root (`name: "inventory-import"`), and each other key is a
  workspace's folder. Each holds `name`, `version` and its `dependencies`, `devDependencies` and `peerDependencies`
  maps, specifier by name: `"catalog:"`, `"workspace:*"` or a range, as written in the manifest.
- `trustedDependencies` (lines 1118-1121), `patchedDependencies` (1122-1130, `name@resolution` to the patch file),
  `overrides` (1131-1154) and `catalog` (1155-1225): copies of the root manifest's fields.
- `packages` (from 1226): 1,092 keys. The value is a tuple: `name@resolution`, a registry or tarball field, a metadata
  object (`dependencies`, `optionalDependencies`, `peerDependencies`, `optionalPeers`, `bin`, `bundled`), and the
  integrity hash. The 48 non-root workspaces have entries too (`"@beep/repo-cli": ["@beep/repo-cli@workspace:packages/tooling/tool/cli"]`).
  135 keys are nested, `parent/child`, for a copy that differs from the hoisted one, for example
  `"@alchemy.run/cloudflare-runtime/workerd"`. None is nested under a workspace name (**measured**).

### Computing "the workspaces whose resolved packages changed"

What I used for the worked cases below. It is a throwaway reading, not committed, given here as the rule a command
would hold (**inferred** as the design, **measured** as the results):

1. Parse both locks, `main`'s at the merge base and the head's.
2. `changed` = `packages` keys added, removed, or whose tuple differs (any item: resolution, metadata or integrity).
3. For each workspace in either lock, walk from its dependency maps. A name `d` asked by key `k` resolves to `k/d` if
   present, then to `d` under each shorter prefix of `k`, then to the top-level `d`, which is bun's nesting. Follow
   each package's own `dependencies`, `optionalDependencies` and `peerDependencies`, and stop at another workspace's
   entry, since the workspace graph carries that edge. A workspace is reached when its walk in either lock meets a
   key in `changed`.
4. Add every workspace whose `workspaces` entry was added, removed or changed. This is the same set the manifest rule
   gives, because each such entry mirrors a manifest edit.
5. A changed `patchedDependencies` entry reaches the workspaces whose walk meets the package key whose tuple begins
   with that `name@resolution`.
6. A changed `catalog` or `overrides` shows up as changed `packages` tuples or `workspaces` specifiers. A catalog
   range edited with no change in resolution installs the same packages, so it reaches nothing.
7. If the root workspace `""` is reached, run everything. Its `devDependencies` are the tools every task runs
   (`turbo`, `typescript`, `tsrs`, `oxlint`, `effect`, `fallow`, `traits`).
8. The workspace graph then widens the set to dependants, as `reachedFrom` already does.

**Peers inflate the walk (measured).** In #1015 and #1046 the root was reached through `traits` → `traits/drizzle-orm` →
`pg` and `@types/pg`, which are `optionalPeers` of `drizzle-orm`. If the walk skipped optional peers that no
workspace asks for directly, fewer workspaces would be reached. I did not compute how many (Questions).

### Five merges worked by hand

**Measured** with the reading above. "Total" is the workspaces in the head lock, the root included. "Today" is every
job in every case.

| Merge | Kind | Lock diff | Reached by the lock | With dependants | Other paths in the merge that still run everything |
| --- | --- | --- | --- | --- | --- |
| #1297 `248d44929` | one specifier: `apps/docs` `playwright-core` `"1.65.2"` to `"catalog:"` | 1 `workspaces` entry, 0 `packages` | 1 (`apps/docs`) of 49 | 1 | none. This one would leave "run everything" |
| #1033 `83444fa41` | a new workspace, `packages/agent-briefings/host` | 1 workspace added, 1 key added (its own entry) | 1 of 44 | 1 | root `package.json`, `.fallowrc.jsonc`, `.syncpackrc.json`, `tsconfig.json` |
| #1201 `ae686d464` | a patch: `patchedDependencies` gains `alchemy@vendor/alchemy/alchemy-480c28e.tgz` | the section only; 0 `packages` keys | 9 of 44 through the patched `alchemy` | 11 | root `package.json`, `packages/patches/`, `.agents/mcp_config.json` |
| #1046 `8e1fb7b0b` | a wide upgrade (Alchemy and dependencies) | `catalog`, `overrides` and `patchedDependencies` changed; 8 keys added, 16 removed, 59 changed, 26 of them nested | 17 of 44, the root among them, so everything | 20 | root `package.json`, `packages/patches/`, `vendor/` |
| #1018 `af435945a` | a workspace removed (`identity-next`) | 1 workspace removed, 36 entries changed, 1 key removed | 36 of 43 | 39 | `.fallowrc.jsonc`, `.oxfmtrc.json` and other root configuration |

Two more were read the same way. #1119 (`dba4866e7`, a dependency update: 8 added, 3 removed, 32 changed) reaches 9
workspaces, 11 with dependants, and not the root. #1015 (`64e850719`, `@better-auth/scim` and `embedded-postgres`:
26 keys added) reaches 14, the root among them through the optional peer above.

In practice the lockfile rule decides little alone. Of the seven merges, only #1297 has no other path on the list.
The rest also change the root manifest, `packages/patches/`, `vendor/` or an unknown root file. The rule pays off
when the root manifest's lock-reflected fields (`catalog`, `overrides`, `patchedDependencies`) also go by the lock.
That is a question below, since the decision names manifests in general.

### What already reads the lock

**Read in source.** `rg -n "bun.lock" packages/tooling` finds no parser of the whole file. What exists:

- `Patches/PatchesRead.task.ts:148-192`: `BunLock`, a schema of `packages` alone (`Record<string, [string, ...unknown[]]>`),
  decoded through `jsoncOf`, which reads trailing commas. `resolutionsOf(name)` lists the resolutions of one name. It
  is the natural place to grow a full `BunLock` schema (`workspaces`, `packages` with typed metadata,
  `patchedDependencies`, `overrides`, `catalog`, `trustedDependencies`).
- `Deps/DepsLockfile.task.ts`: `deps lockfile` regenerates the lock offline on a copy and compares the bytes. It does
  not parse.
- `VersionSync/VersionSync.task.ts:250` reads manifests' dependency blocks and `catalog`, not the lock.
- 40 law tasks name `$TURBO_ROOT$/bun.lock` as an input (`packages/tooling/tool/cli/turbo.json`), so a lock change
  already invalidates their cache. They are laws and run anyway.

### What the lock alone cannot decide (stays run-everything)

- `.bun-version`, the root's `packageManager` and `engines`, and `.tool-versions`: the installer and runtime.
- `bunfig.toml`: install settings.
- `.npmrc`: none tracked (**measured**), but one added should run everything.
- `packages/patches/**`: a patch's content changes with no lock line, and every task depends on
  `@inventory/patches#patches:installed` through `transit` (report 02, section 3).
- `vendor/**` tarballs under an unchanged name. Their integrity hash would change in the lock (step 2 catches it), but
  the list keeps `vendor/` as `Install` and that is not one of the four.
- `trustedDependencies`: which install scripts run. Mapping it to reached workspaces is possible, but running
  everything is simpler (**inferred**).
- `lockfileVersion` or `configVersion` changing, or a lock that does not parse: run everything, as `Unreadable`.
- A reach of the root workspace `""`.

## D. The plan's rule files

A rule file is a file whose change alters what a run selects. **Read in source** for the list and the list state.
What each should do is **inferred**.

| File | On the list today | Should |
| --- | --- | --- |
| `Check/CheckProfile.schema.ts` (`alwaysRun`, `documents`, `jobs`, `place`, `ownerOf`, `reachedFrom`, `changeProfile`; on ci-plan also `ChangeRead`, `profileOfRead`) | yes, by folder | run everything |
| `Check/CheckProfile.command.ts` (`taskReadsOf`, the laws dropped from task reads, `profileFacts`) | yes, by folder | run everything |
| `Check/CheckChange.task.ts` (`changedSince`, `workspacePackages`) | yes, by folder | run everything |
| `src/Turbo.schema.ts` (`TurboTask`, `TurboGlob.FromRoot`, `lawsOf`, `lawPackage`) | **no**: `@beep/repo-cli` code, so `rest` and `fallow` only | run everything |
| `src/Repo.service.ts` (`workspaces`: the walk, depth 4, dot folders skipped) | **no** | run everything |
| `src/Repo.schema.ts` (`Manifest`, `dependencyNames`) | **no** | run everything |
| `Laws/ModelInputs.check.ts` (`globFits`, which matches every task read) | **no** | run everything |
| `src/Text.schema.ts` (`readEntries`, `decodeJsonc`, `readLine`) | **no** | run everything, or covered as an import of the three above (Questions) |
| ci-plan: `Check/CiPartition.schema.ts`, `Check/CiPartitions.data.ts`, `Check/CiPlan.rules.ts`, `Ci/CiPlan.command.ts`, `Ci/CiPlan.task.ts` | the first three by folder; the `Ci/` pair **no** | run everything |
| ci-plan: `Laws/CiPartitions.check.ts` (the law over the table) | no | its own workspace. The table it judges runs everything on its own change, and `main`'s table passed `main`'s law |
| `.github/workflows/ci.yml`, `deploy.yml`, `fallow.yml` (the three that call `check profile`) | yes, by folder | run everything |
| `.github/workflows/auth-integration.yml`, `hold.yml`, `proofs-nightly.yml`, `reference.yml` | yes, by folder | keep the folder: a workflow belongs to no workspace, and `hold.yml` and the nightly gate merges |
| root `turbo.json` (global inputs, every task's `dependsOn`, the `Every` task reads) | yes, `Install` | run everything |
| the 12 package `turbo.json` files | no: each is its workspace's | its own workspace. A removed input is in the same file, so that workspace is touched (self-cover, as in B) |
| `packages/tooling/tool/cli/turbo.json` | no: `@beep/repo-cli`'s | its own workspace. It can turn a task into a law and so drop its reads, but its reads are all `@beep/repo-cli`'s, so nothing else is hidden |
| `.bun-version`, `.tool-versions`, `bunfig.toml`, `tsconfig.base.json` | yes, `Install` | run everything |
| root `package.json` | yes, `Install` | run everything, or by field (Questions) |
| the hook's fingerprints: `Ci/PrePushWorkflows.data.ts`, `Laws/WorkflowFingerprints.check.ts`, `Ci/PrePushPlan.task.ts` | no | its own workspace: they select the hook's local steps, not CI's (`workflow-fingerprints:check` is a law and runs anyway) |
| `Check/CheckChanged.*`, `Check/CheckAffects.*` (no workflow calls `check affects`: `rg` over `.github/`), `Check/CheckReplay.*` | yes, by folder | its own workspace: local selection, an unused command, the evidence tool |
| `Check/CheckLaws.command.ts` (`lawTasks`), `Check/CheckPackages.command.ts`, `Check/CheckTier.schema.ts` | yes, by folder | its own workspace. They say what a job runs, not which jobs run. A pull request runs its own version whether or not everything runs, so running everything does not protect against them |
| the other 16 files of `Check/` (recorder, budget, process table, history, summary, runner) | yes, by folder | its own workspace |

Rule logic outside `Check/` is a gap the folder entry never covered. Over the 300 merges, `Turbo.schema.ts` changed in
7 merges, 2 of them without touching `Check/` (**measured**). `Repo.service.ts` (5), `Repo.schema.ts` (3),
`ModelInputs.check.ts` (5), `Text.schema.ts` (4) and `internal/identity.ts` (1) changed only alongside `Check/`.
`CheckProfile.schema.ts` also imports `LiteralKit` from `@beep/schema`, a separate workspace: a change there reaches
`@beep/repo-cli` and so only `rest` and `fallow`. No workspace depends on `@beep/repo-cli` (**measured**,
`rg -l '"@beep/repo-cli"'` over manifests finds only its own), so no job other than those two can reach these files.

## E. Documents

**Read in source.** `isDocument` accepts a `.md` path at the root or under `docs/`, `goals/` or `explorations/`
(A). A path a task names is placed as code before the table is asked (`place`, lines 884-893). So a document that
some package task reads stays code, and that ordering is what makes widening the table safe.

**What is under the two folders (measured, `git ls-files`).** `decisions/`: 205 files, all `.md`. `.agents/`: 226
files under `skills/`, 16 under `traits/` (15 `.md` and a `.gitignore`), `mcp_config.json` and `tsconfig.json`. By
kind: 164 `.md`, 21 `.yaml`, 17 `.json`, 11 `.mjs`, 9 `LICENSE`, 4 `.css`, 3 `.sh`, 3 `.service`, 3 `.js`, 2 `.tsx`,
2 `.ts`, 2 `.png`, and one each of `.yml`, `.gitignore` and `.conf`. The skills with the most markdown:
`effect-first-development` 28, `schema-first-development` 14, `shadcn` 13, `design-taste-frontend` 13,
`ontology-foundational-auditor` 12.

**Laws that read them, which a documents run still runs** (the root shard and `doc-ledgers` never ask the profile):

- `docs:check` names `$TURBO_ROOT$/decisions/**` (`packages/tooling/tool/cli/turbo.json:385`). It runs
  `Decisions.check.ts` (the frontmatter and `options` rules) and `Freeze.check.ts`.
- `decision-pointers:check` names `$TURBO_ROOT$/**/decisions/*.md` and excludes `.agents/**` (lines 272-288).
- The 15 laws that name no inputs read everything, both folders included (report 02).
- Most AST laws leave `.agents/` out by name (`Try`, `Throw`, `DeprecatedApis`, `Shapes`, `Switch`, `Promises`,
  `Diagnostics`, `Scripts`, `Defaults`, `Assertions`, `OntologyTerms`).

**Package tasks that read `.agents/` markdown at run time.** Each is a reason a path there is not only a document:

- `@beep/repo-cli#test` names `.agents/skills/schema-first-development/references/schema-index/**` (`turbo.json:1189`),
  read by `test/SchemaIdiomsIndex.test.ts`. It stays code under the new rule because task reads come first.
- `test/EffectIdiomsIndex.test.ts:243-261` compares the committed
  `.agents/skills/effect-first-development/references/module-index/*.md` with what the code renders
  (`EFFECT_MODULE_INDEX_DIRECTORY`, `EffectIdioms/EffectIdiomsRender.rules.ts:25`). That folder is **not** named in
  `test`'s inputs. Today an edit there runs everything, but turbo would replay the CLI's test from the cache anyway.
  Under the new rule the edit is a document and no package task runs. Either way the drift is found only by a run with
  nothing replayed. Naming the folder in `test`'s inputs closes it, and it should come before the rule
  (**read in source**; that turbo replays it is **inferred** from the inputs).
- `.agents/traits/*.md` are read by the `traits` tool (`traits.ts`, root `devDependencies`) through its MCP server
  when an agent asks. No workflow, hook (`lefthook.yml`, `.lefthook/`) or turbo task runs it (`rg` found none), so
  nothing in CI reads them.
- `SKILL.md` and the skills' references are read by agent harnesses only. No code reads them (`rg`).

Nothing under `decisions/` is read by a package task, and the docs app reads neither folder (`rg` over `apps/docs`).

Markdown only. The 80 files that are not markdown under `.agents/` include `.mjs`, `.sh`, `.ts`, `.tsx`, `tsconfig.json` and
YAML schemas, which the skills' scripts read. They stay unknown, which the decision ("markdown under `.agents/`")
already says. 6 of the 21 merges that touched `.agents/` had such a file.

## F. The replay

**Read in source**, `Check/CheckReplay.command.ts` and `CheckReplay.schema.ts`:

- **Inputs.** `git log origin/main --first-parent --merges` (every merge, no limit: 1,317 today). For each merge,
  every commit it brought (`git rev-list <onto>..<head>`, 6,423 today, **measured**). The profile facts are taken
  once, from the working tree (line 35): "classified with today's workspaces and turbo inputs" (line 89).
- **Per commit.** One `gh api --paginate repos/{owner}/{repo}/commits/<sha>/check-runs`. Then `git merge-base onto
  commit`, then `git diff --name-only base commit`, then `changeProfile` for each of the ten `ProfileJob`s.
- **What it compares.** `lastConclusion`: the check whose name equals `jobCheckNames[job]` that finished last.
  `replayLines` counts runs that ended `success`, `failure` or `timed_out`. A red it would have skipped is a commit
  where `skipsWork(profile)` is true and that check is `failure` or `timed_out`. The output is one line per job and
  `#pull@commit` for each such red.
- **Cost.** The help text says "About 2,000 requests to GitHub" (`Check.command.ts:257`). Today it would be at least
  6,423, one per commit and more for paginated ones, against the 5,000 an hour that the tools share. The
  change-classification replay of 2026-11-29 made 945 in 54 s (`goals/change-classification/PLAN.md:151`).
- **"Reads 0" in practice.** That replay listed 20 skipped reds, and each was read in its log and shown not to be
  caused by the skip (`PLAN.md:115-142`). So 0 means 0 reds that the change caused, after reading, not a printed 0.

**Can it replay a proposed rule? Yes for code, no for facts.** There is no flag and no table argument. But the replay
classifies with `changeProfile` as compiled in the checkout it runs from, so a branch holding the new rule replays
that rule. What each rule needs that the replay lacks:

| Rule | Needs from the replay | Exists? |
| --- | --- | --- |
| manifest as its own workspace, on the union | per commit, the base's and the commit's manifests and workspace folders (`git ls-tree` and `git show` at each), not today's working tree | no: facts are today's for every commit, so a since-deleted workspace's files are unknown and run everything, which understates the skips (`PLAN.md:144-146` says so) |
| `bun.lock` by workspace | `git show <base>:bun.lock` and `git show <commit>:bun.lock` per commit | no |
| only the rule files | nothing new: changed paths alone | yes |
| `decisions/` and `.agents/` markdown as documents | nothing new | yes, except that the module-index gap of E must be closed first or its misses read as green |

What all four need:

- **A window**, for example `--since <date>` or `--last <n>` merges, to stay under the limit.
- **A difference against the enforced rule.** Each rule moves only some commits from "run everything" to "skip". Two
  runs (main's code, then the branch's) and a comparison of their `skippedRed` lists show those commits, but a
  `--changed-only` print would make the reading short.
- **Partition names after ci-plan.** `jobCheckNames` maps the ten profile jobs to today's check names. Once ci-plan's
  matrix names partitions (`Partition.name`), the replay should read names from the table, or old and new runs will
  not match. A replay over runs from before the cut finds old names (`CheckReplay.schema.ts:30-32` already notes one
  such rename).
- **The `laws` job is not replayed.** It never asks, so nothing changes for it here.

## Not measured

- Runs. Every count in B is per merge from its final diff. A pull request's earlier pushes, and whether each run
  actually ran everything, were not read from GitHub.
- The replay itself. It was not run: no install in the worktree, and its request count exceeds the hourly limit.
- The `optionalPeers` effect on reach, beyond the two merges where it took the root in.
- Whether an import of a workspace that its manifest does not declare (bun hoists, so it resolves) exists anywhere. If
  one does, the graph misses that edge on both sides. A law may forbid it; I did not check which.
- Report 02's per-run estimate of what the four save, against this report's 43 of 300 merges.
- How long reading `main`'s manifests and lock adds to the first job: about 50 `git show` calls (**estimated**,
  well under a second each).
- ci-plan's `merge-group-forces` branch, which was fetched but not read.

## How to count again

The counts came from throwaway readings in a scratch folder (Python over git output), not committed. The data:

```sh
git log origin/main --first-parent --merges --format='%H %s' -n 300 > merges.txt
# each merge's files
while read h rest; do git diff --name-only "$h^1" "$h" > "m/$h"; done < merges.txt
# a manifest's fields before and after, per changed package.json
git show "<merge>^1:<path>/package.json"; git show "<merge>:<path>/package.json"
# the two lockfiles of a merge (JSON with trailing commas: strip ",}" and ",]" before parsing)
git show "<merge>^1:bun.lock"; git show "<merge>:bun.lock"
# size of each lock diff
git diff --shortstat "<merge>^1" "<merge>" -- bun.lock
# what the replay would read
git log origin/main --first-parent --merges --format='%H %P' | wc -l
git log origin/main --first-parent --merges --format='%H %P' | awk '{print $2".."$3}' \
  | while read r; do git rev-list --count "$r"; done | awk '{s+=$1} END {print s}'
# files and readers
git ls-files decisions .agents | sed 's/.*\.//' | sort | uniq -c
rg -n 'TURBO_ROOT\$/(decisions|\.agents)' --glob turbo.json .
rg -l '"@beep/repo-cli"' --glob '**/package.json' apps packages
```

## Questions this leaves

1. **How is the union kept in `ChangeRead`?**
   - **One merged `packages` list, built before `changeProfile` (recommended).** `changeProfile` and the plan stay
     as they are, and the union is a pure function with its own tests. Cost: the sentence cannot say "an edge from
     `main`". It costs a `git ls-tree` and about 50 `git show` calls in the first job.
   - Two lists, `base` and `head`, and `changeProfile` takes both. Every caller changes, and the profile's sentence
     can name the side.
   - Base folders only for placing deleted files, with edges from the head. This is cheaper, but it is not what the
     decision says.
2. **Does the root `package.json` stay on the list whole?**
   - **Yes, whole, for now (recommended).** The decision names workspace manifests. The root is a rule file
     (`workspaces`, `scripts`, `packageManager`), and 17 of the 33 lock merges changed it, so leaving it costs about
     half of the lockfile rule's gain.
   - By field: `catalog`, `overrides` and `patchedDependencies` go by the lock, and everything else runs everything.
     This frees more, but it is a narrowing the decision did not make and would need its own answer.
3. **Which files are the classifier's rules, and how is the list kept true?**
   - **An explicit list of files plus a test that every module the classifier and plan import inside
     `@beep/repo-cli` is on it or named as exempt (recommended).** It covers the five files outside `Check/`, and the
     test fails when a new import appears. It costs one test reading imports, which `boundaries` already parses.
   - The explicit list only (the three of `Check/`, ci-plan's three, the five outside). This is simple, but it goes
     stale silently.
   - The whole `@beep/repo-cli` `src/` runs everything. That is safe, but it is wider than today's folder.
4. **Does the lockfile walk follow peers?**
   - **Dependencies, optional dependencies and the peers that some workspace also asks for directly (recommended).**
     This is closer to what is installed and keeps the root out in cases like #1015. It needs one replay to show it
     loses no red.
   - Every peer and optional peer, as worked here. This is the most conservative and reached the root in 2 of 7.
   - Dependencies only. This is the narrowest, and it could miss a peer that is installed.
5. **What does the replay gain first?**
   - **A window flag and per-commit manifests and locks, with the rules replayed from their branch
     (recommended).** This is the least new code, and the branch's code is the rule. Cost: two runs to see the
     difference.
   - A `--rule <name>` flag that switches between the enforced and proposed rule in one run. One run shows the
     difference, but two rule sets live in `main`'s code for a while.
   - A table passed in as a file. This is flexible, but there is a second source of rules, which the SPEC's "one
     selector" rules out.
6. **When is the module index named as a test input?**
   - **Before the `.agents/` rule, in the same pull request (recommended).** The rule is then truthful the day it
     lands. It is one line in `packages/tooling/tool/cli/turbo.json`.
   - Separately, as a fix of its own. It is the same line, and it is a cache gap independent of step 4.
