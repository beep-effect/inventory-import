/**
 * How long a pass goes on when a database cannot be reached.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { relayPass } from "@inventory/catalog-host/ComparisonCopy"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Feed } from "./support/comparisonBench.ts"
import { feedMemory, prairie, put } from "./support/comparisonBench.ts"

const unreachable = StorageUnavailable.make({ during: "Read" })

/** A pass over a log that cannot be reached the first times it is asked, with all the time it wants. */
const passAfter = Effect.fnUntraced(function* (
  failures: number
): Effect.fn.Return<
  { readonly kinds: Result.Result<ReadonlyArray<string>, StorageUnavailable>; readonly tries: number },
  never,
  Feed
> {
  const log = yield* ChangeLog
  const tries = yield* Ref.make(0)
  const organizations: typeof log.organizations = Effect.fnUntraced(function* (asked): Effect.fn.Return<
    Effect.Success<ReturnType<typeof log.organizations>>,
    StorageUnavailable
  > {
    const nth = yield* Ref.updateAndGet(tries, Num.increment)
    return nth <= failures ? yield* unreachable : yield* log.organizations(asked)
  })
  const running = yield* relayPass().pipe(
    Effect.provideService(ChangeLog, ChangeLog.of({ ...log, organizations })),
    Effect.map(A.map(Struct.get("kind"))),
    Effect.result,
    Effect.forkChild
  )
  yield* TestClock.adjust("1 hour")
  const kinds = yield* Fiber.join(running)
  const asked = yield* Ref.get(tries)
  return { kinds, tries: asked }
})

layer(feedMemory)("a pass of the relay", (it) => {
  it.effect(
    "is tried again when a database cannot be reached, and not for ever",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Feed> {
      yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
      const lost = yield* passAfter(9)
      const back = yield* passAfter(4)
      expect(lost).toEqual({ kinds: Result.fail(unreachable), tries: 5 })
      expect(back).toEqual({ kinds: Result.succeed(["Current"]), tries: 5 })
    })
  )
})
