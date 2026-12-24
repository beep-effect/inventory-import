/**
 * Send the items stored before the catalog's model held items on to it, from the model Worker's cron, so the Items page,
 * which reads the model alone, lists every item. The one thing not to break: the seed may run any number of times and
 * creates each item once, and it never reads an item of an import the model holds, whose confirm creates it itself.
 * Each run also removes the seed's copies the stored records no longer hold, so a take-back whose removal was missed
 * heals within ten minutes.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { seedItems } from "@inventory/catalog-domain/Item/SeedItems.handler"
import { SeedTotals } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"

import { HostedModels } from "./Models.host.ts"

/**
 * The cron expression that seeds the items stored before the model: every ten minutes, so an item a confirm of an
 * import the model has no record of stores is on the Items page within ten minutes.
 *
 * @category constants
 */
export const itemSeedCron = "*/10 * * * *"

/** What a run that could not read what to send did: nothing, and the next run sends it. */
const nothingSent = SeedTotals.make({ created: 0, alreadyThere: 0, placed: 0, removed: 0 })

/**
 * Sends each item stored before the model on to the hosted catalog model, and says in the log what it did.
 *
 * **Details**
 *
 * A run that finds nothing to send reads two statements and sends nothing. A read that fails is logged and left: the
 * next run sends what this one could not.
 *
 * **Example** (Run the seed as the cron does)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { seedItemsOnCron } from "./ItemSeed.host.ts"
 *
 * // Inside the Worker's runtime, with `HostedModels` and `ItemsBeforeTheModel` built.
 * export const fire = seedItemsOnCron().pipe(Effect.asVoid)
 * ```
 *
 * @category programs
 */
export const seedItemsOnCron = Effect.fn("ItemSeed.cron")(function* (): Effect.fn.Return<
  void,
  never,
  HostedModels | ItemsBeforeTheModel
> {
  const { catalog, departure } = yield* HostedModels
  const totals = yield* O.match(departure, {
    onNone: () => seedItems(),
    onSome: ({ records }) => seedItems(records)
  }).pipe(
    Effect.provideContext(catalog),
    Effect.catchTag("StorageUnavailable", () =>
      Effect.logWarning("The item seed could not read the items stored before the model; the next run sends them").pipe(
        Effect.as(nothingSent)
      )
    )
  )
  yield* Effect.logInfo(
    `The item seed removed ${totals.removed} items no longer stored, created ${totals.created}, found ${totals.alreadyThere} already there, and placed ${totals.placed}`
  )
})
