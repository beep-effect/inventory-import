/**
 * The usage model's two Apis in process, on the memory host behind the test session (`session.ts`): the server's
 * sends `TakeCall` and reads nothing, a member's reads `AllowanceToday` and `AllowanceDays` and sends nothing. Who may
 * read is each view's `validate`: the day's count, every member of the key's organization, a viewer included, while
 * the member record still holds them; the closed days, an admin of it only; and no one from another organization.
 * With no session, nothing is taken or read. This test exercises the middleware that the story runner and verifier
 * skip.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import type { RpcClientError } from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import type * as Domain from "@alchemy.run/domain"

import { AccessReason, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { AllowanceDays, AllowanceDaysState, ClosedDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import { AllowanceToday, AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { Command, DayUsedUp, NotPermitted } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { Roster, UsageTest, ada, ana, as, hal, vic } from "./session.ts"

it("keeps the usage request context key", () => {
  expect(CurrentActor.key).toBe("@inventory/usage-domain/Actor/CurrentActor")
})

/** What a test of the Apis needs: a client of each, in process, and what those clients need. */
type ApiClients =
  | Effect.Services<typeof UsageServerApi.clientInProcess>
  | Effect.Services<typeof UsageMemberApi.clientInProcess>

/** What a call of either Api can fail with: the model's refusals, the session's, a read's wait and the transport. */
type ApiCallError =
  | AllowanceNotFound
  | DayUsedUp
  | Forbidden
  | NotPermitted
  | NotSignedIn
  | StorageUnavailable
  | Domain.CommandIdReused
  | Domain.ConsistencyTimeout
  | RpcClientError

layer(UsageTest, { buildPerTest: true })("UsageServerApi and UsageMemberApi", (it) => {
  it("serve TakeCall to the server only, and AllowanceToday and AllowanceDays to a member only", () => {
    expect(UsageServerApi.serves).toEqual([Command])
    expect(UsageMemberApi.serves).toEqual([AllowanceToday, AllowanceDays])
  })

  it.effect(
    "a member reads their organization's count after a call is taken, a viewer included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const first = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const second = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(vic))
      const read = yield* member.AllowanceToday.get(ana.organizationId, { ...as(vic), atLeast: [first, second] })
      expect(read).toMatchObject({ taken: 2 })
      const byEditor = yield* member.AllowanceToday.get(ana.organizationId, { ...as(ana), atLeast: [first, second] })
      expect(byEditor).toEqual(read)
    }, Effect.scoped)
  )

  it.effect(
    "with no session nothing is taken and nothing is read: NotSignedIn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const notSignedIn = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
      const take = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }).pipe(Effect.result)
      assertFailure(take, notSignedIn)
      const read = yield* member.AllowanceToday.get(ana.organizationId, { atLeast: [] }).pipe(Effect.result)
      assertFailure(read, notSignedIn)
      const watched = yield* member.AllowanceToday.watch(ana.organizationId).pipe(
        Stream.take(1),
        Stream.runDrain,
        Effect.result
      )
      assertFailure(watched, notSignedIn)
      const authenticated = yield* member.AllowanceToday.get(ana.organizationId, { ...as(ana), atLeast: [] })
      expect(authenticated).toBeNull()
    }, Effect.scoped)
  )

  it.effect(
    "a viewer is refused the suggestions' call NotPermitted, with the role it needs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const refused = yield* server
        .TakeCall({ organizationId: ana.organizationId, purpose: "Suggest" }, as(vic))
        .pipe(Effect.result)
      assertFailure(refused, NotPermitted.make({ required: "editor" }))
    }, Effect.scoped)
  )

  it.effect(
    "a member of another organization is refused AllowanceNotFound: a take, a read and a watch of this organization's count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const taken = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const take = yield* server
        .TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(hal))
        .pipe(Effect.result)
      assertFailure(take, AllowanceNotFound.make({}))
      const read = yield* member.AllowanceToday.get(ana.organizationId, { ...as(hal), atLeast: [taken] }).pipe(
        Effect.result
      )
      assertFailure(read, AllowanceNotFound.make({}))
      const watched = yield* member.AllowanceToday.watch(ana.organizationId, as(hal)).pipe(
        Stream.runHead,
        Effect.result
      )
      assertFailure(watched, AllowanceNotFound.make({}))
      // Their own organization's count is theirs to read.
      const own = yield* member.AllowanceToday.get(hal.organizationId, { ...as(hal), atLeast: [] })
      expect(own).toBeNull()
    }, Effect.scoped)
  )

  it.effect(
    "a Prairie watch receives Prairie updates after a Harbor call has been projected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError | Cause.Done, ApiClients> {
      yield* DateTime.makeUnsafe("2026-11-26T10:00:00.000Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const first = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      yield* member.AllowanceToday.get(vic.organizationId, { ...as(vic), atLeast: [first] })
      const snapshots = yield* member.AllowanceToday.watch(vic.organizationId, as(vic)).pipe(
        Stream.toQueue({ capacity: "unbounded" })
      )
      const initial = yield* Queue.take(snapshots)
      expect(initial.state).toEqual(AllowanceTodayState.make({ day: DateTime.makeUnsafe("2026-11-26"), taken: 1 }))

      const harbor = yield* server.TakeCall({ organizationId: hal.organizationId, purpose: "View" }, as(hal))
      const harborCount = yield* member.AllowanceToday.get(hal.organizationId, { ...as(hal), atLeast: [harbor] })
      expect(harborCount).toEqual(AllowanceTodayState.make({ day: DateTime.makeUnsafe("2026-11-26"), taken: 1 }))
      yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const update = yield* Queue.take(snapshots)
      expect(update.state).toEqual(AllowanceTodayState.make({ day: DateTime.makeUnsafe("2026-11-26"), taken: 2 }))
    }, Effect.scoped)
  )

  it.effect(
    "a member removed while watching receives nothing more: the watch ends AllowanceNotFound at the next change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients | Roster> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const roster = yield* Roster
      const first = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const seen = yield* member.AllowanceToday.get(ana.organizationId, { ...as(vic), atLeast: [first] })
      expect(seen).toMatchObject({ taken: 1 })
      const snapshots = member.AllowanceToday.watch(ana.organizationId, as(vic))
      const delivered = yield* Queue.unbounded<Stream.Success<typeof snapshots>>()
      const watching = yield* snapshots.pipe(
        Stream.take(3),
        Stream.runForEach((snapshot) => Queue.offer(delivered, snapshot)),
        Effect.forkScoped
      )
      const watchEnded = Fiber.join(watching)
      const nextSnapshot = Effect.raceFirst(
        Queue.take(delivered),
        watchEnded.pipe(
          Effect.andThen(Effect.die(Invariant.make({ message: "The watch closed before the expected snapshot" })))
        )
      )
      // The watch has delivered the count as it is before the member is removed.
      const before = yield* nextSnapshot
      expect(before.state).toEqual(seen)
      const second = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const whileAuthorized = yield* member.AllowanceToday.get(ana.organizationId, { ...as(vic), atLeast: [second] })
      expect(whileAuthorized).toMatchObject({ taken: 2 })
      const update = yield* nextSnapshot
      expect(update.state).toEqual(whileAuthorized)
      yield* roster.remove(vic)
      yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const ended = yield* Effect.result(watchEnded)
      assertFailure(ended, AllowanceNotFound.make({}))
      // The change that ended it was never delivered.
      const after = yield* Queue.clear(delivered)
      expect(after).toEqual([])
      // A fresh watch and read by the removed member are refused too.
      const newWatch = yield* member.AllowanceToday.watch(ana.organizationId, as(vic)).pipe(
        Stream.take(1),
        Stream.runDrain,
        Effect.result
      )
      assertFailure(newWatch, AllowanceNotFound.make({}))
      const read = yield* member.AllowanceToday.get(ana.organizationId, { ...as(vic), atLeast: [] }).pipe(Effect.result)
      assertFailure(read, AllowanceNotFound.make({}))
      const stillIn = yield* member.AllowanceToday.get(ana.organizationId, { ...as(ana), atLeast: [] })
      expect(stillIn).toMatchObject({ taken: 3 })
    }, Effect.scoped)
  )

  it.effect(
    "stamps a call on the next UTC day when the test clock crosses midnight",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      yield* DateTime.makeUnsafe("2026-11-26T23:59:59.999Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const first = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const before = yield* member.AllowanceToday.get(ana.organizationId, { ...as(ana), atLeast: [first] })
      expect(before).toEqual(AllowanceTodayState.make({ day: DateTime.makeUnsafe("2026-11-26"), taken: 1 }))

      yield* TestClock.adjust("1 millis")
      const second = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const after = yield* member.AllowanceToday.get(ana.organizationId, { ...as(ana), atLeast: [second] })
      expect(after).toEqual(AllowanceTodayState.make({ day: DateTime.makeUnsafe("2026-11-27"), taken: 1 }))
    }, Effect.scoped)
  )

  it.effect(
    "an admin reads their organization's closed days; its editor and viewer are refused Forbidden, needing the admin role",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      yield* DateTime.makeUnsafe("2026-11-26T10:00:00.000Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(vic))
      // Friday's first call closes Thursday with its two calls.
      yield* DateTime.makeUnsafe("2026-11-27T09:00:00.000Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const friday = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const days = yield* member.AllowanceDays.get(ada.organizationId, { ...as(ada), atLeast: [friday] })
      expect(days).toEqual(
        AllowanceDaysState.make({ days: [ClosedDay.make({ day: DateTime.makeUnsafe("2026-11-26"), calls: 2 })] })
      )
      const needsAdmin = (role: "editor" | "viewer") =>
        Forbidden.make({
          detail: AccessReason.cases.MemberRole.make({
            role,
            organization: "Organization org_prairie",
            required: "admin"
          }),
          required: "admin"
        })
      const byEditor = yield* member.AllowanceDays.get(ana.organizationId, { ...as(ana), atLeast: [friday] }).pipe(
        Effect.result
      )
      assertFailure(byEditor, needsAdmin("editor"))
      const byViewer = yield* member.AllowanceDays.get(vic.organizationId, { ...as(vic), atLeast: [friday] }).pipe(
        Effect.result
      )
      assertFailure(byViewer, needsAdmin("viewer"))
      const watchedByViewer = yield* member.AllowanceDays.watch(vic.organizationId, as(vic)).pipe(
        Stream.runHead,
        Effect.result
      )
      assertFailure(watchedByViewer, needsAdmin("viewer"))
    }, Effect.scoped)
  )

  it.effect(
    "another organization's closed days never show: its admin is refused AllowanceNotFound, and reads only their own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      yield* DateTime.makeUnsafe("2026-11-26T10:00:00.000Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      yield* server.TakeCall({ organizationId: hal.organizationId, purpose: "View" }, as(hal))
      yield* server.TakeCall({ organizationId: hal.organizationId, purpose: "View" }, as(hal))
      yield* server.TakeCall({ organizationId: hal.organizationId, purpose: "View" }, as(hal))
      yield* DateTime.makeUnsafe("2026-11-27T09:00:00.000Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const prairie = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const harbor = yield* server.TakeCall({ organizationId: hal.organizationId, purpose: "View" }, as(hal))
      const read = yield* member.AllowanceDays.get(ana.organizationId, { ...as(hal), atLeast: [prairie] }).pipe(
        Effect.result
      )
      assertFailure(read, AllowanceNotFound.make({}))
      const watched = yield* member.AllowanceDays.watch(ana.organizationId, as(hal)).pipe(Stream.runHead, Effect.result)
      assertFailure(watched, AllowanceNotFound.make({}))
      const thursday = DateTime.makeUnsafe("2026-11-26")
      const own = yield* member.AllowanceDays.get(hal.organizationId, { ...as(hal), atLeast: [harbor] })
      expect(own).toEqual(AllowanceDaysState.make({ days: [ClosedDay.make({ day: thursday, calls: 3 })] }))
      const prairies = yield* member.AllowanceDays.get(ada.organizationId, { ...as(ada), atLeast: [prairie] })
      expect(prairies).toEqual(AllowanceDaysState.make({ days: [ClosedDay.make({ day: thursday, calls: 1 })] }))
    }, Effect.scoped)
  )
})
