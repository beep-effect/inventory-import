/**
 * Which Api of the model's Worker answers a request: for each model the Worker hosts (`HostedModel`), one address for
 * what a member's page may send (`/<model>/member`) and one for what the site's Worker sends (`/<model>/server`), and
 * nothing for any other path. An Api's own `fetch` does not read the path (`@alchemy.run/domain/src/Api.ts`, `serve`:
 * an upgrade is a live read, anything else one RPC call), so the Worker chooses the Api by the model its path names and
 * the Api after it. The site's Worker forwards a page's call to a member address only (host-04, host-14); a server
 * address is reached by the site's own code over the service binding. The one thing not to break: a path under a
 * member address never reaches an Api that serves a command a browser may not send, and a name that is not hosted
 * reaches no Api at all. Access also serves `/access/admin`, which the site forwards only for a session the operator
 * list names.
 * A separate private path under `/access/server` founds one demo workspace from a completed invitation claim.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import type * as HttpBody from "effect/http/HttpBody"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { ApiServer } from "@alchemy.run/domain/Api"

import { demoFoundingPath } from "@inventory/access-domain/AccessServer.api"
import { usernameServerPath } from "@inventory/access-domain/Username/UsernameServer.api"
import { assistantPath } from "@inventory/catalog-host/ViewReader"

import type { ApiSegment } from "./HostedModel.schema.ts"
import { HostedModel, ModelAddress } from "./HostedModel.schema.ts"
import { serveMemberRequestAt } from "./Session.layer.ts"

/**
 * The two Apis one hosted model serves: what a member's page may send, and what only the site's Worker sends.
 *
 * @category models
 */
export type ServedApis = R.ReadonlyRecord<ApiSegment, ApiServer>

/**
 * The two APIs for each hosted model, the operator API and the private username and demo operations.
 *
 * @category models
 */
export type HostedApis = R.ReadonlyRecord<HostedModel, ServedApis> & {
  readonly assistant: HostedApis["demoFounding"]
  /** Stateless catalog reads over the private binding. */
  readonly catalogMcp: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    HttpServerError.HttpServerError,
    HttpServerRequest.HttpServerRequest | Scope.Scope
  >
  readonly usernameServer: ApiServer
  readonly accessAdmin: ApiServer
  readonly history?: HostedApis["demoFounding"]
  readonly departure?: HostedApis["demoFounding"]
  readonly demoFounding: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    never,
    HttpServerRequest.HttpServerRequest
  >
}

/**
 * Where the access model's member Api is served: what a member's page may ask of it, behind the Worker's session.
 *
 * @category constants
 */
export const accessMemberPath = HostedModel.memberPath(HostedModel.Enum.access)

/**
 * Where the access model's server Api is served: reached only through the service binding.
 *
 * @category constants
 */
export const accessServerPath = HostedModel.serverPath(HostedModel.Enum.access)

/**
 * Where the access model's admin Api is served: what a named operator's own session may send, judged by the Worker's
 * `AdminSession`.
 *
 * @category constants
 */
export const accessAdminPath = "/access/admin"

/** The operator's confirmed request, carried only by the site. @category constants */
export const departurePath = "/access/admin/departure"

/** Private history reads use the active organization of the signed-in admin. @category constants */
export const historyPath = "/catalog/server/history"

/** Private routes have exact paths. A member request can never select the administrative or founding operation. */
const privateApi = ({ hosted, at }: { readonly hosted: HostedApis; readonly at: (path: string) => boolean }) => {
  if (at(assistantPath)) return O.some(hosted.assistant)
  if (at(usernameServerPath)) return O.some(hosted.usernameServer.fetch)
  if (at(demoFoundingPath)) return O.some(hosted.demoFounding)
  if (at(historyPath)) return O.fromUndefinedOr(hosted.history)
  if (at(departurePath)) return O.fromUndefinedOr(hosted.departure)
  if (at(accessAdminPath)) return O.some(hosted.accessAdmin.fetch)
  return O.none()
}

/**
 * The Worker's `fetch`: the Api of the hosted model its path names, and a 404 with no body for any other path, so
 * nothing about the models is said to a request that names none of them.
 *
 * @category programs
 */
export const routeByModel = Effect.fnUntraced(function* (
  hosted: HostedApis
): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  HttpBody.HttpBodyError | HttpServerError.HttpServerError,
  HttpServerRequest.HttpServerRequest | Scope.Scope
> {
  const request = yield* HttpServerRequest.HttpServerRequest
  const url = HttpServerRequest.toURL(request)
  // The HTTP RPC client joins the endpoint to an empty POST path, adding one trailing slash.
  const at = (path: string) => O.exists(url, ({ pathname }) => pathname === path || pathname === path + "/")
  if (at("/mcp")) return yield* hosted.catalogMcp
  const dedicated = privateApi({ hosted, at })
  if (O.isSome(dedicated)) return yield* dedicated.value
  const served = O.flatMap(url, (url) => ModelAddress.decodeOption(url.pathname))
  if (O.isNone(served)) return HttpServerResponse.empty({ status: 404 })
  const { model, api } = served.value
  if (model === HostedModel.Enum.access && !at(`/access/${api}`)) {
    return HttpServerResponse.empty({ status: 404 })
  }
  const fetch = hosted[model][api].fetch
  return yield* api === "member" ? serveMemberRequestAt({ path: HostedModel.memberPath(model), fetch }) : fetch
})
