/**
 * Where an import's suggestions are stored: the `importSuggestion` table, read and written through the two mappers
 * of the contract, so the stored rows keep their shape. The one thing a reader must not break: each write
 * shares a batch with its audit line.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, asc, eq, sql } from "drizzle-orm"

import { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import {
  suggestionFromStored,
  suggestionToStored
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { SuggestionStoreShape } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { StoreSuggestions } from "@inventory/catalog-domain/Suggestion/values/StoreSuggestions.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importDraft } from "./ImportDraft.table.ts"
import { importSuggestion } from "./ImportSuggestion.table.ts"
import { suggestionAuditLine } from "./internal/auditLine.ts"
import { $I } from "./internal/identity.ts"
import { decodeStoredRows, storageRefused } from "./internal/storage.ts"
import { suggestionRows } from "./internal/storedSuggestion.ts"
import { wholeSuggestionWhere } from "./internal/suggestionRows.ts"

// A suggestion through its table's columns, by the contract's two mappers: a row that says no whole suggestion (a
// column one with no position, a row's with no row) is no suggestion, and the read below never selects one.
const SuggestionColumns = suggestionRows.selected.pipe(
  S.decodeTo(
    S.toType(Suggestion),
    SchemaTransformation.transformEffect({
      decode: (row) =>
        Effect.fromOption(suggestionFromStored(row)).pipe(
          Effect.mapError(
            () => new SchemaIssue.InvalidValue({ message: "The stored row says no whole suggestion" }, O.some(row))
          )
        ),
      encode: (suggestion) => Effect.succeed({ ...suggestionToStored(suggestion), basisFormat: "Case" as const })
    })
  ),
  $I.annotate("SuggestionColumns", {
    description: "A suggestion as the columns of importSuggestion hold it"
  })
)

/**
 * `SuggestionStore` on D1.
 *
 * @category layers
 */
export const SuggestionStoreD1 = Layer.effect(
  SuggestionStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const { batch } = yield* D1
    const line = yield* suggestionAuditLine

    // Each row read on its own (`suggestionFromStored`): one that says no whole suggestion is left out, never the list.
    const findAll = SqlSchema.findAll({
      Request: S.Struct({ org: OrganizationId, id: S.String }),
      Result: S.Unknown,
      execute: (r) =>
        query((db) =>
          db
            .select({
              id: importSuggestion.id,
              kind: importSuggestion.kind,
              rowId: importSuggestion.rowId,
              rowNumber: importSuggestion.rowNumber,
              field: importSuggestion.field,
              from: importSuggestion.fromValue,
              to: importSuggestion.toValue,
              column: importSuggestion.columnIndex,
              by: importSuggestion.madeBy,
              model: importSuggestion.model,
              confidence: importSuggestion.confidence,
              score: importSuggestion.score,
              basis: importSuggestion.basis,
              basisFormat: importSuggestion.basisFormat
            })
            .from(importSuggestion)
            .where(
              and(eq(importSuggestion.organizationId, r.org), eq(importSuggestion.importId, r.id), wholeSuggestionWhere)
            )
            .orderBy(asc(importSuggestion.createdAt), asc(importSuggestion.id))
        )
    })
    const decodeSuggestions = decodeStoredRows({ row: suggestionRows.selected, step: "Suggestions.list" })

    // Written only while the import is open, and only where the row and field have no suggestion yet.
    // The import's own open draft is the one row selected (organizationId and id are its key), so the values are
    // written only while it is open, as the raw `WHERE EXISTS` wrote them.
    const insert = yield* Drizzle.statement({
      Request: S.Struct({
        org: OrganizationId,
        importId: S.String,
        actor: MemberId,
        at: D1Instant,
        row: SuggestionColumns
      }),
      Result: S.Array(S.Struct({ id: S.String })),
      build: ({ request: r, db }) =>
        db
          .insert(importSuggestion)
          .select(
            db
              .select({
                id: sql`${r.row.id}`.as("id"),
                organizationId: sql`${r.org}`.as("organizationId"),
                importId: sql`${r.importId}`.as("importId"),
                kind: sql`${r.row.kind}`.as("kind"),
                rowId: sql`${r.row.rowId}`.as("rowId"),
                rowNumber: sql`${r.row.rowNumber}`.as("rowNumber"),
                field: sql`${r.row.field}`.as("field"),
                fromValue: sql`${r.row.from}`.as("fromValue"),
                toValue: sql`${r.row.to}`.as("toValue"),
                columnIndex: sql`${r.row.column}`.as("columnIndex"),
                madeBy: sql`${r.row.by}`.as("madeBy"),
                model: sql`${r.row.model}`.as("model"),
                confidence: sql`${r.row.confidence}`.as("confidence"),
                basis: sql`${r.row.basis}`.as("basis"),
                basisFormat: sql`'Case'`.as("basisFormat"),
                askedById: sql`${r.actor}`.as("askedById"),
                createdAt: sql`${r.at}`.as("createdAt"),
                score: sql`${r.row.score}`.as("score")
              })
              .from(importDraft)
              .where(
                and(
                  eq(importDraft.organizationId, r.org),
                  eq(importDraft.id, r.importId),
                  eq(importDraft.draftStanding, "Open")
                )
              )
          )
          .onConflictDoNothing({
            target: [
              importSuggestion.organizationId,
              importSuggestion.importId,
              importSuggestion.rowId,
              importSuggestion.field
            ]
          })
          .returning({ id: importSuggestion.id })
    })

    const list: SuggestionStoreShape["list"] = dual(
      2,
      Effect.fn("Suggestions.list")(
        function* (
          self: ImportId,
          organizationId: OrganizationId
        ): Effect.fn.Return<ReadonlyArray<Suggestion>, S.SchemaError | D1Error | StorageUnavailable> {
          const rows = yield* decodeSuggestions(findAll({ org: organizationId, id: self }))
          return A.filterMap(rows, Filter.fromPredicateOption(suggestionFromStored))
        },
        storageRefused({ step: "Suggestions.list", during: "Read" })
      )
    )

    const store: SuggestionStoreShape["store"] = Effect.fn("Suggestions.store")(
      function* (write: StoreSuggestions): Effect.fn.Return<ReadonlyArray<Suggestion>, D1Error> {
        const audit = write.audit
        // One batch: the audit line and every suggestion land together or not at all.
        const answers = yield* batch([
          line({ line: audit, fact: write.fact }),
          ...A.map(write.suggestions, (suggestion) =>
            insert({
              org: audit.organizationId,
              importId: write.draft,
              actor: audit.actorId,
              at: audit.createdAt,
              row: suggestion
            })
          )
        ])
        // Only the rows this batch wrote: one another request stored first is not counted as made here.
        const written = HashSet.fromIterable(
          A.flatMap(A.drop(answers, 1), (rowsBack) => A.map(rowsBack, (row) => row.id))
        )
        return A.filter(write.suggestions, (suggestion) => HashSet.has(written, suggestion.id))
      },
      storageRefused({ step: "Suggestions.store", during: "Write" })
    )

    return SuggestionStore.of({
      list,
      store
    })
  })
).pipe(Layer.provide(Drizzle.layer))
