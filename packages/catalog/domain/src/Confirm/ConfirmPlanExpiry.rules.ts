/**
 * Apply an import's authorization to one exact staged plan generation.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { Identifier } from "@alchemy.run/domain/Aggregate"

import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import { Import } from "../Import/Import.aggregate.ts"
import type { ImportNotFound, NotPermitted } from "../Import/Import.rejection.ts"
import * as AuthorizeConfirmPlanExpiry from "../Import/commands/AuthorizeConfirmPlanExpiry.command.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import type { ExpiringConfirmPlan } from "./values/ExpiringConfirmPlan.value.ts"

/**
 * Ask the import before deleting. A failed lookup leaves the plan for the next attempt.
 *
 * @category programs
 */
export const sweepConfirmPlan = Effect.fn("ConfirmPlanSweep.remove")(function* (
  candidate: ExpiringConfirmPlan
): Effect.fn.Return<
  AuthorizeConfirmPlanExpiry.Outcome,
  ImportNotFound | NotPermitted | StorageUnavailable,
  Identifier<typeof Import> | ConfirmPlanStore
> {
  const imports = yield* Import
  const plans = yield* ConfirmPlanStore
  const actor = Actor.make({
    organizationId: candidate.organizationId,
    memberId: "catalog-plan-sweep",
    name: "Confirm plan sweep",
    role: "editor",
    agent: O.none()
  })
  const receipt = yield* imports
    .send(AuthorizeConfirmPlanExpiry.Command.make({ importId: candidate.importId, plan: candidate.commandId }), {
      commandId: `authorize-expiry/${candidate.commandId}`
    })
    .pipe(
      // The id is the plan's own and the command is made from the same plan, so one id never carries two inputs.
      Effect.catchTag("CommandIdReused", () =>
        Effect.die(Invariant.make({ message: "authorize-expiry: one plan's id was sent with two inputs" }))
      ),
      Effect.provideService(CurrentActor, actor)
    )
  const { outcome } = receipt.reply
  if (AuthorizeConfirmPlanExpiry.Outcome.guards.FencedUnused(outcome)) {
    yield* plans.removeExpired(candidate)
  } else {
    yield* plans.keepAccepted(candidate)
  }
  return outcome
})
