/**
 * The change log asked over HTTP keeps every promise of the change log itself, and a call that is not answered is
 * storage that could not be reached.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as RpcSerialization from "effect/rpc/RpcSerialization"
import * as RpcServer from "effect/rpc/RpcServer"
import * as TestClock from "effect/testing/TestClock"

import { changeLogMemory } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ChangeLogAnswers, relayInventory } from "@inventory/catalog-host/RemoteChangeLog"
import type { UnloggedOrganizationsShape } from "@inventory/catalog-host/UnloggedOrganizations"
import { UnloggedOrganizations } from "@inventory/catalog-host/UnloggedOrganizations"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { ChangeLogRpc } from "../src/internal/changeLogRpc.ts"
import { changeLogContract } from "./support/changeLogContract.ts"
import type { Feed } from "./support/comparisonBench.ts"
import { feedMemory, prairie, put } from "./support/comparisonBench.ts"
import { overHttp } from "./support/overHttp.ts"

const everyoneHasOne = Layer.sync(UnloggedOrganizations, () => {
  const page: UnloggedOrganizationsShape["page"] = Effect.fn("UnloggedOrganizations.page")(() => Effect.succeed([]))
  return UnloggedOrganizations.of({ page })
})

changeLogContract({
  name: "over HTTP",
  layer: overHttp(ChangeLogRpc.pipe(RpcServer.toHttpEffect, Effect.flatten)).pipe(
    Layer.provide(ChangeLogAnswers),
    Layer.provide([everyoneHasOne, RpcSerialization.layerJson]),
    Layer.provideMerge(changeLogMemory),
    Layer.provideMerge(Layer.merge(Digest.layerWebCrypto, SecureRandom.layerWebCrypto))
  )
})

/** Another program at the address: a page that is no answer to a call. */
const elsewhere = Effect.succeed(HttpServerResponse.text("<p>Another program</p>", { status: 404 }))

layer(overHttp(elsewhere))("an address where no change log answers", (it) => {
  it.effect(
    "is storage that could not be reached, for a read and for a write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ChangeLog> {
      const log = yield* ChangeLog
      const read = yield* Effect.flip(log.head(prairie))
      const write = yield* Effect.flip(log.open(prairie))
      expect([read.during, write.during]).toEqual(["Read", "Write"])
    })
  )
})

/** Every organization has a log, and the list of those without one cannot be read the first time it is asked. */
const listLostOnce = Layer.effect(
  UnloggedOrganizations,
  Effect.gen(function* () {
    const asked = yield* Ref.make(0)
    const page: UnloggedOrganizationsShape["page"] = Effect.fn("UnloggedOrganizations.page")(() =>
      Ref.updateAndGet(asked, Num.increment).pipe(
        Effect.flatMap((count) =>
          count === 1 ? Effect.fail(StorageUnavailable.make({ during: "Read" })) : Effect.succeed([])
        )
      )
    )
    return UnloggedOrganizations.of({ page })
  })
)

layer(Layer.merge(feedMemory, listLostOnce))("a list of organizations that is lost once", (it) => {
  it.effect(
    "is asked for again before the pass gives up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Feed | UnloggedOrganizations> {
      yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "12.33" })
      const pass = yield* Effect.forkChild(relayInventory())
      yield* TestClock.adjust("1 second")
      const outcomes = yield* Fiber.join(pass)
      expect(A.map(outcomes, Struct.get("kind"))).toEqual(["Current"])
    })
  )
})
