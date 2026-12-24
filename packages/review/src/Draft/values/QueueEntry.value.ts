/**
 * `QueueEntry`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { $I } from "../../internal/identity.ts"
import { Entry, EntryType } from "./Entry.value.ts"

/**
 * A decision on a phone: a group or a row, never a heading.
 *
 * @see {@link QueueEntry.Encoded} for the input alternatives `Entry.Group.Encoded` and `Entry.Row.Encoded`
 * @category models
 */
export const QueueEntry = EntryType.pick(["Group", "Row"])
  .mapMembers(() => Tuple.make(Entry.cases.Group, Entry.cases.Row))
  .pipe(
    S.toTaggedUnion("type"),
    $I.annotate("QueueEntry", { description: "A decision on a phone: a group or a row, never a heading." })
  )

export type QueueEntry = typeof QueueEntry.Type
export declare namespace QueueEntry {
  /**
   * A group of identical fixes.
   *
   * @category models
   */
  export type Group = Extract<QueueEntry, { readonly type: "Group" }>
  /**
   * One row.
   *
   * @category models
   */
  export type Row = Extract<QueueEntry, { readonly type: "Row" }>
  /**
   * The encoded form accepted by the `QueueEntry` schema.
   *
   * @see {@link QueueEntry} for the schema that distinguishes the cases `Entry.Group.Encoded` and `Entry.Row.Encoded`
   * @category models
   */
  export type Encoded = Entry.Group.Encoded | Entry.Row.Encoded
}
