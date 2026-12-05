/**
 * `Entry`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ProblemKind } from "../../Region/values/ProblemKind.value.ts"
import { $I } from "../../internal/identity.ts"
import { Count } from "./Count.value.ts"
import { FixGroup } from "./FixGroup.value.ts"
import { RowKey } from "./RowKey.value.ts"
import { RowView } from "./RowView.value.ts"

/**
 * A kind's heading, a group of fixes, the end of the groups, or a row
 *
 * **Details**
 *
 * The four lines a table or a phone queue is made of.
 *
 * @category models
 */
export const EntryType = LiteralKit(["Kind", "Group", "Rest", "Row"]).pipe(
  $I.annotate("EntryType", { description: "A kind's heading, a group of fixes, the end of the groups, or a row" })
)

export type EntryType = typeof EntryType.Type
export declare namespace EntryType {
  /**
   * The encoded value of `EntryType`, written out.
   *
   * @category models
   */
  export type Encoded = "Kind" | "Group" | "Rest" | "Row"
}

const KindEntry = S.Struct({
  type: S.tag("Kind"),
  kind: ProblemKind,
  rowIds: S.Array(RowKey).pipe(S.annotateKey({ description: "The rows of that kind" })),
  safe: S.Array(RowKey).pipe(
    S.annotateKey({
      description: "Rows whose open proposal is a rule's lossless fix: safe to take together."
    })
  ),
  collapsed: S.Boolean.pipe(S.annotateKey({ description: "Whether the person folded the kind's rows away" }))
}).pipe($I.annotate("KindEntry", { description: "A heading for a problem kind" }))

const GroupEntry = S.Struct({
  type: S.tag("Group"),
  group: FixGroup,
  applied: S.Boolean.pipe(S.annotateKey({ description: "True when the group's fixes are in force" }))
}).pipe($I.annotate("GroupEntry", { description: "A group of identical fixes" }))

const RestEntry = S.Struct({
  type: S.tag("Rest"),
  count: Count.pipe(S.annotateKey({ description: "How many rows follow, in no group" }))
}).pipe(
  $I.annotate("RestEntry", {
    description: "Where a kind's groups end: the rows after it belong to no group and are settled one at a time."
  })
)

const RowEntry = S.Struct({
  type: S.tag("Row"),
  view: RowView
}).pipe($I.annotate("RowEntry", { description: "One row" }))

/**
 * One line of the table or the phone queue
 *
 * **Details**
 *
 * One line of the table or the phone queue: a heading for a problem kind, a group of identical fixes, the end of a
 * kind's groups, or a row. Branch with `Entry.match`, test with `Entry.guards`.
 *
 * @category models
 */
export const Entry = EntryType.mapMembers(() => Tuple.make(KindEntry, GroupEntry, RestEntry, RowEntry)).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("Entry", { description: "One line of the table or the phone queue" })
)

export type Entry = typeof Entry.Type
/** Each case of `Entry`, and `Entry` as it is encoded. */
export declare namespace Entry {
  /** A heading for a problem kind. */
  export type Kind = Extract<Entry, { readonly type: "Kind" }>
  /** A group of identical fixes. */
  export type Group = Extract<Entry, { readonly type: "Group" }>
  /** Where a kind's groups end. */
  export type Rest = Extract<Entry, { readonly type: "Rest" }>
  /** One row. */
  export type Row = Extract<Entry, { readonly type: "Row" }>
  /**
   * The encoded form accepted by the `Entry` schema.
   *
   * @category models
   */
  export type Encoded = Kind.Encoded | Group.Encoded | Rest.Encoded | Row.Encoded
  export namespace Kind {
    /**
     * The `Kind` case of `Entry` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Kind"
      readonly kind: ProblemKind.Encoded
      readonly rowIds: ReadonlyArray<RowKey.Encoded>
      readonly safe: ReadonlyArray<RowKey.Encoded>
      readonly collapsed: boolean
    }
  }
  export namespace Group {
    /**
     * The `Group` case of `Entry` in its serialized form, with `type`, `group`, `applied`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Group"
      readonly group: FixGroup.Encoded
      readonly applied: boolean
    }
  }
  export namespace Rest {
    /**
     * The `Rest` case of `Entry` in its serialized form, with `type`, `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Rest"
      readonly count: number
    }
  }
  export namespace Row {
    /**
     * The `Row` case of `Entry` in its serialized form, with `type`, `view`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Row"
      readonly view: RowView.Encoded
    }
  }
}
