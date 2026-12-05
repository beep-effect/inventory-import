/**
 * The pre-push hook's leases (`PrePushLeases.schema.ts`, `PrePushLeases.service.ts`): a lease's name spells its
 * owner and nothing else decodes as one; an owner is gone only when its boot, pid or start time proves it; the mount
 * table tells a tmpfs from a disk; the sweep removes exactly the dead leases' folders and refs; a lease's folder and
 * ref go when its scope ends; and the old unmarked folders are attributed and kept by the decision's rules.
 *
 * **Details**
 *
 * Every case makes its own repository, home and `/proc` in its fixture: no case reads the real cache, temporary
 * folders, processes or refs, and no process is started or signalled but git.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import type { ProcStat } from "../src/commands/Check/ProcessTable.schema.ts"
import { fileSystemAt, mountsOf, procStatOf } from "../src/commands/Check/ProcessTable.schema.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { passLine } from "../src/commands/Ci/PrePush.task.ts"
import {
  LegacyFolder,
  LegacyRef,
  PrePushLease,
  PrePushLeaseName,
  isPushHook,
  leaseVerdictOf,
  legacyKeptFor,
  legacyKindOf,
  legacyRefKeptFor
} from "../src/commands/Ci/PrePushLeases.schema.ts"
import { PrePushLeases } from "../src/commands/Ci/PrePushLeases.service.ts"
import type { FixtureProcess } from "./support/proc.ts"
import { procFiles, statLine, writeProc } from "./support/proc.ts"
import { inGitTree } from "./support/tree.ts"

/** The fixture's boot, as `/proc/sys/kernel/random/boot_id` holds it, and its PID namespace. */
const boot = "a9c2f0cf"
const namespace = 4026531836

/** A stat a test hands the verdict: the pid and the tick it started at. */
const statOf = (input: { readonly pid: number; readonly start: number }): ProcStat =>
  O.getOrThrow(procStatOf(statLine({ pid: input.pid, name: "bun", ppid: 1, start: input.start })))

const decodeName = S.decodeOption(PrePushLeaseName)
const encodeName = S.encodeSync(PrePushLeaseName)

describe("a lease's name", () => {
  it("round-trips its owner, and nothing else is taken for a lease", () => {
    const lease = O.getOrThrow(decodeName("a9c2f0cf-4026531836-1234-98765-k3"))
    expect(lease).toEqual(PrePushLease.make({ boot, namespace, pid: 1234, startTicks: 98765, nonce: "k3" }))
    expect(encodeName(lease)).toBe("a9c2f0cf-4026531836-1234-98765-k3")
    expect(
      A.map(
        [
          "beep-base-3F6hYV",
          "beep-pre-push-1QGsh1",
          "1234-abc",
          "nolease-1234-k3",
          "A9C2F0CF-4026531836-1234-98765-k3",
          "a9c2f0cf-4026531836-1234-98765-",
          "a9c2f0cf-4026531836-01234-98765-k3",
          "a9c2f0cf-4026531836-1234-98765-k3/x"
        ],
        (name) => O.isSome(decodeName(name))
      )
    ).toEqual([false, false, false, false, false, false, false, false])
  })
})

describe("a lease's owner", () => {
  const lease = PrePushLease.make({ boot, namespace, pid: 200, startTicks: 7000, nonce: "k3" })
  const here = O.some({ boot, namespace })

  it("is alive only while its pid has the start time it was stamped with, on the same boot and namespace", () => {
    const verdict = (input: { readonly owner: O.Option<ProcStat>; readonly gone: boolean }) =>
      leaseVerdictOf({ lease, here, owner: input.owner, gone: input.gone }).state
    expect(verdict({ owner: O.some(statOf({ pid: 200, start: 7000 })), gone: false })).toBe("Live")
    expect(verdict({ owner: O.some(statOf({ pid: 200, start: 9000 })), gone: false })).toBe("Dead")
    expect(verdict({ owner: O.none(), gone: true })).toBe("Dead")
    // A pid that could not be read but whose folder is there proves nothing.
    expect(verdict({ owner: O.none(), gone: false })).toBe("Unknown")
  })

  it("is gone when it ran in another boot, and doubted in another namespace or without /proc", () => {
    const live = O.some(statOf({ pid: 200, start: 7000 }))
    expect(
      leaseVerdictOf({ lease, here: O.some({ boot: "0badbeef", namespace }), owner: live, gone: false }).state
    ).toBe("Dead")
    expect(
      leaseVerdictOf({ lease, here: O.some({ boot, namespace: 4026532000 }), owner: O.none(), gone: true }).state
    ).toBe("Unknown")
    expect(leaseVerdictOf({ lease, here: O.none(), owner: O.none(), gone: true }).state).toBe("Unknown")
  })
})

describe("the file system of a folder", () => {
  const mounts = mountsOf(
    A.join(
      [
        "22 1 8:1 / / rw,relatime shared:1 - btrfs /dev/sda1 rw",
        "30 22 0:30 / /tmp rw,nosuid shared:5 - tmpfs tmpfs rw",
        "31 22 8:1 /home /people rw,relatime shared:6 - btrfs /dev/sda1 rw",
        "32 31 0:32 / /people/u/.cache rw - tmpfs tmpfs rw",
        "33 22 0:33 / /work/with\\040space rw - ext4 /dev/sdb1 rw",
        ""
      ],
      "\n"
    )
  )

  it("is that of the longest mount point that holds it, on whole folder names", () => {
    expect(fileSystemAt({ mounts, path: "/tmp/beep" })).toEqual(O.some("tmpfs"))
    expect(fileSystemAt({ mounts, path: "/people/v/.cache/beep" })).toEqual(O.some("btrfs"))
    expect(fileSystemAt({ mounts, path: "/people/u/.cache/beep/pre-push" })).toEqual(O.some("tmpfs"))
    expect(fileSystemAt({ mounts, path: "/peoplex/u" })).toEqual(O.some("btrfs"))
    expect(fileSystemAt({ mounts, path: "/work/with space/x" })).toEqual(O.some("ext4"))
    expect(fileSystemAt({ mounts: [], path: "/work" })).toEqual(O.none())
  })
})

describe("the hook's old folders", () => {
  const now = DateTime.makeUnsafe("2099-01-01T12:00:00Z")
  const hoursAgo = (hours: number) => O.some(DateTime.subtract(now, { hours }))
  const clone = LegacyFolder.make({
    kind: "Clone",
    folder: "/work/tmp/beep-pre-push-AbC123",
    modified: hoursAgo(3),
    kib: O.none(),
    ours: true,
    inUse: false
  })

  it("are named as the hook before leases named them", () => {
    expect(
      A.map(
        ["beep-pre-push-1QGsh1", "beep-base-3F6hYV", "beep-baseline-x9Y8z7", "beep-draft-ab12", "beep-base-"],
        (name) => legacyKindOf(name)
      )
    ).toEqual([O.some("Clone"), O.some("Base"), O.some("Baseline"), O.none(), O.none()])
  })

  it("go only when they are this repository's hook's, no process works inside, and two hours passed", () => {
    expect(legacyKeptFor({ entry: clone, now, hooks: [] })).toEqual(O.none())
    expect(O.isSome(legacyKeptFor({ entry: LegacyFolder.make({ ...clone, ours: false }), now, hooks: [] }))).toBe(true)
    expect(O.isSome(legacyKeptFor({ entry: LegacyFolder.make({ ...clone, inUse: true }), now, hooks: [] }))).toBe(true)
    expect(
      O.isSome(legacyKeptFor({ entry: LegacyFolder.make({ ...clone, modified: hoursAgo(1) }), now, hooks: [] }))
    ).toBe(true)
    expect(
      O.isSome(legacyKeptFor({ entry: LegacyFolder.make({ ...clone, modified: O.none() }), now, hooks: [] }))
    ).toBe(true)
    // An empty base folder is kept while any hook runs: nothing works inside it even while its hook lives.
    const base = LegacyFolder.make({ ...clone, kind: "Base", folder: "/work/tmp/beep-base-3F6hYV" })
    expect(O.isSome(legacyKeptFor({ entry: base, now, hooks: [4242] }))).toBe(true)
    expect(legacyKeptFor({ entry: base, now, hooks: [] })).toEqual(O.none())
  })

  it("leave their base ref while a hook runs, while the base folder is kept, or for two hours", () => {
    const ref = LegacyRef.make({
      ref: "refs/beep/pre-push/beep-base-3F6hYV",
      folder: O.none(),
      modified: hoursAgo(5)
    })
    expect(legacyRefKeptFor({ ref, now, hooks: [], folderKept: false })).toEqual(O.none())
    expect(O.isSome(legacyRefKeptFor({ ref, now, hooks: [4242], folderKept: false }))).toBe(true)
    expect(O.isSome(legacyRefKeptFor({ ref, now, hooks: [], folderKept: true }))).toBe(true)
    expect(
      O.isSome(
        legacyRefKeptFor({ ref: LegacyRef.make({ ...ref, modified: hoursAgo(1) }), now, hooks: [], folderKept: false })
      )
    ).toBe(true)
  })

  it("count a pre-push hook running by its command line", () => {
    const line = (words: ReadonlyArray<string>) =>
      A.join(
        A.map(words, (word) => `${word}\u0000`),
        ""
      )
    expect(isPushHook(line(["bun", ".lefthook/pre-push/publication", "origin", "url"]))).toBe(true)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "ci", "preflight", "HEAD"]))).toBe(true)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "ci", "leftovers"]))).toBe(false)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "check", "run", "--", "turbo", "run", "pre-push"]))).toBe(false)
  })
})

describe("the line a passing push ends on", () => {
  it("says its minutes, and over ten minutes how to check that the push landed", () => {
    const at = { destination: "refs/heads/work", head: "h", base: "b", tree: "t", remote: "origin" }
    expect(passLine({ ...at, minutes: 4.4 })).toBe("PASS preflight refs/heads/work: head=h base=b tree=t in 4 min")
    expect(passLine({ ...at, minutes: 26 })).toContain("in 26 min. The check took over ten minutes.")
    expect(passLine({ ...at, minutes: 26 })).toContain("run git ls-remote origin refs/heads/work before pushing again.")
  })
})

/** The fixture's processes: this one (pid 100), a live owner (200), and pid 400, reused since its lease was made. */
const processes: ReadonlyArray<FixtureProcess> = [
  { pid: 100, name: "bun", ppid: 1, start: 5000 },
  { pid: 200, name: "bun", ppid: 1, start: 7000 },
  { pid: 400, name: "bun", ppid: 1, start: 9000 }
]

/** A mount table where everything is on one disk. */
const onDisk = "22 1 8:1 / / rw,relatime shared:1 - ext4 /dev/sda1 rw\n"

/** What a case's body needs: the leases over its fixture, its files and a scope. */
type Needs = PrePushLeases | FileSystem.FileSystem | Path.Path | Scope.Scope

/** What one opened lease left: its name, whether its `tmp` was there, whether its folder outlived it, the refs left. */
interface Opened {
  readonly name: string
  readonly there: boolean
  readonly after: boolean
  readonly refs: string
}

/** What a case is given: its repository's root, its cache, and git run in its repository. */
interface Fixture {
  readonly root: string
  readonly cache: string
  readonly git: (args: ReadonlyArray<string>) => Effect.Effect<string, unknown>
}

/**
 * Runs `body` in a git repository of its own with a fixture `/proc`, a cache in the fixture (on a tmpfs when
 * `memoryCache`, on one disk with everything else otherwise), and the leases over them; nothing of the host is read.
 */
const withLeases = <A, E>(input: {
  readonly memoryCache: boolean
  readonly body: (fixture: Fixture) => Effect.Effect<A, E, Needs>
}) =>
  inGitTree(
    {},
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const repo = yield* Repo
      // The fixture's variables replace the host's: git is still found on the host's PATH.
      const hostPath = yield* Config.String("PATH")
      const root = yield* fs.realPath(repo.root)
      const proc = path.join(root, ".fixture-proc")
      const cache = path.join(root, ".fixture-cache")
      yield* fs.makeDirectory(cache, { recursive: true })
      yield* writeProc({
        root: proc,
        files: R.union(
          procFiles({ processes }),
          {
            "sys/kernel/random/boot_id": `${boot}-1111-2222-3333-444455556666\n`,
            "self/mountinfo": input.memoryCache ? `${onDisk}40 22 0:40 / ${cache} rw - tmpfs tmpfs rw\n` : onDisk
          },
          (_, given) => given
        )
      })
      yield* fs.makeDirectory(path.join(proc, "self", "ns"), { recursive: true })
      yield* fs.symlink(`pid:[${namespace}]`, path.join(proc, "self", "ns", "pid"))
      const git = (args: ReadonlyArray<string>) =>
        repo.run("git", args).pipe(Effect.map((answer) => Str.trim(answer.stdout)))
      const leases = PrePushLeases.layer.pipe(Layer.provide(ProcessTable.layerAt({ procRoot: proc, self: 100 })))
      return yield* input.body({ root, cache, git }).pipe(
        Effect.provide(leases),
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            XDG_CACHE_HOME: cache,
            HOME: path.join(root, ".fixture-home"),
            PATH: hostPath
          })
        )
      )
    })
  )

describe("the sweep at a hook's start", () => {
  it.effect(
    "removes exactly the dead leases' folders and refs, and leaves the live, the doubtful and what is no lease",
    () =>
      withLeases({
        memoryCache: false,
        body: Effect.fnUntraced(function* ({ git }: Fixture): Effect.fn.Return<void, unknown, Needs> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const leases = yield* PrePushLeases
          const home = yield* leases.home
          const live = `${boot}-${namespace}-200-7000-k3`
          const gone = `${boot}-${namespace}-300-5555-aa`
          const reused = `${boot}-${namespace}-400-1234-bb`
          const earlierBoot = `0badbeef-${namespace}-200-7000-cc`
          const elsewhere = `${boot}-4026532000-300-5555-dd`
          yield* Effect.forEach(
            [live, gone, reused, elsewhere, "beep-pre-push-AbC123"],
            (name) => fs.makeDirectory(path.join(home.folder, name, "tmp"), { recursive: true }),
            { concurrency: 1, discard: true }
          )
          yield* Effect.forEach(
            [live, gone, earlierBoot, "beep-base-Xy12Ab"],
            (name) => git(["update-ref", `refs/beep/pre-push/${name}`, "HEAD"]),
            { concurrency: 1, discard: true }
          )
          const report = yield* leases.sweep
          const left = yield* fs.readDirectory(home.folder)
          const refs = yield* git(["for-each-ref", "--format=%(refname)", "refs/beep/pre-push/"])
          expect({ leftovers: report.leftovers, folders: report.folders, refs: report.refs }).toEqual({
            leftovers: 3,
            folders: 2,
            refs: 2
          })
          expect(report.kept).toHaveLength(1)
          expect(A.sort(left, Order.String)).toEqual(A.sort([live, elsewhere, "beep-pre-push-AbC123"], Order.String))
          expect(Str.split("\n")(refs)).toEqual([
            "refs/beep/pre-push/a9c2f0cf-4026531836-200-7000-k3",
            "refs/beep/pre-push/beep-base-Xy12Ab"
          ])
        })
      })
  )
})

describe("a lease's folder", () => {
  it.effect("is refused on a tmpfs, with a sentence that names the folder and XDG_CACHE_HOME", () =>
    withLeases({
      memoryCache: true,
      body: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const leases = yield* PrePushLeases
        const refused = yield* Effect.flip(leases.home)
        expect(refused.message).toContain("is on a tmpfs, where a checkout is held in memory")
        expect(refused.message).toContain("Set XDG_CACHE_HOME to a folder on disk")
      })
    })
  )

  it.effect("and its ref are gone when its scope ends, on success and on failure, and its name is its owner's", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ git }: Fixture): Effect.fn.Return<void, unknown, Needs> {
        const fs = yield* FileSystem.FileSystem
        const leases = yield* PrePushLeases
        const opened = Effect.fnUntraced(function* (input: {
          readonly fails: boolean
        }): Effect.fn.Return<Opened, unknown> {
          const scope = yield* Scope.make()
          const lease = yield* Scope.provide(scope)(leases.open)
          yield* git(["update-ref", lease.ref, "HEAD"])
          const there = yield* fs.exists(lease.tmp)
          yield* Scope.close(scope, input.fails ? Exit.fail("the push failed") : Exit.void)
          const after = yield* fs.exists(lease.folder)
          const refs = yield* git(["for-each-ref", "--format=%(refname)", "refs/beep/pre-push/"])
          return { name: lease.name, there, after, refs }
        })
        const passed = yield* opened({ fails: false })
        const failed = yield* opened({ fails: true })
        expect([passed.there, passed.after, passed.refs]).toEqual([true, false, ""])
        expect([failed.there, failed.after, failed.refs]).toEqual([true, false, ""])
        const owner = O.getOrThrow(decodeName(passed.name))
        expect([owner.pid, owner.startTicks, owner.boot, owner.namespace]).toEqual([100, 5000, boot, namespace])
      })
    })
  )
})

describe("the listing of leftovers", () => {
  it.effect("names an old clone as this repository's only when its alternates name these objects", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root, git }: Fixture): Effect.fn.Return<void, unknown, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const temporary = path.join(root, ".fixture-tmp")
        const objects = yield* fs.realPath(path.join(root, ".git", "objects"))
        const alternates = (input: { readonly folder: string; readonly names: string }) =>
          fs
            .makeDirectory(path.join(temporary, input.folder, ".git", "objects", "info"), { recursive: true })
            .pipe(
              Effect.andThen(
                fs.writeFileString(
                  path.join(temporary, input.folder, ".git", "objects", "info", "alternates"),
                  input.names
                )
              )
            )
        yield* alternates({ folder: "beep-pre-push-AbC123", names: `${objects}\n` })
        yield* alternates({ folder: "beep-pre-push-Zz9999", names: "/work/other/.git/objects\n" })
        yield* fs.makeDirectory(path.join(temporary, "beep-base-Xy12Ab"))
        yield* git(["update-ref", "refs/beep/pre-push/beep-base-Xy12Ab", "HEAD"])
        const found = yield* leases.leftovers({ legacyIn: [temporary], measure: false })
        const byFolder = (name: string) =>
          A.findFirst(found.legacy, (each) => each.folder === path.join(temporary, name)).pipe(
            O.map((each) => [each.kind, each.ours])
          )
        expect(byFolder("beep-pre-push-AbC123")).toEqual(O.some(["Clone", true]))
        expect(byFolder("beep-pre-push-Zz9999")).toEqual(O.some(["Clone", false]))
        expect(byFolder("beep-base-Xy12Ab")).toEqual(O.some(["Base", true]))
        expect(A.map(found.legacyRefs, (each) => [each.ref, each.folder])).toEqual([
          ["refs/beep/pre-push/beep-base-Xy12Ab", O.some(path.join(temporary, "beep-base-Xy12Ab"))]
        ])
      })
    })
  )
})
