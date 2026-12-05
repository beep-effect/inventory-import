/**
 * Exercises the public check command with real Linux processes. The group leader is stopped before an intermediate tool
 * forks and exits, so it can only find the orphan through ownership of the group established at launch.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"
import * as Url from "node:url"

import { expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import {
  ProcessIdentity,
  identityStateOf,
  isLiveIdentity,
  procStatOf
} from "../src/commands/Check/ProcessTable.schema.ts"
import type { ProcessTableShape } from "../src/commands/Check/ProcessTable.service.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { stopwatch } from "../src/internal/time.ts"
import { inGitTree, json } from "./support/tree.ts"

const entry = Url.fileURLToPath(new URL("../src/bin.main.ts", import.meta.url))
const guardEntry = Url.fileURLToPath(new URL("../src/commands/Guard/bin.main.ts", import.meta.url))

/** Resolve the host interpreter while its tool manager can still read the host environment. */
const hostPython = Effect.gen(function* () {
  const paths = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  return yield* spawner
    .string(ChildProcess.make("python3", ["-c", "import sys; print(sys.executable)"], { stderr: "inherit" }))
    .pipe(
      Effect.map(Str.trim),
      Effect.filterOrFail(paths.isAbsolute, () =>
        RepoError.make({ path: "run guard host test", message: "Python did not report an absolute executable path." })
      )
    )
})

/**
 * The workload stays alive after reaping its intermediate tool. Both it and the orphan ignore the initial group stop.
 * A scoped cleanup marker, a removed fixture directory and a backup alarm all let them exit if the test fails.
 */
const workload = String.raw`
import os, pathlib, signal, sys, time

root = pathlib.Path(sys.argv[1])
signal.signal(signal.SIGINT, signal.SIG_IGN)
signal.signal(signal.SIGTERM, signal.SIG_IGN)

def announce(name):
    temp = root / (name + ".new")
    temp.write_text(pathlib.Path("/proc/self/stat").read_text())
    temp.replace(root / name)

def keep_running(name):
    signal.alarm(150)
    announce(name)
    while root.is_dir() and not (root / "cleanup").exists():
        time.sleep(0.05)
    os._exit(0)

signal.alarm(150)
announce("work")
deadline = time.monotonic() + 30
while root.is_dir() and not (root / "cleanup").exists() and not (root / "fork").exists():
    if time.monotonic() > deadline:
        os._exit(2)
    time.sleep(0.05)
if not (root / "fork").exists() or (root / "cleanup").exists():
    os._exit(2)

tool = os.fork()
if tool == 0:
    announce("tool")
    if os.fork() == 0:
        keep_running("orphan")
    os._exit(0)

_, status = os.waitpid(tool, 0)
if status != 0:
    os._exit(2)
while root.is_dir() and not (root / "cleanup").exists():
    time.sleep(0.05)
`

/** Polls for a reported process or state with a deadline, using the live clock of the host test. */
const awaitEvidence = <A, R>(input: {
  readonly read: Effect.Effect<O.Option<A>, never, R>
  readonly name: string
  readonly timeout?: Duration.Input
}) =>
  input.read.pipe(
    Effect.flatMap(Effect.fromOption),
    Effect.retry(Schedule.spaced("50 millis")),
    Effect.timeoutOrElse({
      duration: input.timeout ?? "10 seconds",
      orElse: () =>
        Effect.fail(RepoError.make({ path: "run guard host test", message: `Did not observe ${input.name}` }))
    })
  )

const living = (input: { readonly table: ProcessTableShape; readonly identity: ProcessIdentity }) =>
  input.table.stat(input.identity.pid).pipe(Effect.map((stat) => isLiveIdentity({ identity: input.identity, stat })))

/** Requires positive evidence of death, so an unreadable stat never passes the acceptance check. */
const awaitDeath = (input: {
  readonly table: ProcessTableShape
  readonly identity: ProcessIdentity
  readonly name: string
  readonly timeout?: Duration.Input
}) =>
  awaitEvidence({
    name: `${input.name} exit`,
    timeout: input.timeout ?? "10 seconds",
    read: Effect.gen(function* () {
      const stat = yield* input.table.stat(input.identity.pid)
      const gone = O.isNone(stat) ? yield* input.table.gone(input.identity.pid) : false
      const state = identityStateOf({ identity: input.identity, stat, gone })
      return state === "Dead" ? O.some(state) : O.none()
    })
  }).pipe(Effect.asVoid)

/** Sends a signal only to the fresh identity of an individual process owned by the fixture. */
const signal = (input: {
  readonly table: ProcessTableShape
  readonly identity: ProcessIdentity
  readonly signal: "SIGSTOP" | "SIGCONT" | "SIGKILL"
}) =>
  living(input).pipe(
    Effect.flatMap((alive) =>
      alive && input.identity.pid > 1
        ? Effect.try({
            try: () => Process.kill(input.identity.pid, input.signal),
            catch: () =>
              RepoError.make({ path: "run guard host test", message: "Could not signal the fixture process" })
          }).pipe(Effect.orElseSucceed(() => false))
        : Effect.succeed(false)
    )
  )

it.live.runIf(Process.platform === "linux")(
  "forwards workload streams separately from the supervisor's private stop and status pipes",
  () =>
    inGitTree(
      { "package.json": json({ name: "guard-streams", workspaces: ["packages/*"] }) },
      Effect.gen(function* () {
        const repo = yield* Repo
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const hostPath = yield* Config.String("PATH")
        const python = yield* hostPython
        const child = yield* spawner.spawn(
          ChildProcess.make("bun", [entry, "check", "run", "--", python, "-c", "print('work:' + input())"], {
            cwd: repo.root,
            stdin: Stream.make("sample\n").pipe(Stream.encodeText),
            stdout: "pipe",
            stderr: "inherit",
            env: {
              PATH: hostPath,
              HOME: repo.root,
              BEEP_CHECK_RECORD: "0",
              XDG_CACHE_HOME: repo.join(repo.root, "cache")
            }
          })
        )
        const [output, code] = yield* Effect.all(
          [child.stdout.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
          { concurrency: "unbounded" }
        )
        expect(output).toContain("work:sample\n")
        expect(Str.split(output, "\n")).not.toContain("0")
        expect(code).toBe(0)
      })
    ),
  { timeout: 60_000 }
)

it.live.runIf(Process.platform === "linux")(
  "cleans up an unseen orphan after the outer Bun launcher dies and leaves an unrelated process alive",
  () =>
    inGitTree(
      {
        "package.json": json({
          name: "guard-fixture",
          workspaces: ["packages/*"],
          scripts: { beep: 'bun run "$BEEP_HOST_TEST_ENTRY" --' }
        }),
        "bunfig.toml": '[run]\nshell = "bun"\n'
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const table = yield* Layer.build(ProcessTable.layer).pipe(Effect.map(Context.get(ProcessTable)))
        const hostPath = yield* Config.String("PATH")
        const python = yield* hostPython
        const reported = (name: string) =>
          fs.readFileString(repo.join(repo.root, name)).pipe(
            Effect.map(procStatOf),
            Effect.orElseSucceed(() => O.none())
          )

        const sentinelHandle = yield* spawner.spawn(
          ChildProcess.make(python, ["-c", "import signal; signal.alarm(150); signal.pause()"], {
            detached: true,
            forceKillAfter: Duration.seconds(1),
            stdout: "ignore",
            stderr: "ignore"
          })
        )
        const sentinel = yield* awaitEvidence({
          name: "unrelated sentinel",
          read: table.stat(sentinelHandle.pid)
        }).pipe(Effect.map(ProcessIdentity.of))
        const launcherHandle = yield* spawner.spawn(
          ChildProcess.make("bun", ["run", "beep", "check", "run", "--", python, "-c", workload, repo.root], {
            cwd: repo.root,
            detached: true,
            forceKillAfter: Duration.seconds(1),
            env: {
              BEEP_HOST_TEST_ENTRY: entry,
              BEEP_MEMORY_FLOOR_GIB: "0",
              BEEP_CHECK_RECORD: "0",
              PATH: hostPath,
              HOME: repo.join(repo.root, "home"),
              XDG_CACHE_HOME: repo.join(repo.root, "cache"),
              XDG_CONFIG_HOME: repo.join(repo.root, "config")
            },
            stdout: "inherit",
            stderr: "inherit"
          })
        )
        yield* Effect.addFinalizer(() => fs.writeFileString(repo.join(repo.root, "cleanup"), "").pipe(Effect.ignore))
        const launcher = yield* awaitEvidence({
          name: "Bun launcher",
          read: table.stat(launcherHandle.pid)
        }).pipe(Effect.map(ProcessIdentity.of))
        const work = yield* awaitEvidence({ name: "workload report", read: reported("work") })
        const workIdentity = ProcessIdentity.of(work)
        const leader = yield* awaitEvidence({ name: "group leader", read: table.stat(work.group) })
        expect(work.ppid).toBe(leader.pid)
        expect(leader.group).toBe(leader.pid)
        expect(leader.pid).not.toBe(work.pid)
        expect(leader.pid).not.toBe(launcher.pid)
        expect(leader.pid).not.toBe(Process.pid)
        const leaderCommand = yield* table.commandLine(leader.pid)
        expect(O.getOrThrow(leaderCommand)).toContain(guardEntry)
        const cli = yield* awaitEvidence({ name: "CLI parent", read: table.stat(leader.ppid) })
        expect(cli.ppid).toBe(launcher.pid)
        const cliIdentity = ProcessIdentity.of(cli)
        const supervisor = ProcessIdentity.of(leader)
        const stopped = fs
          .readFileString(`/proc/${supervisor.pid}/status`)
          .pipe(Effect.option, Effect.map(O.filter((text) => /^State:\s+T\b/m.test(text))))
        yield* Effect.addFinalizer(() =>
          Effect.forEach(
            [workIdentity, supervisor, cliIdentity],
            (identity) => signal({ table, identity, signal: "SIGKILL" }),
            { concurrency: 1, discard: true }
          )
        )

        const paused = yield* signal({ table, identity: supervisor, signal: "SIGSTOP" })
        assertTrue(paused)
        yield* awaitEvidence({ name: "stopped group leader", read: stopped })
        yield* fs.writeFileString(repo.join(repo.root, "fork"), "")
        const tool = yield* awaitEvidence({ name: "intermediate tool report", read: reported("tool") })
        const orphan = yield* awaitEvidence({ name: "orphan report", read: reported("orphan") })
        const orphanIdentity = ProcessIdentity.of(orphan)
        yield* Effect.addFinalizer(() =>
          signal({ table, identity: orphanIdentity, signal: "SIGKILL" }).pipe(Effect.asVoid)
        )
        expect(tool.ppid).toBe(work.pid)
        expect(orphan.group).toBe(leader.pid)
        yield* awaitDeath({ table, identity: ProcessIdentity.of(tool), name: "intermediate tool" })
        const reparented = yield* awaitEvidence({
          name: "live reparented orphan",
          read: table
            .stat(orphan.pid)
            .pipe(
              Effect.map(
                O.filter((stat) => stat.startTicks === orphan.startTicks && !stat.zombie && stat.ppid !== tool.pid)
              )
            )
        })
        expect(reparented.group).toBe(leader.pid)
        const stillStopped = yield* stopped
        assertSome(
          O.map(stillStopped, () => true),
          true
        )
        yield* Effect.forEach(
          [sentinel, workIdentity, orphanIdentity],
          (identity) => living({ table, identity }).pipe(Effect.map(assertTrue)),
          { concurrency: 1, discard: true }
        )

        const elapsed = yield* stopwatch
        const killedLauncher = yield* signal({ table, identity: launcher, signal: "SIGKILL" })
        assertTrue(killedLauncher)
        yield* awaitDeath({ table, identity: launcher, name: "outer launcher" })
        yield* Effect.forEach(
          [cliIdentity, workIdentity, orphanIdentity],
          (identity) => living({ table, identity }).pipe(Effect.map(assertTrue)),
          { concurrency: 1, discard: true }
        )
        const resumed = yield* signal({ table, identity: supervisor, signal: "SIGCONT" })
        assertTrue(resumed)
        yield* awaitDeath({ table, identity: orphanIdentity, name: "orphan", timeout: "60 seconds" })
        const cleanupTime = yield* elapsed
        assertTrue(Duration.isLessThanOrEqualTo(cleanupTime, Duration.seconds(60)))
        yield* awaitDeath({ table, identity: workIdentity, name: "main workload" })
        const sentinelSurvived = yield* living({ table, identity: sentinel })
        assertTrue(sentinelSurvived)
        yield* Console.log(
          `Linux group cleanup: observed orphan exit ${Duration.toMillis(cleanupTime)} ms after signaling the launcher; unrelated sentinel alive.`
        )
      })
    ),
  { timeout: 120_000 }
)
