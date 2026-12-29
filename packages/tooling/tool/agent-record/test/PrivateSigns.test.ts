/**
 * When a line of the list settles what a private session left uncertain. Every session and hash here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Sha256 } from "@beep/agent-record-model/Common"
import { Doubt } from "@beep/agent-record-model/Placement"

import { LearntFile, PrivatePlace, PrivateSign } from "../src/Learnt.schema.ts"
import type { PrivateNow } from "../src/PrivateSigns.rules.ts"
import { leftOutStill, privateSignsOf } from "../src/PrivateSigns.rules.ts"

const [session, place, line] = [
  Sha256.make(Str.repeat(64)("a")),
  Sha256.make(Str.repeat(64)("b")),
  Sha256.make(Str.repeat(64)("c"))
]
const doubted = PrivatePlace.make({
  mark: place,
  listed: [],
  depth: 3,
  settled: [],
  doubt: Doubt.Enum.FolderGone
})

/** The lines that have settled the place of a private session after a run with one line on it. */
const settledBy = ({ isRead, depth }: { readonly isRead: boolean; readonly depth: number }) =>
  A.flatMap(
    privateSignsOf({
      now: [
        {
          session: "copy",
          mark: session,
          isLeftOut: true,
          hasRun: true,
          leavesOut: [],
          filesBefore: [],
          files: [LearntFile.make({ name: Str.repeat(64)("d"), sizes: [ByteSize.bytes(9)] })],
          isRead,
          clients: [],
          doubts: [],
          places: [doubted],
          listed: [{ mark: place, depth: 0, lines: [{ line, depth }] }]
        }
      ],
      links: [["copy", "s1"]],
      learnt: [],
      isSameJudge: true
    }),
    ({ places }) => A.map(places, ({ settled }) => settled)
  )

const [source, laterSource, transcript, agentFile] = [
  Sha256.make(Str.repeat(64)("e")),
  Sha256.make(Str.repeat(64)("f")),
  Sha256.make(Str.repeat(64)("1")),
  Sha256.make(Str.repeat(64)("2"))
]
const [ofTranscript, ofAgent] = [
  LearntFile.make({ name: transcript, sizes: [ByteSize.bytes(9)] }),
  LearntFile.make({ name: agentFile, sizes: [ByteSize.bytes(9)] })
]

/** What an earlier run learnt of a session in which a private model ran, and which goes on from another one. */
const learntOnce = PrivateSign.make({
  mark: session,
  files: [ofTranscript],
  hasRun: true,
  leavesOut: [source],
  thread: [],
  clients: [],
  doubts: [],
  places: []
})

/** The same session as a later run finds it, ordinary and read whole unless something else is said. */
const later = (other: Partial<PrivateNow>): PrivateNow => ({
  session: "p",
  mark: session,
  isLeftOut: false,
  hasRun: false,
  leavesOut: [],
  files: [ofTranscript],
  filesBefore: [],
  isRead: true,
  clients: [],
  doubts: [],
  places: [],
  listed: [],
  ...other
})

/** What is known after that later run. */
const knownAfter = (other: Partial<PrivateNow>) =>
  A.map(
    privateSignsOf({ now: [later(other)], links: [], learnt: [learntOnce], isSameJudge: true }),
    ({ hasRun, leavesOut, files }) => ({ hasRun, leavesOut, files: A.map(files, ({ name }) => name) })
  )

describe("a session that was left out once", () => {
  it("leaves out the others it named until it is ordinary and read whole", () => {
    deepStrictEqual(
      A.map(
        [
          later({ isLeftOut: true, leavesOut: [laterSource] }),
          later({ isRead: false }),
          later({ files: [ofAgent] }),
          later({})
        ],
        (one) => A.flatMap(knownAfter(one), ({ hasRun, leavesOut }) => [`${hasRun}`, ...leavesOut])
      ),
      [["true", laterSource, source], ["false", source], ["false", source], ["false"]]
    )
  })

  it("keeps every transcript that a run read before it was left out", () => {
    deepStrictEqual(
      A.map(knownAfter({ isLeftOut: true, filesBefore: [ofAgent] }), ({ files }) =>
        A.some(files, (name) => name === agentFile)
      ),
      [true]
    )
  })

  it("leaves out the others it named once its transcript is gone, also where no private model ran in it", () => {
    const now = [
      { session: "p", mark: session, files: [], isRead: true },
      { session: "s", mark: source, files: [ofAgent], isRead: true }
    ]
    const stillOut = (hasRun: boolean) =>
      leftOutStill({ now, learnt: [PrivateSign.make(Struct.assign(learntOnce, { hasRun }))] })
    deepStrictEqual([stillOut(true), stillOut(false)], [["p", "s"], ["s"]])
  })

  it("leaves out the others it named while its transcript is there and cannot be read", () => {
    const stillOut = (isRead: boolean) =>
      leftOutStill({
        now: [
          { session: "p", mark: session, files: [ofTranscript], isRead },
          { session: "s", mark: source, files: [ofAgent], isRead: true }
        ],
        learnt: [learntOnce]
      })
    deepStrictEqual([stillOut(false), stillOut(true)], [["p", "s"], []])
  })
})

describe("a doubt that a private session left on a place", () => {
  it("is settled by a line that is deep enough, only while all of the session can be read", () => {
    deepStrictEqual(
      [
        settledBy({ isRead: true, depth: 3 }),
        settledBy({ isRead: true, depth: 2 }),
        settledBy({ isRead: false, depth: 3 })
      ],
      [[[line]], [[]], [[]]]
    )
  })
})
