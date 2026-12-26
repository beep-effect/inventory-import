/**
 * When an item was created, as its create says it, told by `_tag`: at the commit of the create, or on a date the create
 * carries. No confirm's create carries a date. The creates already stored for items older than the model do, so such an
 * item keeps the date the person already saw.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * When an item was created: at its create's commit, or on a date
 *
 * **Details**
 *
 * - `AtCommit`: when the create was committed, as every confirm's create is.
 * - `On`: on the date the create carries: the date the item was first stored on.
 *
 * @see {@link CreatedOn.Encoded} for the cases tagged `AtCommit` and `On`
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
   * @see {@link CreatedOn} for the schema that checks the cases tagged `AtCommit` and `On`
   * @category models
   */
  export type Encoded = { readonly _tag: "AtCommit" } | { readonly _tag: "On"; readonly at: DateTime.Utc }
}

/**
 * The key of a create and its event that says when the item was created: absent on the wire for a create made at its
 * commit, so every event stored before the key was added reads as one: a new field is an optional key.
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
 * @category getters
 */
export const createdAt: {
  /**
   * Data-last: the commit's time first, for a pipe.
   *
   * **Example** (Reading a create made at its commit in a pipe)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import { CreatedOn, createdAt } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
   *
   * const committed = DateTime.makeUnsafe("2026-12-15T00:00:00Z")
   *
   * DateTime.formatIso(pipe(CreatedOn.cases.AtCommit.make({}), createdAt(committed)))
   * // => "2026-12-15T00:00:00.000Z"
   * ```
   */
  (committed: DateTime.Utc): (on: CreatedOn) => DateTime.Utc
  /**
   * Data-first: what the create says, then the commit's time.
   *
   * **Example** (Reading a create that carries a date)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { CreatedOn, createdAt } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
   *
   * const stored = DateTime.makeUnsafe("2026-01-05T09:00:00Z")
   * const committed = DateTime.makeUnsafe("2026-12-15T00:00:00Z")
   *
   * DateTime.formatIso(createdAt(CreatedOn.cases.On.make({ at: stored }), committed))
   * // => "2026-01-05T09:00:00.000Z"
   * ```
   */
  (on: CreatedOn, committed: DateTime.Utc): DateTime.Utc
} = dual(2, (on: CreatedOn, committed: DateTime.Utc): DateTime.Utc =>
  CreatedOn.match(on, { AtCommit: () => committed, On: ({ at }) => at })
)
