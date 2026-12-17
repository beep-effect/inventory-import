/**
 * The stored columns and constraints of `knowledgeRow`: the rows the knowledge model's projections keep in D1, one for
 * each projection and work item, each under the organization owning the item. A row is only ever written with the
 * number of the last event it applied, so a write that read an older row cannot land over a newer one; its key starts
 * with the organization, so every read names one.
 *
 * @packageDocumentation
 */

import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { knowledgeChecks } from "./internal/knowledgeChecks.ts"

/**
 * One projection's row of one work item, the organization owning the item, and the last event of the item's stream it
 * applied.
 *
 * **Details**
 *
 * `VersionRows` keeps an item's publication history here and `ProposalRows` the head of its review (its proposals are
 * each a `knowledgeProposalRow`), each under its own `projection`, keyed by the item's organization and event stream.
 * `state` is the row the projection folds, as JSON. The rows are a read model: the work item's own instance is the
 * store of record, and the rows can be rebuilt from it.
 *
 * @category models
 */
export const knowledgeRow = sqliteTable(
  "knowledgeRow",
  {
    organizationId: text("organizationId").notNull(),
    projection: text("projection").notNull(),
    stream: text("stream").notNull(),
    seq: integer("seq").notNull(),
    state: text("state").notNull()
  },
  (t) => [
    ...knowledgeChecks({ table: "knowledgeRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.projection, t.stream] })
  ]
)
