/**
 * Knowledge stores no organization column on its markers. Match the complete WorkItem stream prefix,
 * including its last slash, so underscores and similar organization names stay literal.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { eq, sql } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"

import { knowledgeProjectionMarker } from "./KnowledgeProjectionMarker.table.ts"
import { knowledgeProposalRow } from "./KnowledgeProposalRow.table.ts"
import { knowledgeRow } from "./KnowledgeRow.table.ts"

const removeRows = (table: typeof knowledgeProposalRow | typeof knowledgeRow) =>
  Drizzle.statement({
    Request: OrganizationId,
    Result: NoRows,
    build: ({ db, request }) => db.delete(table).where(eq(table.organizationId, request))
  })

/**
 * Include the markers even if a previous withdrawal removed its row.
 *
 * @category constructors
 */
export const knowledgeDeparture = Effect.all(
  [
    Drizzle.statement({
      Request: OrganizationId,
      Result: NoRows,
      build: ({ db, request }) =>
        db
          .delete(knowledgeProjectionMarker)
          .where(eq(sql<number>`instr(${knowledgeProjectionMarker.stream}, ${`WorkItem/${request}/`})`, 1))
    }),
    removeRows(knowledgeProposalRow),
    removeRows(knowledgeRow)
  ],
  { concurrency: 1 }
)
