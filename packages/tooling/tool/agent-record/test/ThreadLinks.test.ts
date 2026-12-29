/**
 * Which thread started another, and which one goes on from another, where no line of a session names it. Every session,
 * message and T3 thread here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { Opening } from "../src/ClaudeLine.schema.ts"
import type { SessionStart } from "../src/ThreadLinks.rules.ts"
import { linkThreads } from "../src/ThreadLinks.rules.ts"
import { sessionStart } from "./support/SessionStart.fixture.ts"

/** Each session's name, the threads that it is joined to, its starters and its doubts. */
const linked = (...sessions: ReadonlyArray<SessionStart>) =>
  A.map(linkThreads(sessions).parts, ({ session: name, sameThreadAs, startedBy, signs }) => [
    name,
    sameThreadAs,
    startedBy,
    signs.doubts
  ])

const sentBy = (thread: string) => `[T3 Code: the agent in T3 thread "${thread}" sent this message, not the user.]`
const role = "Act as the reviewer sub-agent for this task."
const thinking = "Ultrathink:"
const other = "Check the index of the handbook against its pages."
const task = "Read every page of the handbook and list what is out of date."

describe("which thread started another", () => {
  it("finds the one that gave a tool the first message, whatever T3 Code put before it", () => {
    const openings = [
      `${sentBy("mcp:launch:1")} ${task}`,
      `[T3 Code: the agent in T3 thread "t-1" on linked environment "desk" sent this message, not the user.] ${task}`,
      `${sentBy("t-1")} ${role} ${task}`,
      `${role} ${task}`,
      `${thinking} ${sentBy("t-1")} ${task}`,
      `${sentBy("t-1")} ${thinking} ${task}`,
      `${sentBy("t-1")} ${task} User message: and the glossary`
    ]
    deepStrictEqual(
      A.map(
        openings,
        (says) =>
          linkThreads([
            sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 100 }] }),
            sessionStart({ name: "child", says, at: 103 })
          ]).starters
      ),
      A.map(openings, () => ({ found: 1, unknown: 0, uncertain: 0 }))
    )
    deepStrictEqual(
      linked(
        sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 100 }] }),
        sessionStart({ name: "child", says: `${sentBy("t-1")} ${task}`, at: 103 })
      ),
      [
        ["lead", [], [], []],
        ["child", [], ["lead"], []]
      ]
    )
  })

  it("is to sort when nobody gave the message, or gave it too early, too late or for itself", () => {
    const says = `${sentBy("t-1")} ${task}`
    const unknown = { found: 0, unknown: 1, uncertain: 0 }
    const counts = A.map(
      [
        [],
        [sessionStart({ name: "early", says: "Go", tells: [{ words: task, at: 0 }] })],
        [sessionStart({ name: "later", says: "Go", tells: [{ words: task, at: 1010 }] })],
        [sessionStart({ name: "other", says: "Go", tells: [{ words: `${task} Twice.`, at: 1000 }] })]
      ],
      (others) => linkThreads([...others, sessionStart({ name: "child", says, at: 1000 })]).starters
    )
    deepStrictEqual(
      counts,
      A.map(counts, () => unknown)
    )
    deepStrictEqual(linked(sessionStart({ name: "self", says, at: 1, tells: [{ words: task, at: 0 }] })), [
      ["self", [], [], ["StarterUnknown"]]
    ])
  })

  it("takes a message from five seconds before to ten minutes after a tool was given it", () => {
    const lead = sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 1000 }] })
    deepStrictEqual(
      A.map(
        [994, 995, 1600, 1601],
        (at) =>
          linkThreads([lead, sessionStart({ name: "child", says: `${sentBy("t-1")} ${task}`, at })]).starters.found
      ),
      [0, 1, 1, 0]
    )
  })

  it("does not follow a thread whose task a person quotes in a message of their own", () => {
    const lead = sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
    const openings = [`${task} Is that a good task?`, `I asked it this: ${task}`, `${sentBy("t-1")} You wrote: ${task}`]
    deepStrictEqual(
      A.map(openings, (says) => A.drop(linked(lead, sessionStart({ name: "own", says, at: 1 })), 1)),
      [[["own", [], [], []]], [["own", [], [], []]], [["own", [], [], ["StarterUnknown"]]]]
    )
  })

  it("is to sort when T3 Code did not mark messages yet, unless its starter is found", () => {
    const old = O.some(DateTime.makeUnsafe("2026-11-20T23:59:59Z"))
    const marked = O.some(DateTime.makeUnsafe("2026-11-21T00:00:00Z"))
    const own = {
      ...sessionStart({ name: "own" }),
      opening: O.some(Opening.make({ words: "Fix the menu", at: old, isInT3: true }))
    }
    const openings = [
      { at: old, isInT3: true },
      { at: O.none(), isInT3: true },
      { at: marked, isInT3: true },
      { at: old, isInT3: false }
    ]
    deepStrictEqual(
      A.map(
        openings,
        (one) =>
          linkThreads([{ ...own, opening: O.some(Opening.make({ words: "Fix the menu", ...one })) }]).starters.unknown
      ),
      [1, 1, 0, 0]
    )
    // A person can have sent the same few words.
    deepStrictEqual(
      A.map([task, "Fix the menu"], (words) => {
        const lead = { ...sessionStart({ name: "lead" }), told: [{ words, at: old }] }
        return linkThreads([lead, { ...own, opening: O.some(Opening.make({ words, at: old, isInT3: true })) }]).starters
      }),
      [
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 0, uncertain: 1 }
      ]
    )
  })

  it("does not follow the thread that gave a tool the same words where T3 Code would have marked them", () => {
    const lead = sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
    deepStrictEqual(
      A.map([true, false], (isInT3) =>
        A.drop(linked(lead, sessionStart({ name: "own", says: task, at: 1, isInT3 })), 1)
      ),
      [[["own", [], [], ["StarterUnknown"]]], [["own", [], [], ["StarterUnknown"]]]]
    )
  })

  it("follows a command that T3 Code did not mark only when no other thread began with it", () => {
    const says = `/check ${task}`
    const lead = sessionStart({ name: "lead", says: "Go", tells: [{ words: says, at: 0 }] })
    const alone = sessionStart({ name: "a", says, at: 3 })
    const later = sessionStart({ name: "b", says, at: 480 })
    const marked = sessionStart({ name: "c", says: `${sentBy("t-1")} ${says}`, at: 3 })
    // A copy is no other thread.
    const copy = sessionStart({ name: "d", says, at: 3, sameThreadAs: ["a"], hasSource: true })
    const more = sessionStart({ name: "e", says: `${says} Then tell me why.`, at: 3 })
    // Only in a message that T3 Code marks does it set a person's words apart.
    const apart = sessionStart({ name: "f", says: `${says} User message: and why?`, at: 3 })
    const starts = [[alone], [alone, later], [alone, marked], [alone, copy], [more], [apart]]
    deepStrictEqual(
      A.map(starts, (others) => linkThreads([lead, ...others]).starters),
      [
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 0, uncertain: 2 },
        { found: 0, unknown: 0, uncertain: 2 },
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 1, uncertain: 0 },
        { found: 0, unknown: 1, uncertain: 0 }
      ]
    )
  })

  it("follows a mark only when no other thread began with the message, except a person's beside a mark that names the sender", () => {
    const lead = sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
    const byTool = "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]"
    const pairOf = (mark: string) => [
      sessionStart({ name: "a", says: `${mark} ${task}`, at: 3 }),
      sessionStart({ name: "b", says: `${mark} ${task}`, at: 300 })
    ]
    // T3 Code would have marked the second, so a person sent it and no tool.
    const besidePerson = (mark: string) => [
      ...A.take(pairOf(mark), 1),
      sessionStart({ name: "own", says: task, at: 5 })
    ]
    const starts = [
      A.take(pairOf(byTool), 1),
      pairOf(byTool),
      pairOf(role),
      pairOf(sentBy("t-1")),
      besidePerson(sentBy("t-1")),
      besidePerson(byTool)
    ]
    deepStrictEqual(
      A.map(starts, (others) => linkThreads([lead, ...others]).starters),
      [
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 0, uncertain: 2 },
        { found: 0, unknown: 0, uncertain: 2 },
        // The name of the sender does not tell which of them the message started.
        { found: 0, unknown: 0, uncertain: 2 },
        { found: 1, unknown: 0, uncertain: 1 },
        // A mark that names no sender does not tell the two apart.
        { found: 0, unknown: 0, uncertain: 2 }
      ]
    )
  })

  it("does not follow a message that may have begun another thread too", () => {
    const byTool = "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]"
    // The first waited so long that only the message of the second thread is near enough.
    const first = sessionStart({ name: "first", says: "Go", tells: [{ words: task, at: 0 }] })
    const second = sessionStart({ name: "second", says: "Go on", tells: [{ words: task, at: 500 }] })
    const waited = sessionStart({ name: "waited", says: `${sentBy("t-1")} ${task}`, at: 700 })
    const next = sessionStart({ name: "next", says: `${sentBy("t-1")} What did you find?`, at: 90_000 })
    deepStrictEqual(
      A.map([byTool, role, sentBy("t-2")], (mark) =>
        A.drop(
          linked(first, second, waited, next, sessionStart({ name: "rival", says: `${mark} ${task}`, at: 503 })),
          2
        )
      ),
      A.map([byTool, role, sentBy("t-2")], () => [
        ["waited", [], [], ["StarterUnknown"]],
        ["next", [], [], ["StarterUnknown"]],
        ["rival", [], [], ["StarterUnknown"]]
      ])
    )
    // A thread of T3 Code was cleared between the two messages, so both have the same sender by name. The one that waited
    // belongs to the first session, and nothing shows it.
    deepStrictEqual(
      A.drop(
        linked(first, second, waited, sessionStart({ name: "twin", says: `${sentBy("t-1")} ${task}`, at: 503 })),
        2
      ),
      [
        ["waited", [], [], ["StarterUnknown"]],
        ["twin", [], [], ["StarterUnknown"]]
      ]
    )
    // One without a time may have begun with it too.
    const untimed = Opening.make({ words: `${byTool} ${task}`, at: O.none(), isInT3: true })
    deepStrictEqual(
      A.drop(linked(first, second, waited, next, { ...sessionStart({ name: "rival" }), opening: O.some(untimed) }), 2),
      [
        ["waited", [], [], ["StarterUnknown"]],
        ["next", [], [], ["StarterUnknown"]],
        ["rival", [], [], ["StarterUnknown"]]
      ]
    )
  })

  it("does not follow one that has no time, though only one thread gave its message", () => {
    const untimed = Opening.make({ words: `${sentBy("t-1")} ${task}`, at: O.none(), isInT3: true })
    deepStrictEqual(
      linkThreads([
        sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] }),
        { ...sessionStart({ name: "child" }), opening: O.some(untimed) }
      ]).starters,
      { found: 0, unknown: 0, uncertain: 1 }
    )
  })

  it("is to sort when another message under its name shows that the match is wrong, also one that is not followed", () => {
    const byTool = "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]"
    const tells = [
      { words: other, at: 0 },
      { words: task, at: 0 }
    ]
    const first = sessionStart({ name: "first", says: "Go", tells })
    const second = sessionStart({ name: "second", says: "Go on", tells: [{ words: task, at: 500 }] })
    const child = sessionStart({ name: "child", says: `${sentBy("t-1")} ${other}`, at: 1 })
    const rival = sessionStart({ name: "rival", says: `${byTool} ${task}`, at: 503 })
    const sentAt = (at: number) => sessionStart({ name: "waited", says: `${sentBy("t-1")} ${task}`, at })
    // Either can have sent the one that waited, and the name does not tell which.
    deepStrictEqual(A.drop(linked(first, second, child, sentAt(550), rival), 2), [
      ["child", [], ["first"], []],
      ["waited", [], [], ["StarterUnknown"]],
      ["rival", [], [], ["StarterUnknown"]]
    ])
    // Only the second can have, so one name would stand for both.
    deepStrictEqual(A.drop(linked(first, second, child, sentAt(700), rival), 2), [
      ["child", [], [], ["StarterUnknown"]],
      ["waited", [], [], ["StarterUnknown"]],
      ["rival", [], [], ["StarterUnknown"]]
    ])
    // The first would have two names.
    const renamed = sessionStart({ name: "renamed", says: `${sentBy("t-2")} ${task}`, at: 1 })
    const near = sessionStart({ name: "rival", says: `${byTool} ${task}`, at: 3 })
    deepStrictEqual(A.drop(linked(first, child, renamed, near), 1), [
      ["child", [], [], ["StarterUnknown"]],
      ["renamed", [], [], ["StarterUnknown"]],
      ["rival", [], [], ["StarterUnknown"]]
    ])
  })

  it("counts a name for a thread that one message gives it, also where another gives it to a second thread", () => {
    const page = "Read the page of the handbook on the menu"
    const tells = [
      { words: page, at: 0 },
      { words: other, at: 1000 },
      { words: task, at: 1000 }
    ]
    const first = sessionStart({ name: "first", says: "Go", tells })
    const second = sessionStart({ name: "second", says: "Go on", tells: [{ words: page, at: 1000 }] })
    // The second name fits the first thread by one message and the second thread by the other.
    const started = [
      sessionStart({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1001 }),
      sessionStart({ name: "b", says: `${sentBy("t-2")} ${other}`, at: 1001 }),
      sessionStart({ name: "c", says: `${sentBy("t-2")} ${page}`, at: 1001 })
    ]
    const byTool = "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]"
    const rival = sessionStart({ name: "rival", says: `${byTool} ${page}`, at: 1003 })
    deepStrictEqual(
      A.map([started, [...started, rival]], (others) => linkThreads([first, second, ...others]).starters),
      [
        { found: 0, unknown: 0, uncertain: 3 },
        { found: 0, unknown: 0, uncertain: 4 }
      ]
    )
  })

  it("looks for the whole message, and lets only the words that T3 Code sets apart as a person's follow it", () => {
    const page = "Read the page of the handbook on the menu, number 1"
    const lead = sessionStart({
      name: "lead",
      says: "Go",
      tells: [
        { words: "Run it", at: 0 },
        { words: page, at: 0 }
      ]
    })
    deepStrictEqual(
      A.map(
        ["Run it", "Run it again", "Run it User message: and again", `${page}2`, `${page} and the next`],
        (words) =>
          linkThreads([lead, sessionStart({ name: "child", says: `${sentBy("t-1")} ${words}`, at: 1 })]).starters.found
      ),
      [1, 0, 1, 0, 0]
    )
  })

  it("is to sort when several threads gave the same message, though T3 Code marked nothing", () => {
    const tells = [{ words: task, at: 0 }]
    deepStrictEqual(
      linked(
        sessionStart({ name: "one", says: "Go", tells }),
        sessionStart({ name: "two", says: "Go on", tells }),
        sessionStart({ name: "child", says: task, at: 1 })
      ),
      [
        ["one", [], [], []],
        ["two", [], [], []],
        ["child", [], [], ["StarterUnknown"]]
      ]
    )
  })

  it("finds nobody by a name, because it can stand for a new session of a thread that a person cleared", () => {
    // Both sessions are one thread of T3 Code. The second child waited too long for its words to match.
    const first = sessionStart({ name: "first", says: "Go", tells: [{ words: task, at: 0 }] })
    const second = sessionStart({ name: "second", says: "Now this", at: 1000, tells: [{ words: other, at: 1010 }] })
    deepStrictEqual(
      linked(
        first,
        second,
        sessionStart({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1 }),
        sessionStart({ name: "b", says: `${sentBy("t-1")} ${other}`, at: 2000 }),
        sessionStart({ name: "c", says: `${sentBy("t-1")} What did you find?`, at: 90_000 })
      ),
      [
        ["first", [], [], []],
        ["second", [], [], []],
        ["a", [], ["first"], []],
        ["b", [], [], ["StarterUnknown"]],
        ["c", [], [], ["StarterUnknown"]]
      ]
    )
  })

  it("does not tell by a name which of several threads gave the message", () => {
    const tells = [
      { words: task, at: 0 },
      { words: other, at: 0 }
    ]
    deepStrictEqual(
      A.drop(
        linked(
          sessionStart({ name: "lead", says: "Go", tells }),
          sessionStart({ name: "twin", says: "Go on", tells: A.take(tells, 1) }),
          sessionStart({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1 }),
          sessionStart({ name: "b", says: `${sentBy("t-1")} ${other}`, at: 1 })
        ),
        2
      ),
      [
        ["a", [], [], ["StarterUnknown"]],
        ["b", [], ["lead"], []]
      ]
    )
  })

  it("is to sort when another message under its name can have come from several threads, and not from this one", () => {
    const tells = [
      { words: task, at: 0 },
      { words: other, at: 590 }
    ]
    // The second child waited so long that only another thread, which gave a tool the same words later, is near enough.
    deepStrictEqual(
      A.drop(
        linked(
          sessionStart({ name: "lead", says: "Go", tells }),
          sessionStart({ name: "twin", says: "Go on", tells: A.take(tells, 1) }),
          sessionStart({ name: "else", says: "Now this", tells: [{ words: other, at: 700 }] }),
          sessionStart({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1 }),
          sessionStart({ name: "b", says: `${sentBy("t-1")} ${other}`, at: 1201 })
        ),
        3
      ),
      [
        ["a", [], [], ["StarterUnknown"]],
        ["b", [], [], ["StarterUnknown"]]
      ]
    )
  })

  it("follows none of the messages under a name that two threads would have to stand for", () => {
    deepStrictEqual(
      linkThreads([
        sessionStart({ name: "one", says: "Go", tells: [{ words: task, at: 0 }] }),
        sessionStart({ name: "two", says: "Go on", tells: [{ words: other, at: 0 }] }),
        sessionStart({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1 }),
        sessionStart({ name: "b", says: `${sentBy("t-1")} ${other}`, at: 1 }),
        sessionStart({ name: "c", says: `${sentBy("t-1")} What did you find?`, at: 90_000 })
      ]).starters,
      { found: 0, unknown: 1, uncertain: 2 }
    )
  })

  it("follows none of the messages under two names that one thread would have to have", () => {
    const tells = [
      { words: task, at: 0 },
      { words: other, at: 0 }
    ]
    deepStrictEqual(
      linkThreads([
        sessionStart({ name: "lead", says: "Go", tells }),
        sessionStart({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1 }),
        sessionStart({ name: "b", says: `${sentBy("t-2")} ${other}`, at: 1 })
      ]).starters,
      { found: 0, unknown: 0, uncertain: 2 }
    )
  })

  it("leaves a person's own thread alone, and one that quotes T3 Code's mark", () => {
    const openings = ["Fix the menu", `Why does it say ${sentBy("t-1")}`, "What is a Context handoff (short)?"]
    deepStrictEqual(
      A.map(openings, (says) => linked(sessionStart({ name: "own", says }))),
      A.map(openings, () => [["own", [], [], []]])
    )
    deepStrictEqual(linked(sessionStart({ name: "silent" })), [["silent", [], [], []]])
  })

  it("doubts a command inside T3 Code, which marks none, and finds the thread that gave it", () => {
    const written = `<command-message>check</command-message> <command-name>/check</command-name> <command-args>${task}</command-args>`
    const openings = [
      { says: written },
      { says: "$check all" },
      { says: "$5 is too much" },
      { says: written, isInT3: false }
    ]
    deepStrictEqual(
      A.map(openings, (one) => linkThreads([sessionStart({ name: "own", ...one })]).starters.unknown),
      [1, 1, 0, 0]
    )
    deepStrictEqual(
      linked(
        sessionStart({ name: "lead", says: "Go", tells: [{ words: `/check ${task}`, at: 0 }] }),
        sessionStart({ name: "child", says: written, at: 1 })
      ),
      [
        ["lead", [], [], []],
        ["child", [], ["lead"], []]
      ]
    )
  })

  it("leaves a starter that the session names, and a copy whose source shows how the thread began", () => {
    const says = `${sentBy("t-1")} ${task}`
    const { parts, starters } = linkThreads([
      sessionStart({ name: "named", says, startedBy: ["lead"] }),
      sessionStart({ name: "source", says: "Go" }),
      sessionStart({ name: "copy", says, sameThreadAs: ["source"], hasSource: true }),
      // Each is a copy of the other, so neither shows how the thread began.
      sessionStart({ name: "left", says, sameThreadAs: ["right"], hasSource: true }),
      sessionStart({ name: "right", says: "Go", sameThreadAs: ["left"], hasSource: true }),
      // Its source is there, and what it opens with is not.
      sessionStart({ name: "silent" }),
      sessionStart({ name: "heard", says, sameThreadAs: ["silent"], hasSource: true })
    ])
    deepStrictEqual(
      A.map(parts, ({ session: name, startedBy, signs }) => [name, startedBy, signs.doubts]),
      [
        ["named", ["lead"], []],
        ["source", [], []],
        ["copy", [], []],
        ["left", [], ["StarterUnknown"]],
        ["right", [], []],
        ["silent", [], []],
        ["heard", [], ["StarterUnknown"]]
      ]
    )
    deepStrictEqual(starters, { found: 0, unknown: 2, uncertain: 0 })
  })
})

describe("a thread that goes on from another one", () => {
  const lead = sessionStart({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
  const child = sessionStart({ name: "child", says: `${sentBy("t:1")} ${task}`, at: 1 })
  const handedOver = "Context handoff (summary): Provider context handoff. Thread: t:1. Covered app runs: 1-4."
  const moved = "Handoff succeeded. You're in the new worktree. If work remains, continue here."
  const recover = `Recover an omitted item with t3_thread_read({threadId:"t:1",view:"full"})`
  const side = "You are in a side chat beside the main thread. Answer the user's questions."
  const openings = [
    handedOver,
    `${thinking} ${handedOver}`,
    "Context handoff (full history): From thread t:1, runs 1-4. Recover history with the tool.",
    `Context handoff (summary, tail). 2 handoff records; detailed coverage references omitted. ${recover}`,
    `${side} Use t3_thread_read on thread t:1 to see the main thread's live state. ${sentBy("t:2")} What is it doing?`
  ]

  it("is half of a thread and joined to none, though a session was started under the same name", () => {
    const names = [...openings, `${sentBy("t:1")} ${moved}`]
    deepStrictEqual(
      A.map(names, (says) => A.drop(linked(lead, child, sessionStart({ name: "later", says, at: 500 })), 1)),
      A.map(names, () => [
        ["child", [], ["lead"], []],
        ["later", [], [], ["HalfMissing"]]
      ])
    )
  })

  it("follows the thread that sent a message with a hand-over in it", () => {
    const sender = sessionStart({ name: "lead", says: "Go", tells: [{ words: handedOver, at: 0 }] })
    deepStrictEqual(
      A.drop(linked(sender, sessionStart({ name: "child", says: `${sentBy("t:9")} ${handedOver}`, at: 1 })), 1),
      [["child", [], ["lead"], []]]
    )
  })

  it("is half of a thread when nothing else is there", () => {
    deepStrictEqual(
      linked(sessionStart({ name: "later", says: handedOver }), sessionStart({ name: "moved", says: moved })),
      [
        ["later", [], [], ["HalfMissing"]],
        ["moved", [], [], ["HalfMissing"]]
      ]
    )
  })

  it("leaves a move alone when its source is known, and still doubts a hand-over", () => {
    const later = (says: string) => sessionStart({ name: "later", says, sameThreadAs: ["lead"], hasSource: true })
    deepStrictEqual(
      A.map([moved, handedOver], (says) => A.drop(linked(lead, later(says)), 1)),
      [[["later", ["lead"], [], []]], [["later", ["lead"], [], ["HalfMissing"]]]]
    )
  })

  it("is to sort when a name would stand for two parts of one thread, which nothing joins", () => {
    deepStrictEqual(
      linked(
        lead,
        child,
        sessionStart({ name: "later", says: handedOver, at: 500, tells: [{ words: other, at: 600 }] }),
        sessionStart({ name: "last", says: `${sentBy("t:1")} ${other}`, at: 601 })
      ),
      [
        ["lead", [], [], []],
        ["child", [], [], ["StarterUnknown"]],
        ["later", [], [], ["HalfMissing"]],
        ["last", [], [], ["StarterUnknown"]]
      ]
    )
  })

  it("is to sort when two names would stand for one session, though that one goes on under one of them", () => {
    // The first waited so long that only what the later part gave a tool is near enough.
    const tells = [
      { words: task, at: 500 },
      { words: other, at: 600 }
    ]
    const says = "Context handoff (summary): Provider context handoff. Thread: t:2. Covered app runs: 1-4."
    const part = sessionStart({ name: "part", says, at: 100, tells })
    const waited = sessionStart({ name: "waited", says: `${sentBy("t:1")} ${task}`, at: 700 })
    const own = sessionStart({ name: "own", says: `${sentBy("t:2")} ${other}`, at: 601 })
    deepStrictEqual(A.drop(linked(lead, part, waited, own), 1), [
      ["part", [], [], ["HalfMissing"]],
      ["waited", [], [], ["StarterUnknown"]],
      ["own", [], [], ["StarterUnknown"]]
    ])
  })

  it("does not count a message that two threads may have sent against the name of either", () => {
    const page = "Read the page of the handbook on the menu"
    const tells = [
      { words: other, at: 2000 },
      { words: page, at: 3000 }
    ]
    const two = sessionStart({ name: "two", says: "Go on", tells })
    const later = sessionStart({ name: "later", says: handedOver, at: 2050, tells: [{ words: other, at: 2100 }] })
    const last = sessionStart({ name: "last", says: `${sentBy("t:1")} ${other}`, at: 2101 })
    const own = sessionStart({ name: "own", says: `${sentBy("t:2")} ${page}`, at: 3001 })
    deepStrictEqual(A.drop(linked(two, later, last, own), 1), [
      ["later", [], [], ["HalfMissing"]],
      ["last", [], [], ["StarterUnknown"]],
      ["own", [], ["two"], []]
    ])
  })

  it("does not count two parts of a thread that a line joins as two threads for one name", () => {
    deepStrictEqual(
      A.drop(
        linked(
          lead,
          sessionStart({
            name: "later",
            says: handedOver,
            at: 500,
            sameThreadAs: ["lead"],
            hasSource: true,
            tells: [{ words: other, at: 600 }]
          }),
          child,
          sessionStart({ name: "second", says: `${sentBy("t:1")} ${other}`, at: 601 })
        ),
        2
      ),
      [
        ["child", [], ["lead"], []],
        ["second", [], ["lead"], []]
      ]
    )
  })
})
