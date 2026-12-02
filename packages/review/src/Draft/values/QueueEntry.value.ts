/**
 * `QueueEntry`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { $ReviewId } from "../../internal/identity.ts"
import { Entry, EntryType } from "./Entry.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** A decision on a phone: a group or a row, never a heading. */
export const QueueEntry = EntryType.pick(["group", "row"])
  .mapMembers(() => Tuple.make(Entry.cases.group, Entry.cases.row))
  .pipe(
    S.toTaggedUnion("type"),
    $I.annoteSchema("QueueEntry", { description: "A decision on a phone: a group or a row, never a heading." })
  )

/** The decoded value of `QueueEntry`. */
export type QueueEntry = typeof QueueEntry.Type
/** Each case of `QueueEntry`, and `QueueEntry` as it is encoded. */
export declare namespace QueueEntry {
  /** A group of identical fixes. */
  export type Group = Extract<QueueEntry, { readonly type: "group" }>
  /** One row. */
  export type Row = Extract<QueueEntry, { readonly type: "row" }>
  export type Encoded = Entry.Group.Encoded | Entry.Row.Encoded
}
