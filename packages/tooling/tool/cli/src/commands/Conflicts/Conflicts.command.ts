/**
 * Replays merge commits and counts conflicting files by kind. Use `--at` to select a revision, `--after` to
 * measure merges after a baseline, and `--limit` to bound the sample.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { installSharedHooks } from "../Hook/ShareHooks.task.ts"
import { census } from "./Conflicts.task.ts"
import { runDriver, runInstall } from "./Driver.task.ts"
import { regeneratePages } from "./Regenerate.task.ts"

/**
 * `conflicts census`.
 *
 * @category programs
 */
export const conflictsCensusCommand = Command.make(
  "census",
  {
    at: Flag.String("at").pipe(
      Flag.withDescription("The commit whose merges are counted: every merge it reaches"),
      Flag.withDefault("origin/main")
    ),
    after: Flag.String("after").pipe(
      Flag.withDescription(
        "Count only the merges after this commit, oldest first, and fail on each that conflicted in bookkeeping only"
      ),
      Flag.optional
    ),
    limit: Flag.Int("limit").pipe(
      Flag.withDescription("With --after, how many merges are counted"),
      Flag.withDefault(50)
    )
  },
  (flags) => Effect.flatMap(census(flags), emit<Line>(identity))
).pipe(
  Command.withShortDescription(
    "Replay every merge with git merge-tree and count its conflicted files by kind: logs, status documents, generated files, root registries, source"
  ),
  Command.withDescription(
    "Replay every merge reachable from `origin/main` (or `--at <rev>`) with `git merge-tree` and count its conflicted files by kind: logs, status documents, generated files, root registries, source (goals/merge-conflicts, step 7). `--after <rev> [--limit 50]` is the goal's count: it fails on each of the first 50 merges after that commit that conflicted in bookkeeping only. Writes nothing."
  ),
  examples([
    { does: "Counts the conflicted files of every merge origin/main reaches, by kind" },
    {
      words: "--after HEAD~100 --limit 20",
      does: "Counts 20 merges after HEAD~100, failing on each that conflicted in bookkeeping only"
    }
  ])
)

/**
 * `conflicts merge <base> <ours> <theirs> <path>`: the merge driver, as git runs it.
 *
 * @category programs
 */
export const conflictsMergeCommand = Command.make(
  "merge",
  {
    base: Argument.String("base").pipe(Argument.withDescription("The file git wrote with the common ancestor's text")),
    ours: Argument.String("ours").pipe(
      Argument.withDescription("The file git wrote with this side's text, where the merge is written")
    ),
    theirs: Argument.String("theirs").pipe(Argument.withDescription("The file git wrote with the other side's text")),
    path: Argument.String("path").pipe(Argument.withDescription("The path of the file being merged"))
  },
  runDriver
).pipe(
  Command.withShortDescription(
    "The merge driver git runs for a plan or a generated page: a plan's tables merged row by row, a generated page deferred until commit"
  ),
  Command.withDescription(
    "The merge driver the attributes file names (`merge=beep`) and `conflicts install` registers. For a plan, each table is merged row by row, a row known by its first cell: a row one side changed is taken, rows both sides add at a table's end are both kept in the order of their steps, a row both sides changed is merged cell by cell, and a cell both sides changed differently leaves the row between git's markers; the prose around the tables is merged as `git merge-file` merges it, and a plan whose tables differ in number, or repeat a first cell, is merged whole by `git merge-file`. A generated page (`docs/commands.md`, `docs/map.md`) is never merged as text: this side's page stands until the commit hook writes it from the merged sources. It writes the merge into the second file and says everything on standard error; exit 1 is a conflict to git. Git gives it the four values; a person runs `conflicts install` instead."
  ),
  examples([
    {
      words: "base.md ours.md theirs.md goals/ci-speed/PLAN.md",
      does: "Merges a plan's three versions into ours.md, its tables row by row"
    }
  ])
)

/**
 * `conflicts install`: the merge driver and a push's SSH keepalive in this clone's git configuration.
 *
 * @category programs
 */
export const conflictsInstallCommand = Command.make(
  "install",
  {
    shareHooks: Flag.Boolean("share-hooks").pipe(
      Flag.withDescription("Set up automatic hook updates for this clone during bun install"),
      Flag.withDefault(false)
    )
  },
  ({ shareHooks }) => (shareHooks ? Effect.andThen(runInstall(), installSharedHooks) : runInstall())
).pipe(
  Command.withShortDescription(
    "Register the merge driver, the documentation and orphaned-folder hooks and Lefthook, and set the SSH keepalive. With --share-hooks, set up hook updates too"
  ),
  Command.withDescription(
    "Register the merge driver (`conflicts merge`) in this clone's git configuration, `merge.beep.name` and `merge.beep.driver`, and the pre-merge-commit and pre-commit hooks, shared by its worktrees. With Git 2.54+, a clean merge regenerates both pages. If either changes, git merge --continue includes the staged pages in the commit. After a real conflict, stage the resolution and commit normally to regenerate them. It registers the post-checkout and post-merge hooks too, which run `leftovers folders --hook --remove`: a checkout, a merge or a rebase that takes a package away has what it left of the package removed, in that checkout only; they do nothing where nothing is installed and never fail a checkout. `bun install` runs it through the root's `prepare` line, which also installs the pinned Lefthook pre-push adapter. It also sets `core.sshCommand` to `ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=6`, so a push's connection stays alive while the pre-push hook runs: only where no git configuration it reads (the clone's, the person's, the system's) has a `core.sshCommand`; one already set is left as it is, and the line says what to add to it. `GIT_SSH_COMMAND` in the environment still wins over it, and a `GIT_SSH` in the environment no longer applies once it is written. A keepalive git could not write is a sentence on standard error, never a failed install. Outside a git clone it says so and writes nothing. With --share-hooks, bun install also selects the latest locally fetched origin/main hooks and, when available, enables a systemd user timer. It skips this step in CI or when beep.autoShareHooks is false."
  ),
  examples([{ does: "Registers the merge driver and sets a push's SSH keepalive in this clone" }])
)

/** The command the two merge commit hooks share. */
const regenerateCommand = Command.make(
  "regenerate",
  {
    automatic: Flag.Boolean("automatic").pipe(
      Flag.withDescription("Git pre-merge-commit hook: stop for git merge --continue if the staged pages change"),
      Flag.withDefault(false)
    )
  },
  ({ automatic }) => regeneratePages(automatic)
).pipe(
  Command.withDescription("Write the generated pages from the resolved merge and stage them for its commit"),
  example({ does: "Regenerates and stages the commands and map pages" })
)

/**
 * The `conflicts` group.
 *
 * @category programs
 */
export const conflictsCommand = Command.make("conflicts").pipe(
  Command.withDescription("Where merges conflict, measured from git"),
  example({ words: "--help", does: "Lists the commands that measure merge conflicts" }),
  Command.withSubcommands(
    A.make(conflictsCensusCommand, conflictsInstallCommand, conflictsMergeCommand, regenerateCommand)
  )
)
