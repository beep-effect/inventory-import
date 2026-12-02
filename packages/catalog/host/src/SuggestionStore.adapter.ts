/**
 * Where an import's suggestions are stored: the `importSuggestion` table, read and written through the two mappers
 * of the contract, so the stored rows keep their shape. The one thing a reader must not break: each write
 * shares a batch with its audit line.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import { identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"

import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import {
  suggestionFromStored,
  suggestionToStored
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { SuggestionKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionKind.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import type { SuggestionStoreShape } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { StoreSuggestions } from "@inventory/catalog-domain/Suggestion/values/StoreSuggestions.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { auditLine } from "./internal/auditLine.ts"
import { storageRefused } from "./internal/storage.ts"
import { wholeSuggestion } from "./internal/suggestionRows.ts"

// A suggestion as its table's columns hold it; `SuggestionColumns` reads it and writes it.
const noRowId = "" as const
class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    id: SuggestionId,
    kind: SuggestionKind,
    rowId: S.Union([RowId, S.Literal("")]).pipe(
      S.decodeTo(RowId.pipe(S.toType, S.Option), {
        decode: SchemaGetter.transform((id) => (Str.isEmpty(id) ? O.none() : O.some(id))),
        encode: SchemaGetter.transform(O.match({ onNone: () => noRowId, onSome: identity }))
      })
    ),
    rowNumber: S.OptionFromNullOr(S.Int),
    field: Field,
    from: S.String,
    to: S.String,
    column: S.OptionFromNullOr(S.Int),
    by: SuggestionByKind,
    model: S.OptionFromNullOr(S.String),
    confidence: Suggestion.cases.column.fields.confidence,
    basis: S.String
  }).annotate({ description: "A suggestion as its table holds it: the row id is empty, not null, for a column" })
) {}

// A suggestion through its table's columns, by the contract's two mappers: a row that says no whole suggestion (a
// column one with no position, a row's with no row) is no suggestion, and the read below never selects one.
const SuggestionColumns = Stored.pipe(
  S.decodeTo(
    S.toType(Suggestion),
    SchemaTransformation.transformEffect({
      decode: (row) =>
        Effect.fromOption(suggestionFromStored(row)).pipe(
          Effect.mapError(
            () => new SchemaIssue.InvalidValue({ message: "The stored row says no whole suggestion" }, O.some(row))
          )
        ),
      encode: (suggestion) => Effect.succeed(Stored.make(suggestionToStored(suggestion)))
    })
  ),
  S.annotate({
    identifier: "SuggestionColumns",
    description: "A suggestion as the columns of importSuggestion hold it"
  })
)

/** `SuggestionStore` on D1. */
export const SuggestionStoreD1 = Layer.effect(
  SuggestionStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const { batch } = yield* D1
    const line = auditLine(sql)

    // Each row read on its own (`suggestionFromStored`): one that says no whole suggestion is left out, never the list.
    const findAll = SqlSchema.findAll({
      Request: S.Struct({ org: OrganizationId, id: S.String }),
      Result: Stored,
      execute: (r) => sql`SELECT id,
                                 kind,
                                 rowId,
                                 rowNumber,
                                 field,
                                 fromValue   AS "from",
                                 toValue     AS "to",
                                 columnIndex AS "column",
                                 madeBy      AS "by",
                                 model,
                                 confidence,
                                 basis
                          FROM importSuggestion
                          WHERE organizationId = ${r.org}
                            AND importId = ${r.id}
                            AND ${wholeSuggestion(sql)}
                          ORDER BY createdAt, id`
    })

    // Written only while the import is open, and only where the row and field have no suggestion yet.
    const insert = D1.statement({
      Request: S.Struct({
        org: OrganizationId,
        importId: S.String,
        actor: MemberId,
        at: D1Instant,
        row: SuggestionColumns
      }),
      Result: S.Array(S.Struct({ id: S.String })),
      execute: (r) => sql`INSERT INTO importSuggestion (id, organizationId, importId, kind, rowId, rowNumber, field,
                                                        fromValue, toValue, columnIndex, madeBy, model, confidence,
                                                        basis, askedById, createdAt)
                          SELECT ${r.row.id},
                                 ${r.org},
                                 ${r.importId},
                                 ${r.row.kind},
                                 ${r.row.rowId},
                                 ${r.row.rowNumber},
                                 ${r.row.field},
                                 ${r.row.from},
                                 ${r.row.to},
                                 ${r.row.column},
                                 ${r.row.by},
                                 ${r.row.model},
                                 ${r.row.confidence},
                                 ${r.row.basis},
                                 ${r.actor},
                                 ${r.at} WHERE EXISTS (SELECT 1 FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.importId}
                              AND status = 'open')
                          ON CONFLICT (organizationId, importId, rowId, field) DO NOTHING RETURNING id`
    })

    const list: SuggestionStoreShape["list"] = dual(
      2,
      Effect.fn("Suggestions.list")(
        function* (
          self: ImportId,
          organizationId: OrganizationId
        ): Effect.fn.Return<ReadonlyArray<Suggestion>, S.SchemaError | SqlError.SqlError> {
          const rows = yield* findAll({ org: organizationId, id: self })
          return A.getSomes(A.map(rows, suggestionFromStored))
        },
        storageRefused({ step: "Suggestions.list", during: "read" })
      )
    )

    const store: SuggestionStoreShape["store"] = Effect.fn("Suggestions.store")(
      function* (write: StoreSuggestions): Effect.fn.Return<ReadonlyArray<Suggestion>, D1Error> {
        const audit = write.audit
        // One batch: the audit line and every suggestion land together or not at all.
        const answers = yield* batch([
          line(audit),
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
      storageRefused({ step: "Suggestions.store", during: "write" })
    )

    return SuggestionStore.of({
      list,
      store
    })
  })
)
