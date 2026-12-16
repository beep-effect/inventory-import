/**
 * Public entry to the synthetic exercise and an authenticated handoff of the three saved sample items.
 * The service has no access to the site's session, D1 binding or inventory write paths.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"
import * as HttpRouter from "effect/http/HttpRouter"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { PurchasingSample } from "@inventory/catalog-host/PurchasingSample"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import {
  confirmedPurchasingRequest,
  needsPurchasingMember,
  purchasingRequest,
  purchasingResponse,
  purchasingWrite,
  savedSampleSignIn
} from "./Purchasing.rules.ts"

/**
 * The Website can reach the private Worker over this binding only.
 *
 * @category models
 */
export interface PurchasingBinding {
  readonly fetch: typeof globalThis.fetch
}

const raw = (response: Response) => HttpServerResponse.raw(response, { status: response.status })
const problem = (status: number) => (message: string) =>
  Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } })
const answer = (status: number) => (message: string) => raw(problem(status)(message))

const forward = (service: PurchasingBinding) => (request: Request | Response) =>
  request instanceof Response
    ? Effect.succeed(request)
    : Effect.tryPromise({
        try: () => service.fetch(request),
        catch: () => "PurchasingUnavailable"
      }).pipe(Effect.orElseSucceed(() => problem(502)("Purchasing could not be reached.")))

const withRouter = HttpRouter.use

/**
 * Reads the active member afresh before opening a saved import and on every subsequent data request.
 * The public example has no path to the catalog reader.
 *
 * @category layers
 */
export const purchasingRoutes = (binding: PurchasingBinding | undefined) =>
  withRouter(
    Effect.fnUntraced(function* (router): Effect.fn.Return<
      void,
      never,
      SessionLookup | PurchasingSample | Digest.Digest
    > {
      const sessions = yield* SessionLookup
      const service = O.fromNullishOr(binding)
      yield* router.add(
        "GET",
        "/api/purchasing/available",
        HttpServerResponse.empty({
          status: 204,
          headers: { "x-purchasing": O.isSome(service) ? "available" : "off" }
        })
      )
      if (O.isNone(service)) {
        yield* router.add("*", "/purchasing/*", answer(404)("This website has no purchasing exercise."))
        return
      }

      const sample = yield* PurchasingSample
      const digest = yield* Digest.Digest
      const send = forward(service.value)
      const proxy = (input: Parameters<typeof purchasingRequest>[0]) =>
        purchasingRequest(input).pipe(
          Effect.flatMap(send),
          Effect.map(purchasingResponse(input.request)),
          Effect.map(raw)
        )

      // The router ignores a trailing slash. Only redirect the bare path, never the shell itself.
      const guest = (request: Request) =>
        request.method === "GET" && new URL(request.url).pathname === "/purchasing"
          ? Effect.succeed(HttpServerResponse.redirect("/purchasing/", { status: 308 }))
          : proxy({ request })

      const editorOf = Effect.fnUntraced(function* (
        request: HttpServerRequest.HttpServerRequest
      ): Effect.fn.Return<O.Option<Member>, NotSignedIn | StorageUnavailable> {
        const verdict = yield* sessions.verdictOf(request.headers)
        if (O.isSome(verdict.impersonator)) return O.none()
        const active = yield* sessions.memberNow(verdict.member)
        return O.filter(active, (member) => Member.allows(member, "editor"))
      })

      const openConfirmed = Effect.fnUntraced(function* (
        editor: Member
      ): Effect.fn.Return<
        HttpServerResponse.HttpServerResponse,
        S.SchemaError | StorageUnavailable,
        HttpRouter.RouteContext | Digest.Digest
      > {
        const params = yield* HttpRouter.params
        const ids = O.all({
          importId: O.flatMap(O.fromNullishOr(params["importId"]), ImportId.decodeOption),
          batchId: O.flatMap(O.fromNullishOr(params["batchId"]), ConfirmId.decodeOption)
        })
        if (O.isNone(ids)) return answer(400)("Choose a confirmed sample.")
        const { organizationId, id: memberId } = editor
        const result = yield* sample.read({ ...ids.value, organizationId })
        if (O.isNone(result))
          return answer(409)(
            "Confirm the full food supplier sample first. The saved items must still match this batch."
          )
        const read = result.value
        const handoff = yield* confirmedPurchasingRequest({ member: { organizationId, memberId }, read })
        return yield* send(handoff).pipe(Effect.map(raw))
      })

      const handle = Effect.fnUntraced(
        function* (
          launch: boolean
        ): Effect.fn.Return<
          HttpServerResponse.HttpServerResponse,
          HttpServerError.RequestError | S.SchemaError | NotSignedIn | StorageUnavailable,
          HttpServerRequest.HttpServerRequest | HttpRouter.RouteContext | Digest.Digest
        > {
          const request = yield* HttpServerRequest.HttpServerRequest
          const source = yield* HttpServerRequest.toWeb(request)
          if (!launch && !needsPurchasingMember(source)) return yield* guest(source)
          // The confirmed handoff is registered for POST only. Validate every member write before lookup.
          if (source.method === "POST" && !purchasingWrite(source)) {
            return answer(403)("Open the exercise from this website.")
          }
          const active = yield* editorOf(request)
          if (O.isNone(active)) return answer(403)("Open the sample in your own import workspace.")
          if (launch) return yield* openConfirmed(active.value)
          const { organizationId, id: memberId } = active.value
          return yield* proxy({ request: source, member: { organizationId, memberId } })
        },
        Effect.provideService(Digest.Digest, digest),
        Effect.catchTag("NotSignedIn", () => Effect.succeed(answer(401)(savedSampleSignIn))),
        Effect.orElseSucceed(() => answer(503)("The exercise could not be opened. Try again."))
      )
      yield* router.add("GET", "/purchasing", handle(false))
      yield* router.add("*", "/purchasing/*", handle(false))
      yield* router.add("POST", "/api/purchasing/confirmed/:importId/:batchId", handle(true))
    })
  ).pipe(Layer.provide(PurchasingSample.layer), Layer.provide(Digest.layerWebCrypto))
