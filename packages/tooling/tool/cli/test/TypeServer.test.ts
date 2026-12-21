/**
 * The shared checker follows changes on disk and separates projects with identical edited bytes.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"

import { TypeCheckAnswer, TypeCheckQuestion } from "../src/commands/Check/TypeCheck.schema.ts"
import { makeChecker } from "../src/commands/Check/TypeServer.command.ts"

const dependencies = new URL("../", import.meta.resolve("effect/package.json")).pathname
const text = 'import { value } from "./value"\nexport const checked: number = value\n'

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
    "checks the requested bytes against the current dependencies in their own checkout",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const digest = yield* Digest.Digest
      const sha256 = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
      const checker = makeChecker()
      const root = yield* fixture('"wrong"')
      const other = yield* fixture("1")
      const question = TypeCheckQuestion.make({ root, file: "index.ts", sha256 })
      expect(yield* checker.ask(question)).toMatchObject({
        _tag: "Errors",
        diagnostics: [{ line: 2, column: 14, code: 2322 }]
      })
      yield* fs.writeFileString(`${root}/value.ts`, "export const value = 42")
      expect(yield* checker.ask(question)).toEqual(TypeCheckAnswer.cases.Clean.make({}))
      yield* fs.writeFileString(`${root}/index.ts`, "export const changed = true")
      expect(yield* checker.ask(question)).toEqual(TypeCheckAnswer.cases.ContentChanged.make({}))
      expect(yield* checker.ask(TypeCheckQuestion.make({ ...question, root: other }))).toEqual(
        TypeCheckAnswer.cases.Clean.make({})
      )
    })
  )
})
