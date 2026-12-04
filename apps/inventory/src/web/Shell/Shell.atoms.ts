/**
 * Workspace actions, sign-in progress and page feedback.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { toast } from "sonner"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { switchOrganization } from "@inventory/access-web/Session/Session.atoms"
import { refreshSession, sessionView, stalePage } from "@inventory/access-web/Session/Session.atoms"
import { signInAs } from "@inventory/access-web/Session/Session.browser"
import { signInWithPassword, signOut, signedOutHere } from "@inventory/access-web/Session/Session.browser"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { sayError } from "@inventory/client/SayError.rules"
import { toastCause, toastError } from "@inventory/client/Toast.browser"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"

import { DevelopmentSignIn } from "./values/DevelopmentSignIn.value.ts"

/**
 * A switch of organization, said as it happens: a toast while the server checks the membership, gone when it has
 * answered, and the reason when the person is still in the organization they were in.
 *
 * @category programs
 */
export const switchSaid = Atom.fn(
  Effect.fnUntraced(function* (
    target: { readonly id: string; readonly name: string; readonly from: string },
    get: Atom.FnContext
  ): Effect.fn.Return<void, never> {
    const switching = toast.loading(`Switching to ${target.name}`)
    const exit = yield* Effect.exit(get.setResult(switchOrganization, target.id))
    toast.dismiss(switching)
    if (Exit.isFailure(exit)) toastCause(exit.cause, { lead: O.some(`Still in ${target.from}.`) })
  })
)

/**
 * Signing in as another test account, said as it happens. When it works the page reloads, so only a refusal is said.
 *
 * @category programs
 */
export const signInSaid = Atom.fn(
  (target: {
    readonly email: AccountEmail
    readonly password: string
    readonly name: string
    readonly from: string
  }) => {
    const switching = toast.loading(`Signing in as ${target.name}`)
    return signInAs({ email: target.email, password: Redacted.make(target.password) }).pipe(
      Effect.catch((refused) =>
        Effect.sync(() => {
          toast.dismiss(switching)
          toastError(refused, { lead: O.some(`Still signed in as ${target.from}.`) })
        })
      )
    )
  }
)

/**
 * Signing out; a refusal is said, and the person stays signed in.
 *
 * @category programs
 */
export const signOutSaid = Atom.fn((_: void) =>
  signOut.pipe(
    Effect.catch((refused) => Effect.sync(() => toastError(refused, { lead: O.some("You are still signed in.") })))
  )
)

/**
 * Signing out from the page that asks for a first organization. A refusal leaves the person where they are.
 *
 * @category programs
 */
export const signOutHere = Atom.fn((_: void) =>
  Effect.ignore(signOut, { log: "Warn", message: "Signing out was refused" })
)

/**
 * Signs in as the first test account once, in development, when nobody is signed in and nobody signed out here: an
 * atom that does it when read, then asks who is signed in again. "Failed" draws the sign-in page instead, with the
 * test accounts on it; the reason is for whoever is debugging.
 *
 * @category programs
 */
export const developmentSignIn = Atom.make((get) => {
  const view = get(sessionView)
  // The first test account the answer offers, with the password they share.
  const first = O.flatMap(
    O.flatMap(view.features, (features) => features.testAccounts),
    (offer) => O.map(A.head(offer.accounts), (account) => ({ email: account.email, password: offer.password }))
  )
  if (!import.meta.env.DEV || !SessionView.guards.SignedOut(view) || O.isNone(first)) {
    return Effect.succeed(DevelopmentSignIn.Enum.Idle)
  }
  if (signedOutHere()) return Effect.succeed(DevelopmentSignIn.Enum.Idle)
  const { email, password } = first.value
  return signInWithPassword({ email, password: Redacted.make(password) }).pipe(
    Effect.andThen(Effect.sync(() => get.set(refreshSession, undefined))),
    Effect.as(DevelopmentSignIn.Enum.Idle),
    Effect.catch((cause) =>
      Effect.logError("Signing in as the first test account failed", cause).pipe(
        Effect.as(DevelopmentSignIn.Enum.Failed)
      )
    )
  )
})

/**
 * The words of a stale page, said once per change: the refusal the server would give its next request, in `sayError`'s
 * words (decision "NotSignedIn keeps its tag and gains a cause").
 *
 * @category getters
 */
export const staleFeedback = Atom.map(
  stalePage,
  O.map(({ cause }) =>
    sayError(NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}), cause }), { fields: {} })
  )
)

/**
 * What the crumbs read while no import is open: nothing, never asked for.
 *
 * @category constants
 */
export const noImport = Atom.make(AsyncResult.initial<never, never>())
