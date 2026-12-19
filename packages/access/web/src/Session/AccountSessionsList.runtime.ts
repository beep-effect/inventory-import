/**
 * Runs an account settings list for the lifetime of its panel and account.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import type { BetterAuthClientNotLoaded, BetterAuthRefused, FreshSignInNeeded } from "@beep/better-auth/ClientSchema"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"

import * as AccountSessionsListState from "./AccountSessionsList.state.ts"
import { withDisplayedAccount } from "./BrowserAccounts.atoms.ts"
import { changedAccountHere, session, stalePage } from "./Session.atoms.ts"

interface Row {
  readonly id: string
}

type Refusal = BetterAuthClientNotLoaded | BetterAuthRefused | FreshSignInNeeded

interface Operations<R> {
  readonly list: Effect.Effect<ReadonlyArray<R>, Refusal>
  readonly remove: (row: R) => Effect.Effect<unknown, Refusal>
  readonly onRemoved?: (removed: { readonly row: R; readonly registry: Atom.AtomContext["registry"] }) => void
}

const panel = <R extends Row>({ list, remove, onRemoved, email }: Operations<R> & { readonly email: AccountEmail }) => {
  const bound = withDisplayedAccount(email)
  const held = Atom.make<AccountSessionsListState.State<R>>(AccountSessionsListState.initial).pipe(Atom.setIdleTTL(0))
  const work = Atom.make<AccountSessionsListState.Intent<R>>(AccountSessionsListState.Intent.Load()).pipe(
    Atom.setIdleTTL(0)
  )
  const run = Atom.make((get) =>
    AccountSessionsListState.Intent.$match(get(work), {
      Load: () =>
        bound(list).pipe(
          Effect.match({
            onSuccess: (rows): AccountSessionsListState.Message<R> => AccountSessionsListState.Message.Loaded({ rows }),
            onFailure: (): AccountSessionsListState.Message<R> => AccountSessionsListState.Message.LoadFailed()
          })
        ),
      Remove: ({ row }) =>
        bound(remove(row)).pipe(
          Effect.tap(() => Effect.sync(() => onRemoved?.({ row, registry: get.registry }))),
          Effect.match({
            onSuccess: (): AccountSessionsListState.Message<R> => AccountSessionsListState.Message.Removed(),
            onFailure: (): AccountSessionsListState.Message<R> => AccountSessionsListState.Message.RemoveFailed()
          })
        )
    }).pipe(
      Effect.tap((message) =>
        Effect.sync(() => {
          const { state } = AccountSessionsListState.update(get.once(held), message)
          get.set(held, state)
        })
      ),
      Effect.asVoid
    )
  ).pipe(Atom.setIdleTTL(0))
  return Atom.writable(
    (get) => {
      get(run)
      return get(held)
    },
    (ctx, message: AccountSessionsListState.Message<R>) => {
      const { state, intents } = AccountSessionsListState.update(ctx.get(held), message)
      Atom.batch(() => {
        ctx.set(held, state)
        for (const intent of intents) ctx.set(work, intent)
      })
    }
  ).pipe(Atom.setIdleTTL(0))
}

/**
 * A new panel for each account identified by {@link session}. There is no panel without a signed-in account,
 * while {@link changedAccountHere} signals a change or while {@link stalePage} holds a notice.
 * {@link AccountSessionsListState.update} handles the panel's messages.
 * The last read is discarded when its panel stops being observed.
 * @category programs
 */
export const accountList = <R extends Row>(operations: Operations<R>) =>
  Atom.make((get) => {
    if (get(changedAccountHere) || O.isSome(get(stalePage))) return O.none()
    const account = AsyncResult.value(get(session))
    if (O.isNone(account) || SessionState.guards.SignedOut(account.value)) return O.none()
    const { email } = account.value
    const before = O.flatten(
      get.self<O.Option<{ readonly email: typeof email; readonly list: ReturnType<typeof panel<R>> }>>()
    )
    return O.isSome(before) && Eq.equals(before.value.email, email)
      ? before
      : O.some({ email, list: panel({ ...operations, email }) })
  }).pipe(Atom.setIdleTTL(0))
