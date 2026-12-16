/**
 * The app's models as the screens reach them (web-02, web-09): each model's member Api on the app's own
 * origin at that model's address (`/api/model/<model>/member`, the site Worker's forwarding route: usage's is
 * `/api/model/usage/member` and Catalog's is `/api/model/catalog/member`). Commands and one-shot reads go over HTTP.
 * Live reads open a WebSocket at the member's address.
 *
 * **Details**
 *
 * The one thing not to break: what a page sends is its own member's (web-03). Every call names the member the page is
 * for in the page's member header, as `ofThisPage` names every HTTP request, and a call refused `NotSignedIn` does what
 * a 401 does there (the kit's model atoms, `@inventory/client/Model.runtime`): who is signed in is asked once, the same member
 * sends it once more, a read for the organization the person left waits until they are back, and a command is said
 * as not sent. A live read carries no header: its
 * address names the member instead (`makeModelAtoms`'s `liveClient`), and the site's Worker checks that.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as HttpClient from "effect/http/HttpClient"
import type * as RpcClient from "effect/rpc/RpcClient"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as Socket from "effect/socket/Socket"

import * as Domain from "@alchemy.run/domain"

import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { Session as AccessSession } from "@inventory/access-domain/Actor/Session.middleware"
import { Session as CatalogSession } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { serverAnswered } from "@inventory/client/Connection.browser"
import { modelHttpClient } from "@inventory/client/Http.browser"
import { makeModelAtoms } from "@inventory/client/Model.runtime"
import type { Member } from "@inventory/kernel/Member"
import { HostedModel } from "@inventory/model-app/HostedModel"
import { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { traceContextHeld } from "@/Telemetry/TraceContext.layer"

import { modelLiveMemberParam, modelRoutePrefix } from "../../api/Model.contract.ts"
import { withPageMember, withReaderHeaders } from "./OfThisPage.rules.ts"

/** A path under the forwarding route, as an address on the app's own origin (the library's socket needs one whole). */
const onOwnOrigin = (path: string): string => `${globalThis.location.origin}${modelRoutePrefix}${path}`

// The page member's header is added when the RPC protocol dispatches a call. The model atoms send a command as the
// member who pressed it or cancel it before dispatch. This middleware can refuse with `NotSignedIn`. A refusal returned
// by the server arrives later, so `readAsPageMember` and `sentAsPageMember` handle it when they read the answer.

/**
 * The usage client's requests carry the page's member header.
 *
 * @category layers
 */
export const UsageSessionClient = RpcMiddleware.layerClient(Session, ({ next, request }) =>
  Effect.flatMap(withPageMember(request.headers), (headers) => next({ ...request, headers }))
)

/** The catalog client's requests carry the same page member header through Catalog's own session middleware. */
const CatalogSessionClient = RpcMiddleware.layerClient(CatalogSession, ({ next, request }) =>
  Effect.flatMap(withPageMember(request.headers), (headers) => next({ ...request, headers }))
)

/** The HTTP client a model's protocol sends its calls with: the kit's, and every answer tells the page it is back. */
const ModelHttp = HttpClient.HttpClient.pipe(
  Effect.service,
  Effect.map((client) =>
    client.pipe(
      HttpClient.mapRequestEffect(withReaderHeaders),
      HttpClient.tap((response) => Effect.sync(() => serverAnswered(response.status)))
    )
  ),
  Layer.effect(HttpClient.HttpClient),
  Layer.provide(modelHttpClient)
)

const AccessSessionClient = RpcMiddleware.layerClient(AccessSession, ({ next, request }) =>
  withPageMember(request.headers).pipe(Effect.flatMap((headers) => next({ ...request, headers })))
)

/**
 * The Access member client over the page's HTTP forwarding route.
 *
 * @category layers
 */
export const AccessMemberClientLive = AccessMemberApi.layerClient.pipe(
  Layer.provide(traceContextHeld(Domain.protocolHttp(onOwnOrigin(HostedModel.memberPath("access"))))),
  Layer.provide(Layer.mergeAll(ModelHttp, AccessSessionClient))
)

/**
 * The usage model's member client over `protocol`, with what every one the page holds is given: the HTTP client, the
 * session's half (`UsageSessionClient`), and the page's switch on its trace context (`traceContextHeld`: no call or
 * live read names the page's span until its exporters are plugged in). The page's are over the WebSocket protocol
 * (`usageAt`); its test gives it the protocol in process, so what it holds is the client the page builds.
 *
 * @category layers
 */
export const usageClientOver = <E, R>(protocol: Layer.Layer<RpcClient.Protocol, E, R>) =>
  UsageMemberApi.layerClient.pipe(
    Layer.provide(traceContextHeld(protocol)),
    Layer.provide(Layer.mergeAll(ModelHttp, Socket.layerWebSocketConstructorGlobal, UsageSessionClient))
  )

/** The usage model's member client at `address`, over its WebSocket protocol. */
const usageAt = (address: string) => usageClientOver(Domain.protocolWebSocket(address))

/** Where the page reaches the usage model's member Api: `/usage/member` under the forwarding route. */
const usageMemberPath = HostedModel.memberPath("usage")

/**
 * The usage model's member client for the page's calls, which the app's runtime holds (`appRuntime`, Api.runtime.ts).
 *
 * @category layers
 */
export const UsageClientLive = usageAt(onOwnOrigin(usageMemberPath))

/** A live read carries the page's member in its address query. */
const liveAddressOn =
  (path: string) =>
  (member: O.Option<Member>): string =>
    member.pipe(
      O.match({
        onNone: () => onOwnOrigin(path),
        onSome: (one) => {
          const address = new URL(onOwnOrigin(path))
          address.searchParams.set(modelLiveMemberParam, one.id)
          return address.href
        }
      })
    )

/**
 * The usage model's atoms (`@inventory/client/Model.runtime`), for a screen of the usage model: its commands and its
 * watched views, each live read on a client of its member's own.
 *
 * @category constants
 */
export const usageAtoms = makeModelAtoms(UsageMemberApi.Client, {
  liveClient: (member) => member.pipe(liveAddressOn(usageMemberPath), usageAt)
})

/**
 * Builds the Catalog client with the same browser transport services as Usage.
 *
 * @category layers
 */
export const catalogClientOver = <E, R>(protocol: Layer.Layer<RpcClient.Protocol, E, R>) =>
  CatalogMemberApi.layerClient.pipe(
    Layer.provide(traceContextHeld(protocol)),
    Layer.provide(Layer.mergeAll(ModelHttp, Socket.layerWebSocketConstructorGlobal, CatalogSessionClient))
  )

const catalogMemberPath = HostedModel.memberPath("catalog")
const catalogAt = (address: string) => catalogClientOver(Domain.protocolWebSocket(address))

/**
 * The Catalog client for commands and one-shot reads on the app's runtime.
 *
 * @category layers
 */
export const CatalogClientLive = catalogAt(onOwnOrigin(catalogMemberPath))

/**
 * A Catalog live read opens its own client at the current member's address.
 *
 * @category constants
 */
export const catalogLiveReads = {
  liveClient: (member: O.Option<Member>) => member.pipe(liveAddressOn(catalogMemberPath), catalogAt)
}
