/**
 * Which starters are followed when several threads gave the same words. Every session and message here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import { ClientName, Owner } from "@beep/agent-record-model/Owner"
import { OwnerSigns, Placement } from "@beep/agent-record-model/Placement"

import { Opening } from "../src/ClaudeLine.schema.ts"
import { placeTrusted } from "../src/SameWords.rules.ts"
import type { SessionStart } from "../src/ThreadLinks.rules.ts"
import { linkThreads } from "../src/ThreadLinks.rules.ts"
import { ThreadPart } from "../src/Threads.rules.ts"

const start = DateTime.makeUnsafe("2031-01-01T00:00:00Z")
const day = 86_400
const after = (seconds: number) => start.pipe(DateTime.add({ seconds }), DateTime.toUtc)

const mine = OwnerSigns.make({ ran: { mine: 1, listedPrivate: 0, elsewhere: 0 } })
const acme = OwnerSigns.make({ clients: [ClientName.make("acme")] })

const mark = "[T3 Code: an agent sent this message, not the user.]"
const task = "Read every page of the handbook and list what is out of date."
const next = "Now put the list in the order of the pages it names."

/** One invented session: whose it is, what it opens with and what it gave a tool, each with its second. */
const session = ({
  name,
  signs = mine,
  says = [],
  tells = []
}: {
  readonly name: string
  readonly signs?: OwnerSigns
  readonly says?: ReadonlyArray<readonly [words: string, at: number]>
  /** A message whose line has no time gives none. */
  readonly tells?: ReadonlyArray<readonly [words: string, at?: number]>
}): SessionStart => ({
  part: ThreadPart.make({
    session: name,
    sameThreadAs: [],
    startedBy: [],
    signs,
    size: ByteSize.bytes(100),
    changedAt: start
  }),
  opening: O.map(A.head(says), ([words, at]) =>
    Opening.make({ words: `${mark} ${words}`, at: O.some(after(at)), isInT3: true })
  ),
  told: A.map(tells, ([words, at]) => ({ words, at: O.map(O.fromUndefinedOr(at), after) })),
  hasSource: false
})

/** Each session with the store it goes to and whether it is to sort, then how many matches there are and are in doubt. */
const placed = (...sessions: ReadonlyArray<SessionStart>) => {
  const { threads, matched, doubted } = placeTrusted({ ...linkThreads(sessions), gone: HashSet.empty() })
  return {
    stores: A.flatMap(threads, ({ parts, placement }) =>
      A.map(parts, ({ session: name }) => [name, Owner.storeName(placement.owner), Placement.isToSort(placement)])
    ),
    matched,
    doubted
  }
}

const lead = session({ name: "lead", signs: acme, tells: [[task, 0]] })
const child = session({ name: "child", says: [[task, 60]] })

describe("words that several threads gave", () => {
  it("sends a thread to sort when a thread of another owner gave the same words long before", () => {
    const other = session({ name: "other", tells: [[task, -day]] })
    deepStrictEqual(placed(lead, child, other), {
      stores: [
        ["lead", "client-acme", false],
        ["child", "private", true],
        ["other", "mine", false]
      ],
      matched: 1,
      doubted: 1
    })
  })

  it("sends a thread to sort when a thread of another owner gave the same words at a time that nobody knows", () => {
    const { stores, doubted } = placed(lead, child, session({ name: "other", tells: [[task]] }))
    deepStrictEqual([stores[1], doubted], [["child", "private", true], 1])
  })

  it("follows the starter past the same words in the same store, later words, other words and a thread that quotes them", () => {
    const others = [
      session({ name: "other", signs: acme, tells: [[task, -day]] }),
      session({ name: "other", tells: [[task, day]] }),
      session({ name: "other", tells: [[next, -day]] }),
      session({ name: "other", tells: [[`${task} Then stop.`, -day]] })
    ]
    A.forEach(others, (other) => {
      const { stores, doubted } = placed(lead, child, other)
      deepStrictEqual([stores[1], doubted], [["child", "client-acme", false], 0])
    })
  })

  it("sends the threads that a doubted one started too, and none that a client's own sign settles", () => {
    const other = session({ name: "other", tells: [[task, -day]] })
    const middle = session({ name: "child", says: [[task, 60]], tells: [[next, 100]] })
    const last = session({ name: "last", says: [[next, 120]] })
    const settled = session({ name: "child", signs: acme, says: [[task, 60]] })
    deepStrictEqual(A.take(A.drop(placed(lead, middle, last, other).stores, 1), 2), [
      ["child", "private", true],
      ["last", "private", true]
    ])
    deepStrictEqual(placed(lead, settled, other).stores[1], ["child", "client-acme", false])
  })

  it("looks again when a doubt moves a thread that gave the same words as another", () => {
    // Both give `next`, and they are in one store only until the doubt about the first moves it.
    const other = session({ name: "other", tells: [[task, -day]] })
    const moved = session({ name: "child", says: [[task, 60]], tells: [[next, 100]] })
    const second = session({ name: "second", signs: acme, tells: [[next, 10 * day]] })
    const last = session({ name: "last", says: [[next, 10 * day + 60]] })
    deepStrictEqual(placed(lead, moved, second, last).stores[3], ["last", "client-acme", false])
    const { stores, doubted } = placed(lead, moved, second, last, other)
    deepStrictEqual([stores[3], doubted], [["last", "private", true], 2])
  })

  it("has nothing to doubt where no thread follows another by its words", () => {
    deepStrictEqual(placed(lead), { stores: [["lead", "client-acme", false]], matched: 0, doubted: 0 })
  })
})
