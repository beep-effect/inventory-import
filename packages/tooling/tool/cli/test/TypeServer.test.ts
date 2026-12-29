/**
 * The shared checker follows changes on disk and separates projects with identical edited bytes.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as TestClock from "effect/testing/TestClock"

import { API, Snapshot } from "tsrs/async"
import { vi } from "vitest"

import { TypeCheckAnswer, TypeCheckQuestion } from "../src/commands/Check/TypeCheck.schema.ts"
import { makeChecker } from "../src/commands/Check/TypeServer.command.ts"

const dependencies = new URL("../", import.meta.resolve("effect/package.json")).pathname
const text = 'import { value } from "./value"\nexport const checked: number = value\n'

const roomy = { used: Effect.succeed(0), keepAtMost: 1 }

const fixture = Effect.fnUntraced(function* (
  value: string
): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "type-server-" }).pipe(Effect.flatMap(fs.realPath))
  yield* fs.symlink(dependencies, path.join(root, "node_modules"))
  yield* fs.writeFileString(path.join(root, "tsconfig.json"), '{"compilerOptions":{"types":[],"strict":true}}')
  yield* fs.writeFileString(path.join(root, "index.ts"), text)
  yield* fs.writeFileString(path.join(root, "value.ts"), `export const value = ${value}`)
  return root
})

/** Send a signal to the compilers this process started. */
const signalCompilers = Effect.fnUntraced(function* (
  signal: "SIGSTOP" | "SIGKILL"
): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const children = yield* fs.readFileString(`/proc/${Process.pid}/task/${Process.pid}/children`)
  for (const child of A.filter(Str.split(" ")(Str.trim(children)), Str.isNonEmpty)) {
    const name = yield* fs.readFileString(`/proc/${child}/comm`)
    if (Str.trim(name) === "tsrs") Process.kill(Number(child), signal)
  }
})

/** Whether a fiber ends without the clock moving. A fiber that hangs says so instead of holding the test. */
const ends = <Value, Failure>(fiber: Fiber.Fiber<Value, Failure>): Effect.Effect<boolean> =>
  Effect.yieldNow.pipe(
    Effect.repeat({ until: () => P.isNotUndefined(fiber.pollUnsafe()), times: 1000 }),
    Effect.map(() => P.isNotUndefined(fiber.pollUnsafe()))
  )

/** Send a signal to every compiler just before the edited file is read for the given time. */
const signalAtRead = Effect.fnUntraced(function* (input: {
  readonly read: number
  readonly signal: "SIGSTOP" | "SIGKILL"
}): Effect.fn.Return<
  {
    readonly fs: FileSystem.FileSystem
    readonly sent: Effect.Effect<void>
    readonly endCompilers: Effect.Effect<void>
  },
  never,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const sent = yield* Deferred.make<void>()
  let reads = 0
  const readFile = Effect.fnUntraced(function* (
    file: string
  ): Effect.fn.Return<Uint8Array, PlatformError.PlatformError> {
    reads += 1
    if (reads === input.read) {
      yield* signalCompilers(input.signal).pipe(Effect.provideService(FileSystem.FileSystem, fs))
      yield* Deferred.succeed(sent, undefined)
    }
    return yield* fs.readFile(file)
  })
  return {
    fs: FileSystem.FileSystem.of({ ...fs, readFile }),
    sent: Deferred.await(sent),
    endCompilers: signalCompilers("SIGKILL").pipe(Effect.provideService(FileSystem.FileSystem, fs), Effect.orDie)
  }
})

const clean = TypeCheckAnswer.cases.Clean.make({})
const timedOut = TypeCheckAnswer.cases.Unanswered.make({ reason: "TimedOut" })
const unknownFile = TypeCheckAnswer.cases.Unanswered.make({ reason: "UnknownFile" })

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))((it) => {
  it.effect(
    "uses a referenced project for browser tests excluded from the default test project",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const digest = yield* Digest.Digest
      const root = yield* fixture('"wrong"')
      yield* fs.writeFileString(`${root}/tsconfig.json`, '{"files":[],"references":[{"path":"./tsconfig.web.json"}]}')
      yield* fs.writeFileString(`${root}/tsconfig.test.json`, '{"files":["value.ts"]}')
      yield* fs.writeFileString(`${root}/tsconfig.web.json`, '{"files":["index.ts"],"compilerOptions":{"types":[]}}')
      const sha256 = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
      const checker = yield* makeChecker(roomy)
      const answer = yield* checker.ask(TypeCheckQuestion.make({ root, file: "index.ts", sha256 }))
      expect(answer).toMatchObject({ diagnostics: [{ line: 2, column: 14, code: 2322 }] })
    })
  )

  it.effect(
    "checks the requested bytes against the current dependencies in their own checkout",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const digest = yield* Digest.Digest
      const sha256 = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
      const checker = yield* makeChecker(roomy)
      const root = yield* fixture('"wrong"')
      const other = yield* fixture("1")
      const question = TypeCheckQuestion.make({ root, file: "index.ts", sha256 })
      const refused = yield* checker.ask(question)
      assertTrue(TypeCheckAnswer.guards.Errors(refused))
      expect(refused).toMatchObject({
        diagnostics: [{ line: 2, column: 14, code: 2322 }]
      })
      yield* fs.writeFileString(`${root}/value.ts`, "export const value = 42")
      const corrected = yield* checker.ask(question)
      expect(corrected).toEqual(TypeCheckAnswer.cases.Clean.make({}))
      yield* fs.writeFileString(`${root}/value.ts`, 'export const value = "again"')
      const [bad, good] = yield* Effect.all(
        [checker.ask(question), checker.ask(TypeCheckQuestion.make({ root: other, file: question.file, sha256 }))],
        { concurrency: 2 }
      )
      expect(bad).toMatchObject({ diagnostics: [{ line: 2, column: 14, code: 2322 }] })
      expect(good).toEqual(TypeCheckAnswer.cases.Clean.make({}))
      yield* fs.writeFileString(`${root}/index.ts`, "export const changed = true")
      const stale = yield* checker.ask(question)
      expect(stale).toEqual(TypeCheckAnswer.cases.ContentChanged.make({}))
      const elsewhere = yield* checker.ask(TypeCheckQuestion.make({ root: other, file: question.file, sha256 }))
      expect(elsewhere).toEqual(TypeCheckAnswer.cases.Clean.make({}))
    })
  )

  it.effect(
    "replaces a heavy compiler after an answer while the next question waits",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
    > {
      const digest = yield* Digest.Digest
      const sha256 = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
      const root = yield* fixture('"wrong"')
      const other = yield* fixture("1")
      const fs = yield* FileSystem.FileSystem
      const spied = <Method extends "close" | "createSnapshot">(method: Method) =>
        Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(API.prototype, method)),
          (installed) => Effect.sync(() => installed.mockRestore())
        )
      const closes = yield* spied("close")
      const snapshots = yield* spied("createSnapshot")
      // A question looks its file up first, so this counts the questions that have started.
      const started: Array<string> = []
      const counted = FileSystem.FileSystem.of({
        ...fs,
        realPath: Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError> {
          started.push(file)
          return yield* fs.realPath(file)
        })
      })
      const replacing = yield* Deferred.make<void>()
      const mayReplace = yield* Deferred.make<void>()
      // The first answer leaves too much in use, and its replacement is held at that reading.
      const heavyOnce = Deferred.succeed(replacing, undefined).pipe(
        Effect.flatMap((first) => (first ? mayReplace.pipe(Deferred.await, Effect.as(2)) : Effect.succeed(0)))
      )
      const checker = yield* makeChecker({ used: heavyOnce, keepAtMost: 1 }).pipe(
        Effect.provideService(FileSystem.FileSystem, counted)
      )
      const first = yield* Effect.forkChild(checker.ask(TypeCheckQuestion.make({ root, file: "index.ts", sha256 })))
      yield* Deferred.await(replacing)
      const second = yield* Effect.forkChild(
        checker.ask(TypeCheckQuestion.make({ root: other, file: "index.ts", sha256 })),
        { startImmediately: true }
      )
      expect(started).toEqual([`${root}/index.ts`])
      yield* Deferred.succeed(mayReplace, undefined)
      const refused = yield* Fiber.join(first)
      const clean = yield* Fiber.join(second)
      expect(refused).toMatchObject({ diagnostics: [{ line: 2, column: 14, code: 2322 }] })
      expect(clean).toEqual(TypeCheckAnswer.cases.Clean.make({}))
      const [before, after] = snapshots.mock.contexts
      expect(snapshots).toHaveBeenCalledTimes(2)
      expect(after).not.toBe(before)
      expect(closes.mock.contexts).toEqual([before])
    })
  )

  // Each question reads the edited file once before it asks the compiler and once after the compiler's answer.
  it.effect.each([
    { waitsFor: "a question", read: 3, before: [clean], method: "parseConfigFile" as const },
    { waitsFor: "the release of a project", read: 2, before: [], method: "dispose" as const }
  ])(
    "gives up on a compiler that is alive and silent on $waitsFor",
    Effect.fnUntraced(function* ({
      read,
      before,
      method
    }): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
    > {
      const digest = yield* Digest.Digest
      const sha256 = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
      const root = yield* fixture("1")
      const question = TypeCheckQuestion.make({ root, file: "index.ts", sha256 })
      const stopped = yield* signalAtRead({ read, signal: "SIGSTOP" })
      const server = yield* Scope.make()
      const checker = yield* makeChecker(roomy).pipe(
        Effect.provideService(FileSystem.FileSystem, stopped.fs),
        Scope.provide(server)
      )
      // Whatever still waits for a stopped compiler is freed when the test ends.
      yield* Effect.addFinalizer(() => stopped.endCompilers)
      const answers = yield* Effect.forEach(before, () => checker.ask(question), { concurrency: 1 })
      expect(answers).toEqual(before)
      const requested = yield* Effect.acquireRelease(
        Effect.sync(() =>
          method === "dispose" ? vi.spyOn(Snapshot.prototype, method) : vi.spyOn(API.prototype, method)
        ),
        (installed) => Effect.sync(() => installed.mockRestore())
      )
      const waiting = yield* Effect.forkChild(checker.ask(question), { startImmediately: true })
      yield* stopped.sent
      yield* Effect.yieldNow.pipe(Effect.repeat({ until: () => P.isNotUndefined(requested.mock.lastCall) }))
      yield* TestClock.adjust("9 seconds")
      expect(waiting.pollUnsafe()).toBeUndefined()
      yield* TestClock.adjust("1 second")
      const gaveUp = yield* ends(waiting)
      expect(gaveUp).toBe(true)
      const answer = yield* Fiber.join(waiting)
      expect(answer).toEqual(timedOut)
      const reason = yield* Effect.flip(checker.silent)
      expect(reason.message).toBe("The compiler gave no answer within 10s, so the server stops.")
      const stopping = yield* Effect.forkDetach(Scope.close(server, Exit.void))
      const stops = yield* ends(stopping)
      expect(stops).toBe(true)
    })
  )

  it.effect(
    "replaces a compiler whose process ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
    > {
      const digest = yield* Digest.Digest
      const sha256 = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
      const root = yield* fixture("1")
      const question = TypeCheckQuestion.make({ root, file: "index.ts", sha256 })
      const ended = yield* signalAtRead({ read: 3, signal: "SIGKILL" })
      const checker = yield* makeChecker(roomy).pipe(Effect.provideService(FileSystem.FileSystem, ended.fs))
      const answers = yield* Effect.forEach([1, 2, 3], () => checker.ask(question), { concurrency: 1 })
      expect(answers).toEqual([clean, unknownFile, clean])
    })
  )
})
