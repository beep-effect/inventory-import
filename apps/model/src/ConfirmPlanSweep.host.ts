/**
 * Sweep expired staged plans in durable pages on the model Worker.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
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
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { HostedModels } from "./Models.host.ts"
import { $I } from "./internal/identity.ts"

const retention = Duration.hours(24)
const epoch = DateTime.makeUnsafe(0)
const pageSize = 100
const ExpiryCutoff = ConfirmPlanExpiryPage.fields.before
const ExpiryCandidates = S.Array(ExpiringConfirmPlan)

/** Said when a step's recorded result no longer reads: the run stops, and the next hour's sweeps again. */
const stoppedUnread = "Confirm plan sweep stopped: a step's recorded result no longer reads; the next run sweeps again"

/** Said when a step's D1 statements kept failing through its retries: the run stops, and the next hour's sweeps again. */
const stoppedD1 = "Confirm plan sweep stopped: D1 kept failing through the step's retries; the next run sweeps again"

/**
 * A D1 statement failed in SQL during one of the sweep's steps.
 *
 * **Details**
 *
 * The step's attempt fails with it, where Alchemy's
 * workflow retries it; a defect is never retried. It holds text only, because the workflow engine keeps a step's
 * failure as data; the whole cause is logged where it is made.
 *
 * @category errors
 */
export class SweepStepFailed extends S.TaggedError<SweepStepFailed, { readonly brand: unique symbol }>(
  $I.id("SweepStepFailed")
)(
  "SweepStepFailed",
  {
    step: S.String,
    failure: S.String
  },
  { description: "A D1 statement failed in SQL during one of the sweep's steps." }
) {}

export declare namespace SweepStepFailed {
  /**
   * The workflow persists the step name and failure text with the error tag.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SweepStepFailed"
    readonly step: string
    readonly failure: string
  }
}

/**
 * The store refusing because D1 failed in SQL (`StorageUnavailable`), which a later attempt may not meet, fails the
 * attempt as `SweepStepFailed`; caught by its tag where a step runs. A statement the store could not encode or decode
 * fails the same way on every attempt: the store names it as a defect, and it stays one, as does every other defect.
 */
const d1Failed = (step: string) => (refused: StorageUnavailable) =>
  Effect.logWarning("Confirm plan sweep step failed in D1; the step tries again").pipe(
    Effect.annotateLogs({ "app.step": step, "app.storage.during": refused.during }),
    Effect.andThen(Effect.fail(SweepStepFailed.make({ step, failure: `D1 failed in SQL on a ${refused.during}` })))
  )

/** Said when one candidate is left for a later run, with the step and why. */
const deferred = ({ step, tag }: { readonly step: string; readonly tag: string }) =>
  Effect.logWarning("Confirm plan sweep will retry on a later run").pipe(
    Effect.annotateLogs({ "app.step": step, "error.type": tag })
  )

/**
 * Build the sweep body from the stores and catalog model hosted by the Worker.
 *
 * @category programs
 */
export const makeConfirmPlanSweep = Effect.gen(function* () {
  const plans = yield* ConfirmPlanStore
  const { catalog } = yield* HostedModels
  const services = Context.add(catalog, ConfirmPlanStore, plans)
  return Effect.fn("ConfirmPlanSweep.run")(function* (): Effect.fn.Return<void, never, WorkflowStep> {
    const cutoff = yield* Cloudflare.Workflows.task(
      "expiry cutoff",
      DateTime.now.pipe(
        Effect.map((now) => DateTime.max(epoch, DateTime.subtractDuration(now, retention))),
        Effect.flatMap(S.encodeEffect(ExpiryCutoff)),
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: "The sweep's expiry cutoff, a time it worked out, did not encode" }))
        )
      )
    ).pipe(Effect.flatMap(S.decodeUnknownEffect(ExpiryCutoff)), Effect.option)
    // A step's result is read back from what the run recorded, which a deploy since may no longer read: the run stops,
    // and the next hour's run starts afresh.
    if (O.isNone(cutoff)) {
      return yield* Effect.logWarning(stoppedUnread).pipe(Effect.annotateLogs("app.step", "expiry cutoff"))
    }
    const before = cutoff.value
    let after = O.none<ExpiringConfirmPlan>()
    for (let index = 0; ; index += 1) {
      const page = ConfirmPlanExpiryPage.make({ before, after, take: pageSize })
      const step = `expired page ${index}`
      const read = yield* Cloudflare.Workflows.task(
        step,
        Effect.suspend(() => plans.expired(page)).pipe(
          Effect.catchTag("StorageUnavailable", d1Failed(step)),
          Effect.flatMap(S.encodeEffect(ExpiryCandidates)),
          Effect.catchTag("SchemaError", () =>
            Effect.die(
              Invariant.make({ message: "A page of expiring confirm plans, as the store read them, did not encode" })
            )
          )
        )
      ).pipe(
        Effect.flatMap(S.decodeUnknownEffect(ExpiryCandidates)),
        Effect.asSome,
        Effect.catchTags({
          SchemaError: () =>
            Effect.logWarning(stoppedUnread).pipe(Effect.annotateLogs("app.step", step), Effect.as(O.none())),
          SweepStepFailed: () =>
            Effect.logWarning(stoppedD1).pipe(Effect.annotateLogs("app.step", step), Effect.as(O.none()))
        })
      )
      if (O.isNone(read)) return
      const candidates = read.value
      if (A.isReadonlyArrayEmpty(candidates)) return
      yield* Effect.forEach(
        candidates,
        (candidate) => {
          const step = `authorize and sweep ${candidate.generation}`
          // Only the import's two refusals and D1 failing through every retry leave the plan for a later run. A defect
          // or an interruption reaches the workflow, which stops the run where it is seen.
          return Cloudflare.Workflows.task(
            step,
            sweepConfirmPlan(candidate).pipe(
              Effect.provideContext(services),
              Effect.asVoid,
              Effect.catchTag("StorageUnavailable", d1Failed(step))
            ),
            { retries: { limit: 4, delay: "30 seconds", backoff: "exponential" } }
          ).pipe(
            Effect.catchTags({
              ImportNotFound: () => deferred({ step, tag: "ImportNotFound" }),
              NotPermitted: () => deferred({ step, tag: "NotPermitted" }),
              SweepStepFailed: () => deferred({ step, tag: "SweepStepFailed" })
            })
          )
        },
        { concurrency: 1, discard: true }
      )
      after = A.last(candidates)
    }
  })
})

/**
 * One hourly sweep, with its cutoff and each page recorded before it asks the imports.
 *
 * @category programs
 */
export class ConfirmPlanSweep extends Cloudflare.Workflow<ConfirmPlanSweep>()(
  "ConfirmPlanSweep",
  { schedules: ["0 * * * *"] },
  makeConfirmPlanSweep
) {}
