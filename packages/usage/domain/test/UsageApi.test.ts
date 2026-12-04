/**
 * The usage model's two Apis in process, on the memory host behind the test session (`session.ts`): the server's
 * sends `TakeCall` and reads nothing, a member's reads `AllowanceToday` and sends nothing. Who may read is the view's
 * `validate`: every member of the key's organization, a viewer included, while the member record still holds them, and
 * no one of another organization (Benjamin, 2026-11-26: "No screen yet; any member may read"). With no session, nothing is taken or read. The one thing not to
 * break: a story runs no middleware and Verify reads none, so only this test shows who is let in.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { flow } from "effect/Function"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import type { RpcClientError } from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import type * as Domain from "@alchemy.run/domain"

import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { AllowanceToday, AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { Command, DayUsedUp, NotPermitted } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { AllowanceTodayAnyone, Roster, UsageTest, ana, as, hal, vic } from "./session.ts"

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
  | NotPermitted
  | NotSignedIn
  | StorageUnavailable
  | Domain.CommandIdReused
  | Domain.ConsistencyTimeout
  | RpcClientError

layer(UsageTest, { buildPerTest: true })("UsageServerApi and UsageMemberApi", (it) => {
  it("serve TakeCall to the server only, and AllowanceToday to a member only", () => {
    expect(UsageServerApi.serves).toEqual([Command])
    expect(UsageMemberApi.serves).toEqual([AllowanceToday])
  })

  it.effect(
    "a member reads their organization's count after a call is taken, a viewer included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const first = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(ana))
      const second = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(vic))
      const read = yield* member.AllowanceToday.get("org_prairie", { ...as(vic), atLeast: [first, second] })
      expect(read).toMatchObject({ taken: 2 })
      const byEditor = yield* member.AllowanceToday.get("org_prairie", { ...as(ana), atLeast: [first, second] })
      expect(byEditor).toEqual(read)
    }, Effect.scoped)
  )

  it.effect(
    "with no session nothing is taken and nothing is read: NotSignedIn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const notSignedIn = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
      const take = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }).pipe(Effect.result)
      assertFailure(take, notSignedIn)
      const read = yield* member.AllowanceToday.get("org_prairie", { atLeast: [] }).pipe(Effect.result)
      assertFailure(read, notSignedIn)
      const watched = yield* member.AllowanceToday.watch("org_prairie").pipe(
        Stream.take(1),
        Stream.runDrain,
        Effect.result
      )
      assertFailure(watched, notSignedIn)
      const authenticated = yield* member.AllowanceToday.get("org_prairie", { ...as(ana), atLeast: [] })
      expect(authenticated).toBeNull()
    }, Effect.scoped)
  )

  it.effect(
    "a viewer is refused the check's call NotPermitted, with the role it needs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const refused = yield* server
        .TakeCall({ organizationId: "org_prairie", purpose: "Check" }, as(vic))
        .pipe(Effect.result)
      assertFailure(refused, NotPermitted.make({ required: "editor" }))
    }, Effect.scoped)
  )

  it.effect(
    "a member of another organization is refused AllowanceNotFound: a take, a read and a watch of this organization's count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const taken = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(ana))
      const take = yield* server
        .TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(hal))
        .pipe(Effect.result)
      assertFailure(take, AllowanceNotFound.make({}))
      const read = yield* member.AllowanceToday.get("org_prairie", { ...as(hal), atLeast: [taken] }).pipe(Effect.result)
      assertFailure(read, AllowanceNotFound.make({}))
      const watched = yield* member.AllowanceToday.watch("org_prairie", as(hal)).pipe(Stream.runHead, Effect.result)
      assertFailure(watched, AllowanceNotFound.make({}))
      // Their own organization's count is theirs to read.
      const own = yield* member.AllowanceToday.get("org_harbor", { ...as(hal), atLeast: [] })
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
      expect(initial.state).toEqual(AllowanceTodayState.make({ day: 20_783, taken: 1 }))

      const harbor = yield* server.TakeCall({ organizationId: hal.organizationId, purpose: "View" }, as(hal))
      const harborCount = yield* member.AllowanceToday.get(hal.organizationId, { ...as(hal), atLeast: [harbor] })
      expect(harborCount).toEqual(AllowanceTodayState.make({ day: 20_783, taken: 1 }))
      yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "View" }, as(ana))
      const update = yield* Queue.take(snapshots)
      expect(update.state).toEqual(AllowanceTodayState.make({ day: 20_783, taken: 2 }))
    }, Effect.scoped)
  )

  it.effect(
    "a member removed while watching receives nothing more: the watch ends AllowanceNotFound at the next change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients | Roster> {
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const roster = yield* Roster
      const first = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(ana))
      const seen = yield* member.AllowanceToday.get("org_prairie", { ...as(vic), atLeast: [first] })
      expect(seen).toMatchObject({ taken: 1 })
      const snapshots = member.AllowanceToday.watch("org_prairie", as(vic))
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
      const second = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(ana))
      const whileAuthorized = yield* member.AllowanceToday.get("org_prairie", { ...as(vic), atLeast: [second] })
      expect(whileAuthorized).toMatchObject({ taken: 2 })
      const update = yield* nextSnapshot
      expect(update.state).toEqual(whileAuthorized)
      yield* roster.remove(vic)
      yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(ana))
      const ended = yield* Effect.result(watchEnded)
      assertFailure(ended, AllowanceNotFound.make({}))
      // The change that ended it was never delivered.
      const after = yield* Queue.clear(delivered)
      expect(after).toEqual([])
      // A fresh watch and read by the removed member are refused too.
      const newWatch = yield* member.AllowanceToday.watch("org_prairie", as(vic)).pipe(
        Stream.take(1),
        Stream.runDrain,
        Effect.result
      )
      assertFailure(newWatch, AllowanceNotFound.make({}))
      const read = yield* member.AllowanceToday.get("org_prairie", { ...as(vic), atLeast: [] }).pipe(Effect.result)
      assertFailure(read, AllowanceNotFound.make({}))
      const stillIn = yield* member.AllowanceToday.get("org_prairie", { ...as(ana), atLeast: [] })
      expect(stillIn).toMatchObject({ taken: 3 })
    }, Effect.scoped)
  )

  it.effect(
    "stamps a call on the next UTC day when the test clock crosses midnight",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiCallError, ApiClients> {
      yield* DateTime.makeUnsafe("2026-11-26T23:59:59.999Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const server = yield* UsageServerApi.clientInProcess
      const member = yield* UsageMemberApi.clientInProcess
      const first = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(ana))
      const before = yield* member.AllowanceToday.get("org_prairie", { ...as(ana), atLeast: [first] })
      expect(before).toEqual(AllowanceTodayState.make({ day: 20_783, taken: 1 }))

      yield* TestClock.adjust("1 millis")
      const second = yield* server.TakeCall({ organizationId: "org_prairie", purpose: "View" }, as(ana))
      const after = yield* member.AllowanceToday.get("org_prairie", { ...as(ana), atLeast: [second] })
      expect(after).toEqual(AllowanceTodayState.make({ day: 20_784, taken: 1 }))
    }, Effect.scoped)
  )
})

layer(AllowanceTodayAnyone)("AllowanceToday validator", (it) => {
  it.effect.each([
    { field: "member ID", actor: Actor.make({ ...ana, memberId: "invalid member id" }) },
    { field: "organization ID", actor: Actor.make({ ...ana, organizationId: "invalid organization id" }) }
  ])(
    "reports an invalid session $field as a tagged invariant defect",
    Effect.fnUntraced(function* ({ actor }): Effect.fn.Return<void, never, typeof AllowanceToday.Validator.Identifier> {
      const validator = yield* AllowanceToday.Validator
      const validate = flow(
        validator.validate,
        Effect.mapError(() => AllowanceNotFound.make({}))
      )
      const exit = yield* validate({ mode: "get", key: Allowance.ref(actor.organizationId) }, null).pipe(
        Effect.provideService(CurrentActor, actor),
        Effect.exit
      )
      const defect = Exit.findDefect(exit)
      expect(defect).toMatchObject({ success: expect.any(Invariant) })
      expect(defect).toMatchObject({ success: { message: "Usage session supplied invalid kernel IDs" } })
    })
  )
})
