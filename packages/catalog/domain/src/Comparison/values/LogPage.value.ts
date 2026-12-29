/**
 * What one read of the change log answers: where the log stands, and the entries after the position asked for.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"

import { $I } from "../../internal/identity.ts"

/**
 * Readable: the entry holds a change. Unreadable: what the entry holds is no change this code knows
 *
 * @see {@link LogEntryKind.Encoded} for the input alternatives including `"Readable"` and `"Unreadable"`
 * @see {@link LogEntry} for the cases these tags distinguish
 * @category models
 */
export const LogEntryKind = LiteralKit(["Readable", "Unreadable"]).pipe(
  $I.annotate("LogEntryKind", {
    description: "Readable: the entry holds a change. Unreadable: what the entry holds is no change this code knows"
  })
)
export type LogEntryKind = typeof LogEntryKind.Type
export declare namespace LogEntryKind {
  /**
   * The encoded value of `LogEntryKind`, written out.
   *
   * @see {@link LogEntryKind} for the schema that distinguishes cases such as `"Readable"` and `"Unreadable"`
   * @category models
   */
  export type Encoded = "Readable" | "Unreadable"
}

class ReadableEntry extends S.Opaque<ReadableEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Readable"),
    change: ComparisonChange.pipe(S.annotateKey({ description: "The change the entry holds" }))
  }).pipe($I.annotate("ReadableEntry", { description: "An entry that holds a change" }))
) {}

class UnreadableEntry extends S.Opaque<UnreadableEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Unreadable"),
    position: LogPosition.pipe(S.annotateKey({ description: "Where the entry stands in the log" }))
  }).pipe($I.annotate("UnreadableEntry", { description: "An entry whose content is no change this code knows" }))
) {}

/**
 * One entry of the change log
 *
 * **Details**
 *
 * An unreadable entry is told by its position alone. What it holds may be an item's text, which no log line repeats.
 *
 * @see {@link LogEntry.Encoded} for the cases tagged `Readable` and `Unreadable`
 * @category models
 */
export const LogEntry = LogEntryKind.mapMembers(() => Tuple.make(ReadableEntry, UnreadableEntry)).pipe(
  $I.annotate("LogEntry", { description: "One entry of the change log" }),
  S.toTaggedUnion("kind")
)
export type LogEntry = typeof LogEntry.Type
export declare namespace LogEntry {
  /**
   * `LogEntry` on the wire.
   *
   * @see {@link LogEntry} for the schema that checks the cases tagged `Readable` and `Unreadable`
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Readable"
        readonly change: ComparisonChange.Encoded
      }
    | {
        readonly kind: "Unreadable"
        readonly position: number
      }
}

/**
 * One read of an organization's change log
 *
 * **Gotchas**
 *
 * The head and the entries are read at the same moment. No entries under a head that is past the position asked for
 * therefore means that entries are gone, not that there is nothing to do.
 *
 * @see {@link LogPage.Encoded} for the `head` and `entries` fields
 * @category models
 */
export class LogPage extends S.Opaque<LogPage, { readonly brand: unique symbol }>()(
  S.Struct({
    head: ScopeHead.pipe(
      S.annotateKey({ description: "Where the organization's log stood when the entries were read" })
    ),
    entries: S.Array(LogEntry).pipe(
      S.annotateKey({ description: "The organization's entries after the position asked for, oldest first" })
    )
  }).pipe($I.annotate("LogPage", { description: "One read of an organization's change log" }))
) {}
export declare namespace LogPage {
  /**
   * `LogPage` on the wire.
   *
   * @see {@link LogPage} for the schema that checks the `head` and `entries` fields
   * @category models
   */
  export interface Encoded {
    readonly head: ScopeHead.Encoded
    readonly entries: ReadonlyArray<LogEntry.Encoded>
  }
}
