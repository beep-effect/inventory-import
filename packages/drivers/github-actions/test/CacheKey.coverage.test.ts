import { assert, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"

import type { CacheKeyError } from "@beep/github-actions/CacheKey"
import { CacheKey, CacheKeyBadPatternError, CacheKeyReadError } from "@beep/github-actions/CacheKey"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

it.effect(
  "cache errors name the failed input and an eight-digit digest is the hash's first eight hex digits",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    assert.strictEqual(
      CacheKeyReadError.make({ path: "lock" }).message,
      'Could not read "lock" while deriving a cache key'
    )
    assert.strictEqual(CacheKeyBadPatternError.make({ pattern: "[" }).message, '"[" is not a usable glob pattern')
    assertSuccess(CacheKey.digest("abc", 8), "ba7816bf")
  })
)

it.layer(Layer.mergeAll(MemoryFileSystem.layerWith({ "/ws/a.txt": "a", "/ws/b.lock": "b" }), Path.layer), {
  timeout: "30 seconds"
})((it) => {
  it.effect(
    "a negated brace alternative filters without expanding the workspace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CacheKeyError, FileSystem.FileSystem | Path.Path> {
      const matched = yield* CacheKey.matchingFiles({ workspace: "/ws", patterns: ["{!*.txt,*.lock}"] })
      assert.deepStrictEqual(matched, ["/ws/b.lock"])
    })
  )
})

it.layer(
  Layer.mergeAll(
    MemoryFileSystem.layerWith(
      { "/ws/a.txt": "a" },
      {
        faults: {
          readDirectory: (path) =>
            Effect.fail(MemoryFileSystem.failure("PermissionDenied", { method: "readDirectory", path }))
        }
      }
    ),
    Path.layer
  ),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "a failed wildcard walk reports the directory that could not be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<string>, FileSystem.FileSystem | Path.Path> {
      const error = yield* Effect.flip(CacheKey.matchingFiles({ workspace: "/ws", patterns: ["**/*.txt"] }))
      assert.instanceOf(error, CacheKeyReadError)
      assert.strictEqual(error.path, "/ws")
    })
  )
})
