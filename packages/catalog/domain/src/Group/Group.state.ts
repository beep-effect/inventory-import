/**
 * What one act on a group of rows holds. Read as a namespace named `GroupState`: `GroupState.State`,
 * `GroupState.Decided`, `GroupState.guards.Decided`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { ActStanding, InForce } from "../values/ActStanding.value.ts"
import { Change } from "../values/Change.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { Label } from "../values/Label.value.ts"
import { Patch } from "../values/Patch.value.ts"
import { Rows } from "../values/Rows.value.ts"
import { Size } from "../values/Size.value.ts"
import { Step } from "../values/Step.value.ts"

/**
 * The fields an act on a group is decided with, as its event says them and its state keeps them.
 *
 * **Details**
 *
 * `GroupDecided`'s event takes them and adds `under`; the `Decided` case keeps them and adds `standing` and `under`.
 * One record, so the state can never say less of an act than the event it is built from.
 *
 * @category models
 */
export const act = {
  importId: ImportKey.pipe(
    $I.annotate("ImportId", { description: "The import the act belongs to" }),
    S.annotateKey({ description: "The import the act belongs to" })
  ),
  organizationId: S.String.pipe(
    $I.annotate("OrganizationId", { description: "The organization of that import" }),
    S.annotateKey({ description: "The organization of that import" })
  ),
  change: Change.pipe(
    $I.annotate("GroupChange", { description: "The change of its import that recorded it" }),
    S.annotateKey({ description: "The change of its import that recorded it" })
  ),
  by: S.String.pipe(
    $I.annotate("By", { description: "The member who made it" }),
    S.annotateKey({ description: "The member who made it" })
  ),
  step: Step.pipe(
    $I.annotate("GroupStep", { description: "The step it was made in, which names the group" }),
    S.annotateKey({ description: "The step it was made in, which names the group" })
  ),
  patch: Patch.pipe(
    $I.annotate("GroupActPatch", { description: "What it does to each of its rows, as one text" }),
    S.annotateKey({ description: "What it does to each of its rows, as one text" })
  ),
  rows: Rows.pipe(
    $I.annotate("GroupActRows", { description: "The rows it names, as one text" }),
    S.annotateKey({ description: "The rows it names, as one text" })
  ),
  count: Size.pipe(
    $I.annotate("Count", { description: "How many rows it says it covers" }),
    S.annotateKey({ description: "How many rows it says it covers" })
  ),
  madeOn: S.Int.pipe(
    $I.annotate("MadeOn", { description: "The import's matching it was made on" }),
    S.annotateKey({ description: "The import's matching it was made on" })
  ),
  label: Label.pipe(
    $I.annotate("GroupLabel", { description: "What the act was called on screen" }),
    S.annotateKey({ description: "What the act was called on screen" })
  )
}

/**
 * A group no act was decided for
 *
 * @see {@link Untouched.Encoded} for the `status` field
 * @category models
 */
export class Untouched extends S.Opaque<Untouched, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Untouched")
  }).pipe($I.annotate("GroupUntouched", { description: "A group no act was decided for" }))
) {}
export declare namespace Untouched {
  /**
   * The `Untouched` shape as it is encoded.
   *
   * @see {@link Untouched} for the schema that checks the `status` field
   * @category models
   */
  export interface Encoded {
    readonly status: "Untouched"
  }
}

/**
 * An act on a group of rows as it was decided, in force or taken back
 *
 * **Details**
 *
 * `standing` says whether the act is in force or was undone, and by which change ({@link ActStanding}): an act is
 * decided in force, so `make` gives {@link InForce} where none is written.
 *
 * **Example** (Decided in force, then taken back)
 *
 * ```ts
 * import { Undone } from "@inventory/catalog-domain/values/ActStanding.value"
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
 *
 * const decided = GroupState.Decided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   change: 5,
 *   by: "ana",
 *   step: "s-4",
 *   patch: '{"brand":"Acme"}',
 *   rows: '["row-1","row-2"]',
 *   count: 2,
 *   madeOn: 1,
 *   label: "Fill brand",
 *   under: 0
 * })
 *
 * decided.standing.kind // => "InForce"
 * const undone = GroupState.Decided.make({ ...decided, standing: Undone.make({ at: 7 }) })
 * undone.standing.kind === "Undone" && undone.standing.at // => 7
 * ```
 *
 * @see {@link Decided.Encoded} for fields such as `status` and `importId`
 * @category models
 */
export class Decided extends S.Opaque<Decided, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Decided"),
    ...act,
    standing: ActStanding.pipe(
      S.annotateKey({ description: "In force, or undone and the change that took it back" }),
      S.withConstructorDefault(Effect.succeed(InForce.make({})))
    ),
    under: Change.pipe(
      S.annotateKey({ description: "The last group in force on the import when this one was decided; 0 for none" })
    )
  }).pipe(
    $I.annotate("GroupStateDecided", {
      description: "An act on a group of rows as it was decided, in force or taken back"
    })
  )
) {}
export declare namespace Decided {
  /**
   * The `Decided` shape as it is encoded.
   *
   * @see {@link Decided} for the schema that checks fields such as `status` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Decided"
    readonly importId: ImportKey.Encoded
    readonly organizationId: string
    readonly change: Change.Encoded
    readonly by: string
    readonly step: Step.Encoded
    readonly patch: Patch.Encoded
    readonly rows: Rows.Encoded
    readonly count: Size.Encoded
    readonly madeOn: number
    readonly label: Label.Encoded
    readonly standing: ActStanding.Encoded
    readonly under: Change.Encoded
  }
}

/**
 * Whether an act on a group still gives its rows what it decided.
 *
 * **Details**
 *
 * The model's invariants ask it by this name: it is the standing's own guard.
 *
 * @category predicates
 */
export const inForce = (group: Decided): boolean => ActStanding.guards.InForce(group.standing)

/**
 * What one act on a group of rows holds
 *
 * **Details**
 *
 * A group holds nothing yet, or the act as it was decided, in force or taken back.
 *
 * @see {@link State.Encoded} for the input alternatives `Untouched.Encoded` and `Decided.Encoded`
 * @category models
 */
export const State = S.Union([Untouched, Decided]).pipe(
  $I.annotate("GroupState", { description: "What one act on a group of rows holds" }),
  S.toTaggedUnion("status"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The `State` shape as it is encoded.
   *
   * @see {@link State} for the schema that distinguishes the cases `Untouched.Encoded` and `Decided.Encoded`
   * @category models
   */
  export type Encoded = Untouched.Encoded | Decided.Encoded
}
/**
 * The guards of `State`, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards
/**
 * The schemas of `State`'s cases, by status.
 *
 * @category models
 */
export const cases = State.cases
/**
 * Whether a state is any of the cases named.
 *
 * @category predicates
 */
export const isAnyOf = State.isAnyOf
