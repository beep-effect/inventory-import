/**
 * The real reasoner machine against recorded process, HTTP and filesystem services.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { JarNotFetched, Machine, RobotRequest, RobotResult, robotPin } from "../src/Reason.service.ts"
import { machineLayer } from "../src/ReasonMachine.service.ts"
import { $OntologyId } from "../src/internal/identity.ts"

const $I = $OntologyId.create("ReasonMachineTest")
const bytes = new Uint8Array([23, 42, 255])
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

type ProcessMode = "hang" | "succeed" | "fail" | "missing"

interface FixtureShape {
  readonly operations: Ref.Ref<ReadonlyArray<ReadonlyArray<unknown>>>
  readonly status: Ref.Ref<number>
  readonly signals: Ref.Ref<ReadonlyArray<AbortSignal>>
  readonly failWrite: Ref.Ref<boolean>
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
  const started: FixtureShape["started"] = yield* Deferred.make<void>()
  const released: FixtureShape["released"] = yield* Ref.make(0)
  const process: FixtureShape["process"] = yield* Ref.make<ProcessMode>("hang")
  return Fixture.of({ operations, status, signals, failWrite, started, released, process })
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
      makeDirectory: () => Effect.void,
      readDirectory: () => Effect.succeed([]),
      readFileString: () =>
        Ref.get(state.released).pipe(
          Effect.flatMap((released) => Ref.update(state.operations, A.append(["report", released]))),
          Effect.as("")
        ),
      makeTempDirectoryScoped: () => Effect.succeed("/fake/work"),
      writeFileString: (path, document) => Ref.update(state.operations, A.append(["document", path, document])),
      writeFile: (path, contents) =>
        Ref.update(state.operations, A.append(["write", path, contents])).pipe(
          Effect.andThen(Ref.get(state.failWrite)),
          Effect.flatMap((fail) => (fail ? Effect.fail(badWrite) : Effect.void))
        ),
      rename: (from, to) => Ref.update(state.operations, A.append(["rename", from, to]))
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
        yield* Ref.update(state.operations, A.append(["spawn", command]))
        const mode = yield* Ref.get(state.process)
        if (mode === "missing") {
          return yield* badSpawn
        }
        const handle = ChildProcessSpawner.makeHandle({
          pid: ChildProcessSpawner.ProcessId(1),
          exitCode:
            mode === "hang" ? Effect.never : Effect.succeed(ChildProcessSpawner.ExitCode(mode === "succeed" ? 0 : 7)),
          isRunning: Effect.succeed(mode === "hang"),
          kill: () => Effect.void,
          stdin: Sink.drain,
          stdout: output("stdout"),
          stderr: output('version "17.0.2"'),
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

const services = Layer.mergeAll(
  fakeHttp,
  fakeFs,
  fakeSpawner,
  Path.layer,
  Digest.layerWebCrypto,
  ConfigProvider.layer(ConfigProvider.fromUnknown({ XDG_CACHE_HOME: "/fake/cache" }))
)

const liveUnderTest = machineLayer.pipe(Layer.provide(services), Layer.provideMerge(Layer.effect(Fixture)(fixture)))

layer(liveUnderTest)("the reasoner machine", (it) => {
  it.effect(
    "stops a hanging process at the deadline and releases its scope",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "hang")
      yield* Ref.set(state.released, 0)
      yield* Ref.set(state.operations, [])
      const running = yield* Effect.forkChild(machine.robot(request))
      yield* Deferred.await(state.started)
      yield* TestClock.adjust("301 seconds")
      const result = yield* Fiber.join(running)
      const released = yield* Ref.get(state.released)
      expect(result).toEqual(RobotResult.make({ code: 1, output: "stopped after 5m" }))
      expect(released).toBe(1)
      const operations = yield* Ref.get(state.operations)
      expect(A.last(operations)).toEqual(O.some(["report", 1]))
    })
  )

  it.effect(
    "preserves exit codes, stream order and Java-probe absence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const machine = yield* Machine
      const state = yield* Fixture
      yield* Ref.set(state.process, "succeed")
      const working = yield* machine.robot(request)
      const javas = yield* machine.javas
      yield* Ref.set(state.process, "fail")
      const nonzero = yield* machine.robot(request)
      const failed = yield* machine.javas
      yield* Ref.set(state.process, "missing")
      const missing = yield* machine.robot(request)
      expect(working).toEqual(RobotResult.make({ code: 0, output: 'stdout\nversion "17.0.2"' }))
      expect(nonzero).toEqual(RobotResult.make({ code: 7, output: working.output }))
      expect(missing).toEqual(RobotResult.make({ code: 1, output: String(badSpawn) }))
      expect(A.map(javas, (java) => java.version)).toEqual([O.some("17.0.2")])
      expect(A.map(failed, (java) => java.version)).toEqual([O.none()])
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
      expect(failed).toEqual([["write", staged, bytes]])

      yield* Ref.set(state.operations, [])
      yield* Ref.set(state.failWrite, false)
      yield* machine.fetch(pin.url)
      const published = yield* Ref.get(state.operations)
      expect(published).toEqual([
        ["write", staged, bytes],
        ["rename", staged, final]
      ])
    })
  )
})
