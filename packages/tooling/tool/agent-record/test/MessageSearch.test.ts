/**
 * Search invented messages by their words, as `agents search` does.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"

import type { MessagesUnreadable } from "@beep/agent-record-model/AgentRecord"
import { MessageQuery } from "@beep/agent-record-model/MessageSearch"
import type {
  EnrollmentUnreadable,
  RebuildStopped,
  RefusalsStopped,
  TransferStopped
} from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { makeMessageSearch } from "../src/MessageSearch.service.ts"
import { messagesTable, stageMessages } from "../src/Messages.task.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { searchCommand } from "../src/Search.command.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { keep, typed } from "./support/Messages.fixture.ts"
import { saidFailure } from "./support/Processes.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

type Needs = Command.Environment | Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope
type Fails =
  | CliError.CliError
  | Config.ConfigError
  | ConfigProvider.SourceError
  | EnrollmentUnreadable
  | MessagesUnreadable
  | PlatformError.PlatformError
  | RebuildStopped
  | RefusalsStopped
  | S.SchemaError
  | TransferStopped

/** A home folder whose store has the messages of the transcripts given, or has none gathered. */
const machineWith = Effect.fnUntraced(function* (
  files: O.Option<Parameters<typeof keep>[0]["files"]>
): Effect.fn.Return<
  {
    readonly folder: string
    readonly search: (args: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>, Fails, Command.Environment>
  },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const home = yield* fs.makeTempDirectoryScoped()
  const enrollment = yield* UnknownValue.FromJson.encodeEffect({
    person: "example",
    machine: "one",
    worker: "https://ingest.example.org",
    repositories: [{ repository: "invented/widgets", clones: ["/invented/widgets"] }]
  })
  yield* fs.makeDirectory(path.join(home, ".config", "agent-record"), { recursive: true })
  yield* fs.writeFileString(path.join(home, ".config", "agent-record", "enrollment.json"), enrollment)
  const folder = path.join(home, ".cache", "agent-record", "messages", "ingest.example.org")
  if (O.isSome(files)) {
    const data = path.join(home, "data")
    yield* keep({ data, files: files.value })
    const messages = yield* stageMessages(folder)
    yield* rebuild({ data, messages })
    yield* messages.commit
  }
  return {
    folder,
    search: (args) =>
      Command.runWith(searchCommand, { version: "0.0.0" })(args).pipe(
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home })),
        withLines,
        Effect.map(({ lines }) => A.flatMap(lines, (line) => Str.split(line, "\n")))
      )
  }
})

const has = (lines: ReadonlyArray<string>) => (words: string) => A.some(lines, Str.includes(words))

/** The lines that hold a message's words, which stand two spaces in and are not its session's. */
const said = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(lines, (line) => Str.startsWith("  ")(line) && !Str.startsWith("  session ")(line))

const gate = {
  file: "first.jsonl",
  lines: [
    typed({ session: "first", uuid: "a", says: "Open the G\u00e2te today", at: "2031-01-01T00:00:00Z" }),
    typed({ session: "first", uuid: "b", says: "open the door", at: "2031-01-02T00:00:00Z" }),
    typed({ session: "first", uuid: "c", says: "it's 100% done", at: "2031-01-03T00:00:00Z" }),
    typed({ session: "first", uuid: "d", says: "it is 100 times done", at: "2031-01-04T00:00:00Z" })
  ]
}

const noMessages =
  "none are gathered on this machine. Run `bun run beep agents build-briefings`, which gathers them, also after an erase took them away."
const damagedMessages =
  "their table on this machine is damaged. Run `bun run beep agents build-briefings` to gather them again."

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))("agents search", (it) => {
  it.effect(
    "finds the messages that hold every word, in any case or accent, with each character meant as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { search } = yield* machineWith(O.some([gate]))
      const both = yield* search(["open", "gate"])
      deepStrictEqual(said(both), ["  Open the G\u00e2te today"])
      assertTrue(has(both)("2031-01-01 00:00 UTC  person (TypedAtPrompt)"))
      assertTrue(has(both)("  session first"))
      assertTrue(has(both)("1 message found."))
      const percent = yield* search(["100%"])
      const quote = yield* search(["it's"])
      const wildcard = yield* search(["1_0"])
      deepStrictEqual(A.map([percent, quote, wildcard], said), [["  it's 100% done"], ["  it's 100% done"], []])
      assertTrue(has(wildcard)("No message holds all of these words."))
    })
  )

  it.effect(
    "shows the newest up to the limit and says how many there are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const lines = A.makeBy(21, (index) =>
        typed({
          session: "many",
          uuid: `line-${index}`,
          says: `deploy number ${index}`,
          at: `2031-01-${Str.padStart(2, "0")(String(index + 1))}T00:00:00Z`
        })
      )
      const undated =
        '{"type":"user","sessionId":"many","uuid":"none","entrypoint":"cli","message":{"content":"deploy some day"}}'
      const { search } = yield* machineWith(O.some([{ file: "many.jsonl", lines: [undated, ...lines] }]))
      const newest = yield* search(["deploy"])
      deepStrictEqual(said(newest).length, 20)
      deepStrictEqual(A.take(said(newest), 2), ["  deploy number 20", "  deploy number 19"])
      assertTrue(has(newest)("Showing the newest 20 of 22 messages."))
      const all = yield* search(["deploy", "--limit", "50"])
      deepStrictEqual(A.takeRight(said(all), 2), ["  deploy number 0", "  deploy some day"])
      assertTrue(has(all)("22 messages found."))
      const since = yield* search(["deploy", "--since", "2031-01-20"])
      deepStrictEqual(said(since), ["  deploy number 20", "  deploy number 19"])
    })
  )

  it.effect(
    "looks only at the kind of author and the session asked for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const answer = {
        type: "assistant",
        sessionId: "second",
        uuid: "f",
        timestamp: "2031-01-05T00:00:00Z",
        message: { id: "m", role: "assistant", content: [{ type: "text", text: "I open it" }] }
      }
      const { search } = yield* machineWith(
        O.some([
          gate,
          { file: "second.jsonl", lines: [typed({ session: "second", uuid: "e", says: "open up" }), answer] }
        ])
      )
      const byAgent = yield* search(["open", "--by", "agent"])
      const inSecond = yield* search(["open", "--session", "second"])
      deepStrictEqual(A.map([byAgent, inSecond], said), [["  I open it"], ["  I open it", "  open up"]])
    })
  )

  it.effect(
    "cuts a long message to the part around the first word, and prints nothing that acts on the terminal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const says = `${Str.repeat(200)("word ")}\u001b[31mthe needle\u001b[0m\nstands here ${Str.repeat(200)("tail ")}`
      const { search } = yield* machineWith(
        O.some([{ file: "long.jsonl", lines: [typed({ session: "long", uuid: "a", says })] }])
      )
      const cut = yield* search(["needle"])
      const full = yield* search(["needle", "--whole"])
      const part = A.join(said(cut), "\n")
      const whole = said(full)
      assertTrue(Str.includes("the needle[0m stands here")(part))
      assertTrue(Str.startsWith("  \u2026")(part) && Str.endsWith("\u2026")(part) && part.length < 310)
      assertTrue(!Str.includes("\u001b")(part) && !A.some(whole, Str.includes("\u001b")))
      deepStrictEqual(whole.length, 2)
    })
  )

  it.effect(
    "neither shows nor counts a session that the list refuses, of that sender only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { folder } = yield* machineWith(
        O.some([gate, { file: "gone.jsonl", lines: [typed({ session: "gone", uuid: "z", says: "open secret" })] }])
      )
      const query = MessageQuery.make({
        words: ["open"],
        by: O.none(),
        session: O.none(),
        since: O.none(),
        limit: 20
      })
      const foundWith = Effect.fnUntraced(function* (
        person: string
      ): Effect.fn.Return<readonly [number, ReadonlyArray<string>], Fails, Needs> {
        const refused = yield* refusedList({
          entries: [{ ...refusedSession({ sessionId: "gone" }), sender: { person, machine: "one" } }]
        })
        const { find } = yield* makeMessageSearch({ folder, refused })
        const { total, messages } = yield* find(query)
        return [total, A.map(messages, ({ message }) => message.text)]
      })
      const without = yield* foundWith("Invented")
      deepStrictEqual(without, [2, ["open the door", "Open the G\u00e2te today"]])
      const [total] = yield* foundWith("someone")
      deepStrictEqual(total, 3)
    })
  )

  it.effect(
    "tells a machine without messages from a search without a match, and says what is not searched",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const bare = yield* machineWith(O.none())
      const none = yield* bare.search(["open"]).pipe(Effect.result, Effect.map(saidFailure))
      assertFailure(none, { tag: "MessagesUnreadable", reason: noMessages })
      const damaged = yield* machineWith(O.some([gate]))
      const fs = yield* FileSystem.FileSystem
      const table = yield* messagesTable(damaged.folder)
      yield* fs.writeFileString(table, "no table")
      const unread = yield* damaged.search(["open"]).pipe(Effect.result, Effect.map(saidFailure))
      assertFailure(unread, { tag: "MessagesUnreadable", reason: damagedMessages })
      const broken = yield* machineWith(O.some([{ file: "bad.jsonl", lines: ["{broken"] }]))
      const lines = yield* broken.search(["open"])
      assertTrue(has(lines)("No message holds all of these words."))
      assertTrue(has(lines)("Codex, Grok and T3 Code's own table are not searched."))
      assertTrue(has(lines)("Lines that could not be read, so not searched: 1."))
    })
  )

  it.effect(
    "refuses a blank word, a day that is not on the calendar and a limit of nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { search } = yield* machineWith(O.some([gate]))
      const refused = yield* Effect.forEach(
        [[" "], [], ["open", "--since", "2031-02-30"], ["open", "--limit", "0"], ["open", "--session", ""]],
        (args) => search(args).pipe(Effect.result, Effect.map(Result.isFailure)),
        { concurrency: 1 }
      )
      deepStrictEqual(refused, [true, true, true, true, true])
    })
  )
})
