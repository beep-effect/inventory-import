/**
 * Workspace actions, sign-in progress and page feedback.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { switchOrganization } from "@inventory/access-web/Session/Session.atoms"
import { refreshSession, sessionView, stalePage } from "@inventory/access-web/Session/Session.atoms"
import { signInAs } from "@inventory/access-web/Session/Session.browser"
import { signInWithPassword, signOutAfter, signedOutHere } from "@inventory/access-web/Session/Session.browser"
import { settingsLabels } from "@inventory/access-web/Session/Settings.atoms"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { sayError } from "@inventory/client/SayError.rules"
import { toastCause, toastError } from "@inventory/client/Toast.browser"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { followNavigate } from "@inventory/ui/Route.browser"
import { toast } from "@inventory/ui/components/toast"

import type { AppPage } from "./Pages.data.ts"
import { qualificationAddress } from "./Shell.rules.ts"
import type { UnsentProgress } from "./SignOutProgress.browser.ts"
import { DevelopmentSignIn } from "./values/DevelopmentSignIn.value.ts"

/**
 * The same translated page name appears in the sidebar and breadcrumb.
 *
 * @category getters
 */
export const pageLabel = Atom.map(settingsLabels, (say) => (page: AppPage) => {
  if (page.path === "/people") return say("People")
  if (page.path === "/organization") return say("Organization")
  return page.label
})

/**
 * A sidebar link, the desk's own navigation and browser history can each
 * change the selected request without leaving the workspace.
 *
 * @category getters
 */
export const qualificationView = Atom.readable<ReturnType<typeof qualificationAddress>>((get) => {
  const read = () =>
    qualificationAddress(window.location.pathname === "/qualification" ? window.location.hash : "#ontology")
  const follow = () => get.setSelf(read())
  const stop = followNavigate(follow)
  window.addEventListener("hashchange", follow)
  window.addEventListener("popstate", follow)
  window.addEventListener("qualification:navigate", follow)
  get.addFinalizer(() => {
    stop()
    window.removeEventListener("hashchange", follow)
    window.removeEventListener("popstate", follow)
    window.removeEventListener("qualification:navigate", follow)
  })
  return read()
})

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

interface SignOutRequest {
  readonly account: SessionView["email"]
  readonly unsent: UnsentProgress
  readonly read: typeof import("./SignOutProgress.browser.ts").countUnsentProgress
  readonly run: (view: SessionView) => Effect.Effect<void>
}

/**
 * The current confirmation and the action waiting for the person's decision.
 *
 * @category constants
 */
export const signOutConfirmation = Atom.make<O.Option<SignOutRequest>>(O.none())

const warnIfUnavailable = (progress: UnsentProgress) => {
  if (import.meta.env.MODE !== "offline-rehearsal" || progress.unavailable !== true) return false
  toast.error("Could not check offline work. You are still signed in. Reload and try again.")
  return true
}

const askBeforeSignOut = Effect.fnUntraced(function* (input: {
  readonly get: Atom.FnContext
  readonly run: (forgetProgress: Effect.Effect<void>) => Effect.Effect<void>
}): Effect.fn.Return<void> {
  const view = input.get(sessionView)
  const progress = yield* loadChunk(() => import("./SignOutProgress.browser.ts")).pipe(
    Effect.asSome,
    Effect.catchTag("ChunkNotLoaded", (refused) =>
      Effect.as(
        Effect.sync(() => toastError(refused, { lead: O.some("You are still signed in.") })),
        O.none()
      )
    )
  )
  if (O.isNone(progress)) return
  const { countUnsentProgress: read, fenceSignOut, forgetSignOutProgress } = progress.value
  const unsent = yield* read({ session: view, registry: input.get.registry })
  const run = (departing: SessionView) =>
    Effect.gen(function* () {
      const finish = yield* fenceSignOut(departing)
      if (O.isNone(finish)) {
        toast.error("Could not lock offline files for removal. You are still signed in. Reload and try again.")
        return
      }
      if (!Eq.equals(departing.email, input.get.registry.get(sessionView).email)) return
      yield* input.run(
        Effect.gen(function* () {
          const erased = yield* finish.value
          if (!erased) toast.error("Offline files are locked. Cleanup will retry when you reopen offline import.")
          yield* forgetSignOutProgress(departing)
        })
      )
    })
  if (!Eq.equals(view.email, input.get.registry.get(sessionView).email)) return
  if (warnIfUnavailable(unsent)) return
  if (unsent.files > 0 || unsent.decisions > 0) {
    input.get.set(signOutConfirmation, O.some({ account: view.email, unsent, read, run }))
    return
  }
  yield* run(view)
})

const moreUnsent = ({ now, previous }: { readonly now: UnsentProgress; readonly previous: UnsentProgress }) =>
  now.files > previous.files || now.decisions > previous.decisions

/**
 * The person chose whether to proceed. Ask again if more work has accumulated since the dialog opened.
 *
 * @category programs
 */
export const confirmSignOut = Atom.fn(
  Effect.fnUntraced(function* (confirmed: boolean, get: Atom.FnContext): Effect.fn.Return<void> {
    const pending = get(signOutConfirmation)
    get.set(signOutConfirmation, O.none())
    if (!confirmed || O.isNone(pending)) return
    const { account, read, run, unsent } = pending.value
    const view = get(sessionView)
    if (!Eq.equals(account, view.email)) return
    const now = yield* read({ session: view, registry: get.registry })
    if (!Eq.equals(account, get.registry.get(sessionView).email)) return
    if (warnIfUnavailable(now)) return
    if (moreUnsent({ now, previous: unsent })) {
      get.set(signOutConfirmation, O.some({ account, read, run, unsent: now }))
      return
    }
    yield* run(view)
  })
)

/**
 * Signing in as another test account, said as it happens. When it works the page reloads, so only a refusal is said.
 * @category programs
 */
export const signInSaid = Atom.fn(
  (
    target: {
      readonly email: AccountEmail
      readonly password: string
      readonly name: string
      readonly from: string
    },
    get: Atom.FnContext
  ) =>
    askBeforeSignOut({
      get,
      run: (forgetProgress) =>
        Effect.suspend(() => {
          const switching = toast.loading(`Signing in as ${target.name}`)
          return signInAs({
            email: target.email,
            password: Redacted.make(target.password),
            forgetProgress
          }).pipe(
            Effect.catch((refused) =>
              Effect.sync(() => {
                toast.dismiss(switching)
                toastError(refused, { lead: O.some(`Still signed in as ${target.from}.`) })
              })
            )
          )
        })
    })
)

/**
 * Signing out; a refusal is said, and the person stays signed in.
 * @category programs
 */
export const signOutSaid = Atom.fn((_: void, get) =>
  askBeforeSignOut({
    get,
    run: (forgetProgress) =>
      signOutAfter(forgetProgress).pipe(
        Effect.catch((refused) => Effect.sync(() => toastError(refused, { lead: O.some("You are still signed in.") })))
      )
  })
)

/**
 * Signing out from the page that asks for a first organization. A refusal leaves the person where they are.
 * @category programs
 */
export const signOutHere = Atom.fn((_: void, get) =>
  askBeforeSignOut({
    get,
    run: (forgetProgress) =>
      Effect.ignore(signOutAfter(forgetProgress), {
        log: "Warn",
        message: "Signing out was refused"
      })
  })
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
  const features: O.Option<SignInFeatures> = view.features
  const first = features.pipe(
    O.flatMap((features) => features.testAccounts),
    O.flatMap((offer) =>
      O.map(A.head(offer.accounts), (account) => ({ email: account.email, password: offer.password }))
    )
  )
  if (!import.meta.env.DEV || !SessionView.guards.SignedOut(view) || O.isNone(first)) {
    return Effect.succeed(DevelopmentSignIn.Enum.Idle)
  }
  if (signedOutHere()) return Effect.succeed(DevelopmentSignIn.Enum.Idle)
  const { email, password } = first.value
  return signInWithPassword({ email, password: Redacted.make(password) }).pipe(
    Effect.andThen(Effect.sync(() => get.set(refreshSession, undefined))),
    Effect.as(DevelopmentSignIn.Enum.Idle),
    Effect.catch((failure) =>
      Effect.logError("Signing in as the first test account failed").pipe(
        Effect.annotateLogs("error.type", failure.name),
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
