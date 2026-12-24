/**
 * Tenancy held by SQL itself, under the application's checks: every table of customer data has organizationId, its
 * tenant lookup indexes start with it, and it names its parent by (organizationId, id), so a row of one organization that points at
 * another organization's member, import, confirm or item is refused by the database, whatever a handler forgot.
 * Checked against the real migration with statements written by hand, the way a bug in a service would write them.
 * A new table joins the first test by itself: it reads the schema, not a list.
 *
 * @packageDocumentation
 */

import * as D1Client from "@effect/sql-d1/D1Client"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as SqlConnection from "effect/sql/SqlConnection"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { TestDatabase } from "./support/app.ts"

const at = "2026-11-17T00:00:00.000Z"

/** Runs a statement that must be refused, and says how the database refused it. */
const refused = <A, R>(statement: Effect.Effect<A, SqlError.SqlError, R>) =>
  statement.pipe(
    Effect.flip,
    Effect.map((error) => `${error.reason._tag}: ${String(error.reason.cause)}`)
  )

// Tables that are not one organization's data: the tenants themselves, Better Auth's own, the knowledge model's event
// markers (keyed by the event's stream, which names its organization, and read only inside the batch that writes the
// organization's row), and the search index's shadow tables (the index rows carry organizationId and are only ever
// queried with it).
const notTenantData = [
  "knowledgeProjectionMarker",
  "organization",
  "user",
  "session",
  "account",
  // Passkeys belong to accounts. An invitation predates the workspace it founds.
  "passkey",
  "demoInvitation",
  "demoReturn", // The account can sign in after its workspace is gone.
  "verification",
  "invitation",
  "rateLimit",
  "operatorActivity",
  "teamMember",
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
  "subscription"
]
// Better Auth looks up memberships and role names across organizations.
const crossTenantIndexes = ["member_userId_idx", "member_userId_createdAt_idx", "organizationRole_role_idx"]

/** The tables whose own primary key on `id` alone is Better Auth's. */
const pluginKeyed = ["member", "team", "organizationRole"]

/** Whether an index is Better Auth's primary key of its table, which starts with `id` rather than the tenant. */
const isPluginKey = ({ table, index }: { readonly table: string; readonly index: string }) =>
  A.contains(pluginKeyed, table) && Str.startsWith(`sqlite_autoindex_${table}_1`)(index)

layer(TestDatabase)("tenancy in the database", (it) => {
  it.effect(
    "every table of customer data has organizationId, and tenant lookups lead with it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError, D1Client.D1Client> {
      const sql = yield* D1Client.D1Client
      const tables = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ name: S.String }),
        execute: () => sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
          AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' AND name NOT LIKE 'itemSearch%'
          AND name NOT LIKE 'itemRowSearch%' ORDER BY name`
      })(undefined)
      const tenant = A.filter(tables, (table) => !A.contains(notTenantData, table.name))
      expect(A.map(tenant, (table) => table.name)).toEqual([
        "accessProjectionMarker",
        "activity",
        "confirmPlan",
        "confirmPlanPiece",
        "importBatch",
        "importBatchRow",
        "importChange",
        "importChangeRow",
        "importChunk",
        "importDecision",
        "importDecisionHistory",
        "importDraft",
        "importDraftFact",
        "importDraftTakenBack",
        "importFileRow",
        "importLineRow",
        "importOutcome",
        "importOutcomeRow",
        "importReplaced",
        "importSuggestion",
        "importUpload",
        "importUploadChunk",
        "importWriteList",
        "item",
        "itemRow",
        "itemRowCopy",
        "knowledgeProposalRow",
        "knowledgeRow",
        "member",
        "organizationDeparture", // The claim closes one organization.
        "organizationRecord", // A model address belongs to one organization.
        "organizationRole",
        "organizationWriter", // A writer holds admission for one organization.
        "projectionMarker",
        "team",
        "teamChannel"
      ])
      // A second organization must never be able to claim an existing model address.
      const ownership = yield* sql`SELECT name FROM pragma_index_info('organizationRecord_instance_uidx')
        WHERE EXISTS (SELECT 1 FROM pragma_index_list('organizationRecord')
          WHERE name = 'organizationRecord_instance_uidx' AND "unique" = 1 AND partial = 0) ORDER BY seqno`
      expect(ownership).toEqual([{ name: "aggregate" }, { name: "instance" }])
      for (const table of tenant) {
        const columns = yield* SqlSchema.findAll({
          Request: S.String,
          Result: S.Struct({ name: S.String }),
          execute: (name) => sql`SELECT name FROM pragma_table_info(${name})`
        })(table.name)
        expect([table.name, A.some(columns, (column) => column.name === "organizationId")]).toEqual([table.name, true])
        const indexes = yield* SqlSchema.findAll({
          Request: S.String,
          Result: S.Struct({ name: S.String }),
          execute: (name) => sql`SELECT name FROM pragma_index_list(${name})`
        })(table.name)
        for (const index of indexes) {
          if (A.contains(crossTenantIndexes, index.name)) continue
          const first = yield* SqlSchema.findAll({
            Request: S.String,
            Result: S.Struct({ name: S.NullOr(S.String) }),
            execute: (name) => sql`SELECT name FROM pragma_index_info(${name}) WHERE seqno = 0`
          })(index.name)
          // The ownership constraint above leads with the aggregate. All tenant lookups lead with the tenant.
          const leads = A.map(first, (column) => column.name)
          if (isPluginKey({ table: table.name, index: index.name })) continue
          const expected = index.name === "organizationRecord_instance_uidx" ? "aggregate" : "organizationId"
          expect([table.name, index.name, leads]).toEqual([table.name, index.name, [expected]])
        }
      }
    })
  )

  it.effect(
    "refuses a row that points at another organization's member, import, confirm or item",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | readonly SqlConnection.Row[],
      D1Client.D1Client
    > {
      const sql = yield* D1Client.D1Client
      // Example Works' own rows: an import by its admin, one confirm of it, and one item it created.
      yield* sql`INSERT INTO importDraft (id, organizationId, actorId, actorName, fileName, headJson, rowCount, status,
          createdAt)
        VALUES ('imp_p', 'org_prairie', 'mem_dana', 'Dana Whitfield', 'items.csv', '{}', 1, 'Imported', ${at})`
      yield* sql`INSERT INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName, confirmedAt)
        VALUES ('bat_p', 'org_prairie', 'imp_p', 'mem_dana', 'Dana Whitfield', ${at})`
      const item: {
        (org: string, by: string): (id: string) => Effect.Effect<ReadonlyArray<SqlConnection.Row>, SqlError.SqlError>
        (id: string, org: string, by: string): Effect.Effect<ReadonlyArray<SqlConnection.Row>, SqlError.SqlError>
      } = dual(
        3,
        (id: string, org: string, by: string): Effect.Effect<ReadonlyArray<SqlConnection.Row>, SqlError.SqlError> =>
          sql`INSERT INTO item (id, organizationId, sku, skuKey, name, category, uom, unitCost, importId, batchId,
            sourceRow, createdById, createdBy, createdAt)
          VALUES (${id}, ${org}, 'XXX-0001', 'XXX-0001', 'Bracket', 'Components', 'EA', '1.5', 'imp_p', 'bat_p', 2,
            ${by}, 'Someone', ${at})`
      )

      // Sample Supply writing as Example Works' admin, onto Example Works' import, or with Example Works' confirm: each one refused.
      const errors = [
        yield* refused(
          sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
            VALUES ('00000000-0000-4000-8000-0000000000aa', 'org_northline', 'mem_dana', 'Dana Whitfield', 'ImportedItems', '', ${at})`
        ),
        yield* refused(
          sql`INSERT INTO importDecision (organizationId, importId, rowId, decisionJson, decidedById, decidedByName,
              updatedAt)
            VALUES ('org_northline', 'imp_p', 'row-2', '{}', 'mem_tom', 'Tom Becker', ${at})`
        ),
        yield* refused(item("rec_n", "org_northline", "mem_tom")),
        yield* refused(
          sql`INSERT INTO importOutcome (organizationId, importId, rowNumber, sku, name, outcome, reason)
            VALUES ('org_northline', 'imp_p', 2, 'XXX-0001', 'Bracket', 'Created', '')`
        ),
        yield* refused(
          sql`INSERT INTO importChange (organizationId, importId, batchId, rowNumber, sku, field, fromValue, toValue,
              source, decidedBy, how, createdAt)
            VALUES ('org_northline', 'imp_p', 'bat_p', 2, 'XXX-0001', 'uom', 'ea', 'EA', 'Rule', 'Person',
              'AcceptedProposal', ${at})`
        )
      ]
      for (const error of errors) expect(error).toContain("FOREIGN KEY constraint failed")

      // The same rows inside one organization are accepted: the keys refuse the crossing, not the write. One SKU
      // per organization: a second item with the same SKU key is refused too.
      yield* item("rec_p", "org_prairie", "mem_dana")
      const twice = yield* refused(item("rec_p2", "org_prairie", "mem_dana"))
      expect(twice).toContain("UNIQUE constraint failed")
      const found = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ n: S.Int }),
        execute: () => sql`SELECT COUNT(*) AS n FROM item WHERE organizationId = 'org_northline'`
      })(undefined)
      expect(found).toEqual([{ n: 0 }])
      // The search index names each row's organization, and is queried with it.
      const indexed = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ n: S.Int }),
        execute: () => sql`SELECT COUNT(*) AS n FROM itemSearch
          WHERE itemSearch MATCH 'bracket' AND organizationId = 'org_northline'`
      })(undefined)
      expect(indexed).toEqual([{ n: 0 }])
    })
  )

  it.effect(
    "scopes every new projection table to the import's organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | ReadonlyArray<SqlConnection.Row>,
      Layer.Success<typeof TestDatabase>
    > {
      const sql = yield* D1Client.D1Client
      const id = "projection-tenancy"
      const prairie = "org_prairie"
      const northline = "org_northline"
      yield* sql`INSERT INTO importDraft (organizationId, id, actorId, actorName, fileName, headJson, rowCount, status,
          createdAt)
        VALUES (${prairie}, ${id}, 'mem_dana', 'Dana Whitfield', 'items.csv', '', 0, 'Open', ${at})`
      const fact = (org: string) => sql`INSERT INTO importDraftFact
        (organizationId, importId, kind, stream, seq, position, payload)
        VALUES (${org}, ${id}, 'Fact', ${id}, 1, 0, '{}')`
      const step = (org: string) => sql`INSERT INTO importDecisionHistory
        (organizationId, importId, position, memberId, changeNumber, latestChange, payload)
        VALUES (${org}, ${id}, 0, 'mem_dana', 1, 1, '{}')`
      const part = (org: string) => sql`INSERT INTO importDraftTakenBack (organizationId, importId, payload)
        VALUES (${org}, ${id}, '{}')`
      for (const insert of [fact, step, part]) {
        const error = yield* refused(insert(northline))
        expect(error).toContain("FOREIGN KEY constraint failed")
        yield* insert(prairie)
      }
      const otherMember = yield* refused(sql`UPDATE importDecisionHistory SET memberId = 'mem_tom'
        WHERE organizationId = ${prairie} AND importId = ${id}`)
      expect(otherMember).toContain("FOREIGN KEY constraint failed")
      yield* sql`INSERT INTO projectionMarker (organizationId, projection, stream, seq, importId)
        VALUES (${prairie}, 'DraftRows', ${id}, 1, ${id})`
      const duplicate =
        yield* refused(sql`INSERT INTO projectionMarker (organizationId, projection, stream, seq, importId)
        VALUES (${prairie}, 'DraftRows', ${id}, 1, ${id})`)
      expect(duplicate).toContain("UNIQUE constraint failed")
      for (const table of ["projectionMarker", "importDraftFact", "importDecisionHistory", "importDraftTakenBack"]) {
        const other =
          yield* sql`SELECT importId FROM ${sql(table)} WHERE organizationId = ${northline} AND importId = ${id}`
        const own =
          yield* sql`SELECT importId FROM ${sql(table)} WHERE organizationId = ${prairie} AND importId = ${id}`
        expect(other).toEqual([])
        expect(own).toEqual([{ importId: id }])
      }
      // The same event coordinates are an independent key in another organization.
      yield* sql`INSERT INTO projectionMarker (organizationId, projection, stream, seq, importId)
        VALUES (${northline}, 'DraftRows', ${id}, 1, ${id})`
    })
  )
})
