/**
 * The library's registry as a move asks it, over a stand-in HTTP client that answers from a list: a commit's address
 * read from its redirect, a 500 asked again (said on standard error, the wait taken on the test clock), a commit the
 * registry has no build of, and an answer that does not pass after three tries, each in the words of the
 * Python re-pin script it replaced.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { RepoError } from "../src/Cli.errors.ts"
import type { AlchemyRegistryShape } from "../src/commands/Alchemy/AlchemyRegistry.service.ts"
import { AlchemyRegistry } from "../src/commands/Alchemy/AlchemyRegistry.service.ts"

/** One answer of the stand-in: a status and, for a redirect, where it points. */
interface Answered {
  readonly status: number
  readonly location?: string
}

/** The registry over a client that hands out `answers` in order, the last one again once they run out. */
const registryAnswering = Effect.fn("registryAnswering")(function* (
  answers: ReadonlyArray<Answered>
): Effect.fn.Return<AlchemyRegistryShape, never, Scope.Scope> {
  const next = yield* Ref.make(0)
  const client = HttpClient.make((request) =>
    next.pipe(
      Ref.getAndUpdate(Num.increment),
      Effect.map((n) => {
        const { status, location } = O.getOrElse(A.get(answers, Math.min(n, answers.length - 1)), (): Answered => ({
          status: 500
        }))
        const headers: Record<string, string> = location === undefined ? R.empty<string, string>() : { location }
        return HttpClientResponse.fromWeb(request, new Response(status === 302 ? null : "body", { status, headers }))
      })
    )
  )
  const built = yield* Layer.build(AlchemyRegistry.layer).pipe(Effect.provideService(HttpClient.HttpClient, client))
  return Context.get(built, AlchemyRegistry)
})

/** A call run with the test clock moved past every wait, and what it said on standard error. */
const answered = Effect.fn("answered")(function* <A>(
  call: Effect.Effect<A, RepoError>
): Effect.fn.Return<
  { readonly result: Result.Result<A, RepoError>; readonly said: ReadonlyArray<string> },
  never,
  Scope.Scope
> {
  const console = yield* Layer.build(TestConsole.layer.pipe(Layer.fresh))
  const fiber = yield* Effect.forkChild(call.pipe(Effect.result, Effect.provideContext(console)))
  yield* TestClock.adjust("1 minute")
  const result = yield* Fiber.join(fiber)
  const said = yield* TestConsole.errorLines.pipe(Effect.provideContext(console))
  return { result, said: A.map(said, (line) => `${line}`) }
}, Effect.scoped)

const commit = "449ba5c"
const where = `https://pkg.alchemy.run/alchemy/${commit}`

describe("the registry", () => {
  it.effect(
    "reads a commit's address from its redirect, asking again after a 500",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* registryAnswering([{ status: 500 }, { status: 302, location: "/alchemy/-/abc.tgz" }])
      const { result, said } = yield* answered(registry.tarballAddress({ name: "alchemy", commit }))
      expect(result).toEqual(Result.succeed("https://pkg.alchemy.run/alchemy/-/abc.tgz"))
      expect(said).toEqual([`  alchemy: ${where} answered HTTP 500; asking again (2 of 3)`])
    })
  )

  it.effect(
    "says the registry has no build of a commit it answers 404 for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* registryAnswering([{ status: 404 }])
      const { result } = yield* answered(registry.tarballAddress({ name: "alchemy", commit }))
      assertFailure(
        result,
        RepoError.make({
          path: where,
          message: `alchemy: the registry has no build of commit ${commit}. It builds commits of main and of pull requests, and deletes a build of main a week after main has moved on.`
        })
      )
    })
  )

  it.effect(
    "stops after three answers that are worth asking again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* registryAnswering([{ status: 503 }])
      const { result } = yield* answered(registry.download({ address: "https://pkg.alchemy.run/a/-/b.tgz", name: "a" }))
      assertFailure(
        result,
        RepoError.make({
          path: "https://pkg.alchemy.run/a/-/b.tgz",
          message: "a: https://pkg.alchemy.run/a/-/b.tgz answered HTTP 503 Service Unavailable, 3 times"
        })
      )
    })
  )
})
