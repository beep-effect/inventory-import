/**
 * The stored rows of the knowledge model's D1 tables, and the column checks each table derives from its row. A
 * column's check must stay what its row schema encodes, or a value the adapters write is refused.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import { columnChecks, encodedRules } from "@beep/d1/ViolationRules"

import { $I } from "./identity.ts"

/** A row of `knowledgeRow` under its stored names. */
class KnowledgeRowRow extends S.Opaque<KnowledgeRowRow, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.pipe(S.annotateKey({ description: "Organization owning the work item" })),
    projection: S.String.pipe(S.annotateKey({ description: "Projection whose row this is" })),
    stream: S.String.pipe(S.annotateKey({ description: "The work item's event stream" })),
    seq: S.Int.pipe(S.annotateKey({ description: "Number of the last event of the stream applied to the row" })),
    state: S.String.pipe(S.annotateKey({ description: "The projection's row, encoded as JSON" }))
  }).pipe($I.annotate("KnowledgeRowRow", { description: "The stored row of knowledgeRow" }))
) {}

/** A row of `knowledgeProposalRow` under its stored names. */
class KnowledgeProposalRowRow extends S.Opaque<KnowledgeProposalRowRow, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.pipe(S.annotateKey({ description: "Organization owning the work item" })),
    stream: S.String.pipe(S.annotateKey({ description: "The work item's event stream" })),
    proposalId: S.String.pipe(S.annotateKey({ description: "The proposal this row holds" })),
    state: S.String.pipe(S.annotateKey({ description: "The proposal's review row, encoded as JSON" }))
  }).pipe($I.annotate("KnowledgeProposalRowRow", { description: "The stored row of knowledgeProposalRow" }))
) {}

/** A row of `knowledgeProjectionMarker` under its stored names. */
class KnowledgeProjectionMarkerRow extends S.Opaque<KnowledgeProjectionMarkerRow, { readonly brand: unique symbol }>()(
  S.Struct({
    projection: S.String.pipe(S.annotateKey({ description: "Projection that applied the event" })),
    stream: S.String.pipe(S.annotateKey({ description: "Event stream holding the event applied" })),
    seq: S.Int.pipe(S.annotateKey({ description: "The event's number within its stream" }))
  }).pipe($I.annotate("KnowledgeProjectionMarkerRow", { description: "The stored row of knowledgeProjectionMarker" }))
) {}

const knowledgeRows = {
  knowledgeRow: KnowledgeRowRow,
  knowledgeProposalRow: KnowledgeProposalRowRow,
  knowledgeProjectionMarker: KnowledgeProjectionMarkerRow
}

/**
 * The checks of one knowledge table, one a column, each derived from the table's row schema.
 *
 * **Gotchas**
 *
 * A column with no field in its row fails when the table is declared, so a migration is never generated without it.
 *
 * @category constructors
 */
export const knowledgeChecks = ({
  table,
  columns
}: {
  readonly table: keyof typeof knowledgeRows
  readonly columns: R.ReadonlyRecord<string, AnySQLiteColumn>
}) =>
  columnChecks(A.map(encodedRules({ table, columns: R.values(columns), row: knowledgeRows[table] }), Result.getOrThrow))
