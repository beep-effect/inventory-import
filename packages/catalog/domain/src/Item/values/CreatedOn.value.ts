/**
 * When an item was created, as its create says it, told by `_tag`: at the commit of the create, or on a date the create
 * carries. Only the one-time seed of the items stored before the model carries a date, so an item stored before keeps
 * the date the person already saw.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * When an item was created
 *
 * **Details**
 *
 * - `AtCommit`: when the create was committed, as every confirm's create is.
 * - `On`: on the date the create carries: the date an item stored before the model was stored on.
 *
 * @category models
 */
export const CreatedOn = S.TaggedUnion({
  AtCommit: {},
  On: {
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the item was first stored" }))
  }
}).pipe($I.annotate("CreatedOn", { description: "When an item was created: at its create's commit, or on a date" }))
export type CreatedOn = typeof CreatedOn.Type
export declare namespace CreatedOn {
  /**
   * The `CreatedOn` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = { readonly _tag: "AtCommit" } | { readonly _tag: "On"; readonly at: string }
}

/**
 * The key of a create and its event that says when the item was created: absent on the wire for a create made at its
 * commit, so every event stored before the key was added reads as one (decision 35).
 *
 * @category constructors
 */
export const createdOnField = () => ({
  createdOn: CreatedOn.pipe(
    S.annotateKey({ description: "When the item was created; at the create's commit unless a date is given" }),
    S.withConstructorDefault(Effect.succeed(CreatedOn.cases.AtCommit.make({}))),
    S.withDecodingDefaultTypeKey(Effect.succeed(CreatedOn.cases.AtCommit.make({})))
  )
})

/**
 * When the item was created: the date its create carries, or else when the create was committed.
 *
 * **Example** (Read a seeded item's date)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import { CreatedOn, createdAt } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
 *
 * const stored = DateTime.makeUnsafe("2026-01-05T09:00:00Z")
 * const committed = DateTime.makeUnsafe("2026-12-15T00:00:00Z")
 *
 * createdAt(CreatedOn.cases.On.make({ at: stored }), committed) === stored // => true
 * createdAt(CreatedOn.cases.AtCommit.make({}), committed) === committed // => true
 * ```
 *
 * @category getters
 */
export const createdAt: {
  (committed: DateTime.Utc): (on: CreatedOn) => DateTime.Utc
  (on: CreatedOn, committed: DateTime.Utc): DateTime.Utc
} = dual(2, (on: CreatedOn, committed: DateTime.Utc): DateTime.Utc =>
  CreatedOn.match(on, { AtCommit: () => committed, On: ({ at }) => at })
)
