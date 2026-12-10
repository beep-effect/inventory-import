import { assert, describe, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  ManagedDocument,
  ManagedDocumentError,
  RejectedRegionDialectError
} from "@beep/github-reporting/ManagedDocument"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const Text = S.String.check(S.isPattern(/^[A-Za-z0-9 \t]*$/u))
const encodeJsonString = S.encodeEffect(S.fromJsonString(S.String))

describe("ManagedDocument schema property floor", () => {
  roundTrips({ name: "RejectedRegionDialectError", schema: RejectedRegionDialectError })
  roundTrips({ name: "ManagedDocumentError", schema: ManagedDocumentError })
  roundTrips({ name: "ManagedDocument", schema: ManagedDocument })
})

describe("ManagedDocument properties", () => {
  it.effect.prop(
    "managed regions are idempotent, reparse faithfully and preserve every unmanaged byte",
    [Arbitrary.schema(Text), Arbitrary.schema(Text), Arbitrary.schema(Text), Arbitrary.schema(Text)],
    Effect.fnUntraced(function* ([before, after, content, stamp]): Effect.fn.Return<void, ManagedDocumentError> {
      const meta = { runId: stamp }
      const seeded = yield* ManagedDocument.parse({ namespace: "property", key: "document" })
      const first = yield* seeded.withRegions([["body", content, meta]])
      const text = `${before}\n${first.text}\n${after}`
      const parsed = yield* ManagedDocument.parse({ namespace: "property", key: "document", text })
      const rendered = yield* parsed.withRegions([["body", content, meta]])
      assert.strictEqual(rendered.text, text)
      assertSome(rendered.entry("body"), { content, meta })
      const reparsed = yield* ManagedDocument.parse({ namespace: "property", key: "document", text: rendered.text })
      assert.deepStrictEqual(reparsed.regions, parsed.regions)
      assert.strictEqual(reparsed.text, parsed.text)
      const repeated = yield* rendered.withRegions([["body", content, meta]])
      assert.strictEqual(repeated.text, rendered.text)
      const changed = yield* reparsed.withRegions([["body", `${content} updated`, meta]])
      assertTrue(Str.startsWith(`${before}\n`)(changed.text))
      assertTrue(Str.endsWith(`\n${after}`)(changed.text))
      assertSome(changed.entry("body"), { content: `${content} updated`, meta })
    }),
    runs
  )

  it.effect.prop(
    "adopting human text preserves its exact bytes and formatting twice is identical",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([human]): Effect.fn.Return<void, S.SchemaError | ManagedDocumentError> {
      const text = yield* encodeJsonString(human)
      const parsed = yield* ManagedDocument.parse({ namespace: "property", key: "adopt", text })
      const formatted = yield* parsed.withRegions([])
      assert.strictEqual(formatted.text, `${text}\n${parsed.sentinel}\n`)
      const repeated = yield* formatted.withRegions([])
      assert.strictEqual(repeated.text, formatted.text)
      const reread = yield* ManagedDocument.parse({ namespace: "property", key: "adopt", text: formatted.text })
      assert.deepStrictEqual(
        reread.regions,
        [],
        "a JSON string is one physical line and cannot contain an exact marker line"
      )
      assert.strictEqual(reread.text, formatted.text)
    }),
    runs
  )
})
