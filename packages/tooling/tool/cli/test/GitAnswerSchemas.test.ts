/**
 * The CLI's git records of schema-and-unions step 7: grep hits, merges of pull requests, merges with two parents,
 * commits with their subjects and a remote's refs, each read from git's text as the hand code it replaces read it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import {
  BlobLines,
  CherryPickedFrom,
  CommitSubject,
  CommitSubjects,
  GrepHit,
  GrepHits,
  MergeLines,
  MergeOfTwo,
  PullMerge,
  PullMerges,
  RawChange,
  RawChanges,
  RemoteRef,
  RemoteRefs,
  Rename,
  Renames,
  StatusEntries,
  StatusEntry,
  StatusPaths,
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
          MergeOfTwo.make({ commit: "m1", day: DateTime.makeUnsafe("2026-12-01"), first: "p1", second: "p2" }),
          MergeOfTwo.make({ commit: "m3", day: DateTime.makeUnsafe("2026-11-30"), first: "p4", second: "p5" })
        ])
      yield* asserts
        .encoding()
        .succeedEffect(
          [MergeOfTwo.make({ commit: "m", day: DateTime.makeUnsafe("1970-01-01"), first: "a", second: "b" })],
          "m\t1970-01-01\ta b\n"
        )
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

describe("git status --porcelain", () => {
  it.effect(
    "reads each entry's status and path under -z, a rename's first name never a path of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(StatusEntries)
      yield* asserts
        .decoding()
        .succeedEffect(" M a.ts\0R  new.ts\0old.ts\0?? c d.ts\0", [
          StatusEntry.make({ status: " M", path: "a.ts" }),
          StatusEntry.make({ status: "R ", path: "new.ts" }),
          StatusEntry.make({ status: "??", path: "c d.ts" })
        ])
      yield* asserts.encoding().succeedEffect([StatusEntry.make({ status: " M", path: "a.ts" })], " M a.ts\0")
    })
  )

  it.effect(
    "reads each line's path with its status letters taken off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(StatusPaths)
      yield* asserts.decoding().succeedEffect(" M a.ts\n?? b/c.ts\nR  x -> y\n", ["a.ts", "b/c.ts", "x -> y"])
      yield* asserts.encoding().succeedEffect(["a.ts"], "?? a.ts\n")
    })
  )
})

describe("git diff", () => {
  it.effect(
    "--name-status -M -z: reads each rename, walking over changes, removals and copies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(Renames)
      yield* asserts
        .decoding()
        .succeedEffect("M\0a.ts\0R087\0old.ts\0new.ts\0C100\0x.ts\0y.ts\0D\0gone.ts\0", [
          Rename.make({ from: "old.ts", to: "new.ts" })
        ])
      yield* asserts.encoding().succeedEffect([Rename.make({ from: "a", to: "b" })], "R100\0a\0b\0")
    })
  )

  it.effect(
    "--raw -z: reads each change's mode, status and path, and refuses an answer with an entry that is no change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sha = Str.repeat(40)("a")
      const asserts = new TestSchema.Asserts(RawChanges)
      yield* asserts
        .decoding()
        .succeedEffect(`:100644 100644 ${sha} ${sha} M\0version.ts\0`, [
          RawChange.make({ mode: "100644", status: "M", path: "version.ts" })
        ])
      const refused = yield* S.decodeEffect(RawChanges)("no change\0a.ts\0").pipe(Effect.option)
      assertNone(refused)
    })
  )
})

describe("a commit's message and git cat-file", () => {
  it.effect(
    "reads the commit a message's last cherry-pick line names, none without one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const one = Str.repeat(40)("1")
      const two = Str.repeat(40)("2")
      const asserts = new TestSchema.Asserts(CherryPickedFrom)
      yield* asserts
        .decoding()
        .succeedEffect(
          `fix: a\n\n(cherry picked from commit ${one})\n(cherry picked from commit ${two})\n`,
          O.some(two)
        )
      yield* asserts.decoding().succeedEffect("fix: a\n", O.none())
    })
  )

  it.effect(
    "reads one blob a spec, in order, none where the file was not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(BlobLines)
      yield* asserts.decoding().succeedEffect("b1\nHEAD:a.ts missing\nb3\n", [O.some("b1"), O.none(), O.some("b3")])
      yield* asserts.decoding().succeedEffect("", [])
      yield* asserts.encoding().succeedEffect([O.some("b1"), O.none()], "b1\n- missing\n")
    })
  )
})
