/**
 * The shared checker follows changes on disk and separates projects with identical edited bytes.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"

import { API } from "tsrs/async"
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
})
