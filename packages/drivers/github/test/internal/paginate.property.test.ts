import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import type { GitHubError } from "@beep/github/GitHubError"

import { fromArray, paginate } from "../../src/internal/paginate.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

class Sample extends S.Opaque<Sample, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Array(S.Int),
    perPage: S.Int.check(S.isBetween({ minimum: 1, maximum: 20 })),
    maxPages: S.Int.check(S.isBetween({ minimum: 1, maximum: 10 }))
  })
) {}

it.effect.prop(
  "pagination preserves order, repeats independent traversals and bounds pages rather than items",
  [Arbitrary.schema(Sample)],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, GitHubError> {
    const stream = paginate(() => fromArray(sample.items, sample.perPage), undefined)
    const first = yield* Stream.runCollect(stream)
    assert.deepStrictEqual(first, sample.items)
    const second = yield* Stream.runCollect(stream)
    assert.deepStrictEqual(second, sample.items)
    const bounded = paginate(sample.maxPages)(() => fromArray(sample.perPage)(sample.items))
    const taken = yield* Stream.runCollect(bounded)
    assert.deepStrictEqual(taken, A.take(sample.items, sample.perPage * sample.maxPages))
  }),
  runs
)
