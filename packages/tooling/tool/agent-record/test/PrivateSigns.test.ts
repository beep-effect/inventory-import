/**
 * When a line of the list settles what a private session left uncertain. Every session and hash here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Str from "effect/String"

import { Sha256 } from "@beep/agent-record-model/Common"
import { Doubt } from "@beep/agent-record-model/Placement"

import { PrivatePlace } from "../src/Learnt.schema.ts"
import { privateSignsOf } from "../src/PrivateSigns.rules.ts"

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
          size: 9,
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
