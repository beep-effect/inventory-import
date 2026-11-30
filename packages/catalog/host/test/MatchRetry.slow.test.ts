import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { noComparison } from "@inventory/catalog-domain/Import/Rematch.rules"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"

import { databaseServices, editor } from "./support/database.ts"
import { startDraft } from "./support/imports.ts"

const attempts = MutableRef.make(0)
const beforeBatch = MutableRef.make(O.none<Effect.Effect<void, D1Error>>())

// Advance the actual SQL revision just before selected batches, or inject the same failure a driver can report.
const controlled = Layer.effect(
  D1,
  Effect.gen(function* () {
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
    return D1.of({ run, batch })
  })
)

const fixture = ImportStoreD1.pipe(Layer.provide(controlled), Layer.provideMerge(databaseServices))
const move = { field: "sku", column: O.some(0) } as const
layer(fixture, { timeout: "60 seconds" })("D1 column match retries", (it) => {
  it.effect(
    "replans after a lost guard, exhausts after six guarded attempts and lets a D1 failure die once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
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
      expect([saved, MutableRef.get(attempts)]).toEqual(["saved", 2])
      const after = yield* imports.find(editOnce, editor.organizationId)
      assertTrue(O.isSome(after), "the saved draft must still exist")
      expect(after.value.revision).toBe(readOnce.value.revision + 2)

      MutableRef.set(attempts, 0)
      MutableRef.set(beforeBatch, O.some(racingEdit(alwaysEdit)))
      const busy = yield* imports.matchColumn(readAlways.value, editor, move, "Must never land", noComparison)
      expect([busy, MutableRef.get(attempts)]).toEqual(["busy", 6])

      MutableRef.set(attempts, 0)
      const failure = D1Error.atExecution("controlled D1 failure")
      MutableRef.set(beforeBatch, failure.pipe(Effect.fail, O.some))
      const defect = yield* imports
        .matchColumn(readFail.value, editor, move, "Must also never land", noComparison)
        .pipe(Effect.exit)
      expect([Exit.hasDies(defect), MutableRef.get(attempts)]).toEqual([true, 1])
      MutableRef.set(beforeBatch, O.none())
    })
  )
})
