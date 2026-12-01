/**
 * Sweep expired staged plans in durable pages on the model Worker.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Cloudflare from "@alchemy.run/cloudflare"
import type { WorkflowStep } from "@alchemy.run/cloudflare/Workflows"

import { sweepConfirmPlan } from "@inventory/catalog-domain/Confirm/ConfirmPlanExpiry.rules"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import {
  ConfirmPlanExpiryPage,
  ExpiringConfirmPlan
} from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { HostedModels } from "./Models.host.ts"

const retention = Duration.toMillis(Duration.hours(24))
const pageSize = 100
const ExpiryCutoff = ConfirmPlanExpiryPage.fields.before
const ExpiryCandidates = S.Array(ExpiringConfirmPlan)

/** Said when a step's recorded result no longer reads: the run stops, and the next hour's sweeps again. */
const stoppedUnread = "Confirm plan sweep stopped: a step's recorded result no longer reads; the next run sweeps again"

/** Build the sweep body from the stores and catalog model hosted by the Worker. */
export const makeConfirmPlanSweep = Effect.gen(function* () {
  const plans = yield* ConfirmPlanStore
  const { catalog } = yield* HostedModels
  const services = Context.add(catalog, ConfirmPlanStore, plans)
  return Effect.fn("ConfirmPlanSweep.run")(function* (): Effect.fn.Return<void, never, WorkflowStep> {
    const cutoff = yield* Cloudflare.Workflows.task(
      "expiry cutoff",
      Clock.currentTimeMillis.pipe(
        Effect.map((now) => Math.max(0, now - retention)),
        Effect.flatMap(S.encodeEffect(ExpiryCutoff)),
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: "The sweep's expiry cutoff, a time it worked out, did not encode" }))
        )
      )
    ).pipe(Effect.flatMap(S.decodeUnknownEffect(ExpiryCutoff)), Effect.option)
    // A step's result is read back from what the run recorded, which a deploy since may no longer read: the run stops,
    // and the next hour's run starts afresh.
    if (O.isNone(cutoff)) return yield* Effect.logWarning(stoppedUnread, { step: "expiry cutoff" })
    const before = cutoff.value
    let after = O.none<ExpiringConfirmPlan>()
    for (let index = 0; ; index += 1) {
      const page = ConfirmPlanExpiryPage.make({ before, after, take: pageSize })
      const read = yield* Cloudflare.Workflows.task(
        `expired page ${index}`,
        Effect.suspend(() => plans.expired(page)).pipe(
          Effect.flatMap(S.encodeEffect(ExpiryCandidates)),
          Effect.catchTag("SchemaError", () =>
            Effect.die(
              Invariant.make({ message: "A page of expiring confirm plans, as the store read them, did not encode" })
            )
          )
        )
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ExpiryCandidates)), Effect.option)
      if (O.isNone(read)) return yield* Effect.logWarning(stoppedUnread, { step: `expired page ${index}` })
      const candidates = read.value
      if (A.isReadonlyArrayEmpty(candidates)) return
      yield* Effect.forEach(
        candidates,
        (candidate) =>
          Cloudflare.Workflows.task(
            `authorize and sweep ${candidate.generation}`,
            sweepConfirmPlan(candidate).pipe(Effect.provideContext(services), Effect.asVoid),
            { retries: { limit: 4, delay: "30 seconds", backoff: "exponential" } }
          ).pipe(
            Effect.catchCause((cause) =>
              Effect.logWarning("Confirm plan sweep will retry on a later run", Cause.pretty(cause))
            )
          ),
        { concurrency: 1, discard: true }
      )
      after = A.last(candidates)
    }
  })
})

/** One hourly sweep, with its cutoff and each page recorded before it asks the imports. */
export class ConfirmPlanSweep extends Cloudflare.Workflow<ConfirmPlanSweep>()(
  "ConfirmPlanSweep",
  { schedules: ["0 * * * *"] },
  makeConfirmPlanSweep
) {}
