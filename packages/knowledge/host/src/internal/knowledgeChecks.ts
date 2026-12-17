/**
 * The stored rows of the knowledge model's D1 tables, and the column checks each table derives from its row. A
 * column's check must stay what its row schema encodes, or a value the adapters write is refused.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { checksForRow } from "@beep/d1/ViolationRules"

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

/**
 * Derive the column checks for stored projection rows from the stored row schema.
 *
 * @category constructors
 */
export const knowledgeRowChecks = checksForRow({ table: "knowledgeRow", row: KnowledgeRowRow })

/**
 * Derive the column checks for applied event markers from the stored row schema.
 *
 * @category constructors
 */
export const knowledgeProjectionMarkerChecks = checksForRow({
  table: "knowledgeProjectionMarker",
  row: KnowledgeProjectionMarkerRow
})

/**
 * Derive the column checks for stored proposal rows from the stored row schema.
 *
 * @category constructors
 */
export const knowledgeProposalRowChecks = checksForRow({ table: "knowledgeProposalRow", row: KnowledgeProposalRowRow })
