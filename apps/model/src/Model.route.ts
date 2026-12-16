/**
 * Which Api of the model's Worker answers a request: for each model the Worker hosts (`HostedModel`), one address for
 * what a member's page may send (`/<model>/member`) and one for what the site's Worker sends (`/<model>/server`), and
 * nothing for any other path. An Api's own `fetch` does not read the path (`@alchemy.run/domain/src/Api.ts`, `serve`:
 * an upgrade is a live read, anything else one RPC call), so the Worker chooses the Api by the model its path names and
 * the Api after it. The site's Worker forwards a page's call to a member address only (host-04, host-14); a server
 * address is reached by the site's own code over the service binding. The one thing not to break: a path under a
 * member address never reaches an Api that serves a command a browser may not send, and a name that is not hosted
 * reaches no Api at all. The access model is served at three fixed addresses of its own: `/access/member`,
 * `/access/server`, and `/access/admin`, what a named operator's own session may send, which the site forwards only
 * for a session the operator list names. The private demo founding operation has its own binding path under
 * `/access/server`, guarded by the completed claim ledger.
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

import type { HostedModel } from "./HostedModel.schema.ts"
import type { ApiSegment } from "./HostedModel.schema.ts"
import { ModelAddress } from "./HostedModel.schema.ts"
import { serveMemberRequest, serveMemberRequestAt } from "./Session.layer.ts"

/**
 * The two Apis one hosted model serves: what a member's page may send, and what only the site's Worker sends.
 *
 * @category models
 */
export type ServedApis = R.ReadonlyRecord<ApiSegment, ApiServer>

/**
 * The APIs for the hosted models and the private operations for usernames and demo founding.
 *
 * @category models
 */
export type HostedApis = R.ReadonlyRecord<HostedModel, ServedApis> & {
  readonly usernameServer: ApiServer
  readonly accessMember: ApiServer
  readonly accessServer: ApiServer
  readonly accessAdmin: ApiServer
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
export const accessMemberPath = "/access/member"

/**
 * Where the access model's server Api is served: reached only through the service binding.
 *
 * @category constants
 */
export const accessServerPath = "/access/server"

/**
 * Where the access model's admin Api is served: what a named operator's own session may send, judged by the Worker's
 * `AdminSession`.
 *
 * @category constants
 */
export const accessAdminPath = "/access/admin"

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
  if (at(usernameServerPath)) return yield* hosted.usernameServer.fetch
  if (at(accessMemberPath))
    return yield* serveMemberRequestAt({ path: accessMemberPath, fetch: hosted.accessMember.fetch })
  if (at(demoFoundingPath)) return yield* hosted.demoFounding
  if (at(accessServerPath)) return yield* hosted.accessServer.fetch
  if (at(accessAdminPath)) return yield* hosted.accessAdmin.fetch
  const served = O.flatMap(url, (url) => ModelAddress.decodeOption(url.pathname))
  if (O.isNone(served)) return HttpServerResponse.empty({ status: 404 })
  const { model, api } = served.value
  const fetch = hosted[model][api].fetch
  return yield* api === "member" ? serveMemberRequest({ model, fetch }) : fetch
})
