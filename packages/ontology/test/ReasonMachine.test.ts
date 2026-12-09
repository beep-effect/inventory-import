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
import * as Data from "effect/Data"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Num from "effect/Number"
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
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Invariant } from "@inventory/kernel/Invariant"

import {
  CacheFolderUnset,
  JarFound,
  JarNotFetched,
  JavaFound,
  JavaVersion,
  Machine,
  MachineNotRead,
  RobotRequest,
  RobotResult,
  WorkFileNotWritten,
  refusalSentence,
  robotPin
} from "../src/Reason.service.ts"
import { machineLayer } from "../src/ReasonMachine.service.ts"
import { $I } from "../src/internal/identity.ts"

/** The cases of a spawned process's end, built by their constructors. */
const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

const bytes = new Uint8Array([23, 42, 255])
const cacheFolder = "/fake/cache/inventory-import/robot/v1.9.11"
const cacheJar = `${cacheFolder}/robot.jar`
/** The folder the fake gives one fetch to stage the jar in, and the jar staged there. */
const stagingFolder = `${cacheFolder}/.fetch-1`
const stagedJar = `${stagingFolder}/robot.jar`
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
/** What the fake says of a path that is there and may not be read: any failure but a missing path. */
const unreadableFile = PlatformError.badArgument({ module: "FileSystem", method: "readFile", description: "denied" })
const unreadableFolder = PlatformError.badArgument({
  module: "FileSystem",
  method: "readDirectory",
  description: "denied"
})
const badSpawn = PlatformError.badArgument({
  module: "ChildProcess",
  method: "spawn",
  description: "no Java executable"
})
/** The defect a spawn dies with where a file stands for a folder of the command's path, as Bun gives it. */
const launchRefused = { code: "ENOTDIR", syscall: "spawn", path: "/usr/lib/jvm/file/bin/java", errno: -20 }
/** A defect of reading a run's output: no command that did not start. */
const brokenStream = Invariant.make({ message: "the output stream broke" })
const request = RobotRequest.make({ java: "/fake/java", command: "reason", document: "<s> <p> <o> ." })

const ProcessMode = LiteralKit(["Hang", "Succeed", "Fail", "Missing", "Unlaunchable", "Broken"]).pipe(
  $I.annotate("ProcessMode", { description: "How the fake subprocess responds to a spawn" })
)
type ProcessMode = typeof ProcessMode.Type

const Operation = S.TaggedUnion({
  Mkdir: {
    path: S.String,
    options: S.UndefinedOr(S.Struct({ recursive: S.optional(S.Boolean), mode: S.optional(S.Finite) }))
  },
  Directory: { path: S.String },
  Read: { path: S.String },
  Report: { path: S.String, released: S.Int },
  Document: { path: S.String, text: S.String },
  Write: { path: S.String, bytes: S.Uint8Array },
  Rename: { from: S.String, to: S.String },
  Staged: { path: S.String },
  Unstaged: { path: S.String },
  Spawn: { command: S.String, args: S.Array(S.Union([S.String, S.Redacted(S.String)])), cwd: S.UndefinedOr(S.String) }
}).pipe($I.annotate("Operation", { description: "An operation recorded by the fake filesystem or subprocess" }))
type Operation = typeof Operation.Type

interface FixtureShape {
  readonly operations: Ref.Ref<ReadonlyArray<Operation>>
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
  /** The paths the fake refuses to read, as a permission error. */
  readonly unreadable: Ref.Ref<ReadonlyArray<string>>
  /** Whether the folder of installed Javas is there. */
  readonly vendorThere: Ref.Ref<boolean>
  /** Whether the profile check wrote its report. */
  readonly reportThere: Ref.Ref<boolean>
  /** Whether the server answers the jar's request and then holds its body open. */
  readonly stalled: Ref.Ref<boolean>
}

class Fixture extends Context.Service<Fixture, FixtureShape>()($I.id("Fixture")) {}

const fixture = Effect.gen(function* () {
  const operations: FixtureShape["operations"] = yield* Ref.make<ReadonlyArray<Operation>>([])
  const status: FixtureShape["status"] = yield* Ref.make(200)
  const signals: FixtureShape["signals"] = yield* Ref.make<ReadonlyArray<AbortSignal>>([])
  const failWrite: FixtureShape["failWrite"] = yield* Ref.make(false)
  const cacheReady = yield* Ref.make(false)
  const jarPublished = yield* Ref.make(false)
  const spawning = yield* Deferred.make<void>()
  const allowSpawn = yield* Deferred.make<void>()
  const started: FixtureShape["started"] = yield* Deferred.make<void>()
  const released: FixtureShape["released"] = yield* Ref.make(0)
  const process: FixtureShape["process"] = yield* Ref.make<ProcessMode>("Hang")
  const unreadable: FixtureShape["unreadable"] = yield* Ref.make<ReadonlyArray<string>>([])
  const vendorThere: FixtureShape["vendorThere"] = yield* Ref.make(true)
  const reportThere: FixtureShape["reportThere"] = yield* Ref.make(true)
  const stalled: FixtureShape["stalled"] = yield* Ref.make(false)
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
    process,
    unreadable,
    vendorThere,
    reportThere,
    stalled
  })
})

const fakeHttp = Layer.effect(HttpClient.HttpClient)(
  Effect.gen(function* () {
    const { status, signals, stalled } = yield* Fixture
    return HttpClient.make(
      Effect.fnUntraced(function* (
        request: HttpClientRequest.HttpClientRequest,
        _url: URL,
        signal: AbortSignal
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        yield* Ref.update(signals, A.append(signal))
        const code = yield* Ref.get(status)
        const held = yield* Ref.get(stalled)
        const body = code === 200 && !held ? bytes : new ReadableStream<Uint8Array>()
        return HttpClientResponse.fromWeb(request, new Response(body, { status: code }))
      })
    )
  })
)

// A path the fake does not hold is asked of the real file system under a folder no machine has, so it is missing as
// the real one says it: the one read failure that is a miss.
const nowhere = "/reason-machine-test-nowhere"

const fakeFs = Layer.effect(FileSystem.FileSystem)(
  Effect.gen(function* () {
    const state = yield* Fixture
    const real = yield* FileSystem.FileSystem
    return FileSystem.makeNoop({
      makeDirectory: (path, options) =>
        Ref.update(state.operations, A.append(Operation.cases.Mkdir.make({ path, options }))).pipe(
          Effect.andThen(Ref.set(state.cacheReady, path === cacheFolder && options?.recursive === true))
        ),
      readDirectory: (directory) =>
        Ref.update(state.operations, A.append(Operation.cases.Directory.make({ path: directory }))).pipe(
          Effect.andThen(state.unreadable.pipe(Ref.get, Effect.zip(Ref.get(state.vendorThere)))),
          Effect.flatMap(([refused, there]) =>
            A.contains(refused, directory)
              ? Effect.fail(unreadableFolder)
              : there
                ? Effect.succeed(["zulu-17", "adoptium-21"])
                : real.readDirectory(`${nowhere}${directory}`)
          )
        ),
      readFile: (path) =>
        Ref.update(state.operations, A.append(Operation.cases.Read.make({ path }))).pipe(
          Effect.andThen(state.jarPublished.pipe(Ref.get, Effect.zip(Ref.get(state.unreadable)))),
          Effect.flatMap(([published, refused]) =>
            A.contains(refused, path)
              ? Effect.fail(unreadableFile)
              : path === cacheJar && published
                ? Effect.succeed(bytes)
                : real.readFile(`${nowhere}${path}`)
          )
        ),
      readFileString: (path) =>
        Ref.get(state.released).pipe(
          Effect.flatMap((released) =>
            Ref.update(state.operations, A.append(Operation.cases.Report.make({ path, released })))
          ),
          Effect.andThen(state.unreadable.pipe(Ref.get, Effect.zip(Ref.get(state.reportThere)))),
          Effect.flatMap(([refused, there]) =>
            A.contains(refused, path)
              ? Effect.fail(unreadableFile)
              : path === reportPath && there
                ? Effect.succeed(profileReport)
                : real.readFileString(`${nowhere}${path}`)
          )
        ),
      makeTempDirectoryScoped: (options) =>
        options?.directory === cacheFolder
          ? Effect.acquireRelease(
              Ref.update(state.operations, A.append(Operation.cases.Staged.make({ path: stagingFolder }))).pipe(
                Effect.as(stagingFolder)
              ),
              () => Ref.update(state.operations, A.append(Operation.cases.Unstaged.make({ path: stagingFolder })))
            )
          : Effect.succeed("/fake/work"),
      writeFileString: (path, document) =>
        Ref.update(state.operations, A.append(Operation.cases.Document.make({ path, text: document }))),
      writeFile: (path, contents) =>
        Ref.update(state.operations, A.append(Operation.cases.Write.make({ path, bytes: contents }))).pipe(
          Effect.andThen(state.cacheReady.pipe(Ref.get, Effect.zip(Ref.get(state.failWrite)))),
          Effect.flatMap(([ready, fail]) =>
            ready && !fail && path === stagedJar ? Effect.void : Effect.fail(badWrite)
          )
        ),
      rename: (from, to) =>
        Ref.update(state.operations, A.append(Operation.cases.Rename.make({ from, to }))).pipe(
          Effect.andThen(Ref.set(state.jarPublished, from === stagedJar && to === cacheJar))
        )
    })
  })
).pipe(Layer.provide(BunFileSystem.layer))

const probeVersion = Match.type<string>().pipe(
  Match.when("java", () => "21.0.1"),
  Match.when("/usr/lib/jvm/adoptium-21/bin/java", () => "unreadable"),
  Match.when("/usr/lib/jvm/zulu-17/bin/java", () => "1.8.0_292"),
  Match.orElse(() => "17.0.2")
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
          yield* Ref.update(
            state.operations,
            A.append(
              Operation.cases.Spawn.make({ command: command.command, args: command.args, cwd: command.options.cwd })
            )
          )
        }
        yield* Deferred.succeed(state.spawning, undefined)
        const mode = yield* Ref.get(state.process)
        const exited = (code: number) =>
          Effect.succeed({
            exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(code)),
            exitStatus: Effect.succeed(ExitStatus.Exited({ code: ChildProcessSpawner.ExitCode(code) })),
            isRunning: Effect.succeed(false)
          })
        const outcome = yield* ProcessMode.match(mode, {
          Hang: () =>
            Deferred.await(state.allowSpawn).pipe(
              Effect.as({ exitCode: Effect.never, exitStatus: Effect.never, isRunning: Effect.succeed(true) })
            ),
          Succeed: () => exited(0),
          Fail: () => exited(7),
          Missing: () => Effect.fail(badSpawn),
          Unlaunchable: () => Effect.die(launchRefused),
          Broken: () => exited(0)
        })
        const version = ChildProcess.isStandardCommand(command) ? probeVersion(command.command) : "17.0.2"
        const handle = ChildProcessSpawner.makeHandle({
          pid: ChildProcessSpawner.ProcessId(1),
          ...outcome,
          kill: () => Effect.void,
          stdin: Sink.drain,
          stdout: ProcessMode.is.Broken(mode) ? Stream.die(brokenStream) : output("stdout"),
          stderr: output(`version "${version}"`),
          all: Stream.empty,
          getInputFd: () => Sink.drain,
          getOutputFd: () => Stream.empty,
          unref: Effect.succeed(Effect.void)
        })
        yield* Effect.addFinalizer(() => Ref.update(state.released, Num.increment))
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
    Effect.fnUntraced(function* (spawn): Effect.fn.Return<
      void,
      WorkFileNotWritten | MachineNotRead,
      Machine | Fixture
    > {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "Hang")
      yield* Ref.set(state.released, 0)
      yield* Ref.set(state.operations, [])
      if (spawn === "immediate") {
        yield* Deferred.succeed(state.allowSpawn, undefined)
      }
      const running = yield* Effect.forkChild(
        machine.robot(RobotRequest.make(Struct.assign(request, { command: "validate-profile" } as const)))
      )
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
      expect(result).toEqual(RobotResult.cases.Stopped.make({ output: `${profileReport}\nstopped after 5m` }))
      expect(released).toBe(1)
      const operations = yield* Ref.get(state.operations)
      expect(A.last(operations)).toEqual(Operation.cases.Report.makeOption({ path: reportPath, released: 1 }))
    })
  )

  it.effect(
    "passes the exact ROBOT commands, and reads the profile report after both streams for the profile check alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkFileNotWritten | MachineNotRead, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "Succeed")
      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.released, 0)
      const profile = yield* machine.robot(
        RobotRequest.make(Struct.assign(request, { command: "validate-profile" } as const))
      )
      const reason = yield* machine.robot(request)
      const operations = yield* Ref.get(state.operations)
      expect(operations).toStrictEqual([
        Operation.cases.Document.make({ path: "/fake/work/run.ttl", text: request.document }),
        Operation.cases.Spawn.make({
          command: "/fake/java",
          args: [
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
          cwd: "/fake/work"
        }),
        Operation.cases.Report.make({ path: reportPath, released: 1 }),
        Operation.cases.Document.make({ path: "/fake/work/run.ttl", text: request.document }),
        Operation.cases.Spawn.make({
          command: "/fake/java",
          args: ["-jar", cacheJar, "reason", "--input", "/fake/work/run.ttl", "--reasoner", "hermit"],
          cwd: "/fake/work"
        })
      ])
      expect(profile).toStrictEqual(
        RobotResult.cases.Exited.make({ code: 0, output: 'stdout\nversion "17.0.2"\nthe profile report' })
      )
      expect(reason).toStrictEqual(RobotResult.cases.Exited.make({ code: 0, output: 'stdout\nversion "17.0.2"' }))
    })
  )

  it.effect(
    "probes JAVA_HOME, PATH and the sorted vendor installations in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, MachineNotRead, Machine | Fixture | Path.Path> {
      const machine = yield* Machine
      const state = yield* Fixture
      const path = yield* Path.Path
      yield* Ref.set(state.process, "Succeed")
      yield* Ref.set(state.operations, [])
      const found = yield* machine.javas
      const operations = yield* Ref.get(state.operations)
      const cwd = path.resolve(".")
      expect(found).toStrictEqual([
        JavaFound.make({
          where: "/fake/java-home/bin/java",
          version: JavaVersion.makeOption({ text: "17.0.2", major: O.some(17) })
        }),
        JavaFound.make({ where: "java", version: JavaVersion.makeOption({ text: "21.0.1", major: O.some(21) }) }),
        JavaFound.make({
          where: "/usr/lib/jvm/adoptium-21/bin/java",
          version: JavaVersion.makeOption({ text: "unreadable", major: O.none() })
        }),
        JavaFound.make({
          where: "/usr/lib/jvm/zulu-17/bin/java",
          version: JavaVersion.makeOption({ text: "1.8.0_292", major: O.some(8) })
        })
      ])
      expect(operations).toStrictEqual([
        Operation.cases.Directory.make({ path: "/usr/lib/jvm" }),
        Operation.cases.Spawn.make({ command: "/fake/java-home/bin/java", args: ["-version"], cwd }),
        Operation.cases.Spawn.make({ command: "java", args: ["-version"], cwd }),
        Operation.cases.Spawn.make({ command: "/usr/lib/jvm/adoptium-21/bin/java", args: ["-version"], cwd }),
        Operation.cases.Spawn.make({ command: "/usr/lib/jvm/zulu-17/bin/java", args: ["-version"], cwd })
      ])
    })
  )

  it.effect(
    "preserves nonzero exit codes and treats a failed version probe as absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkFileNotWritten | MachineNotRead, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "Fail")
      const nonzero = yield* machine.robot(request)
      const failed = yield* machine.javas
      yield* Ref.set(state.process, "Missing")
      const missing = yield* machine.robot(request)
      expect(nonzero).toStrictEqual(RobotResult.cases.Exited.make({ code: 7, output: 'stdout\nversion "17.0.2"' }))
      expect(missing).toStrictEqual(RobotResult.cases.Stopped.make({ output: String(badSpawn) }))
      expect(A.map(failed, (java) => java.version)).toStrictEqual([O.none(), O.none(), O.none(), O.none()])
    })
  )

  it.effect(
    "reads and hashes the bytes at the final cache path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkFileNotWritten | MachineNotRead, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.jarPublished, true)
      const jar = yield* machine.jar
      const operations = yield* Ref.get(state.operations)
      expect(operations).toStrictEqual([Operation.cases.Read.make({ path: cacheJar })])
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
    "refuses a jar that is there and cannot be read, naming the read, where a missing one is a miss",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, MachineNotRead | O.Option<JarFound>, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      const missing = yield* machine.jar
      yield* Ref.set(state.jarPublished, true)
      yield* Ref.set(state.unreadable, [cacheJar])
      const refused = yield* Effect.flip(machine.jar)
      expect(missing).toStrictEqual(O.none())
      expect(refused).toStrictEqual(MachineNotRead.make({ step: "ReadJar", cause: unreadableFile }))
      expect(refusalSentence(refused)).toBe(
        `The reasoner did not start: the machine could not read the jar: ${Formatter.format(unreadableFile)}. Check that it may be read, then run again.`
      )
    })
  )

  it.effect(
    "probes no installed Java where their folder is not there, and refuses one that cannot be listed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      MachineNotRead | ReadonlyArray<JavaFound>,
      Machine | Fixture
    > {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "Succeed")
      yield* Ref.set(state.vendorThere, false)
      const without = yield* machine.javas
      yield* Ref.set(state.vendorThere, true)
      yield* Ref.set(state.unreadable, ["/usr/lib/jvm"])
      const refused = yield* Effect.flip(machine.javas)
      expect(A.map(without, (java) => java.where)).toStrictEqual(["/fake/java-home/bin/java", "java"])
      expect(refused).toStrictEqual(MachineNotRead.make({ step: "ListJavaInstallations", cause: unreadableFolder }))
    })
  )

  it.effect(
    "gives the profile check the report it wrote, none when it wrote none, and refuses one it cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      WorkFileNotWritten | MachineNotRead | RobotResult,
      Machine | Fixture
    > {
      const machine = yield* Machine
      const state = yield* Fixture
      const profile = RobotRequest.make(Struct.assign(request, { command: "validate-profile" } as const))
      yield* Ref.set(state.process, "Fail")
      yield* Ref.set(state.reportThere, false)
      const unwritten = yield* machine.robot(profile)
      yield* Ref.set(state.reportThere, true)
      yield* Ref.set(state.unreadable, [reportPath])
      const refused = yield* Effect.flip(machine.robot(profile))
      expect(unwritten).toStrictEqual(RobotResult.cases.Exited.make({ code: 7, output: 'stdout\nversion "17.0.2"' }))
      expect(refused).toStrictEqual(MachineNotRead.make({ step: "ReadProfileReport", cause: unreadableFile }))
    })
  )

  it.effect(
    "counts a place that cannot hold a command as a run that did not start, and lets a defect of its output reach whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkFileNotWritten | MachineNotRead, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "Unlaunchable")
      const unlaunched = yield* machine.robot(request)
      yield* Ref.set(state.process, "Broken")
      const run = yield* machine.robot(request).pipe(Effect.catchDefect(Effect.succeed))
      const probe = yield* machine.javas.pipe(Effect.catchDefect(Effect.succeed))
      expect(unlaunched).toStrictEqual(
        RobotResult.cases.Stopped.make({ output: "the system refused to spawn it: ENOTDIR" })
      )
      expect(run).toBe(brokenStream)
      expect(probe).toBe(brokenStream)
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
    "refuses a download whose body has not ended within five minutes, and stages nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | void, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      const pin = yield* robotPin
      yield* Ref.set(state.status, 200)
      yield* Ref.set(state.stalled, true)
      yield* Ref.set(state.signals, [])
      yield* Ref.set(state.operations, [])
      const fetching = yield* machine.fetch(pin.url).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust("299 seconds")
      const open = yield* Ref.get(state.signals)
      const early = A.map(open, (signal) => signal.aborted)
      yield* TestClock.adjust("2 seconds")
      const refused = yield* Fiber.join(fetching)
      const signals = yield* Ref.get(state.signals)
      const operations = yield* Ref.get(state.operations)
      expect(early).toEqual([false])
      expect(refused).toEqual(JarNotFetched.make({ url: pin.url, reason: "no whole jar arrived within 5m" }))
      expect(A.map(signals, (signal) => signal.aborted)).toEqual([true])
      expect(operations).toEqual([])
    })
  )

  it.effect(
    "publishes the downloaded bytes only after the staging write succeeds, and removes the staging folder either way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | JarNotFetched, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      const pin = yield* robotPin
      const final = `/fake/cache/inventory-import/robot/${pin.release}/${pin.file}`
      yield* Ref.set(state.status, 200)
      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.failWrite, true)
      const refused = yield* Effect.flip(machine.fetch(pin.url)).pipe(Effect.orDie)
      const failed = yield* Ref.get(state.operations)
      expect(refused).toEqual(JarNotFetched.make({ url: pin.url, reason: Formatter.format(badWrite) }))
      expect(failed).toEqual([
        Operation.cases.Mkdir.make({ path: cacheFolder, options: { recursive: true } }),
        Operation.cases.Staged.make({ path: stagingFolder }),
        Operation.cases.Write.make({ path: stagedJar, bytes }),
        Operation.cases.Unstaged.make({ path: stagingFolder })
      ])

      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.failWrite, false)
      yield* machine.fetch(pin.url)
      const published = yield* Ref.get(state.operations)
      expect(published).toEqual([
        Operation.cases.Mkdir.make({ path: cacheFolder, options: { recursive: true } }),
        Operation.cases.Staged.make({ path: stagingFolder }),
        Operation.cases.Write.make({ path: stagedJar, bytes }),
        Operation.cases.Rename.make({ from: stagedJar, to: final }),
        Operation.cases.Unstaged.make({ path: stagingFolder })
      ])
    })
  )

  it.effect(
    "creates the fresh cache recursively before staging and publishing the jar",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | JarNotFetched | MachineNotRead,
      Machine | Fixture
    > {
      const machine = yield* Machine
      const state = yield* Fixture
      const pin = yield* robotPin
      const initial = yield* machine.jar
      expect(initial).toEqual(O.none())
      yield* machine.fetch(pin.url)
      const operations = yield* Ref.get(state.operations)
      expect(operations).toStrictEqual([
        Operation.cases.Read.make({ path: cacheJar }),
        Operation.cases.Mkdir.make({ path: cacheFolder, options: { recursive: true } }),
        Operation.cases.Staged.make({ path: stagingFolder }),
        Operation.cases.Write.make({ path: stagedJar, bytes }),
        Operation.cases.Rename.make({ from: stagedJar, to: cacheJar }),
        Operation.cases.Unstaged.make({ path: stagingFolder })
      ])
    })
  )
})

interface LifecycleShape {
  readonly ready: Deferred.Deferred<ChildProcessSpawner.ChildProcessHandle>
  readonly releasing: Deferred.Deferred<readonly [directory: string, pid: ChildProcessSpawner.ProcessId, exit: string]>
}

class Lifecycle extends Context.Service<Lifecycle, LifecycleShape>()($I.id("Lifecycle")) {}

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
      Cause.TimeoutError | PlatformError.PlatformError | WorkFileNotWritten | MachineNotRead,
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
      expect(result).toStrictEqual(RobotResult.cases.Stopped.make({ output: "stopped after 5m" }))
      expect(exit).toContain("SIGKILL")
      expect(exists).toBe(false)
    })
  )
})

// A run whose document cannot be written starts no ROBOT: on main the write's failure was a defect.
const unwritable = FileSystem.makeNoop({
  makeTempDirectoryScoped: () => Effect.succeed("/fake/work"),
  writeFileString: () => Effect.fail(badWrite)
})
const unwritableMachine = machineLayer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      fakeHttp,
      Layer.succeed(FileSystem.FileSystem, unwritable),
      fakeSpawner,
      Path.layer,
      Digest.layerWebCrypto,
      config
    )
  ),
  Layer.provideMerge(Layer.effect(Fixture)(fixture))
)

layer(unwritableMachine)("the reasoner machine on a temporary folder it cannot write", (it) => {
  it.effect(
    "refuses the run, naming the step, and starts no ROBOT",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RobotResult, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.operations, [])
      const refused = yield* Effect.flip(machine.robot(request))
      expect(refused).toBeInstanceOf(WorkFileNotWritten)
      expect([refused.step, refused.cause]).toStrictEqual(["WriteDocument", badWrite])
      const operations = yield* Ref.get(state.operations)
      expect(A.filter(operations, Operation.guards.Spawn)).toStrictEqual([])
      expect(refusalSentence(refused)).toBe(
        `The reasoner was not started: its temporary files could not be written (write the document): ${Formatter.format(badWrite)}. Check that the temporary folder has room and may be written to, then run again.`
      )
    })
  )
})

// No cache folder at all: the machine is not built, and the gate says which settings to set. On main it was a defect.
const noCacheFolder = machineLayer.pipe(
  Layer.provide(
    Layer.mergeAll(
      fakeHttp,
      fakeFs,
      fakeSpawner,
      Path.layer,
      Digest.layerWebCrypto,
      ConfigProvider.layer(ConfigProvider.fromUnknown({ JAVA_HOME: "/fake/java-home" }))
    )
  ),
  Layer.provide(Layer.effect(Fixture)(fixture))
)

layer(Layer.empty)("the reasoner machine with neither XDG_CACHE_HOME nor HOME", (it) => {
  it.effect(
    "is not built, and refuses with the settings to set",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Context.Context<Machine>> {
      const refused = yield* noCacheFolder.pipe(Layer.build, Effect.scoped, Effect.flip)
      expect(refused).toBeInstanceOf(CacheFolderUnset)
      expect(refusalSentence(refused)).toBe(
        "The reasoner's jar is kept under the cache folder, and neither XDG_CACHE_HOME nor HOME is set. Set one of them and run again."
      )
    })
  )
})

// Relative settings: each is read from the folder the command runs in, so the Java probed and the jar read are the ones
// ROBOT is given from its temporary folder.
const relativeSettings = machineLayer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      fakeHttp,
      fakeFs,
      fakeSpawner,
      Path.layer,
      Digest.layerWebCrypto,
      ConfigProvider.layer(ConfigProvider.fromUnknown({ XDG_CACHE_HOME: "cache", JAVA_HOME: "java-home" }))
    )
  ),
  Layer.provideMerge(Layer.effect(Fixture)(fixture))
)

layer(relativeSettings)("the reasoner machine with relative JAVA_HOME and XDG_CACHE_HOME", (it) => {
  it.effect(
    "resolves both against the folder the command runs in",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      MachineNotRead | WorkFileNotWritten,
      Machine | Fixture | Path.Path
    > {
      const machine = yield* Machine
      const state = yield* Fixture
      const path = yield* Path.Path
      const cwd = path.resolve(".")
      yield* Ref.set(state.process, "Succeed")
      yield* Ref.set(state.operations, [])
      const javas = yield* machine.javas
      yield* machine.jar
      yield* machine.robot(request)
      const operations = yield* Ref.get(state.operations)
      const jar = path.join(cwd, "cache", "inventory-import", "robot", "v1.9.11", "robot.jar")
      expect(A.head(javas).pipe(O.map((java) => java.where))).toStrictEqual(
        O.some(path.join(cwd, "java-home", "bin", "java"))
      )
      expect(A.filter(operations, Operation.guards.Read)).toStrictEqual([Operation.cases.Read.make({ path: jar })])
      expect(A.map(A.filter(operations, Operation.guards.Spawn), (spawn) => spawn.args)).toContainEqual([
        "-jar",
        jar,
        "reason",
        "--input",
        "/fake/work/run.ttl",
        "--reasoner",
        "hermit"
      ])
    })
  )
})
