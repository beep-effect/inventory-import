/**
 * The catalog model's `CallAllowance` over the usage model hosted beside it: one `TakeCall` on the organization's
 * allowance, sent as the member the work runs for.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Span from "@beep/observability/Span"

import type { AllowanceAnswerKind } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import type { CallTake } from "@inventory/catalog-host/CallAllowance"
import { callAllowanceVia } from "@inventory/catalog-host/CallAllowance"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"

/**
 * `CallAllowance` answered by the usage model's `Allowance`, in the Worker that hosts both models.
 *
 * **Details**
 *
 * The take is sent under the id the catalog's model gives it, so a step tried again is answered with the first
 * receipt and takes no second call. A day that is used up is `UsedUp`. Anything else the usage model refuses or
 * cannot do is `Uncounted`, logged as a warning: the model is not asked and the rules answer, as when the site cannot
 * count a call.
 *
 * decision: 2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer
 *
 * @category layers
 */
export const CallAllowanceOverUsage = callAllowanceVia(
  Effect.gen(function* () {
    const allowances = yield* Allowance
    return Effect.fn("CallAllowance.take")(function* (call: CallTake): Effect.fn.Return<AllowanceAnswerKind> {
      const organizationId = OrganizationId.make(call.organizationId)
      const actor = Actor.make({ organizationId, memberId: MemberId.make(call.memberId), role: call.role })
      return yield* allowances
        .send(TakeCall.Command.make({ organizationId, purpose: call.purpose }), { commandId: call.key })
        .pipe(
          Effect.provideService(CurrentActor, actor),
          Effect.as<AllowanceAnswerKind>("Taken"),
          Effect.catchTag("DayUsedUp", () => Effect.succeed<AllowanceAnswerKind>("UsedUp")),
          Effect.catch((failure) =>
            Effect.as(
              Effect.logWarning("The day's AI calls could not be counted").pipe(
                Effect.annotateLogs({ "app.ai.purpose": call.purpose, "error.type": Span.errorType(failure) })
              ),
              "Uncounted" as const
            )
          )
        )
    })
  })
)
