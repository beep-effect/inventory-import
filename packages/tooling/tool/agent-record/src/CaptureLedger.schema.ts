/**
 * Where each file's last capture ended, kept on the machine so a run captures only what is new. An append-only file
 * is followed by its byte offset; a file rewritten whole by the hash of its bytes as read, before redaction, which
 * never leaves the machine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Sha256 } from "@beep/agent-record-model/Common"
import { Cursor } from "@beep/agent-record-model/Evidence"

import { $I } from "./internal/identity.ts"

/**
 * Where one file's last capture ended
 *
 * @category models
 */
export class LedgerEntry extends S.Opaque<LedgerEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    root: S.NonEmptyString.pipe(S.annotateKey({ description: "The source's root" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, relative to the root" })),
    cursor: Cursor.pipe(S.annotateKey({ description: "The part of the file captured last" })),
    read: Sha256.pipe(S.annotateKey({ description: "The hash of the bytes as read, before redaction" }))
  }).pipe($I.annotate("LedgerEntry", { description: "Where one file's last capture ended" }))
) {}

export declare namespace LedgerEntry {
  /**
   * The source root and file, their last cursor and the capture time.
   *
   * @category models
   */
  export interface Encoded {
    readonly root: string
    readonly file: string
    readonly cursor: Cursor.Encoded
    readonly read: string
  }
}

/**
 * Where each file's last capture ended
 *
 * **Details**
 *
 * The ledger file: one entry for each file captured.
 *
 * @category models
 */
export class CaptureLedger extends S.Opaque<CaptureLedger, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.Array(LedgerEntry).pipe(S.annotateKey({ description: "One entry for each file captured" }))
  }).pipe($I.annotate("CaptureLedger", { description: "Where each file's last capture ended" }))
) {}

export declare namespace CaptureLedger {
  /**
   * The saved positions used to resume evidence capture.
   *
   * @category models
   */
  export interface Encoded {
    readonly entries: ReadonlyArray<LedgerEntry.Encoded>
  }
}

/**
 * The ledger file's text
 *
 * @category models
 */
export const CaptureLedgerFromJson = S.fromJsonString(CaptureLedger).pipe(
  $I.annotate("CaptureLedgerFromJson", { description: "The ledger file's text" })
)
export type CaptureLedgerFromJson = typeof CaptureLedgerFromJson.Type
export declare namespace CaptureLedgerFromJson {
  /**
   * The capture ledger serialized as JSON text.
   *
   * @category models
   */
  export type Encoded = string
}

/** The key of a file in the ledger: its root and its path, which no path can be confused with. */
const keyOf = (entry: { readonly root: string; readonly file: string }): string => `${entry.root}\u0000${entry.file}`

/**
 * The ledger's entries by file, to look one up.
 *
 * @category combinators
 */
export const byFile = (self: CaptureLedger): HashMap.HashMap<string, LedgerEntry> =>
  HashMap.fromIterable(A.map(self.entries, (entry) => [keyOf(entry), entry] as const))

/**
 * The last capture of one file, if it was captured before.
 *
 * @category combinators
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
