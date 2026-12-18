/**
 * Keep a redeemed browser session within the issuing session's expiration, including Better Auth's rolling refresh.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { DBAdapter, DBTransactionAdapter } from "better-auth"
import { generateRandomString } from "better-auth/crypto"

const prefix = "handoff-"

/**
 * Only the server mints session tokens. The random suffix identifies a new independent database row.
 * {@link isHandoffSession} recognizes the prefix and {@link withHandoffExpiry} enforces the embedded deadline on
 * refresh.
 *
 * @category constructors
 */
export const newHandoffToken = (expiry: Date) => prefix + expiry.getTime() + "-" + generateRandomString(32)

/**
 * Recognize the prefix set by {@link newHandoffToken}. Native password and provider sessions have ordinary random
 * tokens.
 *
 * @category predicates
 */
export const isHandoffSession = (token: string) => Str.startsWith(token, prefix)

type Update = Parameters<DBTransactionAdapter["update"]>[0]

/** An invalid deadline on a handoff token expires it immediately. */
const handoffDeadline = (token: unknown): O.Option<number> => {
  if (!P.isString(token) || !isHandoffSession(token)) return O.none()
  const [, milliseconds] = Str.split(token, "-")
  const deadline = Number(milliseconds)
  return O.some(Number.isSafeInteger(deadline) ? deadline : 0)
}

/** The native refresh updates by token and may propose a whole new session lifetime. */
const boundExpiry = (query: Update): Update => {
  const proposed: unknown = query.update["expiresAt"]
  if (query.model !== "session" || !P.isDate(proposed)) return query
  const cap = A.findFirst(query.where, (condition) => condition.field === "token").pipe(
    O.flatMap((condition) => handoffDeadline(condition.value))
  )
  if (O.isNone(cap) || proposed.getTime() <= cap.value) return query
  return { ...query, update: { ...query.update, expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe(cap.value)) } }
}

const boundWrites = (db: DBTransactionAdapter): DBTransactionAdapter => ({
  ...db,
  update: <T>(query: Update) => db.update<T>(boundExpiry(query))
})

/**
 * Keep the deadline embedded by {@link newHandoffToken} for both the ordinary adapter and a transaction opened by
 * Better Auth.
 *
 * @category constructors
 */
export const withHandoffExpiry = (db: DBAdapter): DBAdapter => ({
  ...boundWrites(db),
  transaction: (run) => db.transaction((transaction) => run(boundWrites(transaction)))
})
