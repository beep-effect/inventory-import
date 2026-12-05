/**
 * Keep a redeemed browser session within the issuing session's expiration, including Better Auth's rolling refresh.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { DBAdapter, DBTransactionAdapter } from "better-auth"
import { generateRandomString } from "better-auth/crypto"

const prefix = "handoff-"

/** Only the server mints session tokens. The random suffix identifies a new independent database row. */
export const newHandoffToken = (expiry: Date) => prefix + expiry.getTime() + "-" + generateRandomString(32)

/** Native password and provider sessions have ordinary random tokens. */
export const isHandoffSession = (token: string) => Str.startsWith(token, prefix)

type Update = Parameters<DBTransactionAdapter["update"]>[0]

/** The native refresh updates by token and may propose a whole new session lifetime. */
const boundExpiry = (query: Update): Update => {
  const proposed: unknown = query.update["expiresAt"]
  if (query.model !== "session" || !P.isDate(proposed)) return query
  const token = A.findFirst(query.where, (condition) => condition.field === "token")
  if (O.isNone(token) || !P.isString(token.value.value) || !isHandoffSession(token.value.value)) return query
  const [, milliseconds] = Str.split(token.value.value, "-")
  const deadline = Number(milliseconds)
  const cap = Number.isSafeInteger(deadline) ? deadline : 0
  return proposed.getTime() <= cap ? query : { ...query, update: { ...query.update, expiresAt: new Date(cap) } }
}

const boundWrites = (db: DBTransactionAdapter): DBTransactionAdapter => ({
  ...db,
  update: <T>(query: Update) => db.update<T>(boundExpiry(query))
})

/** Keep the same deadline for both the ordinary adapter and a transaction opened by Better Auth. */
export const withHandoffExpiry = (db: DBAdapter): DBAdapter => ({
  ...boundWrites(db),
  transaction: (run) => db.transaction((transaction) => run(boundWrites(transaction)))
})
