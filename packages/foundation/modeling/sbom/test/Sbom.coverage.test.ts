import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Sbom, SbomWriteError } from "@beep/sbom/Sbom"
import { Component } from "@beep/sbom/SbomDocument"

const document = Sbom.generate({ root: Component.make({ type: "library", name: "root" }), components: [] })

const absent = FileSystem.makeNoop({})

const parentOf = (path: string): string =>
  O.match(Str.lastIndexOf("/")(path), {
    onNone: () => "/",
    onSome: (index) => (index === 0 ? "/" : Str.slice(0, index)(path))
  })

const memoryFileSystemLayer: Layer.Layer<FileSystem.FileSystem> = Layer.sync(FileSystem.FileSystem, () => {
  const files = MutableHashMap.empty<string, string>()
  return FileSystem.makeNoop({
    writeFileString: (path, data) =>
      parentOf(path) === "/"
        ? Effect.sync(() => {
            MutableHashMap.set(files, path, data)
          })
        : absent.writeFileString(path, data),
    readFileString: (path) =>
      files.pipe(
        MutableHashMap.get(path),
        O.match({
          onNone: () => absent.readFileString(path),
          onSome: Effect.succeed
        })
      )
  })
})

class NotFoundFailure extends S.Opaque<NotFoundFailure, { readonly brand: unique symbol }>()(
  S.Struct({ reason: S.TaggedStruct("NotFound", {}) })
) {
  static readonly is = S.is(NotFoundFailure)
}

describe("Sbom filesystem coverage", () => {
  it.effect(
    "keeps emitter operations on the static facade after reflective construction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const instance: unknown = Reflect.construct(Sbom, [])
      assertTrue(instance instanceof Sbom, "a private constructor is erased for JavaScript consumers")
      assert.notProperty(instance, "generate", "reflective construction must not turn the emitter into an instance API")
      assert.notProperty(instance, "toJson")
      assert.notProperty(instance, "write")
      assert.deepStrictEqual(
        Sbom.generate({ root: Component.make({ type: "library", name: "root" }), components: [] }),
        document
      )
    })
  )

  it.layer(memoryFileSystemLayer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "writes the requested JSON bytes and replaces an existing file",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | SbomWriteError,
        FileSystem.FileSystem
      > {
        const fs = yield* FileSystem.FileSystem
        yield* fs.writeFileString("/bom.json", "old")
        yield* Sbom.write(document, "/bom.json", { space: 0 })
        const readFileString1 = yield* fs.readFileString("/bom.json")
        assert.strictEqual(readFileString1, Sbom.toJson(document, { space: 0 }))
        yield* Sbom.write(document, "/bom.json")
        const readFileString2 = yield* fs.readFileString("/bom.json")
        assert.strictEqual(readFileString2, Sbom.toJson(document))
      })
    )

    it.effect(
      "reports the path and original filesystem failure when the parent is absent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void, FileSystem.FileSystem> {
        const error = yield* Effect.flip(Sbom.write(document, "/missing/bom.json"))
        assert.instanceOf(error, SbomWriteError)
        assert.strictEqual(error.path, "/missing/bom.json")
        assertTrue(NotFoundFailure.is(error.cause))
        assert.strictEqual(error.message, "Failed to write the SBOM to /missing/bom.json")
      })
    )
  })
})
