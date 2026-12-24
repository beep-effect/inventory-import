/**
 * Defines version 1 of the inventory HTTP API. The Worker implements this contract and the browser derives
 * its client from it, so changing a field is checked at both ends. Better Auth handles sign-in separately
 * under `/api/auth`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as OpenApi from "effect/http-api/OpenApi"

import { RequestValidation } from "@beep/locale/RequestValidation"

import { ActivityApi, IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { ReaderMiddleware } from "@inventory/access-contract/Session/Reader.contract"
import { AiProvider } from "@inventory/catalog-contract/Answer/values/AiProvider.value"
import { AssistantApi, ImportsApi } from "@inventory/catalog-contract/Catalog.contract"
import { Identity } from "@inventory/kernel/Identity"
import { SameOrigin } from "@inventory/kernel/SameOrigin"
import { StorageUnavailable } from "@inventory/kernel/Storage"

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
 * @see {@link AiRoute.Encoded} for the `provider`, `model` and `fallbackModels` fields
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
   * @see {@link AiRoute} for the schema that checks the `provider`, `model` and `fallbackModels` fields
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
 * @see {@link AiStatus.Encoded} for fields such as `available` and `provider`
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
   * @see {@link AiStatus} for the schema that checks fields such as `available` and `provider`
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
 * @see {@link SystemStatus.Encoded} for the `database` and `ai` fields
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
   * @see {@link SystemStatus} for the schema that checks the `database` and `ai` fields
   * @category models
   */
  export interface Encoded {
    readonly database: { readonly ok: boolean; readonly activityCount: number }
    readonly ai: AiStatus.Encoded
  }
}

/**
 * Liveness and configuration. The endpoint names the actor: the count is tenant data.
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
