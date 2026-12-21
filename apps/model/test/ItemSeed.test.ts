/**
 * The item seed as the model Worker's cron runs it, on the hosted models over the memory host: an item stored before
 * the model is created in the catalog's model once, a second fire creates nothing more, and a fire that cannot read
 * what to send ends without failing. Said plainly: tests of the cron's program, not of the trigger firing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"

import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
import { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { ItemBeforeTheModel } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { HostedModels } from "@inventory/model-app/Models"

import { seedItemsOnCron } from "../src/ItemSeed.host.ts"
import { Hosted, bolt } from "./support/catalog.ts"

const organizationId = "org_prairie"

layer(Hosted)("the item seed on the model Worker's cron", (it) => {
  it.effect(
    "creates an item stored before the model once, however often the cron fires",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels> {
      const source = yield* bolt
      const asked = yield* Ref.make(0)
      const store = ItemsBeforeTheModel.of({
        organizations: Effect.succeed([organizationId]),
        ofOrganization: Effect.fn("ItemsBeforeTheModel.ofOrganization")(function* (): Effect.fn.Return<
          ReadonlyArray<ItemBeforeTheModel>
        > {
          yield* Ref.update(asked, Num.increment)
          return [source]
        }),
        seededGone: Effect.succeed([])
      })
      yield* seedItemsOnCron().pipe(Effect.provideService(ItemsBeforeTheModel, store))
      yield* seedItemsOnCron().pipe(Effect.provideService(ItemsBeforeTheModel, store))
      const { catalog } = yield* HostedModels
      const state = yield* Effect.gen(function* () {
        const items = yield* Item
        return yield* items.get(`${organizationId}/BLT-0001`)
      }).pipe(Effect.provideContext(catalog), Effect.orDie)
      expect(ItemState.guards.Stored(state) ? [state.createdBy, state.version] : []).toEqual([
        "mem_dana",
        "batch-1/2/0"
      ])
      const askedTimes = yield* Ref.get(asked)
      expect(askedTimes).toBe(2)
    })
  )

  it.effect(
    "ends without failing when what to send cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels> {
      const store = ItemsBeforeTheModel.of({
        organizations: Effect.fail(StorageUnavailable.make({ during: "Read" })),
        ofOrganization: Effect.fn("ItemsBeforeTheModel.ofOrganization")(function* (): Effect.fn.Return<
          ReadonlyArray<ItemBeforeTheModel>
        > {
          return []
        }),
        seededGone: Effect.succeed([])
      })
      // Ends without failing: a failure would fail this test.
      yield* seedItemsOnCron().pipe(Effect.provideService(ItemsBeforeTheModel, store))
    })
  )
})
