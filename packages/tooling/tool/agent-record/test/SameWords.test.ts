/**
 * What a rule against words that several threads gave would send to sort. Every session and message here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { ClientName } from "@beep/agent-record-model/Owner"
import { OwnerSigns } from "@beep/agent-record-model/Placement"

import { Opening } from "../src/ClaudeLine.schema.ts"
import type { SameWordsCounts } from "../src/SameWords.rules.ts"
import { sameWordsCounts } from "../src/SameWords.rules.ts"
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
  readonly tells?: ReadonlyArray<readonly [words: string, at: number]>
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
  told: A.map(tells, ([words, at]) => ({ words, at: O.some(after(at)) })),
  hasSource: false
})

const counted = (...sessions: ReadonlyArray<SessionStart>): SameWordsCounts => sameWordsCounts(linkThreads(sessions))

const none = { mine: 0, clients: 0, private: 0 }
const lead = session({ name: "lead", signs: acme, tells: [[task, 0]] })
const child = session({ name: "child", says: [[task, 60]] })

describe("words that several threads gave", () => {
  it("counts a match whose words a thread of another owner gave long before, and the thread it would send to sort", () => {
    const other = session({ name: "other", tells: [[task, -day]] })
    const oneClientThread = { ...none, clients: 1 }
    deepStrictEqual(counted(lead, child, other), {
      matched: 1,
      repeated: 1,
      elsewhere: 1,
      ifElsewhereDoubted: oneClientThread,
      ifAllDoubted: oneClientThread
    })
  })

  it("tells apart the same words in the same store, later words, other words and a thread that quotes them", () => {
    const others = [
      session({ name: "other", signs: acme, tells: [[task, -day]] }),
      session({ name: "other", tells: [[task, day]] }),
      session({ name: "other", tells: [[next, -day]] }),
      session({ name: "other", tells: [[`${task} Then stop.`, -day]] })
    ]
    deepStrictEqual(
      A.map(others, (other) => {
        const { matched, repeated, elsewhere, ifElsewhereDoubted } = counted(lead, child, other)
        return { matched, repeated, elsewhere, ifElsewhereDoubted }
      }),
      [
        { matched: 1, repeated: 1, elsewhere: 0, ifElsewhereDoubted: none },
        { matched: 1, repeated: 0, elsewhere: 0, ifElsewhereDoubted: none },
        { matched: 1, repeated: 0, elsewhere: 0, ifElsewhereDoubted: none },
        { matched: 1, repeated: 0, elsewhere: 0, ifElsewhereDoubted: none }
      ]
    )
  })

  it("counts the threads that a doubted one started too, and none that a client's own sign settles", () => {
    const other = session({ name: "other", tells: [[task, -day]] })
    const middle = session({ name: "child", says: [[task, 60]], tells: [[next, 100]] })
    const last = session({ name: "last", says: [[next, 120]] })
    const settled = session({ name: "child", signs: acme, says: [[task, 60]] })
    deepStrictEqual(counted(lead, middle, last, other), {
      matched: 2,
      repeated: 1,
      elsewhere: 1,
      ifElsewhereDoubted: { ...none, clients: 2 },
      ifAllDoubted: { ...none, clients: 2 }
    })
    deepStrictEqual(counted(lead, settled, other).ifAllDoubted, none)
  })

  it("counts a thread of the person's own under theirs, and nothing where no thread follows another by its words", () => {
    const own = session({ name: "lead", tells: [[task, 0]] })
    deepStrictEqual(counted(own, child).ifAllDoubted, { ...none, mine: 1 })
    deepStrictEqual(counted(own), {
      matched: 0,
      repeated: 0,
      elsewhere: 0,
      ifElsewhereDoubted: none,
      ifAllDoubted: none
    })
  })
})
