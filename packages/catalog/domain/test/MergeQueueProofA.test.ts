/**
 * Detect when the two independent merge queue fixtures are checked together.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type { BadArgument, PlatformError } from "effect/PlatformError"

layer(NodeServices.layer)("merge queue proof", (it) => {
  it.effect(
    "fixture A cannot coexist with fixture B",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      BadArgument | PlatformError,
      FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const fixture = yield* path.fromFileUrl(new URL(import.meta.url))
      const names = yield* fs.readDirectory(path.dirname(fixture))
      expect(A.contains(names, "MergeQueueProofB.test.ts")).toBe(false)
    })
  )
})
