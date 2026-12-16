import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import {
  OutboxEventUpdateCheck,
  OutboxEventUpdateRefusalReason,
  checkEventUpdate,
  storedAttendeeCount
} from "@beep/m365-mcp/OutboxEventGuard"
import { GraphEmailAddress, GraphEvent, GraphEventAttendee } from "@beep/m365/M365Graph"

import { $I } from "../src/internal/identity.ts"
import { EVENT_ID } from "./support/OutboxWorld.ts"
import { fcRuns } from "./support/fcRuns.ts"

class EventGuardAttendee extends S.Opaque<EventGuardAttendee, { readonly brand: unique symbol }>()(
  S.Struct({
    hasAddress: S.Boolean,
    // literal-case: Graph's own attendee types, as Graph sends them.
    type: S.Option(S.Literals(["required", "optional", "resource"]))
  }).pipe($I.annotate("EventGuardAttendee", { description: "One attendee of a generated guard case." }))
) {}

class EventGuardCase extends S.Opaque<EventGuardCase, { readonly brand: unique symbol }>()(
  S.Struct({
    attendees: S.Option(S.Array(EventGuardAttendee).check(S.isMaxLength(3))),
    createdHere: S.Boolean
  }).pipe($I.annotate("EventGuardCase", { description: "A generated input of the event update guard." }))
) {}

const checkOf = (input: EventGuardCase): OutboxEventUpdateCheck =>
  OutboxEventUpdateCheck.make({
    createdHere: input.createdHere,
    event: GraphEvent.make({
      attendees: O.map(
        input.attendees,
        A.map((attendee) =>
          GraphEventAttendee.make({
            emailAddress: O.filter(
              O.some(GraphEmailAddress.make({ address: O.some("guest@example.test") })),
              () => attendee.hasAddress
            ),
            type: attendee.type
          })
        )
      ),
      id: EVENT_ID
    })
  })

const reasonOf = (input: EventGuardCase): O.Option<OutboxEventUpdateRefusalReason> =>
  O.map(checkEventUpdate(checkOf(input)), (refusal) => refusal.reason)

describe("@beep/m365-mcp outbox event update guard", () => {
  it("allows an own event without attendees, whether the list is absent or empty", () => {
    assertNone(reasonOf(EventGuardCase.make({ attendees: O.none(), createdHere: true })))
    assertNone(reasonOf(EventGuardCase.make({ attendees: O.some([]), createdHere: true })))
  })

  it("refuses an event this server did not create, before it looks at attendees", () => {
    assertSome(reasonOf(EventGuardCase.make({ attendees: O.none(), createdHere: false })), "NotCreatedHere")
    assertSome(
      reasonOf(
        EventGuardCase.make({
          attendees: O.some([EventGuardAttendee.make({ hasAddress: true, type: O.some("required") })]),
          createdHere: false
        })
      ),
      "NotCreatedHere"
    )
  })

  it("refuses an own event with any attendee, even one without an address or a type", () => {
    const refusal = checkEventUpdate(
      checkOf(
        EventGuardCase.make({
          attendees: O.some([
            EventGuardAttendee.make({ hasAddress: false, type: O.none() }),
            EventGuardAttendee.make({ hasAddress: true, type: O.some("resource") })
          ]),
          createdHere: true
        })
      )
    )

    assert.deepStrictEqual(
      O.map(refusal, (found) => [found.reason, found.attendeeCount]),
      O.some(["HasAttendees", 2])
    )
  })

  it.prop(
    "allows exactly the events created here that have no attendee",
    [Arbitrary.schema(EventGuardCase)],
    ([input]) => {
      const check = checkOf(input)
      const count = storedAttendeeCount(check.event)
      const expected: O.Option<OutboxEventUpdateRefusalReason> = !input.createdHere
        ? O.some("NotCreatedHere")
        : count > 0
          ? O.some("HasAttendees")
          : O.none()
      const refusal = checkEventUpdate(check)

      assert.strictEqual(count, input.attendees.pipe(O.toArray, A.flatten, A.length))
      assert.deepStrictEqual(
        O.map(refusal, (found) => found.reason),
        expected
      )
      assert.isTrue(
        refusal.pipe(
          O.toArray,
          A.every((found) => found.attendeeCount === count && OutboxEventUpdateRefusalReason.is(found.reason))
        )
      )
    },
    { arbitrary: fcRuns(100) }
  )
})
