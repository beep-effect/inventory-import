/**
 * What every part of the import store is handed: the row schemas its statements share, what cuts a long list into
 * pieces, and the layer's clients (Drizzle's reads, D1's batch and run, randomness). `ImportStoreD1` builds its
 * parts on it, and so does an adapter that reads with the same statements (`TakeBackPreviewStoreD1`), so a statement
 * is defined once.
 *
 * **Gotchas**
 *
 * The one thing not to break: each schema here is the shape a statement binds or reads; a change to one changes the
 * SQL parameters of every part that reads it.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"
import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  ChangeHowWords,
  changeFromStored,
  changeHowWords
} from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { MovesJson } from "@inventory/catalog-domain/Import/values/MovesJson.value"
import { TakenBackJson } from "@inventory/catalog-domain/Import/values/TakenBackJson.value"
import { optionalPart } from "@inventory/catalog-domain/values/SplitPart.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Instant } from "@inventory/kernel/Text"

import { ChangeInsert, currentChange, previousChange } from "./changeInsert.ts"
import { $I } from "./identity.ts"
import { Acting, ItemInsert, OutcomeInsert } from "./importRows.ts"
import { jsonPieces, piece } from "./pieces.ts"

const RowsJson = StagedRow.Collection.FromJson
const DecisionJson = S.fromJsonString(RowDecision)
const ChoicesJson = MappingChoice.Collection.FromJson
// One stored item a question to the review read, at its revision.
class ItemRead extends S.Opaque<ItemRead, { readonly brand: unique symbol }>()(
  S.Struct({ id: ItemId, revision: S.Int }).pipe(
    $I.annotate("ItemRead", { description: "The stored item ID and revision read for a write." })
  )
) {}
// One of the import's created rows a question to the review read, by row and part.
class CreatedRead extends S.Opaque<CreatedRead, { readonly brand: unique symbol }>()(
  S.Struct({ rowNumber: S.Int, part: S.Int }).pipe(
    $I.annotate("CreatedRead", { description: "The row number and part of an item created by an import." })
  )
) {}
const IdList = S.String.pipe(S.Array, S.fromJsonString).annotate({
  description: "Ids or keys bound as one JSON parameter and read with json_each"
})

/**
 * One row of one organization, by id
 *
 * **Details**
 *
 * The organization and id a statement uses to find one import.
 *
 * @see {@link Scope.Encoded} for the `org` and `id` fields
 * @category models
 */
export class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, id: S.String }).pipe(
    $I.annotate("Scope", {
      description: "One row of one organization, by id"
    })
  )
) {}
export declare namespace Scope {
  /**
   * The SQL parameters that restrict an import operation to its scope.
   *
   * @see {@link Scope} for the schema that checks the `org` and `id` fields
   * @category models
   */
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly id: string
  }
}
const Ids = S.Array(S.Struct({ id: S.String })).annotate({ description: "The ids a write returned" })
const Count = S.Array(S.Struct({ n: S.Int })).annotate({ description: "One COUNT(*)" })

// One decision as it travels to SQL: the row it is for, and the decision as the JSON `importDecision` stores.
class DecisionEntry extends S.Opaque<DecisionEntry, { readonly brand: unique symbol }>()(
  S.Struct({ rowId: S.String, json: DecisionJson }).pipe(
    $I.annotate("DecisionEntry", { description: "The row ID and stored decision JSON read for a draft." })
  )
) {}

/**
 * Which list of values a save, match or confirm stages for its batch
 *
 * @see {@link ListName.Encoded} for the input alternatives including `"Sets"` and `"Clears"`
 * @category models
 */
export const ListName = LiteralKit(["Sets", "Clears", "Keys", "Items", "Created", "Suggestions"]).pipe(
  $I.annotate("ListName", {
    description: "Which list of values a save, match or confirm stages for its batch"
  })
)
export type ListName = typeof ListName.Type
export declare namespace ListName {
  /**
   * The name selecting which list of import records a statement reads or writes.
   *
   * @see {@link ListName} for the schema that distinguishes the cases including `"Sets"` and `"Clears"`
   * @category models
   */
  export type Encoded = "Sets" | "Clears" | "Keys" | "Items" | "Created" | "Suggestions"
}

/**
 * The codecs for the stored lists that make up an import.
 *
 * @category constants
 */
export const listCodecs = {
  Sets: piece(DecisionEntry),
  Clears: piece(S.String),
  Keys: piece(S.String),
  Items: piece(ItemRead),
  Created: piece(CreatedRead),
  Suggestions: piece(S.String)
} satisfies Record<ListName, S.Codec<unknown, string>>

// The pieces the long lists travel in (`pieces.ts`): as many values as a statement reads well, and never more
// bytes than a bound value may have.
const textPieces = jsonPieces({ of: S.String, most: 5000 })
const itemReadPieces = jsonPieces({ of: ItemRead, most: 5000 })
const createdReadPieces = jsonPieces({ of: CreatedRead, most: 5000 })
const decisionEntryPieces = jsonPieces({ of: DecisionEntry, most: 2000 })
const itemPieces = jsonPieces({ of: ItemInsert, most: chunkRows })
const outcomePieces = jsonPieces({ of: OutcomeInsert, most: chunkRows })
const changePieces = jsonPieces({ of: ChangeInsert, most: chunkRows })

/** Decisions as they travel to SQL, in pieces. */
const decisionPieces = (set: R.ReadonlyRecord<string, RowDecision>) =>
  decisionEntryPieces(R.collect(set, (rowId, json) => DecisionEntry.make({ rowId, json })))

const changeReadFields = {
  importId: ImportId,
  fileName: S.String,
  rowNumber: S.Int,
  part: optionalPart(S.Int),
  sku: S.String,
  decidedByName: S.OptionFromNullOr(S.String),
  createdAt: Instant,
  takenBack: S.BooleanFromBit
}
const StoredChangeRow = S.Union([
  S.Struct({ ...changeReadFields, ...currentChange }),
  S.Struct({ ...changeReadFields, ...previousChange })
]).pipe(S.toTaggedUnion("basisFormat"))

const ChangeRow = StoredChangeRow.pipe(
  S.decodeTo(S.toType(ChangeRecord), {
    decode: SchemaGetter.transform((row) =>
      ChangeRecord.make({
        ...Struct.pick(row, [
          "importId",
          "fileName",
          "rowNumber",
          "part",
          "sku",
          "decidedByName",
          "createdAt",
          "takenBack"
        ]),
        recordedHow: StoredChangeRow.guards.Legacy(row)
          ? O.some(ChangeHowWords.is(row.how) ? row.how : changeHowWords[row.how])
          : O.none(),
        change: changeFromStored(row)
      })
    ),
    encode: SchemaGetter.forbiddenEncoding
  }),
  S.annotate({
    description:
      "A changed value as stored, with its part (0 for a row that is one item) and whether its item was taken back as 0 or 1"
  })
)

// A confirm as importBatch stores it. Historical rows can have only half of the take-back stamp.
const batchColumns = {
  id: ConfirmId,
  confirmedByName: S.String.pipe(
    $I.annotate("ConfirmedByName", { description: "The name stored for the person who confirmed the import." })
  ),
  confirmedAt: Instant,
  created: S.Int.pipe($I.annotate("Created", { description: "The count of new items recorded for a confirm." })),
  updated: S.Int.pipe(
    $I.annotate("Updated", { description: "The count of replacement items recorded for a confirm." })
  ),
  already: S.Int.pipe(
    $I.annotate("Already", { description: "The count of items already stored when the import was confirmed." })
  ),
  notImported: S.Int.pipe(
    $I.annotate("NotImported", { description: "The count of items left out of the confirmed import." })
  ),
  takeBackId: S.OptionFromNullOr(S.String).pipe(
    $I.annotate("TakeBackId", { description: "The take-back ID on a confirm, when one was recorded." })
  ),
  removed: S.Int.pipe($I.annotate("Removed", { description: "The count of created items removed by a take-back." })),
  restored: S.Int.pipe(
    $I.annotate("Restored", { description: "The count of replaced items restored by a take-back." })
  ),
  kept: S.Int.pipe($I.annotate("Kept", { description: "The count of items left in force by a take-back." })),
  takenBackLate: S.BooleanFromBit.pipe(
    $I.annotate("TakenBackLate", {
      description:
        "Whether the server finished this confirm's take-back on a read or a reopen, after its request was cut off between the catalog's model and D1."
    })
  )
}
/**
 * The stored columns selected for confirm history.
 *
 * @category constants
 */
export const batchReadFields = {
  ...batchColumns,
  takenBackByName: S.OptionFromNullOr(S.String).pipe(
    $I.annotate("TakenBackByName", {
      description: "The name stored for the person who took the confirm back, when available."
    })
  ),
  takenBackAt: S.OptionFromNullOr(Instant).pipe(
    $I.annotate("TakenBackAt", { description: "The recorded time the confirm was taken back, when available." })
  )
}
class BatchRow extends S.Opaque<BatchRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...batchReadFields,
    // Read from the confirm's second Activity line, so it is no column of the stored row.
    confirmedLate: S.BooleanFromBit.pipe(
      $I.annotate("ConfirmedLate", {
        description: "Whether the server finished this confirm more than a minute after its press."
      })
    )
  }).pipe(
    S.decodeTo(
      S.toType(
        S.Struct({
          ...batchColumns,
          attribution: S.Option(S.Struct({ by: S.String, at: Instant })),
          confirmed: ImportEvent.cases.Confirmed
        })
      ),
      {
        decode: SchemaGetter.transform(({ takenBackByName, takenBackAt, confirmedLate, ...row }) => ({
          ...row,
          attribution: O.all({ by: takenBackByName, at: takenBackAt }),
          // The history's event of this confirm, made with its checks.
          confirmed: ImportEvent.cases.Confirmed.make({
            batchId: row.id,
            by: row.confirmedByName,
            at: row.confirmedAt,
            created: row.created,
            updated: row.updated,
            already: row.already,
            notImported: row.notImported,
            finishedLate: confirmedLate
          })
        })),
        encode: SchemaGetter.forbiddenEncoding
      }
    ),
    $I.annotate("BatchRow", {
      description: "One confirm of an import, its event in the history, and its take-back when there was one"
    })
  )
) {}

const now = DateTime.now

class UploadScope extends S.Opaque<UploadScope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, actor: MemberId, id: S.String }).pipe(
    $I.annotate("UploadScope", { description: "The organization and member that own an upload, with its ID." })
  )
) {}

// What a judgement of the decisions read (a match's, a save's, a confirm's), counted; the keys it looked up, the
// items it found (each with its revision), the import's created rows and its suggestions are the write's lists.
// `asked` 0 when the file's review was not asked: nothing was read, nothing is checked, no list is put.
/**
 * The write marker and counts checked against the items and suggestions a draft save read.
 *
 * @see {@link ItemsGuard.Encoded} for fields such as `write` and `asked`
 * @category models
 */
export class ItemsGuard extends S.Opaque<ItemsGuard, { readonly brand: unique symbol }>()(
  S.Struct({
    write: S.String,
    asked: S.BooleanFromBit,
    found: S.Int,
    createdCount: S.Int,
    suggestionCount: S.Int
  }).pipe(
    $I.annotate("ItemsGuard", {
      description: "The write marker and counts checked against the items and suggestions a draft save read."
    })
  )
) {}
export declare namespace ItemsGuard {
  /**
   * The write marker and row counts compared when saving a draft.
   *
   * @see {@link ItemsGuard} for the schema that checks fields such as `write` and `asked`
   * @category models
   */
  export interface Encoded {
    readonly write: string
    readonly asked: 0 | 1
    readonly found: number
    readonly createdCount: number
    readonly suggestionCount: number
  }
}

class ReopenRequest extends S.Opaque<ReopenRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: S.String,
    activity: S.String,
    fact: S.fromJsonString(ActivityFact),
    at: D1Instant,
    operator: S.OptionFromNullOr(S.String)
  }).pipe(
    $I.annotate("ReopenRequest", {
      description: "The import to reopen and the actor, activity and fact recorded with it."
    })
  )
) {}

class RemoveRequest extends S.Opaque<RemoveRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: S.String,
    activity: S.String,
    fact: S.fromJsonString(ActivityFact),
    at: D1Instant,
    operator: S.OptionFromNullOr(S.String)
  }).pipe(
    $I.annotate("RemoveRequest", {
      description: "The import to remove and the actor, activity and fact recorded with it."
    })
  )
) {}

class CommitScope extends S.Opaque<CommitScope, { readonly brand: unique symbol }>()(
  S.Struct({ ...Acting.fields, id: S.String, batch: S.String, expected: S.Int, at: D1Instant }).pipe(
    $I.annotate("CommitScope", {
      description: "The import, the revision it is confirmed at and the confirm's own id, with the actor and time."
    })
  )
) {}

class TakeBackScope extends S.Opaque<TakeBackScope, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: S.String,
    takeBack: S.String,
    confirms: IdList,
    at: D1Instant,
    late: S.BooleanFromBit
  }).pipe(
    $I.annotate("TakeBackScope", { description: "The import and confirms to take back, with the actor and time." })
  )
) {}

// What every part of the store in `internal/` is handed: the schemas above and
// what cuts a list into pieces.
const shared = {
  RowsJson,
  DecisionJson,
  ChoicesJson,
  MovesJson,
  TakenBackJson,
  ItemRead,
  CreatedRead,
  Scope,
  Ids,
  Count,
  DecisionEntry,
  ChangeInsert,
  textPieces,
  itemReadPieces,
  createdReadPieces,
  itemPieces,
  outcomePieces,
  changePieces,
  decisionPieces,
  ChangeRow,
  BatchRow,
  now,
  UploadScope,
  ItemsGuard,
  ReopenRequest,
  RemoveRequest,
  CommitScope,
  TakeBackScope
}

/**
 * What a part of the store is handed: the shared schemas and the layer's clients.
 *
 * @category models
 */
export type ImportStoreKit = typeof shared & {
  readonly query: Effect.Success<typeof drizzleReads>
  readonly batch: D1Shape["batch"]
  readonly run: D1Shape["run"]
  readonly random: SecureRandom.SecureRandom["Service"]
}

/**
 * What every part of the store is handed, built from the layer's clients: the shared schemas, Drizzle's reads,
 * D1's batch and run, and randomness. A part that writes with Drizzle resolves its statements from the `Drizzle` in
 * context. `ImportStoreD1` builds its parts on it, and so does an adapter that
 * reads with the same statements (`TakeBackPreviewStoreD1`), so a statement is defined once.
 *
 * @category programs
 */
export const importStoreKit: Effect.Effect<ImportStoreKit, never, D1 | Drizzle | SecureRandom.SecureRandom> =
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const d1 = yield* D1
    const { batch, run } = d1
    const random = yield* SecureRandom.SecureRandom
    return { ...shared, query, batch, run, random }
  })
