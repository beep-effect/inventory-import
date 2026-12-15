import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertUndefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { Data } from "@beep/github/Rest"
import { PageOptions } from "@beep/github/Rest"

import { repositoryFixture } from "./support/fixtures.ts"

describe("Rest.Data", () => {
  it("preserves bodyful and bodyless successful payloads for a route union", () => {
    type Payload = Data<"GET /repos/{owner}/{repo}" | "DELETE /repos/{owner}/{repo}">
    const bodyful: Payload = repositoryFixture({ full_name: "acme/widget" })
    const bodyless: Payload = ""
    const exact: [Payload] extends [Data<"GET /repos/{owner}/{repo}"> | ""]
      ? [Data<"GET /repos/{owner}/{repo}"> | ""] extends [Payload]
        ? true
        : never
      : never = true
    assert.isTrue(exact)
    assert.strictEqual(bodyful.full_name, "acme/widget")
    assert.strictEqual(bodyless, "")
  })
})

describe("PageOptions", () => {
  it("accepts a page size inside GitHub's range", () => {
    assert.strictEqual(PageOptions.make({ perPage: 1 }).perPage, 1)
    assert.strictEqual(PageOptions.make({ perPage: 100 }).perPage, 100)
  })

  it("refuses a page size above the 100 GitHub silently caps at", () => {
    assertNone(PageOptions.makeOption({ perPage: 250 }))
  })

  it("refuses a zero or negative page size", () => {
    assertNone(PageOptions.makeOption({ perPage: 0 }))
    assertNone(PageOptions.makeOption({ perPage: -1 }))
  })

  it("refuses a fractional page size", () => {
    assertNone(PageOptions.makeOption({ perPage: 2.5 }))
  })

  it("refuses a zero page budget", () => {
    assertNone(PageOptions.makeOption({ maxPages: 0 }))
  })

  it("allows both fields to be absent", () => {
    const options = PageOptions.make({})
    assertUndefined(options.perPage)
    assertUndefined(options.maxPages)
  })

  it.effect(
    "surfaces an out-of-range page size as a SchemaError when decoded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOptions> {
      const error = yield* PageOptions.decodeEffect({ perPage: 101 }).pipe(Effect.flip)
      assert.isTrue(S.isSchemaError(error))
    })
  )

  it("all reads full pages with no page bound", () => {
    assert.strictEqual(PageOptions.all.perPage, 100)
    assertUndefined(PageOptions.all.maxPages)
  })

  it("first bounds the walk to a single page", () => {
    const options = PageOptions.first(5)
    assert.strictEqual(options.perPage, 5)
    assert.strictEqual(options.maxPages, 1)
  })
})
