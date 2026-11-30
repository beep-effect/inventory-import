import { expect, layer } from "@effect/vitest"
import { assertExitFailure, assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import * as Meter from "@beep/observability/Meter"

import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { maxChunkChars } from "@inventory/catalog-domain/Staging/Upload.rules"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { uploadPieceDuration } from "@inventory/catalog-host/UploadMetrics"

import { databaseServices, editor } from "./support/database.ts"
import { head } from "./support/imports.ts"

export interface WriteControlShape {
  readonly fail: MutableRef.MutableRef<boolean>
}

class WriteControl extends Context.Service<WriteControl, WriteControlShape>()(
  "@inventory/catalog-host/test/UploadTiming.slow.test/WriteControl"
) {}

const failure = D1Error.atExecution("controlled chunk write failure")
const controlled = Layer.effectContext(
  Effect.gen(function* () {
    const { batch, run: write } = yield* D1
    const clock = yield* Clock.Clock
    const wall = MutableRef.make(100)
    const monotonic = MutableRef.make(0n)
    const fail = MutableRef.make(false)
    const wallMillis = () => MutableRef.get(wall)
    const wallNanos = () => BigInt(wallMillis()) * 1_000_000n
    const monotonicNanos = () => MutableRef.get(monotonic)
    const run: D1Shape["run"] = (query) =>
      Effect.suspend(() => {
        MutableRef.update(wall, (ms) => ms - 10)
        MutableRef.update(monotonic, (ns) => ns + 7_000_000n)
        return MutableRef.get(fail) ? Effect.fail(failure) : write(query)
      })
    return Context.make(D1, D1.of({ run, batch })).pipe(
      Context.add(Clock.Clock, {
        ...clock,
        currentTimeMillisUnsafe: wallMillis,
        currentTimeMillis: Effect.sync(wallMillis),
        currentTimeNanosUnsafe: wallNanos,
        currentTimeNanos: Effect.sync(wallNanos),
        monotonicTimeNanosUnsafe: monotonicNanos,
        monotonicTimeNanos: Effect.sync(monotonicNanos)
      }),
      Context.add(WriteControl, { fail })
    )
  })
)

const fixture = ImportStoreD1.pipe(Layer.provideMerge(controlled), Layer.provide(databaseServices))
layer(fixture)("D1 upload duration", (it) => {
  it.effect(
    "uses monotonic milliseconds and records only successful writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ImportStore | WriteControl> {
      const store = yield* ImportStore
      const { fail } = yield* WriteControl
      const key = UploadKey.make("10000000-0000-4000-8000-000000000007")
      const begun = yield* store.beginUpload(head, editor, key, { rowCount: 1, chunkCount: 1 })
      assertTrue(Result.isSuccess(begun), "the timed upload must start")
      const upload = yield* store.findUpload(begun.success, editor)
      assertTrue(O.isSome(upload), "the timed upload must exist")
      const cell = StagedCell.make({ text: "ABC-123", shown: O.none() })
      const row = StagedRow.make({ rowNumber: 2, cells: [cell] })
      const before = yield* Meter.read(uploadPieceDuration, {})
      const accepted = yield* store.putChunk(upload.value, editor, 0, [row])
      assertSuccess(accepted, undefined)
      const elapsed = yield* Meter.read(uploadPieceDuration, {})
      expect([elapsed.count - before.count, elapsed.sum - before.sum]).toEqual([1, 7])

      const longCell = StagedCell.make({ text: Str.repeat(32_000)("a"), shown: O.none() })
      const longRow = StagedRow.make({ ...row, cells: A.makeBy(Math.ceil(maxChunkChars / 32_000), () => longCell) })
      const refused = yield* store.putChunk(upload.value, editor, 1, [longRow])
      assertFailure(refused, fileProblem.tooLong({ fileName: head.fileName, part: "cells" }))
      MutableRef.set(fail, true)
      const failed = yield* store.putChunk(upload.value, editor, 1, [row]).pipe(Effect.exit)
      assertTrue(Exit.isFailure(failed), "the injected driver failure must die")
      assertExitFailure(failed, Cause.annotate(Cause.die(failure), Cause.annotations(failed.cause)))
      const final = yield* Meter.read(uploadPieceDuration, {})
      expect(final).toEqual(elapsed)
    })
  )
})
