/**
 * The API contract, version 1. The server implements it (src/server) and the browser calls it through a client
 * derived from this same definition (src/web/Runtime/Api.runtime.ts), so a renamed field is a compile error on both sides.
 * Sign-in routes are never versioned: Better Auth answers /api/auth/*, beside this (@inventory/access-host/SignIn).
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as OpenApi from "effect/http-api/OpenApi"

import { RequestValidation } from "@beep/locale/RequestValidation"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ActivityApi, IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { ReaderMiddleware } from "@inventory/access-contract/Session/Reader.contract"
import { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AiProvider } from "@inventory/catalog-contract/Answer/values/AiProvider.value"
import { AssistantApi, ImportsApi, ItemsApi } from "@inventory/catalog-contract/Catalog.contract"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { Forbidden } from "@inventory/kernel/AccessError"
import { Identity } from "@inventory/kernel/Identity"
import { SameOrigin } from "@inventory/kernel/SameOrigin"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { ModelCallsUncounted, ModelCallsUsedUp } from "@inventory/usage-contract/Allowance/ModelAllowance.port"

import { $I } from "../../internal/identity.ts"
import { describeDocument } from "./Document.rules.ts"
import { apiPrefix } from "./Version.data.ts"

/**
 * The shared URL prefix for the versioned inventory API.
 *
 * @category constants
 */
export { apiPrefix } from "./Version.data.ts"

/**
 * The OpenAPI document generated from this contract. Served in development and in production.
 *
 * @category constants
 */
export const openApiPath = `${apiPrefix}/openapi.json` as const

/**
 * The API reference page (Scalar). Served in development only: a production build has no such route.
 *
 * @category constants
 */
export const docsPath = `${apiPrefix}/docs` as const

/**
 * One provider in the order the server tries them.
 *
 * **Details**
 *
 * One step of the model plan: a provider, the model asked first, and the models that provider falls back to.
 *
 * @category models
 */
export class AiRoute extends S.Opaque<AiRoute, { readonly brand: unique symbol }>()(
  S.Struct({
    provider: AiProvider,
    model: S.String.annotateKey({ description: "The model asked first on this provider (a vendor/model id)." }),
    fallbackModels: S.Array(S.String).annotateKey({
      description: "Models this provider tries, in order, when the first one fails (OpenRouter's models list)."
    })
  }).pipe($I.annotate("AiRoute", { description: "One provider in the order the server tries them." }))
) {}

export declare namespace AiRoute {
  /**
   * The encoded form of `AiRoute`.
   *
   * @category models
   */
  export interface Encoded {
    readonly provider: AiProvider.Encoded
    readonly model: string
    readonly fallbackModels: ReadonlyArray<string>
  }
}

/**
 * What will answer a model call, so nobody waits on a missing key.
 *
 * **Details**
 *
 * Whether a language model can be used right now, and in which order the server will try them.
 *
 * @category models
 */
export class AiStatus extends S.Opaque<AiStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    available: S.Boolean.annotateKey({ description: "False with no key, or with AI_ENABLED=false." }),
    provider: S.Literals([...AiProvider.literals, "None"]).annotateKey({
      description: "The provider asked first, or none when AI is off."
    }),
    model: S.String.annotateKey({ description: "The model asked first (AI_MODEL), even when AI is off." }),
    routes: S.Array(AiRoute).annotateKey({
      description: "Every provider the server will try, in order. After the last, features use their non-AI path."
    }),
    reason: S.String.annotateKey({
      description: "One sentence for the screen: why AI is off, or what will answer when it is on."
    })
  }).pipe(
    $I.annotate("AiStatus", {
      description: "What will answer a model call, so nobody waits on a missing key."
    })
  )
) {}

export declare namespace AiStatus {
  /**
   * The encoded form of `AiStatus`.
   *
   * @category models
   */
  export interface Encoded {
    readonly available: boolean
    readonly provider: AiProvider.Encoded | "None"
    readonly model: string
    readonly routes: ReadonlyArray<AiRoute.Encoded>
    readonly reason: string
  }
}

/**
 * Whether the database answers and what will answer a model call.
 *
 * **Details**
 *
 * Health of the stack as the current member sees it. The activity count is their organization's only.
 *
 * @category models
 */
export class SystemStatus extends S.Opaque<SystemStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    database: S.Struct({
      ok: S.Boolean.annotateKey({ description: "True when the database answered this request" }),
      activityCount: S.Int.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
        description: "Audit-trail rows in the actor's organization.",
        examples: [12]
      })
    }).annotateKey({ description: "Whether the database answers, and one count read from it" }),
    ai: AiStatus
  }).pipe(
    $I.annotate("SystemStatus", {
      description: "Whether the database answers and what will answer a model call."
    })
  )
) {}

export declare namespace SystemStatus {
  /**
   * The encoded form of `SystemStatus`.
   *
   * @category models
   */
  export interface Encoded {
    readonly database: { readonly ok: boolean; readonly activityCount: number }
    readonly ai: AiStatus.Encoded
  }
}

const ElapsedMilliseconds = S.Natural.annotateKey({
  description: "How long the whole call took, retries and fallbacks included.",
  examples: [840]
}).pipe(
  S.decodeTo(
    S.Duration.check(
      S.makeFilter((elapsed) => Duration.isFinite(elapsed) && !Duration.isNegative(elapsed), {
        description: "A finite nonnegative elapsed time"
      })
    ),
    SchemaTransformation.transform({
      decode: Duration.millis,
      encode: (elapsed) => Number(Duration.toNanosUnsafe(elapsed) / 1_000_000n)
    })
  ),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema),
    encodeOption: S.encodeOption(schema),
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The model's answer to a short test prompt, and how long it took.
 *
 * **Details**
 *
 * One round trip to the model, timed, so a person can see the key works before relying on it.
 *
 * @category models
 */
export class AiCheck extends S.Opaque<AiCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    model: S.String.annotateKey({ description: "The model that answered." }),
    reply: S.String.annotateKey({ description: "What the model said back to the test prompt" }),
    millis: ElapsedMilliseconds,
    answeredBy: AnsweredBy
  }).pipe(
    $I.annotate("AiCheck", {
      description: "The model's answer to a short test prompt, and how long it took."
    })
  )
) {
  /** The conversion from a measured duration to whole milliseconds on the wire. */
  static readonly Millis = ElapsedMilliseconds
}

export declare namespace AiCheck {
  /**
   * The encoded form of `AiCheck`.
   *
   * @category models
   */
  export interface Encoded {
    readonly model: string
    readonly reply: string
    readonly millis: number
    readonly answeredBy: AnsweredBy.Encoded
  }
}

/**
 * Liveness and configuration. Both endpoints name the actor: the count is tenant data and the check spends the key.
 *
 * @category models
 */
export class SystemApi extends HttpApiGroup.make("system")
  .add(
    HttpApiEndpoint.get("status", "/status", { success: SystemStatus, error: StorageUnavailable })
      .annotate(OpenApi.Summary, "Database health and what will answer a model call")
      .annotate(
        OpenApi.Description,
        "Whether the database answers, how many audit-trail rows the caller's organization has, and which model, if any, will answer a model call. Any member may read it."
      ),
    HttpApiEndpoint.post("checkAi", "/ai-check", {
      success: AiCheck,
      error: [AiUnavailable, Forbidden, ModelCallsUsedUp, ModelCallsUncounted]
    })
      .annotate(OpenApi.Summary, "Ask the model for a short reply, to see the key works")
      .annotate(
        OpenApi.Description,
        "Sends one short prompt to the model and times the answer. It spends one of the organization's daily model calls, so it counts as a write: needs the editor role. Answers 503 when no model could answer and 429 when the day's calls are used up."
      )
  )
  .middleware(Identity)
  .prefix("/system")
  .annotate(OpenApi.Title, "System")
  .annotate(OpenApi.Description, "Whether the stack works, as the current member sees it.") {}

/**
 * Everything the browser can call. A request that does not match its Schema gets a 400 with a bounded list of
 * validation issues (`errors: "all"`, `RequestValidation`); a write that did not come
 * from this app's own pages is refused first (`SameOrigin`).
 *
 * @category models
 */
export class Api extends HttpApi.make("inventory")
  .add(SystemApi)
  .add(IdentityApi)
  .add(ActivityApi)
  .add(ImportsApi)
  .add(ItemsApi)
  .add(PeopleApi)
  .add(AssistantApi)
  .middleware(RequestValidation)
  .middleware(HttpApiMiddleware.ProblemDetails)
  .middleware(ReaderMiddleware)
  .middleware(SameOrigin)
  .prefix(apiPrefix)
  .annotate(HttpApi.PayloadParseOptions, { errors: "all" })
  .annotate(OpenApi.Title, "Items API")
  // The document's own version, not the path's and not package.json's (each release bumps that): the major is
  // the `v1` of the address, the minor goes up when the contract gains something, the patch when only words change.
  .annotate(OpenApi.Version, "1.1.0")
  // No `OpenApi.Servers`: OpenAPI reads a document without one as served from "/" of whichever host serves it, which
  // is the truth here. Written out as "/", it is joined to every path as "//api/v1/..." on the reference page.
  .annotate(
    OpenApi.Description,
    "The contract the browser calls.\n\n" +
      "**Signing in** is not part of this document: `POST /api/auth/sign-in/email` (Better Auth, with `email` and " +
      "`password` as JSON) sets the session cookie every endpoint here reads, except `GET /identity/session`, which " +
      "answers for nobody too.\n\n" +
      "Each endpoint acts as the signed-in member of their active organization and sees only that organization's " +
      "rows; nothing in a payload can name another member or organization.\n\n" +
      "A write must come from this app's own pages (`Sec-Fetch-Site: same-origin`, or an `Origin` that is the " +
      "app's own). A request with neither header is not from a browser page and is let through to the session check."
  )
  .annotate(OpenApi.Transform, describeDocument) {}
