/**
 * The operator's OpenAPI contract describes the site's existing POST. Only the document is mounted here.
 * Model.route.ts still checks the caller and prepares the founding.
 *
 * @packageDocumentation
 */

import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as HttpApiSecurity from "effect/http-api/HttpApiSecurity"
import * as OpenApi from "effect/http-api/OpenApi"

import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"

import { $I } from "../internal/identity.ts"
import { Founded, FoundingAsked, FoundingMessage, StoredFoundingAsked, adminRoute } from "./Founding.contract.ts"
import { modelRoutePrefix } from "./Model.contract.ts"
import { nameComponents, sessionCookie, sessionCookieScheme } from "./v1/Document.rules.ts"

/** Where the site serves the operator's OpenAPI document. @category constants */
export const operatorOpenApiPath = `${modelRoutePrefix}/openapi.json` as const

/** One security declaration makes the two credentials alternatives in OpenAPI. */
class OperatorCredential extends HttpApiMiddleware.Service<OperatorCredential>()($I.id("OperatorCredential"), {
  security: {
    bearer: HttpApiSecurity.bearer.pipe(
      HttpApiSecurity.annotate(OpenApi.Description, "The operator's OAuth access token accepted by /mcp.")
    ),
    [sessionCookieScheme]: HttpApiSecurity.apiKey({ in: "cookie", key: sessionCookie.name }).pipe(
      HttpApiSecurity.annotate(OpenApi.Description, sessionCookie.description)
    )
  }
}) {}

class Founding extends HttpApiGroup.make("access")
  .add(
    HttpApiEndpoint.post("foundOrganization", adminRoute, {
      payload: [FoundingAsked, StoredFoundingAsked],
      success: Founded.pipe(HttpApiSchema.status(201)),
      error: [
        FoundingMessage.pipe(HttpApiSchema.status(400)),
        FoundingMessage.pipe(HttpApiSchema.status(403)),
        FoundingMessage.pipe(HttpApiSchema.status(404)),
        FoundingMessage.pipe(HttpApiSchema.status(409)),
        FoundingMessage.pipe(HttpApiSchema.status(503)),
        CrossSiteRequest,
        ...FoundOrganization.Command.rejects
      ]
    }).annotate(
      OpenApi.Description,
      "Only the operator can found an organization. Send either a name and founder account or a stored organization id. " +
        "Reuse the same idempotency key on retries. Requests with cookies must pass the site's origin check. " +
        "Without an operator credential the site returns an empty 404."
    )
  )
  .middleware(OperatorCredential) {}

/** The single founding operation documented for the operator's tools. @category models */
export class OperatorApi extends HttpApi.make("operator")
  .add(Founding)
  .annotate(OpenApi.Title, "Operator API")
  .annotate(OpenApi.Transform, nameComponents) {}
