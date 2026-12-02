/**
 * `Entry`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ProblemKind } from "../../Region/values/ProblemKind.value.ts"
import { $ReviewId } from "../../internal/identity.ts"
import { Count } from "./Count.value.ts"
import { FixGroup } from "./FixGroup.value.ts"
import { RowKey } from "./RowKey.value.ts"
import { RowView } from "./RowView.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** The four lines a table or a phone queue is made of. */
export const EntryType = LiteralKit(["kind", "group", "rest", "row"]).pipe(
  $I.annoteSchema("EntryType", { description: "A kind's heading, a group of fixes, the end of the groups, or a row" })
)

/** The decoded value of `EntryType`. */
export type EntryType = typeof EntryType.Type
/** The encoded value of `EntryType`, written out. */
export declare namespace EntryType {
  export type Encoded = "kind" | "group" | "rest" | "row"
}

const KindEntry = S.Struct({
  type: S.tag("kind"),
  kind: ProblemKind,
  rowIds: S.Array(RowKey).pipe(S.annotateKey({ description: "The rows of that kind" })),
  safe: S.Array(RowKey).pipe(
    S.annotateKey({
      description: "Rows whose open proposal is a rule's lossless fix: safe to take together."
    })
  ),
  collapsed: S.Boolean.pipe(S.annotateKey({ description: "Whether the person folded the kind's rows away" }))
}).pipe($I.annoteSchema("KindEntry", { description: "A heading for a problem kind" }))

const GroupEntry = S.Struct({
  type: S.tag("group"),
  group: FixGroup,
  applied: S.Boolean.pipe(S.annotateKey({ description: "True when the group's fixes are in force" }))
}).pipe($I.annoteSchema("GroupEntry", { description: "A group of identical fixes" }))

const RestEntry = S.Struct({
  type: S.tag("rest"),
  count: Count.pipe(S.annotateKey({ description: "How many rows follow, in no group" }))
}).pipe(
  $I.annoteSchema("RestEntry", {
    description: "Where a kind's groups end: the rows after it belong to no group and are settled one at a time."
  })
)

const RowEntry = S.Struct({
  type: S.tag("row"),
  view: RowView
}).pipe($I.annoteSchema("RowEntry", { description: "One row" }))

/**
 * One line of the table or the phone queue: a heading for a problem kind, a group of identical fixes, the end of a
 * kind's groups, or a row. Branch with `Entry.match`, test with `Entry.guards`.
 */
export const Entry = EntryType.mapMembers(() => Tuple.make(KindEntry, GroupEntry, RestEntry, RowEntry)).pipe(
  S.toTaggedUnion("type"),
  $I.annoteSchema("Entry", { description: "One line of the table or the phone queue" })
)

/** The decoded value of `Entry`. */
export type Entry = typeof Entry.Type
/** Each case of `Entry`, and `Entry` as it is encoded. */
export declare namespace Entry {
  /** A heading for a problem kind. */
  export type Kind = Extract<Entry, { readonly type: "kind" }>
  /** A group of identical fixes. */
  export type Group = Extract<Entry, { readonly type: "group" }>
  /** Where a kind's groups end. */
  export type Rest = Extract<Entry, { readonly type: "rest" }>
  /** One row. */
  export type Row = Extract<Entry, { readonly type: "row" }>
  export type Encoded = Kind.Encoded | Group.Encoded | Rest.Encoded | Row.Encoded
  export namespace Kind {
    export interface Encoded {
      readonly type: "kind"
      readonly kind: ProblemKind.Encoded
      readonly rowIds: ReadonlyArray<RowKey.Encoded>
      readonly safe: ReadonlyArray<RowKey.Encoded>
      readonly collapsed: boolean
    }
  }
  export namespace Group {
    export interface Encoded {
      readonly type: "group"
      readonly group: FixGroup.Encoded
      readonly applied: boolean
    }
  }
  export namespace Rest {
    export interface Encoded {
      readonly type: "rest"
      readonly count: number
    }
  }
  export namespace Row {
    export interface Encoded {
      readonly type: "row"
      readonly view: RowView.Encoded
    }
  }
}
