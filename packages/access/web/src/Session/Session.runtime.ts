/**
 * The session runtime holds the configuration passed to `configureSession`. Each `askSession` starts the request
 * and loads `decodeSession` together, so the sign-in screen can draw before the contract and decoder arrive.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpClientError from "effect/http/HttpClientError"

import { pageRuntime } from "@beep/browser/PageRuntime"
import { Shipped } from "@beep/locale/LocaleTag"
import { timeZoneHeader } from "@beep/locale/ReaderRequest"

import { SessionState, actorOfSession } from "@inventory/access-contract/Session/SessionState.read"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { forgetEarly } from "@inventory/client/Early.browser"
import { request } from "@inventory/client/Http.browser"
import { navigate } from "@inventory/ui/Route.browser"

import { leavingSignIn } from "../SignIn/SignInAddress.rules.ts"
import { $I } from "../internal/identity.ts"
import { rememberSignedIn, takeEnded, wasSignedIn } from "./Session.browser.ts"

let decoder: O.Option<Fiber.Fiber<typeof import("./SessionDecode.rules.ts"), SessionFailure>> = O.none()

// A decoder that did not load is the page being older than the server (a deploy replaced its chunk): said as a newer
// version with Reload (`ChunkNotLoaded`), and forgotten, so the next read asks for it again.
const loadDecoder = loadChunk(() => import("./SessionDecode.rules.ts")).pipe(
  Effect.tapError(() =>
    Effect.sync(() => {
      decoder = O.none()
    })
  ),
  Effect.withSpan("Session.loadDecoder")
)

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
  /** Starts workspace state only after the page has a member. */
  readonly onSettledMember?: () => void
}

let setup: SessionSetup = { sessionPath: "/api/v1/identity/session", onSignedIn: () => {} }

/**
 * Tells the session where it is asked and what to start for a signed-in member. Called once by the app, as its first
 * module loads. If this browser was signed in last time, the first screen is started at once.
 *
 * @category programs
 */
export const configureSession = (options: SessionSetup): void => {
  setup = options
  // Someone was signed in here last time, so they most likely still are: the app's first screen is asked for now,
  // beside the first session request, before its answer.
  if (wasSignedIn()) options.onSignedIn()
}

/**
 * The session answer could not be read.
 *
 * **Details**
 *
 * The session answer could not be read (not a 200, or not a session). Said as "Something went wrong" with what to
 * do; a network failure stays the HTTP client's own error, said as "could not be reached".
 *
 * @category errors
 */
export class SessionUnreadable extends S.TaggedError<SessionUnreadable, { readonly brand: unique symbol }>(
  $I.id("SessionUnreadable")
)("SessionUnreadable", {}, { description: "The session answer could not be read." }) {}
export declare namespace SessionUnreadable {
  /**
   * The tag that identifies a response the session decoder could not read.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SessionUnreadable"
  }
}

/**
 * Why the session is not known: the network, an answer that is not a session, or its decoder's code not loaded.
 *
 * @category models
 */
export type SessionFailure = HttpClientError.HttpClientError | SessionUnreadable | ChunkNotLoaded

/** What a rejected step of the session's read means: the network's error as itself, anything else an unreadable answer. */
const sessionFailure = (cause: unknown): SessionFailure =>
  HttpClientError.isHttpClientError(cause) ? cause : SessionUnreadable.make({})

/**
 * How long a session read waits for a response body it no longer reads to be cancelled: a source that never settles its
 * `cancel()` would otherwise hold the read (and an interrupted one would never end). Past it the body is left to the
 * browser, which drops it with the response.
 */
const cancelBound = Duration.seconds(1)

/** A body's cancellation, waited for no longer than `cancelBound`; its failure or its time running out are said at Debug. */
const cancelled = ({
  cancel,
  message
}: {
  readonly cancel: Effect.Effect<void, SessionFailure>
  readonly message: string
}): Effect.Effect<void> => cancel.pipe(Effect.timeout(cancelBound), Effect.ignore({ log: "Debug", message }))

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
        ? cancelled({
            cancel: Effect.tryPromise({ try: () => reader.cancel(), catch: sessionFailure }),
            message: "The interrupted session response body could not be cancelled in time"
          }).pipe(
            // Start cancellation under the lock, then release it while the source finishes cleanup.
            Effect.forkScoped({ startImmediately: true }),
            Effect.ensuring(release),
            Effect.flatMap(Fiber.join),
            Effect.scoped
          )
        : release
    }
  )

/**
 * One GET of the session, decoded; remembers whether someone is signed in. Outside this file, for `Session.atoms.ts`
 * only.
 *
 * @category programs
 */
export const askSession = (
  received: (language: Shipped, zone: O.Option<DateTime.TimeZone.Named>) => void
): Effect.Effect<SessionState, SessionFailure> =>
  Effect.suspend(() => {
    const reader = startDecoder()
    // Match the HTML fetch preload, including same-origin credentials and no application headers.
    return request(setup.sessionPath, { credentials: "same-origin" }).pipe(
      Effect.flatMap((response) => {
        if (response.ok) {
          const language = Shipped.decodeUnknownOption(response.headers.get("content-language"))
          const zone = S.decodeUnknownOption(S.TimeZoneNamedFromString)(response.headers.get(timeZoneHeader))
          O.map(language, (tag) => received(tag, zone))
          return O.match(O.fromNullOr(response.body), { onNone: () => Effect.succeed(""), onSome: readSessionBody })
        }
        const cancel = O.match(O.fromNullOr(response.body), {
          onNone: () => Effect.void,
          onSome: (body) =>
            cancelled({
              cancel: Effect.tryPromise({ try: () => body.cancel(), catch: sessionFailure }),
              message: "The unreadable session response body could not be cancelled in time"
            })
        })
        return cancel.pipe(Effect.andThen(Effect.fail(SessionUnreadable.make({}))))
      }),
      Effect.flatMap((text) =>
        reader.pipe(
          Fiber.join,
          Effect.flatMap(({ decodeSession }) => Effect.mapError(decodeSession(text), sessionFailure))
        )
      ),
      Effect.tap((answer) => Effect.sync(() => rememberSignedIn(!SessionState.guards.SignedOut(answer))))
    )
  })

/**
 * The answer is this page's: starts or drops the first screen, and takes the person back to where their session ended.
 * Outside this file, for `Session.atoms.ts` only.
 *
 * @category programs
 */
export const settled = (answer: SessionState): void => {
  // Not signed in: whatever the hint asked for was asked for the wrong person, and no screen may take it.
  if (!SessionState.guards.Ready(answer)) return forgetEarly()
  setup.onSettledMember?.()
  // Where the session ended, or, from a signed-out view, where the person was going.
  actorOfSession(answer).pipe(
    takeEnded,
    O.orElse(() =>
      O.flatMap(O.fromNullishOr(globalThis.location), (here) =>
        leavingSignIn({ path: here.pathname, params: new URLSearchParams(here.search) })
      )
    ),
    O.map((at) => navigate(at, { replace: true }))
  )
  // Signed in: the workspace's code and the first screen's data, if the hint did not start them.
  setup.onSignedIn()
}
