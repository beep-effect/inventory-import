/**
 * Compare the RPC registered for the member browser with each deployed Items caller.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { ItemPage, ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"

import { digits } from "../support/cost.ts"
import wire from "./supported/items-page.json"
import { BrowserPage, acceptedRequest, previews, replies, requests } from "./supported/page.ts"
import failures from "./supported/refusals.json"

const generate = (label: string) => {
  const found = A.findFirst(
    CatalogMemberApi.serves,
    (member) => member.kind === "Query" && member.queryName === "ItemsPage"
  )
  const entry = O.getOrThrowWith(found, () => Invariant.make({ message: label }))
  assertTrue(entry.kind === "Query" && entry.queryName === "ItemsPage", label)
  const rpc = entry.rpc
  expect(CatalogMemberApi.group.requests.has("ItemsPage"), label).toBe(true)
  return {
    rpc,
    inventory: {
      input: S.toJsonSchemaDocument(rpc.payloadSchema),
      output: S.toJsonSchemaDocument(rpc.successSchema),
      errors: S.toJsonSchemaDocument(rpc.errorSchema),
      middleware: A.map(entry.middleware, (middleware) => S.toJsonSchemaDocument(middleware.error))
    }
  }
}

const checkPage = ({ body, label }: { readonly body: unknown; readonly label: string }) => {
  expect(BrowserPage.accepts(body), label).toBe(true)
  return O.getOrThrowWith(BrowserPage.decode(body), () => Invariant.make({ message: label }))
}

it.effect(
  "the model sends the version with the values and the deployed browser still reads the row",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { rpc } = generate("versioned ItemsPage")
    const previous = replies.populated
    const data = A.map(previous.data, (row) => ({ ...row, version: "confirm/2/0" }))
    const answer = { ...previous, data }
    const page = yield* S.decodeUnknownEffect(rpc.successSchema)(answer)
    assertTrue(ModelItemPage.is(page))
    const encoded = yield* S.encodeEffect(rpc.successSchema)(page)
    expect(encoded).toEqual(answer)
    const older = checkPage({ body: encoded, label: "old browser reads versioned rows" })
    const original = yield* ItemPage.decodeUnknownEffect(previous)
    expect(older).toEqual(original)
    const missing = yield* ModelItemPage.decodeUnknownEffect(previous).pipe(Effect.flip, Effect.orDie)
    assertTrue(S.isSchemaError(missing))
  })
)

for (const preview of previews) {
  const forward = `CatalogMemberApi ItemsPage old caller -> candidate server ${preview.revision}`
  const reverse = `CatalogMemberApi ItemsPage newer caller -> older server ${preview.revision}`
  it(forward, () => {
    const { inventory, rpc } = generate(forward + " inventory")
    expect(inventory, forward + " inventory").toMatchObject({
      ...wire,
      output: {
        ...wire.output,
        schema: { anyOf: [S.toJsonSchemaDocument(ModelItemPage).schema, wire.output.schema] }
      }
    })
    for (const [name, request] of R.toEntries(requests)) {
      const decoded = O.getOrThrowWith(S.decodeOption(rpc.payloadSchema)(request), () =>
        Invariant.make({ message: forward + " " + name })
      )
      expect(decoded.input, forward + " " + name).toEqual(request.input)
    }
    for (const [name, reply] of R.toEntries(replies)) checkPage({ body: reply, label: forward + " " + name })
  })
  it.effect(
    reverse,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { rpc } = generate(reverse + " inventory")
      for (const [name, request] of R.toEntries(requests)) {
        const input = yield* ItemQuery.decodeUnknownEffect(request.input)
        const payload = yield* S.encodeEffect(rpc.payloadSchema)({ ...request, input })
        expect(acceptedRequest(payload), reverse + " " + name).toBe(true)
      }
      for (const [name, reply] of R.toEntries(replies)) {
        const page = yield* S.decodeUnknownEffect(rpc.successSchema)(reply)
        const encoded = yield* S.encodeEffect(ItemPage)(page)
        expect(encoded, reverse + " " + name).toEqual(reply)
        expect(A.map(page.data, (item) => digits(item.unitCost))).toEqual(A.map(reply.data, (item) => item.unitCost))
      }
      const refusal = yield* NotSignedIn.decodeUnknownEffect(failures.signedOut)
      expect(refusal, reverse + " signed out").toMatchObject(failures.signedOut)
      for (const name of ["unavailable", "waiting"] as const) {
        const failure: unknown = failures[name]
        const decoded = yield* S.decodeUnknownEffect(rpc.errorSchema)(failure)
        expect(decoded, reverse + " " + name).toMatchObject(failures[name])
      }
    })
  )
  it(forward + " controls", () => {
    const extra = { ...replies.populated, optional: true }
    checkPage({ body: extra, label: forward + " tolerant" })
    assertNone(BrowserPage.decode(extra, { onExcessProperty: "error" }))
    for (const [name, broken] of R.toEntries({
      wrapped: { page: replies.populated },
      renamed: { items: [], total: 0, pageCount: 0 }
    })) {
      const label = forward + " " + name
      expect(() => checkPage({ body: broken, label })).toThrow(label)
    }
    const label = forward + " required receipt"
    const requiresReceipt = S.is(S.Struct({ input: ItemQuery, atLeast: S.Array(S.Unknown) }))
    expect(() => expect(requiresReceipt(requests.initial), label).toBe(true)).toThrow(label)
  })
}
