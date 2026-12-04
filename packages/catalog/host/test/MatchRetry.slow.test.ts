import { expect, layer } from "@effect/vitest"
import { assertExitFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { noComparison } from "@inventory/catalog-domain/Import/Rematch.rules"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { databaseServices, editor } from "./support/database.ts"
import { startDraft } from "./support/imports.ts"

export interface FaultControlShape {
  readonly attempts: MutableRef.MutableRef<number>
  readonly beforeBatch: MutableRef.MutableRef<O.Option<Effect.Effect<void, D1Error>>>
}

class FaultControl extends Context.Service<FaultControl, FaultControlShape>()(
  "@inventory/catalog-host/test/MatchRetry.slow.test/FaultControl"
) {}

// Advance the actual SQL revision just before selected batches, or inject the same failure a driver can report.
const controlled = Layer.effectContext(
  Effect.gen(function* () {
    const attempts = MutableRef.make(0)
    const beforeBatch = MutableRef.make(O.none<Effect.Effect<void, D1Error>>())
    const original = yield* D1
    const run: D1Shape["run"] = original.run
    const batch: D1Shape["batch"] = (queries) =>
      Effect.suspend(() =>
        O.match(MutableRef.get(beforeBatch), {
          onNone: () => original.batch(queries),
          onSome: (step) => {
            MutableRef.update(attempts, (count) => count + 1)
            return Effect.andThen(step, original.batch(queries))
          }
        })
      )
    return Context.make(D1, D1.of({ run, batch })).pipe(Context.add(FaultControl, { attempts, beforeBatch }))
  })
)

const fixture = ImportStoreD1.pipe(Layer.provideMerge(controlled), Layer.provideMerge(databaseServices))
const move = { field: "sku", column: O.some(0) } as const
layer(fixture, { buildPerTest: true })("D1 column match retries", (it) => {
  it.effect(
    "replans after a lost guard, exhausts after six guarded attempts and refuses a D1 failure once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom | FaultControl
    > {
      const { attempts, beforeBatch } = yield* FaultControl
      expect(MutableRef.get(attempts)).toBe(0)
      expect(MutableRef.get(beforeBatch)).toEqual(O.none())
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const racingEdit = (id: ImportId) =>
        sql`UPDATE importDraft SET revision = revision + 1 WHERE id = ${id} AND organizationId = ${editor.organizationId}`.pipe(
          Effect.orDie,
          Effect.asVoid
        )
      const editOnce = yield* startDraft
      const alwaysEdit = yield* startDraft
      const fail = yield* startDraft
      const readOnce = yield* imports.find(editOnce, editor.organizationId)
      const readAlways = yield* imports.find(alwaysEdit, editor.organizationId)
      const readFail = yield* imports.find(fail, editor.organizationId)
      assertTrue(O.isSome(readOnce), "the single-contention draft must exist")
      assertTrue(O.isSome(readAlways), "the exhausted draft must exist")
      assertTrue(O.isSome(readFail), "the driver-failure draft must exist")

      MutableRef.set(
        beforeBatch,
        O.some(
          Effect.when(
            racingEdit(editOnce),
            Effect.sync(() => MutableRef.get(attempts) === 1)
          ).pipe(Effect.asVoid)
        )
      )
      const saved = yield* imports.matchColumn(readOnce.value, editor, move, "Matched once", noComparison)
      expect([saved, MutableRef.get(attempts)]).toEqual(["Saved", 2])
      const after = yield* imports.find(editOnce, editor.organizationId)
      assertTrue(O.isSome(after), "the saved draft must still exist")
      expect(after.value.revision).toBe(readOnce.value.revision + 2)

      MutableRef.set(attempts, 0)
      MutableRef.set(beforeBatch, O.some(racingEdit(alwaysEdit)))
      const busy = yield* imports.matchColumn(readAlways.value, editor, move, "Must never land", noComparison)
      expect([busy, MutableRef.get(attempts)]).toEqual(["Busy", 6])

      MutableRef.set(attempts, 0)
      const failure = D1Error.atExecution("controlled D1 failure")
      MutableRef.set(beforeBatch, failure.pipe(Effect.fail, O.some))
      const refused = yield* imports
        .matchColumn(readFail.value, editor, move, "Must also never land", noComparison)
        .pipe(Effect.exit)
      assertTrue(Exit.isFailure(refused), "the injected driver failure must be refused")
      assertExitFailure(
        refused,
        Cause.annotate(Cause.fail(StorageUnavailable.make({ during: "Write" })), Cause.annotations(refused.cause))
      )
      expect(MutableRef.get(attempts)).toBe(1)

      const afterBusy = yield* imports.find(alwaysEdit, editor.organizationId)
      const afterFailure = yield* imports.find(fail, editor.organizationId)
      assertTrue(O.isSome(afterBusy), "the exhausted draft must still exist")
      assertTrue(O.isSome(afterFailure), "the failed draft must still exist")
      const choices = yield* imports.choices(after.value)
      expect(
        O.flatMap(
          A.findFirst(choices, (choice) => choice.field === "sku"),
          (choice) => choice.column
        )
      ).toEqual(move.column)
      expect(after.value.choicesJson).not.toBe(readOnce.value.choicesJson)
      expect(afterBusy.value.choicesJson).toBe(readAlways.value.choicesJson)
      expect(afterFailure.value.choicesJson).toBe(readFail.value.choicesJson)
      const activity = yield* sql`SELECT json_extract(fact, '$.parts[0].key') AS field,
        json_extract(fact, '$.parts[0].letter') AS letter FROM activity
        WHERE organizationId = ${editor.organizationId} AND action IN ('Matched', 'MatchedWithTakeBacks')`
      expect(activity).toEqual([{ field: "sku", letter: "A" }])
    })
  )
  it.effect(
    "starts a second layer with no fault and no attempts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FaultControl> {
      const { attempts, beforeBatch } = yield* FaultControl
      expect(MutableRef.get(attempts)).toBe(0)
      expect(MutableRef.get(beforeBatch)).toEqual(O.none())
    })
  )
})
