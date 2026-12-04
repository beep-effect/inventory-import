/**
 * The property twins of the auth tables' hand-written checks (access's `authRules`): an
 * id's shape, an instant as the app writes it, an expiry after its creation and an email in lower case. Each property
 * writes a row on a fresh D1 with the migrations applied, and says the table holds it exactly when the rule written
 * here in TypeScript says so.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { TestDatabase } from "./support/app.ts"

const runs = { arbitrary: { runs: 40 } }

/** An id in the shape the checks hold, one a little too long, or any text at all. */
const IdText = S.Union([
  S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/)),
  S.String.check(S.isPattern(/^[A-Za-z0-9_-]{60,70}$/)),
  S.String
])
/** An instant as the app writes it, one near it (no milliseconds, no zone, an hour past 23), or any text. */
const InstantText = S.Union([
  S.String.check(
    S.isPattern(
      /^(19|20)[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-4]):[0-5][0-9]:[0-6][0-9]\.[0-9]{3}Z$/
    )
  ),
  S.String.check(S.isPattern(/^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,4})?Z?$/)),
  S.String
])
/** An email in lower case, one with a capital, or any text. */
const EmailText = S.Union([
  S.String.check(S.isPattern(/^[a-z0-9.]{1,12}@[a-z]{1,8}\.test$/)),
  S.String.check(S.isPattern(/^[A-Za-z0-9.]{1,12}@[A-Za-z]{1,8}\.test$/)),
  S.String
])

/** The id rule: 1 to 64 characters, each a letter, a digit, `_` or `-`. */
const idHeld = (id: string): boolean => /^[A-Za-z0-9_-]{1,64}$/.test(id)
/** The instant rule: the text is the instant as `toISOString` writes it, to the millisecond, in UTC. */
const instantHeld = (at: string): boolean =>
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/.test(at) &&
  O.exists(DateTime.make(at), (instant) => DateTime.formatIso(instant) === at)
/** The email rule: SQLite's `lower` changes ASCII letters only, so an email is held when it has no ASCII capital. */
const emailHeld = (email: string): boolean => !/[A-Z]/.test(email)

/** Whether D1 says a CHECK refused the row: the only failure these properties count as a refusal. */
const refusedByCheck = (error: SqlError.SqlError) => Str.includes("CHECK constraint failed")(String(error.reason.cause))

/** Runs one write and says whether the table took it; any failure but a CHECK's fails the test with D1's words. */
const held = <R>(write: Effect.Effect<unknown, SqlError.SqlError, R>) =>
  write.pipe(
    Effect.retry({ times: 2, while: (error) => !refusedByCheck(error) }),
    Effect.as(true),
    Effect.catchIf(refusedByCheck, () => Effect.succeed(false)),
    Effect.orDie
  )

/** Writes one verification row and says whether the table took it. */
const writeVerification = Effect.fnUntraced(function* (row: {
  readonly id: string
  readonly createdAt: string
  readonly expiresAt: string
}): Effect.fn.Return<boolean, never, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* held(sql`INSERT INTO verification (id, identifier, value, expiresAt, createdAt, updatedAt)
    VALUES (${row.id}, 'checks@example.test', 'checked', ${row.expiresAt}, ${row.createdAt},
      '2026-12-04T00:00:00.000Z')`)
})

/** Takes the rows away again, however the run ended, so each shrink starts from an empty table. */
const removeRows = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`DELETE FROM verification WHERE identifier = 'checks@example.test'`
  yield* sql`DELETE FROM "user" WHERE name = 'Checked user'`
}).pipe(Effect.orDie)

const createdAt = "2026-12-04T00:00:00.000Z"
const expiresAt = "2026-12-05T00:00:00.000Z"

layer(TestDatabase, { timeout: "60 seconds" })("the auth tables' hand-written checks", (it) => {
  it.effect.prop(
    "an id is held only with 1 to 64 letters, digits, '_' or '-'",
    [Arbitrary.schema(IdText)],
    Effect.fnUntraced(function* ([id]): Effect.fn.Return<void, never, SqlClient.SqlClient> {
      const written = yield* writeVerification({ id, createdAt, expiresAt })
      expect(written).toBe(idHeld(id))
    }, Effect.ensuring(removeRows)),
    runs
  )

  it.effect.prop(
    "an instant is held only as toISOString writes it",
    [Arbitrary.schema(InstantText)],
    Effect.fnUntraced(function* ([at]): Effect.fn.Return<void, never, SqlClient.SqlClient> {
      // The expiry is the latest instant the format writes, so only the creation's own rule decides.
      const written = yield* writeVerification({
        id: "ver_checks",
        createdAt: at,
        expiresAt: "9999-12-31T23:59:59.999Z"
      })
      expect(written).toBe(instantHeld(at))
    }, Effect.ensuring(removeRows)),
    runs
  )

  it.effect.prop(
    "an expiry is held only after its creation",
    [Arbitrary.schema(InstantText), Arbitrary.schema(InstantText)],
    Effect.fnUntraced(function* ([created, expires]): Effect.fn.Return<void, never, SqlClient.SqlClient> {
      const written = yield* writeVerification({ id: "ver_checks", createdAt: created, expiresAt: expires })
      expect(written).toBe(instantHeld(created) && instantHeld(expires) && expires > created)
    }, Effect.ensuring(removeRows)),
    runs
  )

  it.effect.prop(
    "an email is held only without an ASCII capital",
    [Arbitrary.schema(EmailText)],
    Effect.fnUntraced(function* ([email]): Effect.fn.Return<void, never, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const written = yield* held(sql`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
        VALUES ('usr_checks', 'Checked user', ${email}, 0, ${createdAt}, ${createdAt})`)
      expect(written).toBe(emailHeld(email))
    }, Effect.ensuring(removeRows)),
    runs
  )
})
