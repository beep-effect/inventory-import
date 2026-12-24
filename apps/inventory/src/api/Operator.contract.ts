/**
 * The operator's OpenAPI contract describes the site's existing POST. Only the document is mounted here.
 * Model.route.ts still checks the caller and prepares the founding.
 *
 * @packageDocumentation
 */

import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as OpenApi from "effect/http-api/OpenApi"

import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { DepartureStatus, DepartureReport, DepartureRequest } from "@inventory/kernel/OrganizationRecords"

import {
  Founded,
  FoundingAsked,
  FoundingMessage,
  StoredFoundingAsked,
  adminRoute,
  departureRoute
} from "./Founding.contract.ts"
import { modelRoutePrefix } from "./Model.contract.ts"
import { describeOperatorDocument } from "./v1/Document.rules.ts"

/** Where the site serves the operator's OpenAPI document. @category constants */
export const operatorOpenApiPath = `${modelRoutePrefix}/openapi.json` as const

class Founding extends HttpApiGroup.make("access").add(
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
  ),
  HttpApiEndpoint.post("removeOrganization", departureRoute, {
    payload: DepartureRequest,
    success: [DepartureReport, DepartureStatus.pipe(HttpApiSchema.status(202))],
    error: [
      CrossSiteRequest,
      HttpApiSchema.Empty(400),
      HttpApiSchema.Empty(404),
      DepartureStatus.pipe(HttpApiSchema.status(409)),
      HttpApiSchema.Empty(502),
      HttpApiSchema.Empty(503)
    ]
  }).annotate(
    OpenApi.Description,
    "An operator must type the exact stored slug. Deletion is permanent. Repeat a 202 with the same id and slug. A 409 distinguishes completed deletion, unknown id, wrong slug, an active operation, pending settlement or a retained PostgreSQL copy. A 502 or 503 leaves the outcome unknown. Retry with the same id and slug."
  )
) {}

/** Founding and departure documented for the operator's tools. @category models */
export class OperatorApi extends HttpApi.make("operator")
  .add(Founding)
  .annotate(OpenApi.Title, "Operator API")
  .annotate(OpenApi.Transform, describeOperatorDocument) {}
