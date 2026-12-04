/**
 * Temporary fixture for the reference-grade merge queue proof.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"

layer(NodeServices.layer)("merge queue proof", (it) => {
  it.effect(
    "fixture B cannot coexist with fixture A",
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const otherFixture = yield* path.fromFileUrl(new URL("./MergeQueueProofA.test.ts", import.meta.url))
      expect(yield* fs.exists(otherFixture)).toBe(false)
    })
  )
})
