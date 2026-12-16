/** A proof fixture for anchored ASCII IDs and UTC-midnight values. @packageDocumentation */

import * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

const Id = S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/))
const minimum = DateTime.makeUnsafe(-8_640_000_000_000_000)
const maximum = DateTime.makeUnsafe(8_640_000_000_000_000)
const bounds = { minimum, maximum }
const Midnight = S.DateTimeUtc.check(
  S.makeFilter((at) => DateTime.between(at, bounds) && DateTime.Equivalence(at, DateTime.startOf(at, "day")), {
    expected: "a UTC midnight",
    representation: { id: "@inventory/usage-domain/UtcMidnight", payload: null }
  })
)
const epoch = DateTime.makeUnsafe(0)
const justBefore = DateTime.makeUnsafe(-1)
const previousDay = DateTime.makeUnsafe("1969-12-31")

/** The command records an identifier and the start of its UTC day. */
export class Stamped extends Domain.Event("Stamped", { id: Id, today: Midnight, previous: Midnight }) {}

/** Record an identifier and the UTC day. */
export class RecordStamp extends Domain.Command("RecordStamp", {
  input: { id: Id },
  events: [Stamped]
}) {}

/** The last identifier and UTC day recorded. */
export class Stamp extends Domain.Aggregate("Stamp", {
  id: Id,
  state: S.Struct({ id: Id, today: Midnight, previous: Midnight }),
  initial: { id: "dana_1-A", today: epoch, previous: previousDay },
  commands: [RecordStamp],
  keyOf: (cmd) => cmd.id,
  decide: {
    RecordStamp: (_state, cmd, { now }) => [
      Stamped.make({ id: cmd.id, today: DateTime.startOf(now, "day"), previous: DateTime.startOf(justBefore, "day") })
    ]
  },
  evolve: {
    Stamped: (_state, event) => ({ id: event.id, today: event.today, previous: event.previous })
  },
  transitions: {
    KeepsAnAsciiIdentifier: ({ after }) =>
      S.is(
        /* schema-operation-proof: 09-utc-day-and-kernel-id the prover reads the anchored kernel identifier as a guard. */ Id
      )(after.id),
    StoresUtcMidnight: ({ after }) => DateTime.Equivalence(after.today, DateTime.startOf(after.today, "day")),
    TheLastMillisecondBeforeEpochStaysInThePreviousDay: ({ after }) => DateTime.Equivalence(after.previous, previousDay)
  }
}) {}
