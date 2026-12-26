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
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"
import { part, store } from "./support/Stored.fixture.ts"

type Fails = S.SchemaError | PlatformError.PlatformError | RebuildStopped
type Needs = Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope

interface Transcript {
  readonly session: string
  readonly lines: ReadonlyArray<object>
  readonly machine?: string
}

/** A person's words. The session is the one that the line names, which a copy may have kept from its source. */
const asked = (input: { readonly uuid: string; readonly session: string; readonly from?: object }) => ({
  type: "user",
  uuid: input.uuid,
  sessionId: input.session,
  timestamp: "2031-01-01T10:00:00Z",
  message: { content: "invented" },
  ...(input.from === undefined ? {} : { forkedFrom: input.from })
})

/** An answer that costs tokens, or none where a copy had them set to zero. */
const answered = (input: {
  readonly uuid: string
  readonly session: string
  readonly tokens: number
  readonly from?: object
}) => ({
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

const resulted = (input: { readonly uuid: string; readonly session: string; readonly from?: object }) => ({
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
  for (const [index, { session, lines, machine = "one" }] of input.transcripts.entries()) {
    const texts = yield* Effect.forEach(lines, (line) => UnknownValue.FromJson.encodeEffect(line), { concurrency: 1 })
    const { segment, bytes } = yield* part({ file: `${session}.jsonl`, text: `${A.join(texts, "\n")}\n`, from: 0 })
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
        assertTrue(Str.endsWith(" Copied lines left out, since the session they come from holds them: 3.")(said), said)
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
          " Copied lines left out, since the session they come from holds them: 1. Copied lines counted where they stand, since their source is not here: 1."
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
    "keeps the lines of two transcripts that each call the other the source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { said } = yield* rebuilt({
        transcripts: [
          {
            session: "left",
            lines: [asked({ uuid: "l", session: "left", from: from({ session: "right", line: "r" }) })]
          },
          {
            session: "right",
            lines: [asked({ uuid: "r", session: "right", from: from({ session: "left", line: "l" }) })]
          }
        ]
      })
      assertTrue(Str.includes("(session 2, turn 2,")(said), said)
    })
  )
})

describe("What a rebuild says of copied lines", () => {
  it("says nothing where it met none", () => {
    assertEquals(copiesNotice({ repeated: 0, ofErased: 0, unresolved: 0 }), "")
  })
})
