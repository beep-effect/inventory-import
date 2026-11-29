// The catalog's `Session` middleware for a test that sends through an Api: who is signed in, named by the test, or
// nobody. It stays in this package's tests: a host may not import another context's model, and the Layer of the real
// session (one lookup, through the kernel's port) is built by the model's Worker. The one thing not to break: this
// file is a test's only, so no Worker's bundle may hold `sessionAs`: the site's build looks for `givenByATest`
// (apps/inventory/scripts/production-identity-markers.mjs).
import { NotSignedIn } from "@inventory/kernel/AccessError"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { type Actor, CurrentActor } from "../src/Actor/Actor.context.ts"
import { Session } from "../src/Actor/Session.middleware.ts"

/**
 * What a session given outright says of itself in its log lines. It is a string the Layer carries when it runs, so
 * it is still in a bundle after minifying, where the production identity check finds it; the same words are in that
 * check's list and in the usage model's `sessionOf`.
 */
const givenByATest = "session given by a test, with no sign-in"

/** The session of `who`: every call served through it acts as them, as a story's `Story.provide(CurrentActor, who)`. */
export const sessionAs = (who: Actor): Layer.Layer<Session> =>
  Layer.succeed(Session, (effect) =>
    Effect.provideService(effect, CurrentActor, who).pipe(Effect.annotateLogs("session", givenByATest))
  )

/** Nobody is signed in: every call is refused `NotSignedIn`, as a request with no session is. */
export const noSession: Layer.Layer<Session> = Layer.succeed(Session, () =>
  Effect.fail(NotSignedIn.make({ reason: "Sign in to continue." }))
)
