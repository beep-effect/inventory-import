// The verify template's model with each block's record given by `$I.named("<the block's name>", { ... })`: the "after"
// of the pair. Diffed against `before.aggregate.ts`, only the six records and the import of `$I` differ.
/**
 * A shelf and its counts: a domain model the prover can read, every block's record given by `$I.named`.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

const LIMIT = 3

/**
 * @category events
 * @since 0.0.0
 */
export class Counted extends Domain.Event(
  "Counted",
  { shelf: S.String },
  $I.named("Counted", { description: "One more was counted on a shelf" })
) {}

/**
 * @category rejections
 * @since 0.0.0
 */
export class ShelfFull extends Domain.Rejection(
  "ShelfFull",
  {},
  $I.named("ShelfFull", { description: "The shelf already holds as many as it may", httpApiStatus: 409 })
) {}

/**
 * @category commands
 * @since 0.0.0
 */
export class CountOne extends Domain.Command(
  "CountOne",
  {
    input: { shelf: S.String },
    events: [Counted],
    rejects: [ShelfFull]
  },
  $I.named("CountOne", { description: "Count one more on a shelf" })
) {}

/**
 * @category aggregates
 * @since 0.0.0
 */
export class Shelf extends Domain.Aggregate(
  "Shelf",
  {
    id: S.String,
    state: S.Struct({ counted: S.Int }),
    initial: { counted: 0 },
    invariants: {
      NeverMoreThanTheLimit: (state) => state.counted >= 0 && state.counted <= LIMIT
    },
    transitions: {
      TheCountRisesByOne: ({ before, after }) => after.counted === before.counted + 1
    },
    commands: [CountOne],
    keyOf: (command) => command.shelf,
    decide: {
      CountOne: Effect.fn(function* (state, command) {
        if (state.counted >= LIMIT) return yield* ShelfFull.make({})
        return [Counted.make({ shelf: command.shelf })]
      })
    },
    evolve: {
      Counted: (state) => ({ counted: state.counted + 1 })
    }
  },
  $I.named("Shelf", { description: "A shelf and how many were counted on it" })
) {}

/**
 * @category models
 * @since 0.0.0
 */
export class Shelves extends Domain.Model(
  "Shelves",
  {
    aggregates: [Shelf],
    sometimes: {
      AShelfCanBeCounted: (all) => A.some(all.Shelf, (shelf) => shelf.state.counted > 0)
    }
  },
  $I.named("Shelves", { description: "The shelves and their counts" })
) {}

/**
 * @category apis
 * @since 0.0.0
 */
export class ShelvesApi extends Domain.Api(
  "ShelvesApi",
  { model: Shelves },
  $I.named("ShelvesApi", { description: "Every command of the shelves' model" })
) {}
