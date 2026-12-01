import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type { SqlError } from "effect/sql/SqlError"

import { TestDatabase } from "./support/app.ts"
import { planOf } from "./support/plan.ts"

// Every lookup Better Auth's performance guide names goes through an index: SQLite's own planner, asked about each
// query on the real migrations, in D1 itself. A `SCAN` of the table would mean a missing index.

/** The lookups the guide asks to index, as Better Auth sends them. */
const lookups = [
  `SELECT * FROM "user" WHERE email = ?`,
  `SELECT * FROM account WHERE userId = ?`,
  `SELECT * FROM session WHERE userId = ?`,
  `SELECT * FROM session WHERE token = ?`,
  `SELECT * FROM verification WHERE identifier = ?`,
  `SELECT * FROM invitation WHERE email = ?`,
  `SELECT * FROM invitation WHERE organizationId = ?`,
  `SELECT * FROM member WHERE userId = ?`,
  `SELECT * FROM member WHERE organizationId = ?`,
  `SELECT * FROM organization WHERE slug = ?`
]

layer(TestDatabase, { timeout: "60 seconds" })("the sign-in tables", (it) => {
  it.effect(
    "search every column the performance guide names by an index",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SqlError, SqlClient.SqlClient> {
      for (const query of lookups) {
        const plan = yield* planOf(query, ["x"])
        expect(plan, query).toMatch(/USING (COVERING )?INDEX/)
        expect(plan, query).not.toMatch(/^SCAN/)
      }
    })
  )
})
