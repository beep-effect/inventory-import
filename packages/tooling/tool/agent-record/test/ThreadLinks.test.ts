/**
 * Which thread started another, or goes on in it, where no line of a session names it. Every session, message and T3
 * thread here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { OwnerSigns } from "@beep/agent-record-model/Placement"

import type { SessionStart } from "../src/ThreadLinks.rules.ts"
import { linkThreads } from "../src/ThreadLinks.rules.ts"
import { ThreadPart } from "../src/Threads.rules.ts"

const start = DateTime.makeUnsafe("2031-01-01T00:00:00Z")
const after = (seconds: number) => start.pipe(DateTime.add({ seconds }), DateTime.toUtc)

/** One invented session: what it opens with, in T3 Code unless said otherwise, and what it gave a tool for others. */
const session = ({
  name,
  says,
  at = 0,
  isInT3 = true,
  tells = [],
  hasSource = false,
  ...links
}: Partial<Pick<ThreadPart, "sameThreadAs" | "startedBy">> & {
  readonly name: string
  readonly says?: string
  readonly at?: number
  readonly isInT3?: boolean
  readonly tells?: ReadonlyArray<{ readonly words: string; readonly at: number }>
  readonly hasSource?: boolean
}): SessionStart => ({
  part: ThreadPart.make({
    session: name,
    sameThreadAs: [],
    startedBy: [],
    signs: OwnerSigns.make({}),
    size: ByteSize.bytes(100),
    changedAt: start,
    ...links
  }),
  opening: O.map(O.fromUndefinedOr(says), (words) => ({ words, at: O.some(after(at)), isInT3 })),
  told: A.map(tells, (one) => ({ words: one.words, at: O.some(after(one.at)) })),
  hasSource
})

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
            session({ name: "lead", says: "Go", tells: [{ words: task, at: 100 }] }),
            session({ name: "child", says, at: 103 })
          ]).starters
      ),
      A.map(openings, () => ({ found: 1, unknown: 0, uncertain: 0 }))
    )
    deepStrictEqual(
      linked(
        session({ name: "lead", says: "Go", tells: [{ words: task, at: 100 }] }),
        session({ name: "child", says: `${sentBy("t-1")} ${task}`, at: 103 })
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
        [session({ name: "early", says: "Go", tells: [{ words: task, at: 0 }] })],
        [session({ name: "later", says: "Go", tells: [{ words: task, at: 1010 }] })],
        [session({ name: "other", says: "Go", tells: [{ words: `${task} Twice.`, at: 1000 }] })]
      ],
      (others) => linkThreads([...others, session({ name: "child", says, at: 1000 })]).starters
    )
    deepStrictEqual(
      counts,
      A.map(counts, () => unknown)
    )
    deepStrictEqual(linked(session({ name: "self", says, at: 1, tells: [{ words: task, at: 0 }] })), [
      ["self", [], [], ["StarterUnknown"]]
    ])
  })

  it("takes a message from five seconds before to ten minutes after a tool was given it", () => {
    const lead = session({ name: "lead", says: "Go", tells: [{ words: task, at: 1000 }] })
    deepStrictEqual(
      A.map(
        [994, 995, 1600, 1601],
        (at) => linkThreads([lead, session({ name: "child", says: `${sentBy("t-1")} ${task}`, at })]).starters.found
      ),
      [0, 1, 1, 0]
    )
  })

  it("does not follow a thread whose task a person quotes in a message of their own", () => {
    const lead = session({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
    const openings = [`${task} Is that a good task?`, `I asked it this: ${task}`, `${sentBy("t-1")} You wrote: ${task}`]
    deepStrictEqual(
      A.map(openings, (says) => A.drop(linked(lead, session({ name: "own", says, at: 1 })), 1)),
      [[["own", [], [], []]], [["own", [], [], []]], [["own", [], [], ["StarterUnknown"]]]]
    )
  })

  it("is to sort when T3 Code did not mark messages yet, unless its starter is found", () => {
    const old = O.some(DateTime.makeUnsafe("2026-11-20T23:59:59Z"))
    const marked = O.some(DateTime.makeUnsafe("2026-11-21T00:00:00Z"))
    const own = { ...session({ name: "own" }), opening: O.some({ words: "Fix the menu", at: old, isInT3: true }) }
    const openings = [
      { at: old, isInT3: true },
      { at: O.none(), isInT3: true },
      { at: marked, isInT3: true },
      { at: old, isInT3: false }
    ]
    deepStrictEqual(
      A.map(
        openings,
        (one) => linkThreads([{ ...own, opening: O.some({ words: "Fix the menu", ...one }) }]).starters.unknown
      ),
      [1, 1, 0, 0]
    )
    // A person can have sent the same few words.
    deepStrictEqual(
      A.map([task, "Fix the menu"], (words) => {
        const lead = { ...session({ name: "lead" }), told: [{ words, at: old }] }
        return linkThreads([lead, { ...own, opening: O.some({ words, at: old, isInT3: true }) }]).starters
      }),
      [
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 0, uncertain: 1 }
      ]
    )
  })

  it("does not follow the thread that gave a tool the same words where T3 Code would have marked them", () => {
    const lead = session({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
    deepStrictEqual(
      A.map([true, false], (isInT3) => A.drop(linked(lead, session({ name: "own", says: task, at: 1, isInT3 })), 1)),
      [[["own", [], [], ["StarterUnknown"]]], [["own", [], [], ["StarterUnknown"]]]]
    )
  })

  it("follows a command that T3 Code did not mark only when no other thread began with it", () => {
    const says = `/check ${task}`
    const lead = session({ name: "lead", says: "Go", tells: [{ words: says, at: 0 }] })
    const alone = session({ name: "a", says, at: 3 })
    const later = session({ name: "b", says, at: 480 })
    const marked = session({ name: "c", says: `${sentBy("t-1")} ${says}`, at: 3 })
    // A copy is no other thread.
    const copy = session({ name: "d", says, at: 3, sameThreadAs: ["a"], hasSource: true })
    const more = session({ name: "e", says: `${says} Then tell me why.`, at: 3 })
    const starts = [[alone], [alone, later], [alone, marked], [alone, copy], [more]]
    deepStrictEqual(
      A.map(starts, (others) => linkThreads([lead, ...others]).starters),
      [
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 0, uncertain: 2 },
        { found: 1, unknown: 0, uncertain: 1 },
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 1, uncertain: 0 }
      ]
    )
  })

  it("follows a mark that names no thread only when no other thread began with the message", () => {
    const lead = session({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
    const byTool = "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]"
    const pairOf = (mark: string) => [
      session({ name: "a", says: `${mark} ${task}`, at: 3 }),
      session({ name: "b", says: `${mark} ${task}`, at: 300 })
    ]
    const starts = [A.take(pairOf(byTool), 1), pairOf(byTool), pairOf(role), pairOf(sentBy("t-1"))]
    deepStrictEqual(
      A.map(starts, (others) => linkThreads([lead, ...others]).starters),
      [
        { found: 1, unknown: 0, uncertain: 0 },
        { found: 0, unknown: 0, uncertain: 2 },
        { found: 0, unknown: 0, uncertain: 2 },
        { found: 2, unknown: 0, uncertain: 0 }
      ]
    )
  })

  it("looks for the whole message, and lets only the words that T3 Code sets apart as a person's follow it", () => {
    const page = "Read the page of the handbook on the menu, number 1"
    const lead = session({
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
          linkThreads([lead, session({ name: "child", says: `${sentBy("t-1")} ${words}`, at: 1 })]).starters.found
      ),
      [1, 0, 1, 0, 0]
    )
  })

  it("is to sort when several threads gave the same message, though T3 Code marked nothing", () => {
    const tells = [{ words: task, at: 0 }]
    deepStrictEqual(
      linked(
        session({ name: "one", says: "Go", tells }),
        session({ name: "two", says: "Go on", tells }),
        session({ name: "child", says: task, at: 1 })
      ),
      [
        ["one", [], [], []],
        ["two", [], [], []],
        ["child", [], [], ["StarterUnknown"]]
      ]
    )
  })

  it("learns which thread a name of T3 Code stands for from the messages that are found", () => {
    const tells = [
      { words: task, at: 0 },
      { words: other, at: 0 }
    ]
    const child = `${sentBy("t-1")} `
    deepStrictEqual(
      linked(
        session({ name: "lead", says: "Go", tells }),
        session({ name: "twin", says: "Go on", tells: A.take(tells, 1) }),
        // Two could have sent the first, and only one of them sent the second as well.
        session({ name: "a", says: `${child}${task}`, at: 1 }),
        session({ name: "b", says: `${child}${other}`, at: 1 }),
        session({ name: "c", says: `${child}What did you find?`, at: 90_000 }),
        session({ name: "d", says: `${sentBy("t-2")} What did you find?`, at: 90_000 })
      ),
      [
        ["lead", [], [], []],
        ["twin", [], [], []],
        ["a", [], ["lead"], []],
        ["b", [], ["lead"], []],
        ["c", [], ["lead"], []],
        ["d", [], [], ["StarterUnknown"]]
      ]
    )
  })

  it("follows none of the messages under a name that two threads would have to stand for", () => {
    deepStrictEqual(
      linkThreads([
        session({ name: "one", says: "Go", tells: [{ words: task, at: 0 }] }),
        session({ name: "two", says: "Go on", tells: [{ words: other, at: 0 }] }),
        session({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1 }),
        session({ name: "b", says: `${sentBy("t-1")} ${other}`, at: 1 }),
        session({ name: "c", says: `${sentBy("t-1")} What did you find?`, at: 90_000 })
      ]).starters,
      { found: 0, unknown: 0, uncertain: 3 }
    )
  })

  it("follows none of the messages under two names that one thread would have to have", () => {
    const tells = [
      { words: task, at: 0 },
      { words: other, at: 0 }
    ]
    deepStrictEqual(
      linkThreads([
        session({ name: "lead", says: "Go", tells }),
        session({ name: "a", says: `${sentBy("t-1")} ${task}`, at: 1 }),
        session({ name: "b", says: `${sentBy("t-2")} ${other}`, at: 1 })
      ]).starters,
      { found: 0, unknown: 0, uncertain: 2 }
    )
  })

  it("leaves a person's own thread alone, and one that quotes T3 Code's mark", () => {
    const openings = ["Fix the menu", `Why does it say ${sentBy("t-1")}`, "What is a Context handoff (short)?"]
    deepStrictEqual(
      A.map(openings, (says) => linked(session({ name: "own", says }))),
      A.map(openings, () => [["own", [], [], []]])
    )
    deepStrictEqual(linked(session({ name: "silent" })), [["silent", [], [], []]])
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
      A.map(openings, (one) => linkThreads([session({ name: "own", ...one })]).starters.unknown),
      [1, 1, 0, 0]
    )
    deepStrictEqual(
      linked(
        session({ name: "lead", says: "Go", tells: [{ words: `/check ${task}`, at: 0 }] }),
        session({ name: "child", says: written, at: 1 })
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
      session({ name: "named", says, startedBy: ["lead"] }),
      session({ name: "source", says: "Go" }),
      session({ name: "copy", says, sameThreadAs: ["source"], hasSource: true }),
      // Each is a copy of the other, so neither shows how the thread began.
      session({ name: "left", says, sameThreadAs: ["right"], hasSource: true }),
      session({ name: "right", says: "Go", sameThreadAs: ["left"], hasSource: true }),
      // Its source is there, and what it opens with is not.
      session({ name: "silent" }),
      session({ name: "heard", says, sameThreadAs: ["silent"], hasSource: true })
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

describe("which thread another one goes on from", () => {
  const lead = session({ name: "lead", says: "Go", tells: [{ words: task, at: 0 }] })
  const child = session({ name: "child", says: `${sentBy("t:1")} ${task}`, at: 1 })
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

  it("joins a hand-over to the thread that T3 Code's name stands for, and doubts what stands between them", () => {
    deepStrictEqual(
      A.map(openings, (says) => A.drop(linked(lead, child, session({ name: "later", says, at: 500 })), 2)),
      A.map(openings, () => [["later", ["lead"], [], ["HalfMissing"]]])
    )
  })

  it("joins a thread that moved to another folder, and doubts nothing", () => {
    deepStrictEqual(
      A.drop(linked(lead, child, session({ name: "later", says: `${sentBy("t:1")} ${moved}`, at: 500 })), 2),
      [["later", ["lead"], [], []]]
    )
  })

  it("follows the thread that sent a message with a hand-over in it", () => {
    const sender = session({ name: "lead", says: "Go", tells: [{ words: handedOver, at: 0 }] })
    deepStrictEqual(
      A.drop(linked(sender, session({ name: "child", says: `${sentBy("t:9")} ${handedOver}`, at: 1 })), 1),
      [["child", [], ["lead"], []]]
    )
  })

  it("is half of a thread when nobody knows the name", () => {
    deepStrictEqual(linked(session({ name: "later", says: handedOver }), session({ name: "moved", says: moved })), [
      ["later", [], [], ["HalfMissing"]],
      ["moved", [], [], ["HalfMissing"]]
    ])
  })

  it("leaves a move alone when its source is known, and still doubts a hand-over", () => {
    const later = (says: string) => session({ name: "later", says, sameThreadAs: ["lead"], hasSource: true })
    deepStrictEqual(
      A.map([moved, handedOver], (says) => A.drop(linked(lead, later(says)), 1)),
      [[["later", ["lead"], [], []]], [["later", ["lead"], [], ["HalfMissing"]]]]
    )
  })

  it("does not take the later part of a thread for the one that the name stood for first", () => {
    deepStrictEqual(
      linked(
        lead,
        child,
        session({ name: "later", says: handedOver, at: 500, tells: [{ words: other, at: 600 }] }),
        session({ name: "last", says: `${sentBy("t:1")} ${other}`, at: 601 })
      ),
      [
        ["lead", [], [], []],
        ["child", [], ["lead"], []],
        ["later", ["lead"], [], ["HalfMissing"]],
        ["last", [], ["later"], []]
      ]
    )
  })

  it("still learns a name from a thread that a later part of it is already joined to", () => {
    deepStrictEqual(
      A.drop(
        linked(
          lead,
          session({ name: "later", says: handedOver, at: 500, sameThreadAs: ["lead"], hasSource: true }),
          child,
          session({ name: "second", says: `${sentBy("t:1")} What did you find?`, at: 90_000 })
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
