/**
 * A reminder set for a moment, with one rule every moment keeps and one that only the first moment breaks.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Num from "effect/Number"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/** The last millisecond JavaScript's `Date` can hold; the first is as far before 1970. */
const last = 8_640_000_000_000_000

/** The reminder was set for a moment. */
export class ReminderSet extends Domain.Event("ReminderSet", { due: S.DateTimeUtc }) {}

/** Set the reminder for a moment. */
export class SetReminder extends Domain.Command("SetReminder", {
  input: { reminderId: S.String, due: S.DateTimeUtc },
  events: [ReminderSet]
}) {}

/** One reminder: when it is due. */
export class Reminder extends Domain.Aggregate("Reminder", {
  id: S.String,
  state: S.Struct({ due: S.DateTimeUtc }),
  initial: { due: DateTime.makeUnsafe(0) },
  commands: [SetReminder],
  keyOf: (cmd) => cmd.reminderId,
  decide: { SetReminder: (_reminder, cmd) => [ReminderSet.make({ due: cmd.due })] },
  evolve: { ReminderSet: (_reminder, event) => ({ due: event.due }) },
  transitions: {
    AClockHoldsTheMoment: ({ after }) =>
      Num.between(DateTime.toEpochMillis(after.due), { minimum: -last, maximum: last }),
    NeverTheFirstMoment: ({ after }) => DateTime.toEpochMillis(after.due) > -last
  }
}) {}
