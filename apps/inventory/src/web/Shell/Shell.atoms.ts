/**
 * Workspace actions, sign-in progress and page feedback.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { switchOrganization } from "@inventory/access-web/Session/Session.atoms"
import {
  refreshSession,
  session,
  sessionView,
  signedInAsked,
  stalePage
} from "@inventory/access-web/Session/Session.atoms"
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

import { keepsOfflineRecord } from "./OfflineRecord.browser.ts"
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
  /** Ends the session of `view`, whose person read what `unsent` says. */
  readonly run: (input: { readonly view: SessionView; readonly unsent: UnsentProgress }) => Effect.Effect<void>
}

/**
 * The current confirmation and the action waiting for the person's decision.
 *
 * @category constants
 */
export const signOutConfirmation = Atom.make<O.Option<SignOutRequest>>(O.none())

const asksFirst = ({ decisions, files, unavailable }: UnsentProgress) => files > 0 || decisions > 0 || unavailable

/** Whether this page is ending a session now. A second press waits for the answer to the first. */
const isLeaving = Atom.make(false).pipe(Atom.keepAlive)

/**
 * Forgets a sign-out that did not happen, once the server says that the same account is still signed in.
 *
 * **Details**
 *
 * A refusal can also be an answer that got lost. Then the session has ended, and the next page finishes the sign-out.
 * One that was begun again meanwhile is not forgotten here.
 */
const takeBack = Effect.fnUntraced(function* (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly account: SessionView["email"]
  readonly release: Effect.Effect<void>
}): Effect.fn.Return<void> {
  const { account, registry, release } = input
  registry.set(refreshSession, undefined)
  const answer = yield* AtomRegistry.toStream(registry, session).pipe(
    Stream.filter((result) => AsyncResult.isSuccess(result) && !result.waiting),
    Stream.runHead
  )
  if (O.isNone(answer)) return
  if (!registry.get(isLeaving) && Eq.equals(registry.get(sessionView).email, account)) yield* release
})

interface Ending<E> {
  readonly get: Atom.FnContext
  readonly run: (forgetProgress: Effect.Effect<void>) => Effect.Effect<void, E>
  /** Says that the session goes on. */
  readonly refused: (problem: E) => Effect.Effect<void>
}

/**
 * Runs one ending of the session at a time. It goes on where the button that began it is gone or is pressed again: cut
 * off, nobody would erase the files of a session that did end.
 */
const alone = Effect.fnUntraced(function* (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly ending: Effect.Effect<void>
}): Effect.fn.Return<void> {
  const { ending, registry } = input
  if (registry.get(isLeaving)) return
  registry.set(isLeaving, true)
  const running = yield* ending.pipe(
    Effect.ensuring(Effect.sync(() => registry.set(isLeaving, false))),
    Effect.forkDetach({ startImmediately: true })
  )
  yield* Fiber.join(running)
})

const askBeforeSignOut = Effect.fnUntraced(function* <E>(input: Ending<E>): Effect.fn.Return<void> {
  if (input.get.registry.get(isLeaving)) return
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
  const { registry } = input.get
  const end = Effect.fnUntraced(function* ({
    unsent: said,
    view: departing
  }: Parameters<SignOutRequest["run"]>[0]): Effect.fn.Return<void> {
    const fence = yield* fenceSignOut(departing)
    // The person must know that files may stay before the session ends, and may then leave all the same.
    if (O.isNone(fence) && !said.unavailable) {
      registry.set(
        signOutConfirmation,
        O.some({ account: departing.email, unsent: { ...said, unavailable: true }, read, run })
      )
      return
    }
    const erase = O.match(fence, { onNone: () => Effect.succeed(true), onSome: (marked) => marked.erase })
    const release = O.match(fence, { onNone: () => Effect.void, onSome: (marked) => marked.release })
    if (!Eq.equals(departing.email, registry.get(sessionView).email)) return
    yield* input
      .run(
        Effect.gen(function* () {
          const erased = yield* erase
          if (!erased) toast.error("Offline files are locked. Cleanup will retry when you open the app again.")
          yield* forgetSignOutProgress(departing)
        })
      )
      .pipe(
        Effect.catch((problem) =>
          input
            .refused(problem)
            .pipe(
              Effect.andThen(takeBack({ registry, account: departing.email, release }).pipe(Effect.forkDetach)),
              Effect.asVoid
            )
        )
      )
  })
  const run: SignOutRequest["run"] = (request) => alone({ registry, ending: end(request) })
  if (!Eq.equals(view.email, registry.get(sessionView).email)) return
  if (asksFirst(unsent)) {
    input.get.set(signOutConfirmation, O.some({ account: view.email, unsent, read, run }))
    return
  }
  yield* run({ view, unsent })
})

/** What is unsent now, still said to be unsure where the person was told so: a mark that failed may well fail again. */
const stillUnsent = ({ now, previous }: { readonly now: UnsentProgress; readonly previous: UnsentProgress }) =>
  Struct.assign(now, { unavailable: now.unavailable || previous.unavailable })

const moreUnsent = ({ now, previous }: { readonly now: UnsentProgress; readonly previous: UnsentProgress }) =>
  now.files > previous.files || now.decisions > previous.decisions || (now.unavailable && !previous.unavailable)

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
    if (moreUnsent({ now, previous: unsent })) {
      get.set(signOutConfirmation, O.some({ account, read, run, unsent: now }))
      return
    }
    yield* run({ view, unsent: stillUnsent({ now, previous: unsent }) })
  })
)

/**
 * Finishes the removal of offline files that an earlier sign-out left behind, once this page knows who is signed in. A
 * browser without such files loads nothing for it.
 *
 * @category programs
 */
export const offlineCleanup = Atom.make((get) => {
  const view = get(sessionView)
  // While the server is asked again, and on a page whose account is gone, the view still shows the account from before.
  if (get(signedInAsked) || SessionView.guards.Loading(view) || O.isSome(view.error)) return Effect.void
  if (!keepsOfflineRecord()) return Effect.void
  return loadChunk(() => import("@/Offline/Cleanup.browser")).pipe(
    Effect.flatMap((module) => module.finishCleanup({ session: view, isLeaving: () => get.registry.get(isLeaving) })),
    Effect.ignore({ log: "Warn", message: "The browser could not finish removing offline files" })
  )
})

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
          }).pipe(Effect.onError(() => Effect.sync(() => toast.dismiss(switching))))
        }),
      refused: (problem) =>
        Effect.sync(() => toastError(problem, { lead: O.some(`Still signed in as ${target.from}.`) }))
    })
)

// Without a limit: the answer may still end the session, so nobody could say yet that the person is signed in.
const leavingSaid = (forgetProgress: Effect.Effect<void>) =>
  Effect.suspend(() => {
    const leaving = toast.loading("Signing out")
    return signOutAfter(forgetProgress).pipe(Effect.ensuring(Effect.sync(() => toast.dismiss(leaving))))
  })

/**
 * Signing out; a refusal is said, and the person stays signed in.
 * @category programs
 */
export const signOutSaid = Atom.fn((_: void, get) =>
  askBeforeSignOut({
    get,
    run: leavingSaid,
    refused: (problem) => Effect.sync(() => toastError(problem, { lead: O.some("You are still signed in.") }))
  })
)

/**
 * Signing out from the page that waits for a first organization. A refusal leaves the person where they are.
 * @category programs
 */
export const signOutHere = Atom.fn((_: void, get) =>
  askBeforeSignOut({
    get,
    run: leavingSaid,
    refused: (problem) =>
      Effect.logWarning("Signing out was refused").pipe(Effect.annotateLogs("error.type", problem.name))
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
