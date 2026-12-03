/**
 * Who is signed in, as atoms, read through the browser HTTP boundary: this module is in the sign-in screen's first
 * download, without the API client or contract. The answer is decoded by a module of its own
 * (./internal/Session.decode.ts), asked for by the session atom beside its first request. The rule this file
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

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClientError from "effect/http/HttpClientError"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { betterAuthClient } from "@beep/better-auth/Client"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { Credentials } from "@beep/better-auth/ClientSchema"
import { pageRuntime } from "@beep/browser/PageRuntime.runtime"
import { sharedStorage, tabStorage } from "@beep/browser/Storage.browser"

import { SessionState, SessionStatus, actorOfSession } from "@inventory/access-contract/Session/SessionState.read"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { forgetReads } from "@inventory/client/Api.runtime"
import { forgetEarly } from "@inventory/client/Early.browser"
import { request } from "@inventory/client/Http.browser"
import { answeredFor, askedOfAnswer, keyOfMember, memberOfAnswer } from "@inventory/client/Member.rules"
import { settledBeforeOwnSwitch } from "@inventory/client/Member.runtime"
import { failureOf } from "@inventory/client/SayError.rules"
import { NotSignedInCause } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import { leaveApp, navigate } from "@inventory/ui/Route.browser"

import { withPageContext } from "./Access/PageContext.runtime.ts"
import { $AccessWebId } from "./internal/identity.ts"

const $I = $AccessWebId.create("Session")

const loadDecoder = Effect.tryPromise({
  try: () => import("./internal/Session.decode.ts"),
  catch: (cause) => sessionFailure(cause)
}).pipe(Effect.withSpan("Session.loadDecoder"))

let decoder: O.Option<Fiber.Fiber<typeof import("./internal/Session.decode.ts"), SessionFailure>> = O.none()

/** Owned by the first session read, after the app installs its runtime and before the request is made. */
const startDecoder = () => {
  if (O.isSome(decoder)) return decoder.value
  const started = pageRuntime().runFork(loadDecoder)
  decoder = O.some(started)
  return started
}

/** What the app tells the session once, before anything is drawn. */
type SessionSetup = {
  /** Where the browser asks who is signed in: the session endpoint under the app's API prefix. */
  readonly sessionPath: string
  /**
   * Started the moment a member is known, or likely, to be signed in: the app's first screen (its code and data),
   * so it is on its way before the session answer is decoded. Safe to call more than once.
   */
  readonly onSignedIn: () => void
}

let setup: SessionSetup = { sessionPath: "/api/v1/identity/session", onSignedIn: () => {} }

/**
 * Tells the session where it is asked and what to start for a signed-in member. Called once by the app, as its first
 * module loads. If this browser was signed in last time, the first screen is started at once.
 */
export const configureSession = (options: SessionSetup): void => {
  setup = options
  // Someone was signed in here last time, so they most likely still are: the app's first screen is asked for now,
  // beside the session (which index.html preloads), instead of after its answer.
  if (wasSignedIn()) options.onSignedIn()
}

const signedInKey = "signed-in"
const signedOutKey = "signed-out-here"

/** A flag kept in storage: the word "yes" while it is set, and no key at all while it is not. */
const StoredFlag = S.Option(S.String).pipe(
  S.decodeTo(
    S.Boolean,
    SchemaTransformation.transform({
      decode: O.contains("yes"),
      encode: (set: boolean): O.Option<string> => (set ? O.some("yes") : O.none())
    })
  ),
  $I.annoteSchema("StoredFlag", { description: "A flag kept in storage: yes while set, no key while not." })
)
const readFlag = S.decodeOption(StoredFlag)
const flagText = S.encodeOption(StoredFlag)

/**
 * Whether this browser was signed in when it last asked. It decides only what is drawn before the session answer
 * comes (the sign-in page at once, or a placeholder for the app); it grants nothing, and the answer always wins.
 */
export const wasSignedIn = (): boolean => O.contains(readFlag(sharedStorage.read(signedInKey)), true)

// Private windows can refuse storage: the placeholder is then drawn until the answer comes.
const rememberSignedIn = (signedIn: boolean) =>
  O.match(O.flatten(flagText(signedIn)), {
    onNone: () => sharedStorage.remove(signedInKey),
    onSome: (text) => sharedStorage.write(signedInKey, text)
  })

/**
 * Whether the person signed out in this tab. Development signs a visitor in as the first test account on its own
 * (the app's sign-in gate); after a sign-out it does not, so the sign-in page can be seen and another account chosen there.
 */
export const signedOutHere = (): boolean => O.contains(readFlag(tabStorage.read(signedOutKey)), true)

// Without storage a sign-out in development is followed by the first test account again: nothing is lost.
const rememberSignedOut = (signedOut: boolean) =>
  O.match(O.flatten(flagText(signedOut)), {
    onNone: () => tabStorage.remove(signedOutKey),
    onSome: (text) => tabStorage.write(signedOutKey, text)
  })

/**
 * Said in localStorage each time who is signed in changes in this tab on purpose (a sign-in, a sign-out, a switch of
 * organization) or is found ended: the other tabs of the browser hear it (the `storage` event) and ask who is signed in
 * again (`askedWhenChangedElsewhere`). Its value is new each time, and means nothing else.
 */
export const changedKey = "inventory:signed-in-changed"

/** Tells the other tabs of this browser that who is signed in may have changed. */
const sayChanged = (): void => {
  // Storage refused: the other tabs ask again when they are next shown.
  sharedStorage.write(changedKey, SecureRandom.uuidV4Unsafe())
}

const endedKey = "session-ended"

/** The two lines kept when a session ends: whose it was (none before joining an organization), and where they were. */
const EndedSession = S.String.pipe(
  S.decodeTo(
    S.Struct({
      of: S.Option(S.String).pipe(
        S.annotateKey({ description: "The previous member's key; none before joining an organization" })
      ),
      at: S.String.pipe(S.annotateKey({ description: "The address of the page that was left" }))
    }),
    SchemaTransformation.transform({
      decode: (text) => {
        const parts = Str.split(text, "\n")
        return {
          of: O.filter(A.get(parts, 0), Str.isNonEmpty),
          at: O.match(A.get(parts, 1), { onNone: () => "", onSome: identity })
        }
      },
      encode: ({ of, at }) => `${O.getOrElse(of, () => "")}\n${at}`
    })
  ),
  $I.annoteSchema("EndedSession", { description: "The two lines kept when a session ends." })
)
const readEnded = S.decodeOption(EndedSession)
const writeEnded = S.encodeOption(EndedSession)
const ReturnPath = S.String.check(S.isPattern(/^\/(?!\/)/))

/**
 * A member's session was found ended on this page: kept for the sign-in page of this tab, which says so, with where
 * they were, for them alone. Two lines: the member, and the address.
 */
const rememberEnded = (who: O.Option<Member>) => {
  sayChanged()
  // Without storage the sign-in page says nothing, and signing in again lands on the first screen. Where the page has
  // no address to read (no window), nothing is kept either.
  O.liftThrowable(() => `${window.location.pathname}${window.location.search}`)().pipe(
    O.flatMap((at) => writeEnded({ of: O.liftPredicate(keyOfMember(who), Str.isNonEmpty), at })),
    O.map((stored) => tabStorage.write(endedKey, stored))
  )
}

/** Whether this tab's last page was left because its member's session had ended. */
export const sessionEnded = (): boolean => O.isSome(tabStorage.read(endedKey))

/** Where `who` was when their session ended in this tab, taken once; none for anybody else, who lands on the first screen. */
const takeEnded = (who: O.Option<Member>): O.Option<string> => {
  const kept = tabStorage.read(endedKey)
  // Where the browser refuses to forget it, it is not taken: nothing is said, and the first screen is the landing.
  if (O.isNone(tabStorage.remove(endedKey))) return O.none()
  return kept.pipe(
    O.flatMap(readEnded),
    O.filter(({ of }) => O.contains(of, keyOfMember(who))),
    O.flatMap(({ at }) => S.decodeOption(ReturnPath)(at))
  )
}

/**
 * Leaves this page for a fresh one, on purpose: nothing asks first, the previous person's reads leave memory, and a
 * browser that brings the page back as it was (its back button) loads it again instead.
 */
const leavePage = (): void => {
  forgetReads()
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.reload()
  })
  leaveApp("/")
}

/** The page's session ended or lost its organization. */
export class StaleNoSession extends S.Opaque<StaleNoSession, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.tag(NotSignedInCause.Enum["no session"]),
    ended: S.Boolean.pipe(S.annotateKey({ description: "Whether reload keeps the session-ended marker" })),
    had: S.Option(Member).pipe(S.annotateKey({ description: "The member who owned the outgoing page, if any" }))
  }).pipe($I.annoteSchema("StaleNoSession", { description: "The page's session ended or lost its organization." }))
) {}

/** A stale page with no session, as encoded. */
export declare namespace StaleNoSession {
  export interface Encoded {
    readonly cause: "no session"
    readonly ended: boolean
    readonly had: O.Option<Member.Encoded>
  }
}

/** The browser's session now belongs to another member. */
export class StaleAnotherMember extends S.Opaque<StaleAnotherMember, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.tag(NotSignedInCause.Enum["another member"]),
    ended: S.tag(false).pipe(
      S.annotateKey({ description: "Reload never keeps a session-ended marker for a different member" })
    ),
    had: S.Option(Member).pipe(S.annotateKey({ description: "The member who owned the outgoing page, if any" }))
  }).pipe(
    $I.annoteSchema("StaleAnotherMember", { description: "The browser's session now belongs to another member." })
  )
) {}

/** A stale page with another member, as encoded. */
export declare namespace StaleAnotherMember {
  export interface Encoded {
    readonly cause: "another member"
    readonly ended: false
    readonly had: O.Option<Member.Encoded>
  }
}

/** Why a page is no longer its member's. `had` is who the page was for. */
export const StalePage = NotSignedInCause.mapMembers(() => Tuple.make(StaleNoSession, StaleAnotherMember)).pipe(
  S.toTaggedUnion("cause"),
  $I.annoteSchema("StalePage", { description: "Why a page is no longer its member's." })
)

/** Why a page is stale and who it belonged to. */
export type StalePage = typeof StalePage.Type

/** The stale page as its schema encodes it. */
export declare namespace StalePage {
  export type Encoded = StaleNoSession.Encoded | StaleAnotherMember.Encoded
}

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
 * The session answer could not be read (not a 200, or not a session). Said as "Something went wrong" with what to
 * do; a network failure stays the HTTP client's own error, said as "could not be reached".
 */
export class SessionUnreadable extends S.TaggedError<SessionUnreadable, { readonly brand: unique symbol }>()(
  "SessionUnreadable",
  {},
  $I.annote("SessionUnreadable", { description: "The session answer could not be read." })
) {}
/** `SessionUnreadable` encoded. */
export declare namespace SessionUnreadable {
  export interface Encoded {
    readonly _tag: "SessionUnreadable"
  }
}

/** Why the session is not known: the network, or an answer that is not a session. */
export type SessionFailure = HttpClientError.HttpClientError | SessionUnreadable

/** What a rejected step of the session's read means: the network's error as itself, anything else an unreadable answer. */
const sessionFailure = (cause: unknown): SessionFailure =>
  HttpClientError.isHttpClientError(cause) ? cause : SessionUnreadable.make({})

/** Reads the native response body under a lock owned by this session read. */
const readSessionBody = (body: ReadableStream<Uint8Array>): Effect.Effect<string, SessionFailure> =>
  Effect.acquireUseRelease(
    Effect.try({ try: () => body.getReader(), catch: sessionFailure }),
    Effect.fnUntraced(function* (reader): Effect.fn.Return<string, SessionFailure> {
      const decoder = new TextDecoder()
      const read = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, SessionFailure> {
        const { done, value } = yield* Effect.tryPromise({ try: () => reader.read(), catch: sessionFailure })
        if (done) return text + decoder.decode()
        const chunk = yield* Effect.try({
          try: () => decoder.decode(value, { stream: true }),
          catch: sessionFailure
        })
        return yield* read(text + chunk)
      })
      return yield* read("")
    }),
    (reader, exit) => {
      const release = Effect.sync(() => reader.releaseLock())
      return Exit.hasInterrupts(exit)
        ? Effect.tryPromise({ try: () => reader.cancel(), catch: sessionFailure }).pipe(
            // Start cancellation under the lock, then release it while the source finishes cleanup.
            Effect.forkScoped({ startImmediately: true }),
            Effect.ensuring(release),
            Effect.flatMap(Fiber.join),
            Effect.ignore({ log: "Debug", message: "The interrupted session response body could not be cancelled" }),
            Effect.scoped
          )
        : release
    }
  )

/** One GET of the session, decoded; remembers whether someone is signed in. */
// index.html preloads this address, so the answer is usually on its way before this code runs.
const askSession: Effect.Effect<SessionState, SessionFailure> = Effect.suspend(() => {
  const reader = startDecoder()
  return request(setup.sessionPath, { credentials: "same-origin" }).pipe(
    Effect.flatMap((response) => {
      if (response.ok) {
        return O.match(O.fromNullOr(response.body), { onNone: () => Effect.succeed(""), onSome: readSessionBody })
      }
      const cancel = O.match(O.fromNullOr(response.body), {
        onNone: () => Effect.void,
        onSome: (body) =>
          Effect.tryPromise({ try: () => body.cancel(), catch: sessionFailure }).pipe(
            Effect.ignore({ log: "Debug", message: "The unreadable session response body could not be cancelled" })
          )
      })
      return cancel.pipe(Effect.andThen(Effect.fail(SessionUnreadable.make({}))))
    }),
    Effect.flatMap((text) =>
      Effect.flatMap(Fiber.join(reader), ({ decodeSession }) => Effect.mapError(decodeSession(text), sessionFailure))
    ),
    Effect.tap((answer) => Effect.sync(() => rememberSignedIn(!SessionState.guards["signed-out"](answer))))
  )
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

/** The answer is this page's: starts or drops the first screen, and takes the person back to where their session ended. */
const settled = (answer: SessionState): void => {
  // Not signed in: whatever the hint asked for was asked for the wrong person, and no screen may take it.
  if (!SessionState.guards.ready(answer)) return forgetEarly()
  O.map(takeEnded(actorOfSession(answer)), (at) => navigate(at, { replace: true }))
  // Signed in: the workspace's code and the first screen's data, if the hint did not start them.
  setup.onSignedIn()
}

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

const absent = (description: string) =>
  S.OptionFromNullOr(S.Never).pipe(S.annotateKey({ description }), S.withConstructorDefault(Effect.succeedNone))
const presentEmail = S.OptionFromNullOr(AccountEmail).pipe(
  S.refine(O.isSome),
  S.annotateKey({ description: "The signed-in account's email" })
)
const presentFeatures = S.OptionFromNullOr(SignInFeatures).pipe(
  S.refine(O.isSome),
  S.annotateKey({ description: "The sign-in options from the session answer" })
)
const presentActor = S.OptionFromNullOr(Member).pipe(
  S.refine(O.isSome),
  S.annotateKey({ description: "The member for whom the workspace is drawn" })
)
const noOrganizations = S.Tuple([]).pipe(
  S.annotateKey({ description: "No organizations are available to the shell" }),
  S.withConstructorDefault(Effect.succeed<readonly []>([]))
)
const organizations = S.Array(OrganizationChoice).pipe(
  S.annotateKey({ description: "The signed-in account's organization choices" })
)
const viewError = S.OptionFromNullOr(S.Unknown).pipe(
  S.annotateKey({ description: "A failed session read, which may accompany the last answer retained on screen" })
)
const answeredView = {
  probablySignedOut: S.tag(false).pipe(S.annotateKey({ description: "An answer replaces the loading hint" })),
  error: viewError
}

class LoadingView extends S.Opaque<LoadingView, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("loading"),
    probablySignedOut: S.Boolean.pipe(
      S.annotateKey({ description: "While loading, the browser has no record of being signed in" })
    ),
    error: viewError,
    actor: absent("No member is available to the shell"),
    email: absent("No account email is available to the shell"),
    organizations: noOrganizations,
    features: absent("Sign-in options have yet to be read")
  }).pipe($I.annoteSchema("LoadingView", { description: "The shell while it waits for a session answer." }))
) {}

const answeredViews = SessionStatus.mapMembers(
  Tuple.evolve([
    (status) =>
      S.Struct({
        ...answeredView,
        status: S.tag(status.literal),
        actor: absent("No member is available to the shell"),
        email: absent("No account email is available to the shell"),
        organizations: noOrganizations,
        features: presentFeatures
      }),
    (status) =>
      S.Struct({
        ...answeredView,
        status: S.tag(status.literal),
        actor: absent("No member is available to the shell"),
        email: presentEmail,
        organizations,
        features: presentFeatures
      }),
    (status) =>
      S.Struct({
        ...answeredView,
        status: S.tag(status.literal),
        actor: presentActor,
        email: presentEmail,
        organizations,
        features: presentFeatures
      })
  ])
)

/** The shell's view of the session, with a refresh error kept independently of the displayed answer. */
export const SessionView = S.Union([LoadingView, ...answeredViews.members]).pipe(
  S.toTaggedUnion("status"),
  $I.annoteSchema("SessionView", { description: "The session state as the shell draws it, including loading." })
)

/** The session as the shell draws it. */
export type SessionView = typeof SessionView.Type

/** The shell view as its schema encodes it. */
export declare namespace SessionView {
  export type Encoded =
    | {
        readonly status: "loading"
        readonly actor: null
        readonly email: null
        readonly organizations: readonly []
        readonly features: null
        readonly probablySignedOut: boolean
        readonly error: unknown
      }
    | {
        readonly status: "signed-out"
        readonly actor: null
        readonly email: null
        readonly organizations: readonly []
        readonly features: SignInFeatures.Encoded | null
        readonly probablySignedOut: false
        readonly error: unknown
      }
    | {
        readonly status: "no-organization"
        readonly actor: null
        readonly email: AccountEmail.Encoded | null
        readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
        readonly features: SignInFeatures.Encoded | null
        readonly probablySignedOut: false
        readonly error: unknown
      }
    | {
        readonly status: "ready"
        readonly actor: Member.Encoded | null
        readonly email: AccountEmail.Encoded | null
        readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
        readonly features: SignInFeatures.Encoded | null
        readonly probablySignedOut: false
        readonly error: unknown
      }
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

/**
 * Signs in as another account (a test account, from the person's menu): out of this one, into that one, then a full
 * reload, so nothing the previous person saw stays in memory. A sign-out Better Auth refused does not stop it: the
 * sign-in that follows replaces the session either way.
 */
export const signInAs = Effect.fn("Session.signInAs")(function* (
  account: Credentials.Encoded
): Effect.fn.Return<void, BetterAuthRefused> {
  yield* betterAuthClient.signOut.pipe(
    Effect.ignore({ log: "Warn", message: "Signing out before signing in as another account was refused" }),
    Effect.andThen(betterAuthClient.signIn(Credentials.make(account))),
    Effect.andThen(
      Effect.sync(() => {
        rememberSignedOut(false)
        sayChanged()
        leavePage()
      })
    )
  )
})

/** Signs out, then a full reload: nothing the previous person saw stays in memory for the next one. */
export const signOut: Effect.Effect<void, BetterAuthRefused> = betterAuthClient.signOut.pipe(
  Effect.andThen(
    Effect.sync(() => {
      rememberSignedIn(false)
      rememberSignedOut(true)
      sayChanged()
      leavePage()
    })
  )
)

/**
 * Signs in with an email and a password through Better Auth's own sign-in: a real session, the one the sign-in page
 * makes. For the app's development sign-in as the first test account; the page then asks who is signed in again.
 */
export const signInWithPassword = Effect.fn("Session.signInWithPassword")(function* (
  account: Credentials.Encoded
): Effect.fn.Return<void, BetterAuthRefused> {
  yield* betterAuthClient.signIn(Credentials.make(account))
})
