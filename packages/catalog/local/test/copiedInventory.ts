/**
 * A copied inventory of one item, found complete, as the feed's reader leaves it.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"

import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { ShapeMessage } from "../src/internal/shapeMessage.ts"
import { headAt, itemMessage, markerMessage, stored, upToDate } from "./feedServer.ts"

type Failure = DatabaseFailure | S.SchemaError

export const copiedSku = "SHH-9574"

/** Copies the item and checks the copy against the inventory's own log. Answers what the check found. */
export const copies = Effect.fnUntraced(function* (): Effect.fn.Return<
  string,
  Failure,
  InventoryReplica | Digest.Digest
> {
  const replica = yield* InventoryReplica
  const fields = stored([copiedSku, "12.5"])
  const marker = yield* markerMessage({ items: [fields], position: 1 })
  const messages = yield* ShapeMessage.decodeAnswer([itemMessage({ fields }), marker, upToDate])
  yield* replica.apply({ batch: { messages, handle: "first", offset: "1_0" }, guard: Effect.void })
  const head = yield* S.decodeEffect(ScopeHead)(headAt(1))
  const at = yield* DateTime.now
  return yield* replica.settle({ head, at, guard: Effect.void })
})
