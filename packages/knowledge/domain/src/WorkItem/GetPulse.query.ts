/**
 * Counts of open plan steps by their published answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { answerAt } from "./AsOf.rules.ts"
import { PlanSteps } from "./PlanSteps.port.ts"
import { historiesOf, reviewer } from "./Reading.rules.ts"
import { VersionRows } from "./VersionRows.port.ts"
import { VersionRowsProjection } from "./VersionRows.projection.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"

/**
 * Counts of open plan steps by their published answer.
 *
 * @category models
 */
export class GetPulse extends Domain.Query(
  "GetPulse",
  {
    input: {
      validAt: S.DateTimeUtcFromString.annotateKey({ description: "Effective time." }),
      knownAt: S.DateTimeUtcFromString.annotateKey({ description: "Knowledge cutoff." })
    },
    success: S.Struct({
      Blocked: S.Natural.annotateKey({ description: "Blocked steps." }),
      "Not blocked": S.Natural.annotateKey({ description: "Not blocked steps." }),
      "Not known": S.Natural.annotateKey({ description: "Not known steps." }),
      "Not checked": S.Natural.annotateKey({ description: "Not checked steps." }),
      Withdrawn: S.Natural.annotateKey({ description: "Withdrawn steps." })
    }),
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable],
    waitsFor: [VersionRowsProjection]
  },
  $I.named("GetPulse", { description: "Counts of open plan steps by their published answer." })
) {}

/**
 * Serve GetPulse under the authenticated session.
 *
 * @category layers
 */
export const GetPulseLive = GetPulse.toLayer(
  Effect.gen(function* () {
    const versions = yield* VersionRows
    const plans = yield* PlanSteps
    return Effect.fn("GetPulse.read")(function* (input): Effect.fn.Return<
      Domain.Query.ResultOf<typeof GetPulse>,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* reviewer
      const histories = yield* versions.rows(actor.organizationId)
      const rows = historiesOf(actor.organizationId)(histories)
      const steps = yield* plans.list(actor.organizationId)
      const words = A.map(A.dedupe(steps), (item) => {
        const history = A.findFirst(rows, (state) => state.item === item)
        return O.match(history, {
          onNone: () => "Not checked",
          onSome: (state) => answerAt(state, input.validAt, input.knownAt).sentence
        })
      })
      const count = (word: string) => A.filter(words, (x) => x === word).length
      return {
        Blocked: count("Blocked"),
        "Not blocked": count("Not blocked"),
        "Not known": count("Not known"),
        "Not checked": count("Not checked"),
        Withdrawn: count("Withdrawn")
      }
    })
  })
)
