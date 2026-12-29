/**
 * The pre-push hook's leases (`PrePushLeases.schema.ts`, `PrePushLeases.service.ts`): a lease's name spells its
 * owner and nothing else decodes as one; an owner is gone only when its boot, pid or start time proves it; the mount
 * table tells a tmpfs from a disk; the sweep removes exactly the dead leases' folders and refs; a lease's folder, ref
 * and short TMPDIR go when its scope ends; a TMPDIR goes in a sweep only when its `.beep-lease` proves whose it is and
 * that owner is gone; and the old unmarked folders are attributed and kept by the decision's rules.
 *
 * **Details**
 *
 * Every case makes its own repository, home and `/proc` in its fixture: no case reads the real cache, temporary
 * folders, processes or refs, and no process is started or signalled but git.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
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
import type { PlatformError } from "effect/PlatformError"
import * as Random from "effect/Random"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { ProcStat } from "../src/commands/Check/ProcessTable.schema.ts"
import {
  fileSystemAt,
  hangupIgnoredOf,
  isInitialPidNamespace,
  mountsOf,
  procStatOf,
  processesHiddenOf
} from "../src/commands/Check/ProcessTable.schema.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { passLine } from "../src/commands/Ci/PrePush.task.ts"
import type { HeldLease, LeaseHome } from "../src/commands/Ci/PrePushLeases.schema.ts"
import {
  LegacyFolder,
  LegacyRef,
  PrePushLease,
  PrePushLeaseName,
  fitsUnixSocket,
  isPushHook,
  leaseNameOf,
  leaseVerdictOf,
  leftoverLines,
  legacyKeptFor,
  legacyKindOf,
  legacyRefKeptFor,
  tmpFolderOf,
  tmpRootOf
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

describe("a lease's name", () => {
  it("round-trips its owner, and nothing else is taken for a lease", () => {
    const lease = O.getOrThrow(PrePushLeaseName.decodeOption("a9c2f0cf-4026531836-1234-98765-k3"))
    expect(lease).toEqual(PrePushLease.make({ boot, namespace, pid: 1234, startTicks: 98765, nonce: "k3" }))
    expect(PrePushLeaseName.encodeOption(lease)).toEqual(O.some("a9c2f0cf-4026531836-1234-98765-k3"))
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
        (name) => O.isSome(PrePushLeaseName.decodeOption(name))
      )
    ).toEqual([false, false, false, false, false, false, false, false])
  })
})

describe("a lease's owner", () => {
  const lease = PrePushLease.make({ boot, namespace, pid: 200, startTicks: 7000, nonce: "k3" })
  const here = O.some({ boot, namespace })

  it("is alive only while its pid has the start time it was stamped with, on the same boot and namespace", () => {
    const verdict = (input: { readonly owner: O.Option<ProcStat>; readonly gone: boolean }) =>
      leaseVerdictOf({ lease, here, owner: input.owner, gone: input.gone, local: true }).state
    expect(verdict({ owner: O.some(statOf({ pid: 200, start: 7000 })), gone: false })).toBe("Live")
    expect(verdict({ owner: O.some(statOf({ pid: 200, start: 9000 })), gone: false })).toBe("Dead")
    expect(verdict({ owner: O.none(), gone: true })).toBe("Dead")
    // A pid that could not be read but whose folder is there proves nothing.
    expect(verdict({ owner: O.none(), gone: false })).toBe("Unknown")
  })

  it("is gone when it ran in an earlier boot of this machine, and doubted in another namespace or without /proc", () => {
    const live = O.some(statOf({ pid: 200, start: 7000 }))
    const laterBoot = O.some({ boot: "0badbeef", namespace })
    expect(leaseVerdictOf({ lease, here: laterBoot, owner: live, gone: false, local: true }).state).toBe("Dead")
    expect(
      leaseVerdictOf({
        lease,
        here: O.some({ boot, namespace: 4026532000 }),
        owner: O.none(),
        gone: true,
        local: true
      }).state
    ).toBe("Unknown")
    expect(leaseVerdictOf({ lease, here: O.none(), owner: O.none(), gone: true, local: true }).state).toBe("Unknown")
  })

  it("is doubted when it ran in another boot and has no folder in this machine's lease home", () => {
    // Every machine's first PID namespace has the same inode, so only the home's machine key tells two machines apart.
    const laterBoot = O.some({ boot: "0badbeef", namespace })
    expect(leaseVerdictOf({ lease, here: laterBoot, owner: O.none(), gone: true, local: false }).state).toBe("Unknown")
  })
})

describe("a lease's TMPDIR", () => {
  it("counts a multibyte socket path and reserves one byte for its NUL terminator", () => {
    const atLimit = `/${Str.repeat(53)("é")}`
    assertTrue(fitsUnixSocket(atLimit))
    assertFalse(fitsUnixSocket(atLimit + "x"))
  })

  it("holds a socket a step binds in a folder of its own under it, where the lease folder's tmp did not", () => {
    const cache = "/people/someone/.cache"
    const nonce = "k3x9q2"
    const lease = leaseNameOf(PrePushLease.make({ boot, namespace, pid: 4194304, startTicks: 123456789, nonce }))
    // As the PostgreSQL of a slow test names it: a folder made under TMPDIR, and the socket in it.
    const socketUnder = (tmp: string) => `${tmp}/inventory-postgres-AbC123/.s.PGSQL.5432`
    const tmp = tmpFolderOf({ root: tmpRootOf(cache), nonce })
    strictEqual(tmp, "/people/someone/.cache/beep/t/k3x9q2")
    assertTrue(fitsUnixSocket(socketUnder(tmp)))
    assertFalse(fitsUnixSocket(socketUnder(`${cache}/beep/pre-push/0123456789abcdef/${lease}/tmp`)))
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
  const hoursAgo = (hours: number) => now.pipe(DateTime.subtract({ hours }), O.some)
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
    expect(legacyKeptFor({ entry: clone, now, hooks: [], blind: O.none() })).toEqual(O.none())
    assertSome(
      legacyKeptFor({
        entry: LegacyFolder.make(Struct.assign(clone, { ours: false })),
        now,
        hooks: [],
        blind: O.none()
      }),
      "it does not prove it is this repository's hook's"
    )
    assertSome(
      legacyKeptFor({
        entry: LegacyFolder.make(Struct.assign(clone, { inUse: true })),
        now,
        hooks: [],
        blind: O.none()
      }),
      "a process works inside it or has a path in it open"
    )
    assertSome(
      legacyKeptFor({
        entry: LegacyFolder.make(Struct.assign(clone, { modified: hoursAgo(1) })),
        now,
        hooks: [],
        blind: O.none()
      }),
      "it changed 60 min ago, under two hours"
    )
    assertSome(
      legacyKeptFor({
        entry: LegacyFolder.make(Struct.assign(clone, { modified: O.none() })),
        now,
        hooks: [],
        blind: O.none()
      }),
      "its last change could not be read"
    )
    // An empty base folder is kept while any hook runs: nothing works inside it even while its hook lives.
    const base = LegacyFolder.make(
      Struct.assign(clone, { kind: "Base", folder: "/work/tmp/beep-base-3F6hYV" } as const)
    )
    assertSome(
      legacyKeptFor({ entry: base, now, hooks: [4242], blind: O.none() }),
      "a pre-push hook is running (pid 4242)"
    )
    expect(legacyKeptFor({ entry: base, now, hooks: [], blind: O.none() })).toEqual(O.none())
    // So is a checkout: idle in its own folder while its draft's baseline, which borrows its objects, runs.
    assertSome(
      legacyKeptFor({ entry: clone, now, hooks: [4242], blind: O.none() }),
      "a pre-push hook is running (pid 4242)"
    )
  })

  it("all stay where the processes cannot be read, since none is then proved out of use", () => {
    const blind = O.some("the processes in /proc cannot be listed here")
    expect(legacyKeptFor({ entry: clone, now, hooks: [], blind })).toEqual(blind)
    const ref = LegacyRef.make({ ref: "refs/beep/pre-push/beep-base-3F6hYV", folders: [], modified: hoursAgo(5) })
    expect(legacyRefKeptFor({ ref, now, hooks: [], folderKept: false, blind })).toEqual(blind)
  })

  it("leave their base ref while a hook runs, while the base folder is kept, or for two hours", () => {
    const ref = LegacyRef.make({
      ref: "refs/beep/pre-push/beep-base-3F6hYV",
      folders: [],
      modified: hoursAgo(5)
    })
    expect(legacyRefKeptFor({ ref, now, hooks: [], folderKept: false, blind: O.none() })).toEqual(O.none())
    assertSome(
      legacyRefKeptFor({ ref, now, hooks: [4242], folderKept: false, blind: O.none() }),
      "a pre-push hook is running (pid 4242)"
    )
    assertSome(legacyRefKeptFor({ ref, now, hooks: [], folderKept: true, blind: O.none() }), "its base folder is kept")
    assertSome(
      legacyRefKeptFor({
        ref: LegacyRef.make(Struct.assign(ref, { modified: hoursAgo(1) })),
        now,
        hooks: [],
        folderKept: false,
        blind: O.none()
      }),
      "it changed 60 min ago, under two hours"
    )
  })

  it("count a pre-push hook running by its command line", () => {
    const line = (words: ReadonlyArray<string>) =>
      A.join(
        A.map(words, (word) => `${word}\u0000`),
        ""
      )
    expect(isPushHook(line(["bun", ".lefthook/pre-push/publication", "origin", "url"]))).toBe(true)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "ci", "preflight", "HEAD"]))).toBe(true)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "pr", "ready", "812"]))).toBe(true)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "pr", "open", "--title", "ready"]))).toBe(false)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "ci", "leftovers"]))).toBe(false)
    expect(isPushHook(line(["bun", "src/bin.main.ts", "check", "run", "--", "turbo", "run", "pre-push"]))).toBe(false)
  })
})

describe("what /proc can prove", () => {
  it("sees every process only from the kernel's first PID namespace", () => {
    expect(isInitialPidNamespace(4026531836)).toBe(true)
    expect(isInitialPidNamespace(4026532000)).toBe(false)
  })

  it("hides other users' processes where proc is mounted with hidepid", () => {
    const disk = "22 1 8:1 / / rw,relatime shared:1 - ext4 /dev/sda1 rw\n"
    const proc = (options: string) =>
      `${disk}23 1 0:22 / /proc rw,nosuid,nodev,noexec shared:5 - proc proc ${options}\n`
    expect(processesHiddenOf(proc("rw"))).toBe(false)
    expect(processesHiddenOf(proc("rw,hidepid=0"))).toBe(false)
    expect(processesHiddenOf(proc("rw,hidepid=off"))).toBe(false)
    expect(processesHiddenOf(proc("rw,hidepid=2"))).toBe(true)
    expect(processesHiddenOf(proc("rw,hidepid=invisible"))).toBe(true)
    expect(processesHiddenOf(proc("rw,hidepid=ptraceable,gid=10"))).toBe(true)
    expect(processesHiddenOf(disk)).toBe(false)
  })
})

describe("a hangup", () => {
  it("is ignored only when bit 0 of the status's SigIgn mask is set, as nohup leaves it", () => {
    const status = (mask: string) =>
      `Name:\tbun\nSigBlk:\t0000000000000000\nSigIgn:\t${mask}\nSigCgt:\t0000000180004a02\n`
    const masks = ["0000000000000001", "0000000000000003", "000000000000000F", "0000000000001000", "0000000000000000"]
    expect(A.map(masks, (mask) => hangupIgnoredOf(status(mask)))).toEqual([true, true, true, false, false])
    expect(hangupIgnoredOf("Name:\tbun\n")).toBe(false)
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

/** How a case's body fails: a tool or the leases said so, or a file of the fixture could not be read or written. */
type Failure = RepoError | PlatformError

/**
 * What one opened lease left: its name, its TMPDIR and what its `.beep-lease` held, whether the TMPDIR was there,
 * whether its folder or TMPDIR outlived it, and the refs left.
 */
interface Opened {
  readonly name: string
  readonly tmp: string
  readonly holds: string
  readonly there: boolean
  readonly after: boolean
  readonly tmpAfter: boolean
  readonly refs: string
}

/** What a case is given: its repository's root, its cache, and git run in its repository. */
interface Fixture {
  readonly root: string
  readonly cache: string
  readonly proc: string
  readonly git: (args: ReadonlyArray<string>) => Effect.Effect<string, RepoError>
}

/**
 * Runs `body` in a git repository of its own with a fixture `/proc` (with no boot id when `blind`, in `namespace` when
 * given), a machine id, a
 * cache in the fixture (on a tmpfs when `memoryCache`, only its `beep/t` on a tmpfs when `memoryTmp`, on one disk with
 * everything else otherwise), and the leases over them; nothing of the host is read.
 */
const withLeases = <A, E>(input: {
  readonly memoryCache: boolean
  readonly memoryTmp?: boolean
  readonly cacheSuffix?: string
  readonly blind?: boolean
  readonly namespace?: number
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
      // The fixture's leases have a usable socket budget even when tests inherit a nested TMPDIR from a hook.
      const shortCache = yield* fs
        .makeTempDirectoryScoped({ directory: "/tmp", prefix: "beep-" })
        .pipe(Effect.flatMap(fs.realPath))
      const cache = path.join(shortCache, input.cacheSuffix ?? "cache")
      const machineId = path.join(root, ".fixture-machine-id")
      yield* fs.makeDirectory(cache, { recursive: true })
      yield* fs.writeFileString(machineId, "0123456789abcdef0123456789abcdef\n")
      const cacheInMemory = input.memoryCache ? `40 22 0:40 / ${cache} rw - tmpfs tmpfs rw\n` : ""
      const tmpInMemory =
        input.memoryTmp === true ? `41 22 0:41 / ${path.join(cache, "beep", "t")} rw - tmpfs tmpfs rw\n` : ""
      const mountinfo: readonly [string, string] = ["self/mountinfo", `${onDisk}${cacheInMemory}${tmpInMemory}`]
      const bootId: readonly [string, string] = ["sys/kernel/random/boot_id", `${boot}-1111-2222-3333-444455556666\n`]
      const ofHost: ReadonlyArray<readonly [string, string]> = input.blind === true ? [mountinfo] : [mountinfo, bootId]
      yield* writeProc({
        root: proc,
        files: R.union(procFiles({ processes }), R.fromEntries(ofHost), (_, given) => given)
      })
      yield* fs.makeDirectory(path.join(proc, "self", "ns"), { recursive: true })
      yield* fs.symlink(`pid:[${input.namespace ?? namespace}]`, path.join(proc, "self", "ns", "pid"))
      yield* Effect.forEach(
        processes,
        (process) => {
          const task = path.join(proc, `${process.pid}`, "task", `${process.pid}`)
          return fs
            .makeDirectory(path.join(task, "fd"), { recursive: true })
            .pipe(Effect.andThen(fs.symlink(root, path.join(task, "cwd"))))
        },
        { concurrency: 1, discard: true }
      )
      const git = (args: ReadonlyArray<string>) =>
        repo.run("git", args).pipe(Effect.map((answer) => Str.trim(answer.stdout)))
      const leases = PrePushLeases.layerAt({ machineId }).pipe(
        Layer.provide(ProcessTable.layerAt({ procRoot: proc, self: 100 }))
      )
      const variables = ConfigProvider.fromUnknown({
        XDG_CACHE_HOME: cache,
        HOME: path.join(root, ".fixture-home"),
        PATH: hostPath
      })
      const built = yield* Layer.build(leases).pipe(Effect.provideService(ConfigProvider.ConfigProvider, variables))
      return yield* input
        .body({ root, cache, proc, git })
        .pipe(Effect.provideContext(built), Effect.provideService(ConfigProvider.ConfigProvider, variables))
    })
  )

describe("the sweep at a hook's start", () => {
  it.effect("keeps the directory as proof of a prior-boot lease until its locked ref can be deleted", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root, git }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const home = yield* leases.home
        const name = `0badbeef-${namespace}-200-7000-cc`
        const folder = path.join(home.folder, name)
        const ref = `refs/beep/pre-push/${name}`
        const lock = path.join(root, ".git", `${ref}.lock`)
        yield* fs.makeDirectory(folder)
        yield* git(["update-ref", ref, "HEAD"])
        yield* fs.writeFileString(lock, "")

        const blocked = yield* leases.sweep
        const kept = yield* fs.exists(folder)
        expect([blocked.folders, blocked.refs, kept]).toEqual([0, 0, true])
        expect(A.join(blocked.kept, " ")).toContain(`${ref} could not be deleted`)

        yield* fs.remove(lock)
        const retried = yield* leases.sweep
        const left = yield* fs.exists(folder)
        expect([retried.folders, retried.refs, left]).toEqual([1, 1, false])
      })
    })
  )

  it.effect(
    "removes exactly the dead leases' folders and refs, and leaves the live, the doubtful and what is no lease",
    () =>
      withLeases({
        memoryCache: false,
        body: Effect.fnUntraced(function* ({ git }: Fixture): Effect.fn.Return<void, Failure, Needs> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const leases = yield* PrePushLeases
          const home = yield* leases.home
          const live = `${boot}-${namespace}-200-7000-k3`
          const gone = `${boot}-${namespace}-300-5555-aa`
          const reused = `${boot}-${namespace}-400-1234-bb`
          const earlierBoot = `0badbeef-${namespace}-200-7000-cc`
          // Another boot with no folder in this machine's home: it may be another machine's, sharing the repository.
          const otherMachine = `0badbeef-${namespace}-300-5555-ee`
          const elsewhere = `${boot}-4026532000-300-5555-dd`
          yield* Effect.forEach(
            [live, gone, reused, earlierBoot, elsewhere, "beep-pre-push-AbC123"],
            (name) => fs.makeDirectory(path.join(home.folder, name, "tmp"), { recursive: true }),
            { concurrency: 1, discard: true }
          )
          yield* Effect.forEach(
            [live, gone, earlierBoot, otherMachine, "beep-base-Xy12Ab"],
            (name) => git(["update-ref", `refs/beep/pre-push/${name}`, "HEAD"]),
            { concurrency: 1, discard: true }
          )
          const report = yield* leases.sweep
          const left = yield* fs.readDirectory(home.folder)
          const refs = yield* git(["for-each-ref", "--format=%(refname)", "refs/beep/pre-push/"])
          expect({ leftovers: report.leftovers, folders: report.folders, refs: report.refs }).toEqual({
            leftovers: 3,
            folders: 3,
            refs: 2
          })
          expect(report.kept).toHaveLength(2)
          expect(A.sort(left, Order.String)).toEqual(A.sort([live, elsewhere, "beep-pre-push-AbC123"], Order.String))
          expect(Str.split("\n")(refs)).toEqual([
            `refs/beep/pre-push/${otherMachine}`,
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
      body: Effect.fnUntraced(function* (): Effect.fn.Return<void, LeaseHome, Needs> {
        const leases = yield* PrePushLeases
        const refused = yield* Effect.flip(leases.home)
        expect(refused.message).toContain("is on a tmpfs, where a checkout is held in memory")
        expect(refused.message).toContain("Set XDG_CACHE_HOME to a folder on disk")
        // The folder is named as the person types it, never by a path relative to the repository.
        expect(refused.path).toBe("XDG_CACHE_HOME")
        expect(refused.message).not.toContain("../")
        const named = O.getOrElse(A.head(Str.split(" ")(refused.message)), () => "")
        expect(named).toMatch(/^(\/|~\/).*\/beep\/pre-push\/[0-9a-f]{16}$/)
      })
    })
  )

  it.effect("on a tmpfs is still listed and swept, and neither makes it", () =>
    withLeases({
      memoryCache: true,
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const found = yield* leases.leftovers({ legacyIn: [], measure: false })
        const swept = yield* leases.sweep
        const made = yield* fs.exists(path.join(cache, "beep"))
        expect([found.leases, swept.leftovers, made]).toEqual([[], 0, false])
      })
    })
  )

  it.effect(
    "its ref and its TMPDIR are gone when its scope ends, on success and on failure, and its name is its owner's",
    () =>
      withLeases({
        memoryCache: false,
        body: Effect.fnUntraced(function* ({ git, cache }: Fixture): Effect.fn.Return<void, Failure, Needs> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const leases = yield* PrePushLeases
          const opened = Effect.fnUntraced(function* (input: {
            readonly fails: boolean
          }): Effect.fn.Return<Opened, Failure> {
            const scope = yield* Scope.make()
            const lease = yield* Scope.provide(scope)(leases.open)
            yield* git(["update-ref", lease.ref, "HEAD"])
            const there = yield* fs.exists(lease.tmp)
            const holds = yield* fs.readFileString(path.join(lease.tmp, ".beep-lease"))
            yield* Scope.close(scope, input.fails ? Exit.fail("the push failed") : Exit.void)
            const after = yield* fs.exists(lease.folder)
            const tmpAfter = yield* fs.exists(lease.tmp)
            const refs = yield* git(["for-each-ref", "--format=%(refname)", "refs/beep/pre-push/"])
            return { name: lease.name, tmp: lease.tmp, holds, there, after, tmpAfter, refs }
          })
          const passed = yield* opened({ fails: false })
          const failed = yield* opened({ fails: true })
          expect([passed.there, passed.after, passed.tmpAfter, passed.refs]).toEqual([true, false, false, ""])
          expect([failed.there, failed.after, failed.tmpAfter, failed.refs]).toEqual([true, false, false, ""])
          const owner = O.getOrThrow(PrePushLeaseName.decodeOption(passed.name))
          expect([owner.pid, owner.startTicks, owner.boot, owner.namespace]).toEqual([100, 5000, boot, namespace])
          // The TMPDIR is outside the lease folder, named by the lease's nonce, and holds the lease's name.
          strictEqual(passed.tmp, path.join(cache, "beep", "t", owner.nonce))
          strictEqual(passed.holds, passed.name)
          strictEqual(failed.holds, failed.name)
          const entries = yield* fs.readDirectory(tmpRootOf(cache))
          const listed = yield* leases.leftovers({ legacyIn: [], measure: false })
          deepStrictEqual(entries, [".steps-lock.sqlite"])
          deepStrictEqual([listed.temporary, listed.strays], [[], []])
        })
      })
  )

  it.effect("is not opened when its TMPDIR would be on a tmpfs, and the refused open makes nothing", () =>
    withLeases({
      memoryCache: false,
      memoryTmp: true,
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure | HeldLease, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const tmpRoot = path.join(cache, "beep", "t")
        // The mount point is there, as a mounted folder is.
        yield* fs.makeDirectory(tmpRoot, { recursive: true })
        const refused = yield* leases.open.pipe(Effect.scoped, Effect.flip)
        assertTrue(Str.includes(`${tmpRoot} is on a tmpfs`)(refused.message))
        assertTrue(Str.includes("Set XDG_CACHE_HOME to a folder on disk")(refused.message))
        const homeMade = yield* fs.exists(path.join(cache, "beep", "pre-push"))
        const inTmp = yield* fs.readDirectory(tmpRoot)
        assertFalse(homeMade)
        deepStrictEqual(inTmp, [])
      })
    })
  )

  it.effect("rejects a cache path beyond the UTF-8 socket budget before making the lease home or TMPDIR", () =>
    withLeases({
      memoryCache: false,
      // One byte too long: the folders under it that a slow test's PostgreSQL makes and its socket need the rest.
      cacheSuffix: Str.repeat(18)("é") + "x",
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure | HeldLease, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const refused = yield* leases.open.pipe(Effect.scoped, Effect.flip)
        assertTrue(Str.includes(`${tmpRootOf(cache)} is too long`)(refused.message))
        assertTrue(Str.includes("Set XDG_CACHE_HOME to a shorter folder on disk")(refused.message))
        const cacheCreated = yield* fs.exists(path.join(cache, "beep"))
        assertFalse(cacheCreated)
      })
    })
  )

  it.live("gives exactly one concurrent open a shared nonce and leaves the winner's TMPDIR intact", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const attempt = leases.open.pipe(Random.withSeed("same nonce"), Effect.result)
        const outcomes = yield* Effect.all([attempt, attempt], { concurrency: 2 })
        const successes = A.filter(outcomes, Result.isSuccess)
        const failures = A.filter(outcomes, Result.isFailure)
        strictEqual(A.length(successes), 1)
        strictEqual(A.length(failures), 1)
        const { success: lease } = O.getOrThrow(A.head(successes))
        const { failure } = O.getOrThrow(A.head(failures))
        assertTrue(Str.includes(`${lease.tmp} is already there`)(failure.message))
        const marker = yield* fs.readFileString(path.join(lease.tmp, ".beep-lease"))
        strictEqual(marker, lease.name)
      })
    })
  )

  it.effect("is not opened where its TMPDIR's name is taken, and the folder there is left as it is", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure | HeldLease, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const home = yield* leases.home
        // One seed draws one nonce: a first open learns it, and its TMPDIR is gone once its scope closes.
        const first = yield* Effect.scoped(leases.open).pipe(Random.withSeed("taken"))
        const nonce = O.getOrThrow(PrePushLeaseName.decodeOption(first.name)).nonce
        const taken = path.join(cache, "beep", "t", nonce)
        yield* fs.makeDirectory(taken)
        yield* fs.writeFileString(path.join(taken, "work"), "another session's\n")
        const refused = yield* leases.open.pipe(Effect.scoped, Effect.flip, Random.withSeed("taken"))
        assertTrue(Str.includes(`${taken} is already there`)(refused.message))
        const work = yield* fs.readFileString(path.join(taken, "work"))
        const leaseFileMade = yield* fs.exists(path.join(taken, ".beep-lease"))
        const leaseFolders = yield* fs.readDirectory(home.folder)
        strictEqual(work, "another session's\n")
        assertFalse(leaseFileMade)
        deepStrictEqual(leaseFolders, [])
      })
    })
  )

  it.effect("refuses a linked coordination file before it creates the lease", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure | HeldLease, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const tmpRoot = tmpRootOf(cache)
        const elsewhere = path.join(cache, "elsewhere")
        yield* fs.makeDirectory(tmpRoot, { recursive: true })
        yield* fs.writeFileString(elsewhere, "someone's file")
        yield* fs.symlink(elsewhere, path.join(tmpRoot, ".steps-lock.sqlite"))
        const refused = yield* leases.open.pipe(Effect.scoped, Effect.flip)
        assertTrue(Str.includes("is not a regular file")(refused.message))
        const linkedContent = yield* fs.readFileString(elsewhere)
        strictEqual(linkedContent, "someone's file")
        const leaseHomeCreated = yield* fs.exists(path.join(cache, "beep", "pre-push"))
        assertFalse(leaseHomeCreated)
      })
    })
  )

  it.effect("is not opened where the folder of every TMPDIR is a link, which the sweep would never clean", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure | HeldLease, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const home = yield* leases.home
        const elsewhere = path.join(cache, "elsewhere")
        const tmpRoot = path.join(cache, "beep", "t")
        yield* fs.makeDirectory(elsewhere)
        yield* fs.makeDirectory(path.join(cache, "beep"), { recursive: true })
        yield* fs.symlink(elsewhere, tmpRoot)
        const refused = yield* leases.open.pipe(Effect.scoped, Effect.flip)
        assertTrue(Str.includes(`${tmpRoot} is not a folder itself`)(refused.message))
        const inElsewhere = yield* fs.readDirectory(elsewhere)
        const leaseFolders = yield* fs.readDirectory(home.folder)
        deepStrictEqual(inElsewhere, [])
        deepStrictEqual(leaseFolders, [])
      })
    })
  )
})

describe("the steps' temporary folders", () => {
  it.effect("go with a dead lease only when their .beep-lease names that lease, and a link is never followed", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root, cache }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const home = yield* leases.home
        const tmpRoot = path.join(cache, "beep", "t")
        const gone = `${boot}-${namespace}-300-5555-aa`
        const namesAnother = `${boot}-${namespace}-300-5555-bb`
        const linked = `${boot}-${namespace}-300-5555-cc`
        const live = `${boot}-${namespace}-200-7000-k3`
        const elsewhere = path.join(root, ".fixture-elsewhere")
        yield* Effect.forEach([gone, namesAnother, linked], (name) => fs.makeDirectory(path.join(home.folder, name)), {
          concurrency: 1,
          discard: true
        })
        yield* fs.makeDirectory(path.join(tmpRoot, "aa"), { recursive: true })
        yield* fs.writeFileString(path.join(tmpRoot, "aa", ".beep-lease"), gone)
        // Its .beep-lease names a live lease of another nonce: it is not the dead lease's, nor that one's.
        yield* fs.makeDirectory(path.join(tmpRoot, "bb"))
        yield* fs.writeFileString(path.join(tmpRoot, "bb", ".beep-lease"), live)
        // A link to a folder that holds the dead lease's name: neither the link nor what it points at is removed.
        yield* fs.makeDirectory(elsewhere)
        yield* fs.writeFileString(path.join(elsewhere, ".beep-lease"), linked)
        yield* fs.symlink(elsewhere, path.join(tmpRoot, "cc"))
        const report = yield* leases.sweep
        const left = yield* fs.readDirectory(tmpRoot)
        const pointedAt = yield* fs.exists(path.join(elsewhere, ".beep-lease"))
        deepStrictEqual(A.sort(left, Order.String), [".steps-lock.sqlite", "bb", "cc"])
        assertTrue(pointedAt)
        deepStrictEqual([report.leftovers, report.folders, report.kept.length], [3, 4, 2])
        assertTrue(A.some(report.kept, Str.includes(`does not hold lease ${namesAnother}`)))
        assertTrue(A.some(report.kept, Str.includes("is not a folder itself (a link, a file, or unread)")))
      })
    })
  )

  it.effect("retries an earlier-boot lease after Git fails and after the TMPDIR marker has been removed", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ cache, git, root }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const home = yield* leases.home
        const name = `0badbeef-${namespace}-300-5555-aa`
        const ref = `refs/beep/pre-push/${name}`
        const locked = path.join(root, ".git", ref + ".lock")
        const local = path.join(home.folder, name)
        const tmpRoot = tmpRootOf(cache)
        const staged = path.join(tmpRoot, `.lease-${name}`)
        const reused = path.join(tmpRoot, "aa")
        const live = `${boot}-${namespace}-200-7000-aa`
        yield* fs.makeDirectory(local)
        yield* git(["update-ref", ref, "HEAD"])
        yield* fs.writeFileString(locked, "")
        // An interrupted sweep has already staged the retired TMPDIR and deleted its marker.
        yield* fs.makeDirectory(staged, { recursive: true })
        yield* fs.writeFileString(path.join(staged, "remaining"), "old data")
        yield* fs.makeDirectory(reused)
        yield* fs.writeFileString(path.join(reused, ".beep-lease"), live)
        const first = yield* leases.sweep
        const retained = yield* fs.exists(local)
        const stagedAfter = yield* fs.exists(staged)
        deepStrictEqual([first.folders, first.refs, retained, stagedAfter], [1, 0, true, false])
        assertTrue(A.some(first.kept, Str.includes(`${ref} could not be deleted`)))

        yield* fs.remove(locked)
        const retry = yield* leases.sweep
        const remainingHome = yield* fs.exists(local)
        const liveMarker = yield* fs.readFileString(path.join(reused, ".beep-lease"))
        deepStrictEqual([retry.folders, retry.refs, remainingHome, liveMarker], [1, 1, false, live])
      })
    })
  )

  it.effect("keeps the earlier-boot home when the confirmed TMPDIR cannot be removed, then retries", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ cache, git }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const home = yield* leases.home
        const name = `0badbeef-${namespace}-300-5555-aa`
        const ref = `refs/beep/pre-push/${name}`
        const local = path.join(home.folder, name)
        const tmpRoot = tmpRootOf(cache)
        const staged = path.join(tmpRoot, `.lease-${name}`)
        const temporary = path.join(tmpRoot, "aa")
        yield* fs.makeDirectory(local)
        yield* git(["update-ref", ref, "HEAD"])
        yield* fs.makeDirectory(temporary, { recursive: true })
        yield* fs.writeFileString(path.join(temporary, ".beep-lease"), name)
        yield* fs.writeFileString(staged, "a conflicting path blocks removal")
        const first = yield* leases.sweep
        deepStrictEqual([first.folders, first.refs], [0, 1])
        const retainedLease = yield* fs.exists(local)
        assertTrue(retainedLease)
        const retainedTemporary = yield* fs.exists(temporary)
        assertTrue(retainedTemporary)
        yield* fs.remove(staged)
        const retry = yield* leases.sweep
        deepStrictEqual([retry.folders, retry.refs], [2, 0])
        const leaseAfterRetry = yield* fs.exists(local)
        assertFalse(leaseAfterRetry)
        const temporaryAfterRetry = yield* fs.exists(temporary)
        assertFalse(temporaryAfterRetry)
      })
    })
  )

  it.live("two sweeps retire one orphan even when both start at once", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const tmp = path.join(tmpRootOf(cache), "aa")
        const name = `${boot}-${namespace}-300-5555-aa`
        yield* fs.makeDirectory(tmp, { recursive: true })
        yield* fs.writeFileString(path.join(tmp, ".beep-lease"), name)
        const reports = yield* Effect.all([leases.sweep, leases.sweep], { concurrency: 2 })
        deepStrictEqual(
          A.sort(
            A.map(reports, (report) => report.folders),
            Order.Number
          ),
          [0, 1]
        )
        deepStrictEqual(
          A.flatMap(reports, (report) => report.kept),
          []
        )
        const temporaryAfterSweeps = yield* fs.exists(tmp)
        assertFalse(temporaryAfterSweeps)
      })
    })
  )

  it.effect("with no lease are listed, and removed only when the lease they name is theirs and its owner is gone", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ cache }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const tmpRoot = path.join(cache, "beep", "t")
        const dead = `${boot}-${namespace}-300-5555-dd`
        const running = `${boot}-${namespace}-200-7000-ee`
        const otherNonce = `${boot}-${namespace}-300-5555-ff`
        // Another boot: with no lease folder here it may be another machine's sharing the home, so it is doubted.
        const otherBoot = `0badbeef-${namespace}-300-5555-zz`
        const written = [
          { folder: "dd", lease: O.some(dead) },
          { folder: "ee", lease: O.some(running) },
          { folder: "gg", lease: O.some(otherNonce) },
          { folder: "hh", lease: O.none<string>() },
          { folder: "zz", lease: O.some(otherBoot) }
        ]
        yield* Effect.forEach(
          written,
          (each) =>
            fs.makeDirectory(path.join(tmpRoot, each.folder), { recursive: true }).pipe(
              Effect.andThen(
                O.match(each.lease, {
                  onNone: () => Effect.void,
                  onSome: (name) => fs.writeFileString(path.join(tmpRoot, each.folder, ".beep-lease"), name)
                })
              )
            ),
          { concurrency: 1, discard: true }
        )
        const found = yield* leases.leftovers({ legacyIn: [], measure: false })
        const judged = A.map(
          found.temporary,
          (each) =>
            `${path.basename(each.folder)}:${each.verdict.pipe(
              O.map((verdict) => verdict.state),
              O.getOrElse(() => "none")
            )}`
        )
        deepStrictEqual(A.sort(judged, Order.String), ["dd:Dead", "ee:Live", "gg:none", "hh:none", "zz:Unknown"])
        const now = yield* DateTime.now
        const lines = leftoverLines({ found, now })
        assertTrue(A.some(lines, (line) => Str.startsWith("TEMP")(line) && Str.includes(`DEAD lease ${dead}`)(line)))
        const report = yield* leases.sweep
        const left = yield* fs.readDirectory(tmpRoot)
        deepStrictEqual(A.sort(left, Order.String), [".steps-lock.sqlite", "ee", "gg", "hh", "zz"])
        deepStrictEqual([report.leftovers, report.folders, report.kept.length], [1, 1, 1])
        assertTrue(
          A.every(
            report.kept,
            (line) => Str.includes(path.join(tmpRoot, "zz"))(line) && Str.includes("another boot")(line)
          )
        )
      })
    })
  )
})

describe("the listing of leftovers", () => {
  it.effect("names an old clone as this repository's only when its alternates name these objects", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root, git }: Fixture): Effect.fn.Return<void, Failure, Needs> {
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
        // Through one more folder: a baseline through the hook's checkout is ours; a checkout, or a baseline through
        // any other clone, is not.
        const checkoutObjects = path.join(temporary, "beep-pre-push-AbC123", ".git", "objects")
        yield* alternates({ folder: "beep-pre-push-Two222", names: `${checkoutObjects}\n` })
        yield* alternates({ folder: "beep-baseline-Bb1111", names: `${checkoutObjects}\n` })
        yield* alternates({ folder: "other-clone", names: `${objects}\n` })
        yield* alternates({
          folder: "beep-baseline-Cc2222",
          names: `${path.join(temporary, "other-clone", ".git", "objects")}\n`
        })
        yield* fs.makeDirectory(path.join(temporary, "beep-base-Xy12Ab"))
        yield* git(["update-ref", "refs/beep/pre-push/beep-base-Xy12Ab", "HEAD"])
        const found = yield* leases.leftovers({ legacyIn: [temporary], measure: false })
        const byFolder = (name: string) =>
          A.findFirst(found.legacy, (each) => each.folder === path.join(temporary, name)).pipe(
            O.map((each) => [each.kind, each.ours])
          )
        expect(byFolder("beep-pre-push-AbC123")).toEqual(O.some(["Clone", true]))
        expect(byFolder("beep-pre-push-Zz9999")).toEqual(O.some(["Clone", false]))
        expect(byFolder("beep-pre-push-Two222")).toEqual(O.some(["Clone", false]))
        expect(byFolder("beep-baseline-Bb1111")).toEqual(O.some(["Baseline", true]))
        expect(byFolder("beep-baseline-Cc2222")).toEqual(O.some(["Baseline", false]))
        expect(byFolder("other-clone")).toEqual(O.none())
        expect(byFolder("beep-base-Xy12Ab")).toEqual(O.some(["Base", true]))
        expect(A.map(found.legacyRefs, (each) => [each.ref, each.folders])).toEqual([
          ["refs/beep/pre-push/beep-base-Xy12Ab", [path.join(temporary, "beep-base-Xy12Ab")]]
        ])
      })
    })
  )
})

/** An old checkout of this repository in the fixture's temporary folder, last changed at 00:00, and the clock at 03:00. */
const oldCheckout = Effect.fnUntraced(function* (input: {
  readonly root: string
}): Effect.fn.Return<string, PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const temporary = path.join(input.root, ".fixture-tmp")
  const folder = path.join(temporary, "beep-pre-push-Old111")
  const objects = yield* fs.realPath(path.join(input.root, ".git", "objects"))
  yield* fs.makeDirectory(path.join(folder, ".git", "objects", "info"), { recursive: true })
  yield* fs.writeFileString(path.join(folder, ".git", "objects", "info", "alternates"), `${objects}\n`)
  const midnight = DateTime.makeUnsafe("2020-01-01T00:00:00Z").pipe(DateTime.toEpochMillis) / 1000
  // Every file and folder inside it, deepest first: removal walks the whole folder for a later change.
  const entries = ["objects/info/alternates", "objects/info", "objects", ""]
  yield* Effect.forEach(entries, (entry) => fs.utimes(path.join(folder, ".git", entry), midnight, midnight), {
    concurrency: 1
  })
  yield* fs.utimes(folder, midnight, midnight)
  yield* DateTime.makeUnsafe("2020-01-01T03:00:00Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
  return temporary
})

describe("the removal of the hook's old folders", () => {
  it.effect("takes an unused old checkout found from a relative scan root", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const temporary = yield* oldCheckout({ root })
        const report = yield* leases.removeLegacy({ legacyIn: [path.relative(path.resolve("."), temporary)] })
        expect([report.folders, report.kept]).toEqual([1, []])
      })
    })
  )

  it.effect("keeps a checkout held open by a thread whose working folder is elsewhere", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root, proc }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const temporary = yield* oldCheckout({ root })
        const folder = path.join(temporary, "beep-pre-push-Old111")
        const task = path.join(proc, "200", "task", "201")
        yield* fs.makeDirectory(path.join(task, "fd"), { recursive: true })
        yield* fs.symlink(root, path.join(task, "cwd"))
        yield* fs.symlink(path.join(folder, ".git", "objects", "info", "alternates"), path.join(task, "fd", "0"))
        const report = yield* leases.removeLegacy({ legacyIn: [temporary] })
        const left = yield* fs.exists(folder)
        expect([report.folders, left]).toEqual([0, true])
        expect(A.join(report.kept, " ")).toContain("has a path in it open")
      })
    })
  )

  it.effect("keeps a checkout when a live process's descriptors cannot be listed", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root, proc }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const temporary = yield* oldCheckout({ root })
        const folder = path.join(temporary, "beep-pre-push-Old111")
        yield* fs.remove(path.join(proc, "200", "task", "200", "fd"), { recursive: true })
        const report = yield* leases.removeLegacy({ legacyIn: [temporary] })
        const left = yield* fs.exists(folder)
        expect([report.folders, left]).toEqual([0, true])
        expect(A.join(report.kept, " ")).toContain("open paths could not be checked")
      })
    })
  )

  it.effect("keeps a legacy ref until every matching base folder can be removed", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root, proc, git }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const name = "beep-base-Xy12Ab"
        const ref = `refs/beep/pre-push/${name}`
        const roots = [path.join(root, "one"), path.join(root, "two")]
        const first = path.join(root, "one", name)
        const second = path.join(root, "two", name)
        const cwd = path.join(proc, "200", "task", "200", "cwd")
        yield* fs.makeDirectory(first, { recursive: true })
        yield* fs.makeDirectory(second, { recursive: true })
        yield* fs.remove(cwd)
        yield* fs.symlink(second, cwd)
        yield* git(["update-ref", ref, "HEAD"])
        const midnight = DateTime.makeUnsafe("2020-01-01T00:00:00Z").pipe(DateTime.toEpochMillis) / 1000
        yield* Effect.forEach(
          [first, second, path.join(root, ".git", ref)],
          (entry) => fs.utimes(entry, midnight, midnight),
          { concurrency: 1 }
        )
        yield* DateTime.makeUnsafe("2020-01-01T03:00:00Z").pipe(DateTime.toEpochMillis, TestClock.setTime)

        const held = yield* leases.removeLegacy({ legacyIn: roots })
        expect([held.folders, held.refs]).toEqual([1, 0])
        expect(A.join(held.kept, " ")).toContain("its base folder is kept")

        yield* fs.remove(cwd)
        yield* fs.symlink(root, cwd)
        const cleared = yield* leases.removeLegacy({ legacyIn: roots })
        expect([cleared.folders, cleared.refs]).toEqual([1, 1])
      })
    })
  )

  it.effect("keeps an old checkout where a file deep inside changed within two hours", () =>
    withLeases({
      memoryCache: false,
      body: Effect.fnUntraced(function* ({ root }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const temporary = yield* oldCheckout({ root })
        const folder = path.join(temporary, "beep-pre-push-Old111")
        // A check's build writes deep inside; the top folders' times stay at midnight.
        const built = path.join(folder, "packages", "a", "dist")
        yield* fs.makeDirectory(built, { recursive: true })
        yield* fs.writeFileString(path.join(built, "index.js"), "export {}\n")
        const midnight = DateTime.makeUnsafe("2020-01-01T00:00:00Z").pipe(DateTime.toEpochMillis) / 1000
        yield* fs.utimes(folder, midnight, midnight)
        const report = yield* leases.removeLegacy({ legacyIn: [temporary] })
        const left = yield* fs.exists(folder)
        expect([report.folders, left]).toEqual([0, true])
        expect(A.join(report.kept, " ")).toContain("changed within two hours")
      })
    })
  )

  it.effect("removes nothing from inside a PID namespace of its own, and says why", () =>
    withLeases({
      memoryCache: false,
      namespace: 4026532000,
      body: Effect.fnUntraced(function* ({ root }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const temporary = yield* oldCheckout({ root })
        const report = yield* leases.removeLegacy({ legacyIn: [temporary] })
        const left = yield* fs.exists(path.join(temporary, "beep-pre-push-Old111"))
        expect([report.folders, left]).toEqual([0, true])
        expect(A.join(report.kept, " ")).toContain("PID namespace of its own")
      })
    })
  )

  it.effect("removes nothing where the processes cannot be read, and says why", () =>
    withLeases({
      memoryCache: false,
      blind: true,
      body: Effect.fnUntraced(function* ({ root }: Fixture): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const leases = yield* PrePushLeases
        const temporary = yield* oldCheckout({ root })
        const report = yield* leases.removeLegacy({ legacyIn: [temporary] })
        const left = yield* fs.exists(path.join(temporary, "beep-pre-push-Old111"))
        expect([report.folders, left]).toEqual([0, true])
        expect(report.kept).toHaveLength(1)
        expect(A.join(report.kept, " ")).toContain("/proc cannot be read here")
      })
    })
  )
})
