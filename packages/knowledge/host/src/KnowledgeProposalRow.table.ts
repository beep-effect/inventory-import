/**
 * The stored columns and constraints of `knowledgeProposalRow`: one row for each proposal of a work item, beside the
 * item's `ProposalRows` head in `knowledgeRow`, so no one row grows with the number of proposals an item has. A
 * proposal row is only written in the batch that moves its item's head row, so the head's guard covers it.
 *
 * @packageDocumentation
 */

import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { knowledgeChecks } from "./internal/knowledgeChecks.ts"

/**
 * One proposal of one work item and the ruling that settled it, if any, under the organization owning the item.
 *
 * **Details**
 *
 * `ProposalRows` keeps a work item's review as a head row in `knowledgeRow` (its organization, head revision and
 * withdrawal) and here one row for each proposal, keyed by the item's organization and event stream and the
 * proposal's id. `state` is the proposal's review row, as JSON. The head row carries the number of the last event
 * applied; these rows carry none, and change only in a batch that moves the head.
 *
 * @category models
 */
export const knowledgeProposalRow = sqliteTable(
  "knowledgeProposalRow",
  {
    organizationId: text("organizationId").notNull(),
    stream: text("stream").notNull(),
    proposalId: text("proposalId").notNull(),
    state: text("state").notNull()
  },
  (t) => [
    ...knowledgeChecks({ table: "knowledgeProposalRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.stream, t.proposalId] })
  ]
)
