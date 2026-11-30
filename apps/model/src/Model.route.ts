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

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpBody from "effect/http/HttpBody"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { ApiServer } from "@alchemy.run/domain/Api"

import { HostedModel } from "./HostedModel.schema.ts"

/** The two Apis one hosted model serves: what a member's page may send, and what only the site's Worker sends. */
export interface ServedApis {
  readonly member: ApiServer
  readonly server: ApiServer
}

/** Every model the Worker hosts, each with its two Apis: one entry for each name of `HostedModel`, no more. */
export type HostedApis = { readonly [model in HostedModel]: ServedApis }

/** Which of a model's two Apis a path's second segment names. */
const ApiSegment = S.Literals(["member", "server"])

/**
 * The model a path names and which of its Apis: `/usage/member` and `/usage/member/m-1` are usage's member Api,
 * `/usage/server` its server's; a path whose first segment is no hosted model, or whose second is neither, is none.
 */
const servedBy = (path: string) => {
  const segments = Str.split("/")(path)
  return O.all({
    model: A.get(segments, 1).pipe(O.flatMap(S.decodeUnknownOption(HostedModel))),
    api: A.get(segments, 2).pipe(O.flatMap(S.decodeUnknownOption(ApiSegment)))
  })
}

/**
 * The Worker's `fetch`: the Api of the hosted model its path names, and a 404 with no body for any other path, so
 * nothing about the models is said to a request that names none of them.
 */
export const routeByModel = Effect.fnUntraced(function* (
  hosted: HostedApis
): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  HttpBody.HttpBodyError | HttpServerError.HttpServerError,
  HttpServerRequest.HttpServerRequest | Scope.Scope
> {
  const request = yield* HttpServerRequest.HttpServerRequest
  const served = O.flatMap(HttpServerRequest.toURL(request), (url) => servedBy(url.pathname))
  if (O.isNone(served)) return HttpServerResponse.empty({ status: 404 })
  const { model, api } = served.value
  return yield* hosted[model][api].fetch
})
