/**
 * Which session the footer names, under each combination of the harness variables, with stand-ins for every
 * source; then the real sources on temporary folders: a fake $HOME holding Claude Code's and Codex's files, and
 * T3 CLIs that are small scripts answering, failing or hanging. No real t3, gh, network or $HOME is read.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { SessionFacts } from "../src/commands/Pr/Provenance.schema.ts"
import type { Detected } from "../src/commands/Pr/Session.task.ts"
import { LOOKUP_BUDGET, detectSession } from "../src/commands/Pr/Session.task.ts"
import { SessionSources, SessionSourcesLive, codexRootQuery } from "../src/commands/Pr/SessionSources.service.ts"
import type { LookupFailed } from "../src/commands/Pr/Sources.schema.ts"
import {
  ClaudeIndex,
  ClaudeTranscriptLine,
  CodexIndexLine,
  CodexThreadRow,
  T3Thread
} from "../src/commands/Pr/Sources.schema.ts"
import type { SessionFixture, SourceTable } from "./support/pr.ts"
import { seedSources, sessionFixtureLayer, thread, withEnv } from "./support/pr.ts"
import { inTree, json } from "./support/tree.ts"

/** Detection with these variables over stand-in sources; what it found, and which lookups it made. */
const detectingCase = Effect.fn("test.detecting")(function* (found: {
  readonly env: R.ReadonlyRecord<string, string>
  readonly table: SourceTable
}): Effect.fn.Return<Detected & { readonly asked: ReadonlyArray<string> }, never, SessionFixture | SessionSources> {
  const sources = yield* seedSources(found.table)
  const detected = yield* detectSession.pipe(withEnv(found.env))
  const asked = yield* Ref.get(sources.asked)
  return Struct.assign(detected, { asked })
})

type Detection = Detected & { readonly asked: ReadonlyArray<string> }

const detecting: {
  (
    table: SourceTable
  ): (env: R.ReadonlyRecord<string, string>) => Effect.Effect<Detection, never, SessionSources | SessionFixture>
  (
    env: R.ReadonlyRecord<string, string>,
    table: SourceTable
  ): Effect.Effect<Detection, never, SessionSources | SessionFixture>
} = dual(
  2,
  (
    env: R.ReadonlyRecord<string, string>,
    table: SourceTable
  ): Effect.Effect<Detection, never, SessionSources | SessionFixture> => detectingCase({ env, table })
)

/** One millisecond before a lookup is given up: detection is still waiting then. */
const JUST_UNDER_THE_BUDGET = Duration.subtract(LOOKUP_BUDGET, Duration.millis(1))

const decodeRows = CodexThreadRow.Collection.FromJson.decodeEffect

it("keeps descriptions on encoded optional fields, including a nested model", () => {
  expect(S.toJsonSchemaDocument(T3Thread).definitions).toMatchObject({
    "@beep/repo-cli/T3Thread": {
      properties: { title: { allOf: [{ description: "The thread's title" }] } }
    }
  })
  expect(S.toJsonSchemaDocument(ClaudeTranscriptLine).definitions).toMatchObject({
    "@beep/repo-cli/ClaudeTranscriptLine": {
      properties: {
        message: {
          allOf: [{ description: "The message" }],
          anyOf: [
            { properties: { model: { allOf: [{ description: "The model that wrote the message" }] } } },
            { type: "null" }
          ]
        }
      }
    }
  })
})

const T3 = { T3CODE_THREAD_ID: "child-thread", T3CODE_CLI_PATH: "/opt/t3" }
const CLAUDE = { CLAUDE_CODE_SESSION_ID: "claude-1", CLAUDE_PID: "4242", CLAUDE_CODE_ENTRYPOINT: "t3-code" }
const ROW_JSON =
  '[{"id":"codex-root","name":null,"model":"gpt-6.2-sol","source":"exec","title":"RAW PROMPT: fix the secret thing","first_user_message":"RAW PROMPT: fix the secret thing"}]'

layer(sessionFixtureLayer, { buildPerTest: true })("detection over stand-in sources", (it) => {
  it.effect(
    "a sub-agent under T3 is named by its root thread's id and title, with its own thread beside it as the helper",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting(
        { ...T3, ...CLAUDE },
        {
          t3: {
            "child-thread": {
              ok: thread({
                threadId: "child-thread",
                title: "Explore the hook matrix (sub-agent task)",
                parent: "root-thread"
              })
            },
            "root-thread": { ok: thread({ threadId: "root-thread", title: "Session Title in PR Provenance Footer" }) }
          },
          claudeIndex: {
            ok: O.some(
              ClaudeIndex.make({ sessionId: "claude-1", name: O.some("quality-5"), entrypoint: O.some("t3-code") })
            )
          },
          claudeModel: { ok: O.some("claude-opus-5-5") }
        }
      )
      assertSome(found.facts.threadId, "root-thread")
      assertSome(found.facts.threadTitle, "Session Title in PR Provenance Footer")
      const helper = O.getOrThrow(found.facts.helper)
      expect(helper.threadId).toBe("child-thread")
      assertSome(helper.title, "Explore the hook matrix (sub-agent task)")
      assertSome(found.facts.sessionName, "quality-5")
      assertSome(found.facts.sessionId, "claude-1")
      expect(A.filter(found.asked, Str.startsWith("t3 "))).toEqual(["t3 child-thread", "t3 root-thread"])
      expect(found.facts.harness).toBe("ClaudeCode")
      assertSome(found.facts.entrypoint, "t3-code")
      assertSome(found.facts.model, "claude-opus-5-5")
      expect(found.notes).toEqual([])
    })
  )

  it.effect(
    "a T3 CLI that fails: the thread id stays, no title, the line reads untitled, the lookup is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting(T3, { t3: { "child-thread": { fails: "exit 1: database is locked" } } })
      assertSome(found.facts.threadId, "child-thread")
      assertNone(found.facts.threadTitle)
      expect(found.facts.harness).toBe("Unknown")
      expect(found.notes).toEqual([
        "provenance: the T3 thread's title was not read: t3 thread show failed (exit 1: database is locked)",
        'provenance: no title was found for this session: its line reads "untitled" until a later stamp finds one'
      ])
    })
  )

  it.effect(
    "a walk that fails at the parent keeps the parent's id and the sub-agent as its helper, and publishes no title for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting(T3, {
        t3: {
          "child-thread": {
            ok: thread({ threadId: "child-thread", title: "Sub-agent task description", parent: "root-thread" })
          },
          "root-thread": { fails: "exit 1" }
        }
      })
      assertNone(found.facts.threadTitle)
      assertSome(found.facts.threadId, "root-thread")
      const helper = O.getOrThrow(found.facts.helper)
      expect(helper.threadId).toBe("child-thread")
      assertSome(helper.title, "Sub-agent task description")
    })
  )

  it.effect(
    "a walk that runs out of time at the parent keeps the parent's id and the sub-agent as its helper",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const waiting = yield* Deferred.make<void>()
      const sources = yield* SessionSources
      const t3Thread: (typeof sources)["t3Thread"] = (lookup) =>
        (lookup.threadId === "root-thread" ? Deferred.succeed(waiting, undefined) : Effect.void).pipe(
          Effect.andThen(sources.t3Thread(lookup))
        )
      const fiber = yield* detecting(T3, {
        t3: {
          "child-thread": { ok: thread({ threadId: "child-thread", title: "The lane", parent: "root-thread" }) },
          "root-thread": "Hangs"
        }
      }).pipe(
        Effect.provideService(SessionSources, { ...sources, t3Thread }),
        Effect.forkChild({ startImmediately: true })
      )
      yield* Deferred.await(waiting)
      yield* TestClock.adjust(LOOKUP_BUDGET)
      const found = yield* Fiber.join(fiber)
      assertSome(found.facts.threadId, "root-thread")
      assertNone(found.facts.threadTitle)
      expect(O.getOrThrow(found.facts.helper).threadId).toBe("child-thread")
      expect(A.some(found.notes, Str.includes("took longer than 3s"))).toBe(true)
    })
  )

  it.effect(
    "a T3 CLI that hangs is given up after the budget: untitled, and detection still ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const started = yield* Deferred.make<void>()
      const sources = yield* SessionSources
      const t3Thread: (typeof sources)["t3Thread"] = (lookup) =>
        Deferred.succeed(started, undefined).pipe(Effect.andThen(sources.t3Thread(lookup)))
      const fiber = yield* detecting({ ...T3, ...CLAUDE }, { t3: { "child-thread": "Hangs" } }).pipe(
        Effect.provideService(SessionSources, { ...sources, t3Thread }),
        Effect.forkChild({ startImmediately: true })
      )
      yield* Deferred.await(started)
      yield* TestClock.adjust(JUST_UNDER_THE_BUDGET)
      expect(fiber.pollUnsafe()).toBeUndefined()
      yield* TestClock.adjust("1 millis")
      const found = yield* Fiber.join(fiber)
      assertNone(found.facts.threadTitle)
      expect(A.some(found.notes, Str.includes("took longer than 3s"))).toBe(true)
    })
  )

  it.effect(
    "no T3 CLI path: the thread id is kept and the note names the variable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting({ T3CODE_THREAD_ID: "child-thread" }, {})
      assertSome(found.facts.threadId, "child-thread")
      assertSome(found.facts.entrypoint, "t3-code")
      expect(found.notes[0]).toBe("provenance: the T3 thread's title was not read: T3CODE_CLI_PATH is not set")
    })
  )

  it.effect(
    "titles off: no title is read or kept, the ids, harness and model still are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting(
        { ...T3, ...CLAUDE },
        {
          titlesSetting: { ok: O.some("off") },
          t3: { "child-thread": { ok: thread({ threadId: "child-thread", title: "A title" }) } },
          claudeIndex: { ok: O.none() },
          claudeTitle: { ok: O.some("never read") },
          claudeModel: { ok: O.some("claude-fable-5-2") }
        }
      )
      expect(found.titles).toBe(false)
      assertNone(found.facts.threadTitle)
      assertNone(found.facts.sessionName)
      assertSome(found.facts.threadId, "child-thread")
      assertNone(found.facts.helper)
      assertSome(found.facts.model, "claude-fable-5-2")
      expect(A.contains(found.asked, "claudeTitle")).toBe(false)
      expect(found.notes).toEqual([])
    })
  )

  it.effect(
    "with titles off a helper is named by its thread alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting(T3, {
        titlesSetting: { ok: O.some("off") },
        t3: {
          "child-thread": { ok: thread({ threadId: "child-thread", title: "A title", parent: "root-thread" }) },
          "root-thread": { ok: thread({ threadId: "root-thread", title: "The root" }) }
        }
      })
      const helper = O.getOrThrow(found.facts.helper)
      expect(helper.threadId).toBe("child-thread")
      assertNone(helper.title)
    })
  )

  it.effect(
    "Claude Code alone: an index of another session is not read; the title sidecar names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting(CLAUDE, {
        claudeIndex: {
          ok: O.some(ClaudeIndex.make({ sessionId: "someone-else", name: O.some("wrong"), entrypoint: O.none() }))
        },
        claudeTitle: { ok: O.some("Renamed by hand") },
        claudeModel: { ok: O.some("claude-opus-5-5") }
      })
      assertNone(found.facts.threadId)
      assertSome(found.facts.sessionName, "Renamed by hand")
      assertSome(found.facts.entrypoint, "t3-code")
    })
  )

  it.effect(
    "Codex: the root thread's name and model; its title and first message, the raw prompt, are never read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, SessionSources | SessionFixture> {
      const rows = yield* decodeRows(ROW_JSON)
      const root = O.map(A.head(rows), (row) =>
        CodexThreadRow.make(Struct.assign(row, { name: O.some("refactor the reader") }))
      )
      const found = yield* detecting({ CODEX_THREAD_ID: "codex-child" }, { codexRoot: { ok: root } })
      expect(found.facts.harness).toBe("Codex")
      assertSome(found.facts.sessionId, "codex-root")
      assertSome(found.facts.sessionName, "refactor the reader")
      assertSome(found.facts.entrypoint, "codex-exec")
      assertSome(found.facts.model, "gpt-6.2-sol")
      const published = yield* SessionFacts.FromJson.encodeEffect(found.facts)
      expect(Str.includes("RAW PROMPT")(published)).toBe(false)
    })
  )

  it.effect(
    "Codex with no name: the session index's, else untitled with the id kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, SessionSources | SessionFixture> {
      const rows = yield* decodeRows(ROW_JSON)
      const named = yield* detecting(
        { CODEX_THREAD_ID: "codex-child" },
        { codexRoot: { ok: A.head(rows) }, codexIndexName: { ok: O.some("from the index") } }
      )
      assertSome(named.facts.sessionName, "from the index")
      const unnamed = yield* detecting({ CODEX_THREAD_ID: "codex-child" }, { codexRoot: { ok: A.head(rows) } })
      assertNone(unnamed.facts.sessionName)
      assertSome(unnamed.facts.sessionId, "codex-root")
      expect(A.some(unnamed.notes, Str.includes("untitled"))).toBe(true)
    })
  )

  it.effect(
    "Codex inside Claude Code is Codex's session; Codex under T3 says t3",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting(
        { ...CLAUDE, ...T3, CODEX_THREAD_ID: "codex-child" },
        { t3: { "child-thread": { ok: thread({ threadId: "child-thread", title: "Owning thread" }) } } }
      )
      expect(found.facts.harness).toBe("Codex")
      assertSome(found.facts.sessionId, "codex-child")
      assertSome(found.facts.entrypoint, "t3-code")
      expect(A.contains(found.asked, "claudeIndex")).toBe(false)
    })
  )

  it.effect(
    "no variable at all: unknown, untitled, nothing asked but the titles setting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting({}, {})
      expect(found.facts.harness).toBe("Unknown")
      assertNone(found.facts.entrypoint)
      assertNone(found.facts.model)
      assertNone(found.facts.threadId)
      assertNone(found.facts.sessionId)
      expect(found.asked).toEqual(["titlesSetting"])
    })
  )

  it.effect(
    "a malformed variable is left out, not trusted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionSources | SessionFixture> {
      const found = yield* detecting({ CLAUDE_CODE_SESSION_ID: "bad id; rm -rf /", CLAUDE_PID: "x" }, {})
      expect(found.facts.harness).toBe("Unknown")
    })
  )
})

describe("optional fields in session JSON", () => {
  it("decodes omitted, null and populated values and omits None when encoding", () => {
    const base = { threadId: "thread" }
    assertSome(
      T3Thread.decodeUnknownOption(base),
      T3Thread.make({ ...base, title: O.none(), parentThreadId: O.none(), model: O.none() })
    )
    assertSome(
      T3Thread.decodeUnknownOption({ ...base, title: null }),
      T3Thread.make({ ...base, title: O.none(), parentThreadId: O.none(), model: O.none() })
    )
    assertSome(
      T3Thread.decodeUnknownOption({ ...base, title: "Title" }),
      T3Thread.make({ ...base, title: O.some("Title"), parentThreadId: O.none(), model: O.none() })
    )
    assertNone(T3Thread.decodeUnknownOption({ ...base, title: undefined }))
    assertSome(
      T3Thread.encodeOption(T3Thread.make({ ...base, title: O.none(), parentThreadId: O.none(), model: O.none() })),
      base
    )
  })

  it("rejects explicit undefined in Claude and Codex projections", () => {
    assertNone(ClaudeIndex.decodeUnknownOption({ sessionId: "id", name: undefined }))
    assertNone(ClaudeTranscriptLine.decodeUnknownOption({ type: "assistant", message: undefined }))
    assertNone(ClaudeTranscriptLine.decodeUnknownOption({ type: "assistant", message: { model: undefined } }))
    assertNone(CodexThreadRow.decodeUnknownOption({ id: "id", model: undefined }))
    assertNone(CodexIndexLine.decodeUnknownOption({ id: "id", thread_name: undefined }))
  })
})

describe("the Codex query", () => {
  it("selects the root's id, name, model and source, never its title or first message", () => {
    const query = codexRootQuery("019c3796-0ec2-7452-8905-55927c9a0000")
    expect(Str.includes("t.title")(query)).toBe(false)
    expect(Str.includes("first_user_message")(query)).toBe(false)
    expect(Str.includes("SELECT t.id AS id, t.name AS name, t.model AS model, t.source AS source")(query)).toBe(true)
  })
})

const script = (body: string) => `#!/bin/sh\n${body}\n`

const T3_ANSWERS = script(
  A.join(
    [
      '[ "$#" -eq 6 ] && [ "$1" = thread ] && [ "$2" = show ] && [ "$4" = --json ] && [ "$5" = --messages ] && [ "$6" = 0 ] || exit 4',
      'case "$3" in',
      `  child) printf '%s' '{"thread":{"threadId":"child","title":"Sub-agent task","parentThreadId":"root","model":"claude-opus-5-5"},"messages":[]}' ;;`,
      `  root) printf '%s' '{"thread":{"threadId":"root","title":"Owning thread title","parentThreadId":null,"model":"claude-fable-5-2"},"messages":[]}' ;;`,
      '  *) echo "unknown thread $3" >&2; exit 3 ;;',
      "esac"
    ],
    "\n"
  )
)

const TRANSCRIPT = A.join(
  [
    json({ type: "user", message: { content: "hello" } }),
    json({ type: "assistant", message: { model: "claude-opus-5-5" } }),
    json({ type: "assistant", message: { model: "claude-fable-5-2" } }),
    json({ type: "user", message: { content: "x" } }),
    ""
  ],
  "\n"
)

const TREE = {
  "bin/t3": T3_ANSWERS,
  "bin/t3-fails": script('echo "database is locked" >&2\nexit 1'),
  "bin/t3-hangs": script(": > t3-started\nread -r unused < t3-blocked"),
  "home/.claude/sessions/4242.json": json({ pid: 4242, sessionId: "claude-1", name: "quality-5", entrypoint: "cli" }),
  "home/.claude/projects/-some-project/claude-2/custom-title.json": json({ customTitle: "From the sidecar" }),
  "home/.claude/projects/-other-project/claude-1.jsonl": TRANSCRIPT,
  "home/.codex/session_index.jsonl": A.join(
    [
      json({ id: "codex-1", thread_name: "old name", updated_at: "x" }),
      json({ id: "codex-2", thread_name: "other", updated_at: "x" }),
      json({ id: "codex-1", thread_name: "newer name", updated_at: "y" }),
      ""
    ],
    "\n"
  )
}

/**
 * The real sources over a temporary repository: `bin` holds the T3 stand-ins, `home` is the $HOME they read, and the
 * repository's own git config says titles are on, so no setting outside the folder decides a case.
 */
const live = <A, E>(body: (root: string) => Effect.Effect<A, E, SessionSources | Repo | FileSystem.FileSystem>) =>
  inTree(
    TREE,
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.run("chmod", ["+x", "bin/t3", "bin/t3-fails", "bin/t3-hangs"])
      yield* repo.run("git", ["init", "-q"])
      yield* repo.run("git", ["config", "beep.provenance.titles", "on"])
      const sources = yield* Layer.build(SessionSourcesLive)
      return yield* Effect.provideContext(body(repo.root), sources)
    }).pipe(Effect.scoped)
  )

/** Wait for the stand-in's marker, including a marker it wrote before the watch was installed. */
const waitForStarted = Effect.fn("test.waitForStarted")(function* (): Effect.fn.Return<
  void,
  PlatformError.PlatformError | RepoError,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const there = repo.exists(repo.join(repo.root, "t3-started"))
  const installed = yield* Deferred.make<void>()
  const appeared = yield* fs.watch(repo.root, { onReady: () => Deferred.doneUnsafe(installed, Effect.void) }).pipe(
    Stream.mapEffect(() => there),
    Stream.filter(identity),
    Stream.runHead,
    Effect.forkChild
  )
  // A watch that fails before it is ready fails the test here, not at Vitest's time limit.
  yield* Deferred.await(installed).pipe(Effect.raceFirst(appeared.pipe(Fiber.join, Effect.asVoid)))
  if (yield* there) yield* Fiber.interrupt(appeared)
  else yield* Fiber.join(appeared)
})

describe("the real sources, on a temporary folder", () => {
  it.effect("walks a T3 thread to its root through the CLI and names it by the root's title", () =>
    live(
      Effect.fnUntraced(function* (root): Effect.fn.Return<void, never, SessionSources> {
        const found = yield* detectSession.pipe(
          withEnv({ HOME: `${root}/home`, T3CODE_THREAD_ID: "child", T3CODE_CLI_PATH: `${root}/bin/t3` })
        )
        assertSome(found.facts.threadId, "root")
        assertSome(found.facts.threadTitle, "Owning thread title")
        assertSome(found.facts.model, "claude-fable-5-2")
        expect(found.notes).toEqual([])
      })
    )
  )

  it.effect("a T3 CLI that exits with an error leaves the line untitled and says what it said", () =>
    live(
      Effect.fnUntraced(function* (root): Effect.fn.Return<void, never, SessionSources> {
        const found = yield* detectSession.pipe(
          withEnv({ HOME: `${root}/home`, T3CODE_THREAD_ID: "child", T3CODE_CLI_PATH: `${root}/bin/t3-fails` })
        )
        assertNone(found.facts.threadTitle)
        expect(found.notes[0]).toBe(
          "provenance: the T3 thread's title was not read: t3 thread show failed (exit 1: database is locked)"
        )
      })
    )
  )

  it.effect("a T3 CLI that does not answer is stopped at the budget, and detection ends untitled", () =>
    live(
      Effect.fnUntraced(function* (root): Effect.fn.Return<
        void,
        RepoError | PlatformError.PlatformError,
        SessionSources | Repo | FileSystem.FileSystem
      > {
        const repo = yield* Repo
        const fifo = yield* repo.run("mkfifo", ["t3-blocked"])
        expect(fifo.code).toBe(0)
        const fiber = yield* Effect.forkChild(
          detectSession.pipe(
            withEnv({ HOME: `${root}/home`, T3CODE_THREAD_ID: "child", T3CODE_CLI_PATH: `${root}/bin/t3-hangs` })
          )
        )
        yield* waitForStarted()
        yield* TestClock.adjust(JUST_UNDER_THE_BUDGET)
        expect(fiber.pollUnsafe()).toBeUndefined()
        yield* TestClock.adjust("1 millis")
        const found = yield* Fiber.join(fiber)
        assertNone(found.facts.threadTitle)
        expect(A.some(found.notes, Str.includes("took longer than 3s"))).toBe(true)
      })
    )
  )

  it.effect("titles off in the repository's git config: no title is read", () =>
    live(
      Effect.fnUntraced(function* (root): Effect.fn.Return<void, RepoError, Repo | SessionSources> {
        const repo = yield* Repo
        yield* repo.run("git", ["config", "beep.provenance.titles", "off"])
        const found = yield* detectSession.pipe(
          withEnv({ HOME: `${root}/home`, T3CODE_THREAD_ID: "child", T3CODE_CLI_PATH: `${root}/bin/t3` })
        )
        expect(found.titles).toBe(false)
        assertNone(found.facts.threadTitle)
        assertSome(found.facts.threadId, "root")
      })
    )
  )

  it.effect("no titles setting in git config is no setting, and nothing is said", () =>
    live(
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | LookupFailed, Repo | SessionSources> {
        const repo = yield* Repo
        const sources = yield* SessionSources
        yield* repo.run("git", ["config", "--unset", "beep.provenance.titles"])
        const setting = yield* sources.titlesSetting
        assertNone(setting)
      })
    )
  )

  it.effect("a git config git cannot read is a lookup that failed, said, never a setting that is not there", () =>
    live(
      Effect.fnUntraced(function* (root): Effect.fn.Return<void, RepoError | O.Option<string>, Repo | SessionSources> {
        const repo = yield* Repo
        const sources = yield* SessionSources
        // A section left open: git refuses the whole file, for every key in it.
        const config = repo.join(root, ".git", "config")
        const written = yield* repo.text(config)
        yield* repo.write(config, `${written}[beep\n`)
        const refused = yield* Effect.flip(sources.titlesSetting)
        expect(refused.lookup).toBe("git config beep.provenance.titles")
        expect(refused.reason).toMatch(/^exit \d+: fatal: bad config line \d+ in file \.git\/config$/)
        const found = yield* detectSession.pipe(withEnv({ HOME: `${root}/home` }))
        expect(found.notes).toContain(
          `provenance: git config beep.provenance.titles was not read: git config beep.provenance.titles failed (${refused.reason})`
        )
      })
    )
  )

  it.effect(
    "reads Claude Code's index for its own session, its sidecar under any project, the transcript's last model",
    () =>
      live(
        Effect.fnUntraced(function* (root): Effect.fn.Return<void, LookupFailed, SessionSources> {
          const sources = yield* SessionSources
          const env = withEnv({ HOME: `${root}/home` })
          const own = yield* sources.claudeIndex(4242).pipe(env)
          const other = yield* sources.claudeIndex(1).pipe(env)
          const sidecar = yield* sources.claudeTitle("claude-2").pipe(env)
          const noSidecar = yield* sources.claudeTitle("claude-1").pipe(env)
          const model = yield* sources.claudeModel("claude-1").pipe(env)
          const noTranscript = yield* sources.claudeModel("claude-9").pipe(env)
          assertSome(
            O.map(own, (found) => found.sessionId),
            "claude-1"
          )
          assertNone(other)
          assertSome(sidecar, "From the sidecar")
          assertNone(noSidecar)
          assertSome(model, "claude-fable-5-2")
          assertNone(noTranscript)
        })
      )
  )

  it.effect("says a session index it may not look into failed, never that there is none", () =>
    live(
      Effect.fnUntraced(function* (root): Effect.fn.Return<
        void,
        RepoError | O.Option<ClaudeIndex>,
        SessionSources | Repo
      > {
        const sources = yield* SessionSources
        const repo = yield* Repo
        const sessions = `${root}/home/.claude/sessions`
        // The folder is there but closed to its owner: looking for a file in it fails, and is not a missing file.
        yield* repo.run("chmod", ["000", sessions])
        const lookedUp = yield* sources
          .claudeIndex(4242)
          .pipe(withEnv({ HOME: `${root}/home` }), Effect.flip, Effect.result)
        // Opened again before anything is checked, so the temporary folder can be removed whatever was found.
        yield* repo.run("chmod", ["755", sessions])
        const looked = yield* Effect.fromResult(lookedUp)
        expect(looked.lookup).toBe("~/.claude/sessions")
        expect(looked.reason).toMatch(/PermissionDenied/)
      })
    )
  )

  it.effect("reads a Codex thread's last name in the session index; with no database there is no row", () =>
    live(
      Effect.fnUntraced(function* (root): Effect.fn.Return<void, LookupFailed, SessionSources> {
        const sources = yield* SessionSources
        const env = withEnv({ HOME: `${root}/home` })
        const named = yield* sources.codexIndexName("codex-1").pipe(env)
        const unnamed = yield* sources.codexIndexName("codex-3").pipe(env)
        const row = yield* sources.codexRoot("codex-1").pipe(env)
        assertSome(named, "newer name")
        assertNone(unnamed)
        assertNone(row)
      })
    )
  )
})
