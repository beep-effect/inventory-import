import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { assert, describe, it, vi } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestClock from "effect/testing/TestClock"

import {
  DetachedLogUnavailableError,
  DetachedNotReadyError,
  DetachedProcess,
  DetachedSignalFailedError,
  DetachedSpawnFailedError,
  DetachedSpawnOptions,
  InvalidPidError,
  ProcessId
} from "@beep/github-actions/DetachedProcess"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnknownValue } from "@beep/schema/Wire"
import { throwInTest } from "@beep/test-throw"

import { fcRuns } from "./support/fcRuns.ts"
import { hostChildProcess, hostFs, hostOs, hostPath } from "./support/host.ts"

const EnvironmentRecord = S.Record(S.String, S.String).pipe(withStatics((schema) => ({ is: S.is(schema) })))

const { spawnSync } = hostChildProcess
const { mkdtempSync, readFileSync, rmSync } = hostFs
const { join } = hostPath

const CHILD_PATH = "/usr/local/bin:/usr/bin:/bin"

const POLL_ATTEMPTS = 100

// A scratch directory, removed when the test's scope closes.
const scratch = Effect.acquireRelease(
  Effect.sync(() => mkdtempSync(join(hostOs.tmpdir(), "effected-detached-"))),
  (directory) => Effect.sync(() => rmSync(directory, { recursive: true, force: true }))
)

const eventually = (predicate: () => boolean): Effect.Effect<boolean> =>
  Effect.repeat(Effect.sync(predicate), {
    schedule: Schedule.spaced("20 millis"),
    until: identity<boolean>,
    times: POLL_ATTEMPTS
  }).pipe(TestClock.withLive)

const alive = (pid: number): boolean => Result.isSuccess(Result.try(() => process.kill(pid, 0)))

/** Whether the child's log file (`self`) can be read yet and its text passes `test`. */
const logSatisfies: {
  (test: (text: string) => boolean): (self: string) => boolean
  (self: string, test: (text: string) => boolean): boolean
} = dual(2, (self: string, test: (text: string) => boolean): boolean =>
  Result.match(
    Result.try(() => readFileSync(self, "utf8")),
    { onFailure: () => false, onSuccess: test }
  )
)

/** What a test reads of the `process.kill` spy its layer installed. */
interface KillSpyShape {
  /** Every call `process.kill` received while the spy was held. */
  readonly calls: () => ReadonlyArray<Parameters<typeof process.kill>>
}

class KillSpy extends Context.Service<KillSpy, KillSpyShape>()(
  "@beep/github-actions/test/DetachedProcess.test/KillSpy"
) {}

// `process.kill` replaced by `fake` while the layer is held, restored after.
const spiedKill = (fake: () => true): Layer.Layer<KillSpy> =>
  Layer.effect(
    KillSpy,
    Effect.gen(function* () {
      const spy = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(process, "kill").mockImplementation(fake)),
        (held) => Effect.sync(() => held.mockRestore())
      )
      const calls: KillSpyShape["calls"] = () => spy.mock.calls
      return KillSpy.of({ calls })
    })
  )

/** What `process.kill` throws when the kernel refuses a signal: the errno code the reaper reads. */
class KillRefusedError extends S.TaggedError<KillRefusedError, { readonly brand: unique symbol }>(
  "@beep/github-actions/test/DetachedProcess.test/KillRefusedError"
)(
  "KillRefusedError",
  {
    code: S.String.pipe(S.annotateKey({ description: "The errno code process.kill threw." })),
    message: S.String.pipe(S.annotateKey({ description: "What the refused kill says." }))
  },
  { description: "A refused process.kill, carrying its errno code." }
) {}

const errno = (code: string): KillRefusedError => KillRefusedError.make({ code, message: `kill ${code}` })

describe("DetachedProcess", () => {
  describe("the bare-pid guard", () => {
    it.layer(
      spiedKill(() => true),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "refuses pid 0 WITHOUT signalling anything",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, KillSpy> {
          const { calls } = yield* KillSpy
          const error = yield* Effect.flip(DetachedProcess.reap(0, "SIGTERM"))
          assert.instanceOf(
            error,
            InvalidPidError,
            "pid 0 signals the whole process group, so reaping a decoded 0 would take down the runner's job"
          )
          assert.lengthOf(
            calls(),
            0,
            "the spy is what matters: checking the failure alone passes code that killed the group and THEN failed"
          )
        })
      )
    })

    it.layer(
      spiedKill(() => true),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "refuses pid -1 WITHOUT signalling anything",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, KillSpy> {
          const { calls } = yield* KillSpy
          const error = yield* Effect.flip(DetachedProcess.reap(-1, "SIGTERM"))
          assert.instanceOf(error, InvalidPidError)
          assert.lengthOf(calls(), 0, "process.kill must not have been called at all")
        })
      )
    })

    it.layer(
      spiedKill(() => true),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "refuses a non-integer pid",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, KillSpy> {
          const { calls } = yield* KillSpy
          const error = yield* Effect.flip(DetachedProcess.reap(Number.NaN, "SIGTERM"))
          assert.instanceOf(error, InvalidPidError)
          assert.lengthOf(calls(), 0)
        })
      )
    })

    it.layer(
      spiedKill(() => true),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "the control: a positive pid DOES reach process.kill",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, KillSpy> {
          const { calls } = yield* KillSpy
          const reaped = yield* DetachedProcess.reap(4242, "SIGTERM")
          assertTrue(reaped)
          assert.deepStrictEqual(
            calls(),
            [[4242, "SIGTERM"]],
            "the control keeps an implementation that never signals anything from passing"
          )
        })
      )
    })
  })

  describe("reap", () => {
    it.effect(
      "reports a real exited child as false",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const { pid } = spawnSync(process.execPath, ["-e", ""])
        assertTrue(Number.isSafeInteger(pid) && pid > 0, "a failed spawn must never reach a pid-0 group signal")
        const reaped = yield* DetachedProcess.reap(pid, "SIGCONT")
        assertFalse(
          reaped,
          "no spy: the waited-on child makes the real kill throw ESRCH; SIGCONT is harmless if the pid was reused"
        )
      })
    )

    it.layer(
      spiedKill(() => throwInTest(errno("ESRCH"))),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "reports an already-dead process as false rather than failing",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, KillSpy> {
          yield* KillSpy
          const reaped = yield* DetachedProcess.reap(4242, "SIGTERM")
          assertFalse(reaped, "a post phase finding its child already gone is the normal ending")
        })
      )
    })

    it.layer(
      spiedKill(() => throwInTest(errno("EPERM"))),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "fails typed when the signal is refused",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, KillSpy> {
          yield* KillSpy
          const error = yield* Effect.flip(DetachedProcess.reap(4242, "SIGTERM"))
          assert.instanceOf(error, DetachedSignalFailedError)
          assert.strictEqual(error.pid, 4242)
        })
      )
    })
  })

  describe("ProcessId", () => {
    it.effect(
      "refuses the zero a truncated state file decodes to",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const zero = yield* Effect.isFailure(S.decodeEffect(ProcessId)(0))
        assertTrue(zero, "the first of both defenses: the bad value never leaves ActionState, so it never reaches reap")
        const negative = yield* Effect.isFailure(S.decodeEffect(ProcessId)(-1))
        assertTrue(negative)
        const fractional = yield* Effect.isFailure(S.decodeEffect(ProcessId)(1.5))
        assertTrue(fractional)
      })
    )

    it.effect(
      "accepts a real pid",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* S.decodeEffect(ProcessId)(4242)
        assert.strictEqual(decoded, 4242)
      })
    )
  })

  describe("awaitReady", () => {
    it.effect(
      "returns as soon as the probe holds, without waiting",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        let calls = 0
        yield* DetachedProcess.awaitReady(
          Effect.sync(() => {
            calls += 1
            return true
          }),
          {}
        )
        assert.strictEqual(calls, 1, "a probe that already holds must not be retried")
      })
    )

    it.effect(
      "polls until the probe holds",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        let calls = 0
        const probe = Effect.sync(() => {
          calls += 1
          return calls >= 3
        })
        const fiber = yield* Effect.forkChild(DetachedProcess.awaitReady(probe, { interval: "100 millis" }))
        yield* TestClock.adjust("100 millis")
        yield* TestClock.adjust("100 millis")
        yield* Fiber.join(fiber)
        assert.strictEqual(calls, 3)
      })
    )

    it.effect(
      "fails typed once the attempts are exhausted",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const fiber = yield* DetachedProcess.awaitReady(Effect.succeed(false), {
          interval: "10 millis",
          attempts: 2
        }).pipe(Effect.flip, Effect.forkChild)
        yield* TestClock.adjust("10 millis")
        yield* TestClock.adjust("10 millis")
        const error = yield* Fiber.join(fiber)
        assert.instanceOf(error, DetachedNotReadyError)
      })
    )

    it.effect(
      "propagates a probe failure rather than retrying it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const misconfigured = "probe is misconfigured"
        let calls = 0
        const probe = Effect.suspend(() => {
          calls += 1
          return Effect.fail(misconfigured)
        })
        const error = yield* Effect.flip(DetachedProcess.awaitReady(probe, { attempts: 5 }))
        assert.strictEqual(error, misconfigured)
        assert.strictEqual(
          calls,
          1,
          "a probe that cannot run is not a child not up yet; retrying turns a config error into a bare timeout"
        )
      })
    )
  })

  describe("httpProbe", () => {
    /** Where the loopback server of a test answers. */
    interface ServerUrlShape {
      /** The address of the server's `/status` route. */
      readonly url: string
    }

    class ServerUrl extends Context.Service<ServerUrl, ServerUrlShape>()(
      "@beep/github-actions/test/DetachedProcess.test/ServerUrl"
    ) {}

    // A real loopback server answering every request with `response`, bound for as long as the layer is held.
    const serverLayer = (
      response: HttpServerResponse.HttpServerResponse
    ): Layer.Layer<ServerUrl, HttpServerError.ServeError> =>
      Layer.effect(
        ServerUrl,
        Effect.gen(function* () {
          const server = yield* Layer.build(NodeHttpServer.layerTest)
          yield* Effect.succeed(response).pipe(HttpServer.serveEffect(), Effect.provideContext(server))
          const origin = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
          const url: ServerUrlShape["url"] = `${origin}/status`
          return ServerUrl.of({ url })
        })
      )

    // A port a server was bound to and has since released, so a connection to it is refused.
    const closedEphemeralPort = Effect.scoped(
      Effect.gen(function* () {
        const server = yield* Layer.build(NodeHttpServer.layerTest)
        return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
      })
    )

    it.layer(Layer.mergeAll(serverLayer(HttpServerResponse.text("ok", { status: 200 })), FetchHttpClient.layer), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "answers true for a 2xx response",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ServerUrl | HttpClient.HttpClient> {
          const { url } = yield* ServerUrl
          const ready = yield* DetachedProcess.httpProbe(url)
          assertTrue(ready)
        })
      )
    })

    it.layer(
      Layer.mergeAll(serverLayer(HttpServerResponse.text("warming up", { status: 503 })), FetchHttpClient.layer),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "answers false for a non-2xx response — answering is not ready",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ServerUrl | HttpClient.HttpClient> {
          const { url } = yield* ServerUrl
          const ready = yield* DetachedProcess.httpProbe(url)
          assertFalse(ready)
        })
      )
    })

    it.layer(FetchHttpClient.layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "collapses a refused connection to false rather than failing",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, HttpServerError.ServeError, HttpClient.HttpClient> {
          const origin = yield* closedEphemeralPort
          const ready = yield* DetachedProcess.httpProbe(`${origin}/status`)
          assertFalse(
            ready,
            "reaching this line is the point: a probe letting the transport error through fails the effect instead"
          )
        })
      )
    })

    it.layer(Layer.mergeAll(serverLayer(HttpServerResponse.empty({ status: 200 })), FetchHttpClient.layer), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "composes with awaitReady: an answering child reports ready",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          DetachedNotReadyError,
          ServerUrl | HttpClient.HttpClient
        > {
          const { url } = yield* ServerUrl
          yield* DetachedProcess.awaitReady(DetachedProcess.httpProbe(url), {
            interval: "10 millis",
            attempts: 2
          })
        })
      )
    })
  })

  describe("the ops seam", () => {
    const defectMessage = (exit: Exit.Exit<unknown, unknown>): string =>
      Exit.match(exit, {
        onSuccess: () => assert.fail("an unstubbed member must die, never succeed"),
        onFailure: (cause) => {
          assertTrue(Cause.hasDies(cause), "an unstubbed member must die, never fail typed")
          const defect = Cause.squash(cause)
          assertTrue(defect instanceof Error)
          return defect.message
        }
      })

    it("ops IS the real statics — same references, not wrappers", () => {
      assert.strictEqual(DetachedProcess.ops.spawn, DetachedProcess.spawn)
      assert.strictEqual(DetachedProcess.ops.awaitReady, DetachedProcess.awaitReady)
      assert.strictEqual(DetachedProcess.ops.reap, DetachedProcess.reap)
    })

    describe("makeTestOps", () => {
      it.effect(
        "an unstubbed member dies loudly, naming the member and the fix",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const ops = DetachedProcess.makeTestOps()
          const exit = yield* Effect.exit(ops.reap(4242, "SIGTERM"))
          const message = defectMessage(exit)
          assert.include(message, "reap")
          assert.include(message, "not stubbed")
        })
      )

      it.effect(
        "each member names ITSELF — spawn does not die blaming reap",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const ops = DetachedProcess.makeTestOps()
          const spawned = yield* Effect.exit(ops.spawn({ command: "node", logFile: "/tmp/never.log" }))
          assert.include(defectMessage(spawned), "spawn")
          const awaited = yield* Effect.exit(ops.awaitReady(Effect.succeed(true), {}))
          assert.include(defectMessage(awaited), "awaitReady")
        })
      )

      it.effect(
        "a stubbed member serves while the rest still die",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const reaped: Array<number> = []
          const ops = DetachedProcess.makeTestOps({
            reap: dual(2, (pid: number, _signal: NodeJS.Signals) =>
              Effect.sync(() => {
                reaped.push(pid)
                return true
              })
            )
          })
          const answered = yield* ops.reap(4242, "SIGTERM")
          assertTrue(answered)
          assert.deepStrictEqual(reaped, [4242])
          const spawned = yield* Effect.exit(ops.spawn({ command: "node", logFile: "/tmp/never.log" }))
          assert.include(defectMessage(spawned), "spawn", "the overrides must not soften the rest of the double")
        })
      )

      it.effect(
        "dying is lazy — building the double runs nothing",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const ops = DetachedProcess.makeTestOps()
          const described = ops.reap(4242, "SIGTERM")
          assertTrue(
            Effect.isEffect(described),
            "an eagerly throwing double could not be built by a test that only calls its stubbed members"
          )
          const exit = yield* Effect.exit(described)
          const message = defectMessage(exit)
          assert.include(message, "reap")
        })
      )
    })
  })

  describe("spawn", () => {
    it.effect(
      "starts a detached child, routes its output to the log file, and survives to be reaped",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const directory = yield* scratch
        const logFile = join(directory, "child.log")
        const pid = yield* DetachedProcess.spawn({
          command: process.execPath,
          args: ["-e", "process.stdout.write('hello from the child\\n'); setTimeout(() => {}, 30000);"],
          logFile
        })
        assert.isAbove(pid, 0)

        const wrote = yield* eventually(() => logSatisfies(logFile, Str.includes("hello from the child")))
        assertTrue(wrote, "the child's stdout must reach the log file")

        const reaped = yield* DetachedProcess.reap(pid, "SIGTERM")
        assertTrue(reaped)
        const gone = yield* eventually(() => !alive(pid))
        assertTrue(gone, "the reaped child must actually exit")
      })
    )

    it.effect(
      "a supplied base replaces the parent's environment wholesale, with env merged over it",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
          const directory = yield* scratch
          const logFile = join(directory, "env.log")
          const PARENT_ONLY = "EFFECTED_DETACHED_PARENT_ONLY"
          vi.stubEnv(PARENT_ONLY, "parent-only")
          assert.strictEqual(
            import.meta.env[PARENT_ONLY],
            "parent-only",
            "the control: the parent must hold the variable the child must lack"
          )
          const pid = yield* DetachedProcess.spawn({
            command: process.execPath,
            args: ["-e", "process.stdout.write(JSON.stringify(process.env));"],
            logFile,
            base: { ONLY: "1", PATH: CHILD_PATH, DROPPED: undefined },
            env: { X: "y" }
          })
          assert.isAbove(pid, 0)
          const wrote = yield* eventually(() => logSatisfies(logFile, Str.endsWith("}")))
          assertTrue(wrote, "the child must have printed its environment")
          const seen = yield* UnknownValue.FromJson.decodeEffect(readFileSync(logFile, "utf8"))
          assertTrue(EnvironmentRecord.is(seen), "expected a string environment record")
          assert.strictEqual(seen["ONLY"], "1")
          assert.strictEqual(seen["X"], "y")
          assert.strictEqual(seen["PATH"], CHILD_PATH)
          assert.notProperty(
            seen,
            PARENT_ONLY,
            "the base is the whole inherited block, so the parent's own variables must not leak past it"
          )
          assert.notProperty(seen, "DROPPED", "an undefined base value is dropped, never stringified")
          assert.notInclude(R.values(seen), "undefined")
        },
        Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))
      )
    )

    it.effect(
      "env overrides a key the base also carries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const directory = yield* scratch
        const logFile = join(directory, "env.log")
        yield* DetachedProcess.spawn({
          command: process.execPath,
          args: ["-e", "process.stdout.write(JSON.stringify(process.env));"],
          logFile,
          base: { PATH: CHILD_PATH, KEY: "from-base" },
          env: { KEY: "from-env" }
        })
        const wrote = yield* eventually(() => logSatisfies(logFile, Str.endsWith("}")))
        assertTrue(wrote, "the child must have printed its environment")
        const seen = yield* UnknownValue.FromJson.decodeEffect(readFileSync(logFile, "utf8"))
        assertTrue(EnvironmentRecord.is(seen), "expected a string environment record")
        assert.strictEqual(seen["KEY"], "from-env")
      })
    )

    it.effect(
      "fails typed when the command does not exist",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const directory = yield* scratch
        const error = yield* Effect.flip(
          DetachedProcess.spawn({
            command: join(directory, "no-such-binary"),
            logFile: join(directory, "child.log")
          })
        )
        assert.instanceOf(error, DetachedSpawnFailedError)
      })
    )

    it.effect(
      "fails typed when the log file cannot be opened",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const directory = yield* scratch
        const error = yield* Effect.flip(
          DetachedProcess.spawn({
            command: process.execPath,
            args: ["-e", ""],
            logFile: join(directory, "missing", "child.log")
          })
        )
        assertTrue(S.is(DetachedLogUnavailableError)(error))
        assert.instanceOf(error, DetachedLogUnavailableError)
        assert.include(error.path, "child.log")
      })
    )
  })
})

describe("DetachedSpawnOptions schema contract", () => {
  it.effect(
    "keeps absent options absent and rejects explicit undefined",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const minimal: DetachedSpawnOptions.Encoded = { command: "node", logFile: "/tmp/child.log" }
      const decodedMinimal = yield* S.decodeEffect(DetachedSpawnOptions)(minimal)
      assert.deepStrictEqual(decodedMinimal, minimal)
      for (const key of ["args", "cwd", "base", "env"]) {
        assert.isFalse(
          S.is(DetachedSpawnOptions)({ ...minimal, [key]: undefined }),
          "exact optional keys: an absent option is omitted, never undefined"
        )
      }
      const configured: DetachedSpawnOptions.Encoded = {
        ...minimal,
        args: ["worker.js"],
        cwd: "/work",
        base: { PATH: undefined, HOME: "/var/lib/ci" },
        env: { MODE: "worker" }
      }
      const decodedConfigured = yield* S.decodeEffect(DetachedSpawnOptions)(configured)
      assert.deepStrictEqual(decodedConfigured, configured)
    })
  )

  it("requires command and logFile and distinguishes base from additions", () => {
    assertFalse(S.is(DetachedSpawnOptions)({ command: "node" }))
    assertFalse(S.is(DetachedSpawnOptions)({ logFile: "/tmp/child.log" }))
    assertFalse(S.is(DetachedSpawnOptions)({ command: "node", logFile: "/tmp/child.log", args: [42] }))
    assertFalse(S.is(DetachedSpawnOptions)({ command: "node", logFile: "/tmp/child.log", env: { PATH: undefined } }))
    assertFalse(S.is(DetachedSpawnOptions)({ command: "node", logFile: "/tmp/child.log", base: { PATH: 42 } }))
  })
})

describe("ProcessId codec property", () => {
  it.effect.prop(
    "ProcessId round-trips through its codec",
    [Arbitrary.schema(ProcessId)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(ProcessId)(value)
      const decoded = yield* S.decodeEffect(ProcessId)(encoded)
      assert.deepStrictEqual(decoded, value)
    }),
    { arbitrary: fcRuns(100) }
  )
})
