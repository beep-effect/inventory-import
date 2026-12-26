/**
 * Rebuild from invented transcripts that begin with lines of one another. A line counts once wherever its copies stand,
 * and no words go missing with a source that is not here.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it, layer } from "@effect/vitest"
import { assertEquals, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RebuildStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { copiesNotice } from "../src/CopiedLines.rules.ts"
import { openParquet } from "../src/Parquet.task.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { packSegment } from "../src/SegmentBytes.rules.ts"
import { typed } from "./support/Messages.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"
import { part, store } from "./support/Stored.fixture.ts"

type Fails = S.SchemaError | PlatformError.PlatformError | RebuildStopped
type Needs = Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope

interface Transcript {
  readonly session: string
  /** The place under the projects folder, where it is not the session's own transcript. */
  readonly file?: string
  readonly lines: ReadonlyArray<object>
  readonly machine?: string
}

type Said = Omit<Parameters<typeof typed>[0], "says">

/** A person's words. The session is the one that the line names, which a copy may have kept from its source. */
const asked = (input: Said) => typed({ ...input, says: "invented" })

/** An answer that costs tokens, or none where a copy had them set to zero. */
const answered = (input: Said & { readonly tokens: number }) => ({
  ...asked(input),
  type: "assistant",
  message: {
    id: "answer",
    model: "sample-model",
    usage: {
      input_tokens: input.tokens,
      output_tokens: input.tokens,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0
    },
    content: [{ type: "tool_use", name: "Read", id: "use" }]
  }
})

const resulted = (input: Said) => ({
  ...asked(input),
  message: { content: [{ type: "tool_result", tool_use_id: "use", is_error: false }] }
})

const from = ({ session, line }: { readonly session: string; readonly line: string }) => ({
  sessionId: session,
  messageUuid: line
})

/** Store each transcript as a run of its own, in the order given, rebuild, and read what was said and the tables. */
const rebuilt = Effect.fnUntraced(function* (input: {
  readonly transcripts: ReadonlyArray<Transcript>
  readonly erased?: string
}): Effect.fn.Return<
  { readonly said: string; readonly rows: (sql: string) => Effect.Effect<ReadonlyArray<ReadonlyArray<unknown>>> },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const data = yield* fs.makeTempDirectoryScoped()
  for (const [index, { session, lines, file = `${session}.jsonl`, machine = "one" }] of input.transcripts.entries()) {
    const texts = yield* Effect.forEach(lines, (line) => UnknownValue.FromJson.encodeEffect(line), { concurrency: 1 })
    const { segment, bytes } = yield* part({ file, text: `${A.join(texts, "\n")}\n`, from: 0 })
    const run = `2031-01-01T00-00-00-000Z-00000${index + 1}`
    yield* store({ data, segment, run, machine, stored: packSegment(bytes) })
  }
  const refused = yield* refusedList({
    entries: input.erased === undefined ? [] : [refusedSession({ sessionId: input.erased })]
  })
  const said = yield* rebuild({ data, refused })
  const connection = yield* openParquet()
  const rows = (sql: string) =>
    Effect.promise(() => connection.runAndReadAll(Str.replaceAll("{tables}", `${data}/tables`)(sql))).pipe(
      Effect.map((read) => read.getRows())
    )
  return { said, rows }
})

const source: Transcript = {
  session: "source",
  lines: [
    asked({ uuid: "s1", session: "source" }),
    answered({ uuid: "s2", session: "source", tokens: 5 }),
    resulted({ uuid: "s3", session: "source" })
  ]
}
/** The source's lines as a fork holds them: new names, each with the line it repeats, and no usage. */
const fork: Transcript = {
  session: "fork",
  lines: [
    asked({ uuid: "f1", session: "fork", from: from({ session: "source", line: "s1" }) }),
    answered({ uuid: "f2", session: "fork", tokens: 0, from: from({ session: "source", line: "s2" }) }),
    resulted({ uuid: "f3", session: "fork", from: from({ session: "source", line: "s3" }) }),
    asked({ uuid: "f4", session: "fork" })
  ]
}

const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)
layer(services)("Copied lines in a rebuild", (it) => {
  it.effect(
    "counts a line, its answer and its tool use once, whichever of the two transcripts was stored first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      for (const transcripts of [
        [source, fork],
        [fork, source]
      ]) {
        const { said, rows } = yield* rebuilt({ transcripts })
        assertTrue(Str.includes("Read 2 sessions (session 2, turn 4, modelCall 1, toolCall 1,")(said), said)
        assertTrue(Str.includes("with 0 unread rows.")(said), said)
        assertTrue(Str.endsWith(" Copied lines left out, since another transcript holds them: 3.")(said), said)
        const turns = yield* rows(
          "SELECT session.sessionId, turn::INTEGER FROM read_parquet('{tables}/turn/*/*.parquet') ORDER BY 1, 2"
        )
        deepStrictEqual(turns, [
          ["fork", 3],
          ["source", 0],
          ["source", 1],
          ["source", 2]
        ])
      }
    })
  )

  it.effect(
    "counts a line once along a chain of copies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said } = yield* rebuilt({
        transcripts: [
          {
            session: "third",
            lines: [asked({ uuid: "t1", session: "third", from: from({ session: "fork", line: "f1" }) })]
          },
          fork,
          source
        ]
      })
      assertTrue(Str.includes("Read 3 sessions (session 3, turn 4,")(said), said)
      assertTrue(Str.endsWith("holds them: 4.")(said), said)
    })
  )

  it.effect(
    "keeps one copy of a line whose source is not here, until the source is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const copyIn = (session: string): Transcript => ({
        session,
        lines: [asked({ uuid: `${session}-1`, session, from: from({ session: "source", line: "s1" }) })]
      })
      const alone = yield* rebuilt({ transcripts: [copyIn("one"), copyIn("two")] })
      assertTrue(Str.includes("(session 2, turn 1,")(alone.said), alone.said)
      assertTrue(
        Str.endsWith(
          " Copied lines left out, since another transcript holds them: 1. Copied lines counted where they stand, since their source is not here: 1."
        )(alone.said),
        alone.said
      )
      const complete = yield* rebuilt({ transcripts: [copyIn("one"), copyIn("two"), source] })
      assertTrue(Str.includes("(session 3, turn 3,")(complete.said), complete.said)
      assertTrue(Str.endsWith("holds them: 2.")(complete.said), complete.said)
    })
  )

  it.effect(
    "gives a repeated line that names no source to the session it still names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said, rows } = yield* rebuilt({
        transcripts: [
          {
            session: "later",
            lines: [asked({ uuid: "s1", session: "source" }), asked({ uuid: "l1", session: "later" })]
          },
          source
        ]
      })
      assertTrue(Str.includes("(session 2, turn 4,")(said), said)
      const turns = yield* rows(
        "SELECT turn::INTEGER FROM read_parquet('{tables}/turn/*/*.parquet') WHERE session.sessionId = 'later'"
      )
      deepStrictEqual(turns, [[1]])
    })
  )

  it.effect(
    "takes an answer that another session asked for as a copy, which goes with that session when it is erased",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const copied = { ...answered({ uuid: "s2", session: "later", tokens: 5 }), requestSessionId: "source" }
      const later: Transcript = { session: "later", lines: [copied, asked({ uuid: "l1", session: "later" })] }
      const held = yield* rebuilt({ transcripts: [source, later] })
      assertTrue(Str.includes("(session 2, turn 4, modelCall 1, toolCall 1,")(held.said), held.said)
      const erased = yield* rebuilt({ transcripts: [later], erased: "source" })
      assertTrue(Str.includes("(session 1, turn 1, modelCall 0, toolCall 0,")(erased.said), erased.said)
      assertTrue(Str.endsWith(" Copied lines of erased sessions left out: 1.")(erased.said), erased.said)
      const forked = { ...copied, forkedFrom: from({ session: "middle", line: "m2" }) }
      const last: Transcript = { session: "later", lines: [forked, asked({ uuid: "l1", session: "later" })] }
      const through = yield* rebuilt({ transcripts: [last], erased: "source" })
      assertTrue(Str.includes("(session 1, turn 1, modelCall 0, toolCall 0,")(through.said), through.said)
      assertTrue(Str.endsWith(" Copied lines of erased sessions left out: 1.")(through.said), through.said)
    })
  )

  it.effect(
    "keeps the result of a copied tool use where the source stopped before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said, rows } = yield* rebuilt({
        transcripts: [
          { session: "source", lines: A.take(source.lines, 2) },
          { session: "fork", lines: [...A.take(fork.lines, 2), resulted({ uuid: "f3", session: "fork" })] }
        ]
      })
      assertTrue(Str.includes("with 0 unread rows.")(said), said)
      const uses = yield* rows(
        "SELECT session.sessionId, failed.kind FROM read_parquet('{tables}/toolCall/*/*.parquet') ORDER BY 1"
      )
      deepStrictEqual(uses, [
        ["fork", "Known"],
        ["source", "Unknown"]
      ])
    })
  )

  it.effect(
    "leaves out what was copied from an erased session and says how much, whichever machine sent the copy",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      for (const machine of ["one", "two"]) {
        const { said } = yield* rebuilt({ transcripts: [{ ...fork, machine }], erased: "source" })
        assertTrue(Str.includes("Read 1 session (session 1, turn 1, modelCall 0, toolCall 0,")(said), said)
        assertTrue(Str.endsWith(" Copied lines of erased sessions left out: 3.")(said), said)
      }
    })
  )

  it.effect(
    "keeps the session of a transcript that holds copies alone, and calls nothing in it unread",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said } = yield* rebuilt({
        transcripts: [source, { session: "fork", lines: A.take(fork.lines, 3) }]
      })
      assertTrue(Str.includes("Read 2 sessions (session 2, turn 3,")(said), said)
      assertTrue(Str.includes("with 0 unread rows.")(said), said)
    })
  )

  it.effect(
    "takes no cost from a copied answer that lost it, and keeps the cost on the answer's last line that counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const copied = from({ session: "source", line: "s2" })
      const alone = yield* rebuilt({
        transcripts: [{ session: "fork", lines: [answered({ uuid: "f2", session: "fork", tokens: 0, from: copied })] }]
      })
      assertTrue(Str.includes("(session 1, turn 1, modelCall 0, toolCall 1,")(alone.said), alone.said)
      assertTrue(Str.includes("with 0 unread rows.")(alone.said), alone.said)
      const both = yield* rebuilt({
        transcripts: [
          source,
          {
            session: "fork",
            lines: [
              answered({ uuid: "f1", session: "fork", tokens: 7 }),
              answered({ uuid: "f2", session: "fork", tokens: 5, from: copied })
            ]
          }
        ]
      })
      const costs = yield* both.rows(
        "SELECT session.sessionId, turn::INTEGER, usage.input::INTEGER FROM read_parquet('{tables}/modelCall/*/*.parquet') ORDER BY 1"
      )
      deepStrictEqual(costs, [
        ["fork", 0, 7],
        ["source", 1, 5]
      ])
    })
  )

  it.effect(
    "counts a line once among transcripts that name each other as the source in a ring",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const names = ["left", "right", "third"]
      for (const ring of [A.take(names, 2), names]) {
        const inRing = A.map(ring, (session, place): Transcript => {
          const next = ring[(place + 1) % ring.length] ?? session
          return { session, lines: [asked({ uuid: "l", session, from: from({ session: next, line: "l" }) })] }
        })
        const outside = asked({ uuid: "o", session: "outside", from: from({ session: "right", line: "l" }) })
        const { said } = yield* rebuilt({ transcripts: [...inRing, { session: "outside", lines: [outside] }] })
        assertTrue(Str.includes(`(session ${ring.length + 1}, turn 1,`)(said), said)
      }
    })
  )

  it.effect(
    "writes nothing of an erased session where a transcript holds only its lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said } = yield* rebuilt({
        transcripts: [{ session: "fork", lines: A.take(fork.lines, 3) }],
        erased: "source"
      })
      assertTrue(Str.includes("Read 0 sessions (session 0, turn 0, modelCall 0, toolCall 0,")(said), said)
      assertTrue(Str.includes("with 0 unread rows.")(said), said)
    })
  )

  it.effect(
    "writes nothing of an erased session's tool use where its result was written in the copy",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said } = yield* rebuilt({
        transcripts: [
          { session: "fork", lines: [...A.take(fork.lines, 2), resulted({ uuid: "f3", session: "fork" })] }
        ],
        erased: "source"
      })
      assertTrue(Str.includes("Read 1 session (session 1, turn 1, modelCall 0, toolCall 0,")(said), said)
    })
  )

  it.effect(
    "leaves out a copy of a copy where the first session was erased",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const third = asked({ uuid: "t1", session: "third", from: from({ session: "fork", line: "f1" }) })
      const { said } = yield* rebuilt({
        transcripts: [fork, { session: "third", lines: [third] }],
        erased: "source"
      })
      assertTrue(Str.includes("Read 1 session (session 1, turn 1,")(said), said)
      assertTrue(Str.endsWith(" Copied lines of erased sessions left out: 4.")(said), said)
    })
  )

  it.effect(
    "counts a tool use once where its source holds the result and the copy wrote another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said } = yield* rebuilt({
        transcripts: [
          source,
          { session: "fork", lines: [...A.take(fork.lines, 2), resulted({ uuid: "f3", session: "fork" })] }
        ]
      })
      assertTrue(Str.includes("(session 2, turn 4, modelCall 1, toolCall 1,")(said), said)
    })
  )

  it.effect(
    "counts what an answer cost once where its source is not here, wherever a copy still has it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const answerIn = (input: {
        readonly session: string
        readonly costs: ReadonlyArray<readonly [line: string, tokens: number]>
      }): Transcript => ({
        session: input.session,
        lines: A.map(input.costs, ([line, tokens]) =>
          answered({
            uuid: `${input.session}-${line}`,
            session: input.session,
            tokens,
            from: from({ session: "source", line })
          })
        )
      })
      const costs = (transcripts: ReadonlyArray<Transcript>) =>
        rebuilt({ transcripts }).pipe(
          Effect.flatMap(({ rows }) =>
            rows(
              "SELECT session.sessionId, turn::INTEGER, usage.input::INTEGER FROM read_parquet('{tables}/modelCall/*/*.parquet') ORDER BY 1"
            )
          )
        )
      const cleared = yield* costs([
        answerIn({ session: "one", costs: [["s2", 0]] }),
        answerIn({ session: "two", costs: [["s2", 5]] })
      ])
      deepStrictEqual(cleared, [["two", 0, 5]])
      const spread = yield* costs([
        answerIn({ session: "one", costs: [["s2", 5]] }),
        answerIn({
          session: "two",
          costs: [
            ["s2", 5],
            ["s3", 5]
          ]
        })
      ])
      deepStrictEqual(spread, [["one", 0, 5]])
    })
  )

  it.effect(
    "says that the progress of a sub-agent has no call here where the call counts in the source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const spawned = (input: Said) => ({
        ...answered({ ...input, tokens: 5 }),
        message: { content: [{ type: "tool_use", name: "Agent", id: "use" }] }
      })
      const progress = {
        type: "progress",
        uuid: "p1",
        sessionId: "fork",
        timestamp: "2031-01-01T10:00:00Z",
        parentToolUseID: "use",
        data: { type: "agent_progress", agentId: "child" }
      }
      const { said } = yield* rebuilt({
        transcripts: [
          { session: "source", lines: [spawned({ uuid: "s2", session: "source" })] },
          {
            session: "fork",
            lines: [spawned({ uuid: "f2", session: "fork", from: from({ session: "source", line: "s2" }) }), progress]
          }
        ]
      })
      // The source has two of its own: no usage, and no child.
      assertTrue(Str.includes("with 3 unread rows.")(said), said)
    })
  )

  it.effect(
    "describes a session by the lines written in it, not by those copied into it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const before = { timestamp: "2030-12-31T10:00:00Z", cwd: "/sample/source", gitBranch: "source-branch" }
      const written = { cwd: "/sample/fork", gitBranch: "fork-branch" }
      const first: Transcript = {
        session: "source",
        lines: A.map(source.lines, (line) => ({ ...line, ...before }))
      }
      const second: Transcript = {
        session: "fork",
        lines: [
          ...A.map(A.take(fork.lines, 3), (line) => ({ ...line, ...before })),
          { ...asked({ uuid: "f4", session: "fork" }), ...written }
        ]
      }
      for (const transcripts of [[first, second], [second]]) {
        const { rows } = yield* rebuilt({ transcripts })
        const described = yield* rows(
          "SELECT date::VARCHAR, worktree.value, branch.value, settings.modelAnswered.kind FROM read_parquet('{tables}/session/*/*.parquet', hive_partitioning = true) WHERE session.sessionId = 'fork'"
        )
        deepStrictEqual(described, [["2031-01-01", "/sample/fork", "fork-branch", "Unknown"]])
      }
    })
  )

  it.effect(
    "looks for the source of a sub-agent's line at the same place under the other session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const copy = asked({ uuid: "b1", session: "fork", from: from({ session: "source", line: "a1" }) })
      const { said } = yield* rebuilt({
        transcripts: [
          { session: "fork", file: "fork/subagents/agent-x.jsonl", lines: [copy] },
          {
            session: "source",
            file: "source/subagents/agent-x.jsonl",
            lines: [asked({ uuid: "a1", session: "source" })]
          }
        ]
      })
      assertTrue(Str.includes("(session 2, turn 1,")(said), said)
      assertTrue(Str.endsWith("holds them: 1.")(said), said)
    })
  )

  it.effect(
    "takes nothing in a sub-agent's transcript beside its session's for a copy, unless that session was erased",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const beside: Transcript = {
        session: "source",
        file: "agent-1.jsonl",
        lines: [{ ...asked({ uuid: "a1", session: "source" }), isSidechain: true }]
      }
      const { said, rows } = yield* rebuilt({ transcripts: [beside] })
      assertTrue(Str.includes("(session 1, turn 1,")(said), said)
      assertTrue(!Str.includes("Copied lines")(said), said)
      const named = yield* rows("SELECT session.sessionId FROM read_parquet('{tables}/turn/*/*.parquet')")
      deepStrictEqual(named, [["source"]])
      const erased = yield* rebuilt({ transcripts: [beside], erased: "source" })
      assertTrue(Str.includes("Read 0 sessions")(erased.said), erased.said)
    })
  )
})

describe("What a rebuild says of copied lines", () => {
  it("says nothing where it met none", () => {
    assertEquals(copiesNotice({ repeated: 0, ofErased: 0, unresolved: 0 }), "")
  })
})
