/**
 * Launch the built worker against the same private database under the two fixed migration fixtures.
 * Only a private copy built with other versions includes them. The page never edits a database or a cached asset.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as Scope from "effect/Scope"

import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { hidden } from "./OfflineAccess.task.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { ensure, firstWorker, stateOf } from "./OfflineProbe.task.ts"
import { disconnected } from "./OfflineRecovery.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { cold, reviewed, screen } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"

const unfinished = /The update of your saved work did not finish/
const newer = /A newer version of the app saved this work/
const heading = /Provisional totals/

/**
 * Prove rollback, a compatible reopen, exactly one new migration, a subsequent no-op and stale writer refusal.
 *
 * @category programs
 */
export const upgradeCases = (run: Rehearsal) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly prior: Effect.Success<ReturnType<typeof stateOf>>["record"]
  }): Effect.fn.Return<ReadonlyArray<number>, JourneyFailed | StepThrew, Scope.Scope> {
    const { profile, prior } = input
    const applied: Array<number> = []
    for (const [name, worker, expected, words] of [
      ["24-rejected", "private-csv-rejected", -1, unfinished],
      ["25-prior", "private-csv", 0, heading],
      ["26-upgraded", "private-csv-corrected", 1, heading],
      ["27-current", "private-csv-corrected", 0, heading],
      ["28-stale", "private-csv", -1, newer]
    ] as const) {
      const session = yield* disconnected(run)(profile)
      const { page } = session
      yield* firstWorker(page)(worker)
      yield* cold(session)(words)
      if (expected < 0) {
        yield* hidden(page)(words)
        const answers = yield* step(() => page.evaluate(() => window.csvObservations.messages))
        yield* ensure("A rejected migration admitted a writer.")(A.isReadonlyArrayEmpty(answers))
      } else {
        yield* reviewed(page)({ value: "3847", pending: 2 })
        const saved = yield* stateOf(page)
        yield* ensure("A migration changed a saved press or ran the wrong number of times.")(
          Eq.equals(saved.record, prior) && saved.owner.applied === expected
        )
        applied.push(saved.owner.applied)
      }
      yield* screen(run)(page)(name)
      yield* session.close
    }
    return applied
  })
