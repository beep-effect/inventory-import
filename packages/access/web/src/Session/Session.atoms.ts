/**
 * Who is signed in, as atoms, read through the browser HTTP boundary: this module is in the sign-in screen's first
 * download, without the API client or contract. The answer is read by `askSession` (./Session.runtime.ts) and decoded
 * by a module of its own (./SessionDecode.rules.ts), asked for beside the first request. The rule this file
 * protects: the session is asked for once per page load and shared; it is asked again after signing in, creating an
 * organization, switching organization, and when the server says this page's idea of who is signed in is out of date.
 * One page is one member's: asked again, the page keeps the member it had, and an answer that is somebody else, another
 * organization or nobody leaves the page (a full page load, as signing out is), so nothing a person typed, chose or
 * read is there for whoever is next. Only the person's own switch of organization goes on without one, as Benjamin
 * decided (2026-11-19, "atoms, the reads after a sign-out or a switch"): a switch back shows the rows at once. Every tab
 * of the browser shares one session cookie, so each sign-in, sign-out, switch and session found ended is said to the
 * other tabs (`changedKey` in localStorage), and each of them asks again at once, as it does when it is shown again.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { betterAuthClient } from "@beep/better-auth/Client"

import { SessionState, actorOfSession } from "@inventory/access-contract/Session/SessionState.read"
import { answeredFor, askedOfAnswer, memberOfAnswer } from "@inventory/client/Member.rules"
import { settledBeforeOwnSwitch } from "@inventory/client/Member.runtime"
import { failureOf } from "@inventory/client/SayError.rules"
import type { Member } from "@inventory/kernel/Member"

import { withPageContext } from "../Access/PageContext.runtime.ts"
import { $AccessWebId } from "../internal/identity.ts"
import { leavePage, rememberEnded, sayChanged, wasSignedIn } from "./Session.browser.ts"
import { changedKey } from "./Session.data.ts"
import type { SessionFailure } from "./Session.runtime.ts"
import { askSession, settled } from "./Session.runtime.ts"
import { SessionView } from "./values/SessionView.value.ts"
import { StalePage } from "./values/StalePage.value.ts"

const $I = $AccessWebId.create("Session")

/**
 * Set once the session's answer is not this page's member any more (Benjamin, 2026-11-29: a stale page says so before
 * it reloads). The page stays as it is, asks and writes nothing as whoever is signed in now, and shows the sentence
 * with a Reload button; none while the page is its member's.
 */
export const stalePage: Atom.Writable<O.Option<StalePage>> = Atom.make<O.Option<StalePage>>(O.none()).pipe(
  Atom.keepAlive
)

/** The person pressed Reload on a stale page: it is left for a fresh one, as whoever is signed in now. */
export const reloadStalePage = Atom.fnSync((_: void, get) => {
  O.map(get(stalePage), (stale) => {
    if (stale.ended) rememberEnded(stale.had)
    leavePage()
  })
})
/**
 * The organization the person is switching to in this tab, from their press until the session has answered; none
 * otherwise. What tells their own switch from another organization found (switched in another tab).
 */
const switchingTo = Atom.make<O.Option<string>>(O.none()).pipe(Atom.keepAlive)

/** The email of the account signed in, whatever it acts as; none while nobody is. */
const emailOf = (state: SessionState): O.Option<string> =>
  SessionState.guards["signed-out"](state) ? O.none() : O.some(state.email)

/** True when `answer` is the switch the person asked for: the same account, in the organization they chose. */
const isChosen = (input: {
  readonly before: O.Option<SessionState>
  readonly answer: SessionState
  readonly to: O.Option<string>
}): boolean =>
  O.exists(input.to, (to) => O.exists(actorOfSession(input.answer), (actor) => actor.organizationId === to)) &&
  O.exists(O.flatMap(input.before, emailOf), (email) => O.contains(emailOf(input.answer), email))
/**
 * Who is signed in, and as whom they act: one request (`GET /api/v1/identity/session`, always a 200), kept all tab.
 * Asked again while the page is a member's, it goes on being asked when the answer is anybody else: the page is on its
 * way out (`answeredFor`).
 */
export const session: Atom.Atom<AsyncResult.AsyncResult<SessionState, SessionFailure>> = Atom.make((get) => {
  const before = O.flatMap(get.self<AsyncResult.AsyncResult<SessionState, SessionFailure>>(), AsyncResult.value)
  const had = O.flatMap(before, actorOfSession)
  return askSession.pipe(
    Effect.flatMap((answer) => {
      const leave = () => {
        if (SessionState.guards["signed-out"](answer)) rememberEnded(had)
        leavePage()
      }
      // A page that is one account's before it has a member (the screen that creates its first organization): anybody
      // else, or nobody, leaves it, so nothing typed there is there for them.
      if (
        O.exists(
          before,
          (state) => SessionState.guards["no-organization"](state) && !O.contains(emailOf(answer), state.email)
        )
      ) {
        return Effect.sync(leave).pipe(Effect.andThen(Effect.never))
      }
      return answeredFor({
        answer,
        before: had,
        after: actorOfSession(answer),
        // Read as the answer comes, not as it was asked: a switch pressed while this was already asked is the
        // person's own all the same.
        chosen: isChosen({ before, answer, to: get.registry.get(switchingTo) }),
        // Said, not left: the page stays until the person presses Reload (`stalePage`).
        leave: () =>
          get.set(
            stalePage,
            SessionState.guards.ready(answer)
              ? StalePage.cases["another member"].makeOption({ had })
              : StalePage.cases["no session"].makeOption({
                  ended: SessionState.guards["signed-out"](answer),
                  had
                })
          )
      })
    }),
    Effect.tap((answer) =>
      Effect.sync(() => {
        get.set(switchingTo, O.none())
        settled(answer)
      })
    ),
    withPageContext
  )
}).pipe(Atom.keepAlive)

/**
 * The member this page is for: the session's, kept while the session is asked again and when it could not be read;
 * none before the first answer, while nobody is signed in, and with no organization.
 */
export const actor: Atom.Atom<O.Option<Member>> = Atom.map(session, (result) =>
  memberOfAnswer({ session: result, memberOf: actorOfSession })
)

/**
 * True while who is signed in is not known for certain: asked (again), not read, or the person is switching
 * organization. Nothing is written until it is.
 */
export const signedInAsked: Atom.Atom<boolean> = Atom.readable(
  (get) => askedOfAnswer(get(session)) || O.isSome(get(switchingTo))
)

const Some = S.Option(S.Unknown).pipe(
  S.refine(O.isSome),
  $I.annoteSchema("Some", { description: "A present Option for the shell." })
)
const some = <A>(value: A): O.Some<A> => {
  const present = O.some(value)
  S.asserts(Some, present)
  return present
}
/**
 * The session as the shell reads it. The first time it is asked, and after the sign-in page has signed somebody in, it
 * reads as loading until it answers. Asked again while a member is known, it reads as that member: the workspace stays
 * drawn, with whatever is being typed in it.
 */
export const sessionView: Atom.Atom<SessionView> = Atom.map(session, (result): SessionView => {
  const shown = O.filter(AsyncResult.value(result), (answer) => !result.waiting || SessionState.guards.ready(answer))
  const error = AsyncResult.isFailure(result) && !result.waiting ? failureOf(result.cause) : O.none()
  if (O.isNone(shown)) {
    return SessionView.cases.loading.make({
      probablySignedOut: !wasSignedIn(),
      error
    })
  }
  return SessionState.match(shown.value, {
    "signed-out": ({ features }) => SessionView.cases["signed-out"].make({ features: some(features), error }),
    "no-organization": ({ features, email, organizations }) =>
      SessionView.cases["no-organization"].make({ features: some(features), email: some(email), organizations, error }),
    ready: ({ features, email, organizations, actor }) =>
      SessionView.cases.ready.make({
        features: some(features),
        email: some(email),
        organizations,
        actor: some(actor),
        error
      })
  })
})

/**
 * Asks who is signed in again, for a new member (after signing in or creating an organization): every read of the
 * API follows the member, so nothing else has to be emptied.
 */
export const refreshSession = Atom.fnSync((_: void, get) => {
  sayChanged()
  get.refresh(session)
})

/**
 * Asks who is signed in again whenever another tab of this browser says it may have changed, and when this tab is
 * shown, or gains focus, after it was hidden: the cookie is the browser's, not the tab's, and whoever pressed and read
 * here may not be who it names now. Until the answer comes nothing is written (`signedInAsked`), and the server refuses
 * a request named for another member than its cookie's (`pageMemberHeader`). Kept for the page's life.
 */
export const askedWhenChangedElsewhere: Atom.Atom<void> = Atom.readable((get) => {
  if (P.isUndefined(globalThis.window) || P.isUndefined(globalThis.document)) return
  const ask = () => get.registry.refresh(session)
  const away = { hidden: document.visibilityState === "hidden" }
  const back = () => {
    if (!away.hidden) return
    away.hidden = false
    ask()
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === changedKey) ask()
  }
  const onVisibility = () => {
    if (document.visibilityState === "hidden") away.hidden = true
    else back()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener("focus", back)
  document.addEventListener("visibilitychange", onVisibility)
  get.addFinalizer(() => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener("focus", back)
    document.removeEventListener("visibilitychange", onVisibility)
  })
})

/**
 * Better Auth refused a switch of organization. Its sentence is kept as `message`, for whoever is debugging; the toast
 * says the general sentence, as it did before.
 */
export class SwitchRefused extends S.TaggedError<SwitchRefused, { readonly brand: unique symbol }>()(
  "SwitchRefused",
  { message: S.String },
  $I.annote("SwitchRefused", { description: "Better Auth refused a switch of organization." })
) {}
/** `SwitchRefused` encoded. */
export declare namespace SwitchRefused {
  export interface Encoded {
    readonly _tag: "SwitchRefused"
    readonly message: string
  }
}

/**
 * Switches the session to another organization the person belongs to: the server checks the membership, then the
 * session is asked again and every read follows the new member. What must end first as the member of the organization
 * left (an upload's last request) ends before the switch is sent (`beforeOwnSwitch`); from then until the session has
 * answered nothing else is written (`signedInAsked`). Ends when the session has answered.
 */
export const switchOrganization = Atom.fn((organizationId: string, get) =>
  settledBeforeOwnSwitch(get.registry).pipe(
    Effect.andThen(Effect.sync(() => get.set(switchingTo, O.some(organizationId)))),
    Effect.andThen(
      betterAuthClient.setActiveOrganization(organizationId).pipe(
        Effect.mapError((refused) =>
          SwitchRefused.make({
            message: O.match(refused.sentence, {
              onNone: () => "The organization was not opened.",
              onSome: (sentence) => sentence
            })
          })
        )
      )
    ),
    Effect.tapError(() => Effect.sync(() => get.set(switchingTo, O.none()))),
    Effect.andThen(() => {
      sayChanged()
      // Said again: an answer that came meanwhile (the session asked again for another reason) ended it.
      get.set(switchingTo, O.some(organizationId))
      get.refresh(session)
      // A session that cannot be read now is asked again by itself, and the switch is taken up then.
      return AtomRegistry.getResult(get.registry, session, { suspendOnWaiting: true }).pipe(
        Effect.ignore({ log: "Debug", message: "The session could not be read after a switch; it is asked again" })
      )
    }),
    withPageContext
  )
)
