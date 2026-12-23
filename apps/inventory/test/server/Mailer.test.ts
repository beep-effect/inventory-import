/**
 * A synthetic HTTP transport for the two notice operations on the Resend client.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { RuntimeContext } from "alchemy/RuntimeContext"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Mailer } from "@inventory/access-domain/People/Mailer.external"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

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

const headers: Array<string | undefined> = []
const http = HttpClient.make((request) =>
  Effect.sync(() => {
    const key = request.headers["idempotency-key"]
    const seen = A.contains(headers, key)
    headers.push(key)
    const response = !seen
      ? Response.json({ id: "625f673e-9583-4758-9471-052ec2e970ce" })
      : Response.json({ name: "invalid_idempotent_request", message: "Key reused" }, { status: 409 })
    return HttpClientResponse.fromWeb(request, response)
  })
)
const text = () => ({ subject: "Test", text: "Test notice" })
const configured = noticeMailer(
  O.some({
    key: Redacted.make("synthetic"),
    from: "noreply@example.test",
    allows: (address) => Redacted.value(address) === "bo@example.test",
    words: text,
    http
  })
)
layer(Layer.merge(configured, RuntimeContext.phantom))("restricted delivery", (it) => {
  it.effect(
    "the distilled client sends the event key and accepts a previously used key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Delivery> {
      const to = yield* AccountEmail.decodeEffect("bo@example.test")
      const outside = yield* AccountEmail.decodeEffect("outside@example.test")
      const mailer = yield* Mailer
      const refused = yield* mailer.added({ ...added, to: outside })
      expect(refused).toEqual({ delivery: "NotSent" })
      expect(headers).toEqual([])
      const sent = yield* mailer.added({ ...added, to })
      const retried = yield* mailer.added({ ...added, to })
      expect(sent).toEqual(accepted)
      expect(retried).toEqual(accepted)
      const imports = yield* ImportMailer
      const correction = {
        organizationId,
        to,
        key: "Import/example/4",
        notice: ImportNotice.cases.ImportTakenBack.make({ removed: 1, restored: 2, kept: 3, keptReplaced: 4 })
      }
      const corrected = yield* imports.send(correction)
      const repeated = yield* imports.send(correction)
      expect(corrected).toEqual(accepted)
      expect(repeated).toEqual(accepted)
      expect(headers).toEqual([added.key, added.key, correction.key, correction.key])
    })
  )
})
