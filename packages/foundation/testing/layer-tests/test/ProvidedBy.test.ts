/**
 * `providedBy` gives a program what its layer provides, in both call forms, and closes the layer's scope when the
 * program ends.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"

import { providedBy } from "@beep/layer-tests/ProvidedBy"

interface GreetingShape {
  readonly text: string
}

class Greeting extends Context.Service<Greeting, GreetingShape>()("@beep/layer-tests/test/ProvidedBy.test/Greeting") {}

const greetingOf = (said: string): Layer.Layer<Greeting> =>
  Layer.sync(Greeting, () => {
    const text: GreetingShape["text"] = said
    return Greeting.of({ text })
  })

const greeted = Greeting.pipe(Effect.map((greeting) => greeting.text))

describe("@beep/layer-tests/ProvidedBy", () => {
  it.effect(
    "provides the layer's service in the data-last form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const said = yield* greeted.pipe(providedBy(greetingOf("hello")))
      assert.strictEqual(said, "hello")
    })
  )

  it.effect(
    "provides the layer's service in the data-first form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const said = yield* providedBy(greeted, greetingOf("hi"))
      assert.strictEqual(said, "hi")
    })
  )

  it.effect(
    "releases the layer when the program ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const released = yield* Ref.make(false)
      const layer = Layer.effect(
        Greeting,
        Effect.acquireRelease(
          Effect.sync(() => {
            const text: GreetingShape["text"] = "scoped"
            return Greeting.of({ text })
          }),
          () => Ref.set(released, true)
        )
      )

      const [releasedDuring, said] = yield* Effect.all([Ref.get(released), greeted], { concurrency: 1 }).pipe(
        providedBy(layer)
      )
      const releasedAfter = yield* Ref.get(released)

      assert.isFalse(releasedDuring)
      assert.strictEqual(said, "scoped")
      assert.isTrue(releasedAfter)
    })
  )
})
