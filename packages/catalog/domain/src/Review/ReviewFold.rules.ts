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
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/Decision.payload"
import { RowDecision, decisionOf, nothingDecided } from "@inventory/catalog-contract/Import/Decision.payload"
import {
  RowPlace,
  hasKeep,
  placeKept,
  placeLeftOut,
  placeOpen
} from "@inventory/catalog-contract/Import/values/RowPlace.value"
import {
  StoredChoiceKind,
  storedKeep,
  storedReplace
} from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"

// A field of an item as text, as a decision names it (`RowDecision` holds its lists and its typed values by the same
// names): a patch that names anything else is no patch, so none is laid half.
const fieldName = S.String.check(S.isPattern(new RegExp(`^(${A.join(fields, "|")})$`))).annotate({
  description: "A field of an item, by its name"
})

/**
 * What one press did to one row, read from the press and never from the row's later state: an `accept` says whether
 * it also put an undone rule fix back in force (`lift`), because the rows a screen draws change with the decisions and
 * would answer that differently later. `stored` is the answer for a row whose SKU is stored with other values, which a
 * decision holds apart from the typed values.
 */
export const Patch = S.Union([
  S.Struct({
    kind: S.tag("accept"),
    column: fieldName.annotateKey({ description: "The field whose proposal was accepted" }),
    lift: S.Boolean.annotateKey({ description: "True when the accept put an undone rule fix back in force" })
  }),
  S.Struct({
    kind: S.tag("edit"),
    column: fieldName.annotateKey({ description: "The field typed in" }),
    // A decision holds a typed value of at most 32767 characters (the contract's `RowDecision`), so a patch that
    // decodes is one `applyPatch` can lay.
    value: S.String.check(S.isMaxLength(32767)).annotateKey({
      description: "The value typed, as text, at most a spreadsheet cell's 32767 characters"
    })
  }),
  S.Struct({ kind: S.tag("leaveOut") }),
  S.Struct({ kind: S.tag("keep") }),
  S.Struct({ kind: S.tag("putBack") }),
  S.Struct({
    kind: S.tag("revert"),
    column: fieldName.annotateKey({ description: "The field whose fix or proposal was undone" })
  }),
  S.Struct({
    kind: S.tag("stored"),
    choice: StoredChoiceKind.pick(["keep", "replace"]).annotateKey({
      description: "keep: the stored item stays. replace: the file's row replaces it"
    })
  })
])
  .annotate({ description: "What one press did to one row" })
  .pipe(S.toTaggedUnion("kind"))
/** The decoded value of `Patch`. */
export type Patch = typeof Patch.Type
/** `Patch` on the wire. */
export declare namespace Patch {
  export type Encoded =
    | { readonly kind: "accept"; readonly column: string; readonly lift: boolean }
    | { readonly kind: "edit"; readonly column: string; readonly value: string }
    | { readonly kind: "leaveOut" }
    | { readonly kind: "keep" }
    | { readonly kind: "putBack" }
    | { readonly kind: "revert"; readonly column: string }
    | { readonly kind: "stored"; readonly choice: "keep" | "replace" }
}

/** A group's `patch` text: its distinct patches, as JSON. */
export const GroupPatches = Patch.pipe(S.Array, S.fromJsonString).annotate({
  description: "A group's distinct patches, as the text the group holds"
})
/** The decoded value of `GroupPatches`. */
export type GroupPatches = typeof GroupPatches.Type
/** `GroupPatches` on the wire. */
export declare namespace GroupPatches {
  export type Encoded = string
}

/** A group's `rows` text: the rows that got each patch, in the order of `GroupPatches`, as JSON. */
export const GroupRows = S.String.pipe(S.Array, S.Array, S.fromJsonString).annotate({
  description: "The rows that got each of a group's patches, as the text the group holds"
})
/** The decoded value of `GroupRows`. */
export type GroupRows = typeof GroupRows.Type
/** `GroupRows` on the wire. */
export declare namespace GroupRows {
  export type Encoded = string
}

/**
 * The rows one patch of a group names, as its text holds them: each once, in the order of their ids' text. A press
 * hands its rows on in the order it wrote them; written through this, the same rows in any order, named any number of
 * times, are the same text. The order of a group's patches is not touched: a row two of them name gets them in that
 * order.
 *
 * @example rowsOf(["row-9", "row-12", "row-9"]) // ["row-12", "row-9"]
 */
export const rowsOf = (rows: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.dedupeAdjacent(A.sort(rows, Order.String))

/** A row's own decision and the change that recorded it. */
export class Own extends S.Opaque<Own, { readonly brand: unique symbol }>()(
  S.Struct({
    change: S.Int.annotateKey({ description: "The change that recorded the decision" }),
    decision: RowDecision.annotateKey({ description: "The row's own decision, as its instance holds it" })
  }).annotate({ description: "A row's own decision and the change that recorded it" })
) {}
/** `Own` on the wire. */
export declare namespace Own {
  export interface Encoded {
    readonly change: number
    readonly decision: RowDecision.Encoded
  }
}

/** Some rows of a group and the one patch each of them got. */
export class Part extends S.Opaque<Part, { readonly brand: unique symbol }>()(
  S.Struct({
    patch: Patch.annotateKey({ description: "The patch each of the rows got" }),
    rows: S.Array(S.String.annotateKey({ description: "A row's id" })).annotateKey({
      description: "The rows that got the patch"
    })
  }).annotate({ description: "Some rows of a group and the one patch each of them got" })
) {}
/** `Part` on the wire. */
export declare namespace Part {
  export interface Encoded {
    readonly patch: Patch.Encoded
    readonly rows: ReadonlyArray<string>
  }
}

/** One group act: its number, the change that took it back (0 while in force), and its parts. */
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
  }).annotate({ description: "One group act, as its instance holds it" })
) {}
/** `GroupUnit` on the wire. */
export declare namespace GroupUnit {
  export interface Encoded {
    readonly change: number
    readonly undoneAt: number
    readonly parts: ReadonlyArray<Part.Encoded>
  }
}

/** The model's instances, decoded: each decided row's own decision, and every group act. */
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
  }).annotate({ description: "The review's instances of one import, as the fold reads them" })
) {}
/** `Instances` on the wire. */
export declare namespace Instances {
  export interface Encoded {
    readonly own: { readonly [x: string]: Own.Encoded }
    readonly groups: ReadonlyArray<GroupUnit.Encoded>
  }
}

const without = (list: ReadonlyArray<string>, item: string): ReadonlyArray<string> =>
  A.filter(list, (entry) => entry !== item)

/** The place a row returns to when it is put back: kept when it had been kept, otherwise open. */
const putBack: (place: RowPlace) => RowPlace = RowPlace.match({
  open: identity<RowPlace>,
  kept: identity<RowPlace>,
  leftOut: (place) => (place.wasKept ? placeKept : placeOpen)
})

/**
 * One patch on a row's decision, a row with none starting as one that says nothing. A decision holds a field once, as
 * accepted or as undone, so an `accept` takes its field out of the undone ones whatever `lift` says: `lift` is for the
 * screen, which draws an undone rule fix apart from a proposal.
 *
 * @example applyPatch(O.none(), Patch.cases.keep.make({})).place.kind // "kept"
 */
export const applyPatch: {
  (patch: Patch): (before: O.Option<RowDecision>) => RowDecision
  (before: O.Option<RowDecision>, patch: Patch): RowDecision
} = dual(2, (before: O.Option<RowDecision>, patch: Patch): RowDecision => {
  const d = O.match(before, { onNone: () => nothingDecided, onSome: identity })
  return Patch.match(patch, {
    accept: ({ column }) =>
      decisionOf({ ...d, reverted: without(d.reverted, column), accepted: [...without(d.accepted, column), column] }),
    edit: ({ column, value }) => decisionOf({ ...d, edits: { ...d.edits, [column]: value } }),
    leaveOut: () => decisionOf({ ...d, place: placeLeftOut(hasKeep(d)) }),
    keep: () => decisionOf({ ...d, place: placeKept }),
    putBack: () => decisionOf({ ...d, place: putBack(d.place) }),
    revert: ({ column }) =>
      decisionOf({ ...d, reverted: [...without(d.reverted, column), column], accepted: without(d.accepted, column) }),
    stored: ({ choice }) => decisionOf({ ...d, stored: choice === "keep" ? storedKeep : storedReplace })
  })
})

const byChange = Order.mapInput(Order.Number, (group: GroupUnit) => group.change)

/** The row's own decision was recorded at or after the group act: the group is not laid over it. */
const decidedSince = (instances: Instances, row: string, group: GroupUnit): boolean =>
  O.exists(R.get(instances.own, row), (own) => group.change <= own.change)

/** The patches a row reads through: of the groups in force that name it and came after its own decision. */
export const patchesOver: {
  (row: string): (instances: Instances) => ReadonlyArray<Patch>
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

/** What one row reads as: its own decision, then each group in force over it, oldest first. None: nothing said. */
export const foldRow: {
  (row: string): (instances: Instances) => O.Option<RowDecision>
  (instances: Instances, row: string): O.Option<RowDecision>
} = dual(2, (instances: Instances, row: string): O.Option<RowDecision> =>
  A.reduce(
    patchesOver(instances, row),
    O.map(R.get(instances.own, row), (own) => own.decision),
    (decision, patch) => O.some(applyPatch(decision, patch))
  )
)

/** A group in force over the row came after its own decision: the row is not as its own instance has it. */
export const coveredIn: {
  (row: string): (instances: Instances) => boolean
  (instances: Instances, row: string): boolean
} = dual(2, (instances: Instances, row: string): boolean => A.isReadonlyArrayNonEmpty(patchesOver(instances, row)))

/**
 * Every row's decision, read through its groups: what `foldRow` gives each row an instance names, with the groups
 * walked once, so a file's 50,000 rows are not each asked of every group.
 */
export const fold = (instances: Instances): SavedDecisions => {
  const decisions = MutableHashMap.fromIterable(
    A.map(R.toEntries(instances.own), ([row, own]) => [row, own.decision] as const)
  )
  for (const group of A.sort(instances.groups, byChange)) {
    if (group.undoneAt !== 0) continue
    for (const part of group.parts) {
      for (const row of HashSet.fromIterable(part.rows)) {
        if (decidedSince(instances, row, group)) continue
        MutableHashMap.set(decisions, row, applyPatch(MutableHashMap.get(decisions, row), part.patch))
      }
    }
  }
  return R.fromEntries(decisions)
}
