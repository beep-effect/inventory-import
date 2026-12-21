/**
 * Browser requests for account recovery and state scoped to the authenticator settings.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { UserId } from "@inventory/kernel/Ids"

import { readAuthenticator, runEnrollment } from "./Authenticator.browser.ts"
import * as AuthenticatorState from "./Authenticator.state.ts"
import { sessionBrowser } from "./SessionBrowser.browser.ts"

/**
 * The current member's private recovery history from {@link sessionBrowser}, fetched anew each time account
 * settings open.
 *
 * @category constants
 */
export const recoveryHistory = Atom.make(sessionBrowser.recoveryHistory)

/**
 * Review one exact address before confirming recovery with {@link reviewedRecoveryOf} against the returned stable
 * account ID.
 *
 * @category constants
 */
export const operatorReview = Atom.fn((email: Redacted.Redacted<string>) => sessionBrowser.review({ email }))

/**
 * The address an operator types to review another member's account with {@link operatorReview}.
 *
 * @category constants
 */
export const reviewAddress = Atom.make("")

/**
 * Whether the operator ticked that they verified the reviewed member's identity before confirming with
 * {@link reviewedRecoveryOf}.
 *
 * @category constants
 */
export const recoveryVerified = Atom.make(false)

/**
 * Bind one operator confirmation and its retries to the member's {@link UserId} from {@link operatorReview}
 * using {@link perKey}. The operation is drawn anew each time the member is reviewed, and kept while that
 * review is open.
 *
 * @category constants
 */
export const reviewedRecoveryOf = perKey((target: UserId) => {
  const operation = Atom.make(() => SecureRandom.uuidV4Unsafe())
  const activity = Atom.make(sessionBrowser.recoveryFor(target))
  return {
    activity,
    reset: Atom.fn((confirmation: { readonly identityVerified: boolean; readonly factorId: string }, get) =>
      sessionBrowser.reset({ target, operationId: get(operation), ...confirmation }).pipe(
        Effect.tap(() => Effect.sync(() => get.refresh(activity))),
        Effect.asVoid
      )
    )
  }
})

/**
 * The account settings request ({@link readAuthenticator}) can be refreshed without restarting an open enrollment
 * in {@link EnrollmentScope}.
 *
 * @category constants
 */
export const AuthenticatorStatusScope = ScopedAtom.make(() => Atom.make(readAuthenticator))

/**
 * Keep one request alive for the current settings visit. Clear the queued proof as soon as the request reads it.
 * {@link EnrollmentScope} uses this flow for authenticator enrollment.
 *
 * @category constructors
 */
export const authenticatorFlow = <State, Message, Intent>(flow: {
  readonly initial: State
  readonly update: (
    message: Message
  ) => (state: State) => { readonly state: State; readonly intents: ReadonlyArray<Intent> }
  readonly run: (input: {
    readonly intent: Intent
    readonly userId: string
  }) => Effect.Effect<Message, never, AtomRegistry.AtomRegistry>
}) =>
  ScopedAtom.make((userId: string) => {
    const held = Atom.make(flow.initial)
    const queued = Atom.make<ReadonlyArray<Intent>>([])
    const request = Atom.fn((_: void, get) =>
      Effect.suspend(() => {
        const [intent] = get.registry.get(queued)
        get.set(queued, [])
        return P.isUndefined(intent)
          ? Effect.void
          : flow.run({ intent, userId }).pipe(
              Effect.tap((message) =>
                Effect.sync(() => {
                  get.set(held, flow.update(message)(get.registry.get(held)).state)
                })
              ),
              Effect.asVoid
            )
      })
    ).pipe(Atom.keepAlive)
    return Atom.writable(
      (get) => {
        get.mount(request)
        return get(held)
      },
      (ctx, message: Message) => {
        const { state, intents } = flow.update(message)(ctx.get(held))
        ctx.set(held, state)
        for (const intent of intents) {
          ctx.set(queued, [intent])
          ctx.set(request, undefined)
        }
      }
    )
  })

/**
 * An enrollment instance created by {@link authenticatorFlow} lives only while its account's settings are on
 * screen. Write an {@link AuthenticatorState.Message} to advance the flow. {@link runEnrollment} handles
 * the resulting requests.
 *
 * @category constants
 */
export const EnrollmentScope = authenticatorFlow<
  AuthenticatorState.State,
  AuthenticatorState.Message,
  AuthenticatorState.Intent
>({
  initial: AuthenticatorState.initial,
  update: AuthenticatorState.update,
  run: runEnrollment
})
