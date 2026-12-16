import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
import { Secret } from "@beep/github-actions/Secret"

it.effect(
  "signing masks before returning the key",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const masked: Array<string> = []
    const value = yield* Secret.forSigning(Redacted.make("signing-key")).pipe(
      Effect.provideService(
        ActionOutputs,
        ActionOutputs.makeTest({
          setSecret: (secret) =>
            Effect.sync(() => {
              masked.push(secret)
            })
        })
      )
    )
    assert.strictEqual(value, "signing-key")
    assert.deepStrictEqual(masked, ["signing-key"])
  })
)
