/**
 * On the deployed integration stage, on its seeded accounts only: an organization admin who is not a named
 * operator is refused, and the named operator's sign-in as Dana is marked on the session it opens, then ended.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { $I } from "../../../../src/internal/identity.ts"
import { example } from "../../Door.data.ts"
import { decoded, holds, kept, refusalOf, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

/** The seeded operator, named by the stage's AUTH_INTEGRATION_OPERATOR_EMAILS. */
const operator = "operator@inventory-trial.invalid"

/** The session a cookie opens, as far as this check reads it. */
class Opened extends S.Opaque<Opened, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.Struct({
      userId: S.String,
      impersonatedBy: S.OptionFromOptionalNullOr(S.String)
    }).pipe(S.annotateKey({ description: "The session the cookie opens" })),
    user: S.Struct({ id: S.String }).pipe(S.annotateKey({ description: "Whom the session signs in" }))
  }).pipe($I.annotate("Opened", { description: "The session a cookie on the stage opens" }))
) {}

export declare namespace Opened {
  /**
   * The session as Better Auth answers it.
   *
   * @category models
   */
  export interface Encoded {
    readonly session: { readonly userId: string; readonly impersonatedBy?: string | null | undefined }
    readonly user: { readonly id: string }
  }
}

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const operatorPassword = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_PASSWORD")
  const admin = yield* signIn({ origin, email: reviewer, password: reviewerPassword, what: "The admin's sign-in" })
  const refused = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/admin/impersonate-user",
    status: 403,
    cookies: admin,
    body: { userId: "usr_dana" },
    what: "An organization admin's sign-in as Dana"
  })
  const refusal = yield* refusalOf({ response: refused, what: "An organization admin's sign-in as Dana" })
  yield* holds({ ok: refusal.code === "OPERATOR_FORBIDDEN", message: "The admin was not refused as a non-operator." })
  yield* Console.log("An organization admin who is not a named operator was refused (HTTP 403 OPERATOR_FORBIDDEN).")
  const own = yield* signIn({ origin, email: operator, password: operatorPassword, what: "The operator's sign-in" })
  const started = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/admin/impersonate-user",
    status: 200,
    cookies: own,
    body: { userId: "usr_dana" },
    what: "The operator's sign-in as Dana"
  })
  const asDana = kept({ held: own, response: started })
  const opened = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: asDana,
    what: "The session opened as Dana"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Opened, what: "The session opened as Dana" })))
  yield* holds({
    ok: opened.user.id === "usr_dana" && O.exists(opened.session.impersonatedBy, (by) => by === "usr_operator"),
    message: "The session opened as Dana does not name the operator who opened it."
  })
  const ended = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/admin/stop-impersonating",
    status: 200,
    cookies: asDana,
    body: {},
    what: "Ending the sign-in as Dana"
  })
  const back = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: kept({ held: asDana, response: ended }),
    what: "The operator's own session after"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Opened, what: "The operator's own session" })))
  yield* holds({
    ok: back.user.id === "usr_operator",
    message: "Ending the sign-in as Dana did not return the operator."
  })
  yield* Console.log(
    "The named operator signed in as Dana; the session records who opened it, and ending it returned the operator."
  )
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Refuse an organization admin's sign-in as a person and record the named operator's on the deployed stage.
 *
 * @category commands
 */
export const authTrialOperatorsCommand = Command.make("trial-operators", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 12's admin rows on the integration stage's seeded accounts"),
  example({ does: "Refuses an organization admin and records the named operator's sign-in as Dana" })
)
