/**
 * Browser requests for account recovery and state scoped to the authenticator settings.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { perKey } from "@beep/browser/PerKey"
import { UnknownValue, withJsonText } from "@beep/schema/Wire"

import { request } from "@inventory/client/Http.browser"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { readAuthenticator, runEnrollment } from "./Authenticator.browser.ts"
import * as AuthenticatorState from "./Authenticator.state.ts"

const AuthenticatorFields = S.Record(S.String, S.Union([S.String, S.Boolean])).pipe(withJsonText)

const json = Effect.fnUntraced(function* (input: {
  readonly path: string
  readonly init: RequestInit
}): Effect.fn.Return<unknown, BetterAuthRefused> {
  const response = yield* request("/api/auth/" + input.path, {
    ...input.init,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin"
  }).pipe(Effect.mapError(BetterAuthRefused.unanswered))
  if (!response.ok) return yield* BetterAuthRefused.unanswered()
  return yield* Effect.tryPromise({ try: () => response.text(), catch: BetterAuthRefused.unanswered }).pipe(
    Effect.flatMap(UnknownValue.FromJson.decodeEffect),
    Effect.mapError(BetterAuthRefused.unanswered)
  )
})

const post = (input: { readonly path: string; readonly fields: Record<string, string | boolean> }) =>
  AuthenticatorFields.FromJson.encodeEffect(input.fields).pipe(
    Effect.mapError(BetterAuthRefused.unanswered),
    Effect.flatMap((body) =>
      json({
        path: input.path,
        init: { method: "POST", headers: { "content-type": "application/json" }, body }
      })
    )
  )

class RecoveryActivity extends S.Opaque<RecoveryActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.Array(
      S.Struct({
        actorId: UserId,
        actorName: S.NonEmptyString,
        createdAt: S.DateTimeUtcFromString
      })
    ),
    canReview: S.Boolean
  }).pipe($I.annotate("RecoveryActivity", { description: "The account recoveries a member may read, newest first" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class ReviewedAccount extends S.Opaque<ReviewedAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    id: UserId,
    name: S.NonEmptyString,
    email: S.String.pipe(S.RedactedFromValue),
    factorId: S.OptionFromNullOr(S.NonEmptyString)
  }).pipe($I.annotate("ReviewedAccount", { description: "The account an operator reviewed before recovering it" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class RecoveryReset extends S.Opaque<RecoveryReset, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.Literal(true) }).pipe(
    $I.annotate("RecoveryReset", { description: "The server's confirmation that a recovery reset was applied" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * The current member's private recovery history, fetched anew each time account settings open.
 *
 * @category constants
 */
export const recoveryHistory = Atom.make(
  json({ path: "account-recovery/activity", init: { method: "GET" } }).pipe(
    Effect.flatMap(RecoveryActivity.decodeUnknownEffect)
  )
)

/**
 * Review one exact address before confirming recovery against the returned stable account ID.
 *
 * @category constants
 */
export const operatorReview = Atom.fn((email: Redacted.Redacted<string>) =>
  post({ path: "account-recovery/review", fields: { email: Redacted.value(email) } }).pipe(
    Effect.flatMap(ReviewedAccount.decodeUnknownEffect)
  )
)

/**
 * The address an operator types to review another member's account.
 *
 * @category constants
 */
export const reviewAddress = Atom.make("")

/**
 * Whether the operator ticked that they verified the reviewed member's identity.
 *
 * @category constants
 */
export const recoveryVerified = Atom.make(false)

/**
 * Bind one operator confirmation and its retries to the reviewed member. The operation is drawn anew each time the
 * member is reviewed, and kept while that review is open.
 *
 * @category constants
 */
export const reviewedRecoveryOf = perKey((target: UserId) => {
  const operation = Atom.make(() => SecureRandom.uuidV4Unsafe())
  const activity = Atom.make(
    json({ path: "account-recovery/activity?target=" + encodeURIComponent(target), init: { method: "GET" } }).pipe(
      Effect.flatMap(RecoveryActivity.decodeUnknownEffect)
    )
  )
  return {
    activity,
    reset: Atom.fn((confirmation: { readonly identityVerified: boolean; readonly factorId: string }, get) =>
      post({
        path: "account-recovery/reset",
        fields: { target, operationId: get(operation), ...confirmation }
      }).pipe(
        Effect.flatMap(RecoveryReset.decodeUnknownEffect),
        Effect.tap(() => Effect.sync(() => get.refresh(activity))),
        Effect.asVoid
      )
    )
  }
})

/**
 * The account settings request can be refreshed without restarting an open enrollment.
 *
 * @category constants
 */
export const AuthenticatorStatusScope = ScopedAtom.make(() => Atom.make(readAuthenticator))

/**
 * Keep one request alive for the current settings visit. Clear the queued proof as soon as the request reads it.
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
 * An enrollment instance lives only while its account's settings are on screen.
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
