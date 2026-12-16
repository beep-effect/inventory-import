/**
 * Public entry to the synthetic exercise and an authenticated handoff of the three saved sample items.
 * The service has no access to the site's session, D1 binding or inventory write paths.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as HttpRouter from "effect/http/HttpRouter"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { purchasingSample } from "@inventory/catalog-host/PurchasingSample"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import {
  confirmedPurchasingRequest,
  needsPurchasingMember,
  purchasingRequest,
  purchasingWrite
} from "./Purchasing.rules.ts"

/**
 * The Website can reach the private Worker over this binding only.
 *
 * @category models
 */
export interface PurchasingBinding {
  readonly fetch: (request: Request) => Promise<Response>
}

const answer = (status: number) => (message: string) =>
  HttpServerResponse.raw(Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } }), { status })

const forward = (service: PurchasingBinding) => (request: Request | Response) =>
  Effect.tryPromise(() => (request instanceof Response ? Promise.resolve(request) : service.fetch(request))).pipe(
    Effect.map((r) => HttpServerResponse.raw(r, { status: r.status })),
    Effect.catch(() => Effect.succeed(answer(502)("Purchasing could not be reached.")))
  )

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
      SessionLookup | Effect.Services<typeof purchasingSample>
    > {
      const sessions = yield* SessionLookup
      const sample = yield* purchasingSample
      yield* router.add(
        "GET",
        "/api/purchasing/available",
        HttpServerResponse.empty({
          status: 204,
          headers: { "x-purchasing": binding ? "available" : "off" }
        })
      )
      if (!binding) {
        yield* router.add("*", "/purchasing/*", answer(404)("This website has no purchasing exercise."))
        return
      }
      const handle = Effect.fnUntraced(
        function* (
          launch: boolean
        ): Effect.fn.Return<
          HttpServerResponse.HttpServerResponse,
          HttpServerError.RequestError | Cause.UnknownError | NotSignedIn | StorageUnavailable,
          HttpServerRequest.HttpServerRequest | HttpRouter.RouteContext
        > {
          const request = yield* HttpServerRequest.HttpServerRequest
          const source = yield* HttpServerRequest.toWeb(request)
          if (!launch && !needsPurchasingMember(source)) {
            const guest = yield* Effect.tryPromise(() => purchasingRequest({ request: source }))
            return yield* forward(binding)(guest)
          }
          if ((launch || source.method === "POST") && !purchasingWrite(source)) {
            return answer(403)("Open the exercise from this website.")
          }
          const verdict = yield* sessions.verdictOf(request.headers)
          const active = yield* sessions.memberNow(verdict.member)
          if (O.isNone(active) || !Member.allows(active.value, "editor") || O.isSome(verdict.impersonator)) {
            return answer(403)("Open the sample in your own import workspace.")
          }
          const { organizationId, id: memberId } = active.value
          const member = { organizationId, memberId }
          if (!launch) {
            const scoped = yield* Effect.tryPromise(() => purchasingRequest({ request: source, member }))
            return yield* forward(binding)(scoped)
          }
          const params = yield* HttpRouter.params
          const ids = O.all({
            importId: ImportId.decodeOption(params["importId"] ?? ""),
            batchId: ConfirmId.decodeOption(params["batchId"] ?? "")
          })
          if (O.isNone(ids)) return answer(400)("Choose a confirmed sample.")
          const result = yield* sample({ ...ids.value, organizationId })
          if (O.isNone(result))
            return answer(409)(
              "Confirm the full food supplier sample first. The saved items must still match this batch."
            )
          const confirmed = result.value
          const handoff = yield* Effect.tryPromise(() => confirmedPurchasingRequest({ member, read: confirmed }))
          return yield* forward(binding)(handoff)
        },
        Effect.catchTag("NotSignedIn", () => Effect.succeed(answer(401)("Sign in again to open this saved sample."))),
        Effect.catch(() => Effect.succeed(answer(503)("The exercise could not be opened. Try again.")))
      )
      yield* router.add("GET", "/purchasing", HttpServerResponse.redirect("/purchasing/", { status: 308 }))
      yield* router.add("*", "/purchasing/*", handle(false))
      yield* router.add("POST", "/api/purchasing/confirmed/:importId/:batchId", handle(true))
    })
  )
