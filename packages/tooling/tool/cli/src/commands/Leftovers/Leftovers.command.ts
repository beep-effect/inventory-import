/**
 * `bun run beep leftovers`: what the repository's commands left on this host, listed, and removed only on request and
 * only where removal may take it. `list` prints every kind in one table; `stacks`, `worktrees`, `runs` and `folders`
 * each print one kind and remove it with `--remove`.
 *
 * **Details**
 *
 * Listing is the default and removes nothing. `--remove` reads the host again and takes only the rows whose verdict
 * is `Removable`: a dev stack whose `alchemy dev` is gone, run records older than a week, and a worktree merged, clean
 * and unused that is named on the command line, one by one. Every row kept is printed with why; every thing removed is
 * printed as it goes. The hook's own leftovers are `ci leftovers`'s. `folders --hook --remove` is the one removal
 * nobody asks for: git's `post-checkout` and `post-merge` hooks run it (`lefthook.yml`), in their own checkout only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { Leftover, LeftoverTarget, LeftoverVerdict, leftoverTable } from "./Leftover.schema.ts"
import { LeftoverHost } from "./LeftoverHost.service.ts"
import {
  devStackLeftovers,
  leftoversOf,
  orphanFolderLeftovers,
  runRecordLeftovers,
  worktreeLeftovers
} from "./Leftovers.rules.ts"

/** Prints rows as the table, or each as one JSON line. */
const printRows = Effect.fnUntraced(function* (input: {
  readonly rows: ReadonlyArray<Leftover>
  readonly json: boolean
}): Effect.fn.Return<void, S.SchemaError> {
  if (input.json) {
    const lines = yield* Effect.forEach(input.rows, (row) => Leftover.FromJson.encodeEffect(row), {
      concurrency: 1
    })
    yield* Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })
    return
  }
  yield* Effect.forEach(leftoverTable(input.rows), (line) => Console.log(line), { concurrency: 1, discard: true })
})

/** The rows removal on request may take. */
const removable = (rows: ReadonlyArray<Leftover>): ReadonlyArray<Leftover> =>
  A.filter(rows, (row) => LeftoverVerdict.guards.Removable(row.verdict))

/**
 * Prints every leftover of the host in one table: the dev stacks, the merged worktrees, the old run records and the
 * orphaned package folders.
 *
 * @category programs
 */
export const leftoversList = Effect.fn("Leftovers.list")(function* (flags: {
  readonly json: boolean
}): Effect.fn.Return<void, RepoError | S.SchemaError, LeftoverHost> {
  const host = yield* LeftoverHost
  const snapshot = yield* host.read(["DevStack", "Worktree", "RunRecords", "OrphanFolder"])
  yield* printRows({ rows: leftoversOf(snapshot), json: flags.json })
})

/** Ends one removable stack's processes and prints what was ended. */
const endStack = Effect.fnUntraced(function* (input: {
  readonly row: Leftover
  readonly target: LeftoverTarget.Processes
}): Effect.fn.Return<void, RepoError, LeftoverHost> {
  const host = yield* LeftoverHost
  const ended = yield* host.endProcesses(input.target)
  if (A.isReadonlyArrayEmpty(ended)) {
    yield* Console.log(`Nothing to end for the dev stack in ${input.row.where}: its processes were already gone.`)
    return
  }
  yield* Console.log(
    `Ended the dev stack in ${input.row.where}: ${A.join(
      A.map(ended, (process) => `pid ${process.pid} ${process.program}`),
      ", "
    )}.`
  )
})

/**
 * Lists the dev stacks; with `remove`, ends each whose `alchemy dev` is gone and that runs from a worktree of this
 * repository, and prints each process ended. A stack whose `alchemy dev` still runs is only listed.
 *
 * @category programs
 */
export const leftoversStacks = Effect.fn("Leftovers.stacks")(function* (flags: {
  readonly remove: boolean
  readonly json: boolean
}): Effect.fn.Return<void, RepoError | S.SchemaError, LeftoverHost> {
  const host = yield* LeftoverHost
  const snapshot = yield* host.read(["DevStack"])
  const rows = devStackLeftovers(snapshot)
  yield* printRows({ rows, json: flags.json })
  if (!flags.remove) return
  const taken = removable(rows)
  if (A.isReadonlyArrayEmpty(taken)) return yield* Console.log("No dev stack may be removed: nothing was ended.")
  yield* Effect.forEach(
    taken,
    (row) => (LeftoverTarget.guards.Processes(row.target) ? endStack({ row, target: row.target }) : Effect.void),
    { concurrency: 1, discard: true }
  )
})

/** Each worktree named, by its folder as given, from the folder the command runs in, with its row when it has one. */
const namedRows = Effect.fnUntraced(function* (input: {
  readonly rows: ReadonlyArray<Leftover>
  readonly named: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<{ readonly named: string; readonly row: O.Option<Leftover> }>, never, Path.Path> {
  const path = yield* Path.Path
  return A.map(input.named, (named) => {
    const folder = path.resolve(named)
    return { named, row: A.findFirst(input.rows, (row) => row.where === folder) }
  })
})

/**
 * Lists the worktrees merged into `origin/main`; with `remove`, removes each worktree named whose row is removable
 * (merged, clean, unused, quiet for two hours), with `git worktree remove` and no force, and refuses each other one
 * named with why. Nothing is removed that is not named.
 *
 * @category programs
 */
export const leftoversWorktrees = Effect.fn("Leftovers.worktrees")(function* (flags: {
  readonly remove: boolean
  readonly worktrees: ReadonlyArray<string>
  readonly json: boolean
}): Effect.fn.Return<void, RepoError | S.SchemaError, LeftoverHost | Path.Path> {
  const host = yield* LeftoverHost
  const snapshot = yield* host.read(["Worktree"])
  const rows = worktreeLeftovers(snapshot)
  if (!flags.remove) {
    if (A.isReadonlyArrayNonEmpty(flags.worktrees))
      return yield* RepoError.make({
        path: "--remove",
        message: "Worktrees were named without --remove: name them after --remove to remove them, or name none to list."
      })
    return yield* printRows({ rows, json: flags.json })
  }
  if (A.isReadonlyArrayEmpty(flags.worktrees))
    return yield* RepoError.make({
      path: "--remove",
      message: "--remove takes the worktrees named after it, one by one; none was named, so nothing was removed."
    })
  const named = yield* namedRows({ rows, named: flags.worktrees })
  const refused = yield* Effect.forEach(
    named,
    Effect.fnUntraced(function* ({
      named: name,
      row
    }: {
      readonly named: string
      readonly row: O.Option<Leftover>
    }): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
      if (O.isNone(row)) {
        yield* Console.log(`Not removed ${name}: it is not a worktree of this repository merged into origin/main.`)
        return [name]
      }
      const { verdict, where, owner } = row.value
      if (LeftoverVerdict.guards.Kept(verdict)) {
        yield* Console.log(`Not removed ${where}: ${verdict.why}.`)
        return [name]
      }
      yield* host.removeWorktree(where)
      yield* Console.log(`Removed the worktree ${where} (${O.getOrElse(owner, () => "no branch")}).`)
      return []
    }),
    { concurrency: 1 }
  )
  const notRemoved = A.flatten(refused)
  if (A.isReadonlyArrayNonEmpty(notRemoved))
    return yield* RepoError.make({
      path: A.join(notRemoved, ", "),
      message: `${notRemoved.length} named worktree${notRemoved.length === 1 ? " was" : "s were"} not removed; each line above says why.`
    })
})

/**
 * Lists each worktree's turbo run records older than a week; with `remove`, deletes them, file by file, and prints how
 * many and how much for each worktree.
 *
 * @category programs
 */
export const leftoversRuns = Effect.fn("Leftovers.runs")(function* (flags: {
  readonly remove: boolean
  readonly json: boolean
}): Effect.fn.Return<void, RepoError | S.SchemaError, LeftoverHost> {
  const host = yield* LeftoverHost
  const snapshot = yield* host.read(["RunRecords"])
  const rows = runRecordLeftovers(snapshot)
  yield* printRows({ rows, json: flags.json })
  if (!flags.remove) return
  if (A.isReadonlyArrayEmpty(rows))
    return yield* Console.log("No run record is older than a week: nothing was removed.")
  yield* Effect.forEach(
    removable(rows),
    Effect.fnUntraced(function* (row: Leftover): Effect.fn.Return<void, RepoError> {
      const paths = LeftoverTarget.guards.Files(row.target) ? row.target.paths : []
      yield* Effect.forEach(paths, host.removeFile, { concurrency: 1, discard: true })
      const size = O.match(row.size, {
        onNone: () => "",
        onSome: (bytes) => ` (${ByteSize.format(bytes, { precision: 1 })})`
      })
      yield* Console.log(`Removed ${paths.length} run record${paths.length === 1 ? "" : "s"} from ${row.where}${size}.`)
    }),
    { concurrency: 1, discard: true }
  )
})

/**
 * Lists the orphaned package folders of every worktree; with `remove`, deletes each that holds only build outputs
 * and that no process works in. With `hook` it reads the checkout it runs in alone and prints no table: one
 * `REMOVED` line for each folder deleted and one `KEPT` line with why for each left, on standard error.
 *
 * @category programs
 */
export const leftoversFolders = Effect.fn("Leftovers.folders")(function* (flags: {
  readonly remove: boolean
  readonly hook: boolean
  readonly json: boolean
}): Effect.fn.Return<void, RepoError | S.SchemaError, LeftoverHost> {
  const host = yield* LeftoverHost
  const snapshot = yield* flags.hook ? host.readOwnFolders : host.read(["OrphanFolder"])
  const rows = orphanFolderLeftovers(snapshot)
  if (!flags.hook) yield* printRows({ rows, json: flags.json })
  if (flags.hook)
    yield* Effect.forEach(
      rows,
      (row) =>
        LeftoverVerdict.guards.Kept(row.verdict) ? Console.error(`KEPT ${row.where}: ${row.verdict.why}`) : Effect.void,
      { concurrency: 1, discard: true }
    )
  if (!flags.remove) return
  const taken = removable(rows)
  if (A.isReadonlyArrayEmpty(taken)) {
    if (!flags.hook) yield* Console.log("No orphaned package folder may be removed: nothing was deleted.")
    return
  }
  yield* Effect.forEach(
    taken,
    Effect.fnUntraced(function* (row: Leftover): Effect.fn.Return<void, RepoError> {
      if (!LeftoverTarget.guards.Folder(row.target)) return
      yield* host.removeFolder(row.target)
      yield* flags.hook
        ? Console.error(`REMOVED ${row.where}: an orphaned package folder of build outputs`)
        : Console.log(`Removed the orphaned package folder ${row.where}.`)
    }),
    { concurrency: 1, discard: true }
  )
})

/** The `--json` flag every listing takes. */
const jsonFlag = Flag.Boolean("json").pipe(
  Flag.withDescription("Each leftover as one JSON line, in place of the table"),
  Flag.withDefault(false)
)

/**
 * `leftovers list`: every leftover of the host in one table.
 *
 * @category programs
 */
export const leftoversListCommand = Command.make("list", { json: jsonFlag }, leftoversList).pipe(
  Command.withShortDescription("List the dev stacks, merged worktrees, old run records and orphaned folders"),
  Command.withDescription(
    "List what the repository's commands left on this host, in one table: each dev stack (an `alchemy dev` and its sidecar, with their Node and workerd children) with the worktree and the process that own it and its resident memory, each worktree merged into origin/main, each worktree's turbo run records older than a week, and each worktree's orphaned package folders. Each row says whether removal on request may take it and why. It removes nothing; `leftovers stacks`, `leftovers worktrees`, `leftovers runs` and `leftovers folders` remove with `--remove`."
  ),
  examples([
    { does: "Every leftover of this host, with what removal may take" },
    { words: "--json", does: "Each leftover as one JSON line" }
  ])
)

/** `--remove` on a listing that removes every removable row of its kind. */
const removeFlag = (what: string) => Flag.Boolean("remove").pipe(Flag.withDescription(what), Flag.withDefault(false))

/**
 * `leftovers stacks`: the dev stacks, ended on request where their `alchemy dev` is gone.
 *
 * @category programs
 */
export const leftoversStacksCommand = Command.make(
  "stacks",
  {
    remove: removeFlag("End each dev stack whose alchemy dev is gone, printing each process ended"),
    json: jsonFlag
  },
  leftoversStacks
).pipe(
  Command.withShortDescription("List the dev stacks with their worktree, process and memory; --remove ends orphans"),
  Command.withDescription(
    "List each dev stack on this host: an `alchemy dev` (as `bun run dev`, `bun run beep infra dev` and the app's preview start it) with its sidecar and their Node and workerd children, or a sidecar whose `alchemy dev` is gone, with the worktree it runs from, its first process, its resident memory and its age. " +
      "`--remove` ends only a stack whose `alchemy dev` is gone and that runs from a worktree of this repository: its process group with SIGTERM, then SIGKILL for any process left after five seconds, each process only while its pid still has the start time read. A stack whose `alchemy dev` still runs may be in use and is only listed: stop it where it was started."
  ),
  examples([
    { does: "The dev stacks on this host, with what owns each" },
    { words: "--remove", does: "Ends the stacks whose alchemy dev is gone" }
  ])
)

/**
 * `leftovers worktrees`: the worktrees merged into `origin/main`, removed on request one by one.
 *
 * @category programs
 */
export const leftoversWorktreesCommand = Command.make(
  "worktrees",
  {
    remove: removeFlag("Remove the worktrees named, each only when merged, clean, unused and quiet for two hours"),
    worktrees: Argument.String("worktree").pipe(
      Argument.withDescription("A worktree to remove, by its folder; with --remove only"),
      Argument.variadic()
    ),
    json: jsonFlag
  },
  leftoversWorktrees
).pipe(
  Command.withShortDescription("List the worktrees merged into origin/main; --remove takes the ones named"),
  Command.withDescription(
    "List each linked worktree whose HEAD is merged into origin/main, with its branch, when git last wrote to it, and whether removal may take it: only when no file in it is changed or untracked, git has not locked it, no process works in it or names a file in it, and git has written nothing for it for two hours. " +
      "`--remove <worktree>...` removes each worktree named, with `git worktree remove` and no force, and refuses each named one that may not be removed, saying why; it never removes a worktree not named, nor its branch."
  ),
  examples([
    { does: "The worktrees merged into origin/main, with what may be removed" },
    { words: "--remove .claude/worktrees/old-lane", does: "Removes one merged, clean and unused worktree" }
  ])
)

/**
 * `leftovers runs`: each worktree's turbo run records older than a week, deleted on request.
 *
 * @category programs
 */
export const leftoversRunsCommand = Command.make(
  "runs",
  {
    remove: removeFlag("Delete the run records older than a week, printing how many for each worktree"),
    json: jsonFlag
  },
  leftoversRuns
).pipe(
  Command.withShortDescription("List each worktree's turbo run records older than a week; --remove deletes them"),
  Command.withDescription(
    "List, for each worktree of this repository, the summaries turbo wrote in `.turbo/runs` more than a week ago, with how many, their size and the oldest's age. `--remove` deletes those files and no other: a record of the last week stays, and turbo reads a summary back only right after its run."
  ),
  examples([
    { does: "The old run records of every worktree" },
    { words: "--remove", does: "Deletes the run records older than a week" }
  ])
)

/**
 * `leftovers folders`: the orphaned package folders, deleted where they hold only build outputs.
 *
 * @category programs
 */
export const leftoversFoldersCommand = Command.make(
  "folders",
  {
    remove: removeFlag("Delete each orphaned package folder that holds only build outputs and no process works in"),
    hook: Flag.Boolean("hook").pipe(
      Flag.withDescription("Read this checkout alone and print REMOVED and KEPT lines on standard error, no table"),
      Flag.withDefault(false)
    ),
    json: jsonFlag
  },
  leftoversFolders
).pipe(
  Command.withShortDescription("List the package folders a checkout left with no tracked file; --remove deletes them"),
  Command.withDescription(
    "List, for each worktree of this repository, each orphaned package folder: a folder under one of the root's `workspaces` globs in which git tracks no file and that holds no `package.json`, its own or a package's inside it. Git removes a package's tracked files when a checkout, a merge or a rebase takes the package away, and leaves the ignored ones. " +
      "`--remove` deletes each such folder when everything in it is an output `bun run beep purge` removes (`dist`, `dist-ssr`, `.turbo`, `node_modules`, `.data/docs`, `test/doc-examples`, `test/Encoded.types.test.ts`) and no process works in it or names a file in it; the folder is read again first. One holding anything else (a local database, a `.dev.vars`, an untracked source file) is kept and named with what it holds. " +
      "`--hook` is the run of git's `post-checkout` and `post-merge` hooks (`lefthook.yml`), with `--remove`: the checkout it runs in only, no table, a `REMOVED <folder>` line for each folder deleted and a `KEPT <folder>: <why>` line for each kept, on standard error."
  ),
  examples([
    { does: "The orphaned package folders of every worktree, with what may be removed" },
    { words: "--remove", does: "Deletes the ones that hold only build outputs, in every worktree" },
    { words: "--hook --remove", does: "As git's hooks run it: this checkout only, a line for each folder" }
  ])
)

/**
 * `beep leftovers <command>`.
 *
 * @category programs
 */
export const leftoversCommand = Command.make("leftovers").pipe(
  Command.withShortDescription("List what the repository's commands left on this host; remove on request"),
  Command.withDescription(
    "List the dev stacks, the worktrees merged into origin/main, the turbo run records older than a week and the orphaned package folders, and remove on request only what a dead process of this repository's own commands left, merged, clean and unused worktrees named one by one, run records older than a week, and orphaned package folders of build outputs, which git's hooks also remove unasked in their own checkout. Another session's work may be in use, so it is only listed. The pre-push hook's own leftovers are `ci leftovers`'s."
  ),
  examples([
    { words: "list", does: "Every leftover of this host" },
    { words: "stacks --remove", does: "Ends the dev stacks whose alchemy dev is gone" }
  ]),
  Command.withSubcommands([
    leftoversListCommand,
    leftoversStacksCommand,
    leftoversWorktreesCommand,
    leftoversRunsCommand,
    leftoversFoldersCommand
  ])
)
