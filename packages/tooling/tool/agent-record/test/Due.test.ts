/**
 * Which threads one run captures. Every session here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import { OwnerSigns } from "@beep/agent-record-model/Placement"

import { stampOf } from "../src/CapturePlan.rules.ts"
import { CapturedSession, CapturedSessions, SessionStamp } from "../src/CapturedSessions.schema.ts"
import { dueAmong } from "../src/Due.rules.ts"
import { ThreadPart, placeThreads } from "../src/Threads.rules.ts"

const now = DateTime.makeUnsafe("2031-01-02T00:00:00Z")
const hoursAgo = (hours: number) => DateTime.subtract(now, { hours })

interface Seen {
  readonly session: string
  readonly size: number
  readonly quiet: number
  readonly sameThreadAs?: ReadonlyArray<string>
}

const seenAs = ({ size, quiet }: Seen): SessionStamp =>
  SessionStamp.make(stampOf([{ size, changedAt: DateTime.toEpochMillis(hoursAgo(quiet)), root: "", file: "" }]))

const notedOf = A.map((one: Seen) => CapturedSession.make({ session: one.session, stamp: seenAs(one) }))

/** What a run takes of these sessions, after others captured some or held them back, the last daily run so long ago. */
const due = ({
  seen,
  before = [],
  heldBack = [],
  dailyHoursAgo,
  atMost
}: {
  readonly seen: ReadonlyArray<Seen>
  readonly before?: ReadonlyArray<Seen>
  readonly heldBack?: ReadonlyArray<Seen>
  readonly dailyHoursAgo?: number
  readonly atMost?: number
}) =>
  dueAmong({
    threads: placeThreads(
      A.map(seen, ({ session, size, quiet, sameThreadAs = [] }) =>
        ThreadPart.make({
          session,
          sameThreadAs,
          startedBy: [],
          size: ByteSize.bytes(size),
          changedAt: hoursAgo(quiet),
          signs: OwnerSigns.make({ ran: { mine: 1, listedPrivate: 0, elsewhere: 0 } })
        })
      )
    ),
    stamps: HashMap.fromIterable(A.map(seen, (one) => [one.session, seenAs(one)] as const)),
    captured: CapturedSessions.make({
      dailyAt: O.map(O.fromUndefinedOr(dailyHoursAgo), hoursAgo),
      sessions: notedOf(before),
      heldBack: notedOf(heldBack)
    }),
    now,
    ...(atMost === undefined ? {} : { atMost })
  })

describe("what one run captures", () => {
  it("takes a changed thread after twelve quiet hours and leaves an active one", () => {
    deepStrictEqual(
      due({
        seen: [
          { session: "quiet", size: 10, quiet: 12 },
          { session: "busy", size: 10, quiet: 11 }
        ],
        dailyHoursAgo: 23
      }),
      { sessions: ["quiet"], threads: 1, later: 0, held: 0, active: 1, isDaily: false }
    )
  })

  it("takes the active ones too, once a day and on the first run", () => {
    const busy = [{ session: "busy", size: 10, quiet: 0 }]
    const taken = { sessions: ["busy"], threads: 1, later: 0, held: 0, active: 0, isDaily: true }
    deepStrictEqual(due({ seen: busy, dailyHoursAgo: 24 }), taken)
    // A clock that was wrong noted a day that is still to come.
    deepStrictEqual(due({ seen: busy, dailyHoursAgo: -1 }), taken)
    deepStrictEqual(due({ seen: busy }), taken)
  })

  it("takes nothing that is as it was when it was last captured", () => {
    const seen = [{ session: "one", size: 10, quiet: 30 }]
    deepStrictEqual(due({ seen, before: seen }).sessions, [])
  })

  it("takes only the session that changed of a thread with two, and waits while either is active", () => {
    const old = { session: "first", size: 10, quiet: 30 }
    const later = { session: "second", size: 10, quiet: 13, sameThreadAs: ["first"] }
    deepStrictEqual(due({ seen: [old, later], before: [old], dailyHoursAgo: 1 }).sessions, ["second"])
    deepStrictEqual(due({ seen: [old, { ...later, quiet: 1 }], dailyHoursAgo: 1 }).sessions, [])
  })

  it("takes the longest waiting first, stops when it has enough, and says how many are left", () => {
    const three = [
      { session: "new", size: 10, quiet: 20 },
      { session: "old", size: 10, quiet: 90 },
      { session: "middle", size: 10, quiet: 50 }
    ]
    deepStrictEqual(due({ seen: three, atMost: 15 }), {
      sessions: ["old", "middle"],
      threads: 2,
      later: 1,
      held: 0,
      active: 0,
      isDaily: true
    })
  })

  it("tries what was held back once a day, after all others and only in the room they leave", () => {
    const huge = { session: "huge", size: 1000, quiet: 90 }
    const small = { session: "small", size: 10, quiet: 50 }
    const seen = [huge, small]
    const told = ({ sessions, later, held }: ReturnType<typeof due>) => ({ sessions, later, held })
    const hourly = { seen, heldBack: [huge], atMost: 15 }
    deepStrictEqual(told(due({ ...hourly, dailyHoursAgo: 1 })), { sessions: ["small"], later: 0, held: 1 })
    deepStrictEqual(told(due(hourly)), { sessions: ["small", "huge"], later: 0, held: 0 })
    deepStrictEqual(told(due({ ...hourly, atMost: 10 })), { sessions: ["small"], later: 0, held: 1 })
    // One that changed since is like any other.
    const grown = { seen: [{ ...huge, size: 1001 }, small], heldBack: [huge], dailyHoursAgo: 1 }
    deepStrictEqual(told(due({ ...grown, atMost: 15 })), { sessions: ["huge"], later: 1, held: 0 })
  })

  it("counts only what was added to a session it has captured before", () => {
    const grown = (size: number) => [
      { session: "large", size, quiet: 40 },
      { session: "small", size: 5, quiet: 30 }
    ]
    deepStrictEqual(
      due({ seen: grown(1010), before: [{ session: "large", size: 1000, quiet: 60 }], atMost: 15 }).later,
      0
    )
    deepStrictEqual(due({ seen: grown(1010), atMost: 15 }).later, 1)
  })
})

describe("the note of what was captured", () => {
  it("replaces a session's own entry and keeps the others", () => {
    const entry = ({ session, size }: { readonly session: string; readonly size: number }) =>
      CapturedSession.make({
        session,
        stamp: SessionStamp.make({ files: 1, size: ByteSize.bytes(size), changedAt: 1, changes: 1 })
      })
    const noted = pipe(
      CapturedSessions.make({
        dailyAt: O.none(),
        sessions: [entry({ session: "a", size: 1 }), entry({ session: "b", size: 1 })],
        heldBack: [entry({ session: "c", size: 1 }), entry({ session: "d", size: 1 })]
      }),
      CapturedSessions.noting({
        sessions: [entry({ session: "a", size: 2 }), entry({ session: "c", size: 3 })],
        heldBack: [entry({ session: "b", size: 4 })],
        dailyAt: O.some(now)
      })
    )
    deepStrictEqual(
      CapturedSessions.stamps(noted),
      HashMap.make(
        ["a", SessionStamp.make({ files: 1, size: ByteSize.bytes(2), changedAt: 1, changes: 1 })],
        ["b", SessionStamp.make({ files: 1, size: ByteSize.bytes(1), changedAt: 1, changes: 1 })],
        ["c", SessionStamp.make({ files: 1, size: ByteSize.bytes(3), changedAt: 1, changes: 1 })]
      )
    )
    // One that was tried again is held back as it is now, or not any more.
    deepStrictEqual(noted.heldBack, [entry({ session: "d", size: 1 }), entry({ session: "b", size: 4 })])
    deepStrictEqual(noted.dailyAt, O.some(now))
  })
})
