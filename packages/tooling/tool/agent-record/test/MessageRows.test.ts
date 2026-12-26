/**
 * Read the messages of invented transcripts. Each stands once, says where its words are, and is in a thread that every
 * session of it shares.
 *
 * @packageDocumentation
 */

import { layer } from "@effect/vitest"
import { assertEquals, assertNone, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Formatter from "effect/Formatter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { TranscriptPart } from "@beep/agent-record/ClaudeWitness"
import { readTranscript } from "@beep/agent-record/ClaudeWitness"
import { UnknownValue } from "@beep/schema/Wire"

import { makeCopyReader } from "../src/CopiedLines.task.ts"
import type { FileMessages, SessionPlace } from "../src/MessageRows.rules.ts"
import { messagesIn, placeSession, threadsOf } from "../src/MessageRows.rules.ts"
import { typed } from "./support/Messages.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"
import { part } from "./support/Stored.fixture.ts"

type Needs = Digest.Digest | Scope.Scope

interface Transcript {
  readonly file: string
  readonly lines: ReadonlyArray<object | string>
}

interface Stored extends TranscriptPart {
  readonly opened: Uint8Array
}

interface Read {
  readonly read: O.Option<FileMessages>
  readonly bytes: Uint8Array
}

/** The messages of each transcript, in the order given, with the bytes that hold them. */
const readAll = Effect.fnUntraced(function* (input: {
  readonly transcripts: ReadonlyArray<Transcript>
  readonly erased?: string
}): Effect.fn.Return<ReadonlyArray<Read>, S.SchemaError, Digest.Digest> {
  const files = yield* Effect.forEach(
    input.transcripts,
    Effect.fnUntraced(function* ({ file, lines }): Effect.fn.Return<Stored, S.SchemaError, Digest.Digest> {
      const texts = yield* Effect.forEach(
        lines,
        (line) => (Str.isString(line) ? Effect.succeed(line) : UnknownValue.FromJson.encodeEffect(line)),
        { concurrency: 1 }
      )
      const { segment, bytes } = yield* part({ file, text: `${A.join(texts, "\n")}\n`, from: 0 })
      return { segment, bytes: O.some(bytes), opened: bytes }
    }),
    { concurrency: 1 }
  )
  const refused = yield* refusedList({
    entries: input.erased === undefined ? [] : [refusedSession({ sessionId: input.erased })]
  })
  const readCopies = yield* makeCopyReader({
    refused: O.some(refused),
    open: (file) => Effect.succeed(A.filter(files, ({ segment }) => segment.file === file))
  })
  return yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (held): Effect.fn.Return<Read> {
      const lines = readTranscript([held])
      const copies = yield* readCopies({ segment: held.segment, lines })
      return { read: messagesIn({ lines, copies }), bytes: held.opened }
    }),
    { concurrency: 1 }
  )
})

const linesOf = (read: O.Option<FileMessages>) => O.match(read, { onNone: () => [], onSome: ({ lines }) => lines })
const messagesOf = (read: O.Option<FileMessages>) => A.flatMap(linesOf(read), ({ messages }) => messages)
const wordsOf = (read: O.Option<FileMessages>) =>
  read.pipe(
    messagesOf,
    A.map(({ text }) => text)
  )

layer(Digest.layerWebCrypto)("the messages of a transcript", (it) => {
  it.effect(
    "say who wrote them, where they stand and in which bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const [first] = yield* readAll({
        transcripts: [
          {
            file: "one.jsonl",
            lines: [
              typed({ session: "one", uuid: "a", says: "Où est la clé 🔑 ?", at: "2031-01-01T10:00:00Z" }),
              { type: "file-history-snapshot" },
              {
                type: "assistant",
                sessionId: "one",
                uuid: "b",
                message: { model: "sample-model", content: [{ type: "text", text: "Under the mat." }] }
              }
            ]
          }
        ]
      })
      const read = first?.read ?? O.none()
      const messages = messagesOf(read)
      deepStrictEqual(
        A.map(messages, ({ author, text, place, line }) => ({ by: author.kind, text: String(text), place, line })),
        [
          { by: "Person", text: "Où est la clé 🔑 ?", place: 0, line: O.some("a") },
          { by: "Agent", text: "Under the mat.", place: 1, line: O.some("b") }
        ]
      )
      const cut = yield* Effect.forEach(
        messages,
        ({ bytes }) =>
          UnknownValue.FromJson.decodeUnknownEffect(
            new TextDecoder().decode(first?.bytes.subarray(bytes.from, bytes.from + bytes.length))
          ),
        { concurrency: 1 }
      )
      deepStrictEqual(
        A.map(cut, (line) => P.hasProperty(line, "uuid") && line.uuid),
        ["a", "b"]
      )
    })
  )

  it.effect(
    "belong to the session whose sub-agent said them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const [first] = yield* readAll({
        transcripts: [
          { file: "one/subagents/agent-x.jsonl", lines: [typed({ session: "one", uuid: "a", says: "Look here" })] }
        ]
      })
      const said = messagesOf(first?.read ?? O.none())
      deepStrictEqual(
        A.map(said, ({ session, author }) => [session.sessionId, author.kind]),
        [["one", "OtherAgent"]]
      )
    })
  )

  it.effect(
    "belong to the session that their lines name where a sub-agent's file stands beside its parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const read = yield* readAll({
        transcripts: [{ file: "agent-x.jsonl", lines: [typed({ session: "one", uuid: "a", says: "Look here" })] }]
      })
      deepStrictEqual(
        A.map(
          A.flatMap(read, ({ read }) => messagesOf(read)),
          ({ session }) => session.sessionId
        ),
        ["one"]
      )
    })
  )

  it.effect(
    "have names of their own where a session's files hold lines without an id at the same place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const read = yield* readAll({
        transcripts: A.map(["one.jsonl", "one/subagents/agent-x.jsonl"], (file) => ({
          file,
          lines: [typed({ session: "one", says: "Look here" })]
        }))
      })
      const names = A.map(
        A.flatMap(read, ({ read }) => linesOf(read)),
        ({ name }) => name
      )
      assertEquals(A.dedupe(names).length, 2)
    })
  )

  it.effect(
    "leave out a line that another transcript holds, and one from an erased session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const transcripts = [
        { file: "one.jsonl", lines: [typed({ session: "one", uuid: "a", says: "Said first" })] },
        {
          file: "two.jsonl",
          lines: [
            typed({
              session: "two",
              uuid: "c",
              says: "Said first",
              from: { sessionId: "one", messageUuid: "a" }
            }),
            typed({ session: "two", uuid: "d", says: "Said next" })
          ]
        }
      ]
      const held = yield* readAll({ transcripts })
      const erased = yield* readAll({ transcripts: A.drop(transcripts, 1), erased: "one" })
      deepStrictEqual(
        A.map(held, ({ read }) => wordsOf(read)),
        [["Said first"], ["Said next"]]
      )
      deepStrictEqual(
        A.map(erased, ({ read }) => wordsOf(read)),
        [["Said next"]]
      )
    })
  )

  it.effect(
    "name every session that their line names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const copied = typed({
        session: "two",
        uuid: "b",
        says: "Said first",
        from: { sessionId: "fork", messageUuid: "a" }
      })
      const [first] = yield* readAll({
        transcripts: [{ file: "two.jsonl", lines: [{ ...copied, requestSessionId: "first" }] }]
      })
      const messages = messagesOf(first?.read ?? O.none())
      deepStrictEqual(
        A.map(messages, ({ behind }) => behind),
        [["first", "fork"]]
      )
    })
  )

  it.effect(
    "share a name where two sessions copied a line that is nowhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const copy = (session: string) => ({
        file: `${session}.jsonl`,
        lines: [
          typed({ session, uuid: session, says: "Lost", from: { sessionId: "gone", messageUuid: "a" } }),
          typed({ session, says: "Has no id" })
        ]
      })
      const read = yield* readAll({ transcripts: [copy("two"), copy("three")] })
      const names = A.map(
        A.flatMap(read, ({ read }) => linesOf(read)),
        ({ name }) => name
      )
      // The second copy of the lost line may be left out already. Either way one name stands for it.
      assertEquals(A.dedupe(names).length, 3)
    })
  )

  it.effect(
    "count each line that cannot be read, and no line of another kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const [first] = yield* readAll({
        transcripts: [
          {
            file: "one.jsonl",
            lines: [
              "{ broken",
              { type: "file-history-snapshot" },
              { type: "user", sessionId: 7, message: { content: "odd" } },
              typed({ session: "one", uuid: "a", says: "Fine" })
            ]
          }
        ]
      })
      deepStrictEqual(
        O.map(first?.read ?? O.none(), ({ unreadLines }) => unreadLines),
        O.some(2)
      )
    })
  )

  it.effect(
    "are kept once their lines are read, and what a tool answered is not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const answer = "A long answer of a tool"
      const lines = [
        typed({ session: "one", uuid: "a", says: "Look here" }),
        {
          type: "user",
          sessionId: "one",
          uuid: "b",
          timestamp: "2031-01-01T00:00:00Z",
          message: { content: [{ type: "tool_result", tool_use_id: "use", content: answer }] },
          toolUseResult: { agentId: "child", content: answer }
        }
      ]
      const texts = yield* Effect.forEach(lines, (line) => UnknownValue.FromJson.encodeEffect(line), { concurrency: 1 })
      const { segment, bytes } = yield* part({ file: "one.jsonl", text: `${A.join(texts, "\n")}\n`, from: 0 })
      const kept = Formatter.formatJson(readTranscript([{ segment, bytes: O.some(bytes) }]))
      assertTrue(Str.includes("Look here")(kept), kept)
      assertTrue(Str.includes('"agentId":"child"')(kept), kept)
      assertTrue(!Str.includes(answer)(kept), kept)
    })
  )

  it.effect(
    "are not looked for in a file that is no transcript",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const [first] = yield* readAll({
        transcripts: [{ file: "one/subagents/agent-x.meta.json", lines: [{ agentType: "sample" }] }]
      })
      assertNone(first?.read ?? O.none())
    })
  )
})

layer(Digest.layerWebCrypto)("the thread of a session", (it) => {
  const threadIn = (read: ReadonlyArray<Read>): HashMap.HashMap<string, string> => {
    const places = A.reduce(
      A.filterMap(
        read,
        Filter.fromPredicateOption(({ read }) => read)
      ),
      HashMap.empty<string, SessionPlace>(),
      (places, read) => placeSession({ places, read })
    )
    return places.pipe(
      threadsOf,
      A.map(({ session, thread }) => [session, thread] as const),
      HashMap.fromIterable
    )
  }

  it.effect(
    "is named by the session that began first, however its files are ordered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const said = (input: { readonly session: string; readonly at: string; readonly from?: string }) => ({
        file: `${input.session}.jsonl`,
        lines: [
          ...(input.from === undefined
            ? []
            : [
                typed({
                  session: input.session,
                  uuid: `${input.session}-copy`,
                  says: "Carried over",
                  at: "2031-01-01T00:00:00Z",
                  from: { sessionId: input.from, messageUuid: `${input.from}-own` }
                })
              ]),
          typed({ session: input.session, uuid: `${input.session}-own`, says: "Words", at: input.at })
        ]
      })
      const transcripts = [
        said({ session: "a-late", at: "2031-01-03T00:00:00Z", from: "z-early" }),
        said({ session: "z-early", at: "2031-01-02T00:00:00Z" }),
        said({ session: "alone", at: "2031-01-01T00:00:00Z" })
      ]
      const threads = A.map([transcripts, A.reverse(transcripts)], (ordered) =>
        Effect.map(readAll({ transcripts: ordered }), (read) => threadIn(read))
      )
      const expected = HashMap.make(["a-late", "z-early"], ["z-early", "z-early"], ["alone", "alone"])
      const found = yield* Effect.all(threads, { concurrency: 1 })
      deepStrictEqual(found, [expected, expected])
    })
  )

  it.effect(
    "joins two copies of a session that is nowhere, and that session never names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const copy = ({ session, day }: { readonly session: string; readonly day: string }) => ({
        file: `${session}.jsonl`,
        lines: [
          typed({ session, uuid: `${session}-1`, says: "Lost", from: { sessionId: "gone", messageUuid: "a" } }),
          typed({ session, uuid: `${session}-2`, says: "Kept", at: `2031-01-${day}T00:00:00Z` })
        ]
      })
      const read = yield* readAll({
        transcripts: [copy({ session: "two", day: "05" }), copy({ session: "three", day: "04" })]
      })
      deepStrictEqual(threadIn(read), HashMap.make(["two", "three"], ["three", "three"]))
    })
  )
})
