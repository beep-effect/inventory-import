/**
 * Same-origin Better Auth extensions for account selection, browser handoff, recovery and demo entry.
 * Only the HTTP status may leave a failed request. Bodies can contain proofs and private addresses.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as HttpClientError from "effect/http/HttpClientError"

import { UnknownValue } from "@beep/schema/Wire"

import { BetterAuthRefused, HandoffCode } from "./BetterAuthClient.schema.ts"
import { FreshAccount, freshAccountHeader } from "./internal/freshAccount.ts"
import { $I } from "./internal/identity.ts"

interface Options {
  readonly method: "GET" | "POST"
  readonly headers?: Record<string, string>
  readonly body?: string
}

type Request = (
  init: Options & {
    readonly credentials: "same-origin"
    readonly cache: "no-store"
    readonly redirect: "error"
    readonly referrerPolicy: "same-origin"
  }
) => (path: string) => Effect.Effect<Response, HttpClientError.HttpClientError>

class Accepted extends S.Opaque<Accepted, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.Literal(true) }).pipe(
    $I.annotate("Accepted", { description: "Confirmation that the requested session change succeeded" })
  )
) {}

const routes = (request: Request) => {
  const send = ({
    path,
    init,
    exactOk
  }: {
    readonly path: string
    readonly init: Options
    readonly exactOk: boolean
  }) =>
    FreshAccount.pipe(
      Effect.flatMap((account) =>
        request({
          ...init,
          ...(O.isSome(account) ? { headers: { ...init.headers, [freshAccountHeader]: account.value } } : {}),
          credentials: "same-origin",
          cache: "no-store",
          redirect: "error",
          referrerPolicy: "same-origin"
        })("/api/auth" + path)
      ),
      Effect.mapError(BetterAuthRefused.unanswered),
      Effect.flatMap((response) =>
        (exactOk ? response.status === 200 : response.ok)
          ? Effect.tryPromise({ try: () => response.text(), catch: BetterAuthRefused.unanswered }).pipe(
              Effect.flatMap(UnknownValue.FromJson.decodeEffect),
              Effect.mapError(BetterAuthRefused.unanswered)
            )
          : Effect.fail(BetterAuthRefused.make({ status: O.some(response.status), sentence: O.none() }))
      )
    )

  const read =
    <A>(schema: S.ConstraintCodec<A, unknown>) =>
    (json: unknown) =>
      S.decodeUnknownEffect(schema)(json).pipe(Effect.mapError(BetterAuthRefused.unanswered))

  const get =
    <A>(reply: S.ConstraintCodec<A, unknown>) =>
    (path: string) =>
      send({ path, init: { method: "GET" }, exactOk: false }).pipe(Effect.flatMap(read(reply)))

  const post = <Body, A, Invalid = never>({
    path,
    input,
    reply,
    exactOk,
    invalid
  }: {
    readonly path: string
    readonly input: S.ConstraintCodec<Body, unknown>
    readonly reply: S.ConstraintCodec<A, unknown>
    readonly exactOk?: boolean
    readonly invalid?: () => Invalid
  }) => {
    const encode = S.encodeEffect(S.fromJsonString(input))
    return (value: Body) =>
      encode(value).pipe(
        Effect.mapError(() => (P.isUndefined(invalid) ? BetterAuthRefused.unanswered() : invalid())),
        Effect.flatMap((body) =>
          send({
            path,
            init: { method: "POST", body, headers: { "content-type": "application/json" } },
            exactOk: exactOk === true
          })
        ),
        Effect.flatMap(read(reply))
      )
  }
  return { get, post }
}

/**
 * Bind account and recovery routes to the application's identifier and email codecs and untraced transport.
 *
 * @category constructors
 */
export const makeSessionBrowser = <Id extends string, Email extends Redacted.Redacted<string>>({
  request,
  userId,
  email
}: {
  readonly request: Request
  readonly userId: S.Codec<Id, string>
  readonly email: S.Codec<Email, string>
}) => {
  const { get, post } = routes(request)
  const accounts = S.Array(S.Struct({ id: userId, name: S.String, email }))
  const selection = { current: userId, account: userId }
  class Activity extends S.Opaque<Activity, { readonly brand: unique symbol }>()(
    S.Struct({
      entries: S.Array(S.Struct({ actorId: userId, actorName: S.NonEmptyString, createdAt: S.DateTimeUtcFromString })),
      canReview: S.Boolean
    }).pipe($I.annotate("Activity", { description: "Recoveries a member may read, newest first" }))
  ) {}
  class Reviewed extends S.Opaque<Reviewed, { readonly brand: unique symbol }>()(
    S.Struct({
      id: userId,
      name: S.NonEmptyString,
      email: S.String.pipe(S.RedactedFromValue),
      factorId: S.OptionFromNullOr(S.NonEmptyString)
    }).pipe($I.annotate("Reviewed", { description: "The account identified before recovery" }))
  ) {}
  const list = "/browser-accounts/list"
  const remaining = "/browser-accounts/remaining"
  const history = "/account-recovery/activity"
  return {
    list: get(S.Struct({ current: userId, accounts }))(list),
    remaining: get(S.Struct({ accounts }))(remaining),
    current: get(S.Struct({ current: userId }))(list).pipe(Effect.map(({ current }) => current)),
    challenge: get(S.Struct({ accounts: S.Array(S.Struct({ id: userId })) }))(remaining),
    remember: post({ path: "/browser-accounts/remember", input: S.Struct({ current: userId }), reply: Accepted }),
    select: post({ path: "/browser-accounts/select", input: S.Struct(selection), reply: Accepted }),
    remove: post({ path: "/browser-accounts/remove", input: S.Struct(selection), reply: Accepted }),
    continue: post({ path: "/browser-accounts/continue", input: S.Struct({ account: userId }), reply: Accepted }),
    startHandoff: post({ path: "/browser-handoff/start", input: S.Struct({}), reply: HandoffCode })({}).pipe(
      Effect.map(({ token }) => token)
    ),
    redeemHandoff: post({ path: "/browser-handoff/redeem", input: S.Struct(HandoffCode.fields), reply: Accepted }),
    recoveryHistory: get(Activity)(history),
    recoveryFor: (target: Id) => get(Activity)(history + "?target=" + encodeURIComponent(target)),
    review: post({
      path: "/account-recovery/review",
      input: S.Struct({ email: S.RedactedFromValue(S.String) }),
      reply: Reviewed
    }),
    reset: post({
      path: "/account-recovery/reset",
      input: S.Struct({ target: userId, operationId: S.String, identityVerified: S.Boolean, factorId: S.String }),
      reply: Accepted
    })
  }
}

/**
 * Bind the demo contract to the two public POST routes. A demo receipt requires exactly HTTP 200.
 *
 * @category constructors
 */
export const makeDemoBrowser = <Entry, Mailbox, Session>(input: {
  readonly request: Request
  readonly paths: { readonly redeem: "/demo/redeem"; readonly request: "/demo/request" }
  readonly entry: S.ConstraintCodec<Entry, unknown>
  readonly mailbox: S.ConstraintCodec<Mailbox, unknown>
  readonly session: S.ConstraintCodec<Session, unknown>
}) => {
  const { post } = routes(input.request)
  return {
    redeem: post({
      path: input.paths.redeem,
      input: input.entry,
      reply: input.session,
      exactOk: true,
      invalid: () => "InvalidLink" as const
    }),
    request: post({ path: input.paths.request, input: input.mailbox, reply: Accepted, exactOk: true })
  }
}
