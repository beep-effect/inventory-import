/**
 * Return to the session Better Auth saved when the operator signed in as someone.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/packages/core/src/plugins/admin/stop-impersonating-mutation.ts

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { UnknownValue } from "@beep/schema/Wire"

import { AuthSession, AuthUserId } from "./BetterAuth.schema.ts"
import { BetterAuthRefused } from "./BetterAuthClient.schema.ts"
import { $I } from "./internal/identity.ts"

class RestoredOperator extends S.Opaque<RestoredOperator, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.Struct({
      userId: AuthUserId.annotateKey({ description: "The owner of the restored session" }),
      impersonatorName: AuthSession.fields.impersonatorName,
      impersonatedBy: S.OptionFromOptionalNullOr(S.String).annotateKey({
        description: "Absent on the operator's own session"
      })
    }).annotateKey({ description: "The session restored from the signed cookie" }),
    user: S.Struct({ id: AuthUserId.annotateKey({ description: "The operator's account ID" }) }).annotateKey({
      description: "The original operator"
    })
  }).pipe($I.annotate("RestoredOperator", { description: "The account and session Better Auth restored" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * Only Better Auth's signed cookie chooses the original session. Discard the returned account and token.
 *
 * @category programs
 */
export const stopImpersonating = <E>(
  request: (
    path: string,
    init: RequestInit & {
      readonly cache: "no-store"
      readonly referrerPolicy: "same-origin"
      readonly credentials: "same-origin"
      readonly redirect: "error"
    }
  ) => Effect.Effect<Response, E>
) =>
  request("/api/auth/admin/stop-impersonating", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin",
    headers: { "content-type": "application/json" },
    body: "{}"
  }).pipe(
    Effect.filterOrFail((response) => response.status === 200, BetterAuthRefused.unanswered),
    Effect.flatMap((response) =>
      Effect.tryPromise({ try: () => response.text(), catch: BetterAuthRefused.unanswered })
    ),
    Effect.flatMap(UnknownValue.FromJson.decodeEffect),
    Effect.flatMap(RestoredOperator.decodeUnknownEffect),
    Effect.mapError(BetterAuthRefused.unanswered),
    Effect.filterOrFail(
      ({ session, user }) =>
        session.userId === user.id && O.isNone(session.impersonatedBy) && O.isNone(session.impersonatorName),
      BetterAuthRefused.unanswered
    ),
    Effect.asVoid
  )
