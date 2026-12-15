/**
 * `Git.log` against a scripted git: its NUL-separated records decoded with their paths or name-status changes, an
 * unborn or unresolved HEAD read as no history, its guards refusing before a spawn, and its argv in git's order.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import {
  assertDefined,
  assertExitFailure,
  assertFalse,
  assertInclude,
  assertTrue,
  assertUndefined,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Git } from "@beep/git/Git"
import { LogOptions } from "@beep/git/GitCommand"
import type { UnknownRefError } from "@beep/git/GitError"
import { GitCommandError, GitCommandErrorKind, NotARepositoryError } from "@beep/git/GitError"
import { CommitLogEntry, NameStatusEntry } from "@beep/git/GitModels"

import { spawnNotFound } from "./fixtures.ts"
import { failureOf } from "./support/results.ts"
import { cwd, recording, runScripted } from "./support/scriptedGit.ts"

/** The typed failures `Git.log` ends in. */
type LogFailure = GitCommandError | NotARepositoryError | UnknownRefError

/** Lists the history at the working directory with the given options. */
const log = Effect.fnUntraced(function* (
  options: LogOptions
): Effect.fn.Return<ReadonlyArray<CommitLogEntry>, LogFailure, Git> {
  const git = yield* Git
  return yield* git.log(cwd, options)
})

/** The fields of one record as `git log -z` prints it. */
interface LogRecord {
  readonly sha: string
  readonly authoredAt: string
  readonly committedAt: string
  readonly authorName: string
  readonly authorEmail: string
  readonly subject: string
  readonly body: ReadonlyArray<string>
}

/** One `git log -z` record: the NUL-led header of six fields, then its body tokens when it has any. */
const record = (fields: LogRecord): string => {
  const header = `\0${A.join(
    [fields.sha, fields.authoredAt, fields.committedAt, fields.authorName, fields.authorEmail, fields.subject],
    "\0"
  )}\0`
  return A.isReadonlyArrayEmpty(fields.body) ? header : `${header}\n${A.join(fields.body, "\0")}\0`
}

/** The author and subject most records share. */
const ada = { authorName: "Ada", authorEmail: "ada@example.com", subject: "subject" } as const

/** One instant for both dates of a record. */
const at = (instant: string) => ({ authoredAt: instant, committedAt: instant })

const SHA_A = Str.repeat(40)("a")
const SHA_B = Str.repeat(40)("b")

describe("Git.log", () => {
  it.effect(
    "decodes a record's six header fields and its --name-only paths",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const entries = yield* runScripted(log(LogOptions.make({})), () => ({
        stdout: record({
          ...ada,
          sha: SHA_A,
          authoredAt: "2026-09-07T20:25:41-04:00",
          committedAt: "2026-09-08T09:00:00+02:00",
          body: ["src/Git.ts", "README.md"],
          subject: "feat(git): the subject line"
        })
      }))
      const [entry, extra] = entries
      assertDefined(entry)
      assertUndefined(extra)
      strictEqual(entry.sha, SHA_A)
      strictEqual(entry.authorName, "Ada")
      strictEqual(entry.authorEmail, "ada@example.com")
      strictEqual(entry.subject, "feat(git): the subject line")
      assertUndefined(entry.changes)
      deepStrictEqual(entry.paths, ["src/Git.ts", "README.md"])
      strictEqual(
        DateTime.formatIso(entry.authoredAt),
        "2026-09-08T00:25:41.000Z",
        "the offset-bearing ISO decodes to the instant, not the wall clock: -04:00 at 20:25 is 00:25 next day UTC"
      )
      strictEqual(DateTime.formatIso(entry.committedAt), "2026-09-08T07:00:00.000Z")
    })
  )

  it.effect(
    "keeps a record whose commit touched nothing as an EMPTY path list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const entries = yield* runScripted(log(LogOptions.make({})), () => ({
        stdout:
          record({ ...ada, ...at("2026-01-01T00:00:00Z"), sha: SHA_A, body: [] }) +
          record({ ...ada, ...at("2026-01-02T00:00:00Z"), sha: SHA_B, body: ["f.txt"] })
      }))
      deepStrictEqual(
        A.map(entries, (entry) => entry.paths),
        [[], ["f.txt"]],
        "git's default merge record has no diff: an empty list, never one empty-string path read off the trailing NUL"
      )
    })
  )

  it.effect(
    "returns paths raw — a space, a quote and a leading newline all survive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const entries = yield* runScripted(log(LogOptions.make({})), () => ({
        stdout: record({
          ...ada,
          ...at("2026-01-01T00:00:00Z"),
          sha: SHA_A,
          body: ['\nnl "quoted" name.txt', "a b.txt"]
        })
      }))
      deepStrictEqual(
        A.map(entries, (entry) => entry.paths),
        [['\nnl "quoted" name.txt', "a b.txt"]],
        "-z disables C-style quoting so nothing is unquoted; the leading newline tells a separator strip from a trim"
      )
    })
  )

  it.effect(
    "preserves record-separator bytes in first and later paths across commit boundaries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const paths = ["left\x1eright.txt", "\x1e", "\n\x1eleading.txt", SHA_B]
      const entries = yield* runScripted(log(LogOptions.make({})), () => ({
        stdout:
          record({
            ...ada,
            ...at("2026-01-01T00:00:00Z"),
            sha: SHA_A,
            authorName: "Ada\x1eLovelace",
            authorEmail: "",
            body: paths
          }) +
          record({ ...ada, ...at("2026-01-02T00:00:00Z"), sha: SHA_B, authorName: "", body: [] }) +
          record({ ...ada, ...at("2026-01-03T00:00:00Z"), sha: SHA_A, body: ["last\x1epath"] })
      }))
      deepStrictEqual(
        A.map(entries, (entry) => entry.paths),
        [paths, [], ["last\x1epath"]]
      )
      deepStrictEqual(
        A.map(entries, (entry) => [entry.authorName, entry.authorEmail]),
        [
          ["Ada\x1eLovelace", ""],
          ["", "ada@example.com"],
          ["Ada", "ada@example.com"]
        ]
      )
    })
  )

  it.effect(
    "returns an empty listing for empty stdout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const entries = yield* runScripted(log(LogOptions.make({ paths: ["nosuch.txt"] })), () => ({ stdout: "" }))
      deepStrictEqual(entries, [])
    })
  )

  it.effect(
    "degrades an unborn HEAD to the empty listing, not a failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const entries = yield* runScripted(log(LogOptions.make({})), () => ({
        stderr: "fatal: your current branch 'main' does not have any commits yet\n",
        exit: 128
      }))
      deepStrictEqual(entries, [])
    })
  )

  it.effect(
    "degrades an unknown-revision HEAD to the empty listing too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const entries = yield* runScripted(log(LogOptions.make({})), () => ({
        stderr: "fatal: ambiguous argument 'HEAD': unknown revision or path not in the working tree.\n",
        exit: 128
      }))
      deepStrictEqual(
        entries,
        [],
        "no history here: Git.log takes no ref, so there is nothing an UnknownRefError could name"
      )
    })
  )

  it.effect(
    "keeps `not a git repository` a NotARepositoryError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* log(LogOptions.make({})).pipe(
        runScripted(() => ({ stderr: "fatal: not a git repository\n", exit: 128 })),
        failureOf
      )
      assertTrue(NotARepositoryError.is(error))
    })
  )

  it.effect(
    "surfaces an unrecognized non-zero exit as a GitCommandError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* log(LogOptions.make({})).pipe(
        runScripted(() => ({ stderr: "fatal: something else entirely\n", exit: 128 })),
        failureOf
      )
      assertTrue(GitCommandError.is(error))
      assertTrue(GitCommandErrorKind.is.Failed(error.kind))
    })
  )

  it.effect(
    "fails typed — never as a defect — on output it cannot parse",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* log(LogOptions.make({})).pipe(
        runScripted(() => ({ stdout: "not a record at all\n" })),
        Effect.exit
      )
      assertExitFailure(exit, exit.pipe(Exit.getCause, O.getOrThrow))
      const error = yield* log(LogOptions.make({})).pipe(
        runScripted(() => ({ stdout: "not a record at all\n" })),
        failureOf
      )
      assertTrue(GitCommandError.is(error))
      assertInclude(error.detail, "unparseable log output")
    })
  )

  it.effect(
    "fails typed on a record whose date does not decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* log(LogOptions.make({})).pipe(
        runScripted(() => ({
          stdout: record({
            ...ada,
            sha: SHA_A,
            authoredAt: "yesterday",
            committedAt: "2026-01-01T00:00:00Z",
            body: ["f.txt"]
          })
        })),
        failureOf
      )
      assertTrue(GitCommandError.is(error))
      assertInclude(error.detail, "undecodable date")
    })
  )

  it.effect(
    "refuses --follow with anything but exactly one path, WITHOUT spawning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const cases: ReadonlyArray<ReadonlyArray<string>> = [[], ["a.txt", "b.txt"]]
      yield* Effect.forEach(
        cases,
        Effect.fnUntraced(function* (paths: ReadonlyArray<string>): Effect.fn.Return<void> {
          const recorded = recording(() => ({ stdout: "" }))
          const error = yield* log(LogOptions.make({ paths, follow: true })).pipe(
            runScripted(recorded.script),
            failureOf
          )
          assertTrue(GitCommandError.is(error))
          assertTrue(GitCommandErrorKind.is.Refused(error.kind))
          assertInclude(error.detail, "refused --follow")
          deepStrictEqual(recorded.seen(), [], "Git.log spawned git despite the --follow guard")
        }),
        { concurrency: 1 }
      )
    })
  )

  it.effect(
    "refuses a fractional or NaN limit, WITHOUT spawning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* Effect.forEach(
        [1.5, Number.NaN, -1],
        Effect.fnUntraced(function* (limit: number): Effect.fn.Return<void> {
          const recorded = recording(() => ({ stdout: "" }))
          const error = yield* log(LogOptions.make({ limit }, { disableChecks: true })).pipe(
            runScripted(recorded.script),
            failureOf
          )
          assertTrue(GitCommandError.is(error))
          assertTrue(GitCommandErrorKind.is.Refused(error.kind))
          deepStrictEqual(recorded.seen(), [], "Git.log spawned git despite the limit guard")
        }),
        { concurrency: 1 }
      )
    })
  )

  it.effect(
    "passes the caller's options straight into the argv",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const recorded = recording(() => ({ stdout: "" }))
      yield* runScripted(
        log(LogOptions.make({ paths: ["docs/a.md"], follow: true, limit: 3, firstParentDiffMerges: true })),
        recorded.script
      )
      deepStrictEqual(recorded.seen(), [
        [
          "log",
          "--no-show-signature",
          "-z",
          "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
          "--name-only",
          "--follow",
          "--diff-merges=first-parent",
          "--max-count=3",
          "--",
          "docs/a.md"
        ]
      ])
    })
  )

  it.effect(
    "absorbs a spawn PlatformError into a GitCommandError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* log(LogOptions.make({})).pipe(
        runScripted(() => spawnNotFound),
        failureOf
      )
      assertTrue(GitCommandError.is(error))
    })
  )

  it.effect(
    "encodes both dates as UTC — the committer's local offset is NOT preserved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const entry = CommitLogEntry.make({
        sha: SHA_A,
        authoredAt: DateTime.makeUnsafe("2026-09-07T20:25:41-04:00"),
        committedAt: DateTime.makeUnsafe("2026-09-07T20:25:41-04:00"),
        authorName: "Ada",
        authorEmail: "ada@example.com",
        subject: "subject",
        paths: ["f.txt"]
      })
      const encoded = yield* S.encodeEffect(CommitLogEntry)(entry).pipe(Effect.orDie)
      strictEqual(
        encoded.authoredAt,
        "2026-09-08T00:25:41.000Z",
        "the class is the schema: a persisted CommitLogEntry has -04:00 become Z and loses the offset"
      )
      strictEqual(encoded.committedAt, "2026-09-08T00:25:41.000Z")
    })
  )

  it.effect(
    "preserves an EMPTY subject as the empty string, not a missing field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
      const entries = yield* runScripted(log(LogOptions.make({})), () => ({
        stdout: record({ ...ada, ...at("2026-01-01T00:00:00Z"), sha: SHA_A, body: ["f.txt"], subject: "" })
      }))
      deepStrictEqual(
        A.map(entries, (entry) => [entry.subject, entry.paths]),
        [["", ["f.txt"]]]
      )
    })
  )

  describe("name-status mode (G8)", () => {
    it.effect(
      "decodes each body record of git 2.56's probed shape as a NameStatusEntry, paths from the NEW path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
        const recorded = recording(() => ({
          stdout:
            record({
              ...ada,
              ...at("2026-01-02T00:00:00Z"),
              sha: SHA_A,
              body: ["M", "README.md", "D", "docs/gone.md", "A", "src/added.ts", "R100", "src/old.ts", "src/new.ts"],
              subject: "c2: rename, delete, modify, add"
            }) + record({ ...ada, ...at("2026-01-01T00:00:00Z"), sha: SHA_B, body: ["A", "README.md"] })
        }))
        const entries = yield* runScripted(log(LogOptions.make({ nameStatus: true })), recorded.script)
        const args = A.flatten(recorded.seen())
        assertTrue(A.contains(args, "--name-status"))
        assertFalse(A.contains(args, "--name-only"))
        const [first, second, extra] = entries
        assertDefined(first)
        assertDefined(second)
        assertUndefined(extra)
        strictEqual(first.subject, "c2: rename, delete, modify, add")
        deepStrictEqual(first.changes, [
          NameStatusEntry.make({ status: "Modified", path: "README.md" }),
          NameStatusEntry.make({ status: "Deleted", path: "docs/gone.md" }),
          NameStatusEntry.make({ status: "Added", path: "src/added.ts" }),
          NameStatusEntry.make({ status: "Renamed", oldPath: "src/old.ts", path: "src/new.ts", score: 100 })
        ])
        deepStrictEqual(first.paths, ["README.md", "docs/gone.md", "src/added.ts", "src/new.ts"])
        deepStrictEqual(second.changes, [NameStatusEntry.make({ status: "Added", path: "README.md" })])
      })
    )

    it.effect(
      "a commit with no body carries EMPTY changes and paths, and a path's leading newline survives",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
        const entries = yield* runScripted(log(LogOptions.make({ nameStatus: true })), () => ({
          stdout:
            record({ ...ada, ...at("2026-01-02T00:00:00Z"), sha: SHA_A, body: [] }) +
            record({ ...ada, ...at("2026-01-01T00:00:00Z"), sha: SHA_B, body: ["A", "\nleading.txt"] })
        }))
        const [first, second] = entries
        assertDefined(first)
        assertDefined(second)
        deepStrictEqual(first.changes, [])
        deepStrictEqual(first.paths, [])
        deepStrictEqual(
          second.paths,
          ["\nleading.txt"],
          "only the first body token, the code, loses git's separator newline; the path keeps its own"
        )
      })
    )

    it.effect(
      "fails typed on a body record git does not emit, carrying the redacted argv",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const bodies: ReadonlyArray<ReadonlyArray<string>> = [["Q", "file"], ["R100", "old"], ["M"]]
        yield* Effect.forEach(
          bodies,
          Effect.fnUntraced(function* (body: ReadonlyArray<string>): Effect.fn.Return<void> {
            const error = yield* log(LogOptions.make({ nameStatus: true })).pipe(
              runScripted(() => ({
                stdout: record({ ...ada, ...at("2026-01-01T00:00:00Z"), sha: SHA_A, body })
              })),
              failureOf
            )
            assertTrue(GitCommandError.is(error))
            assertTrue(GitCommandErrorKind.is.Failed(error.kind))
            assertInclude(error.detail, "unparseable log output")
            assertTrue(A.contains(error.args, "--name-status"))
          }),
          { concurrency: 1 }
        )
      })
    )

    it.effect(
      "passes nameStatus, diffFilter, findRenames and quotePath into the argv in git's order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
        const recorded = recording(() => ({ stdout: "" }))
        yield* runScripted(
          log(
            LogOptions.make({ nameStatus: true, diffFilter: "DR", findRenames: 50, quotePath: false, paths: ["docs"] })
          ),
          recorded.script
        )
        deepStrictEqual(recorded.seen(), [
          [
            "-c",
            "core.quotePath=false",
            "log",
            "--no-show-signature",
            "-z",
            "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
            "--name-status",
            "--diff-filter=DR",
            "--find-renames=50%",
            "--",
            "docs"
          ]
        ])
      })
    )

    it.effect(
      "passes noRenames and noWalk into the argv and refuses noRenames with findRenames WITHOUT spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LogFailure> {
        const recorded = recording(() => ({ stdout: "" }))
        yield* runScripted(
          log(LogOptions.make({ diffFilter: "D", noRenames: true, noWalk: true, revisions: [SHA_B, SHA_A] })),
          recorded.script
        )
        deepStrictEqual(recorded.seen(), [
          [
            "log",
            "--no-show-signature",
            "-z",
            "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
            "--name-only",
            "--diff-filter=D",
            "--no-renames",
            "--no-walk=unsorted",
            "--end-of-options",
            SHA_B,
            SHA_A,
            "--"
          ]
        ])
        const guarded = recording(() => ({ stdout: "" }))
        const error = yield* log(LogOptions.make({ noRenames: true, findRenames: 50 })).pipe(
          runScripted(guarded.script),
          failureOf
        )
        assertTrue(GitCommandError.is(error))
        assertTrue(GitCommandErrorKind.is.Refused(error.kind))
        deepStrictEqual(error.args, ["--no-renames", "--find-renames"])
        deepStrictEqual(guarded.seen(), [], "Git.log spawned git despite an option guard")
      })
    )

    it.effect(
      "refuses an out-of-domain diffFilter or findRenames through the shared guards, WITHOUT spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const cases = [
          LogOptions.make({ diffFilter: "Q" }),
          LogOptions.make({ diffFilter: "" }),
          LogOptions.make({ findRenames: 0 }),
          LogOptions.make({ findRenames: 50.5 })
        ]
        yield* Effect.forEach(
          cases,
          Effect.fnUntraced(function* (options: LogOptions): Effect.fn.Return<void> {
            const recorded = recording(() => ({ stdout: "" }))
            const error = yield* log(options).pipe(runScripted(recorded.script), failureOf)
            assertTrue(GitCommandError.is(error))
            assertTrue(GitCommandErrorKind.is.Refused(error.kind))
            deepStrictEqual(recorded.seen(), [], "Git.log spawned git despite an option guard")
          }),
          { concurrency: 1 }
        )
      })
    )
  })
})
