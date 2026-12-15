/**
 * Git notes: the pure `notes list`, `hash-object` and `fast-import` invocations, their parsers, and the service's
 * `notesList`, `hashObject` and `replaceNotes` against a scripted git, guards refusing before any spawn.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import {
  assertFailure,
  assertFalse,
  assertInclude,
  assertInstanceOf,
  assertSuccess,
  assertTrue,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as ChildProcess from "effect/process/ChildProcess"

import { Git } from "@beep/git/Git"
import type { GitInvocation } from "@beep/git/GitCommand"
import { GitCommand } from "@beep/git/GitCommand"
import { GitCommandError, GitCommandErrorKind, NotARepositoryError, UnknownRefError } from "@beep/git/GitError"
import { GitIdentEmail, NoteEntry, NoteWrite, NotesCommit } from "@beep/git/GitModels"

import { parseNotesList, parseObjectId } from "../src/internal/parsers.ts"
import type { GitFailure } from "./support/scriptedGit.ts"
import { cwd, recording, runScripted } from "./support/scriptedGit.ts"

const noteBlob = Str.repeat(40)("a")
const commitA = Str.repeat(40)("b")
const commitB = Str.repeat(40)("c")
const commitC = Str.repeat(40)("d")

type StdinOption = ChildProcess.StandardCommand["options"]["stdin"]

/** Whether a command's stdin is a stream of bytes, the form a content-fed invocation carries. */
const isStdinStream = (stdin: StdinOption): stdin is Stream.Stream<Uint8Array, PlatformError.PlatformError> =>
  Stream.isStream(stdin)

/** The text an invocation feeds git on stdin, or none when it feeds nothing. */
const decodeStdin = (invocation: GitInvocation): Effect.Effect<O.Option<string>, PlatformError.PlatformError> =>
  O.match(O.liftPredicate(invocation.command.options.stdin, isStdinStream), {
    onNone: () => Effect.succeedNone,
    onSome: (stdin) => stdin.pipe(Stream.decodeText(), Stream.mkString, Effect.map(O.some))
  })

/** The failure a program ended in; its success is a defect, since every case here expects a failure. */
const failureOf = <A, E, R>(program: Effect.Effect<A, E, R>): Effect.Effect<E, never, R> =>
  Effect.flip(program).pipe(Effect.orDie)

/** Reads the history notes of the working directory. */
const listNotes = Effect.flatMap(Git, (git) => git.notesList(cwd, "refs/notes/history"))

/** Hashes a fixed body in the working directory. */
const hashBody = Effect.flatMap(Git, (git) => git.hashObject(cwd, "body\n"))

describe("GitCommand notes constructors", () => {
  it("notesList keeps the ref inside one --ref= token", () => {
    deepStrictEqual(GitCommand.notesList("refs/notes/history").redactedArgs, [
      "notes",
      "--ref=refs/notes/history",
      "list"
    ])
  })

  it.effect(
    "hashObject feeds the content on stdin and never writes the object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const invocation = GitCommand.hashObject("feat: subject\n")
      deepStrictEqual(invocation.redactedArgs, ["hash-object", "--no-filters", "--stdin"])
      assertFalse(A.contains(invocation.redactedArgs, "-w"))
      const stdin = yield* decodeStdin(invocation)
      deepStrictEqual(stdin, O.some("feat: subject\n"))
    })
  )
})

describe("notes parsers", () => {
  it("parseNotesList reads note/object pairs and treats empty output as no notes", () => {
    assertSuccess(parseNotesList(`${noteBlob} ${commitA}\n${noteBlob} ${commitB}\n`), [
      NoteEntry.make({ note: noteBlob, object: commitA }),
      NoteEntry.make({ note: noteBlob, object: commitB })
    ])
    assertSuccess(parseNotesList(""), [])
  })

  it("parseNotesList fails closed on a malformed line", () => {
    const rejects = (line: string) =>
      assertFailure(parseNotesList(`${line}\n`), `expected "<note> <object>" object ids, received "${line}"`)
    rejects(noteBlob)
    rejects(`${noteBlob} HEAD`)
    rejects("one two three")
  })

  it("parseObjectId trims one id and rejects anything else", () => {
    assertSuccess(parseObjectId(`${commitA}\n`), commitA)
    assertSuccess(parseObjectId(`${Str.repeat(64)("d")}\n`), Str.repeat(64)("d"))
    assertFailure(parseObjectId("ABC\n"), 'expected one object id, received "ABC\\n"')
  })
})

describe("Git.notesList", () => {
  it.effect(
    "spawns `notes --ref=<ref> list` and answers the parsed entries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const recorded = recording(() => ({ stdout: `${noteBlob} ${commitA}\n` }))
      const entries = yield* runScripted(listNotes, recorded.script)
      deepStrictEqual(entries, [NoteEntry.make({ note: noteBlob, object: commitA })])
      deepStrictEqual(recorded.seen(), [["notes", "--ref=refs/notes/history", "list"]])
    })
  )

  it.effect(
    "a missing notes ref (empty output, exit 0) answers an empty list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const entries = yield* runScripted(listNotes, () => ({ exit: 0 }))
      deepStrictEqual(entries, [])
    })
  )

  it.effect(
    "unparseable output fails closed as GitCommandError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const failure = yield* failureOf(runScripted(listNotes, () => ({ stdout: "not a listing\n" })))
      assertInstanceOf(failure, GitCommandError)
    })
  )

  it.effect(
    "repository and ref failures keep their typed errors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const notRepo = yield* failureOf(
        runScripted(listNotes, () => ({ stderr: "fatal: not a git repository", exit: 128 }))
      )
      assertInstanceOf(notRepo, NotARepositoryError)
      const unknown = yield* failureOf(runScripted(listNotes, () => ({ stderr: "fatal: unknown revision", exit: 128 })))
      assertInstanceOf(unknown, UnknownRefError)
    })
  )

  it.effect(
    "an option-like ref is refused before spawning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const recorded = recording(() => ({ exit: 0 }))
      const failure = yield* failureOf(
        runScripted(
          Effect.flatMap(Git, (git) => git.notesList(cwd, "--all")),
          recorded.script
        )
      )
      assertTrue(GitCommandError.is(failure))
      assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      deepStrictEqual(recorded.seen(), [])
    })
  )
})

describe("Git.hashObject", () => {
  it.effect(
    "answers the trimmed blob id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const recorded = recording(() => ({ stdout: `${commitA}\n` }))
      const id = yield* runScripted(hashBody, recorded.script)
      strictEqual(id, commitA)
      deepStrictEqual(recorded.seen(), [["hash-object", "--no-filters", "--stdin"]])
    })
  )

  it.effect(
    "output that is not one object id fails closed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const failure = yield* failureOf(runScripted(hashBody, () => ({ stdout: "garbage\n" })))
      assertTrue(GitCommandError.is(failure))
      assertTrue(GitCommandErrorKind.is.Failed(failure.kind))
    })
  )

  it.effect(
    "an unknown-ref classification is a named defect, never a typed error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const cause = yield* runScripted(hashBody, () => ({ stderr: "fatal: unknown revision", exit: 128 })).pipe(
        Effect.sandbox,
        Effect.flip
      )
      assertTrue(Cause.hasDies(cause))
      assertFalse(Cause.hasFails(cause))
      assertInclude(Cause.pretty(cause), "Git.hashObject: unexpected classification UnknownRef")
    })
  )
})

const commit = NotesCommit.make({
  message: "notes: project the map",
  name: "beep history notes",
  email: "noreply@beep-effect.com",
  timestamp: 1793923200
})

describe("GitCommand.replaceNotes", () => {
  it.effect(
    "renders one parentless fast-import commit with notes sorted by object and byte-counted data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const invocation = GitCommand.replaceNotes(
        "refs/notes/history",
        [
          NoteWrite.make({ object: commitB, body: "fix: é\n" }),
          NoteWrite.make({ object: commitA, body: "feat: one\n" })
        ],
        commit
      )
      deepStrictEqual(invocation.redactedArgs, ["fast-import", "--quiet", "--force", "--done"])
      const stdin = yield* decodeStdin(invocation)
      const expected = A.join(
        [
          "commit refs/notes/history",
          "author beep history notes <noreply@beep-effect.com> 1793923200 +0000",
          "committer beep history notes <noreply@beep-effect.com> 1793923200 +0000",
          "data 22",
          "notes: project the map",
          `N inline ${commitA}`,
          "data 10",
          "feat: one\n",
          `N inline ${commitB}`,
          "data 8",
          "fix: é\n",
          "done",
          ""
        ],
        "\n"
      )
      deepStrictEqual(stdin, O.some(expected))
    })
  )

  it("configSet with add appends instead of replacing", () => {
    deepStrictEqual(GitCommand.configSet("notes.displayRef", { value: "refs/notes/history", add: true }).redactedArgs, [
      "config",
      "--add",
      "notes.displayRef",
      "<redacted>"
    ])
  })
})

describe("Git.replaceNotes", () => {
  const note = NoteWrite.make({ object: commitA, body: "feat: one\n" })

  it.effect(
    "runs fast-import and answers the ref's new commit id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const recorded = recording((args) =>
        A.head(args).pipe(O.contains("rev-parse")) ? { stdout: `${commitC}\n` } : { exit: 0 }
      )
      const id = yield* runScripted(
        Effect.flatMap(Git, (git) => git.replaceNotes(cwd, "refs/notes/history", [note], commit)),
        recorded.script
      )
      strictEqual(id, commitC)
      deepStrictEqual(A.map(recorded.seen(), A.head), [O.some("fast-import"), O.some("rev-parse")])
    })
  )

  it("rejects a git ident email with angle brackets or a line break at the schema", () => {
    assertTrue(GitIdentEmail.is("noreply@beep-effect.com"))
    assertFalse(GitIdentEmail.is(""))
    assertFalse(GitIdentEmail.is("a>b"))
    assertFalse(GitIdentEmail.is("a<b"))
    assertFalse(GitIdentEmail.is("a\nb"))
  })

  it.effect(
    "refuses bad refs, object ids, duplicates and identities before spawning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const cases: ReadonlyArray<{
        readonly ref: string
        readonly notes: ReadonlyArray<NoteWrite>
        readonly metadata: NotesCommit
      }> = [
        { ref: "refs/heads/main", notes: [note], metadata: commit },
        { ref: "refs/notes/history", notes: [NoteWrite.make({ object: "HEAD", body: "x\n" })], metadata: commit },
        { ref: "refs/notes/history", notes: [note, note], metadata: commit },
        {
          ref: "refs/notes/history",
          notes: [note],
          metadata: NotesCommit.make(Struct.assign(commit, { name: "a<b" }))
        }
      ]
      yield* Effect.forEach(
        cases,
        Effect.fnUntraced(function* (refused: {
          readonly ref: string
          readonly notes: ReadonlyArray<NoteWrite>
          readonly metadata: NotesCommit
        }): Effect.fn.Return<void> {
          const recorded = recording(() => ({ exit: 0 }))
          const failure = yield* failureOf(
            runScripted(
              Effect.flatMap(Git, (git) => git.replaceNotes(cwd, refused.ref, refused.notes, refused.metadata)),
              recorded.script
            )
          )
          assertTrue(GitCommandError.is(failure))
          assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
          deepStrictEqual(recorded.seen(), [])
        }),
        { concurrency: 1 }
      )
    })
  )
})
