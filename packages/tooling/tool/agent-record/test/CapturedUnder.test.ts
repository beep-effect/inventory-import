/**
 * Which repository each session was captured under, as the runs that are still on this machine say. Every session here is
 * invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Digest from "effect/crypto/Digest"

import { repositoriesCaptured, runFolders } from "../src/CapturedUnder.task.ts"
import type { PlannedFails, PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { machine, plant, runAt } from "./support/PlannedRun.fixture.ts"

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("the repository a session was captured under", (it) => {
  it.effect.each([
    { kept: "sent", unread: "outbox" },
    { kept: "outbox", unread: "sent" }
  ])(
    "is told by the runs in $kept while $unread cannot be read",
    Effect.fnUntraced(function* ({ kept, unread }): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      yield* runAt(where)
      yield* fs.rename(`${where.data}/outbox`, `${where.data}/runs`)
      yield* fs.rename(`${where.data}/runs`, `${where.data}/${kept}`)
      yield* fs.writeFileString(`${where.data}/${unread}`, "no folder")
      const told = yield* repositoriesCaptured(where.data)
      deepStrictEqual(HashMap.toEntries(told), [["s1", "example/widgets"]])
      // What has to know of every run stops instead.
      const isStopped = yield* runFolders(where.data).pipe(
        Effect.as(false),
        Effect.orElseSucceed(() => true)
      )
      deepStrictEqual(isStopped, true)
    }, Effect.scoped)
  )
})
