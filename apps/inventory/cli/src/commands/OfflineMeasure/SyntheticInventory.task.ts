/**
 * A stored inventory made up for one run and served as the app's own feed serves it, so the database worker copies it
 * and drops it again with its own code.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import {
  ComparisonRecord,
  comparisonFormat
} from "@inventory/catalog-contract/Comparison/values/ComparisonRecord.value"
import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { skuOf } from "./SyntheticFile.rules.ts"

const organizationId = "org_measure"
const source = "0123456789abcdef0123456789abcdef"
const generations = { full: "0199f0a0-0000-4000-8000-000000000001", empty: "0199f0a0-0000-4000-8000-000000000002" }

// Without a match the copy never changes a row's outcome.
const farFromTheFile = 100_000_000

const itemOf =
  (first: number) =>
  (index: number): ItemFields.Encoded => ({
    sku: skuOf(first + index),
    name: `Stored Foam Insert ${index}`,
    description: "A stored item made up for a measurement.",
    category: "Packaging",
    uom: "EA",
    unitCost: "12.33",
    quantityOnHand: index % 5000,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: false,
    tags: [],
    firstReceivedOn: null,
    dimensions: null,
    vendors: []
  })

const headAt = S.decodeEffect(ScopeHead)
const recordText = S.encodeEffect(S.fromJsonString(ComparisonRecord))
const markerText = S.encodeEffect(S.fromJsonString(CoverageMarker))

const answerOf = Effect.fnUntraced(function* (input: {
  readonly items: ReadonlyArray<ItemFields>
  readonly generation: string
  readonly position: number
}): Effect.fn.Return<ReadonlyArray<unknown>, S.SchemaError, Digest.Digest> {
  const { generation, items, position } = input
  const head = yield* headAt({ organizationId, source, position })
  const digest = yield* comparisonDigest({ organizationId: head.organizationId, items })
  const marker = yield* S.decodeEffect(CoverageMarker)({
    generation,
    cut: { organizationId, source, position, count: items.length, digest }
  })
  const rows = yield* Effect.forEach(
    items,
    Effect.fnUntraced(function* (fields): Effect.fn.Return<unknown, S.SchemaError> {
      const body = yield* recordText(
        ComparisonRecord.make({
          organizationId: head.organizationId,
          position: head.position,
          format: comparisonFormat,
          fields
        })
      )
      return {
        headers: { operation: "insert" },
        value: { kind: "Item", item: `${organizationId}/${fields.sku}`, generation, body }
      }
    }),
    { concurrency: 1 }
  )
  const body = yield* markerText(marker)
  return [
    ...rows,
    { headers: { operation: "insert" }, value: { kind: "Coverage", item: organizationId, generation, body } },
    { headers: { control: "up-to-date" } }
  ]
})

const columns = '{"kind":{"type":"text"},"item":{"type":"text"},"generation":{"type":"text"},"body":{"type":"text"}}'

const shape = (input: {
  readonly messages: ReadonlyArray<unknown>
  readonly handle: string
  readonly cursor: string
}) =>
  HttpServerResponse.fromWeb(
    Response.json(input.messages, {
      headers: {
        "electric-handle": input.handle,
        "electric-offset": "1_0",
        "electric-schema": columns,
        "electric-cursor": input.cursor,
        "electric-up-to-date": ""
      }
    })
  )

/** The answer to a reader of an inventory that is no longer served. It names the one to read instead. */
const replaced = (handle: string) =>
  HttpServerResponse.fromWeb(
    Response.json([{ headers: { control: "must-refetch" } }], { status: 409, headers: { "electric-handle": handle } })
  )

/** What a request says of its reader: the inventory it reads, whether it starts and whether it waits for a change. */
const askedOf = ({ searchParams }: URL) => ({
  handle: O.fromNullishOr(searchParams.get("handle")),
  cursor: searchParams.get("cursor") === "1" ? "2" : "1",
  live: searchParams.has("live"),
  starts: searchParams.get("offset") === "-1"
})

/**
 * The inventory as the site serves it.
 *
 * @category models
 */
export interface SyntheticInventory {
  readonly shape: (url: URL) => Effect.Effect<HttpServerResponse.HttpServerResponse>
  readonly head: Effect.Effect<HttpServerResponse.HttpServerResponse>
  /** Replaces the inventory with an empty one. The worker then deletes every copied item. */
  readonly release: Effect.Effect<void>
}

/**
 * Serve so many items until they are released, then none. With `matching` they are the items of a synthetic file's
 * first rows, so that each comparison finds them all.
 *
 * @category constructors
 */
export const syntheticInventory = Effect.fn("OfflineMeasure.syntheticInventory")(function* ({
  count,
  matching
}: {
  readonly count: number
  readonly matching: boolean
}): Effect.fn.Return<SyntheticInventory, S.SchemaError, Digest.Digest> {
  const items = yield* Effect.forEach(
    count === 0 ? [] : A.makeBy(count, itemOf(matching ? 0 : farFromTheFile)),
    (item) => ItemFields.decodeEffect(item),
    { concurrency: 1 }
  )
  const full = yield* answerOf({ items, generation: generations.full, position: 1 })
  const empty = yield* answerOf({ items: [], generation: generations.empty, position: 2 })
  const released = yield* Deferred.make<void>()
  const upToDate = [{ headers: { control: "up-to-date" } }]
  const now = Deferred.isDone(released).pipe(
    Effect.map((gone) =>
      gone ? { gone, handle: "second", messages: empty } : { gone, handle: "first", messages: full }
    )
  )
  const inventory: SyntheticInventory["shape"] = Effect.fnUntraced(
    function* (url): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
      const { cursor, handle: asked, live, starts } = askedOf(url)
      // An open request waits for a change, as the real feed's does.
      if (live) yield* Deferred.await(released).pipe(Effect.timeoutOption("20 seconds"))
      const { gone, handle, messages } = yield* now
      if (O.exists(asked, (one) => one !== handle)) return replaced(handle)
      if (starts) return shape({ messages, handle, cursor })
      // Nothing changes after the release, so an open request then waits its full time.
      if (live && gone) yield* Effect.sleep("20 seconds")
      return shape({ messages: upToDate, handle, cursor })
    }
  )
  const head = Deferred.isDone(released).pipe(
    Effect.map((gone) => HttpServerResponse.fromWeb(Response.json({ organizationId, source, position: gone ? 2 : 1 })))
  )
  return { shape: inventory, head, release: Deferred.succeed(released, undefined).pipe(Effect.asVoid) }
})
