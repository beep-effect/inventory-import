/**
 * The merge driver as git runs it, and its registration. `conflicts merge` reads the base, this side and the other
 * side git wrote out, writes the merge into this side's file, and fails when something is left in conflict, which git
 * reads as a conflict. `conflicts install` writes the driver into the clone's git configuration, and the SSH keepalive a
 * push needs where no configuration git reads has an SSH command.
 *
 * **Details**
 *
 * The one thing not to break: the driver says nothing on standard output, since `git merge-tree` prints its own answer
 * there and the census reads it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { Stream, err, out } from "../../Report.schema.ts"
import { gitHooksDir } from "../../internal/gitHooks.ts"
import { DriverKind } from "./Conflicts.schema.ts"
import { driverCommand, driverKindOf, driverName, driverWords } from "./Driver.data.ts"
import { KeepaliveStep, keepaliveCommand, keepaliveKey, keepaliveStepOf } from "./Keepalive.schema.ts"
import { commonHeadings, cutPlan, keyedOnce, mergeRows, putBack } from "./PlanMerge.rules.ts"

/** The three files git wrote, and the path of the file they are versions of. */
interface DriverInput {
  readonly base: string
  readonly ours: string
  readonly theirs: string
  readonly path: string
}

/** `git merge-file` on three texts: the merge, and whether git left a conflict in it. */
const mergeFile = Effect.fn("Driver.mergeFile")(function* (input: {
  readonly ours: string
  readonly base: string
  readonly theirs: string
  readonly scratch: string
}): Effect.fn.Return<readonly [string, boolean], RepoError, Repo> {
  const repo = yield* Repo
  const files = A.map(["ours", "base", "theirs"] as const, (side) => `${input.scratch}.${side}`)
  yield* Effect.forEach(
    A.zip(files, [input.ours, input.base, input.theirs]),
    ([file, text]) => repo.write(file, text),
    {
      concurrency: 1,
      discard: true
    }
  )
  const merged = yield* repo.run("git", ["merge-file", "-p", "-L", "ours", "-L", "base", "-L", "theirs", ...files])
  yield* Effect.forEach(files, repo.remove, { concurrency: 1, discard: true })
  if (!Num.between(merged.code, { minimum: 0, maximum: 127 }))
    return yield* RepoError.make({ path: input.scratch, message: `git merge-file could not merge: ${merged.stderr}` })
  return [merged.stdout, merged.code !== 0] as const
})

/**
 * A plan merged: each table the three sides share, by its heading, row by row, and the rest by git; the whole file by
 * git when a table's marker lands inside a conflict of the prose.
 */
const mergePlan = Effect.fn("Driver.mergePlan")(function* (
  input: DriverInput & { readonly texts: readonly [string, string, string] }
): Effect.fn.Return<readonly [string, ReadonlyArray<string>, boolean], RepoError, Repo> {
  const [baseText, oursText, theirsText] = input.texts
  const scratch = `${input.ours}.beep-merge`
  const common = commonHeadings({ base: baseText, ours: oursText, theirs: theirsText })
  const keyed = A.filter(common, (_, index) =>
    A.every(input.texts, (text) => pipe(A.get(cutPlan({ text, headings: common }).tables, index), O.exists(keyedOnce)))
  )
  const base = cutPlan({ text: baseText, headings: keyed })
  const ours = cutPlan({ text: oursText, headings: keyed })
  const theirs = cutPlan({ text: theirsText, headings: keyed })
  const rowsAt = (tables: ReadonlyArray<ReadonlyArray<string>>) => (index: number) =>
    O.getOrElse(A.get(tables, index), A.empty<string>)
  const tables = A.map(ours.tables, (rows, index) =>
    mergeRows({ base: rowsAt(base.tables)(index), ours: rows, theirs: rowsAt(theirs.tables)(index) })
  )
  const [skeleton, proseLeft] = yield* mergeFile({
    base: base.skeleton,
    ours: ours.skeleton,
    theirs: theirs.skeleton,
    scratch
  })
  const text = putBack({ skeleton, tables })
  if (O.isNone(text)) {
    const [whole, left] = yield* mergeFile({ base: baseText, ours: oursText, theirs: theirsText, scratch })
    return [whole, A.empty<string>(), left] as const
  }
  return [text.value, A.flatMap(tables, (table) => table.conflicted), proseLeft] as const
})

/** A plan's file merged from the three versions git wrote, written into this side's file, and what is left. */
const mergePlanFile = Effect.fn("Driver.mergePlanFile")(function* (
  input: DriverInput
): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const base = repo.resolve(repo.cwd, input.base)
  const ours = repo.resolve(repo.cwd, input.ours)
  const theirs = repo.resolve(repo.cwd, input.theirs)
  const texts = yield* Effect.all([repo.text(base), repo.text(ours), repo.text(theirs)], { concurrency: 3 })
  const [text, rows, proseLeft] = yield* mergePlan({ ...input, ours, texts })
  yield* repo.write(ours, text)
  if (A.isReadonlyArrayEmpty(rows) && !proseLeft) return A.empty<Line>()
  const rowWords = A.isReadonlyArrayEmpty(rows) ? "" : `rows both sides changed differently: ${A.join(rows, ", ")}; `
  return [
    err(
      `conflicts merge FAIL  ${input.path}: ${rowWords}${proseLeft ? "prose both sides changed" : "the prose merged"}`
    )
  ]
})

/**
 * The driver: the file of `path` merged from the three versions git wrote, written into this side's file. A plan's
 * tables merge row by row and say nothing when clean; a generated page keeps this side's text until the commit hook can regenerate it. A line that fails the merge (`failsTheMerge`) names the rows and prose left in
 * conflict.
 *
 * @category programs
 */
export const mergeDriver = Effect.fn("Driver.merge")(function* (
  input: DriverInput
): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  return yield* DriverKind.match(driverKindOf(input.path), {
    Generated: () => Effect.succeed([out(`conflicts merge: deferring ${input.path} until the merge commit`)]),
    Plan: () => mergePlanFile(input)
  })
})

/**
 * Whether a line of the driver fails the merge: a note (`out`) does not, a conflict left (`err`) does.
 *
 * @category predicates
 */
export const failsTheMerge = (line: Line): boolean => line.to === "Err"

/** Worktrees on earlier commits share the config but do not have the command. */
const regenerate =
  "test ! -f packages/tooling/tool/cli/src/commands/Conflicts/Regenerate.task.ts || bun run beep conflicts regenerate"

const preMergeHookMarker = "# beep-merge-pages"

const preMergeFallbackScript = A.join(
  [
    "#!/bin/sh",
    preMergeHookMarker,
    "set -eu",
    "if git hook list pre-merge-commit >/dev/null 2>&1; then",
    "  exit 0",
    "fi",
    `${regenerate} --automatic`,
    ""
  ],
  "\n"
)

/**
 * The clean-up of orphaned package folders as git's `post-checkout` and `post-merge` hooks run it. It does nothing
 * where nothing is installed, as in a worktree just added, or in a worktree on a commit without the command, and it
 * always passes: git gives a `post-checkout` hook's exit code to `git checkout` and `git worktree add`.
 */
const orphanFolders =
  "test ! -d node_modules || test ! -f packages/tooling/tool/cli/src/commands/Purge/PurgeOutputs.data.ts || bun run --silent beep leftovers folders --hook --remove || true"

/**
 * Refreshes package-local Oxlint boundary overrides after git switches commits or branches, guarded for checkouts
 * without dependencies installed or before the override generator landed.
 */
const syncBoundaryOverrides =
  "test ! -d node_modules || test ! -f packages/tooling/tool/cli/src/commands/Lint/BoundaryOverrides.task.ts || bun run --silent beep lint boundaries sync || true"

/** The values the driver's registration writes under its name. */
const registration: ReadonlyArray<readonly [string, string]> = [
  [`merge.${driverName}.name`, driverWords],
  [`merge.${driverName}.driver`, driverCommand],
  ["hook.beep-merge-pages.command", `${regenerate} --automatic`],
  ["hook.beep-merge-pages.event", "pre-merge-commit"],
  ["hook.beep-resolved-pages.command", `! git rev-parse -q --verify MERGE_HEAD >/dev/null || ${regenerate}`],
  ["hook.beep-resolved-pages.event", "pre-commit"],
  ["hook.beep-orphan-folders-checkout.command", orphanFolders],
  ["hook.beep-orphan-folders-checkout.event", "post-checkout"],
  ["hook.beep-orphan-folders-merge.command", orphanFolders],
  ["hook.beep-orphan-folders-merge.event", "post-merge"],
  ["hook.beep-boundary-overrides-checkout.command", syncBoundaryOverrides],
  ["hook.beep-boundary-overrides-checkout.event", "post-checkout"],
  ["hook.beep-boundary-overrides-merge.command", syncBoundaryOverrides],
  ["hook.beep-boundary-overrides-merge.event", "post-merge"]
]

/**
 * The SSH keepalive written in the clone where no configuration git reads has an SSH command: what the install's one
 * line says of it, and a sentence for standard error when git cannot read or write the value, which never fails the
 * install.
 */
const setKeepalive = Effect.fn("Driver.setKeepalive")(function* (): Effect.fn.Return<
  readonly [O.Option<string>, ReadonlyArray<Line>],
  RepoError,
  Repo
> {
  const repo = yield* Repo
  // Every configuration git reads for a push, includes followed: a value set for the person or the system is theirs too,
  // and one written in the clone would take its place. git config --get exits 1 when no configuration sets the key.
  const reading = yield* repo.run("git", ["config", "--get", keepaliveKey])
  if (reading.code !== 0 && reading.code !== 1)
    return [
      O.none(),
      [
        err(
          `conflicts install: git config could not read ${keepaliveKey}, so the keepalive a push needs is not set: ${Str.trim(reading.stderr)}`
        )
      ]
    ] as const
  const step = keepaliveStepOf(reading.code === 0 ? O.some(reading.stdout) : O.none())
  if (KeepaliveStep.guards.Write(step)) {
    const written = yield* repo.run("git", ["config", "--local", keepaliveKey, keepaliveCommand])
    if (written.code !== 0)
      return [
        O.none(),
        [
          err(
            `conflicts install: git config could not set ${keepaliveKey} to ${keepaliveCommand}, the keepalive a push needs: ${Str.trim(written.stderr)}`
          )
        ]
      ] as const
  }
  return [KeepaliveStep.keepaliveClause(step), A.empty<Line>()] as const
})

/**
 * A clone may already have guarded launchers for worktrees that predate the loader.
 * Keep only an exact match with the clone's saved launcher. Never install a saved copy.
 */
const pendingLaunchers = Effect.fn("Driver.pendingLaunchers")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const names = ["pre-push", "pre-commit", "prepare-commit-msg"]
  const repo = yield* Repo
  const selection = yield* repo.run("git", ["config", "--local", "--get", "beep.editHookRoot"])
  if (selection.code !== 0 || Str.isEmpty(Str.trim(selection.stdout))) return names
  const hooks = yield* gitHooksDir
  if (O.isNone(hooks)) return names
  const dir = hooks.value
  const prepared = repo.join(repo.dirname(dir), "beep/hook-adapter/prepared")
  return yield* Effect.filter(
    names,
    Effect.fnUntraced(function* (name: string): Effect.fn.Return<boolean, RepoError> {
      const saved = repo.join(prepared, name)
      const installed = repo.join(dir, name)
      if (!(yield* repo.exists(saved)) || !(yield* repo.exists(installed))) return true
      const current = yield* repo.text(installed)
      const expected = yield* repo.text(saved)
      return current !== expected
    })
  )
})

/** Installs the pinned Lefthook git hook shims when `lefthook.yml` is present at the repository root. */
const installLefthookHooks = Effect.fn("Driver.installLefthookHooks")(function* (): Effect.fn.Return<
  void,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const hasLefthook = yield* repo.exists(repo.join(repo.root, "lefthook.yml"))
  if (!hasLefthook) return
  const names = yield* pendingLaunchers()
  if (A.isReadonlyArrayEmpty(names)) return
  const hook = yield* repo.run("bun", ["run", "--silent", "lefthook", "install", ...names])
  if (hook.code !== 0)
    return yield* RepoError.make({
      path: "lefthook",
      message: `Could not install the publication, lint:fix and commit message hooks: ${hook.stderr || hook.stdout}`
    })
})

/**
 * Ensures `pre-merge-commit` page regeneration is active via Git 2.54+ configurable hooks or a managed classic fallback
 * hook script on older Git.
 */
const ensurePreMergeHook = Effect.fn("Driver.ensurePreMergeHook")(function* (): Effect.fn.Return<
  boolean,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const hooks = yield* repo.run("git", ["hook", "list", "pre-merge-commit"])
  if (hooks.code === 0) return true
  const hooksDir = yield* gitHooksDir
  if (O.isNone(hooksDir)) return false
  const file = repo.join(hooksDir.value, "pre-merge-commit")
  const exists = yield* repo.exists(file)
  if (exists) {
    const text = yield* repo.text(file)
    if (!Str.includes(preMergeHookMarker)(text)) return false
  }
  yield* repo.write(file, preMergeFallbackScript)
  const mode = yield* repo.run("chmod", ["755", file])
  return mode.code === 0
})

/**
 * Registers the driver in this clone's git configuration, the same values each time, and the SSH keepalive a push
 * needs where no configuration git reads has an SSH command; outside a git clone it says so and writes nothing.
 *
 * **Details**
 *
 * An SSH command already set, in the clone, for the person or for the system, is left as it is, and the line says
 * what to add to it. A failure to write the
 * keepalive is a sentence on standard error, never a failed install.
 *
 * @category programs
 */
export const installDriver = Effect.fn("Driver.install")(function* (): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const inside = yield* repo.run("git", ["rev-parse", "--git-dir"])
  if (inside.code !== 0) return [out("conflicts install: not a git clone, nothing registered")]
  const answers = yield* Effect.forEach(
    registration,
    ([key, value]) => repo.run("git", ["config", "--local", key, value]),
    { concurrency: 1 }
  )
  const failed = A.findFirst(answers, (answer) => answer.code !== 0)
  if (O.isSome(failed))
    return yield* RepoError.make({
      path: "git config",
      message: `git config could not register the driver: ${failed.value.stderr}`
    })
  const [clause, troubles] = yield* setKeepalive()
  const said = (head: string): string => O.match(clause, { onNone: () => head, onSome: (words) => `${head}; ${words}` })
  yield* installLefthookHooks()
  const hasPreMerge = yield* ensurePreMergeHook()
  if (!hasPreMerge)
    return [
      out(
        `${said("conflicts install: driver registered")}. Automatic page regeneration needs Git with configurable hooks (2.54+). Use git merge --no-commit and bun run beep conflicts regenerate before committing on older Git.`
      ),
      ...troubles
    ]
  return [out(said(`conflicts install OK  merge.${driverName}.driver is ${driverCommand}`)), ...troubles]
})

/**
 * `conflicts install` as a person and `bun install` run it: each line of the install on its own stream, and no
 * failure for a line on standard error, since a keepalive git could not write must not fail an install.
 *
 * @category programs
 */
export const runInstall = Effect.fn("Driver.runInstall")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const lines = yield* installDriver()
  yield* Effect.forEach(
    lines,
    (line) => Stream.match({ Out: () => Console.log(line.text), Err: () => Console.error(line.text) })(line.to),
    { concurrency: 1, discard: true }
  )
})

/**
 * The driver as git runs it: every line on standard error, and a failure (exit 1, a conflict to git) when a line
 * fails the merge.
 *
 * @category programs
 */
export const runDriver = Effect.fn("Driver.run")(function* (
  input: DriverInput
): Effect.fn.Return<void, RepoError | CheckFailed, Repo> {
  const lines = yield* mergeDriver(input)
  yield* Effect.forEach(lines, (line) => Console.error(line.text), { concurrency: 1, discard: true })
  if (A.some(lines, failsTheMerge)) return yield* CheckFailed.make({})
})
