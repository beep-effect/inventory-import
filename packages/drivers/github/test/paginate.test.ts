import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as Stream from "effect/Stream"

import { GitHubError } from "@beep/github/GitHubError"

import type { PageSource } from "../src/internal/paginate.ts"
import { fromArray, paginate } from "../src/internal/paginate.ts"

const recordedPages: {
  <A>(calls: Ref.Ref<number>): (self: ReadonlyArray<ReadonlyArray<A>>) => PageSource<A>
  <A>(self: ReadonlyArray<ReadonlyArray<A>>, calls: Ref.Ref<number>): PageSource<A>
} = dual(2, <A>(self: ReadonlyArray<ReadonlyArray<A>>, calls: Ref.Ref<number>): PageSource<A> => {
  let index = 0
  return {
    next: Ref.update(calls, Num.increment).pipe(
      Effect.map(() => {
        const page = A.get(self, index)
        index += 1
        return page
      })
    )
  }
})

describe("paginate", () => {
  it.effect(
    "flattens every page when there is no bound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const calls = yield* Ref.make(0)
      const items = yield* Stream.runCollect(paginate(() => recordedPages([[1, 2], [3, 4], [5]], calls), undefined))
      assert.deepStrictEqual(items, [1, 2, 3, 4, 5])
      const got = yield* Ref.get(calls)
      assert.strictEqual(got, 4, "three pages plus the one call that reports completion")
    })
  )

  it.effect(
    "stops issuing requests at maxPages, rather than slicing after the fact",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const calls = yield* Ref.make(0)
      const items = yield* Stream.runCollect(
        paginate(
          () =>
            recordedPages(
              [
                [1, 2],
                [3, 4],
                [5, 6]
              ],
              calls
            ),
          2
        )
      )
      assert.deepStrictEqual(items, [1, 2, 3, 4])
      const got = yield* Ref.get(calls)
      assert.strictEqual(got, 2, "the third page must never be requested")
    })
  )

  it.effect(
    "a maxPages of one takes a single page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const calls = yield* Ref.make(0)
      const items = yield* Stream.runCollect(paginate(() => recordedPages([[1], [2]], calls), 1))
      assert.deepStrictEqual(items, [1])
      const got = yield* Ref.get(calls)
      assert.strictEqual(got, 1)
    })
  )

  it.effect(
    "a maxPages larger than the collection is harmless",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const calls = yield* Ref.make(0)
      const items = yield* Stream.runCollect(paginate(() => recordedPages([[1], [2]], calls), 99))
      assert.deepStrictEqual(items, [1, 2])
    })
  )

  it.effect(
    "an empty collection yields nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const calls = yield* Ref.make(0)
      const items = yield* Stream.runCollect(paginate(() => recordedPages<number>([], calls), undefined))
      assert.deepStrictEqual(items, [])
    })
  )

  it.effect(
    "surfaces a page failure as the stream's typed error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Array<number>> {
      const boom = GitHubError.rejected("probe", 500, "page two exploded")
      let served = false
      const source = (): PageSource<number> => ({
        next: Effect.suspend(() => {
          const first = !served
          served = true
          return first ? Effect.succeedSome([1, 2]) : Effect.fail(boom)
        })
      })
      const error = yield* paginate(source, undefined).pipe(Stream.runCollect, Effect.flip)
      assert.strictEqual(error.reason, "page two exploded")
    })
  )

  it.effect(
    "opens a fresh source per run, so a stream is re-runnable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const calls = yield* Ref.make(0)
      const stream = paginate(() => recordedPages([[1], [2]], calls), undefined)
      const first = yield* Stream.runCollect(stream)
      assert.deepStrictEqual(first, [1, 2])
      const second = yield* Stream.runCollect(stream)
      assert.deepStrictEqual(second, [1, 2], "a second run must not resume an exhausted cursor")
    })
  )

  it.effect(
    "lets a downstream take short-circuit the walk",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const calls = yield* Ref.make(0)
      const walk = paginate(
        () =>
          recordedPages(
            [
              [1, 2],
              [3, 4],
              [5, 6]
            ],
            calls
          ),
        undefined
      )
      const items = yield* Stream.runCollect(walk.pipe(Stream.take(3)))
      assert.deepStrictEqual(items, [1, 2, 3])
      const got = yield* Ref.get(calls)
      assert.isBelow(got, 3, "pages beyond the taken items must not be requested")
    })
  )
})

describe("fromArray", () => {
  it.effect(
    "pages a recorded array exactly as GitHub would",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const items = A.makeBy(250, (index) => index)
      const collected = yield* Stream.runCollect(paginate(() => fromArray(items, 100), undefined))
      assert.deepStrictEqual(collected, items)
    })
  )

  it.effect(
    "respects a page budget against real page boundaries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const items = A.makeBy(250, (index) => index)
      const collected = yield* Stream.runCollect(paginate(() => fromArray(items, 100), 2))
      assert.lengthOf(collected, 200)
      assertSome(A.get(collected, 199), 199)
    })
  )

  it.effect(
    "terminates on an exactly-full final page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const items = [1, 2, 3, 4]
      const collected = yield* Stream.runCollect(paginate(() => fromArray(items, 2), undefined))
      assert.deepStrictEqual(collected, items)
    })
  )

  it.effect(
    "handles an empty recorded array",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const collected = yield* Stream.runCollect(paginate(() => fromArray<number>([], 100), undefined))
      assert.deepStrictEqual(collected, [])
    })
  )
})
