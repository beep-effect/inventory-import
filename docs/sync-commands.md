---
type: Guide
title: Versions and configuration kept in step
description: The three commands that move dependencies, hold every repeated version to its one source and write the configuration that follows from the workspaces; what each covers, what it leaves alone, and the dependencies held back with their reasons.
tags: [tooling, dependencies, configuration]
---

# Versions and configuration kept in step

A version written in two places is wrong in one of them sooner or later, and so is a list of packages kept by hand.
Three commands of the repository's own CLI (`packages/tooling/tool/cli`) hold both. Each one first plans (it reads the
tree and changes nothing) and only then writes, so a check, a dry run and a write agree on what differs.

| Command | What it does | In `bun run check` |
| --- | --- | --- |
| `bun run beep deps update` | Moves every dependency of every package to the registry's newest version, except the ones held back; runs `version-sync --write`; then installs once. `--dry-run` lists the moves and the held, and writes nothing: what `version-sync` would then bring along is not listed | no: it asks the registry |
| `bun run version-sync` | Names every place where a version or a date differs from its one source, and fails. `-- --write` rewrites them, `-- --dry-run` lists what would be written | yes |
| `bun run config-sync` | Writes the lists and paths that follow from the workspaces. `-- --dry-run` lists what would be written | as `bun run config-sync --check` |
| `bun run beep config-sync --check` | Names what `config-sync` would write, and fails | yes |
| `bun run beep deps lockfile` | `bun.lock` holds what every package.json asks for, so a fresh `bun install` changes nothing: a copy of the manifests resolved again from bun's cache, never the network, and compared with `bun.lock` byte for byte, writing nothing in the working tree | yes |
| `bun run beep deps lint` | syncpack: one version of a dependency across the packages, Effect's pinned exactly, and every dependency of the catalog asked for as `catalog:`. The exact pins of the root's catalog are held in `bun run check` by `config-sync:check` (its rule pins) | no |
| `bun run beep deps outdated` | syncpack: what has a newer version, the held dependencies left out | no: it asks the registry |

What a command cannot repair it says as a problem, in a sentence naming the file, and fails in every mode: a root
with a catalog and no version group in `.syncpackrc.json` that holds it, a package no `workspaces` pattern covers, a
path that names nothing.

## One place for a shared version: the catalog

A dependency that more than one package.json asks for has its version written once, in the `catalog` of the root's
package.json; every package.json that uses it says `"catalog:"`. A dependency only one package uses keeps its version
where it is.

- **Adding one.** `bun add --cwd <workspace> <name>` writes a version in that package.json. When a second package
  needs the same dependency, move the version to the root's `catalog`, write `"catalog:"` in both, and run
  `bun run config-sync` and `bun install`.
- **What holds it.** `version-sync`, which `bun run check` runs, names a dependency of the catalog written as a
  version in a package.json (`effect` at 4.1.4 in one package beside the catalog's 4.1.5 would install two copies),
  and `-- --write` writes `"catalog:"` there; `bun install` then. `deps:lint`, which no check runs, refuses the same
  (the version group with `"policy": "catalog"` in `.syncpackrc.json`; `config-sync` writes its list of names from
  the catalog, whatever order the group's keys are in). `version-sync` takes the catalog's `effect` as Effect's
  version. `deps:update` and `deps:outdated` read
  and move the catalog's entry, and a held dependency stays held there. `bun run beep vendor sync` gives a vendored
  package `"catalog:"` for a dependency the catalog names.
- **What is not in it.** The Alchemy packages (`alchemy`, `@alchemy.run/*`, `@distilled.cloud/*`): the root's
  `overrides` point each at a kept file and a patch is keyed by that file (`patchedDependencies`), so their versions
  stay written in each package.json, where `alchemy:repin` and `version-sync` keep them. `xlsx` is an address, and the
  scratchpad is no workspace.
- **The lockfile.** `bun.lock` records the catalog. Moving a dependency into it changes no installed version: check
  with `git diff bun.lock`, where only the `catalog` block and the `"catalog:"` references may differ.

## Moving dependencies with `bun run beep deps update`

- **Every package.** The root's `package.json` and every workspace's under `apps` and `packages`, 26 files today.
  The scratchpad's is not one of them: it is no workspace, and its libraries and its own lockfile are the
  experiments'. A dependency keeps the way it is
  written: an exact version stays exact, `^1.2.3` stays a caret range.
- **Effect moves together.** `effect` and every `@effect/*` package released with it are at one exact version. When
  the registry's newest version is the same for all of them, all move; when one was published later than the rest,
  none moves and the command says which is behind.
- **A patched dependency stops the update.** When a dependency the repository patches
  ([Patching a dependency](patches.md)) has a newer version, nothing is moved, and the command names the folder of
  its patches: a patch is made for one version, and bun would install the new one unpatched with one warning line.
  A folder of patches whose headers do not say which package and version they are for (a field missing or empty,
  or two that disagree) stops it the same way, whenever anything would move: finish the headers first
  (`bun run beep patches check`).
- **Held dependencies stay**, and each is named at every run with the registry's newest version (one written as an
  address, as `xlsx` is, has none: the registry cannot be asked about it), and its group
  with why it is held and what moves it by hand. So one run says everything an update needs: what moved, and for
  what did not, the command or the steps. The list is `updateGroups` in `.syncpackrc.json`: a group's `label` is its
  reason, and what follows ` To move: ` in it is how it moves. `deps:outdated` leaves the same ones out.
- **After the move** `version-sync --write` brings along every place a moved version is repeated (the documents,
  the pins in code), and only then `bun install` runs, once, so `bun.lock` is made from what the files
  finally say. The command says what moved from which version to which. Run `bun run check:full` before committing: a
  new formatter or type-checker can find new things.
- **If the install fails**, every file the command wrote is put back as it was, `bun.lock` included, and it says so.
  `node_modules` may be half installed: `bun install` puts it back. Fix what bun said and run `bun run beep deps update`
  again: it finds the same moves.
- **`config-sync` installs too** when it writes a package.json (a package's scripts),
  so `bun.lock` follows at once. `bun run beep deps lockfile`, in `bun run check`, refuses a package.json that asks for a
  version `bun.lock` does not hold, which is what CI's frozen install refuses, and also one whose `workspace:*`
  dependency `bun.lock` lacks, which bun's `--frozen-lockfile` lets through (5183962b reached main that way). It
  resolves a copy and prints the lines a `bun install` would change; run `bun install` and commit `bun.lock`
  (`explorations/ideal-architecture/decisions/2026-11-29-lockfile-check-resolves-not-frozen.md`).

### What is held, and why

| Held | Why |
| --- | --- |
| `@effect/tsgo` | A new Effect language service adds diagnostics the profile in `tsconfig.base.json` must name (every diagnostic is an error there), and it patches only the typescript, tsrs and oxlint versions it lists. It moves by hand, with them |
| `typescript`, `tsrs`, `oxlint`, `oxlint-tsgolint` | `@effect/tsgo` patches them at install (the root's `prepare` script) and stops on a version it does not list. They move only with it |
| `alchemy`, `@alchemy.run/*`, `@distilled.cloud/*` | A beta pinned as one set to one commit of its library and kept as files (`vendor/alchemy`). `bun run beep vendor alchemy repin main` moves the pin (a commit in place of `main` for that commit), and `deps:update` prints that command beside them |
| `@types/node` | Held at the Node that CI runs and `engines.node` names (22), so a type for an API the runner does not have fails the type-check. `version-sync` names an `@types/node` of another major, and the workflows |
| `better-auth` | Its tables are a migration written by hand ([Sign-in](auth.md)), and a new version can want a table or a column they do not make. `bun run check` fails then (`apps/inventory/test/server/AuthSchema.slow.test.ts`); `bun run beep app auth schema` prints the migration to add |
| `@better-auth/drizzle-adapter`, `@better-auth/core` | The adapter and the core `better-auth` itself depends on, each held at its exact version and moved with it, never alone. access-host's `AuthTables.test.ts` reads the core's `diffSchema` ([decision](../explorations/ideal-architecture/decisions/2026-12-03-better-auth-core-is-pinned-for-its-own-schema-diff.md)) |
| `drizzle-orm`, `drizzle-kit` | A release candidate pinned exactly at 1.0.0-rc.6, moved by hand as one pair after reading what changed: drizzle-kit writes the migrations and snapshot that drizzle-orm's tables are compared with ([Tables](standards/tables.md), TB-1). `config-sync:check`, in `bun run check`, refuses either written as a range whatever `.syncpackrc.json` says, the two at different versions, `drizzle-kit` in the catalog without `drizzle-orm`, either declared by a package while the catalog does not name it, and the adapter or the core at another version than `better-auth` |
| `cloudflare` | The Cloudflare SDK that wrangler pins (5.2.0), named by `@inventory/patches` so its patch is tested on the build wrangler installs. It moves when wrangler asks for another version, with its patch re-made or dropped ([Patching a dependency](patches.md)) |
| `z3-solver` | The solver that `@alchemy.run/symbolic` pins (5.3.3), named by `@inventory/patches` so its patch is tested on the build the prover installs. It moves when a re-pin asks for another version, with its patch re-made or dropped ([Patching a dependency](patches.md)) |
| `pako`, `@types/pako` | The Alchemy re-pin deflates with pako 2.1.0 so its archives equal zlib 1.x's byte for byte and a re-pin to the same commit changes no hash. pako 3 writes other bytes (`AlchemyRules.test.ts` fails on it); a new version moves only if that test passes |
| `xlsx` | SheetJS publishes at its own address, and the registry's `xlsx` stopped at 0.18.5. It is written as an address and moved by hand |

To hold another dependency, add a group to `updateGroups` with its reason as the `label`, ending ` To move: ` and
what moves it; to release one, remove the group.

## One source for each version: `version-sync`

| What | Its one source | The places that follow it |
| --- | --- | --- |
| bun | `.bun-version` | `packageManager` in the root's `package.json`; a `bun-version:` in a workflow; "Bun 1.4.4" in the standing documents |
| Node | `engines.node` in the root's `package.json` (its major) | the major of the exact version `.tool-versions` pins (the one Node every workflow sets up, through `node-version-file`, and a version manager runs on a workstation); a `node-version:` in a workflow, if one is written; "Node 22 or newer" in the documents; the major of every `@types/node` (named, not written: the newest of a major is the registry's to say) |
| A dependency of the catalog | its entry in the root's `catalog` | every `package.json` that asks for it: `"catalog:"`, never a version of its own |
| Effect | the `effect` every `package.json` states (the root's `catalog`, when there is one) | every `@effect/*` package released with it; "Effect 4.2" and "effect 4.2.2" in the documents; the versions `vendor sync` writes into a vendored package |
| `@effect/tsgo`, TypeScript, Better Auth | the one version the `package.json` files state | their name followed by a version in the documents |
| Alchemy | `alchemy` in the `package.json` files; `vendor/alchemy/sources.json` once the packages are kept as files | every `@alchemy.run/*` dependency; with kept files, each dependency's `<version>-<commit>` and each override's file |
| The Cloudflare compatibility date | `apps/inventory/wrangler.jsonc` | every other `wrangler*.jsonc`; `compatibilityDate` in a `cloudflare.config.ts`; `compatibility: { date }` in a package that declares `alchemy` |
| A GitHub action's version | `.github/workflows/ci.yml` | the same action in every other workflow |
| The CLI's version | its `package.json` | `version` in its `src/bin.main.ts` |
| The Effect language service's schema | the installed `@effect/tsgo` | a tsconfig's `$schema` that names the library's repository instead |

The standing documents are `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/` and `.claude/agents`. A version is read in
a sentence only after its own name ("Effect 4.2", "`effect` 4.2.2's source"), and as precisely as the sentence
states it: "Effect 4.2" stays two numbers. After a name written small only a whole version is read, so "no effect
1.5 s later" is left alone.

**A sentence that records a check is moved with the rest.** A document that says its names were checked in one
version of Effect's source says the next version after a move, though nobody checked again. `--write` prints every
line it changes: read them, and re-check or reword a sentence that claims a check. The examples on this page are
real versions for the same reason: the command keeps them true.

### What it leaves alone

- `explorations/`, `goals/`, the root's `DECISIONS.md`, `docs/qa` and `docs/session`: records of what was true when
  they were written.
- A version with no name before it ("no such schema in 4.1.4"): nothing says whose it is.
- "Node 22.18 or newer" (what one script needs, not the repository's floor) and "wrangler 4.161" in `docs/commands.md` (the
  version a fact was read in).
- A `$schema` or an `extends` written as a path: it names the installed file, so only its depth can be wrong, and
  that is `config-sync`'s.
- Pairs that the registry and `deps:lint` already hold together (`react` and `react-dom`, `tailwindcss` and its Vite
  plugin), and values that are not versions: the model's name, ports, the ceilings' sum.

To add a place, add its pattern beside its source in `VersionSync.task.ts` and its file to the task's `inputs` in
`turbo.json`.

## Configuration that follows from the workspaces: `config-sync`

A package is added in one place: a folder with a `package.json` under a `workspaces` pattern of the root. What
depends on where it is and what it holds is written from that.

| Rule | What is derived | From |
| --- | --- | --- |
| sources | `source` in `.syncpackrc.json` | the root's `workspaces` patterns |
| catalog | the `dependencies` of the version group with `"policy": "catalog"` in `.syncpackrc.json`; a root with a catalog and no such group is a problem | the names in the root's `catalog` |
| pins | an entry of the root's `catalog` that the first `semverGroups` entry naming it pins exact (`"range": ""`) is written as an exact version, never a range (`^1.0.0-rc.6` is a problem that names `1.0.0-rc.6` to write), and `drizzle-kit` is at `drizzle-orm`'s version and `@better-auth/drizzle-adapter` and `@better-auth/core` at `better-auth`'s (a pair is asked when the catalog names both). The five names of the pairs are held exact whatever `.syncpackrc.json` says, the one that follows is never in the catalog without its lead, and none is declared by a package while the catalog does not name it. A problem, not repaired: no command knows which version was meant ([decision](../explorations/ideal-architecture/decisions/2026-12-03-config-sync-holds-the-exact-pins.md)) | the root's `catalog` and the `semverGroups` of `.syncpackrc.json` |
| coverage | every package fits a `workspaces` pattern, and every pattern names a package (a problem, not repaired) | the folders with a `package.json` under `apps` and `packages` |
| paths | a `$schema`, an `extends` and a path in a script that names nothing where it is, and would from the root | the depth of the folder it is in |
| references | a solution file (`"files": []`) references every project beside it, the root's also each package's projects other than its `tsconfig.json`; a reference that names nothing is removed, one a person added is kept. A package's own projects are type-checked from source and have no references; none is derived | the `tsconfig*.json` files on disk |
| scripts | `check` type-checks each of the package's projects and counts against its ceiling file; `test` exists beside a `vitest.config.ts`; `lint` exists unless the package is vendored | what the package holds |
| tasks | each law has its script beside it: a root task of `turbo.json` in the root's `package.json`, and a law of the tooling package's `turbo.json` (a task no package shares) in that package's (a problem when it has none); the loop, full and CI tiers read them from both and name none | the `//#name` tasks of `turbo.json` and the laws of `packages/tooling/tool/cli/turbo.json` |
| vendored | the formatter's `ignorePatterns` name every vendored package, and no package of the repository's own | the packages with a `vendor.json` |

A reference a person added by hand to a solution file is kept while it names something. The scratchpad is no workspace, and no rule reads it. A list or object that holds
a comment is never rewritten whole: the command names what differs and leaves the change to a person, so the comment
stays. A `./` path that names nothing beside its file is a problem, never a repoint at the root's file of that name.

Every rule reads the root and each package's own folder, not the folders below it: a project or a configuration file
in a package's subfolder (`apps/inventory/cli/tsconfig.json`) is not checked, and a solution file keeps the
reference a person gave it.

The rest of what repeats the workspaces is held elsewhere: the two stylesheet lists by `bun run beep laws screens`,
which package may import which by `bun run beep laws boundaries`.

## Check runs and their summary

Before every commit, `bun run check:changed` compares with the merge base of `HEAD` and `origin/main`, including
uncommitted and untracked files. It runs all root laws, the changed packages' and their dependents' type-check and
lint, and only the changed packages' own tests and proofs. Dependents' tests wait for `bun run check` before every
push. With only root files or docs changed it runs root laws only; a change to `turbo.json`, `bun.lock`, root
`package.json` or `tsconfig.base.json` runs every package's own tests too. Extra arguments after `--` reach turbo.
If `origin/main` is missing, run `git fetch origin refs/heads/main:refs/remotes/origin/main` first. The destination
ref makes this work in a clone that tracks only `reference`. Both commands use the same runner and failure summary.

CI's plan job (`bun run beep ci plan --github <base>`) reads each partition's profile rule, the
one `bun run beep check profile <job> <base>` answers, and gives no runner to a partition the change does not reach:
the change is documents only, or reaches nothing the partition runs. Of a partition it does run, a package task runs
only for the workspaces the change reaches. The root laws (`bun run beep check laws`) run on
every change; on documents only no package task runs (`bun run beep check packages`). The two required checks pass a
partition the plan left out and say so. A merge group and the merge queue's push to main are planned the same
way, each from its whole change; any other push, a release branch's among them, and the night run everything. The always-run list (the install's files, the workflows that ask for the plan, the
classifier's rule files) and the documents table are written once, in
`packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts`, and `check changed`, `check affects` and
`check profile` all read them; each job's subjects are in that file's `jobs` table. A workspace's `package.json` is
that workspace's change, and `bun.lock` the change of the workspaces whose resolved packages it changed
(`LockReach.rules.ts`), which only `check profile` and `ci plan` read: `check changed` takes the lockfile as a change to every
package, and `check affects` as a match.


`bun run check` runs the loop tier and `bun run check:full` runs the full tier. For the CI tier, run
`bun run beep check run --tier ci`. A tier's package tasks are a three-line table in the CLI
(`packages/tooling/tool/cli/src/commands/Check/CheckTier.schema.ts`); its laws are every task of the tooling package's
`turbo.json` that no package shares (`packages/tooling/tool/cli/turbo.json`, goals/root-scripts), read from there, so
a new law is one task in that `turbo.json` and one script in that package's `package.json`, each where its name sorts
(`bun run beep laws registry-order`), and no list names it a second time (goals/merge-conflicts, step 5). Its command
goes in `lawsCommand` where its name sorts, with its reach (`withReach("own")`, or one of the other three words of
[the map](map.md#laws)); `bun run beep docs check` refuses a law with none. The words
after `--` go to turbo (`bun run beep check run --tier ci -- --filter=…`). `check run -- <command>`, without `--tier`, runs the
command as it is written. The runner
passes the task list and flags to turbo, adds `--continue --summarize` and a structured `--log-file`, and
inherits the terminal streams. Every task can finish, even when another fails. A successful run prints only
turbo's output. A failed run ends with each failed task's diagnostic lines and its log path, then the number
of failed and attempted tasks. The runner returns turbo's exit code.

`bun run beep check summary` reads the newest `.turbo/runs/*.json` without starting tasks. The runner retains
the newest ten run records and their structured output companions. Uncached tasks have no separate turbo task
log, so their diagnostic lines come from that companion. Diagnostic lines are capped at ten per task, with the
overflow count and log path; an unfamiliar log contributes its last eight nonempty lines. No law changes its
output or writes another findings file. For a narrower run, `bun run check -- --filter=@beep/repo-cli`
forwards the filter; `--force` is forwarded too.
