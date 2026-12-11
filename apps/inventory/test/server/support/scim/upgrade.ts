import { assert } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { Pool } from "pg"

import { D1Binding } from "@beep/d1/D1"

/**
 * Copy credentials and existing browser sessions from one offline synthetic D1 snapshot.
 * The receipt and the three inserts share one PostgreSQL statement. A duplicate ID rolls
 * back the receipt, and repeating a completed migration cannot bring back an expired session.
 * The D1 member ID remains the foreign key for drafts, items and Activity.
 */
export const upgradeTrialAccounts = Effect.fn("test.upgradeTrialAccounts")(function* (
  target: Pool
): Effect.fn.Return<
  { readonly users: number; readonly accounts: number; readonly sessions: number },
  never,
  D1Binding
> {
  const source = yield* D1Binding
  const [organizations, users, accounts, sessions] = yield* Effect.promise(() =>
    source.batch([
      source.prepare("SELECT * FROM organization"),
      source.prepare('SELECT * FROM "user"'),
      source.prepare("SELECT * FROM account"),
      source.prepare("SELECT * FROM session")
    ])
  )
  // pg serializes this object as a single parameter. It contains synthetic credential and
  // session material; neither it nor a row from it belongs in a test failure or a receipt.
  assert.isDefined(organizations)
  assert.isDefined(users)
  assert.isDefined(accounts)
  assert.isDefined(sessions)
  const snapshot = {
    organizations: organizations.results,
    users: users.results,
    accounts: accounts.results,
    sessions: sessions.results
  }
  yield* Effect.promise(() => target.query("CREATE TABLE IF NOT EXISTS trial_account_upgrade (id integer PRIMARY KEY)"))
  const result = yield* Effect.promise(() =>
    target.query<{
      readonly users: number
      readonly accounts: number
      readonly sessions: number
    }>(
      `
    WITH first_run AS (
      INSERT INTO trial_account_upgrade VALUES (1) ON CONFLICT DO NOTHING RETURNING id
    ), organizations_copied AS (
      INSERT INTO organization SELECT o.* FROM first_run,
        jsonb_populate_recordset(NULL::organization, $1::jsonb -> 'organizations') AS o
        ON CONFLICT(id) DO NOTHING
    ), users_copied AS (
      INSERT INTO "user" SELECT u.* FROM first_run,
        jsonb_populate_recordset(NULL::"user", $1::jsonb -> 'users') AS u RETURNING id
    ), accounts_copied AS (
      INSERT INTO account SELECT a.* FROM first_run,
        jsonb_populate_recordset(NULL::account, $1::jsonb -> 'accounts') AS a RETURNING id
    ), sessions_copied AS (
      INSERT INTO session SELECT s.* FROM first_run,
        jsonb_populate_recordset(NULL::session, $1::jsonb -> 'sessions') AS s RETURNING id
    ) SELECT (SELECT count(*)::int FROM users_copied) AS users,
      (SELECT count(*)::int FROM accounts_copied) AS accounts,
      (SELECT count(*)::int FROM sessions_copied) AS sessions
  `,
      [snapshot]
    )
  )
  const [written] = result.rows
  assert.isDefined(written)
  return written
})
