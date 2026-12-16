import { expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { canonicalDocumentJson, decodeEnvelope, refuseRepeatedKeys } from "../src/internal/documentJson.ts"

it.effect(
  "sorts table keys and run IDs while retaining other document fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const envelope = yield* decodeEnvelope({
      text: "capture",
      anchors: [
        ["b", 2],
        ["a", 1]
      ],
      annotations: [
        ["y", 4],
        ["x", 3]
      ],
      attribution: [
        ["y", []],
        ["x", [{ run: "2" }, { run: "1", at: 0 }]]
      ]
    })
    expect(canonicalDocumentJson(envelope)).toEqual({
      text: "capture",
      anchors: [
        ["a", 1],
        ["b", 2]
      ],
      annotations: [
        ["x", 3],
        ["y", 4]
      ],
      attribution: [
        ["x", [{ run: "1", at: 0 }, { run: "2" }]],
        ["y", []]
      ]
    })
  })
)

it.effect(
  "reports the least repeated key in the first table with duplicates",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const envelope = yield* decodeEnvelope({
      anchors: [
        ["z", 1],
        ["b", 2],
        ["z", 3],
        ["b", 4]
      ],
      annotations: [
        ["a", 5],
        ["a", 6]
      ],
      attribution: []
    })
    assertSome(refuseRepeatedKeys(envelope), { table: "anchors", key: "b" })
  })
)
