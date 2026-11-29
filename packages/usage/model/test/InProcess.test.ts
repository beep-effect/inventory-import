// The first call that moved to a model's Api, tested on the support alone (tests-10, `inProcess.ts`): the server's
// take of a model call, as a member of one organization, forty times on one UTC day and refused the forty-first, with
// the other organization's count untouched. No workerd, no HTTP, no in-memory twin: the model on its memory host, and
// each client acting as the member the test names.
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { expectTypeOf } from "vitest"
import type { Session } from "../src/Actor/Session.middleware.ts"
import { DayUsedUp } from "../src/Allowance/Allowance.aggregate.ts"
import { UsageServerApi } from "../src/Usage.api.ts"
import { UsageMemberApi } from "../src/UsageMember.api.ts"
import { inProcess, usageInMemory } from "./inProcess.ts"
import { ana, hal } from "./session.ts"

/** Thursday 2026-11-26, 10:00 UTC, as milliseconds: day 20,783 since 1970-01-01. */
const thursdayMorning = Date.UTC(2026, 10, 26, 10)

describe("the usage model's Apis in process, as one member", () => {
  it.effect(
    "take forty calls for the member's organization in a day, refuse the forty-first, and leave another's",
    () =>
      Effect.gen(function* () {
        const host = yield* Layer.build(usageInMemory(thursdayMorning))
        const asMember = <ROut, RIn>(client: Layer.Layer<ROut, never, RIn>) =>
          Effect.provide(Layer.provide(client, Layer.succeedContext(host)))
        const takeAs = (actor: typeof ana) =>
          Effect.service(UsageServerApi.Client).pipe(
            Effect.flatMap((usage) => usage.TakeCall({ organizationId: actor.organizationId, purpose: "view" })),
            asMember(inProcess(UsageServerApi, actor)),
            Effect.scoped
          )
        const taken = yield* Effect.forEach(
          A.makeBy(40, () => ana),
          takeAs,
          { concurrency: 1 }
        )
        const refused = yield* takeAs(ana).pipe(Effect.flip)
        expect([taken.length, refused]).toEqual([40, DayUsedUp.make({ day: 20_783 })])
        // The other organization: nothing taken from it, and its first call counts one.
        const readAs = (
          actor: typeof hal,
          after: ReadonlyArray<{ readonly stream: string; readonly version: number }>
        ) =>
          Effect.service(UsageMemberApi.Client).pipe(
            Effect.flatMap((usage) => usage.AllowanceToday.get(actor.organizationId, { atLeast: after })),
            asMember(inProcess(UsageMemberApi, actor)),
            Effect.scoped
          )
        const untouched = yield* readAs(hal, [])
        const first = yield* takeAs(hal)
        const harbor = yield* readAs(hal, [first])
        const prairie = yield* readAs(ana, A.takeRight(taken, 1))
        expect([untouched, harbor, prairie]).toEqual([null, { day: 20_783, taken: 1 }, { day: 20_783, taken: 40 }])
      }).pipe(Effect.scoped)
  )

  it("cannot reach the model with its session left out: a client without it still needs it", () => {
    const asAna = inProcess(UsageServerApi, ana)
    expectTypeOf<
      Extract<Layer.Services<typeof UsageServerApi.layerClientInProcess>, Session>
    >().toEqualTypeOf<Session>()
    expectTypeOf<Extract<Layer.Services<typeof asAna>, Session>>().toEqualTypeOf<never>()
  })
})
