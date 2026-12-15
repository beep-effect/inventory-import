/**
 * `descend` under `followSymlinks` when the walk base itself cannot be resolved: failed, skipped, recorded, and the
 * benign race of a vanished base.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import * as Result from "effect/Result"

import { GlobPattern } from "@beep/glob/GlobPattern"
import { DescendError, DescendResult, descend } from "@beep/walker/Descend"

import { platformWith } from "./support/fixtures.ts"

const pattern = Result.getOrThrow(GlobPattern.compileResult("**/*.ts"))

it.layer(platformWith({ "/repo/src/a.ts": "" }, { unresolvable: { "/repo": "PermissionDenied" } }), {
  timeout: "10 seconds"
})("unresolvable base under symlink following", (it) => {
  it.effect(
    "fails with the base's cwd-relative path by default",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const result = yield* Effect.result(descend(pattern, { cwd: "/repo", followSymlinks: true }))
      assertFailure(result, DescendError.make({ pattern: "**/*.ts", reason: "UnreadableDirectory", path: "" }))
      assert.strictEqual(result.failure.reason, "UnreadableDirectory")
      assert.strictEqual(result.failure.path, "")
    })
  )
  it.effect(
    "skip returns no matches when the cycle guard cannot seed its base",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const descend1 = yield* descend(pattern, { cwd: "/repo", followSymlinks: true, onUnreadable: "Skip" })
      assert.deepStrictEqual(descend1, [])
    })
  )
  it.effect(
    "record preserves the unresolved base and original filesystem reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const result = yield* descend(pattern, { cwd: "/repo", followSymlinks: true, onUnreadable: "Record" })
      assert.deepStrictEqual(result.matches, [])
      assert.strictEqual(result.unreadable.length, 1)
      for (const entry of result.unreadable) {
        assert.strictEqual(entry.path, "")
        assert.match(entry.cause.message, /^PermissionDenied:/)
      }
    })
  )
})

it.layer(platformWith({ "/repo/src/a.ts": "" }, { unresolvable: { "/repo": "NotFound" } }), { timeout: "10 seconds" })(
  "vanished base under symlink following",
  (it) => {
    it.effect(
      "a vanished base remains a benign race even in record mode",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const descend2 = yield* descend(pattern, { cwd: "/repo", followSymlinks: true, onUnreadable: "Record" })
        assert.deepStrictEqual(descend2, DescendResult.make({ matches: [], unreadable: [] }))
      })
    )
  }
)
