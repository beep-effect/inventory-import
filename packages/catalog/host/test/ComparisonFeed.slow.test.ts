/**
 * The shared tests of the whole feed, with its inventory and change log on the migrated D1, and the pass that reads
 * that log over HTTP.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { answerFromChangeLog, relayInventory } from "@inventory/catalog-host/RemoteChangeLog"
import type { UnloggedOrganizations } from "@inventory/catalog-host/UnloggedOrganizations"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Feed } from "./support/comparisonBench.ts"
import { northline, prairie, put } from "./support/comparisonBench.ts"
import { comparisonFeedContract } from "./support/comparisonFeedContract.ts"
import { changeLogOnD1, copyAndRest, feedD1 } from "./support/inventoryD1.ts"
import { overHttp } from "./support/overHttp.ts"

comparisonFeedContract({ name: "from D1", layer: feedD1 })

const remote = copyAndRest.pipe(Layer.provideMerge(overHttp(answerFromChangeLog)), Layer.provideMerge(changeLogOnD1))

layer(remote)("a pass over the D1 log of another process", (it) => {
  it.effect(
    "also copies an organization that never stored an item, and carries a later change on",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | S.SchemaError,
      Feed | UnloggedOrganizations
    > {
      const copies = yield* ComparisonCopy
      const counts = Effect.forEach(
        [prairie, northline],
        (id) => copies.published(id).pipe(Effect.map(O.map(({ cut }) => cut.count))),
        { concurrency: 1 }
      )
      yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "12.33" })
      const first = yield* relayInventory()
      const before = yield* counts
      yield* put({ organizationId: northline, sku: "AAA-0001", unitCost: "99" })
      yield* relayInventory()
      const after = yield* counts
      expect(A.dedupe(A.map(first, Struct.get("kind")))).toEqual(["Current"])
      expect(before).toEqual([O.some(1), O.some(0)])
      expect(after).toEqual([O.some(1), O.some(1)])
    })
  )
})
