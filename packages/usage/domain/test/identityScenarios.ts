/**
 * The scenarios of the identity exploration that need more than Effect, written with the three verbs of
 * `@beep/identity-next`'s composer: a `LiteralKit` named by `annotate`, and the `@alchemy.run/domain` blocks that take
 * a record from `named`, each keeping its literal name.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identityProbe.ts"

// 5. A LiteralKit keeps its statics through `annotate`.

/**
 * Where a shelf stands in the store.
 *
 * @category schemas
 */
export const Zone = LiteralKit(["front", "back", "cold"]).pipe(
  $I.annotate("Zone", { description: "Where a shelf stands in the store", examples: ["cold"] })
)

/** One zone. */
export type Zone = typeof Zone.Type

/** `Zone` on the wire. */
export declare namespace Zone {
  export type Encoded = "front" | "back" | "cold"
}

// 7. `@alchemy.run/domain` blocks: the library takes the literal name, the composer the record.

/**
 * One more was counted on a shelf.
 *
 * @category events
 */
export class OneCounted extends Domain.Event(
  "OneCounted",
  { shelf: S.String },
  $I.named("OneCounted", { description: "One more was counted on a shelf" })
) {}

/**
 * The shelf already holds as many as it may.
 *
 * @category rejections
 */
export class ShelfFull extends Domain.Rejection(
  "ShelfFull",
  {},
  $I.named("ShelfFull", { description: "The shelf already holds as many as it may", httpApiStatus: 409 })
) {}

/**
 * Count one more on a shelf.
 *
 * @category commands
 */
export class CountOne extends Domain.Command(
  "CountOne",
  { input: { shelf: S.String }, events: [OneCounted], rejects: [ShelfFull] },
  $I.named("CountOne", { description: "Count one more on a shelf" })
) {}

const LIMIT = 3

/**
 * A shelf and how many were counted on it.
 *
 * @category aggregates
 */
export class Tally extends Domain.Aggregate(
  "Tally",
  {
    id: S.String,
    state: S.Struct({ counted: S.Int }),
    initial: { counted: 0 },
    invariants: {
      NeverMoreThanTheLimit: (state) => state.counted >= 0 && state.counted <= LIMIT
    },
    commands: [CountOne],
    keyOf: (command) => command.shelf,
    decide: {
      CountOne: Effect.fn(function* (state, command): Effect.fn.Return<ReadonlyArray<OneCounted>, ShelfFull> {
        if (state.counted >= LIMIT) return yield* ShelfFull.make({})
        return [OneCounted.make({ shelf: command.shelf })]
      })
    },
    evolve: {
      OneCounted: (state) => ({ counted: state.counted + 1 })
    }
  },
  $I.named("Tally", { description: "A shelf and how many were counted on it" })
) {}
