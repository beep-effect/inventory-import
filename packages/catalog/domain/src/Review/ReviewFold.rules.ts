/**
 * What a row's decision is now, read from the review's instances. The model holds no such thing: a row's own instance
 * holds only its own acts, and an act on a group of rows is one instance of its own. A row reads as its own decision,
 * then the patch of every group in force that names it and came after that decision, oldest first. A group's two
 * texts are its rows split by the exact patch each row got: `patch` is the list of distinct patches as JSON, `rows`
 * the list of row ids that got each one, in the same order. The fold judges no row: `review` stays the one function
 * that does, and is run on what the fold gives. The one thing not to break: every reader of a group (a screen, the
 * projection that writes a group's rows) lays the same patch, this one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"

import { $I } from "../internal/identity.ts"
import { Part } from "./values/Part.value.ts"
import { Patch } from "./values/Patch.value.ts"

/**
 * The rows one patch of a group names, as its text holds them: each once, in the order of their ids' text. A press
 * hands its rows on in the order it wrote them; written through this, the same rows in any order, named any number of
 * times, are the same text. The order of a group's patches is not touched: a row two of them name gets them in that
 * order.
 *
 * **Example** (Keeping only the last occurrence of each row)
 *
 * ```ts
 * import { rowsOf } from "@inventory/catalog-domain/Review/ReviewFold.rules"
 *
 * rowsOf(["row-9", "row-12", "row-9"])
 * // => ["row-12", "row-9"]
 * ```
 *
 * @category combinators
 */
export const rowsOf = (rows: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.dedupeAdjacent(A.sort(rows, Order.String))

/**
 * A row's own decision and the change that recorded it
 *
 * @see {@link Own.Encoded} for the `change` and `decision` fields
 * @category models
 */
export class Own extends S.Opaque<Own, { readonly brand: unique symbol }>()(
  S.Struct({
    change: S.Int.annotateKey({ description: "The change that recorded the decision" }),
    decision: RowDecision.annotateKey({ description: "The row's own decision, as its instance holds it" })
  }).pipe($I.annotate("Own", { description: "A row's own decision and the change that recorded it" }))
) {}
export declare namespace Own {
  /**
   * The `Own` shape as it is encoded.
   *
   * @see {@link Own} for the schema that checks the `change` and `decision` fields
   * @category models
   */
  export interface Encoded {
    readonly change: number
    readonly decision: RowDecision.Encoded
  }
}

/**
 * One group act, as its instance holds it
 *
 * **Details**
 *
 * One group act: its number, the change that took it back (0 while in force), and its parts.
 *
 * @see {@link GroupUnit.Encoded} for fields such as `change` and `undoneAt`
 * @category models
 */
export class GroupUnit extends S.Opaque<GroupUnit, { readonly brand: unique symbol }>()(
  S.Struct({
    change: S.Int.annotateKey({ description: "The group act's own change number" }),
    undoneAt: S.Int.annotateKey({ description: "The change that took the group back; 0 while it is in force" }),
    // `annotateKey` rebuilds a class into its plain struct; `S.Opaque` gives the annotated schema the class's type back.
    parts: Part.annotateKey({ description: "Some rows and their one patch" })
      .pipe(S.Opaque<Part>(), S.Array)
      .annotateKey({
        description: "The group's rows, split by the exact patch each got"
      })
  }).pipe($I.annotate("GroupUnit", { description: "One group act, as its instance holds it" }))
) {}
export declare namespace GroupUnit {
  /**
   * The `GroupUnit` shape as it is encoded.
   *
   * @see {@link GroupUnit} for the schema that checks fields such as `change` and `undoneAt`
   * @category models
   */
  export interface Encoded {
    readonly change: number
    readonly undoneAt: number
    readonly parts: ReadonlyArray<Part.Encoded>
  }
}

/**
 * The review's instances of one import, as the fold reads them
 *
 * **Details**
 *
 * The model's instances, decoded: each decided row's own decision, and every group act.
 *
 * @see {@link Instances.Encoded} for the `own` and `groups` fields
 * @category models
 */
export class Instances extends S.Opaque<Instances, { readonly brand: unique symbol }>()(
  S.Struct({
    // `annotateKey` rebuilds a class into its plain struct; `S.Opaque` gives the annotated schema the class's type back.
    own: S.Record(
      S.String,
      S.Opaque<Own>()(Own.annotateKey({ description: "One decided row's own decision" }))
    ).annotateKey({
      description: "Each decided row's own decision, by row id"
    }),
    groups: GroupUnit.annotateKey({ description: "One group act" }).pipe(S.Opaque<GroupUnit>(), S.Array).annotateKey({
      description: "Every group act of the import, in any order"
    })
  }).pipe($I.annotate("Instances", { description: "The review's instances of one import, as the fold reads them" }))
) {}
export declare namespace Instances {
  /**
   * The `Instances` shape as it is encoded.
   *
   * @see {@link Instances} for the schema that checks the `own` and `groups` fields
   * @category models
   */
  export interface Encoded {
    readonly own: { readonly [x: string]: Own.Encoded }
    readonly groups: ReadonlyArray<GroupUnit.Encoded>
  }
}

const without: {
  (item: string): (list: ReadonlyArray<string>) => ReadonlyArray<string>
  (list: ReadonlyArray<string>, item: string): ReadonlyArray<string>
} = dual(2, (list: ReadonlyArray<string>, item: string): ReadonlyArray<string> =>
  A.filter(list, (entry) => entry !== item)
)

/** The place a row returns to when it is put back: kept when it had been kept, otherwise open. */
const putBack: (place: RowPlace) => RowPlace = RowPlace.match({
  Open: identity<RowPlace>,
  Kept: identity<RowPlace>,
  LeftOut: (place) => (place.wasKept ? RowPlace.cases.Kept.make({}) : RowPlace.cases.Open.make({}))
})

/**
 * One patch on a row's decision, a row with none starting as one that says nothing. A decision holds a field once, as
 * accepted or as undone, so an `accept` takes its field out of the undone ones whatever `lift` says: `lift` is for the
 * screen, which draws an undone rule fix apart from a proposal.
 *
 * **Details**
 *
 * `applyPatch(O.none(), Patch.cases.Keep.make({})).place.kind` gives `"Kept"`.
 *
 * @category combinators
 */
export const applyPatch: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Keep a row with no earlier decision)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
   * import { applyPatch } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const patch = Patch.cases.Keep.make({})
   * const after = applyPatch(patch)(O.none())
   *
   * after.place.kind // => "Kept"
   * ```
   */
  (patch: Patch): (before: O.Option<RowDecision>) => RowDecision
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep a row with no earlier decision)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
   * import { applyPatch } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const patch = Patch.cases.Keep.make({})
   * const after = applyPatch(O.none(), patch)
   *
   * after.place.kind // => "Kept"
   * ```
   */
  (before: O.Option<RowDecision>, patch: Patch): RowDecision
} = dual(2, (before: O.Option<RowDecision>, patch: Patch): RowDecision => {
  const d = O.getOrElse(before, () => RowDecision.empty)
  return Patch.match(patch, {
    Accept: ({ column }) =>
      RowDecision.fromParts(
        Struct.assign(d, {
          reverted: without(d.reverted, column),
          accepted: [...without(d.accepted, column), column]
        })
      ),
    Edit: ({ column, value }) => RowDecision.fromParts(Struct.assign(d, { edits: R.set(d.edits, column, value) })),
    LeaveOut: () =>
      RowDecision.fromParts(Struct.assign(d, { place: RowPlace.cases.LeftOut.make({ wasKept: hasKeep(d) }) })),
    Keep: () => RowDecision.fromParts(Struct.assign(d, { place: RowPlace.cases.Kept.make({}) })),
    PutBack: () => RowDecision.fromParts(Struct.assign(d, { place: putBack(d.place) })),
    Revert: ({ column }) =>
      RowDecision.fromParts(
        Struct.assign(d, {
          reverted: [...without(d.reverted, column), column],
          accepted: without(d.accepted, column)
        })
      ),
    Stored: ({ choice }) => RowDecision.fromParts(Struct.assign(d, { stored: StoredChoice.cases[choice].make({}) }))
  })
})

const byChange = Order.mapInput(Order.Number, (group: GroupUnit) => group.change)

/** The row's own decision was recorded at or after the group act: the group is not laid over it. */
const decidedSince: {
  (row: string, group: GroupUnit): (instances: Instances) => boolean
  (instances: Instances, row: string, group: GroupUnit): boolean
} = dual(3, (instances: Instances, row: string, group: GroupUnit): boolean =>
  O.exists(R.get(instances.own, row), (own) => group.change <= own.change)
)

/**
 * The patches a row reads through: of the groups in force that name it and came after its own decision.
 *
 * @category getters
 */
export const patchesOver: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Choose the later argument first)
   *
   * ```ts
   * import { Instances, patchesOver } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const instances = Instances.make({ own: {}, groups: [] })
   *
   * patchesOver("row-8")(instances)
   * // => []
   * ```
   */
  (row: string): (instances: Instances) => ReadonlyArray<Patch>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read the result from both arguments)
   *
   * ```ts
   * import { Instances, patchesOver } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const instances = Instances.make({ own: {}, groups: [] })
   *
   * patchesOver(instances, "row-8")
   * // => []
   * ```
   */
  (instances: Instances, row: string): ReadonlyArray<Patch>
} = dual(2, (instances: Instances, row: string): ReadonlyArray<Patch> =>
  A.flatMap(A.sort(instances.groups, byChange), (group: GroupUnit) =>
    group.undoneAt !== 0 || decidedSince(instances, row, group)
      ? []
      : A.map(
          A.filter(group.parts, (part) => A.contains(part.rows, row)),
          (part) => part.patch
        )
  )
)

/**
 * What one row reads as: its own decision, then each group in force over it, oldest first. None: nothing said.
 *
 * @category getters
 */
export const foldRow: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Choose the later argument first)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Instances, foldRow } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const instances = Instances.make({ own: {}, groups: [] })
   *
   * foldRow("row-8")(instances)
   * // => O.none()
   * ```
   */
  (row: string): (instances: Instances) => O.Option<RowDecision>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read the result from both arguments)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Instances, foldRow } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const instances = Instances.make({ own: {}, groups: [] })
   *
   * foldRow(instances, "row-8")
   * // => O.none()
   * ```
   */
  (instances: Instances, row: string): O.Option<RowDecision>
} = dual(2, (instances: Instances, row: string): O.Option<RowDecision> =>
  A.reduce(
    patchesOver(instances, row),
    O.map(R.get(instances.own, row), (own) => own.decision),
    (decision, patch) => decision.pipe(applyPatch(patch), O.some)
  )
)

/**
 * A group in force over the row came after its own decision: the row is not as its own instance has it.
 *
 * @category predicates
 */
export const coveredIn: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Choose the later argument first)
   *
   * ```ts
   * import { Instances, coveredIn } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const instances = Instances.make({ own: {}, groups: [] })
   *
   * coveredIn("row-8")(instances)
   * // => false
   * ```
   */
  (row: string): (instances: Instances) => boolean
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read the result from both arguments)
   *
   * ```ts
   * import { Instances, coveredIn } from "@inventory/catalog-domain/Review/ReviewFold.rules"
   *
   * const instances = Instances.make({ own: {}, groups: [] })
   *
   * coveredIn(instances, "row-8")
   * // => false
   * ```
   */
  (instances: Instances, row: string): boolean
} = dual(2, (instances: Instances, row: string): boolean => A.isReadonlyArrayNonEmpty(patchesOver(instances, row)))

/**
 * Every row's decision, read through its groups: what `foldRow` gives each row an instance names, by visiting only the
 * rows the groups name. The rows of a large file are not each asked of every group.
 *
 * @category getters
 */
export const fold = (instances: Instances): SavedDecisions => {
  const own = R.collect(instances.own, (row, own) => [row, own.decision] as const)
  const patches = Iterable.flatMap(A.sort(instances.groups, byChange), (group) =>
    group.undoneAt === 0
      ? Iterable.flatMap(group.parts, ({ rows, patch }) =>
          HashSet.fromIterable(rows).pipe(
            Iterable.filter((row) => !decidedSince(instances, row, group)),
            Iterable.map((row) => [row, patch] as const)
          )
        )
      : []
  )
  const decisions = Iterable.reduce(patches, HashMap.fromIterable(own), (held, [row, patch]) =>
    HashMap.set(held, row, held.pipe(HashMap.get(row), applyPatch(patch)))
  )
  // Visit keys in write order so the record keeps the first position of each row.
  return R.fromEntries(
    Iterable.filterMap(
      Iterable.appendAll(
        Iterable.map(own, ([row]) => row),
        Iterable.map(patches, ([row]) => row)
      ),
      (row) =>
        decisions.pipe(
          HashMap.get(row),
          O.map((decision) => [row, decision] as const),
          Result.fromOption(() => row)
        )
    )
  )
}
