/**
 * `bun run beep leftovers` (`Leftovers.rules.ts`, `LeftoverSnapshot.schema.ts`, `Leftovers.command.ts`), on a fixture
 * process table and a fixture git answer, never the host's own lines: git's worktree list is read stanza by stanza; a
 * dev stack whose `alchemy dev` still runs is kept and one whose `alchemy dev` is gone is removable, when it runs from
 * a worktree of this repository; a merged worktree is removable only when clean, unlocked, unused and quiet for two
 * hours; run records are removable once older than a week; and a removal takes only the rows removable, a worktree
 * only when named.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { procStatOf } from "../src/commands/Check/ProcessTable.schema.ts"
import type { Leftover } from "../src/commands/Leftovers/Leftover.schema.ts"
import { LeftoverTarget, LeftoverVerdict, leftoverTable } from "../src/commands/Leftovers/Leftover.schema.ts"
import { LeftoverHost } from "../src/commands/Leftovers/LeftoverHost.service.ts"
import {
  LeftoverSnapshot,
  SeenProcess,
  SeenRunRecord,
  SeenWorktree,
  WorktreeEntry,
  worktreeEntriesOf
} from "../src/commands/Leftovers/LeftoverSnapshot.schema.ts"
import { leftoversRuns, leftoversStacks, leftoversWorktrees } from "../src/commands/Leftovers/Leftovers.command.ts"
import {
  devStackLeftovers,
  runRecordLeftovers,
  stackRoots,
  worktreeLeftovers
} from "../src/commands/Leftovers/Leftovers.rules.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import type { FixtureProcess } from "./support/proc.ts"
import { statLine } from "./support/proc.ts"

/** When the fixture host is read. */
const now = DateTime.makeUnsafe("2026-12-05T12:00:00Z")

/** A time `hours` before the fixture's now. */
const hoursAgo = (hours: number): DateTime.Utc => DateTime.subtract(now, { hours })

/** A fixture process as the snapshot holds it. */
const seen = (input: {
  readonly process: FixtureProcess
  readonly args: ReadonlyArray<string>
  readonly cwd?: string
  readonly residentKib?: number
}): SeenProcess =>
  SeenProcess.make({
    stat: O.getOrThrow(procStatOf(statLine(input.process))),
    args: input.args,
    cwd: O.fromUndefinedOr(input.cwd),
    residentKib: O.fromUndefinedOr(input.residentKib)
  })

/** A worktree as git lists it, with what git says of it. */
const worktree = (input: {
  readonly path: string
  readonly branch?: string
  readonly primary?: boolean
  readonly merged: boolean
  readonly changes?: number
  readonly touched?: DateTime.Utc
  readonly locked?: string
}): SeenWorktree =>
  SeenWorktree.make({
    entry: WorktreeEntry.make({
      path: input.path,
      head: O.some("0123456789abcdef0123456789abcdef01234567"),
      branch: O.fromUndefinedOr(input.branch),
      bare: false,
      locked: O.fromUndefinedOr(input.locked),
      prunable: false
    }),
    primary: input.primary ?? false,
    merged: input.merged,
    changes: O.fromUndefinedOr(input.changes),
    touched: O.fromUndefinedOr(input.touched)
  })

/** The Alchemy files of a worktree's install. */
const alchemyIn = (folder: string) => ({
  cli: `${folder}/node_modules/alchemy/bin/alchemy.js`,
  sidecar: `${folder}/node_modules/alchemy/lib/Local/Sidecar.js`
})

/** The fixture's processes: a running stack in /w/a, an orphaned one in /w/b, one outside, and the command itself. */
const processes = [
  // `bun run dev` in /w/a: alchemy dev, its sidecar leading its own group, and the sidecar's workerd and Vite.
  seen({
    process: { pid: 500, name: "bun", ppid: 400, group: 500, start: 100_000 },
    args: ["bun", alchemyIn("/w/a").cli, "dev", "packages/infra/src/InventoryLocal.stack.ts"],
    cwd: "/w/a",
    residentKib: 200_000
  }),
  seen({
    process: { pid: 501, name: "bun", ppid: 500, group: 501, start: 100_100 },
    args: ["bun", "run", alchemyIn("/w/a").sidecar],
    cwd: "/w/a",
    residentKib: 300_000
  }),
  seen({
    process: { pid: 502, name: "workerd", ppid: 501, group: 501 },
    args: ["workerd", "serve"],
    residentKib: 1_000
  }),
  // A sidecar in /w/b whose alchemy dev is gone: pid 1 took it in.
  seen({
    process: { pid: 600, name: "bun", ppid: 1, group: 600, start: 50_000 },
    args: ["bun", "run", alchemyIn("/w/b").sidecar],
    cwd: "/w/b",
    residentKib: 4_000_000
  }),
  seen({
    process: { pid: 601, name: "workerd", ppid: 600, group: 600 },
    args: ["workerd", "serve"],
    residentKib: 900_000
  }),
  // A sidecar of another checkout, its alchemy dev gone too.
  seen({
    process: { pid: 700, name: "bun", ppid: 1, group: 700 },
    args: ["bun", "run", alchemyIn("/elsewhere").sidecar],
    cwd: "/elsewhere"
  }),
  // A shell working in /w/e, and the command reading the host, working in /w/g.
  seen({ process: { pid: 800, name: "zsh", ppid: 1 }, args: ["zsh"], cwd: "/w/e/src" }),
  seen({ process: { pid: 900, name: "bun", ppid: 890 }, args: ["bun", "run", "beep", "leftovers"], cwd: "/w/g" }),
  // What started the command: a shell and `bun run`, working elsewhere, whose words name /w/h, the worktree to remove.
  seen({
    process: { pid: 880, name: "zsh", ppid: 1 },
    args: ["zsh", "-c", "bun run beep leftovers worktrees --remove /w/h"],
    cwd: "/w"
  }),
  seen({
    process: { pid: 890, name: "bun", ppid: 880 },
    args: ["bun", "run", "beep", "leftovers", "worktrees", "--remove", "/w/h"],
    cwd: "/w"
  }),
  // Another session's command, whose words name /w/i: a use of it.
  seen({ process: { pid: 950, name: "bun", ppid: 1 }, args: ["bun", "test", "/w/i/src/a.test.ts"], cwd: "/w" })
]

/** The fixture's worktrees: the main one, one not merged, and merged ones in each state. */
const worktrees = [
  worktree({ path: "/w", branch: "main", primary: true, merged: true }),
  worktree({ path: "/w/a", branch: "lane-a", merged: false }),
  worktree({ path: "/w/b", branch: "lane-b", merged: true, changes: 0, touched: hoursAgo(5) }),
  worktree({ path: "/w/c", branch: "lane-c", merged: true, changes: 0, touched: hoursAgo(0.5) }),
  worktree({ path: "/w/d", branch: "lane-d", merged: true, changes: 3, touched: hoursAgo(9) }),
  worktree({ path: "/w/e", branch: "lane-e", merged: true, changes: 0, touched: hoursAgo(9) }),
  worktree({ path: "/w/f", branch: "lane-f", merged: true, changes: 0, touched: hoursAgo(9), locked: "on a stick" }),
  worktree({ path: "/w/g", merged: true, changes: 0, touched: hoursAgo(9) }),
  worktree({ path: "/w/h", branch: "lane-h", merged: true, changes: 0, touched: hoursAgo(5) }),
  worktree({ path: "/w/i", branch: "lane-i", merged: true, changes: 0, touched: hoursAgo(5) })
]

/** A run record of a worktree, written `days` before the fixture's now. */
const record = (input: { readonly worktree: string; readonly name: string; readonly days: number }) =>
  SeenRunRecord.make({
    worktree: input.worktree,
    path: `${input.worktree}/.turbo/runs/${input.name}.json`,
    size: ByteSize.bytes(1024),
    modified: DateTime.subtract(now, { days: input.days })
  })

/** The fixture host. */
const snapshot = LeftoverSnapshot.make({
  now,
  uptimeSeconds: O.some(2_000),
  self: 900,
  processes,
  worktrees,
  runRecords: [
    record({ worktree: "/w/a", name: "old", days: 8 }),
    record({ worktree: "/w/a", name: "new", days: 2 }),
    record({ worktree: "/w/b", name: "recent", days: 1 })
  ]
})

/** The row of a folder, by kind. */
const rowAt = (input: { readonly rows: ReadonlyArray<Leftover>; readonly where: string }): Leftover =>
  O.getOrThrow(A.findFirst(input.rows, (row) => row.where === input.where))

/** Whether removal on request may take a row. */
const isRemovable = (row: Leftover): boolean => LeftoverVerdict.guards.Removable(row.verdict)

describe("git's worktree list", () => {
  it("reads each stanza: the main worktree, a branch, a detached HEAD, a lock with its reason, a prunable one", () => {
    const fields = [
      "worktree /w",
      "HEAD aaaaaaaa",
      "branch refs/heads/main",
      "",
      "worktree /w/a",
      "HEAD bbbbbbbb",
      "detached",
      "locked on a stick",
      "",
      "worktree /w/gone",
      "HEAD cccccccc",
      "branch refs/heads/lane-gone",
      "prunable gitdir file points to non-existent location",
      "",
      ""
    ]
    const text = A.join(fields, "\u0000")
    const entries = worktreeEntriesOf(text)
    expect(A.map(entries, (entry) => entry.path)).toEqual(["/w", "/w/a", "/w/gone"])
    expect(A.map(entries, (entry) => entry.branch)).toEqual([O.some("main"), O.none(), O.some("lane-gone")])
    expect(A.map(entries, (entry) => entry.locked)).toEqual([O.none(), O.some("on a stick"), O.none()])
    expect(A.map(entries, (entry) => entry.prunable)).toEqual([false, false, true])
    expect(worktreeEntriesOf("")).toEqual([])
  })
})

describe("dev stacks", () => {
  it("finds each stack's first process: an alchemy dev, or a sidecar whose alchemy dev is gone", () => {
    expect(A.map(stackRoots(processes), (process) => process.stat.pid)).toEqual([500, 600, 700])
  })

  it("keeps a stack whose alchemy dev runs, with its worktree, every process, its memory and its age", () => {
    const row = rowAt({ rows: devStackLeftovers(snapshot), where: "/w/a" })
    expect(isRemovable(row)).toBe(false)
    expect(O.getOrThrow(row.owner)).toContain("pid 500")
    expect(row.size).toEqual(O.some(ByteSize.kibibytes(501_000)))
    expect(row.age).toEqual(O.some(Duration.seconds(1_000)))
    expect(LeftoverTarget.guards.Processes(row.target) ? A.map(row.target.processes, (p) => p.pid) : []).toEqual([
      500, 501, 502
    ])
  })

  it("may remove a sidecar whose alchemy dev is gone, by its process group, when it runs from this repository", () => {
    const row = rowAt({ rows: devStackLeftovers(snapshot), where: "/w/b" })
    expect(isRemovable(row)).toBe(true)
    expect(row.size).toEqual(O.some(ByteSize.kibibytes(4_900_000)))
    expect(LeftoverTarget.guards.Processes(row.target) ? row.target.group : 0).toBe(600)
  })

  it("keeps an orphaned sidecar of another checkout", () => {
    expect(isRemovable(rowAt({ rows: devStackLeftovers(snapshot), where: "/elsewhere" }))).toBe(false)
  })
})

describe("merged worktrees", () => {
  it("lists only the linked worktrees merged into origin/main", () => {
    expect(A.map(worktreeLeftovers(snapshot), (row) => row.where)).toEqual([
      "/w/b",
      "/w/c",
      "/w/d",
      "/w/e",
      "/w/f",
      "/w/g",
      "/w/h",
      "/w/i"
    ])
  })

  it("may remove one clean, unlocked, unused and quiet for two hours, the reading command not counted as a user", () => {
    const rows = worktreeLeftovers(snapshot)
    expect(A.map(rows, (row) => [row.where, isRemovable(row)])).toEqual([
      ["/w/b", false],
      ["/w/c", false],
      ["/w/d", false],
      ["/w/e", false],
      ["/w/f", false],
      ["/w/g", true],
      ["/w/h", true],
      ["/w/i", false]
    ])
    const why = (where: string) => {
      const verdict = rowAt({ rows, where }).verdict
      return verdict.why
    }
    expect(why("/w/b")).toContain("pid 600")
    expect(why("/w/c")).toContain("30 min ago")
    expect(why("/w/d")).toContain("3 files changed")
    expect(why("/w/e")).toContain("pid 800 zsh")
    expect(why("/w/f")).toContain("locked: on a stick")
    expect(why("/w/i")).toContain("pid 950")
    expect(O.getOrThrow(rowAt({ rows, where: "/w/g" }).owner)).toContain("detached at 01234567")
  })
})

describe("run records", () => {
  it("lists a worktree's records older than a week, one row a worktree, and none for a worktree with only new ones", () => {
    const rows = runRecordLeftovers(snapshot)
    expect(A.map(rows, (row) => row.where)).toEqual(["/w/a/.turbo/runs"])
    const row = rowAt({ rows, where: "/w/a/.turbo/runs" })
    expect(isRemovable(row)).toBe(true)
    expect(LeftoverTarget.guards.Files(row.target) ? row.target.paths : []).toEqual(["/w/a/.turbo/runs/old.json"])
    expect(row.age).toEqual(O.some(Duration.days(8)))
  })
})

describe("the table", () => {
  it("says when nothing is left over, and counts what removal may take", () => {
    expect(leftoverTable([])).toEqual(["Nothing is left over."])
    const lines = leftoverTable(devStackLeftovers(snapshot))
    expect(A.last(lines)).toEqual(
      O.some("3 left over; removal on request may take 1, the rest are kept for a person to decide.")
    )
  })
})

/** Runs a program on the fixture host and answers what it removed and whether it passed. */
const onFixture = Effect.fnUntraced(function* <E>(
  program: Effect.Effect<void, E, LeftoverHost | Path.Path>
): Effect.fn.Return<{
  readonly removed: ReadonlyArray<string>
  readonly passed: boolean
  readonly printed: ReadonlyArray<string>
}> {
  const removed = yield* Ref.make<ReadonlyArray<string>>([])
  const mark = yield* consoleMark
  const result = yield* Layer.build(LeftoverHost.layerOf({ snapshot, removed }).pipe(Layer.merge(Path.layer))).pipe(
    Effect.flatMap((context) => program.pipe(Effect.provideContext(context), Effect.result)),
    Effect.scoped
  )
  const [printed] = yield* linesSince(mark)
  const taken = yield* Ref.get(removed)
  return { removed: taken, passed: Result.isSuccess(result), printed: A.map(printed, String) }
})

describe("removal on request", () => {
  it.effect(
    "a listing removes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const stacks = yield* onFixture(leftoversStacks({ remove: false, json: false }))
      const runs = yield* onFixture(leftoversRuns({ remove: false, json: false }))
      const trees = yield* onFixture(leftoversWorktrees({ remove: false, worktrees: [], json: false }))
      expect([stacks.removed, runs.removed, trees.removed]).toEqual([[], [], []])
    })
  )

  it.effect(
    "ends only the stack whose alchemy dev is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { removed, passed } = yield* onFixture(leftoversStacks({ remove: true, json: false }))
      expect(passed).toBe(true)
      expect(removed).toEqual(["ended 600", "ended 601"])
    })
  )

  it.effect(
    "deletes only the run records older than a week",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { removed } = yield* onFixture(leftoversRuns({ remove: true, json: false }))
      expect(removed).toEqual(["file /w/a/.turbo/runs/old.json"])
    })
  )

  it.effect(
    "removes a worktree only when named and removable, and refuses the others named with why",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { removed, passed, printed } = yield* onFixture(
        leftoversWorktrees({ remove: true, worktrees: ["/w/h", "/w/c", "/w/a"], json: false })
      )
      expect(removed).toEqual(["worktree /w/h"])
      expect(passed).toBe(false)
      expect(printed).toContain("Not removed /w/a: it is not a worktree of this repository merged into origin/main.")
      expect(A.some(printed, Str.startsWith("Not removed /w/c: git wrote to it 30 min ago"))).toBe(true)
    })
  )

  it.effect(
    "removes no worktree when none is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { removed, passed } = yield* onFixture(leftoversWorktrees({ remove: true, worktrees: [], json: false }))
      expect(removed).toEqual([])
      expect(passed).toBe(false)
    })
  )
})
