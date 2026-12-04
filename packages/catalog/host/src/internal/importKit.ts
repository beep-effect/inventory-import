/**
 * What every part of the import store is handed: the row schemas its statements share, what cuts a long list into
 * pieces, and the layer's clients (SQL, D1's batch and run, randomness). `ImportStoreD1` builds its parts on it, and so
 * does an adapter that reads with the same statements (`TakeBackPreviewStoreD1`), so a statement is defined once.
 *
 * The one thing not to break: each schema here is the shape a statement binds or reads; a change to one changes the
 * SQL parameters of every part that reads it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"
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
import { Acting, ItemInsert, OutcomeInsert } from "./importRows.ts"
import { jsonPieces, piece } from "./pieces.ts"

const RowsJson = StagedRow.pipe(S.Array, S.fromJsonString)
const DecisionJson = S.fromJsonString(RowDecision)
const ChoicesJson = MappingChoice.pipe(S.Array, S.fromJsonString)
// One stored item a question to the review read, at its revision.
class ItemRead extends S.Opaque<ItemRead, { readonly brand: unique symbol }>()(
  S.Struct({ id: ItemId, revision: S.Int })
) {}
// One of the import's created rows a question to the review read, by row and part.
class CreatedRead extends S.Opaque<CreatedRead, { readonly brand: unique symbol }>()(
  S.Struct({ rowNumber: S.Int, part: S.Int })
) {}
const IdList = S.String.pipe(S.Array, S.fromJsonString).annotate({
  description: "Ids or keys bound as one JSON parameter and read with json_each"
})

/** The organization and id a statement uses to find one import. */
export class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, id: S.String }).annotate({
    description: "One row of one organization, by id"
  })
) {}
/** The SQL parameters bound by the import scope. */
export declare namespace Scope {
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly id: string
  }
}
const Ids = S.Array(S.Struct({ id: S.String })).annotate({ description: "The ids a write returned" })
const Count = S.Array(S.Struct({ n: S.Int })).annotate({ description: "One COUNT(*)" })

// One decision as it travels to SQL: the row it is for, and the decision as the JSON `importDecision` stores.
class DecisionEntry extends S.Opaque<DecisionEntry, { readonly brand: unique symbol }>()(
  S.Struct({ rowId: S.String, json: DecisionJson })
) {}

export const ListName = LiteralKit(["Sets", "Clears", "Keys", "Items", "Created", "Suggestions"]).pipe(
  S.annotate({
    identifier: "@beep/inventory/catalog/host/internal/importLists/ListName",
    description: "Which list of values a save, match or confirm stages for its batch"
  })
)
export type ListName = typeof ListName.Type
export declare namespace ListName {
  export type Encoded = "Sets" | "Clears" | "Keys" | "Items" | "Created" | "Suggestions"
}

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
const decisionPieces = (set: Readonly<Record<string, RowDecision>>) =>
  decisionEntryPieces(A.map(R.toEntries(set), ([rowId, json]) => DecisionEntry.make({ rowId, json })))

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
          ? O.some(S.is(ChangeHowWords)(row.how) ? row.how : changeHowWords[row.how])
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
  confirmedByName: S.String,
  confirmedAt: Instant,
  created: S.Int,
  updated: S.Int,
  already: S.Int,
  notImported: S.Int,
  takeBackId: S.OptionFromNullOr(S.String),
  removed: S.Int,
  restored: S.Int,
  kept: S.Int
}
/** The stored columns selected for confirm history. */
export const batchReadFields = {
  ...batchColumns,
  takenBackByName: S.OptionFromNullOr(S.String),
  takenBackAt: S.OptionFromNullOr(Instant)
}
class BatchRow extends S.Opaque<BatchRow, { readonly brand: unique symbol }>()(
  S.Struct(batchReadFields).pipe(
    S.decodeTo(
      S.toType(
        S.Struct({
          ...batchColumns,
          attribution: S.Option(S.Struct({ by: S.String, at: Instant })),
          confirmed: ImportEvent.cases.Confirmed
        })
      ),
      {
        decode: SchemaGetter.transform(({ takenBackByName, takenBackAt, ...row }) => ({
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
            notImported: row.notImported
          })
        })),
        encode: SchemaGetter.forbiddenEncoding
      }
    ),
    S.annotate({
      description: "One confirm of an import, its event in the history, and its take-back when there was one"
    })
  )
) {}

const now = DateTime.now

class UploadScope extends S.Opaque<UploadScope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, actor: MemberId, id: S.String })
) {}

// What a judgement of the decisions read (a match's, a save's, a confirm's), counted; the keys it looked up, the
// items it found (each with its revision), the import's created rows and its suggestions are the write's lists.
// `asked` 0 when the file's review was not asked: nothing was read, nothing is checked, no list is put.
export class ItemsGuard extends S.Opaque<ItemsGuard, { readonly brand: unique symbol }>()(
  S.Struct({
    write: S.String,
    asked: S.BooleanFromBit,
    found: S.Int,
    createdCount: S.Int,
    suggestionCount: S.Int
  })
) {}
/** `ItemsGuard` as a statement binds it. */
export declare namespace ItemsGuard {
  export interface Encoded {
    readonly write: string
    readonly asked: 0 | 1
    readonly found: number
    readonly createdCount: number
    readonly suggestionCount: number
  }
}

// One save: the rows it sets and clears are its lists.
class SaveWrite extends S.Opaque<SaveWrite, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, id: S.String, choices: S.String, ...ItemsGuard.fields })
) {}

class ReopenRequest extends S.Opaque<ReopenRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: S.String,
    activity: S.String,
    fact: S.fromJsonString(ActivityFact),
    at: D1Instant
  })
) {}

class RemoveRequest extends S.Opaque<RemoveRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: S.String,
    activity: S.String,
    fact: S.fromJsonString(ActivityFact),
    at: D1Instant
  })
) {}

class MatchRequest extends S.Opaque<MatchRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: S.String,
    revision: S.Int,
    before: S.String,
    activity: S.String,
    fact: S.fromJsonString(ActivityFact),
    at: D1Instant
  })
) {}

class CommitScope extends S.Opaque<CommitScope, { readonly brand: unique symbol }>()(
  S.Struct({ ...Acting.fields, id: S.String, batch: S.String, at: D1Instant })
) {}

class TakeBackScope extends S.Opaque<TakeBackScope, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: S.String,
    takeBack: S.String,
    confirms: IdList,
    at: D1Instant
  })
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
  SaveWrite,
  ReopenRequest,
  RemoveRequest,
  MatchRequest,
  CommitScope,
  TakeBackScope
}

/** What a part of the store is handed: the shared schemas and the layer's clients. */
export type ImportStoreKit = typeof shared & {
  readonly sql: SqlClient.SqlClient
  readonly batch: D1Shape["batch"]
  readonly run: D1Shape["run"]
  readonly random: SecureRandom.SecureRandom["Service"]
}

/**
 * What every part of the store is handed, built from the layer's clients: the shared schemas, SQL, D1's batch and run,
 * and randomness. `ImportStoreD1` builds its parts on it, and so does an adapter that reads with the same statements
 * (`TakeBackPreviewStoreD1`), so a statement is defined once.
 */
export const importStoreKit: Effect.Effect<
  ImportStoreKit,
  never,
  SqlClient.SqlClient | D1 | SecureRandom.SecureRandom
> = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const d1 = yield* D1
  const { batch, run } = d1
  const random = yield* SecureRandom.SecureRandom
  return { ...shared, sql, batch, run, random }
})
