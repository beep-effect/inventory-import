/**
 * The catalog model's `CallAllowance` as the Worker answers it (usage-07): `CallAllowanceOverUsage`, built on
 * `callAllowanceVia`, over the usage model hosted on `Domain.InMemory` as the Worker hosts it. A take sent twice under
 * one key answers `Taken` both times and counts one call, so a step run again costs nothing more; a second key counts
 * a second call; a day whose calls are all taken answers `UsedUp` in the words the person is told and counts nothing
 * more; and a take the usage model refuses is `Uncounted` and counts nothing. What it does not hold: which key a
 * suggestion pass sends (the pass's own tests) and the allowance's own rules (the usage model's stories).
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import * as Domain from "@alchemy.run/domain"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { CallAllowance } from "@inventory/catalog-domain/Answer/CallAllowance.external"
import { allowanceAnswerOf } from "@inventory/catalog-host/CallAllowance"
import { MemberId } from "@inventory/kernel/Ids"
import { Actor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { Fresh } from "@inventory/usage-domain/Allowance/Allowance.state"
import { leftOn } from "@inventory/usage-domain/Allowance/AllowanceLeft.rules"
import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"

import { CallAllowanceOverUsage } from "../src/CallAllowance.layer.ts"
import { UsageHosted } from "../src/Usage.host.ts"
import { PeopleStillIn, ana } from "./support/binding.ts"

/** A viewer of `ana`'s organization: the usage model takes only the table assistant's call for them. */
const vic = Actor.make({ organizationId: ana.organizationId, memberId: MemberId.make("vic"), role: "viewer" })

/** The day's calls: what a day with none taken leaves. */
const someDay = DateTime.makeUnsafe("2026-12-15")
const dailyCalls = leftOn(AllowanceTodayState.make({ day: someDay, taken: 0 }), someDay)

/** `CallAllowance` over the usage model on the memory platform, the model's clients beside it to read the count. */
const overUsage = Layer.merge(
  CallAllowanceOverUsage.pipe(
    Layer.provideMerge(UsageHosted.pipe(Layer.provide(Layer.merge(Domain.InMemory, PeopleStillIn))))
  ),
  RuntimeContext.phantom
)

/** One take of a suggestion pass's call for `by`, sent under `key`. */
const take = (call: { readonly by: Actor; readonly key: string }) =>
  CallAllowance.pipe(
    Effect.flatMap((allowance) =>
      allowance.take({
        organizationId: call.by.organizationId,
        memberId: call.by.memberId,
        role: call.by.role,
        purpose: "Suggest",
        key: call.key
      })
    )
  )

/** The allowance of `ana`'s organization as its latest take left it. */
const counted = Allowance.pipe(Effect.flatMap((allowances) => allowances.get(ana.organizationId)))

const taken = allowanceAnswerOf("Taken")

layer(overUsage, { buildPerTest: true })("CallAllowance over the usage model in memory", (it) => {
  it.effect("one key sent twice answers Taken both times and counts one call; a second key counts a second", () =>
    Effect.all(
      {
        first: take({ by: ana, key: "suggest/0190a5c2:pass-1" }),
        again: take({ by: ana, key: "suggest/0190a5c2:pass-1" }),
        once: counted,
        another: take({ by: ana, key: "suggest/0190a5c2:pass-2" }),
        twice: counted
      },
      { concurrency: 1 }
    ).pipe(
      Effect.map((seen) => {
        expect([seen.first, seen.again, seen.another]).toEqual([taken, taken, taken])
        expect(seen.once).toMatchObject({ organizationId: ana.organizationId, taken: 1 })
        expect(seen.twice).toMatchObject({ organizationId: ana.organizationId, taken: 2 })
      })
    )
  )

  it.effect("a day whose calls are all taken answers UsedUp, in the words the person is told, and counts no more", () =>
    Effect.forEach(
      A.makeBy(dailyCalls, (n) => `suggest/0190a5c2:pass-${n}`),
      (key) => take({ by: ana, key }),
      { concurrency: 1 }
    ).pipe(
      Effect.flatMap((answers) =>
        Effect.all(
          { answers: Effect.succeed(answers), refused: take({ by: ana, key: "suggest/0190a5c2:one-more" }), counted },
          { concurrency: 1 }
        )
      ),
      Effect.map((seen) => {
        expect(seen.answers).toEqual(A.makeBy(dailyCalls, () => taken))
        expect(seen.refused).toEqual(allowanceAnswerOf("UsedUp"))
        expect(seen.counted).toMatchObject({ taken: dailyCalls })
      })
    )
  )

  it.effect("a take the usage model refuses, a viewer's for suggestions, is Uncounted and counts nothing", () =>
    Effect.all({ refused: take({ by: vic, key: "suggest/0190a5c2:pass-1" }), counted }, { concurrency: 1 }).pipe(
      Effect.map((seen) => {
        expect(seen.refused).toEqual(allowanceAnswerOf("Uncounted"))
        expect(seen.counted).toEqual(Fresh.make({}))
      })
    )
  )
})
