import { assert, describe, it } from "@effect/vitest"
import { assertInstanceOf } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import { collectBounded, OutputTooLarge } from "../../src/internal/capture.ts"
import { fcRuns } from "../support/fcRuns.ts"
import { roundTrips } from "../support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }
const encoder = new TextEncoder()

const singleByteChunks = (bytes: Uint8Array): ReadonlyArray<Uint8Array> =>
  A.map(A.fromIterable(bytes), (byte) => Uint8Array.of(byte))

describe("capture property floor", () => {
  roundTrips({ name: "OutputTooLarge", schema: OutputTooLarge })

  it.effect.prop(
    "bounded decoding preserves UTF-8 fidelity across byte boundaries and BOM-framed re-encoding",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([text]): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const bytes = encoder.encode(text)
      const expected = new TextDecoder().decode(bytes)
      const parsed = yield* collectBounded(Stream.fromIterable(singleByteChunks(bytes)), bytes.length)
      assert.strictEqual(
        parsed,
        expected,
        "TextEncoder replaces unpaired surrogates and TextDecoder consumes a leading BOM"
      )
      const rendered = encoder.encode(`﻿${parsed}`)
      const reparsed = yield* collectBounded(Stream.make(rendered), rendered.length)
      assert.strictEqual(reparsed, parsed, "the restored transport BOM is consumed, so a payload BOM stays payload")
      const piped = yield* collectBounded(rendered.length)(Stream.make(rendered))
      assert.strictEqual(piped, parsed)
    }),
    runs
  )

  it.effect.prop(
    "cumulative raw byte budgets fail on the first excess byte without pulling the tail",
    [S.Int.check(S.isBetween({ minimum: 0, maximum: 255 })).pipe(S.Array, Arbitrary.schema)],
    Effect.fnUntraced(function* ([prefix]): Effect.fn.Return<void> {
      const pulled = yield* Ref.make(0)
      const chunks = [...A.map(prefix, (byte) => Uint8Array.of(byte)), Uint8Array.of(65), Uint8Array.of(66)]
      const stream = Stream.fromIterable(chunks).pipe(
        Stream.mapEffect((chunk) =>
          Effect.as(
            Ref.update(pulled, (count) => count + 1),
            chunk
          )
        )
      )
      const error = yield* Effect.flip(collectBounded(stream, prefix.length))
      assertInstanceOf(error, OutputTooLarge)
      assert.deepStrictEqual(error, OutputTooLarge.make({ limit: prefix.length }))
      const pulledCount = yield* Ref.get(pulled)
      assert.strictEqual(pulledCount, prefix.length + 1)
    }),
    runs
  )

  it.effect.prop(
    "empty chunks preserve text and do not spend any byte budget",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([text]): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const bytes = encoder.encode(text)
      const chunks = [new Uint8Array(), ...singleByteChunks(bytes), new Uint8Array()]
      const decoded = yield* collectBounded(Stream.fromIterable(chunks), bytes.length)
      assert.strictEqual(decoded, new TextDecoder().decode(bytes))
    }),
    runs
  )
})
