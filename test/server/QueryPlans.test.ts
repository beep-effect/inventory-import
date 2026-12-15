// @effect-diagnostics nodeBuiltinImport:off
import { DatabaseSync } from "node:sqlite"
import { expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Option, Order, Record as Rec, Schema } from "effect"

// The statements whose speed depends on an index, asked of SQLite's own planner on the real migrations (the same
// engine D1 runs). A page of records in its default order is read off `record_org_code` in both directions, with no
// sort; removing an import finds its changes by `importChange_import`; and the record index changes no other plan,
// since without statistics SQLite may pick any index that starts with organizationId for a scan it does not suit.

const migrations = import.meta.glob<string>("../../migrations/*.sql", { query: "?raw", import: "default", eager: true })

const PlanRow = Schema.Struct({ detail: Schema.String })

const columns = "id, code, name, quantity, unit, priceCents, date, note, createdAt, createdBy, revision"

const planOf = (db: DatabaseSync, query: string) =>
  Schema.decodeUnknownEffect(Schema.Array(PlanRow))(db.prepare(`EXPLAIN QUERY PLAN ${query}`).all()).pipe(
    Effect.map((rows) =>
      Arr.join(
        Arr.map(rows, (row) => row.detail),
        "; "
      )
    )
  )

it.effect("a page by code, either way, and an import's changes are read off an index", () =>
  Effect.gen(function* () {
    const db = new DatabaseSync(":memory:")
    for (const file of Arr.sort(Rec.keys(migrations), Order.String)) {
      db.exec(Option.getOrElse(Rec.get(migrations, file), () => ""))
    }
    for (const direction of ["ASC", "DESC"]) {
      const page = yield* planOf(
        db,
        `SELECT ${columns} FROM record WHERE organizationId = 'org' ORDER BY code COLLATE NOCASE ${direction}, id ${direction} LIMIT 10 OFFSET 20`
      )
      expect(page, direction).toContain("USING INDEX record_org_code")
      expect(page, direction).not.toContain("TEMP B-TREE")
    }
    const changes = yield* planOf(db, "DELETE FROM importChange WHERE organizationId = 'org' AND importId = 'imp'")
    expect(changes).toContain("importChange_import (organizationId=? AND importId=?)")

    // The scans that read every record of the organization keep the index they had.
    for (const scan of [
      "SELECT COUNT(*) AS n FROM record WHERE organizationId = 'org'",
      "SELECT unit AS value, COUNT(*) AS n FROM record WHERE organizationId = 'org' GROUP BY unit ORDER BY unit",
      "SELECT COUNT(*), MIN(quantity), MAX(quantity), MIN(priceCents), MAX(priceCents) FROM record WHERE organizationId = 'org'",
      `SELECT ${columns} FROM record WHERE organizationId = 'org' ORDER BY name COLLATE NOCASE ASC, id ASC LIMIT 10`
    ]) {
      expect(yield* planOf(db, scan), scan).not.toContain("record_org_code")
    }
  })
)
