/**
 * Which starters are followed when several threads gave the same words. Every session and message here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"

import { ClientName, Owner } from "@beep/agent-record-model/Owner"
import { OwnerSigns, Placement } from "@beep/agent-record-model/Placement"

import { placeTrusted } from "../src/SameWords.rules.ts"
import type { SessionStart } from "../src/ThreadLinks.rules.ts"
import { linkThreads } from "../src/ThreadLinks.rules.ts"
import { sessionStart } from "./support/SessionStart.fixture.ts"

const day = 86_400

const mine = OwnerSigns.make({ ran: { mine: 1, listedPrivate: 0, elsewhere: 0 } })
const acme = OwnerSigns.make({ clients: [ClientName.make("acme")] })

const task = "Read every page of the handbook and list what is out of date."
const next = "Now put the list in the order of the pages it names."

/** The same words as another agent sends them. */
const sent = (words: string) => `[T3 Code: an agent sent this message, not the user.] ${words}`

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

const lead = sessionStart({ name: "lead", signs: acme, tells: [{ words: task, at: 0 }] })
const child = sessionStart({ name: "child", signs: mine, says: sent(task), at: 60 })

describe("words that several threads gave", () => {
  it("sends a thread to sort when a thread of another owner gave the same words long before", () => {
    const other = sessionStart({ name: "other", signs: mine, tells: [{ words: task, at: -day }] })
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
    const { stores, doubted } = placed(
      lead,
      child,
      sessionStart({ name: "other", signs: mine, tells: [{ words: task }] })
    )
    deepStrictEqual([stores[1], doubted], [["child", "private", true], 1])
  })

  it("follows the starter past the same words in the same store, later words, other words and a thread that quotes them", () => {
    const others = [
      sessionStart({ name: "other", signs: acme, tells: [{ words: task, at: -day }] }),
      sessionStart({ name: "other", signs: mine, tells: [{ words: task, at: day }] }),
      sessionStart({ name: "other", signs: mine, tells: [{ words: next, at: -day }] }),
      sessionStart({ name: "other", signs: mine, tells: [{ words: `${task} Then stop.`, at: -day }] })
    ]
    A.forEach(others, (other) => {
      const { stores, doubted } = placed(lead, child, other)
      deepStrictEqual([stores[1], doubted], [["child", "client-acme", false], 0])
    })
  })

  it("sends the threads that a doubted one started too, and none that a client's own sign settles", () => {
    const other = sessionStart({ name: "other", signs: mine, tells: [{ words: task, at: -day }] })
    const middle = sessionStart({
      name: "child",
      signs: mine,
      says: sent(task),
      at: 60,
      tells: [{ words: next, at: 100 }]
    })
    const last = sessionStart({ name: "last", signs: mine, says: sent(next), at: 120 })
    const settled = sessionStart({ name: "child", signs: acme, says: sent(task), at: 60 })
    deepStrictEqual(A.take(A.drop(placed(lead, middle, last, other).stores, 1), 2), [
      ["child", "private", true],
      ["last", "private", true]
    ])
    deepStrictEqual(placed(lead, settled, other).stores[1], ["child", "client-acme", false])
  })

  it("looks again when a doubt moves a thread that gave the same words as another", () => {
    // Both give `next`, and they are in one store only until the doubt about the first moves it.
    const other = sessionStart({ name: "other", signs: mine, tells: [{ words: task, at: -day }] })
    const moved = sessionStart({
      name: "child",
      signs: mine,
      says: sent(task),
      at: 60,
      tells: [{ words: next, at: 100 }]
    })
    const second = sessionStart({ name: "second", signs: acme, tells: [{ words: next, at: 10 * day }] })
    const last = sessionStart({ name: "last", signs: mine, says: sent(next), at: 10 * day + 60 })
    deepStrictEqual(placed(lead, moved, second, last).stores[3], ["last", "client-acme", false])
    const { stores, doubted } = placed(lead, moved, second, last, other)
    deepStrictEqual([stores[3], doubted], [["last", "private", true], 2])
  })

  it("has nothing to doubt where no thread follows another by its words", () => {
    deepStrictEqual(placed(lead), { stores: [["lead", "client-acme", false]], matched: 0, doubted: 0 })
  })
})
