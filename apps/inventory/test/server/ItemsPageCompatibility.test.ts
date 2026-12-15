/**
 * Compare the RPC registered for the member browser with each deployed Items caller.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { NotSignedIn } from "@inventory/kernel/AccessError"

import { digits } from "../support/cost.ts"
import wire from "./supported/items-page.json"
import { BrowserPage, acceptedRequest, failures, previews, replies, requests } from "./supported/page.ts"

const generate = (label: string) => {
  const found = A.findFirst(
    CatalogMemberApi.serves,
    (member) => member.kind === "Query" && member.queryName === "ItemsPage"
  )
  assertTrue(O.isSome(found), label)
  const entry = found.value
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

const checkPage = (body: unknown, label: string) => {
  expect(BrowserPage.accepts(body), label).toBe(true)
  expect(O.isSome(BrowserPage.decode(body)), label).toBe(true)
}

for (const preview of previews) {
  const forward = `CatalogMemberApi ItemsPage old caller -> candidate server ${preview.revision}`
  const reverse = `CatalogMemberApi ItemsPage newer caller -> older server ${preview.revision}`
  it(forward, () => {
    const { inventory, rpc } = generate(forward + " inventory")
    expect(inventory, forward + " inventory").toMatchObject(wire)
    for (const [name, request] of R.toEntries(requests)) {
      expect(O.isSome(S.decodeUnknownOption(rpc.payloadSchema)(request)), forward + " " + name).toBe(true)
    }
    for (const [name, reply] of R.toEntries(replies)) checkPage(reply, forward + " " + name)
  })
  it.effect(
    reverse,
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { rpc } = generate(reverse + " inventory")
      for (const [name, request] of R.toEntries(requests)) {
        const input = yield* ItemQuery.decodeUnknownEffect(request.input).pipe(Effect.orDie)
        const payload = yield* S.encodeEffect(rpc.payloadSchema)({ ...request, input }).pipe(Effect.orDie)
        expect(acceptedRequest(payload), reverse + " " + name).toBe(true)
      }
      for (const [name, reply] of R.toEntries(replies)) {
        const page = yield* S.decodeUnknownEffect(rpc.successSchema)(reply).pipe(Effect.orDie)
        expect(yield* S.encodeEffect(ItemPage)(page).pipe(Effect.orDie), reverse + " " + name).toEqual(reply)
        expect(A.map(page.data, (item) => digits(item.unitCost))).toEqual(A.map(reply.data, (item) => item.unitCost))
      }
      expect(O.isSome(S.decodeUnknownOption(NotSignedIn)(failures.signedOut)), reverse + " signed out").toBe(true)
      for (const failure of [failures.unavailable, failures.waiting]) {
        expect(O.isSome(S.decodeUnknownOption(rpc.errorSchema)(failure)), reverse + " " + failure._tag).toBe(true)
      }
    })
  )
  it(forward + " controls", () => {
    const extra = { ...replies.populated, optional: true }
    checkPage(extra, forward + " tolerant")
    expect(O.isNone(BrowserPage.decode(extra, { onExcessProperty: "error" }))).toBe(true)
    for (const [name, broken] of R.toEntries({
      wrapped: { page: replies.populated },
      renamed: { items: [], total: 0, pageCount: 0 }
    })) {
      const label = forward + " " + name
      expect(() => checkPage(broken, label)).toThrow(label)
    }
    const label = forward + " required receipt"
    const required = S.Struct({ input: ItemQuery, atLeast: S.Array(S.Unknown) })
    expect(() => expect(S.is(required)(requests.initial), label).toBe(true)).toThrow(label)
  })
}
