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

import { RebuildStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { forgetMessages, stageMessages, whyUnwritten } from "../src/Messages.task.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { LocalWorker, eraseStore, onRoute, unavailable } from "./support/EraseStore.fixture.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { coverageKept, groupsKept, keep, messagesKept, typed } from "./support/Messages.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

type Needs =
  | LocalWorker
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
  SecureRandom.layerWebCrypto,
  LocalWorker.layer
)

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
    "keeps every message of three parts, and does not gather them all in one group",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      // Each of the first two fills a part by itself.
      const long = Str.repeat(8_000_000)("x")
      yield* keep({
        data,
        files: [
          { file: "first.jsonl", lines: [typed({ session: "first", uuid: "line-1", says: `one ${long}` })] },
          { file: "second.jsonl", lines: [typed({ session: "second", uuid: "line-2", says: `two ${long}` })] },
          { file: "third.jsonl", lines: [typed({ session: "third", uuid: "line-3", says: "six" })] }
        ]
      })
      const messages = yield* stageMessages(folder)
      yield* rebuild({ data, messages })
      yield* messages.commit
      const rows = yield* messagesKept(folder)
      const begun = A.map(rows, ([, session, text]) => [session, Str.slice(0, 3)(String(text))])
      deepStrictEqual(begun, [
        ["first", "one"],
        ["second", "two"],
        ["third", "six"]
      ])
      const groups = yield* groupsKept(folder)
      assertTrue(groups > 1)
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
    "says that its messages were removed when an erase takes its folder before they are written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      const messages = yield* stageMessages(folder)
      yield* forgetMessages(folder)
      const folded = yield* messages.fold({ repeated: 0, ofErased: 0, unresolved: 0 }).pipe(Effect.result)
      assertFailure(
        folded,
        RebuildStopped.make({
          reason:
            "The messages that this build had gathered were removed meanwhile, by an erase or by another build " +
            "that was published first. Nothing was published. Run this again."
        })
      )
    })
  )

  it("tells too little memory from too little disk, and repeats nothing of what the engine said", () => {
    const why = (engine: string) => whyUnwritten({ engine, isThere: true })
    const memory = why("Error: Out of Memory Error: could not allocate block of size 256.0 KiB for private words")
    const spill = why("Error: Out of Memory Error: failed to offload. See the 'max_temp_directory_size' setting.")
    const disk = why("Error: IO Error: No space left on device")
    assertTrue(Str.includes("More free space does not help.")(memory))
    assertTrue(!Str.includes("private words")(memory))
    assertTrue(Str.includes("Check the free space")(disk))
    deepStrictEqual(spill, disk)
  })

  it.effect(
    "removes what a build that began earlier left once its own table is in place, and not what a later one gathers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const folder = `${data}/messages`
      yield* fs.makeDirectory(`${folder}/.stage-killed`, { recursive: true })
      const scope = yield* Scope.make()
      const messages = yield* stageMessages(folder).pipe(Scope.provide(scope))
      yield* fs.makeDirectory(`${folder}/.stage-later`)
      yield* messages.fold({ repeated: 0, ofErased: 0, unresolved: 0 })
      yield* messages.commit
      yield* Scope.close(scope, Exit.void)
      const left = yield* builds(folder)
      deepStrictEqual(left, [".stage-later"])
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

/** A Worker that does not confirm the publication, so that an erase stops with its journal open. */
const stopsAtPublication = onRoute({
  method: "PUT",
  path: "/rebuild/current",
  change: ({ request }) => request.pipe(unavailable, Effect.succeed)
})
const unpublished = {
  tag: "RebuildStopped",
  reason: "Could not confirm publication of the Witness generation. Check the Worker and retry."
}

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
      const stopped = yield* store.erase({ args: erasing, onTheWay: stopsAtPublication })
      assertFailure(stopped.value, unpublished)
      const isLeft = yield* fs.exists(store.messages)
      assertTrue(!isLeft)
      const resumed = yield* store.erase({ args: erasing })
      assertSuccess(resumed.value, undefined)
      const rows = yield* messagesKept(store.messages)
      deepStrictEqual(rows, [["keep", "keep", "words of keep"]])
    }),
    120_000
  )

  it.effect(
    "leaves out what another session copied when it goes on without the list and without the sender's name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      yield* store.setUp.pipe(Effect.orDie)
      const kept = yield* fileOf("keep")
      const from = { sessionId: "session", messageUuid: "line-of-session" }
      const copied = typed({ session: "keep", uuid: "line-1", says: "words of session", from })
      const copy = yield* UnknownValue.FromJson.encodeEffect(copied)
      const files = [yield* fileOf("session"), { ...kept, text: `${copy}\n${kept.text}` }]
      yield* store.plant({ machine: "one", files })
      const stopped = yield* store.erase({ args: erasing, onTheWay: stopsAtPublication })
      assertFailure(stopped.value, unpublished)
      yield* fs.remove(store.copy)
      const resumed = yield* store.erase({ args: erasing })
      assertSuccess(resumed.value, undefined)
      const rows = yield* messagesKept(store.messages)
      deepStrictEqual(rows, [["keep", "keep", "words of keep"]])
      const { copiesOfErased } = yield* coverageKept(store.messages)
      deepStrictEqual(copiesOfErased, 1)
    }),
    120_000
  )
})
