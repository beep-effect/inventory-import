/**
 * Which Api of the model's Worker answers a request: for each model the Worker hosts (`HostedModel`), one address for
 * what a member's page may send (`/<model>/member`) and one for what the site's Worker sends (`/<model>/server`), and
 * nothing for any other path. An Api's own `fetch` does not read the path (`@alchemy.run/domain/src/Api.ts`, `serve`:
 * an upgrade is a live read, anything else one RPC call), so the Worker chooses the Api by the model its path names and
 * the Api after it. The site's Worker forwards a page's call to a member address only (host-04, host-14); a server
 * address is reached by the site's own code over the service binding. The one thing not to break: a path under a
 * member address never reaches an Api that serves a command a browser may not send, and a name that is not hosted
 * reaches no Api at all.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as HttpBody from "effect/http/HttpBody"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { ApiServer } from "@alchemy.run/domain/Api"

import { usernameServerPath } from "@inventory/access-domain/Username/UsernameServer.api"

import type { HostedModel } from "./HostedModel.schema.ts"
import type { ApiSegment } from "./HostedModel.schema.ts"
import { ModelAddress } from "./HostedModel.schema.ts"
import { serveMemberRequest } from "./Session.layer.ts"

/**
 * The two Apis one hosted model serves: what a member's page may send, and what only the site's Worker sends.
 *
 * @category models
 */
export type ServedApis = { readonly [segment in ApiSegment]: ApiServer }

/**
 * The two APIs for each hosted model and the private API for the username registry.
 *
 * @category models
 */
export type HostedApis = { readonly [model in HostedModel]: ServedApis } & { readonly usernameServer: ApiServer }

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
  if (O.exists(url, ({ pathname }) => pathname === usernameServerPath || pathname === usernameServerPath + "/"))
    return yield* hosted.usernameServer.fetch
  const served = O.flatMap(url, (url) => S.decodeOption(ModelAddress)(url.pathname))
  if (O.isNone(served)) return HttpServerResponse.empty({ status: 404 })
  const { model, api } = served.value
  const fetch = hosted[model][api].fetch
  return yield* api === "member" ? serveMemberRequest({ model, fetch }) : fetch
})
