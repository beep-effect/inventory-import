/**
 * The real reasoner machine against recorded process, HTTP and filesystem services.
 *
 * @packageDocumentation
 */

import * as BunChildProcessSpawner from "@effect/platform-bun/BunChildProcessSpawner"
import * as BunFileSystem from "@effect/platform-bun/BunFileSystem"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import type * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  JarFound,
  JarNotFetched,
  JavaFound,
  Machine,
  RobotRequest,
  RobotResult,
  robotPin
} from "../src/Reason.service.ts"
import { machineLayer } from "../src/ReasonMachine.service.ts"
import { $OntologyId } from "../src/internal/identity.ts"

const $I = $OntologyId.create("ReasonMachineTest")
const bytes = new Uint8Array([23, 42, 255])
const cacheFolder = "/fake/cache/inventory-import/robot/v1.9.11"
const cacheJar = `${cacheFolder}/robot.jar`
const reportPath = "/fake/work/profile.txt"
const profileReport = "the profile report"
const config = ConfigProvider.layer(
  ConfigProvider.fromUnknown({
    XDG_CACHE_HOME: "/fake/cache",
    JAVA_HOME: "/fake/java-home"
  })
)

const badWrite = PlatformError.badArgument({
  module: "FileSystem",
  method: "writeFile",
  description: "cannot stage the JAR"
})
const badSpawn = PlatformError.badArgument({
  module: "ChildProcess",
  method: "spawn",
  description: "no Java executable"
})
const request = RobotRequest.make({ java: "/fake/java", command: "reason", document: "<s> <p> <o> ." })

const ProcessMode = LiteralKit(["hang", "succeed", "fail", "missing"]).pipe(
  $I.annoteSchema("ProcessMode", { description: "How the fake subprocess responds to a spawn" })
)
type ProcessMode = typeof ProcessMode.Type

interface FixtureShape {
  readonly operations: Ref.Ref<ReadonlyArray<ReadonlyArray<unknown>>>
  readonly status: Ref.Ref<number>
  readonly signals: Ref.Ref<ReadonlyArray<AbortSignal>>
  readonly failWrite: Ref.Ref<boolean>
  readonly cacheReady: Ref.Ref<boolean>
  readonly jarPublished: Ref.Ref<boolean>
  readonly spawning: Deferred.Deferred<void>
  readonly allowSpawn: Deferred.Deferred<void>
  readonly started: Deferred.Deferred<void>
  readonly released: Ref.Ref<number>
  readonly process: Ref.Ref<ProcessMode>
}

class Fixture extends Context.Service<Fixture, FixtureShape>()($I`Fixture`) {}

const fixture = Effect.gen(function* () {
  const operations: FixtureShape["operations"] = yield* Ref.make<ReadonlyArray<ReadonlyArray<unknown>>>([])
  const status: FixtureShape["status"] = yield* Ref.make(200)
  const signals: FixtureShape["signals"] = yield* Ref.make<ReadonlyArray<AbortSignal>>([])
  const failWrite: FixtureShape["failWrite"] = yield* Ref.make(false)
  const cacheReady = yield* Ref.make(false)
  const jarPublished = yield* Ref.make(false)
  const spawning = yield* Deferred.make<void>()
  const allowSpawn = yield* Deferred.make<void>()
  const started: FixtureShape["started"] = yield* Deferred.make<void>()
  const released: FixtureShape["released"] = yield* Ref.make(0)
  const process: FixtureShape["process"] = yield* Ref.make<ProcessMode>("hang")
  return Fixture.of({
    operations,
    status,
    signals,
    failWrite,
    cacheReady,
    jarPublished,
    spawning,
    allowSpawn,
    started,
    released,
    process
  })
})

const fakeHttp = Layer.effect(HttpClient.HttpClient)(
  Effect.gen(function* () {
    const { status, signals } = yield* Fixture
    return HttpClient.make(
      Effect.fnUntraced(function* (
        request: HttpClientRequest.HttpClientRequest,
        _url: URL,
        signal: AbortSignal
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        yield* Ref.update(signals, A.append(signal))
        const code = yield* Ref.get(status)
        const body = code === 200 ? bytes : new ReadableStream<Uint8Array>()
        return HttpClientResponse.fromWeb(request, new Response(body, { status: code }))
      })
    )
  })
)

const fakeFs = Layer.effect(FileSystem.FileSystem)(
  Effect.gen(function* () {
    const state = yield* Fixture
    return FileSystem.makeNoop({
      makeDirectory: (path, options) =>
        Ref.update(state.operations, A.append(["mkdir", path, options])).pipe(
          Effect.andThen(Ref.set(state.cacheReady, path === cacheFolder && options?.recursive === true))
        ),
      readDirectory: (directory) =>
        Ref.update(state.operations, A.append(["directory", directory])).pipe(Effect.as(["zulu-17", "adoptium-21"])),
      readFile: (path) =>
        Ref.update(state.operations, A.append(["read", path])).pipe(
          Effect.andThen(Ref.get(state.jarPublished)),
          Effect.flatMap((published) =>
            path === cacheJar && published ? Effect.succeed(bytes) : Effect.fail(badWrite)
          )
        ),
      readFileString: (path) =>
        Ref.get(state.released).pipe(
          Effect.flatMap((released) => Ref.update(state.operations, A.append(["report", path, released]))),
          Effect.andThen(path === reportPath ? Effect.succeed(profileReport) : Effect.fail(badWrite))
        ),
      makeTempDirectoryScoped: () => Effect.succeed("/fake/work"),
      writeFileString: (path, document) => Ref.update(state.operations, A.append(["document", path, document])),
      writeFile: (path, contents) =>
        Ref.update(state.operations, A.append(["write", path, contents])).pipe(
          Effect.andThen(Effect.zip(Ref.get(state.cacheReady), Ref.get(state.failWrite))),
          Effect.flatMap(([ready, fail]) =>
            ready && !fail && path === `${cacheJar}.part` ? Effect.void : Effect.fail(badWrite)
          )
        ),
      rename: (from, to) =>
        Ref.update(state.operations, A.append(["rename", from, to])).pipe(
          Effect.andThen(Ref.set(state.jarPublished, from === `${cacheJar}.part` && to === cacheJar))
        )
    })
  })
)

const fakeSpawner = Layer.effect(ChildProcessSpawner.ChildProcessSpawner)(
  Effect.gen(function* () {
    const state = yield* Fixture
    const encode = new TextEncoder()
    const output = (text: string) => Stream.succeed(encode.encode(text))
    return ChildProcessSpawner.make(
      Effect.fnUntraced(function* (command): Effect.fn.Return<
        ChildProcessSpawner.ChildProcessHandle,
        PlatformError.PlatformError,
        Scope.Scope
      > {
        if (ChildProcess.isStandardCommand(command)) {
          yield* Ref.update(state.operations, A.append(["spawn", command.command, command.args, command.options.cwd]))
        }
        yield* Deferred.succeed(state.spawning, undefined)
        const mode = yield* Ref.get(state.process)
        const exited = (code: number) =>
          Effect.succeed({
            exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(code)),
            isRunning: Effect.succeed(false)
          })
        const outcome = yield* ProcessMode.match(mode, {
          hang: () =>
            Deferred.await(state.allowSpawn).pipe(
              Effect.as({ exitCode: Effect.never, isRunning: Effect.succeed(true) })
            ),
          succeed: () => exited(0),
          fail: () => exited(7),
          missing: () => Effect.fail(badSpawn)
        })
        const handle = ChildProcessSpawner.makeHandle({
          pid: ChildProcessSpawner.ProcessId(1),
          ...outcome,
          kill: () => Effect.void,
          stdin: Sink.drain,
          stdout: output("stdout"),
          stderr: output(
            ChildProcess.isStandardCommand(command) && command.command === "java"
              ? 'version "21.0.1"'
              : 'version "17.0.2"'
          ),
          all: Stream.empty,
          getInputFd: () => Sink.drain,
          getOutputFd: () => Stream.empty,
          unref: Effect.succeed(Effect.void)
        })
        yield* Effect.addFinalizer(() => Ref.update(state.released, (count) => count + 1))
        yield* Deferred.succeed(state.started, undefined)
        return handle
      })
    )
  })
)

const services = Layer.mergeAll(fakeHttp, fakeFs, fakeSpawner, Path.layer, Digest.layerWebCrypto, config)

const liveUnderTest = machineLayer.pipe(
  Layer.provideMerge(services),
  Layer.provideMerge(Layer.effect(Fixture)(fixture))
)

layer(liveUnderTest, { buildPerTest: true })("the reasoner machine", (it) => {
  it.effect.each(["immediate", "delayed"])(
    "stops a hanging process at the deadline and releases its scope (%s spawn)",
    Effect.fnUntraced(function* (spawn): Effect.fn.Return<void, never, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "hang")
      yield* Ref.set(state.released, 0)
      yield* Ref.set(state.operations, [])
      if (spawn === "immediate") {
        yield* Deferred.succeed(state.allowSpawn, undefined)
      }
      const running = yield* Effect.forkChild(machine.robot(request))
      if (spawn === "delayed") {
        yield* Deferred.await(state.spawning)
        const started = yield* Deferred.isDone(state.started)
        expect(started).toBe(false)
        yield* Deferred.succeed(state.allowSpawn, undefined)
      }
      yield* Deferred.await(state.started)
      yield* TestClock.adjust("301 seconds")
      const result = yield* Fiber.join(running)
      const released = yield* Ref.get(state.released)
      expect(result).toEqual(RobotResult.make({ code: 1, output: `${profileReport}\nstopped after 5m` }))
      expect(released).toBe(1)
      const operations = yield* Ref.get(state.operations)
      expect(A.last(operations)).toEqual(O.some(["report", reportPath, 1]))
    })
  )

  it.effect(
    "passes the exact ROBOT commands and returns the profile report after both streams",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "succeed")
      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.released, 0)
      const profile = yield* machine.robot(RobotRequest.make({ ...request, command: "validate-profile" }))
      const reason = yield* machine.robot(request)
      const operations = yield* Ref.get(state.operations)
      expect(operations).toStrictEqual([
        ["document", "/fake/work/run.ttl", request.document],
        [
          "spawn",
          "/fake/java",
          [
            "-jar",
            cacheJar,
            "validate-profile",
            "--input",
            "/fake/work/run.ttl",
            "--profile",
            "DL",
            "--output",
            reportPath
          ],
          "/fake/work"
        ],
        ["report", reportPath, 1],
        ["document", "/fake/work/run.ttl", request.document],
        [
          "spawn",
          "/fake/java",
          ["-jar", cacheJar, "reason", "--input", "/fake/work/run.ttl", "--reasoner", "hermit"],
          "/fake/work"
        ],
        ["report", reportPath, 2]
      ])
      const expected = RobotResult.make({ code: 0, output: 'stdout\nversion "17.0.2"\nthe profile report' })
      expect(profile).toStrictEqual(expected)
      expect(reason).toStrictEqual(expected)
    })
  )

  it.effect(
    "probes JAVA_HOME, PATH and the sorted vendor installations in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture | Path.Path> {
      const machine = yield* Machine
      const state = yield* Fixture
      const path = yield* Path.Path
      yield* Ref.set(state.process, "succeed")
      yield* Ref.set(state.operations, [])
      const found = yield* machine.javas
      const operations = yield* Ref.get(state.operations)
      const cwd = path.resolve(".")
      expect(found).toStrictEqual([
        JavaFound.make({ where: "/fake/java-home/bin/java", version: O.some("17.0.2") }),
        JavaFound.make({ where: "java", version: O.some("21.0.1") }),
        JavaFound.make({ where: "/usr/lib/jvm/adoptium-21/bin/java", version: O.some("17.0.2") }),
        JavaFound.make({ where: "/usr/lib/jvm/zulu-17/bin/java", version: O.some("17.0.2") })
      ])
      expect(operations).toStrictEqual([
        ["directory", "/usr/lib/jvm"],
        ["spawn", "/fake/java-home/bin/java", ["-version"], cwd],
        ["spawn", "java", ["-version"], cwd],
        ["spawn", "/usr/lib/jvm/adoptium-21/bin/java", ["-version"], cwd],
        ["spawn", "/usr/lib/jvm/zulu-17/bin/java", ["-version"], cwd]
      ])
    })
  )

  it.effect(
    "preserves nonzero exit codes and treats a failed version probe as absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "fail")
      const nonzero = yield* machine.robot(request)
      const failed = yield* machine.javas
      yield* Ref.set(state.process, "missing")
      const missing = yield* machine.robot(request)
      expect(nonzero).toStrictEqual(
        RobotResult.make({ code: 7, output: 'stdout\nversion "17.0.2"\nthe profile report' })
      )
      expect(missing).toStrictEqual(RobotResult.make({ code: 1, output: `${profileReport}\n${String(badSpawn)}` }))
      expect(A.map(failed, (java) => java.version)).toStrictEqual([O.none(), O.none(), O.none(), O.none()])
    })
  )

  it.effect(
    "reads and hashes the bytes at the final cache path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.jarPublished, true)
      const jar = yield* machine.jar
      const operations = yield* Ref.get(state.operations)
      expect(operations).toStrictEqual([["read", cacheJar]])
      expect(jar).toStrictEqual(
        O.some(
          JarFound.make({
            sha256: "77b66b934d69f15ac180f44178e7a30bd9ac8a5fc8be70af67f792e722d8a301",
            bytes: ByteSize.bytes(3)
          })
        )
      )
    })
  )

  it.effect(
    "releases an open HTTP response as soon as a failing status is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      const pin = yield* robotPin
      yield* Ref.set(state.status, 503)
      yield* Ref.set(state.signals, [])
      yield* Ref.set(state.operations, [])
      const failed = yield* Effect.flip(machine.fetch(pin.url)).pipe(Effect.orDie)
      const signals = yield* Ref.get(state.signals)
      const operations = yield* Ref.get(state.operations)
      expect(A.map(signals, (signal) => signal.aborted)).toEqual([true])
      expect(operations).toEqual([])
      expect(failed.url).toBe(pin.url)
      expect(failed.reason).toContain("503")
    })
  )

  it.effect(
    "publishes the downloaded bytes only after the staging write succeeds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | JarNotFetched, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      const pin = yield* robotPin
      const final = `/fake/cache/inventory-import/robot/${pin.release}/${pin.file}`
      const staged = `${final}.part`
      yield* Ref.set(state.status, 200)
      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.failWrite, true)
      const refused = yield* Effect.flip(machine.fetch(pin.url)).pipe(Effect.orDie)
      const failed = yield* Ref.get(state.operations)
      expect(refused).toEqual(JarNotFetched.make({ url: pin.url, reason: Formatter.format(badWrite) }))
      expect(failed).toEqual([
        ["mkdir", cacheFolder, { recursive: true }],
        ["write", staged, bytes]
      ])

      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.failWrite, false)
      yield* machine.fetch(pin.url)
      const published = yield* Ref.get(state.operations)
      expect(published).toEqual([
        ["mkdir", cacheFolder, { recursive: true }],
        ["write", staged, bytes],
        ["rename", staged, final]
      ])
    })
  )

  it.effect(
    "creates the fresh cache recursively before staging and publishing the jar",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | JarNotFetched, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      const pin = yield* robotPin
      const initial = yield* machine.jar
      expect(initial).toEqual(O.none())
      yield* machine.fetch(pin.url)
      const operations = yield* Ref.get(state.operations)
      expect(operations).toStrictEqual([
        ["read", cacheJar],
        ["mkdir", cacheFolder, { recursive: true }],
        ["write", `${cacheJar}.part`, bytes],
        ["rename", `${cacheJar}.part`, cacheJar]
      ])
    })
  )
})

interface LifecycleShape {
  readonly ready: Deferred.Deferred<ChildProcessSpawner.ChildProcessHandle>
  readonly releasing: Deferred.Deferred<readonly [directory: string, pid: ChildProcessSpawner.ProcessId, exit: string]>
}

class Lifecycle extends Context.Service<Lifecycle, LifecycleShape>()($I`Lifecycle`) {}

// The child installs its handler before acknowledging readiness. Its own watchdog
// exits with code 73 so a missing force-kill option cannot hang the test.
const stubbornChild = "process.on('SIGTERM', () => {}); setTimeout(() => process.exit(73), 2500); console.log('ready')"

const lifecycleServices = Layer.effectContext(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const real = yield* ChildProcessSpawner.ChildProcessSpawner
    const ready = yield* Deferred.make<ChildProcessSpawner.ChildProcessHandle>()
    const releasing =
      yield* Deferred.make<readonly [directory: string, pid: ChildProcessSpawner.ProcessId, exit: string]>()
    const spawner = ChildProcessSpawner.make(
      Effect.fnUntraced(function* (command): Effect.fn.Return<
        ChildProcessSpawner.ChildProcessHandle,
        PlatformError.PlatformError,
        Scope.Scope
      > {
        if (!ChildProcess.isStandardCommand(command)) {
          return yield* real.spawn(command)
        }
        const options = command.options
        // Shorten the real spawner's grace period only when the machine set one.
        const handle = yield* real.spawn(
          ChildProcess.make(process.execPath, ["-e", stubbornChild], {
            ...options,
            ...(P.isUndefined(options.forceKillAfter) ? {} : { forceKillAfter: Duration.millis(50) })
          })
        )
        return ChildProcessSpawner.makeHandle({
          ...handle,
          stdout: handle.stdout.pipe(
            Stream.decodeText,
            Stream.splitLines,
            Stream.tap((line) => (line === "ready" ? Deferred.succeed(ready, handle) : Effect.void)),
            Stream.encodeText
          )
        })
      })
    )
    const scoped: FileSystem.FileSystem["makeTempDirectoryScoped"] = Effect.fnUntraced(
      function* (options): Effect.fn.Return<string, PlatformError.PlatformError, Scope.Scope> {
        const directory = yield* fs.makeTempDirectoryScoped(options)
        yield* Effect.addFinalizer(
          Effect.fnUntraced(function* (): Effect.fn.Return<void> {
            if (yield* Deferred.isDone(ready)) {
              const handle = yield* Deferred.await(ready)
              const running = yield* handle.isRunning.pipe(Effect.orDie)
              const exit = running
                ? "still running"
                : yield* Effect.result(handle.exitCode).pipe(
                    Effect.map(Result.match({ onSuccess: String, onFailure: (error) => String(error.cause) }))
                  )
              yield* Deferred.succeed(releasing, [directory, handle.pid, exit])
            }
          })
        )
        return directory
      }
    )
    return Context.make(Lifecycle, { ready, releasing }).pipe(
      Context.add(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Context.add(FileSystem.FileSystem, FileSystem.make({ ...fs, makeTempDirectoryScoped: scoped }))
    )
  })
).pipe(Layer.provide(BunChildProcessSpawner.layer), Layer.provideMerge(Path.layer), Layer.provide(BunFileSystem.layer))

const lifecycleMachine = machineLayer.pipe(
  Layer.provideMerge(Layer.mergeAll(lifecycleServices, config, Digest.layerWebCrypto, fakeHttp)),
  Layer.provide(Layer.effect(Fixture)(fixture))
)

layer(lifecycleMachine, { buildPerTest: true })("the reasoner with the real Bun spawner", (it) => {
  it.effect.each([1, 2])(
    "force-kills a child that ignores SIGTERM before releasing the temporary directory (attempt %i)",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.TimeoutError | PlatformError.PlatformError,
      Machine | FileSystem.FileSystem | Lifecycle
    > {
      const machine = yield* Machine
      const fs = yield* FileSystem.FileSystem
      const { ready, releasing } = yield* Lifecycle
      const alreadyReady = yield* Deferred.isDone(ready)
      const alreadyReleasing = yield* Deferred.isDone(releasing)
      expect([alreadyReady, alreadyReleasing]).toStrictEqual([false, false])
      const running = yield* Effect.forkChild(machine.robot(request))
      const child = yield* Deferred.await(ready).pipe(Effect.timeout("8 seconds"), TestClock.withLive)
      yield* TestClock.adjust("301 seconds")
      const result = yield* Fiber.join(running)
      const [directory, pid, exit] = yield* Deferred.await(releasing)
      expect(pid).toBe(child.pid)
      const exists = yield* fs.exists(directory)
      expect(result).toStrictEqual(RobotResult.make({ code: 1, output: "stopped after 5m" }))
      expect(exit).toContain("SIGKILL")
      expect(exists).toBe(false)
    })
  )
})
