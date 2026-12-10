/**
 * A deleted resource, a resource still present and an unreadable provider have different teardown outcomes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as TestClock from "effect/testing/TestClock"

import { CommandFailed } from "../src/Cli.errors.ts"
import {
  confirmDeletedProject,
  confirmTrialRemoval,
  hasDeletedProject,
  matchesRemovalRecord
} from "../src/commands/Auth/TrialRemoval.task.ts"

it.effect(
  "requires the resource-specific Cloudflare absence and fails closed on generic errors",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const input = { resource: "site", absentTag: "WorkerNotFound" }
    const missing = yield* Effect.result(
      confirmTrialRemoval({ ...input, read: Effect.fail({ _tag: "WorkerNotFound" }) })
    )
    assertSuccess(missing, undefined)
    for (const tag of ["NotFound", "Forbidden", "Unauthorized", "DatabaseNotFound", "ServiceUnavailable"]) {
      const result = yield* Effect.result(confirmTrialRemoval({ ...input, read: Effect.fail({ _tag: tag }) }))
      assertFailure(result, CommandFailed.make({ message: "Could not verify removal of site." }))
    }
    const present = yield* Effect.result(confirmTrialRemoval({ ...input, read: Effect.succeed({}) }))
    assertFailure(present, CommandFailed.make({ message: "Still present: site." }))
  })
)

const expected = {
  organization: "org-trial",
  project: "trial",
  observedAt: DateTime.makeUnsafe("2026-12-05T01:00:00Z")
}
const deleted = { id: "trial", org_id: "org-trial", owner_id: "org-trial", deleted_at: "2026-12-05T02:00:00Z" }

it("leaves a hidden project unverified when Neon returns no matching deletion record", () => {
  expect(hasDeletedProject({ ...expected, records: [] })).toBe(false)
  expect(hasDeletedProject({ ...expected, records: [{ ...deleted, deleted_at: undefined }] })).toBe(false)
  expect(hasDeletedProject({ ...expected, records: [deleted] })).toBe(true)
})

it("rejects stale deletion records, other projects and other owners", () => {
  for (const record of [
    { ...deleted, deleted_at: "2026-12-04T02:00:00Z" },
    { ...deleted, id: "different" },
    { ...deleted, org_id: "another-org" },
    { ...deleted, owner_id: "another-owner" }
  ])
    expect(hasDeletedProject({ ...expected, records: [record] })).toBe(false)
})

it("binds the retained identifiers to the deployment and both branch identities", () => {
  const live = {
    stage: "auth-integration",
    run: "20",
    attempt: "1",
    parent: "synthetic",
    child: "trial",
    databaseId: "db"
  }
  expect(pipe(live, matchesRemovalRecord({ ...live }))).toBe(true)
  expect(matchesRemovalRecord(live, { ...live, unrecorded: "value" })).toBe(false)
  expect(matchesRemovalRecord(live, { stage: live.stage })).toBe(false)
  for (const changed of [
    { run: "19" },
    { attempt: "2" },
    { parent: "other" },
    { child: "other" },
    { databaseId: "stale" }
  ])
    expect(matchesRemovalRecord(live, { ...live, ...changed })).toBe(false)
})

it.effect(
  "retries Neon's deleted-project listing until the deletion record appears",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const calls = yield* Ref.make(0)
    const check = yield* confirmDeletedProject({
      project: expected.project,
      organization: expected.organization,
      observedAt: expected.observedAt,
      list: Ref.updateAndGet(calls, Num.increment).pipe(Effect.map((count) => (count >= 3 ? [deleted] : [])))
    }).pipe(Effect.result, Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust("10 seconds")
    yield* TestClock.adjust("10 seconds")
    const result = yield* Fiber.join(check)
    assertSuccess(result, undefined)
    const count = yield* Ref.get(calls)
    expect(count).toBe(3)
  })
)

it.effect(
  "fails closed after bounded retries when no deletion record appears, and stops on read failure",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const missingCalls = yield* Ref.make(0)
    const missing = yield* confirmDeletedProject({
      project: expected.project,
      organization: expected.organization,
      observedAt: expected.observedAt,
      list: Ref.update(missingCalls, Num.increment).pipe(Effect.as([]))
    }).pipe(Effect.result, Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust("10 seconds").pipe(Effect.repeat({ times: 23 }))
    const missingResult = yield* Fiber.join(missing)
    assertFailure(
      missingResult,
      CommandFailed.make({
        message: "Removal unverified: Neon did not return a deletion record for this project in the trial organization."
      })
    )
    const missingCount = yield* Ref.get(missingCalls)
    expect(missingCount).toBe(25)

    const failedCalls = yield* Ref.make(0)
    const listFailed = yield* confirmDeletedProject({
      project: expected.project,
      organization: expected.organization,
      observedAt: expected.observedAt,
      list: Ref.update(failedCalls, Num.increment).pipe(Effect.andThen(Effect.fail({ _tag: "ServiceUnavailable" })))
    }).pipe(Effect.result)
    assertFailure(
      listFailed,
      CommandFailed.make({
        message: "Removal unverified: Neon could not list deleted projects in the trial organization."
      })
    )
    const failedCount = yield* Ref.get(failedCalls)
    expect(failedCount).toBe(1)
  })
)
