/**
 * The rows `leftovers` lists, made from one reading of the host (`LeftoverSnapshot`) with no further read: the dev
 * stacks, the worktrees merged into `origin/main`, the turbo run records older than a week and the orphaned package
 * folders, each with whether removal on request may take it and why.
 *
 * **Details**
 *
 * The one thing not to break: another session's work is never removable. A dev stack is removable only when the
 * `alchemy dev` that started it is gone and it runs from a worktree of this repository; one whose `alchemy dev` still
 * runs may be in use and is kept. A worktree is removable only when it is merged, clean, locked by nobody, no process
 * works in it or names a file in it, and git has written nothing for it for two hours, so a worktree made a minute ago
 * for a lane not started yet is kept. Run records are removable once older than a week: turbo reads a summary back only
 * right after its run. An orphaned package folder is removable only when everything in it is a build output and no
 * process works in it or names a file in it: it waits for no quiet hours, since a checkout that took its package away
 * left it to nobody.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { clockTicksPerSecond } from "../Check/CheckRecord.schema.ts"
import { ProcStat, programOf, treeOf } from "../Check/ProcessTable.schema.ts"
import { workspaceOutputs } from "../Purge/PurgeOutputs.data.ts"
import { Leftover, LeftoverProcess, LeftoverTarget, LeftoverVerdict } from "./Leftover.schema.ts"
import type {
  LeftoverSnapshot,
  SeenFolder,
  SeenProcess,
  SeenRunRecord,
  SeenWorktree
} from "./LeftoverSnapshot.schema.ts"

/**
 * How old a run record must be before removal on request may take it: a week.
 *
 * @category constants
 */
export const runRecordAge = Duration.days(7)

/**
 * How long git must have written nothing for a merged, clean worktree before removal on request may take it: two
 * hours, the rule decided for the pre-push hook's own old leftovers, applied to the same kind of folder.
 *
 * @category constants
 */
export const quietWorktreeAge = Duration.hours(2)

/** The sidecar entry of Alchemy's local providers, in a published install or a checkout of the library. */
const sidecarEntry = /\/alchemy\/(?:lib|src)\/Local\/Sidecar\.[jt]s$/

/** The Alchemy command line's entry as a process names it: the bare word, the installed link, or its files. */
const alchemyEntry = (arg: string): boolean =>
  arg === "alchemy" ||
  Str.endsWith("/.bin/alchemy")(arg) ||
  O.isSome(Str.match(/\/alchemy\/bin\/(?:cli|alchemy)\.js$/)(arg))

/** Whether a command line runs `alchemy dev`: Alchemy's entry with `dev` as the next word. */
const runsAlchemyDev = (args: ReadonlyArray<string>): boolean =>
  A.some(A.zip(args, A.drop(args, 1)), ([arg, next]) => alchemyEntry(arg) && next === "dev")

/** Whether a command line runs Alchemy's sidecar, the one process that hosts a dev stack's local providers. */
const runsSidecar = (args: ReadonlyArray<string>): boolean =>
  A.some(args, (arg) => O.isSome(Str.match(sidecarEntry)(arg)))

/** Whether a process is part of a dev stack's start: an `alchemy dev` or a sidecar. */
const isStackProcess = (process: SeenProcess): boolean => runsAlchemyDev(process.args) || runsSidecar(process.args)

/** Whether `path` is `folder` or inside it. */
const isWithin = (input: { readonly path: string; readonly folder: string }): boolean =>
  input.path === input.folder || Str.startsWith(`${Str.replace(/\/+$/, "")(input.folder)}/`)(input.path)

/** The processes by pid. */
const byPid = (processes: ReadonlyArray<SeenProcess>): HashMap.HashMap<number, SeenProcess> =>
  HashMap.fromIterable(A.map(processes, (process) => [process.stat.pid, process] as const))

/** Whether any ancestor of a process is part of a dev stack's start; the walk stops at the table's size. */
const hasStackAncestor = (input: {
  readonly process: SeenProcess
  readonly table: HashMap.HashMap<number, SeenProcess>
  readonly size: number
}): boolean => {
  let parent = HashMap.get(input.table, input.process.stat.ppid)
  let steps = 0
  while (O.isSome(parent) && steps < input.size) {
    if (isStackProcess(parent.value)) return true
    parent = HashMap.get(input.table, parent.value.stat.ppid)
    steps += 1
  }
  return false
}

/**
 * The first process of each dev stack: an `alchemy dev`, or a sidecar whose `alchemy dev` is gone, with no part of a
 * stack's start above it. The command reads the memory of these and their descendants only.
 *
 * @category getters
 */
export const stackRoots = (processes: ReadonlyArray<SeenProcess>): ReadonlyArray<SeenProcess> => {
  const table = byPid(processes)
  return A.filter(
    processes,
    (process) => isStackProcess(process) && !hasStackAncestor({ process, table, size: processes.length })
  )
}

/**
 * A process and every one descended from it, the process first.
 *
 * @category getters
 */
export const stackOf = (input: {
  readonly processes: ReadonlyArray<SeenProcess>
  readonly root: number
}): ReadonlyArray<SeenProcess> => {
  const table = byPid(input.processes)
  return A.filterMap(
    treeOf({ stats: A.map(input.processes, (process) => ProcStat.make(process.stat)), root: input.root }),
    Filter.fromPredicateOption((stat) => HashMap.get(table, stat.pid))
  )
}

/** The program a process runs, as a check record names it. */
const programName = (process: SeenProcess): string =>
  programOf({
    name: process.stat.name,
    cmdline: O.some(
      A.join(
        A.map(process.args, (arg) => `${arg}\u0000`),
        ""
      )
    )
  })

/** The folder before `/node_modules/` in an argument that names an installed file, which is the checkout it is from. */
const checkoutOfArgument = (arg: string): O.Option<string> =>
  O.flatMap(Str.indexOf("/node_modules/")(arg), (at) => (at > 0 ? O.some(Str.slice(0, at)(arg)) : O.none()))

/** The worktree of this repository a folder is in, the one deepest when several hold it. */
const worktreeHolding = (input: {
  readonly worktrees: ReadonlyArray<SeenWorktree>
  readonly folder: string
}): O.Option<SeenWorktree> =>
  A.reduce(
    A.filter(
      input.worktrees,
      (worktree) =>
        !worktree.entry.bare &&
        !worktree.entry.prunable &&
        isWithin({ path: input.folder, folder: worktree.entry.path })
    ),
    O.none<SeenWorktree>(),
    (deepest, worktree) =>
      O.isSome(deepest) && deepest.value.entry.path.length >= worktree.entry.path.length ? deepest : O.some(worktree)
  )

/** The worktree a stack runs from: the one its first process works in, else the one its Alchemy files are from. */
const stackWorktree = (input: {
  readonly worktrees: ReadonlyArray<SeenWorktree>
  readonly root: SeenProcess
}): O.Option<SeenWorktree> =>
  input.root.cwd.pipe(
    O.flatMap((folder) => worktreeHolding({ worktrees: input.worktrees, folder })),
    O.orElse(() =>
      A.findFirst(input.root.args, (arg) =>
        O.flatMap(checkoutOfArgument(arg), (folder) => worktreeHolding({ worktrees: input.worktrees, folder }))
      )
    )
  )

/** How long ago a process started, from the host's uptime; none when the uptime was not read. */
const processAge = (input: { readonly uptimeSeconds: O.Option<number>; readonly startTicks: number }) =>
  O.map(input.uptimeSeconds, (uptime) =>
    Duration.millis(Math.max(0, Math.round((uptime - input.startTicks / clockTicksPerSecond) * 1000)))
  )

/** How long ago a time was, never below zero. */
const since = (input: { readonly now: DateTime.Utc; readonly then: DateTime.Utc }): Duration.Duration =>
  input.then.pipe(DateTime.distance(input.now), Duration.max(Duration.zero))

/** One dev stack as a leftover, from its first process. */
const stackLeftover = (input: { readonly snapshot: LeftoverSnapshot; readonly root: SeenProcess }): Leftover => {
  const { snapshot, root } = input
  const processes = stackOf({ processes: snapshot.processes, root: root.stat.pid })
  const resident = A.filterMap(
    processes,
    Filter.fromPredicateOption((process: SeenProcess) => process.residentKib)
  )
  const worktree = stackWorktree({ worktrees: snapshot.worktrees, root })
  const supervised = runsAlchemyDev(root.args)
  const group = root.stat.group >= 1 ? root.stat.group : root.stat.pid
  const verdict = supervised
    ? LeftoverVerdict.cases.Kept.make({
        why: `its alchemy dev (pid ${root.stat.pid}) still runs, so it may be in use: stop it where it was started`
      })
    : O.match(worktree, {
        onNone: () =>
          LeftoverVerdict.cases.Kept.make({
            why: "its alchemy dev is gone, but it runs from no worktree of this repository: another checkout's to judge"
          }),
        onSome: () =>
          LeftoverVerdict.cases.Removable.make({
            why:
              group === root.stat.pid
                ? `its alchemy dev is gone, so nothing will stop it: removal ends its process group ${group}`
                : `its alchemy dev is gone, so nothing will stop it: removal ends its ${processes.length} processes`
          })
      })
  return Leftover.make({
    kind: "DevStack",
    where: worktree.pipe(
      O.map((found) => found.entry.path),
      O.orElse(() => root.cwd),
      O.getOrElse(() => "(folder not readable)")
    ),
    owner: O.some(
      supervised
        ? `pid ${root.stat.pid} ${programName(root)}, running`
        : `its alchemy dev is gone; sidecar pid ${root.stat.pid}`
    ),
    size: A.isReadonlyArrayNonEmpty(resident) ? O.some(ByteSize.kibibytes(Num.sumAll(resident))) : O.none(),
    age: processAge({ uptimeSeconds: snapshot.uptimeSeconds, startTicks: root.stat.startTicks }),
    target: LeftoverTarget.cases.Processes.make({
      group,
      processes: A.map(processes, (process) =>
        LeftoverProcess.make({
          pid: process.stat.pid,
          startTicks: process.stat.startTicks,
          program: programName(process)
        })
      )
    }),
    verdict
  })
}

/**
 * The dev stacks running on the host, each with the worktree it runs from and the processes that run it.
 *
 * @category getters
 */
export const devStackLeftovers = (snapshot: LeftoverSnapshot): ReadonlyArray<Leftover> =>
  A.map(stackRoots(snapshot.processes), (root) => stackLeftover({ snapshot, root }))

/**
 * The command reading the host and every process it descends from: the `bun run` that started it and the shell that
 * was typed into. Each carries the command's own words, so a worktree named for removal is on their command lines.
 */
const startersOf = (snapshot: LeftoverSnapshot): ReadonlyArray<number> => {
  const parents = HashMap.fromIterable(
    A.map(snapshot.processes, (process) => [process.stat.pid, process.stat.ppid] as const)
  )
  const climb = (at: { readonly pid: number; readonly seen: ReadonlyArray<number> }): ReadonlyArray<number> =>
    A.contains(at.seen, at.pid)
      ? at.seen
      : parents.pipe(
          HashMap.get(at.pid),
          O.match({
            onNone: () => A.append(at.seen, at.pid),
            onSome: (parent) => climb({ pid: parent, seen: A.append(at.seen, at.pid) })
          })
        )
  return climb({ pid: snapshot.self, seen: [] })
}

/**
 * The processes that work in a folder or name a file in it. The command reading the host is left out, and so are the
 * words of the processes that started it: naming a worktree to remove is not a use of it. A starter that works in
 * the folder still counts.
 */
const usersOf = (input: {
  readonly snapshot: LeftoverSnapshot
  readonly folder: string
}): ReadonlyArray<SeenProcess> => {
  const starters = startersOf(input.snapshot)
  return A.filter(
    input.snapshot.processes,
    (process) =>
      process.stat.pid !== input.snapshot.self &&
      (O.exists(process.cwd, (cwd) => isWithin({ path: cwd, folder: input.folder })) ||
        (!A.contains(starters, process.stat.pid) &&
          A.some(process.args, (arg) => isWithin({ path: arg, folder: input.folder }))))
  )
}

/** That a folder is in use, naming the first three of the processes that work in it. */
const inUse = (users: A.NonEmptyReadonlyArray<SeenProcess>): string =>
  `in use: ${A.join(
    A.map(A.take(users, 3), (user) => `pid ${user.stat.pid} ${programName(user)}`),
    ", "
  )}${users.length > 3 ? ` and ${users.length - 3} more` : ""} work in it`

/** A merged worktree is kept when dirty, recently touched or unreadable. */
const changesOrAgeStop = ({
  snapshot,
  worktree
}: {
  readonly snapshot: LeftoverSnapshot
  readonly worktree: SeenWorktree
}): O.Option<string> => {
  if (O.isNone(worktree.changes)) return O.some("git status could not be read in it, so its changes are unknown")
  if (worktree.changes.value > 0)
    return O.some(`${worktree.changes.value} file${worktree.changes.value === 1 ? "" : "s"} changed or untracked in it`)
  if (O.isNone(worktree.touched)) return O.some("when git last wrote to it could not be read")
  const quiet = since({ now: snapshot.now, then: worktree.touched.value })
  if (Duration.isLessThan(quiet, quietWorktreeAge))
    return O.some(`git wrote to it ${Math.floor(Duration.toMinutes(quiet))} min ago, so it may be about to be used`)
  return O.none<string>()
}

/** Why a merged worktree is kept, or none when removal on request may take it. */
const keptBecause = (input: { readonly snapshot: LeftoverSnapshot; readonly worktree: SeenWorktree }) => {
  const { snapshot, worktree } = input
  const users = usersOf({ snapshot, folder: worktree.entry.path })
  if (O.isSome(worktree.entry.locked))
    return O.some(
      Str.isNonEmpty(worktree.entry.locked.value)
        ? `git has it locked: ${worktree.entry.locked.value}`
        : "git has it locked"
    )
  if (A.isReadonlyArrayNonEmpty(users)) return O.some(inUse(users))
  return changesOrAgeStop(input)
}

/** One merged worktree as a leftover. */
const worktreeLeftover = (input: {
  readonly snapshot: LeftoverSnapshot
  readonly worktree: SeenWorktree
}): Leftover => {
  const { entry } = input.worktree
  return Leftover.make({
    kind: "Worktree",
    where: entry.path,
    owner: entry.branch.pipe(
      O.match({
        onNone: () =>
          `detached at ${entry.head.pipe(
            O.map(Str.slice(0, 8)),
            O.getOrElse(() => "an unknown commit")
          )}`,
        onSome: (branch) => `branch ${branch}`
      }),
      O.some
    ),
    size: O.none(),
    age: O.map(input.worktree.touched, (then) => since({ now: input.snapshot.now, then })),
    target: LeftoverTarget.cases.Worktree.make({ path: entry.path }),
    verdict: O.match(keptBecause(input), {
      onNone: () =>
        LeftoverVerdict.cases.Removable.make({
          why: "merged into origin/main, no change, no process in it, untouched for two hours: name it to remove it"
        }),
      onSome: (why) => LeftoverVerdict.cases.Kept.make({ why })
    })
  })
}

/**
 * The linked worktrees whose HEAD is merged into `origin/main`. The main worktree, a bare repository and one whose
 * folder is gone are never listed; one not merged is not a leftover.
 *
 * @category getters
 */
export const worktreeLeftovers = (snapshot: LeftoverSnapshot): ReadonlyArray<Leftover> =>
  A.map(
    A.filter(
      snapshot.worktrees,
      (worktree) => !worktree.primary && !worktree.entry.bare && !worktree.entry.prunable && worktree.merged
    ),
    (worktree) => worktreeLeftover({ snapshot, worktree })
  )

/** One worktree's old run records as a leftover. */
const runRecordsLeftover = (input: {
  readonly now: DateTime.Utc
  readonly worktree: string
  readonly records: A.NonEmptyReadonlyArray<SeenRunRecord>
}): Leftover => {
  const count = input.records.length
  const oldest = A.reduce(input.records, A.headNonEmpty(input.records).modified, (first, record) =>
    DateTime.min(first, record.modified)
  )
  return Leftover.make({
    kind: "RunRecords",
    where: `${input.worktree}/.turbo/runs`,
    owner: O.none(),
    size: O.some(A.reduce(input.records, ByteSize.zero, (sum, record) => ByteSize.sum(sum, record.size))),
    age: O.some(since({ now: input.now, then: oldest })),
    target: LeftoverTarget.cases.Files.make({ paths: A.map(input.records, (record) => record.path) }),
    verdict: LeftoverVerdict.cases.Removable.make({
      why: `${count} of turbo's run summaries older than a week; turbo reads one back only right after its run`
    })
  })
}

/**
 * Each worktree's turbo run records older than a week, one row a worktree; a worktree with none is not listed.
 *
 * @category getters
 */
export const runRecordLeftovers = (snapshot: LeftoverSnapshot): ReadonlyArray<Leftover> => {
  const old = A.filter(snapshot.runRecords, (record) =>
    Duration.isGreaterThanOrEqualTo(since({ now: snapshot.now, then: record.modified }), runRecordAge)
  )
  const worktrees = A.dedupe(A.map(old, (record) => record.worktree))
  return A.filterMap(
    worktrees,
    Filter.fromPredicateOption((worktree) =>
      O.map(
        A.match(
          A.filter(old, (record) => record.worktree === worktree),
          { onEmpty: () => O.none(), onNonEmpty: O.some }
        ),
        (records) => runRecordsLeftover({ now: snapshot.now, worktree, records })
      )
    )
  )
}

/**
 * Whether a path from a workspace's folder is a build output: one of the outputs `bun run beep purge` removes, in the
 * folder itself or in a folder inside it.
 *
 * @category predicates
 */
export const isBuildOutput = (relative: string): boolean =>
  A.some(workspaceOutputs, (output) => relative === output || Str.endsWith(`/${output}`)(relative))

/** Whether a folder holds a `package.json` outside its build outputs, its own or a package's inside it. */
const holdsManifest = (folder: SeenFolder): boolean =>
  A.some(folder.holds, (held) => held === "package.json" || Str.endsWith("/package.json")(held))

/** One orphaned package folder as a leftover. */
const orphanFolderLeftover = (input: {
  readonly snapshot: LeftoverSnapshot
  readonly folder: SeenFolder
}): Leftover => {
  const { snapshot, folder } = input
  const users = usersOf({ snapshot, folder: folder.path })
  const more = folder.holds.length - 3
  return Leftover.make({
    kind: "OrphanFolder",
    where: folder.path,
    owner: O.none(),
    size: O.none(),
    age: O.none(),
    target: LeftoverTarget.cases.Folder.make({ worktree: folder.worktree, path: folder.path }),
    verdict: A.isReadonlyArrayNonEmpty(folder.holds)
      ? LeftoverVerdict.cases.Kept.make({
          why: `holds more than build outputs: ${A.join(A.take(folder.holds, 3), ", ")}${more > 0 ? ` and ${more} more` : ""}`
        })
      : A.isReadonlyArrayNonEmpty(users)
        ? LeftoverVerdict.cases.Kept.make({ why: inUse(users) })
        : LeftoverVerdict.cases.Removable.make({
            why: "no tracked file, no package.json, only build outputs and no process in it: what a checkout left of a package"
          })
  })
}

/**
 * The orphaned package folders: each folder under a `workspaces` glob that holds no tracked file and no
 * `package.json`, its own or a package's inside it. One inside another is the outer one's, and is not listed twice.
 *
 * @category getters
 */
export const orphanFolderLeftovers = (snapshot: LeftoverSnapshot): ReadonlyArray<Leftover> => {
  const orphans = A.filter(snapshot.folders, (folder) => !holdsManifest(folder))
  return A.map(
    A.filter(
      orphans,
      (folder) =>
        !A.some(
          orphans,
          (outer) =>
            outer.worktree === folder.worktree &&
            outer.path !== folder.path &&
            isWithin({ path: folder.path, folder: outer.path })
        )
    ),
    (folder) => orphanFolderLeftover({ snapshot, folder })
  )
}

/**
 * Every leftover the host holds: the dev stacks, then the merged worktrees, then the old run records, then the
 * orphaned package folders.
 *
 * @category getters
 */
export const leftoversOf = (snapshot: LeftoverSnapshot): ReadonlyArray<Leftover> => [
  ...devStackLeftovers(snapshot),
  ...worktreeLeftovers(snapshot),
  ...runRecordLeftovers(snapshot),
  ...orphanFolderLeftovers(snapshot)
]
