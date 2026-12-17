/**
 * Runs the fresh sign-in: the prompt's state, the password or passkey check through the driver, and the action that
 * waits for it. `withFreshSignIn` wraps an action the server may refuse as not fresh: it opens the prompt, waits, and
 * tries the action again once the person proved it is them.
 *
 * @packageDocumentation
 */

import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { memberPasskeys } from "@beep/better-auth/Client"
import { Credentials, FreshSignInNeeded, PromptCancelled, SignInOutcome } from "@beep/better-auth/ClientSchema"
import { Email } from "@beep/schema/Email"

import { auth } from "../Access/Auth.browser.ts"
import { freshSignInWords } from "../Access/AuthWords.data.ts"
import { AuthStep } from "../Access/values/AuthStep.value.ts"
import { problemOf } from "../SignIn/CodeStep.rules.ts"
import * as FreshSignInState from "./FreshSignIn.state.ts"
import { sessionView } from "./Session.atoms.ts"

/** The prompt's state, kept for the page's life. */
const held = Atom.make(FreshSignInState.initial).pipe(Atom.keepAlive)

/** The action waiting for the prompt: told true to try again, false to fail as it was. None while none waits. */
const waiting = Atom.make(O.none<Deferred.Deferred<boolean>>()).pipe(Atom.keepAlive)

/**
 * The fresh sign-in prompt: read its state, write a message to it. Writing publishes the next state, then starts the
 * work it asks for.
 *
 * @category constants
 */
export const freshSignIn: Atom.Writable<FreshSignInState.State, FreshSignInState.Message> = Atom.writable(
  (get) => get(held),
  (ctx, message) => {
    const { state, intents } = FreshSignInState.update(ctx.get(held), message)
    ctx.set(held, state)
    for (const intent of intents) {
      FreshSignInState.Intent.match(intent, {
        CheckPassword: ({ password }) => ctx.set(checkPassword, password),
        CheckPasskey: () => ctx.set(checkPasskey, undefined),
        Resume: ({ again }) => {
          O.map(ctx.get(waiting), (deferred) => Deferred.doneUnsafe(deferred, Effect.succeed(again)))
          ctx.set(waiting, O.none())
        }
      })
    }
  }
)

/** Tell the prompt the proof was accepted, or refused with this sentence. */
const tell = (message: FreshSignInState.Message) =>
  Effect.map(AtomRegistry.AtomRegistry, (registry) => registry.set(freshSignIn, message))

const accepted = tell(FreshSignInState.Message.cases.Accepted.make({}))
const refused = (problem: string) => tell(FreshSignInState.Message.cases.Refused.make({ problem }))

/**
 * Signs in again as the signed-in account with its password. An account whose password asks a second factor is told to
 * use a passkey.
 */
const checkPassword = Atom.fn((password: Redacted.Redacted<string>, get) => {
  const current: O.Option<Redacted.Redacted<string>> = get(sessionView).email
  return current.pipe(
    O.map(Redacted.value<string>),
    O.flatMap(S.decodeOption(Email)),
    O.match({
      onNone: () => refused(freshSignInWords.noAddress),
      onSome: (email) =>
        auth.signIn(Credentials.make({ email, password })).pipe(
          Effect.matchEffect({
            onSuccess: SignInOutcome.match({
              SignedIn: () => accepted,
              SecondFactorAsked: () => refused(freshSignInWords.secondFactor)
            }),
            onFailure: (error) => refused(error.pipe(problemOf(AuthStep.Enum.SignIn)))
          })
        )
    })
  )
}).pipe(Atom.keepAlive)

/** Signs in again with a passkey: the browser's prompt. */
const checkPasskey = Atom.fn((_: void) =>
  memberPasskeys.signIn.pipe(
    Effect.matchEffect({
      onSuccess: () => accepted,
      onFailure: (error) =>
        refused(PromptCancelled.is(error) ? freshSignInWords.promptClosed : problemOf(AuthStep.Enum.SignIn)(error))
    })
  )
).pipe(Atom.keepAlive)

/**
 * Run an action the server may refuse as not fresh: on that refusal the prompt opens over the page, and the action is
 * tried again once the person proved it is them. Closing the prompt fails it with the refusal it had.
 *
 * @category combinators
 */
export const withFreshSignIn = <A, E, R>(
  action: Effect.Effect<A, E, R>
): Effect.Effect<A, E, R | AtomRegistry.AtomRegistry> =>
  action.pipe(
    Effect.catchIf(
      (error): error is E & FreshSignInNeeded => FreshSignInNeeded.is(error),
      Effect.fnUntraced(function* (error): Effect.fn.Return<A, E, R | AtomRegistry.AtomRegistry> {
        const registry = yield* AtomRegistry.AtomRegistry
        const answer = yield* Deferred.make<boolean>()
        registry.set(waiting, O.some(answer))
        registry.set(freshSignIn, FreshSignInState.Message.cases.Needed.make({}))
        const again = yield* Deferred.await(answer)
        return again ? yield* action : yield* error
      })
    )
  )
