import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import { collectBounded, OutputTooLarge } from "../../src/internal/capture.ts"

describe("bounded capture boundary behavior", () => {
  it.effect(
    "checks negative-infinity overflow only when a chunk arrives",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const fromEmpty = yield* collectBounded(Stream.empty, Number.NEGATIVE_INFINITY)
      assert.strictEqual(fromEmpty, "")
      for (const chunk of [new Uint8Array(), Uint8Array.of(65)]) {
        const error = yield* Effect.flip(collectBounded(Stream.make(chunk), Number.NEGATIVE_INFINITY))
        assertInstanceOf(error, OutputTooLarge)
        assert.strictEqual(error.limit, Number.NEGATIVE_INFINITY)
      }
    })
  )

  it.effect(
    "preserves finite boundaries and unrestricted Infinity and NaN budgets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const stream = Stream.make(Uint8Array.of(65))
      for (const limit of [-1, 0, 0.5]) {
        const error = yield* Effect.flip(collectBounded(stream, limit))
        assertInstanceOf(error, OutputTooLarge)
        assert.strictEqual(error.limit, limit)
      }
      for (const limit of [1, 1.5, Number.POSITIVE_INFINITY, Number.NaN]) {
        const oneByte = yield* collectBounded(stream, limit)
        assert.strictEqual(oneByte, "A")
        const fromEmpty = yield* collectBounded(Stream.empty, limit)
        assert.strictEqual(fromEmpty, "")
        const fromEmptyChunk = yield* collectBounded(Stream.make(new Uint8Array()), limit)
        assert.strictEqual(fromEmptyChunk, "")
      }
      const error = yield* Effect.flip(collectBounded(Stream.make(new Uint8Array()), -1))
      assertInstanceOf(error, OutputTooLarge)
      assert.strictEqual(error.limit, -1)
    })
  )

  it("owns finite error limits plus the explicit negative-infinity sentinel", () => {
    for (const limit of [-1, 0, 0.5, Number.NEGATIVE_INFINITY]) {
      assertTrue(S.is(OutputTooLarge)(OutputTooLarge.make({ limit })))
    }
    for (const limit of [Number.POSITIVE_INFINITY, Number.NaN]) {
      assertFalse(S.is(OutputTooLarge)(OutputTooLarge.make({ limit }, { disableChecks: true })))
      assert.throws(() => OutputTooLarge.make({ limit }))
    }
  })

  it.effect(
    "decodes split multibyte characters and counts bytes rather than UTF-16 units",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const stream = Stream.make(Uint8Array.of(0xf0), Uint8Array.of(0x9f, 0x98), Uint8Array.of(0x80))
      const decoded = yield* collectBounded(stream, 4)
      assert.strictEqual(decoded, "😀")
      const overflow = yield* Effect.flip(collectBounded(stream, 2))
      assert.deepStrictEqual(overflow, OutputTooLarge.make({ limit: 2 }))
    })
  )

  it.effect(
    "consumes one transport BOM while retaining a second payload BOM",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const bytes = new TextEncoder().encode("﻿﻿hello")
      const stream = Stream.make(bytes.subarray(0, 1), bytes.subarray(1, 4), bytes.subarray(4))
      const decoded = yield* collectBounded(stream, bytes.length)
      assert.strictEqual(decoded, "﻿hello")
    })
  )

  it.effect(
    "accepts an empty stream at zero budget and retains core's incomplete UTF-8 behavior",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const fromEmpty = yield* collectBounded(Stream.empty, 0)
      assert.strictEqual(fromEmpty, "")
      const fromEmptyChunk = yield* collectBounded(Stream.make(new Uint8Array()), 0)
      assert.strictEqual(fromEmptyChunk, "")
      const incomplete = yield* collectBounded(Stream.make(Uint8Array.of(65, 0xe2, 0x82)), 3)
      assert.strictEqual(
        incomplete,
        "A�",
        "Stream.decodeText flushes an incomplete sequence as a replacement character"
      )
    })
  )

  it.effect(
    "starts a fresh byte counter for every execution of the same capture effect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const capture = collectBounded(2)(Stream.make(Uint8Array.of(65), Uint8Array.of(66)))
      const first = yield* capture
      assert.strictEqual(first, "AB")
      const second = yield* capture
      assert.strictEqual(second, "AB")
    })
  )
})
