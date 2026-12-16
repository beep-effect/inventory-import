/**
 * The repair helpers collect a forced tool call's streamed parameters into JSON text, take the provider's usage from
 * the finish, and fail with a `RepairError` when the finish never came.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertInclude, assertInstanceOf, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Response from "effect/ai/Response"

import { RepairError } from "@beep/anthropic/AnthropicError"
import {
  AnthropicToolJsonResponse,
  collectToolParamsJson,
  collectToolParamsJsonWithUsage
} from "@beep/anthropic/AnthropicRepair"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("Anthropic repair helpers", () => {
  it.effect(
    "collects streamed tool params until the end marker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const json = yield* collectToolParamsJson(
        Stream.make(
          Response.makePart("tool-params-delta", { delta: '{"repairs":', id: "repair" }),
          Response.makePart("tool-params-delta", { delta: "[]}", id: "repair" }),
          Response.makePart("tool-params-end", { id: "repair" }),
          Response.makePart("tool-params-delta", { delta: "ignored", id: "repair" })
        )
      )

      strictEqual(json, '{"repairs":[]}')
    })
  )

  it.effect(
    "collects terminal repair usage and round-trips the result through JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepairError | S.SchemaError> {
      const result = yield* collectToolParamsJsonWithUsage(
        Stream.make(
          Response.makePart("tool-params-delta", { delta: '{"repairs":[]}', id: "repair" }),
          Response.makePart("tool-params-end", { id: "repair" }),
          Response.makePart("finish", {
            reason: "tool-calls",
            usage: Response.Usage.make({
              inputTokens: { cacheRead: 1, cacheWrite: 2, total: 7, uncached: 4 },
              outputTokens: { reasoning: undefined, text: 3, total: 3 }
            })
          })
        )
      )

      strictEqual(result.paramsJson, '{"repairs":[]}')
      deepStrictEqual(O.fromUndefinedOr(result.usage.inputTokens.total), O.some(7))
      deepStrictEqual(O.fromUndefinedOr(result.usage.outputTokens.total), O.some(3))

      const encoded = yield* AnthropicToolJsonResponse.FromJson.encodeEffect(result)
      const decoded = yield* AnthropicToolJsonResponse.FromJson.decodeEffect(encoded)
      const reencoded = yield* AnthropicToolJsonResponse.FromJson.encodeEffect(decoded)
      strictEqual(reencoded, encoded)
    })
  )

  it.effect(
    "fails with a typed repair error when provider usage metadata is absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AnthropicToolJsonResponse> {
      const error = yield* collectToolParamsJsonWithUsage(
        Stream.make(Response.makePart("tool-params-delta", { delta: '{"repairs":[]}', id: "repair" }))
      ).pipe(Effect.flip)

      assertInstanceOf(error, RepairError)
      assertInclude(error.message, "without provider usage metadata")
    })
  )
})

describe("Anthropic repair response round trips", () => {
  roundTrips({ name: "AnthropicToolJsonResponse.FromJson", schema: AnthropicToolJsonResponse.FromJson })
})
