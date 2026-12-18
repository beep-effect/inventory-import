/**
 * Account-level recovery evidence on the PostgreSQL store that owns the factor and sessions.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { APIError } from "better-auth/api"
import type { Pool } from "pg"

const unavailable = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "RECOVERY_UNAVAILABLE",
    message: "Inventory could not verify the recovery operation."
  })
const denied = (message: string) =>
  APIError.from("FORBIDDEN", {
    code: "RECOVERY_FORBIDDEN",
    message
  })

/** Identity of the session the authentication handler checked on this request. */
interface RecoveryActor {
  readonly userId: string
  readonly sessionId: string
}

interface RecoveryEntry {
  readonly actorId: string
  readonly actorName: string
  readonly createdAt: string
}

/** Recheck operator authority against the verified account and its live PostgreSQL session. */
const operator = `SELECT u.id, u.name FROM "user" u JOIN session s ON s."userId"=u.id
  WHERE u.id=$1 AND s.id=$2 AND s."expiresAt">CURRENT_TIMESTAMP AND u."emailVerified"
    AND lower(u.email)=ANY($3::text[]) AND (to_jsonb(s)->>'impersonatedBy') IS NULL`

/**
 * Revoke the target's sessions, factor, pending challenges and trusted devices together with the activity record
 * that {@link recoveryActivity} reads. A retry with the same operation ID never resets a newly enrolled factor.
 * {@link reviewRecoveryAccount} identifies the target before the reset.
 *
 * **Details**
 *
 * Stays our own raw SQL write on `user`: Better Auth's two-factor plugin has no operator-initiated passwordless
 * recovery endpoint, and one PostgreSQL CTE carries the atomic authority check, idempotency guard, factor deletion,
 * `user.twoFactorEnabled` reset, session and challenge revocation, and recovery record together.
 *
 * decision: account-recovery-user-write-stays-ours
 *
 * @category programs
 */
export const resetAuthenticator = Effect.fn("AccountRecovery.reset")(function* (input: {
  readonly pool: Pool
  readonly actor: RecoveryActor
  readonly operators: ReadonlyArray<string>
  readonly target: string
  readonly factorId: string
  readonly operationId: string
}): Effect.fn.Return<void, APIError> {
  const answer = yield* Effect.tryPromise({
    try: () =>
      input.pool.query<{ readonly authorized: boolean; readonly recorded: boolean }>(
        `WITH operator AS MATERIALIZED (${operator} AND u.id <> $4),
      prior AS (
        SELECT id FROM "accountRecovery" WHERE id=$5 AND "memberId"=$4 AND "operatorId"=$1
      ), reviewed_factor AS (
        DELETE FROM "twoFactor" t WHERE t."userId"=$4 AND t.id=$6 AND t.verified IS NOT FALSE
          AND EXISTS(SELECT 1 FROM operator) AND NOT EXISTS(SELECT 1 FROM prior)
          AND EXISTS(SELECT 1 FROM "user" u WHERE u.id=$4 AND u."twoFactorEnabled")
        RETURNING t."userId"
      ), recovered AS (
        UPDATE "user" SET "twoFactorEnabled"=false, "updatedAt"=CURRENT_TIMESTAMP
        WHERE id IN (SELECT "userId" FROM reviewed_factor) RETURNING id
      ), sessions AS (
        DELETE FROM session USING recovered WHERE session."userId"=recovered.id
      ), challenges AS (
        SELECT v.identifier FROM verification v JOIN recovered r ON v.value=r.id WHERE starts_with(v.identifier,'2fa-')
      ), grants AS (
        DELETE FROM verification v USING recovered r WHERE
          (v.value=r.id AND (starts_with(v.identifier,'trust-device-') OR starts_with(v.identifier,'2fa-')
            OR starts_with(v.identifier,'authenticator-confirmed-')))
          OR EXISTS (SELECT 1 FROM challenges c WHERE v.identifier IN ('2fa-attempts-'||c.identifier,'2fa-otp-'||c.identifier))
          OR (starts_with(v.identifier,'authenticator-request-') AND v.value IN
            (SELECT s.id FROM session s WHERE s."userId"=r.id))
      ), recorded AS (
        INSERT INTO "accountRecovery" (id,"memberId","operatorId","operatorName","createdAt")
          SELECT $5,recovered.id,operator.id,operator.name,CURRENT_TIMESTAMP FROM recovered,operator RETURNING id
      )
      SELECT EXISTS(SELECT 1 FROM operator) AS authorized,
        (EXISTS(SELECT 1 FROM recorded) OR EXISTS(SELECT 1 FROM prior)) AS recorded`,
        [input.actor.userId, input.actor.sessionId, input.operators, input.target, input.operationId, input.factorId]
      ),
    catch: unavailable
  })
  const [result] = answer.rows
  if (result?.authorized !== true)
    return yield* Effect.fail(denied("A different named Inventory operator must approve this reset."))
  if (!result.recorded)
    return yield* Effect.fail(
      APIError.from("CONFLICT", {
        code: "RECOVERY_NOT_APPLIED",
        message: "Review this account again. Its enrolled authenticator has changed."
      })
    )
})

/** An account a named operator can review by its exact address. */
interface ReviewAccount {
  readonly id: string
  readonly name: string
  readonly email: string
  readonly factorId: string | null
}

/**
 * Resolve one exact address for the operator before {@link resetAuthenticator}. An ambiguous address or the operator's
 * own account cannot be selected.
 *
 * @category programs
 */
export const reviewRecoveryAccount = Effect.fn("AccountRecovery.review")(function* (input: {
  readonly pool: Pool
  readonly actor: RecoveryActor
  readonly operators: ReadonlyArray<string>
  readonly email: string
}): Effect.fn.Return<ReviewAccount, APIError> {
  const found = yield* Effect.tryPromise({
    try: () =>
      input.pool.query<ReviewAccount>(
        `WITH operator AS (${operator})
         SELECT u.id,u.name,u.email,t.id AS "factorId" FROM "user" u
         LEFT JOIN "twoFactor" t ON t."userId"=u.id AND u."twoFactorEnabled" AND t.verified IS NOT FALSE
         WHERE lower(u.email)=$4 AND EXISTS(SELECT 1 FROM operator) LIMIT 2`,
        [input.actor.userId, input.actor.sessionId, input.operators, input.email]
      ),
    catch: unavailable
  })
  const target = O.filter(A.head(found.rows), (row) => found.rowCount === 1 && row.id !== input.actor.userId)
  if (O.isNone(target)) return yield* Effect.fail(denied("No other account is available for review at that address."))
  return target.value
})

interface AccountActivity {
  readonly entries: ReadonlyArray<RecoveryEntry>
  readonly canReview: boolean
}

/**
 * Read the member's recoveries recorded by {@link resetAuthenticator}. The live member can read their own; only a
 * currently named operator can read another account.
 *
 * @category programs
 */
export const recoveryActivity = Effect.fn("AccountRecovery.activity")(function* (input: {
  readonly pool: Pool
  readonly actor: RecoveryActor
  readonly operators: ReadonlyArray<string>
  readonly target: O.Option<string>
}): Effect.fn.Return<AccountActivity, APIError> {
  // None reads the actor's own account: the query takes NULL for it.
  const target = yield* S.encodeEffect(S.OptionFromNullOr(S.String))(input.target).pipe(Effect.mapError(unavailable))
  const answer = yield* Effect.tryPromise({
    try: () =>
      input.pool.query<AccountActivity & { readonly authorized: boolean }>(
        `WITH operator AS (${operator}), access AS (
        SELECT EXISTS(SELECT 1 FROM session s WHERE id=$2 AND "userId"=$1 AND "expiresAt">CURRENT_TIMESTAMP AND $1=COALESCE($4::text,$1)
          AND (to_jsonb(s)->>'impersonatedBy') IS NULL)
          OR EXISTS(SELECT 1 FROM operator) AS authorized
      ) SELECT authorized, EXISTS(SELECT 1 FROM operator) AS "canReview", COALESCE((
        SELECT json_agg(json_build_object('actorId',e."actorId",'actorName',e."actorName",'createdAt',e."createdAt")
          ORDER BY e."createdAt" DESC,e.id DESC) FROM (
          SELECT id,"operatorId" AS "actorId","operatorName" AS "actorName","createdAt"
          FROM "accountRecovery" WHERE "memberId"=COALESCE($4::text,$1) AND access.authorized ORDER BY "createdAt" DESC,id DESC LIMIT 100
        ) e
      ), '[]'::json) AS entries FROM access`,
        [input.actor.userId, input.actor.sessionId, input.operators, target]
      ),
    catch: unavailable
  })
  const [result] = answer.rows
  if (result?.authorized !== true)
    return yield* Effect.fail(denied("You do not have permission to read this account’s recovery activity."))
  return { entries: result.entries, canReview: result.canReview }
})
