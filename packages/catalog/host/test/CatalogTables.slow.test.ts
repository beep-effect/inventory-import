/**
 * Catalog's table declarations against migrated D1, followed by a write and a read
 * of one complete row per table in foreign-key order.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { eq } from "drizzle-orm"
import type { SQLiteTable } from "drizzle-orm/sqlite-core"
import { getTableConfig } from "drizzle-orm/sqlite-core"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Test } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"
import { declaredShape } from "@beep/d1/DrizzleShape"

import { ExpiringConfirmPlan } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { SavedDecisionRow } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { StoredOutcome } from "@inventory/catalog-host/ImportBatchStoreD1"

import { catalogRows } from "../src/internal/catalogRows.ts"
import { JournalEntry } from "../src/internal/draftJournal.ts"
import { heldItemRows } from "../src/internal/heldItemRows.ts"
import { importStoreKit } from "../src/internal/importKit.ts"
import { OutcomeRow } from "../src/internal/importRows.ts"
import { ItemRow } from "../src/internal/itemRow.ts"
import { suggestionRows } from "../src/internal/storedSuggestion.ts"
import { catalogFixtures as rows, catalogTables as tables } from "./support/catalogTables.ts"
import { databaseServices } from "./support/database.ts"

const roundTripWith = (project: (row: Record<string, unknown>) => unknown) =>
  Effect.fnUntraced(function* <Row extends S.Top>(trip: {
    readonly table: SQLiteTable
    readonly row: Record<string, string | number | null>
    readonly schema: Row
  }): Effect.fn.Return<void, D1Error | S.SchemaError, D1 | Drizzle | Row["DecodingServices"]> {
    const d1 = yield* D1
    const insert = yield* Drizzle.statement({
      Request: S.Record(S.String, S.Union([S.String, S.Int, S.Null])),
      Result: NoRows,
      build: ({ db, request }) => db.insert(trip.table).values(request)
    })
    yield* d1.run(insert(trip.row))
    const back = yield* Drizzle.query((db) => db.select().from(trip.table))
    const name = getTableConfig(trip.table).name
    expect(
      back,
      `${name}: for an intended new column, add its key and expected stored value to catalogFixtures.${name} in packages/catalog/host/test/support/catalogTables.ts.`
    ).toEqual([trip.row])
    const decode = S.decodeUnknownEffect(S.Array(trip.schema))
    const actual = yield* decode(A.map(back, project))
    const expected = yield* decode([project(trip.row)])
    expect(actual, name).toEqual(expected)
  })

const roundTrip = roundTripWith(identity)

/** The open draft has no confirmation stamp. Its store aliases three JSON columns on read. */
const roundTripOpenDraft = roundTripWith((row) => {
  expect(row.importedAt).toBeNull()
  return { ...row, head: row.headJson, moves: row.movesJson, takenBack: row.takenBackJson, confirmed: null }
})

/** Whether a confirm was finished late is no column: the read of the history computes it from the Activity lines. */
const roundTripBatch = roundTripWith((row) => ({ ...row, confirmedLate: 0 }))

layer(databaseServices, { timeout: "60 seconds" })("catalog tables on migrated D1", (it) => {
  it.effect(
    "accounts for every migrated application table and the deferred plan-piece reference",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const all = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ name: S.String }),
        execute: () =>
          sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' ORDER BY name`
      })(undefined)
      const other = [
        "user",
        "session",
        "account",
        // Passkeys belong to accounts. An invitation predates the workspace it founds.
        "passkey",
        "demoInvitation",
        "demoReturn", // Access keeps account sign-in after a demo workspace closes.
        "verification",
        "invitation",
        "rateLimit",
        "organization",
        "organizationDeparture", // Access holds the operator's confirmation and lease.
        "organizationRecord", // Access records the owner of each model instance.
        "organizationWriter", // Access tracks in-flight writes before closing admission.
        "member",
        "activity",
        "operatorActivity",
        "accessProjectionMarker",
        "knowledgeProjectionMarker",
        "knowledgeProposalRow",
        "knowledgeRow",
        "team",
        "teamMember",
        "organizationRole",
        "jwks",
        "oauthClient",
        "oauthResource",
        "oauthClientResource",
        "oauthRefreshToken",
        "oauthAccessToken",
        "oauthConsent",
        "oauthClientAssertion",
        "apikey",
        "deviceCode",
        "subscription",
        "itemSearch",
        "itemSearch_config",
        "itemSearch_content",
        "itemSearch_data",
        "itemSearch_docsize",
        "itemSearch_idx",
        "itemRowSearch",
        "itemRowSearch_config",
        "itemRowSearch_content",
        "itemRowSearch_data",
        "itemRowSearch_docsize",
        "itemRowSearch_idx"
      ]
      expect(A.map(all, (row) => row.name)).toEqual(A.sort([...R.keys(tables), ...other], Str.Order))
      const ddl = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ sql: S.String }),
        execute: () => sql`SELECT sql FROM sqlite_master WHERE name = 'confirmPlanPiece'`
      })(undefined)
      expect(A.map(ddl, (row) => row.sql)).toEqual([
        expect.stringMatching(
          /REFERENCES confirmPlan \(organizationId, commandId\)\s+ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED/u
        )
      ])
    })
  )
  it.effect(
    "matches every stored table and its named check conditions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | S.SchemaError, SqlClient.SqlClient> {
      for (const table of R.values(tables)) {
        const declared = yield* declaredShape(table)
        const stored = yield* D1Test.storedShape(declared.table)
        expect(
          Struct.assign(declared, { checks: A.map(declared.checks, (c) => c.sql) }),
          `${declared.table}: match the declaration to the migrated table. For ALTER TABLE ADD, put the new column last in the declaration.`
        ).toEqual(
          Struct.assign(stored, {
            checks: A.map(stored.checks, (c) => c.sql)
          })
        )
        expect(A.sort(A.getSomes(A.map(stored.checks, (c) => c.name)), Str.Order), declared.table).toEqual(
          A.sort(A.getSomes(A.map(declared.checks, (c) => c.name)), Str.Order)
        )
      }
    })
  )
  it.effect(
    "writes and reads one complete related row of every table",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError,
      D1 | Drizzle | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const kit = yield* importStoreKit
      yield* roundTrip({ table: tables.importUpload, row: rows.importUpload, schema: Upload })
      yield* roundTrip({
        table: tables.importUploadChunk,
        row: rows.importUploadChunk,
        schema: catalogRows.importUploadChunk
      })
      yield* roundTripOpenDraft({ table: tables.importDraft, row: rows.importDraft, schema: Draft })
      yield* roundTrip({ table: tables.importChunk, row: rows.importChunk, schema: catalogRows.importChunk })
      yield* roundTrip({
        table: tables.importDecision,
        row: rows.importDecision,
        schema: S.Struct({
          ...SavedDecisionRow.fields,
          decision: kit.DecisionJson,
          lastSavedBy: S.OptionFromNullOr(S.String)
        }).pipe(
          S.encodeKeys({
            decision: "decisionJson",
            author: "decidedByName",
            authorId: "decidedById",
            savedAt: "savedRevision",
            lastSavedBy: "lastSavedById",
            lastSavedOn: "lastSavedRevision"
          })
        )
      })
      yield* roundTrip({
        table: tables.importSuggestion,
        row: rows.importSuggestion,
        schema: suggestionRows.stored
      })
      yield* roundTripBatch({ table: tables.importBatch, row: rows.importBatch, schema: kit.BatchRow })
      yield* roundTrip({ table: tables.importOutcome, row: rows.importOutcome, schema: OutcomeRow })
      yield* roundTrip({ table: tables.importChange, row: rows.importChange, schema: catalogRows.importChange })
      yield* roundTrip({
        table: tables.importWriteList,
        row: rows.importWriteList,
        schema: catalogRows.importWriteList
      })
      yield* roundTrip({ table: tables.item, row: rows.item, schema: ItemRow })
      yield* roundTrip({ table: tables.importReplaced, row: rows.importReplaced, schema: catalogRows.importReplaced })
      yield* roundTrip({
        table: tables.projectionMarker,
        row: rows.projectionMarker,
        schema: catalogRows.projectionMarker
      })
      yield* roundTrip({ table: tables.importDraftFact, row: rows.importDraftFact, schema: JournalEntry })
      yield* roundTrip({
        table: tables.importDecisionHistory,
        row: rows.importDecisionHistory,
        schema: catalogRows.importDecisionHistory
      })
      yield* roundTrip({
        table: tables.importDraftTakenBack,
        row: rows.importDraftTakenBack,
        schema: catalogRows.importDraftTakenBack
      })
      yield* roundTrip({ table: tables.itemRow, row: rows.itemRow, schema: heldItemRows.created })
      yield* roundTrip({ table: tables.itemRowCopy, row: rows.itemRowCopy, schema: heldItemRows.copy })
      yield* roundTrip({ table: tables.confirmPlan, row: rows.confirmPlan, schema: ExpiringConfirmPlan })
      yield* roundTrip({
        table: tables.confirmPlanPiece,
        row: rows.confirmPlanPiece,
        schema: catalogRows.confirmPlanPiece
      })
      yield* roundTrip({ table: tables.importFileRow, row: rows.importFileRow, schema: catalogRows.importFileRow })
      yield* roundTrip({ table: tables.importBatchRow, row: rows.importBatchRow, schema: catalogRows.importBatchRow })
      yield* roundTrip({ table: tables.importOutcomeRow, row: rows.importOutcomeRow, schema: StoredOutcome })
      yield* roundTrip({
        table: tables.importChangeRow,
        row: rows.importChangeRow,
        schema: catalogRows.importChangeRow
      })
      yield* roundTrip({ table: tables.importLineRow, row: rows.importLineRow, schema: catalogRows.importLineRow })
      yield* roundTrip({ table: tables.teamChannel, row: rows.teamChannel, schema: catalogRows.teamChannel })
    })
  )
})

layer(databaseServices, { timeout: "60 seconds" })("plan-piece foreign key", (it) => {
  it.effect(
    "commits a plan piece before its header in one batch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | S.SchemaError, D1 | Drizzle> {
      const d1 = yield* D1
      const commandId = "830ce2ab-dacd-4481-a205-931048cf3d89"
      const header = { ...rows.confirmPlan, commandId }
      const piece = { ...rows.confirmPlanPiece, commandId }
      const insertPiece = yield* Drizzle.statement({
        Request: S.Void,
        Result: NoRows,
        build: ({ db }) => db.insert(tables.confirmPlanPiece).values(piece)
      })
      const insertHeader = yield* Drizzle.statement({
        Request: S.Void,
        Result: NoRows,
        build: ({ db }) => db.insert(tables.confirmPlan).values(header)
      })
      yield* d1.batch([insertPiece(undefined), insertHeader(undefined)])
      const storedPieces = yield* Drizzle.query((db) =>
        db.select().from(tables.confirmPlanPiece).where(eq(tables.confirmPlanPiece.commandId, commandId))
      )
      const storedHeaders = yield* Drizzle.query((db) =>
        db.select().from(tables.confirmPlan).where(eq(tables.confirmPlan.commandId, commandId))
      )
      expect(storedPieces).toEqual([piece])
      expect(storedHeaders).toEqual([header])
    })
  )
})
