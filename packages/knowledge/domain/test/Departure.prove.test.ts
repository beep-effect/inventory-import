/**
 * A delete leaves the initial state. Prove checks only that limited claim for each rewrite.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { ForgetWorkItem } from "@inventory/knowledge-domain/WorkItem/ForgetWorkItem.rewrite"

layer(NodeServices.layer)("Departure", (it) => {
  it.effect(
    "the rewrite deletes the selected publication stream",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Prove.ProveError | Prove.RewriteNotProved,
      FileSystem.FileSystem | Path.Path
    > {
      const workItem = yield* Prove.rewrite(ForgetWorkItem, {
        source: new URL("../src/WorkItem/ForgetWorkItem.rewrite.ts", import.meta.url)
      })
      expect(workItem.deletes).toBe(true)
    })
  )
})
