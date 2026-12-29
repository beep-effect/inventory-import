/**
 * `UploadAttempts` in memory. Each write is one step from a state to the next, as it is one statement in the database,
 * so two begins at once bind one id.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Tuple from "effect/Tuple"

import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"

import type { UploadAttemptsShape } from "./UploadAttempts.port.ts"
import { UploadAttempts } from "./UploadAttempts.port.ts"
import type { UploadAttempt } from "./values/UploadAttempt.value.ts"

/** The three ids that name an attempt together. */
const scopeOf = ({ organizationId, memberId, key }: UploadAttempt) => Tuple.make(organizationId, memberId, key)

/**
 * An empty store of attempts.
 *
 * @category layers
 */
export const UploadAttemptsMemory: Layer.Layer<UploadAttempts> = Layer.effect(
  UploadAttempts,
  Effect.gen(function* () {
    const ref = yield* Ref.make(HashMap.empty<ReturnType<typeof scopeOf>, UploadAttempt>())

    const bind: UploadAttemptsShape["bind"] = Effect.fn("UploadAttempts.bind")(function* (attempt): Effect.fn.Return<
      UploadAttempt,
      UploadKeyReused
    > {
      const scope = scopeOf(attempt)
      const bound = yield* Ref.modify(ref, (state) =>
        state.pipe(
          HashMap.get(scope),
          O.match({
            onNone: () => Tuple.make(attempt, HashMap.set(state, scope, attempt)),
            onSome: (first) => Tuple.make(first, state)
          })
        )
      )
      if (bound.digest !== attempt.digest) return yield* UploadKeyReused.make({})
      return bound
    })

    const forget: UploadAttemptsShape["forget"] = (organizationId) =>
      Ref.update(
        ref,
        HashMap.filter((attempt) => attempt.organizationId !== organizationId)
      )

    return UploadAttempts.of({ bind, forget })
  })
)
