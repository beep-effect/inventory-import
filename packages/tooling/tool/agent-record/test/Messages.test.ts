/**
 * Keep the messages of invented transcripts in one private table, and take from it what an erase removes.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as TestClock from "effect/testing/TestClock"

import type { RebuildStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { forgetMessages, stageMessages } from "../src/Messages.task.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { eraseStore, onRoute, unavailable } from "./support/EraseStore.fixture.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { coverageKept, messagesKept } from "./support/Messages.fixture.ts"
import { runNamed } from "./support/Queue.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"
import { part, store } from "./support/Stored.fixture.ts"

type Needs =
  | Command.Environment
  | Digest.Digest
  | SecureRandom.SecureRandom
  | HttpClient.HttpClient
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope
type Fails = PlatformError.PlatformError | S.SchemaError | RebuildStopped

const services = Layer.mergeAll(
  NodeServices.layer,
  FetchHttpClient.layer,
  Digest.layerWebCrypto,
  SecureRandom.layerWebCrypto
)

interface Copied {
  readonly sessionId: string
  readonly messageUuid: string
}

/** What a person typed at the prompt. */
const typed = (input: {
  readonly session: string
  readonly uuid: string
  readonly says: string
  readonly from?: Copied
}) => ({
  type: "user",
  sessionId: input.session,
  uuid: input.uuid,
  entrypoint: "cli",
  timestamp: "2031-01-01T00:00:00Z",
  message: { role: "user", content: input.says },
  ...(input.from === undefined ? {} : { forkedFrom: input.from })
})

/** Leave each transcript in the outbox as a run of its own. */
const keep = Effect.fnUntraced(function* (input: {
  readonly data: string
  readonly files: ReadonlyArray<{ readonly file: string; readonly lines: ReadonlyArray<object | string> }>
}): Effect.fn.Return<void, Fails, Digest.Digest | FileSystem.FileSystem | Path.Path> {
  yield* Effect.forEach(
    input.files,
    Effect.fnUntraced(function* (
      { file, lines },
      index
    ): Effect.fn.Return<void, Fails, Digest.Digest | FileSystem.FileSystem | Path.Path> {
      const texts = yield* Effect.forEach(
        lines,
        (line) => (Str.isString(line) ? Effect.succeed(line) : UnknownValue.FromJson.encodeEffect(line)),
        { concurrency: 1 }
      )
      const { segment, bytes } = yield* part({ file, text: `${A.join(texts, "\n")}\n`, from: 0 })
      yield* store({ data: input.data, run: runNamed(index + 1), machine: "one", segment, stored: bytes })
    }),
    { concurrency: 1, discard: true }
  )
})

const builds = (folder: string) =>
  FileSystem.FileSystem.pipe(
    Effect.flatMap((fs) => fs.readDirectory(folder)),
    Effect.map(A.filter(Str.startsWith(".stage-")))
  )

layer(services)("the private table of messages", (it) => {
  it.effect(
    "holds each message once, with odd characters, in the thread that a copied line joins",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages [of] one`
      const copied = { sessionId: "first", messageUuid: "line-1" }
      yield* keep({
        data,
        files: [
          {
            file: "first.jsonl",
            lines: [
              typed({ session: "first", uuid: "line-1", says: "open the gate" }),
              typed({ session: "first", uuid: "line-2", says: "it's 100% \u0000 r\u00e9sum\u00e9 \u{1F600}" }),
              '{"type":"user","sessionId":"first","uuid":"line-3","entrypoint":"cli","message":{"content":"half \\ud83d a pair"}}',
              "{broken"
            ]
          },
          {
            file: "second.jsonl",
            lines: [
              typed({ session: "second", uuid: "line-4", says: "open the gate", from: copied }),
              typed({ session: "second", uuid: "line-5", says: "and close it" })
            ]
          },
          { file: "other.jsonl", lines: [typed({ session: "other", uuid: "line-6", says: "something else" })] }
        ]
      })
      const messages = yield* stageMessages(folder)
      yield* rebuild({ data, messages })
      yield* messages.commit
      const rows = yield* messagesKept(folder)
      const [thread] = A.map(rows, ([name]) => name)
      deepStrictEqual(rows, [
        [thread, "first", "open the gate"],
        [thread, "first", "it's 100% \ufffd r\u00e9sum\u00e9 \u{1F600}"],
        [thread, "first", "half \ufffd a pair"],
        ["other", "other", "something else"],
        [thread, "second", "and close it"]
      ])
      const { builtAt, unreadLines, unresolvedCopies, copiesOfErased } = yield* coverageKept(folder)
      deepStrictEqual(DateTime.formatIso(builtAt), "1970-01-01T00:00:00.000Z")
      deepStrictEqual([unreadLines, unresolvedCopies, copiesOfErased], [1, 0, 0])
    })
  )

  it.effect(
    "leaves out a refused session with its sub-agent, and counts a line that another session copied from it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      const copied = { sessionId: "erased", messageUuid: "line-1" }
      yield* keep({
        data,
        files: [
          { file: "erased.jsonl", lines: [typed({ session: "erased", uuid: "line-1", says: "gone" })] },
          {
            file: "erased/subagents/agent-a.jsonl",
            lines: [typed({ session: "erased", uuid: "line-2", says: "gone as well" })]
          },
          {
            file: "stays.jsonl",
            lines: [
              typed({ session: "stays", uuid: "line-3", says: "gone", from: copied }),
              typed({ session: "stays", uuid: "line-4", says: "still here" })
            ]
          }
        ]
      })
      const refused = yield* refusedList({
        entries: [{ ...refusedSession({ sessionId: "erased" }), sender: { person: "invented", machine: "one" } }]
      })
      const messages = yield* stageMessages(folder)
      yield* rebuild({ data, refused, messages })
      yield* messages.commit
      const rows = yield* messagesKept(folder)
      deepStrictEqual(rows, [["stays", "stays", "still here"]])
      const { copiesOfErased } = yield* coverageKept(folder)
      deepStrictEqual(copiesOfErased, 1)
    })
  )

  it.effect(
    "gives a store without a message a table that says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      const messages = yield* stageMessages(folder)
      yield* messages.fold({ repeated: 0, ofErased: 0, unresolved: 0 })
      yield* messages.commit
      const rows = yield* messagesKept(folder)
      deepStrictEqual(rows, [])
      const { unreadLines } = yield* coverageKept(folder)
      deepStrictEqual(unreadLines, 0)
    })
  )

  it.effect(
    "keeps the table in use when a build ends without its commit, and nothing of that build",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      yield* keep({
        data,
        files: [{ file: "first.jsonl", lines: [typed({ session: "first", uuid: "line-1", says: "before" })] }]
      })
      const build = Effect.fnUntraced(function* (): Effect.fn.Return<
        Effect.Success<ReturnType<typeof stageMessages>>,
        Fails,
        Needs
      > {
        const messages = yield* stageMessages(folder)
        yield* rebuild({ data, messages })
        return messages
      })
      yield* build().pipe(
        Effect.flatMap(({ commit }) => commit),
        Effect.scoped
      )
      yield* Effect.scoped(build())
      const rows = yield* messagesKept(folder)
      deepStrictEqual(rows, [["first", "first", "before"]])
      const left = yield* builds(folder)
      deepStrictEqual(left, [])
    })
  )

  it.effect(
    "cannot put messages back that were removed while it gathered them, and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      const messages = yield* stageMessages(folder)
      yield* messages.fold({ repeated: 0, ofErased: 0, unresolved: 0 })
      yield* forgetMessages(folder)
      const { lines } = yield* withLines(messages.commit)
      assertTrue(A.some(lines, Str.includes("because an erase removed them meanwhile")))
      const isBack = yield* fs.exists(folder)
      assertTrue(!isBack)
    })
  )

  it.effect(
    "removes the folder that a killed build left a day ago, and not the one of a build at work",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      const now = Date.UTC(2031, 0, 3)
      yield* TestClock.setTime(now)
      const days = (n: number) => (now - n * 86_400_000) / 1000
      yield* fs.makeDirectory(`${folder}/.stage-old`, { recursive: true })
      yield* fs.makeDirectory(`${folder}/.stage-young`, { recursive: true })
      yield* fs.utimes(`${folder}/.stage-old`, days(2), days(2))
      yield* fs.utimes(`${folder}/.stage-young`, days(0.5), days(0.5))
      const scope = yield* Scope.make()
      yield* stageMessages(folder).pipe(Scope.provide(scope))
      yield* Scope.close(scope, Exit.void)
      const left = yield* builds(folder)
      deepStrictEqual(left, [".stage-young"])
    })
  )
})

/** The file of an invented session, with one message that a person typed. */
const fileOf = (session: string) =>
  pipe(
    typed({ session, uuid: `line-of-${session}`, says: `words of ${session}` }),
    UnknownValue.FromJson.encodeEffect,
    Effect.map((line) => ({ file: `${session}.jsonl`, text: `${line}\n` }))
  )
const erasing = ["--session", "session", "--reason", "fixture cleanup"]

layer(services)("an erase and the private table of messages", (it) => {
  it.effect(
    "removes the messages of this machine when it begins, and keeps those of the other sessions when it ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      yield* store.setUp.pipe(Effect.orDie)
      const files = [yield* fileOf("session"), yield* fileOf("keep")]
      yield* store.plant({ machine: "one", files })
      const messages = yield* stageMessages(store.messages)
      yield* messages.fold({ repeated: 0, ofErased: 0, unresolved: 0 })
      yield* messages.commit
      const stopped = yield* store.erase({
        args: erasing,
        onTheWay: onRoute({
          method: "PUT",
          path: "/rebuild/current",
          change: ({ request }) => request.pipe(unavailable, Effect.succeed)
        })
      })
      assertFailure(stopped.value, {
        tag: "RebuildStopped",
        reason: "Could not confirm publication of the Witness generation. Check the Worker and retry."
      })
      const isLeft = yield* fs.exists(store.messages)
      assertTrue(!isLeft)
      const resumed = yield* store.erase({ args: erasing })
      assertSuccess(resumed.value, undefined)
      const rows = yield* messagesKept(store.messages)
      deepStrictEqual(rows, [["keep", "keep", "words of keep"]])
    }),
    120_000
  )
})
