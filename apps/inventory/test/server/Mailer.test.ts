/**
 * A synthetic HTTP transport for the two notice operations on the Resend client.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertInstanceOf, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { RuntimeContext } from "alchemy/RuntimeContext"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Mailer } from "@inventory/access-domain/People/Mailer.external"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { noticeMailer } from "../../src/server/Mailer.layer.ts"

const organizationId = OrganizationId.make("org_prairie")
const by = MemberId.make("ana")
const added = {
  organizationId,
  by,
  role: "editor",
  key: `Organization/${organizationId}/2`
} as const
const accepted = { delivery: "Sent" } as const
type Delivery =
  | Context.Service.Identifier<typeof Mailer>
  | Context.Service.Identifier<typeof ImportMailer>
  | RuntimeContext
layer(Layer.merge(noticeMailer(O.none()), RuntimeContext.phantom))("disabled delivery", (it) => {
  it.effect(
    "returns NotSent without a client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Delivery> {
      const mailer = yield* Mailer
      const to = yield* AccountEmail.decodeEffect("bo@example.test")
      const response = yield* mailer.added({ ...added, to })
      expect(response).toEqual({ delivery: "NotSent" })
      const imports = yield* ImportMailer
      const result = yield* imports.send({
        organizationId,
        to,
        key: "Import/example/2",
        notice: ImportNotice.cases.ImportIn.make({ created: 1, updated: 0, already: 0, notImported: 0 })
      })
      expect(result).toEqual({ delivery: "NotSent" })
    })
  )
})

// Only a changed payload conflicts with an accepted key. A concurrent attempt has no receipt yet.
const provider = (busyOnce: O.Option<string>) => {
  const attempts: Array<{ readonly key: string; readonly status: number }> = []
  const deliveries: Array<{ readonly key: string; readonly body: string; readonly id: string }> = []
  const http = HttpClient.make((request) =>
    Effect.sync(() => {
      const key = request.headers["idempotency-key"]
      assertDefined(key)
      assertInstanceOf(request.body, HttpBody.Uint8Array)
      const body = new TextDecoder().decode(request.body.body)
      const previous = A.findFirst(deliveries, (sent) => sent.key === key)
      const reply = (response: Response) => {
        attempts.push({ key, status: response.status })
        return HttpClientResponse.fromWeb(request, response)
      }
      if (O.contains(busyOnce, key) && !A.some(attempts, (attempt) => attempt.key === key)) {
        return reply(Response.json({ name: "concurrent_idempotent_requests", message: "In progress" }, { status: 409 }))
      }
      return O.match(previous, {
        onNone: () => {
          const id = `625f673e-9583-4758-9471-052ec2e970c${deliveries.length}`
          deliveries.push({ key, body, id })
          return reply(Response.json({ id }))
        },
        onSome: (sent) =>
          reply(
            sent.body === body
              ? Response.json({ id: sent.id })
              : Response.json({ name: "invalid_idempotent_request", message: "Body changed" }, { status: 409 })
          )
      })
    })
  )
  const configured = noticeMailer(
    O.some({
      key: Redacted.make("synthetic"),
      from: "noreply@example.test",
      allows: (address) => A.contains(["ana@example.test", "bo@example.test"], Redacted.value(address)),
      words: () => ({ subject: "Test", text: "Test notice" }),
      http
    })
  )
  return { layer: Layer.merge(configured, RuntimeContext.phantom), attempts, deliveries }
}

const membership = provider(O.none())
layer(membership.layer)("restricted delivery", (it) => {
  it.effect(
    "reuses the original receipt for the same body and sends no second copy to a changed address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Delivery> {
      const to = yield* AccountEmail.decodeEffect("bo@example.test")
      const changed = yield* AccountEmail.decodeEffect("ana@example.test")
      const outside = yield* AccountEmail.decodeEffect("outside@example.test")
      const mailer = yield* Mailer
      const refused = yield* mailer.added({ ...added, to: outside })
      expect(refused).toEqual({ delivery: "NotSent" })
      expect(membership.attempts).toEqual([])
      const sent = yield* mailer.added({ ...added, to })
      const retried = yield* mailer.added({ ...added, to })
      const reused = yield* mailer.added({ ...added, to: changed })
      expect(sent).toEqual(accepted)
      expect(retried).toEqual(accepted)
      expect(reused).toEqual(accepted)
      expect(membership.attempts).toEqual([
        { key: added.key, status: 200 },
        { key: added.key, status: 200 },
        { key: added.key, status: 409 }
      ])
      expect(membership.deliveries).toHaveLength(1)
    })
  )
})

const anaKey = "ImportNoticeRecipient/example/4/ana"
const boKey = "ImportNoticeRecipient/example/4/bo"
const corrections = provider(O.some(boKey))
layer(corrections.layer)("a take-back with two confirmers", (it) => {
  it.effect(
    "leaves a concurrent 409 for retry and delivers each member's correction only once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Delivery> {
      const imports = yield* ImportMailer
      const notice = ImportNotice.cases.ImportTakenBack.make({ removed: 1, restored: 2, kept: 3, keptReplaced: 4 })
      const ana = yield* AccountEmail.decodeEffect("ana@example.test")
      const bo = yield* AccountEmail.decodeEffect("bo@example.test")
      const first = { organizationId, to: ana, key: anaKey, notice }
      const second = { organizationId, to: bo, key: boKey, notice }
      const sent = yield* imports.send(first)
      const busy = yield* Effect.exit(imports.send(second))
      expect(sent).toEqual(accepted)
      assertSuccess(Exit.findDefect(busy), Invariant.make({ message: "The notice could not be delivered" }))
      const repeated = yield* imports.send(first)
      const completed = yield* imports.send(second)
      expect(repeated).toEqual(accepted)
      expect(completed).toEqual(accepted)
      expect(corrections.attempts).toEqual([
        { key: anaKey, status: 200 },
        { key: boKey, status: 409 },
        { key: anaKey, status: 200 },
        { key: boKey, status: 200 }
      ])
      expect(A.map(corrections.deliveries, (delivery) => delivery.key)).toEqual([anaKey, boKey])
    })
  )
})
