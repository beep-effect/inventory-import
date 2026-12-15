/**
 * Record a physical count. An uncounted shelf and a shelf counted at zero are different states.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { aboutClass, aboutProperty } from "./StockVocabulary.ts"
import { $I } from "./internal/identity.ts"

export const Units = S.Natural.pipe($I.annotate("Units", { description: "A whole number of units, including zero" }))
export type Units = typeof Units.Type
export declare namespace Units {
  export type Encoded = number
}

const StorageBinId = S.NonEmptyString.pipe(
  $I.annotate("StorageBinId", { description: "The key of a storage bin", ...aboutClass("stock:Shelf") })
)

const count = {
  shelf: StorageBinId.pipe(S.annotateKey({ description: "The shelf being counted" })),
  units: Units.pipe(
    S.annotateKey({ description: "Units on the shelf at the latest count", ...aboutProperty("stock:unitsOnHand") })
  )
}

export class ShelfCounted extends Domain.Event(
  "ShelfCounted",
  count,
  $I.named("ShelfCounted", { description: "A worker counted the units on a shelf" })
) {}

export class CountShelf extends Domain.Command(
  "CountShelf",
  { input: count, events: [ShelfCounted] },
  $I.named("CountShelf", { description: "Record the current count for one shelf" })
) {}

export class StorageBin extends Domain.Aggregate(
  "StorageBin",
  {
    id: count.shelf,
    state: S.OptionFromNullOr(Units),
    initial: O.none(),
    commands: [CountShelf],
    keyOf: (command) => command.shelf,
    decide: {
      CountShelf: (_, { shelf, units }) => Effect.succeed([ShelfCounted.make({ shelf, units })])
    },
    evolve: {
      ShelfCounted: (_, event) => O.some(event.units)
    }
  },
  $I.named("StorageBin", { description: "A storage location whose stock can be counted" })
) {}
