import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Hex from "effect/encoding/Hex"

import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { digestFile, digestFileHex, sha256, sha256Hex } from "../../src/internal/digest.ts"
import { fcRuns } from "../support/fcRuns.ts"

// A hundred generated values a property.
const runs = { arbitrary: fcRuns(100) }
it.layer(MemoryFileSystem.layer, { timeout: "30 seconds" })((it) => {
  it.effect.prop(
    "streamed SHA-256 preserves the bytes of the in-memory digest and its hex representation",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([text]): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
      const fs = yield* FileSystem.FileSystem
      const bytes = new TextEncoder().encode(text)
      yield* fs.writeFile("/digest-property", bytes)
      const digest = yield* digestFile(fs, "/digest-property", "sha256")
      assert.deepStrictEqual(digest, sha256(bytes))
      assert.deepStrictEqual(sha256(text), digest)
      const value = yield* digestFileHex("/digest-property", "sha256")(fs)
      assert.strictEqual(value, sha256Hex(bytes))
      assert.strictEqual(Hex.encode(digest), sha256Hex(text))
    }),
    runs
  )
})
