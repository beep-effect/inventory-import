import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { isErrno, typeAt } from "../../src/internal/fsProbe.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
// An errno-shaped object, through JSON text and back again.
const ErrnoJson = S.fromJsonString(S.Struct({ code: S.String })).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

it.layer(MemoryFileSystem.layer, { timeout: "30 seconds" })((it) => {
  it.effect.prop(
    "probing files and directories faithfully reports their type without changing their contents",
    [Arbitrary.schema(S.NonEmptyString), Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([name, text]): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem
    > {
      const fs = yield* FileSystem.FileSystem
      const directory = `/probe-${Base64Url.encode(name)}`
      const file = `${directory}/file`
      yield* fs.makeDirectory(directory, { recursive: true })
      yield* fs.writeFileString(file, text)
      assert.strictEqual(yield* typeAt(fs, directory), "Directory")
      assert.strictEqual(yield* typeAt(file)(fs), "File")
      assert.isUndefined(yield* typeAt(fs, `${directory}/missing`))
      assert.deepStrictEqual(yield* fs.readFile(file), new TextEncoder().encode(text))
    }),
    runs
  )
})
it.effect.prop(
  "errno recognition depends on the exact code and survives structural re-encoding",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([code]): Effect.fn.Return<void, S.SchemaError> {
    const original = { code }
    const text = yield* ErrnoJson.encodeEffect(original)
    const decoded = yield* ErrnoJson.decodeEffect(text)
    assert.isTrue(isErrno(decoded, code))
    assert.isFalse(isErrno(`${code}x`)(decoded))
    assert.isTrue(isErrno(code)(original))
    assert.isFalse(isErrno(null, code))
  }),
  runs
)
