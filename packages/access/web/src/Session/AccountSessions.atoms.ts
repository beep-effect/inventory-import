/**
 * Reads the account's active sessions and signs out the selected session only.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"

import { accountSettings } from "@beep/better-auth/Client"
import type { AccountSession } from "@beep/better-auth/ClientSchema"

import { accountList } from "./AccountSessionsList.runtime.ts"
import { accountChangeCompleted } from "./Session.atoms.ts"

const currentThenRecent = Order.make<AccountSession>((a, b) =>
  a.current === b.current ? DateTime.Order(b.updatedAt, a.updatedAt) : a.current ? -1 : 1
)

/** Active {@link AccountSession} rows managed by {@link accountList}, with this browser first and the rest
 * ordered by most recent use. Removing this browser's session triggers {@link accountChangeCompleted}
 * to release the page's account state.
 * @category getters
 */
export const accountSessions = accountList<AccountSession>({
  list: Effect.map(accountSettings.listSessions, A.sort(currentThenRecent)),
  remove: ({ token }) => accountSettings.revokeSession(token),
  onRemoved: ({ row, registry }) => {
    if (row.current) registry.set(accountChangeCompleted, undefined)
  }
})
