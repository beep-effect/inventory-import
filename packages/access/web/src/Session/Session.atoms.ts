/**
 * The session atoms share one request per page load. Signing in, creating or switching organization, and a server
 * response that invalidates the current session each trigger a fresh read. The first sign-in screen can draw while
 * `askSession` loads `decodeSession` alongside the request.
 *
 * **Details**
 *
 * A page belongs to one member. When a refresh finds an unexpected member, organization, or signed-out session,
 * the page stops writes and offers Reload. An intentional switch keeps the same member's per-organization reads,
 * so switching back can show the previous rows immediately. Tabs share the session cookie and use `changedKey` to
 * tell each other to refresh after a sign-in, sign-out, switch, or expiry. Returning to a tab also refreshes it.
 *
 * decision: 2026-11-19-atoms-the-reads-after-a-sign-out-or-a-switch
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { sharedStorage } from "@beep/browser/Storage"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import { Shipped, readerTags } from "@beep/locale/LocaleTag"

import { SessionState, actorOfSession } from "@inventory/access-contract/Session/SessionState.read"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { answeredFor, askedOfAnswer, memberOfAnswer } from "@inventory/client/Member.rules"
import { settledBeforeOwnSwitch } from "@inventory/client/Member.runtime"
import { readerLanguage, savedReaderZone } from "@inventory/client/Reader.atoms"
import { failureOf } from "@inventory/client/SayError.rules"
import type { Member } from "@inventory/kernel/Member"

import { auth } from "../Access/Auth.browser.ts"
import { authSentence } from "../Access/AuthWords.rules.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"
import { $I } from "../internal/identity.ts"
import { leavePage, rememberEnded, sayChanged, wasSignedIn } from "./Session.browser.ts"
import { changedKey } from "./Session.data.ts"
import type { SessionFailure } from "./Session.runtime.ts"
import { askSession, settled } from "./Session.runtime.ts"
import { OrganizationSwitch, SwitchStep } from "./values/OrganizationSwitch.value.ts"
import { SessionView } from "./values/SessionView.value.ts"
import { StalePage } from "./values/StalePage.value.ts"

/**
 * Holds the notice when the session no longer belongs to this page's member. The stale page stops reads and writes
 * and shows the notice with a Reload button.
 *
 * **Details**
 *
 * decision: 2026-11-29-a-stale-page-says-so-before-it-reloads
 *
 * @category constants
 */
export const stalePage: Atom.Writable<O.Option<StalePage>> = Atom.make<O.Option<StalePage>>(O.none()).pipe(
  Atom.keepAlive
)

/**
 * The person pressed Reload on a stale page: it is left for a fresh one, as whoever is signed in now.
 *
 * @category programs
 */
export const reloadStalePage = Atom.fnSync((_: void, get) => {
  O.map(get(stalePage), (stale) => {
    if (stale.ended) rememberEnded(stale.had)
    leavePage()
  })
})
/**
 * The switch of organization under way in this tab, from the person's press until the session has answered for the
 * organization they chose; none otherwise. What tells their own switch from another organization found (switched in
 * another tab), and what locks the picker (`switching`). Only the session's answer after Better Auth has answered ends
 * it (`answered`): a read already under way that settles meanwhile leaves it, so nothing is written mid-switch.
 */
const switchingTo = Atom.make<O.Option<OrganizationSwitch>>(O.none()).pipe(Atom.keepAlive)

/** The switch's own fiber, while it runs: a second pick waits for it instead of replacing it. */
const switchRun = Atom.make<O.Option<Fiber.Fiber<void, SwitchRefused | ChunkNotLoaded>>>(O.none()).pipe(Atom.keepAlive)

/**
 * Locks the organization picker from the press until the session confirms the chosen organization.
 *
 * **Details**
 *
 * decision: 2026-12-01-switching-organization-locks-until-the-session-answers
 *
 * @category getters
 */
export const switching: Atom.Atom<boolean> = Atom.map(switchingTo, O.isSome)

/** The email of the account signed in, whatever it acts as; none while nobody is. */
const emailOf = (state: SessionState): O.Option<AccountEmail> =>
  SessionState.guards.SignedOut(state) ? O.none() : O.some(state.email)

/** True when `answer` is the switch the person asked for: the same account, in the organization they chose. */
const isChosen = (input: {
  readonly before: O.Option<SessionState>
  readonly answer: SessionState
  readonly to: O.Option<string>
}): boolean =>
  O.exists(input.to, (to) => O.exists(actorOfSession(input.answer), (actor) => actor.organizationId === to)) &&
  input.before.pipe(
    O.flatMap(emailOf),
    O.exists((email) => O.contains(emailOf(input.answer), email))
  )
/**
 * Who is signed in, and as whom they act: one request (`GET /api/v1/identity/session`, always a 200), kept all tab.
 * Asked again while the page is a member's, an unexpected session change shows a stale-page notice. The page stays open and offers Reload as a
 * way out (`answeredFor`).
 *
 * @category getters
 */
export const session: Atom.Atom<AsyncResult.AsyncResult<SessionState, SessionFailure>> = Atom.make((get) => {
  const before = O.flatMap(get.self<AsyncResult.AsyncResult<SessionState, SessionFailure>>(), AsyncResult.value)
  const had = O.flatMap(before, actorOfSession)
  let language = O.none<Shipped>()
  let zone = O.none<DateTime.TimeZone.Named>()
  return askSession((resolved, savedZone) => {
    zone = savedZone
    language = O.some(resolved)
  }).pipe(
    Effect.flatMap((answer) => {
      // A read started before proof may see the temporary absence of a session cookie.
      // Resume refreshes the session once the challenge or restoration has settled.
      if (get.registry.get(confirmingAccount) && O.isSome(before)) return Effect.succeed(before.value)
      const leave = () => {
        if (SessionState.guards.SignedOut(answer)) rememberEnded(had)
        leavePage()
      }
      // A page that is one account's before it has a member (the screen that creates its first organization): anybody
      // else, or nobody, leaves it, so nothing typed there is there for them.
      if (
        O.exists(
          before,
          (state) => SessionState.guards.NoOrganization(state) && !O.contains(emailOf(answer), state.email)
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
        chosen: isChosen({
          before,
          answer,
          to: O.map(get.registry.get(switchingTo), (pending) => pending.to)
        }),
        // Said, not left: the page stays until the person presses Reload (`stalePage`).
        leave: () =>
          get.set(
            stalePage,
            SessionState.guards.Ready(answer)
              ? StalePage.cases.AnotherMember.makeOption({ had })
              : StalePage.cases.NoSession.makeOption({
                  ended: SessionState.guards.SignedOut(answer),
                  had
                })
          )
      })
    }),
    Effect.tap((answer) =>
      Effect.sync(() => {
        if (get.registry.get(confirmingAccount)) return
        // Ends the switch only once Better Auth has answered it: a read from before then is not its answer.
        get.set(
          switchingTo,
          O.filter(get.registry.get(switchingTo), (pending) => !SwitchStep.is.Answered(pending.step))
        )
        get.registry.set(savedReaderZone, zone)
        if (get.registry.get(readerLanguage) !== readerTags.preview)
          O.map(language, (tag) => showLanguage({ registry: get.registry, tag }))
        if (SessionState.guards.SignedOut(answer)) sharedStorage.remove("reader-language")
        settled(answer)
      })
    ),
    withPageContext
  )
}).pipe(Atom.keepAlive)

/**
 * The language selected for the signed-in reader.
 *
 * @category constants
 */
export { readerLanguage } from "@inventory/client/Reader.atoms"

/** Applies the same tag to the language selector and the document.
 *
 * @category programs
 */
export const showLanguage = ({
  registry,
  tag
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly tag: LocaleTag
}): void => {
  registry.set(readerLanguage, tag)
  if (tag !== readerTags.preview) sharedStorage.write("reader-language", tag)
  if (P.isNotNullish(globalThis.document?.documentElement)) document.documentElement.lang = tag
}

/**
 * The member this page is for: the session's, kept while the session is asked again and when it could not be read;
 * none before the first answer, while nobody is signed in, and with no organization.
 *
 * @category getters
 */
export const actor: Atom.Atom<O.Option<Member>> = Atom.map(session, (result) =>
  memberOfAnswer({ session: result, memberOf: actorOfSession })
)

/**
 * A successful account choice in this tab ends the previous account's page. The shell starts a clean
 * registry before showing the new account, so no draft, dialog or response crosses the switch.
 *
 * @category constants
 */
export const changedAccountHere = Atom.make(false).pipe(Atom.keepAlive)

/**
 * True while who is signed in is not known for certain: asked (again), not read, or the person is switching
 * organization. Nothing is written until it is.
 *
 * @category getters
 */
export const signedInAsked: Atom.Atom<boolean> = Atom.readable(
  (get) =>
    get(changedAccountHere) ||
    askedOfAnswer(get(session)) ||
    // While the organization left ends its work (`ending`), that work is still written as its member.
    O.exists(get(switchingTo), (pending) => !SwitchStep.is.Ending(pending.step))
)

const Some = S.Option(S.Unknown).pipe(
  S.refine(O.isSome),
  $I.annotate("Some", { description: "A present Option for the shell." })
)
const some = <A>(value: A): O.Some<A> => {
  const present = O.some(value)
  S.asserts(Some, present)
  return present
}
/**
 * The session as the shell reads it. The first time it is asked, and after the sign-in page has signed somebody in, it
 * reads as loading until it answers. Asked again while signed in, it keeps the account visible even without an organization. Settings stay
 * drawn, with whatever is being typed in it.
 *
 * @category getters
 */
export const sessionView: Atom.Atom<SessionView> = Atom.map(session, (result): SessionView => {
  const shown = result.pipe(
    AsyncResult.value,
    O.filter((answer) => !result.waiting || !SessionState.guards.SignedOut(answer))
  )
  const error = AsyncResult.isFailure(result) && !result.waiting ? failureOf(result.cause) : O.none()
  if (O.isNone(shown)) {
    return SessionView.cases.Loading.make({
      probablySignedOut: !wasSignedIn(),
      error
    })
  }
  return SessionState.match(shown.value, {
    SignedOut: ({ features }) => SessionView.cases.SignedOut.make({ features: some(features), error }),
    NoOrganization: ({ features, email, organizations }) =>
      SessionView.cases.NoOrganization.make({ features: some(features), email: some(email), organizations, error }),
    Ready: ({ features, email, organizations, actor }) =>
      SessionView.cases.Ready.make({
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
 *
 * @category programs
 */
export const refreshSession = Atom.fnSync((_: void, get) => {
  sayChanged()
  get.refresh(session)
})

/**
 * Finish a sign-in, current-session revocation or explicit browser-account selection. A sign-in from a signed-out page can keep
 * its registry. An existing account's page must release it. Other tabs still get the stale-page check.
 *
 * @category programs
 */
export const accountChangeCompleted = Atom.fnSync((_: void, get) => {
  if (O.isNone(get(sessionView).email)) return get.set(refreshSession, undefined)
  get.set(changedAccountHere, true)
  sayChanged()
})

/**
 * A fresh proof can temporarily clear the session cookie while the person opens an authenticator app.
 * The prompt checks the resulting identity before releasing the page.
 *
 * @category constants
 */
export const confirmingAccount = Atom.make(false).pipe(Atom.keepAlive)

/**
 * Asks who is signed in again whenever another tab of this browser says it may have changed, and when this tab is
 * shown, or gains focus, after it was hidden: the cookie is the browser's, not the tab's, and whoever pressed and read
 * here may not be who it names now. Until the answer comes nothing is written (`signedInAsked`), and the server refuses
 * a request named for another member than its cookie's (`pageMemberHeader`). Kept for the page's life.
 *
 * @category programs
 */
export const askedWhenChangedElsewhere: Atom.Atom<void> = Atom.readable((get) => {
  if (P.isUndefined(globalThis.window) || P.isUndefined(globalThis.document)) return
  const ask = () => {
    if (!get.registry.get(confirmingAccount)) get.registry.refresh(session)
  }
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
 * Better Auth refused a switch of organization.
 *
 * **Details**
 *
 * Better Auth refused a switch of organization. `reason` is the sentence the person reads: the app's for the refusal's
 * code (`authSentence`), never Better Auth's own text.
 *
 * @category errors
 */
export class SwitchRefused extends S.TaggedError<SwitchRefused, { readonly brand: unique symbol }>(
  $I.id("SwitchRefused")
)(
  "SwitchRefused",
  { reason: S.String.pipe(S.annotateKey({ description: "The app's sentence for the refusal" })) },
  { description: "Better Auth refused a switch of organization." }
) {}
export declare namespace SwitchRefused {
  /**
   * The refusal tag and the reason shown when an organization switch fails.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SwitchRefused"
    readonly reason: string
  }
}

/**
 * One switch, from the press to the session's answer, run in its own fiber: what the organization left ends first,
 * then Better Auth, then the session asked again. A refusal ends only the switch it belongs to.
 */
const switchTo = Effect.fnUntraced(function* ({
  organizationId,
  registry
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly organizationId: string
}): Effect.fn.Return<void, SwitchRefused | ChunkNotLoaded> {
  const attempt = OrganizationSwitch.make({ attempt: SecureRandom.uuidV4Unsafe(), to: organizationId, step: "Ending" })
  const owned = () => O.exists(registry.get(switchingTo), (now) => now.attempt === attempt.attempt)
  const stepTo = (step: SwitchStep) =>
    Effect.sync(() => {
      if (owned()) registry.set(switchingTo, O.some(OrganizationSwitch.make(Struct.assign(attempt, { step }))))
    })
  registry.set(switchingTo, O.some(attempt))
  yield* settledBeforeOwnSwitch(registry).pipe(
    Effect.andThen(stepTo("Asked")),
    Effect.andThen(
      auth
        .setActiveOrganization(organizationId)
        .pipe(
          Effect.catchTag("BetterAuthRefused", (refused) =>
            Effect.fail(SwitchRefused.make({ reason: authSentence({ refused, step: "Switch" }) }))
          )
        )
    ),
    // Refused, or failed, before Better Auth switched: this switch is over, and the picker opens again.
    Effect.onError(() =>
      Effect.sync(() => {
        if (owned()) registry.set(switchingTo, O.none())
      })
    ),
    Effect.andThen(stepTo("Answered"))
  )
  sayChanged()
  registry.refresh(session)
  // A session that cannot be read now is asked again by itself, and the switch is taken up then: its answer ends it.
  yield* AtomRegistry.getResult(registry, session, { suspendOnWaiting: true }).pipe(
    Effect.ignore({ log: "Debug", message: "The session could not be read after a switch; it is asked again" })
  )
}, withPageContext)

/**
 * Switches the session to another organization the person belongs to: the server checks the membership, then the
 * session is asked again and every read follows the new member. What must end first as the member of the organization
 * left (an upload's last request) ends before the switch is sent (`beforeOwnSwitch`); from then until the session has
 * answered nothing else is written (`signedInAsked`). From the press until the session answers the picker is locked
 * (`switching`), and the switch runs to its end in its own fiber: a second pick meanwhile waits for it and changes
 * nothing. Ends when the session has answered.
 *
 * @category programs
 */
export const switchOrganization = Atom.fn((organizationId: string, { registry }) =>
  // The registry, not this run's context: a second pick runs the atom again, and the switch goes on all the same.
  Effect.suspend(() =>
    O.match(registry.get(switchRun), {
      onSome: Fiber.join,
      onNone: () =>
        Effect.forkDetach(
          switchTo({ registry, organizationId }).pipe(
            Effect.ensuring(Effect.sync(() => registry.set(switchRun, O.none())))
          )
        ).pipe(
          Effect.tap((fiber) => Effect.sync(() => registry.set(switchRun, O.some(fiber)))),
          Effect.flatMap(Fiber.join)
        )
    })
  )
)
