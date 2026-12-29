/**
 * How the lines of several copies of one thread are told apart, and what counts of those that cannot be. Every session
 * and folder here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { MineOwner, PrivateOwner } from "@beep/agent-record-model/Owner"

import { LearntSession } from "../src/Learnt.schema.ts"
import type { NamedLine } from "../src/LinesOnce.rules.ts"
import { countedOnce, inOneFile, readingsOf } from "../src/LinesOnce.rules.ts"
import type { PathOwners } from "../src/ThreadSigns.rules.ts"
import { linesRan } from "../src/ThreadSigns.rules.ts"

/** Lines of a session that ran in one folder, by the identifiers they have. */
const linesOf = ({
  session,
  folder = "/w/home",
  ids
}: {
  readonly session: string
  readonly folder?: string
  readonly ids: string
}) =>
  A.map(Str.split(" ")(ids), (named): NamedLine => {
    const [id, source = ""] = Str.split("<")(named)
    return {
      file: `${session}.jsonl`,
      session,
      folder,
      id: O.liftPredicate(id, (one) => one !== "-"),
      copyOf: O.liftPredicate(source, Str.isNonEmpty)
    }
  })

/** Each reading in words: how many lines of which session ran where. */
const said = (lines: ReadonlyArray<NamedLine>): ReadonlyArray<string> =>
  A.map(readingsOf(lines), (reading) =>
    A.join(
      A.map(reading, (one) => `${one.session} ${one.lines} in ${one.folder}`),
      ", "
    )
  )

describe("the different lines of a thread", () => {
  it("are read as one where a copy keeps the identifiers of its source", () => {
    const lines = [...linesOf({ session: "p", ids: "a b" }), ...linesOf({ session: "f", ids: "a b c" })]
    deepStrictEqual(said(lines), ["f 3 in /w/home"])
  })

  it("are read as one where a copy, and a copy of it, name the lines they were made from", () => {
    const lines = [
      ...linesOf({ session: "p", ids: "a b" }),
      ...linesOf({ session: "f", ids: "c<a d<b e" }),
      ...linesOf({ session: "g", ids: "h<c i<d j<e k" })
    ]
    deepStrictEqual(said(lines), ["g 4 in /w/home"])
  })

  it("are the longest session's, and what it lacks is a reading of its own", () => {
    const lines = [...linesOf({ session: "p", ids: "a b c" }), ...linesOf({ session: "f", ids: "a d e f" })]
    deepStrictEqual(said(lines), ["f 4 in /w/home", "p 2 in /w/home"])
  })

  it("are the same whatever order the files were found in, also where two are equally long", () => {
    const a = [...linesOf({ session: "a", ids: "x" }), ...linesOf({ session: "a", folder: "/w/away", ids: "z" })]
    const b = linesOf({ session: "b", ids: "x y" })
    const c = linesOf({ session: "c", ids: "y" })
    const d = linesOf({ session: "d", folder: "/w/away", ids: "- -" })
    const counts = A.map(
      [
        [a, b, c, d],
        [a, c, b, d],
        [b, a, d, c],
        [b, d, c, a],
        [c, d, a, b],
        [d, c, b, a]
      ],
      (files) =>
        A.sort(
          A.map(
            countedOnce(readingsOf(A.flatten(files))),
            ({ session, folder, lines, maybe }) => `${session} ${folder} ${lines} ${maybe}`
          ),
          Str.Order
        )
    )
    const [first = []] = counts
    deepStrictEqual(
      counts,
      A.map(counts, () => first)
    )
    deepStrictEqual(first, ["a /w/away 1 0", "a /w/home 1 0", "b /w/home 0 1", "d /w/away 0 2"])
  })

  it("count once in a file that holds them twice, in the order of the folders", () => {
    const lines = [
      ...linesOf({ session: "p", folder: "/w/away", ids: "- a" }),
      ...linesOf({ session: "p", ids: "b c<b b -" }),
      ...linesOf({ session: "p", folder: "/w/away", ids: "a - b" })
    ]
    deepStrictEqual(inOneFile(lines), [
      { folder: "/w/away", lines: 4 },
      { folder: "/w/home", lines: 2 }
    ])
  })

  it("are a reading of their own where a session shares none with the others", () => {
    const lines = [...linesOf({ session: "p", ids: "a b" }), ...linesOf({ session: "f", ids: "c d" })]
    deepStrictEqual(said(lines), ["p 2 in /w/home", "f 2 in /w/home"])
  })

  it("are read apart where another copy ran the same line in another folder", () => {
    const lines = [...linesOf({ session: "p", ids: "a b" }), ...linesOf({ session: "f", folder: "/w/away", ids: "a" })]
    deepStrictEqual(said(lines), ["p 2 in /w/home", "f 1 in /w/away"])
  })

  it("are read apart, file by file, where they have no identifier", () => {
    const lines = [...linesOf({ session: "p", ids: "- -" }), ...linesOf({ session: "f", ids: "-" })]
    deepStrictEqual(said(lines), ["p 2 in /w/home", "f 1 in /w/home"])
  })
})

describe("the lines that may be the same", () => {
  const home = { session: "p", folder: "/w/home", lines: 3 }
  const away = { session: "f", folder: "/w/away", lines: 2 }
  const nobodys: PathOwners = {
    owners: [],
    unread: [],
    once: [],
    behind: [],
    gone: O.none(),
    repositories: [],
    ends: [],
    within: [],
    nameless: [],
    remotes: [],
    isPlain: false,
    isInStanding: false
  }
  const look = (at: string): PathOwners =>
    at === "/w/away" ? nobodys : { ...nobodys, owners: [at === "/w/home" ? MineOwner.make({}) : PrivateOwner.make({})] }

  it("are all but those of the longest reading, whatever their order", () => {
    const counted = [
      { ...home, maybe: 0 },
      { ...away, lines: 0, maybe: 2 }
    ]
    deepStrictEqual([countedOnce([[home], [away]]), countedOnce([[away], [home]])], [counted, counted])
  })

  it("count against the person alone, and as private", () => {
    const { ran } = linesRan(look)(
      A.map(["/w/home", "/w/away", "/w/hidden"], (folder) => ({ session: "p", folder, lines: 1, maybe: 4 }))
    ).held
    deepStrictEqual([ran.mine, ran.elsewhere, ran.listedPrivate], [1, 5, 5])
  })
})

describe("what an earlier run read of a transcript", () => {
  const reading = (lines: number) => ({ name: "p.jsonl", ran: [{ folder: "/w/home", lines }] })

  it("is let go once the transcript holds as many lines there, and kept while it holds fewer", () => {
    const before = { read: [reading(3)] }
    deepStrictEqual(
      A.map([[reading(3)], [reading(4)], [reading(2)], []], (now) =>
        LearntSession.notHeld({ now, isReplaced: false })(before)
      ),
      [[], [], before.read, before.read]
    )
  })

  it("is kept under a name of its own where another file took the transcript's place", () => {
    const kept = LearntSession.notHeld({ now: [reading(4)], isReplaced: true })({ read: [reading(3)] })
    const later = LearntSession.notHeld({ now: [reading(9)], isReplaced: false })({ read: kept })
    const old = [{ name: "replaced p.jsonl", ran: [{ folder: "/w/home", lines: 3 }] }]
    deepStrictEqual([kept, later], [old, old])
  })
})
