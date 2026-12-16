/**
 * Exercise the real confirmation receipt with a temporary folder, scripted server responses and a test clock.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import { runEvidence } from "../src/commands/Journey/ImportSample.command.ts"
import type { StepThrew } from "../src/commands/Journey/Journey.errors.ts"
import { JourneyFailed } from "../src/commands/Journey/Journey.errors.ts"
import { settledItems } from "../src/commands/Journey/Sample.task.ts"
import { ownRecovery, prepareSample } from "../src/commands/Journey/TakeBackSample.task.ts"
import { built } from "./support/folder.ts"

const origin = "https://preview.example.test"
const id = "00000000-0000-4000-8000-000000000001"
const address = `${origin}/api/v1/imports/${id}`

const unfinished = JourneyFailed.make({
  message: `Could not finish pending take-back ${id}. Retry with the same evidence folder.`
})

const pending = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const folder = yield* fs.makeTempDirectoryScoped()
  const samplePath = `${folder}/sample.csv`
  const file = `${folder}/pending-take-back.json`
  yield* fs.writeFileString(samplePath, "Name,Qty,SKU\nBox,2,ABC-0001")
  const site = {
    evidenceRoot: folder,
    folder: yield* runEvidence(folder),
    samplePath,
    origin,
    url: () => `${origin}/?import=${id}`,
    readBaseline: (expected?: number) => Effect.succeed(expected ?? 27)
  }
  const upload = yield* prepareSample({
    ...site,
    folder: yield* runEvidence(folder),
    read: () => Effect.die(JourneyFailed.make({ message: "Unexpected read" })),
    submitTakeBack: () => Effect.succeed(false)
  })
  yield* upload.beforeConfirm()
  const receipt = yield* fs.readFileString(file)
  const view = {
    id,
    fileName: upload.name,
    status: "Imported" as const,
    press: O.some({ seen: 7 }),
    result: O.some({ created: 155, updated: 0 }),
    takeBack: { confirms: [id], removable: 155, restorable: 0, changedCount: 0 }
  }
  let writes = 0
  const submitTakeBack = (request: { readonly address: string; readonly seen: number }) =>
    Effect.sync(() => {
      expect(request).toEqual({ address, seen: 7 })
      writes++
      return true
    })
  return {
    site: { ...site, submitTakeBack },
    view,
    writes: () => writes,
    exists: fs.exists(file),
    unchanged: fs.readFileString(file).pipe(Effect.map((text) => text === receipt))
  }
})

it.effect(
  "refuses a wrong site, identity or unsafe import without a write and keeps the same receipt",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed | StepThrew,
    FileSystem.FileSystem | Scope.Scope
  > {
    const { site, view, writes, unchanged } = yield* pending
    const read = () => Effect.die(JourneyFailed.make({ message: "Read on a foreign site" }))
    const foreign = yield* Effect.result(prepareSample({ ...site, origin: "https://other.example.test", read }))
    assertFailure(
      foreign,
      JourneyFailed.make({
        message: "Pending take-back belongs to a different origin. Use its original site or another evidence folder."
      })
    )
    const mismatch = JourneyFailed.make({ message: "The pending import does not match this journey's receipt" })
    const unsafe = JourneyFailed.make({ message: `Pending import ${id} is not safe to take back automatically` })
    for (const { wrong, expected } of [
      { wrong: { ...view, id: "another" }, expected: mismatch },
      { wrong: { ...view, fileName: "another.csv" }, expected: mismatch },
      { wrong: { ...view, press: O.none() }, expected: unsafe },
      { wrong: { ...view, result: O.none() }, expected: unsafe },
      { wrong: { ...view, result: O.some({ created: 155, updated: 1 }) }, expected: unsafe },
      { wrong: { ...view, takeBack: { ...view.takeBack, changedCount: 1 } }, expected: unsafe }
    ]) {
      const result = yield* Effect.result(prepareSample({ ...site, read: () => Effect.succeed(wrong) }))
      assertFailure(result, expected)
    }
    expect(writes()).toBe(0)
    const kept = yield* unchanged
    expect(kept).toBe(true)
  }, built(NodeServices.layer))
)

it.effect(
  "retains the receipt when a successful response leaves the import standing",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed | StepThrew,
    FileSystem.FileSystem | Scope.Scope
  > {
    const { site, view, writes, unchanged } = yield* pending
    const result = yield* Effect.result(prepareSample({ ...site, read: () => Effect.succeed(view) }))
    assertFailure(result, unfinished)
    expect(writes()).toBe(1)
    const kept = yield* unchanged
    expect(kept).toBe(true)
  }, built(NodeServices.layer))
)

it.effect(
  "clears an unconfirmed draft without reversing it",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed | StepThrew,
    FileSystem.FileSystem | Scope.Scope
  > {
    const { site, view, writes, exists } = yield* pending
    yield* prepareSample({
      ...site,
      read: () =>
        Effect.succeed({
          ...view,
          status: "Open" as const,
          result: O.none(),
          takeBack: { ...view.takeBack, confirms: [], removable: 0 }
        })
    })
    expect(writes()).toBe(0)
    const kept = yield* exists
    expect(kept).toBe(false)
  }, built(NodeServices.layer))
)

it.effect(
  "retains a failed reversal and checks its result and saved count before clearing on a later retry",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed | StepThrew,
    FileSystem.FileSystem | Scope.Scope
  > {
    const { site, view, writes, unchanged, exists } = yield* pending
    const read = (url: string) =>
      Effect.sync(() => {
        expect(url).toBe(address)
        return writes() === 0 ? view : { ...view, status: "TakenBack" as const }
      })
    const refused = yield* Effect.result(prepareSample({ ...site, read, submitTakeBack: () => Effect.succeed(false) }))
    assertFailure(refused, unfinished)
    const retained = yield* unchanged
    expect(retained).toBe(true)
    const delayed = yield* Effect.result(
      prepareSample({
        ...site,
        read,
        readBaseline: () => Effect.fail(JourneyFailed.make({ message: "Still removing" }))
      })
    )
    assertFailure(delayed, JourneyFailed.make({ message: "Still removing" }))
    const stillPending = yield* unchanged
    expect(stillPending).toBe(true)
    const next = yield* prepareSample({ ...site, read, readBaseline: (expected) => Effect.succeed(expected ?? 0) })
    expect(next.path).toBe(`${site.folder}/${next.name}`)
    expect(next.baseline).toBe(27)
    expect(writes()).toBe(1)
    const kept = yield* exists
    expect(kept).toBe(false)
  }, built(NodeServices.layer))
)

it.effect(
  "stops on the expected count or reports the final count after fifteen reloads",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StepThrew> {
    for (const test of [
      { counts: [0, 43, 112, 155], expected: 155, attempts: 3, last: 155 },
      { counts: [155, 83, 27, 0], expected: 0, attempts: 3, last: 0 },
      { counts: [310, 201, 155], expected: 155, attempts: 2, last: 155 },
      { counts: [155, 27], expected: 0, attempts: 15, last: 27 },
      { counts: [310, 154], expected: 155, attempts: 15, last: 154 },
      { counts: [29, 12], expected: 0, attempts: 15, last: 12 }
    ]) {
      let attempts = 0
      const task = yield* settledItems({
        expected: test.expected,
        read: Effect.sync(() => `${test.counts[attempts] ?? test.last} items`),
        reload: Effect.sync(() => {
          attempts++
        })
      }).pipe(Effect.forkChild({ startImmediately: true }))
      yield* TestClock.adjust("2 seconds").pipe(Effect.repeat({ times: 14 }))
      const line = yield* Fiber.join(task)
      expect(line).toBe(`${test.last} items`)
      expect(attempts).toBe(test.attempts)
    }
  })
)

it.effect(
  "excludes competing receipt recovery and unlocks after failure, interruption and success",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed,
    FileSystem.FileSystem | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const marker = `${root}/take-back.lock`
    const receipt = `${root}/pending-take-back.json`
    yield* fs.writeFileString(receipt, "pending")
    const busy = JourneyFailed.make({
      message: `Take-back is locked at ${marker}. Wait for the owner. After a hard stop, verify it has exited before removing only the lock.`
    })
    const enter = ownRecovery(root)
    const owner = Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      JourneyFailed | PlatformError.PlatformError,
      FileSystem.FileSystem | Scope.Scope
    > {
      yield* enter
      const denied = yield* enter.pipe(Effect.scoped, Effect.result)
      assertFailure(denied, busy)
      const held = yield* fs.exists(marker)
      expect(held).toBe(true)
      return yield* unfinished
    })
    const failed = yield* owner().pipe(Effect.scoped, Effect.result)
    assertFailure(failed, unfinished)
    const task = yield* enter.pipe(Effect.andThen(Effect.interrupt), Effect.scoped, Effect.forkChild())
    yield* Fiber.await(task)
    yield* Effect.scoped(enter)
    const released = yield* fs.exists(marker)
    expect(released).toBe(false)
    yield* fs.writeFileString(marker, "unknown owner")
    const stale = yield* enter.pipe(Effect.scoped, Effect.result)
    assertFailure(stale, busy)
    const kept = yield* fs.readFileString(receipt)
    expect(kept).toBe("pending")
    const untouched = yield* fs.readFileString(marker)
    expect(untouched).toBe("unknown owner")
  }, built(NodeServices.layer))
)
