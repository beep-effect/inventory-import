/**
 * The CLI's git records of schema-and-unions step 7: grep hits, merges of pull requests, merges with two parents,
 * commits with their subjects and a remote's refs, each read from git's text as the hand code it replaces read it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import {
  CommitSubject,
  CommitSubjects,
  GrepHit,
  GrepHits,
  MergeLines,
  MergeOfTwo,
  PullMerge,
  PullMerges,
  RemoteRef,
  RemoteRefs,
  readGrepHits
} from "../src/GitAnswer.schema.ts"

describe("git grep -n", () => {
  it.effect(
    "reads each hit's file and line, drops a line that is no hit, and writes the start of each line back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(GrepHits)
      yield* asserts
        .decoding()
        .succeedEffect("docs/a.md:12:<<<<<<< ours\nno hit here\nsrc/b:c.ts:3:x\n", [
          GrepHit.make({ file: "docs/a.md", line: 12 }),
          GrepHit.make({ file: "src/b:c.ts", line: 3 })
        ])
      yield* asserts.decoding().succeedEffect("", [])
      yield* asserts.encoding().succeedEffect([GrepHit.make({ file: "a.ts", line: 1 })], "a.ts:1:\n")
      const read = yield* readGrepHits("a.ts:4:x\n")
      expect(read).toEqual([GrepHit.make({ file: "a.ts", line: 4 })])
    })
  )
})

describe("main's first-parent log", () => {
  it.effect(
    "reads the merges of pull requests with their number, and drops every other line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(PullMerges)
      yield* asserts
        .decoding()
        .succeedEffect(
          "m1 p1 h1 Merge pull request #603 from kriegcloud/x\nc2 p2 chore: release v1\nm3 p3 h3 Merge pull request #7 from y\n",
          [
            PullMerge.make({ commit: "m1", onto: "p1", head: "h1", pull: 603 }),
            PullMerge.make({ commit: "m3", onto: "p3", head: "h3", pull: 7 })
          ]
        )
      yield* asserts
        .encoding()
        .succeedEffect(
          [PullMerge.make({ commit: "m", onto: "o", head: "h", pull: 1 })],
          "m o h Merge pull request #1 \n"
        )
    })
  )
})

describe("a log of merges", () => {
  it.effect(
    "reads the commit, the day and the first two parents, and drops a line without two parents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(MergeLines)
      yield* asserts
        .decoding()
        .succeedEffect("m1\t2026-12-01\tp1 p2\nc2\t2026-12-01\tp3\nm3\t2026-11-30\tp4 p5 p6\n", [
          MergeOfTwo.make({ commit: "m1", day: "2026-12-01", first: "p1", second: "p2" }),
          MergeOfTwo.make({ commit: "m3", day: "2026-11-30", first: "p4", second: "p5" })
        ])
      yield* asserts
        .encoding()
        .succeedEffect([MergeOfTwo.make({ commit: "m", day: "d", first: "a", second: "b" })], "m\td\ta b\n")
    })
  )
})

describe("a log of commits and subjects", () => {
  it.effect(
    "splits each line at its first tab, a line with none a commit with no subject",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(CommitSubjects)
      yield* asserts
        .decoding()
        .succeedEffect("c1\tfix: a\tb\nc2\n", [
          CommitSubject.make({ commit: "c1", subject: "fix: a\tb" }),
          CommitSubject.make({ commit: "c2", subject: "" })
        ])
      yield* asserts.encoding().succeedEffect([CommitSubject.make({ commit: "c", subject: "s" })], "c\ts\n")
    })
  )
})

describe("git ls-remote", () => {
  it.effect(
    "reads each ref and its commit, and drops a line without both",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(RemoteRefs)
      yield* asserts
        .decoding()
        .succeedEffect("1111\trefs/heads/a\n2222  refs/heads/main\nlonely\n", [
          RemoteRef.make({ commit: "1111", ref: "refs/heads/a" }),
          RemoteRef.make({ commit: "2222", ref: "refs/heads/main" })
        ])
      yield* asserts.encoding().succeedEffect([RemoteRef.make({ commit: "1", ref: "r" })], "1\tr\n")
    })
  )

  it("each record generates only valid values", () => {
    new TestSchema.Asserts(GrepHit).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PullMerge).arbitrary().verifyGeneration()
    new TestSchema.Asserts(MergeOfTwo).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CommitSubject).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RemoteRef).arbitrary().verifyGeneration()
  })
})
