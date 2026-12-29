/**
 * Where each file's last capture ended, kept on the machine so a run captures only what is new. An append-only file
 * is followed by its byte offset; a file rewritten whole by the hash of its bytes as read, before redaction, which
 * never leaves the machine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Sha256 } from "@beep/agent-record-model/Common"
import { Cursor } from "@beep/agent-record-model/Evidence"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * Where one file's last capture ended
 *
 * @see {@link LedgerEntry.Encoded} for fields such as `root` and `file`
 * @category models
 */
export class LedgerEntry extends S.Opaque<LedgerEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    root: S.NonEmptyString.pipe(S.annotateKey({ description: "The source's root" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, relative to the root" })),
    cursor: Cursor.pipe(S.annotateKey({ description: "The part of the file captured last" })),
    read: Sha256.pipe(S.annotateKey({ description: "The hash of the bytes as read, before redaction" })),
    changedAt: S.Finite.pipe(
      S.annotateKey({
        description: "When a file that is written whole had last changed as it was read, in milliseconds"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("LedgerEntry", { description: "Where one file's last capture ended" }))
) {}

export declare namespace LedgerEntry {
  /**
   * The source root and file, the last {@link Cursor.Encoded} and the read hash.
   *
   * @see {@link LedgerEntry} for the schema that checks fields such as `root` and `file`
   * @category models
   */
  export interface Encoded {
    readonly root: string
    readonly file: string
    readonly cursor: Cursor.Encoded
    readonly read: string
    readonly changedAt?: number
  }
}

/**
 * Where each file's last capture ended
 *
 * **Details**
 *
 * The ledger file: one {@link LedgerEntry} for each file captured.
 *
 * @see {@link CaptureLedger.Encoded} for the `entries` field
 * @category models
 */
export class CaptureLedger extends S.Opaque<CaptureLedger, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.Array(LedgerEntry).pipe(S.annotateKey({ description: "One entry for each file captured" }))
  }).pipe($I.annotate("CaptureLedger", { description: "Where each file's last capture ended" }))
) {
  /** The ledger file's text. */
  static readonly FromJson = S.fromJsonString(CaptureLedger).pipe(
    $I.annotate("CaptureLedgerFromJson", { description: "The ledger file's text" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

  /** Indexes the ledger's entries by their source and file. */
  static readonly byFile = (self: CaptureLedger): HashMap.HashMap<string, LedgerEntry> =>
    HashMap.fromIterable(A.map(self.entries, (entry) => [keyOf(entry), entry] as const))
}

export declare namespace CaptureLedger {
  /**
   * An array of {@link LedgerEntry.Encoded} records in the `entries` field.
   *
   * @see {@link CaptureLedger} for the schema that checks the `entries` field
   * @category models
   */
  export interface Encoded {
    readonly entries: ReadonlyArray<LedgerEntry.Encoded>
  }
}

/** The key of a file in the ledger: its root and its path, which no path can be confused with. */
const keyOf = (entry: { readonly root: string; readonly file: string }): string => `${entry.root}\u0000${entry.file}`

/**
 * The last capture of one file, if it was captured before.
 *
 * @category getters
 */
export const lastCapture =
  (index: HashMap.HashMap<string, LedgerEntry>) =>
  (file: { readonly root: string; readonly file: string }): O.Option<LedgerEntry> =>
    HashMap.get(index, keyOf(file))

/**
 * The ledger with the entries given written over those of the same files.
 *
 * @category combinators
 */
export const record =
  (index: HashMap.HashMap<string, LedgerEntry>) =>
  (entries: ReadonlyArray<LedgerEntry>): CaptureLedger =>
    CaptureLedger.make({
      entries: A.reduce(entries, index, (acc, entry) => HashMap.set(acc, keyOf(entry), entry)).pipe(
        HashMap.values,
        A.fromIterable
      )
    })
