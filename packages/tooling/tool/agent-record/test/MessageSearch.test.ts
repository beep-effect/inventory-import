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
  TransferStopped,
  ViewStopped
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
  | ViewStopped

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
    "finds a word whose small letters differ from those of its capitals, either way round",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      // Each two that follow one another are one word.
      const words = [
        "\u039f\u0394\u039f\u03a3",
        "\u03bf\u03b4\u03bf\u03c2",
        "Stra\u00dfe",
        "STRASSE",
        "\u0131\u015f\u0131k",
        "ISIK",
        "5 \u00b5s",
        "5 \u039cS"
      ]
      const lines = A.map(words, (says) => typed({ session: "letters", uuid: says, says }))
      const { search } = yield* machineWith(O.some([{ file: "letters.jsonl", lines }]))
      const counts = yield* Effect.forEach(
        words,
        (word) => search([word]).pipe(Effect.map((found) => said(found).length)),
        { concurrency: 1 }
      )
      deepStrictEqual(counts, [2, 2, 2, 2, 2, 2, 2, 2])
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
    "finds words that stand together across the end of a line or two spaces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const says = "Leave the\n  gate  alone"
      const { search } = yield* machineWith(
        O.some([{ file: "wrapped.jsonl", lines: [typed({ session: "wrapped", uuid: "a", says })] }])
      )
      const found = yield* search(["the gate alone"])
      assertTrue(has(found)("1 message found."))
    })
  )

  it.effect(
    "shows the part around the word also in a script that is written with composed characters",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const says = `${Str.repeat(200)("\uc0c1\uc790 ")}\uc5f4\uc1e0 ${Str.repeat(200)("\uc0c1\uc790 ")}`
      const { search } = yield* machineWith(
        O.some([{ file: "boxes.jsonl", lines: [typed({ session: "boxes", uuid: "a", says })] }])
      )
      const found = yield* search(["\uc5f4\uc1e0"])
      assertTrue(A.some(said(found), Str.includes("\uc5f4\uc1e0")))
    })
  )

  it.effect(
    "cuts to the word that was found, not to letters or a space that only look alike",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const partOf = Effect.fnUntraced(function* (long: {
        readonly filler: string
        readonly holds: string
        readonly word: string
      }): Effect.fn.Return<string, Fails, Needs> {
        const says = `${Str.repeat(200)(long.filler)}${long.holds} ${Str.repeat(200)("tail ")}`
        const { search } = yield* machineWith(
          O.some([{ file: "long.jsonl", lines: [typed({ session: "long", uuid: "a", says })] }])
        )
        const found = yield* search([long.word])
        return A.join(said(found), "\n")
      })
      // The first syllable is a part of the filler's, once each is taken apart into its letters.
      const syllable = yield* partOf({ filler: "\uc0c1\uc790 ", holds: "\uc0ac\uacfc", word: "\uc0ac" })
      assertTrue(Str.includes("\uc0ac\uacfc")(syllable))
      const spaced = yield* partOf({ filler: "navigate ", holds: "the gate", word: " gate" })
      assertTrue(Str.includes("the gate")(spaced))
      const lastLetter = yield* partOf({
        filler: "word ",
        holds: "\u039f\u0394\u039f\u03a3",
        word: "\u03bf\u03b4\u03bf\u03c2"
      })
      assertTrue(Str.includes("\u039f\u0394\u039f\u03a3")(lastLetter))
      const twoLetters = yield* partOf({ filler: "gro\u00df ", holds: "Stra\u00dfe", word: "STRASSE" })
      assertTrue(Str.includes("Stra\u00dfe")(twoLetters))
    })
  )

  it.effect(
    "neither shows nor counts a line whose session the list refuses, though another file holds it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { folder } = yield* machineWith(
        O.some([
          {
            file: "copy.jsonl",
            lines: [
              typed({
                session: "copy",
                uuid: "b",
                says: "open the copied box",
                from: { sessionId: "gone", messageUuid: "a" }
              }),
              typed({ session: "copy", uuid: "c", says: "open my own box" })
            ]
          },
          // An older version wrote a sub-agent's transcript beside its parent's.
          { file: "agent-1.jsonl", lines: [typed({ session: "gone", uuid: "d", says: "open the inner box" })] }
        ])
      )
      const refused = yield* refusedList({
        entries: [{ ...refusedSession({ sessionId: "gone" }), sender: { person: "Invented", machine: "one" } }]
      })
      const { find } = yield* makeMessageSearch({ folder, refused })
      const { total, messages } = yield* find(
        MessageQuery.make({ words: ["open"], by: O.none(), session: O.none(), since: O.none(), limit: 20 })
      )
      deepStrictEqual([total, A.map(messages, ({ message }) => message.text)], [1, ["open my own box"]])
    })
  )

  it.effect(
    "leaves out a line that came through a refused session or names it, however it got here",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const passedOn = [
        {
          file: "a-last.jsonl",
          lines: [
            typed({
              session: "a-last",
              uuid: "c1",
              says: "open twice",
              from: { sessionId: "between", messageUuid: "b1" }
            })
          ]
        },
        {
          file: "between.jsonl",
          lines: [
            typed({
              session: "between",
              uuid: "b1",
              says: "open twice",
              from: { sessionId: "gone", messageUuid: "a1" }
            })
          ]
        }
      ]
      const unnamed =
        '{"type":"user","sessionId":"plain","entrypoint":"cli","forkedFrom":{"sessionId":"gone"},"message":{"content":"open unnamed"}}'
      const { folder } = yield* machineWith(
        O.some([
          ...passedOn,
          { file: "plain.jsonl", lines: [unnamed, typed({ session: "plain", uuid: "p", says: "open here" })] },
          // The file is refused by the name in its path, though its lines name the session that started it.
          { file: "agent-gone.jsonl", lines: [typed({ session: "plain", uuid: "q", says: "open beside" })] },
          {
            file: "agent-2.jsonl",
            lines: [
              typed({ session: "plain", uuid: "r", says: "open inside" }),
              typed({ session: "gone", uuid: "s", says: "open elsewhere" })
            ]
          }
        ])
      )
      const query = MessageQuery.make({ words: ["open"], by: O.none(), session: O.none(), since: O.none(), limit: 20 })
      const textsWithout = Effect.fnUntraced(function* (
        sessions: ReadonlyArray<string>
      ): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
        const refused = yield* refusedList({
          entries: A.map(sessions, (sessionId) => ({
            ...refusedSession({ sessionId }),
            sender: { person: "Invented", machine: "one" }
          }))
        })
        const { find } = yield* makeMessageSearch({ folder, refused })
        const { messages } = yield* find(query)
        return A.sort(
          A.map(messages, ({ message }) => message.text),
          Str.Order
        )
      })
      const all = yield* textsWithout([])
      deepStrictEqual(all, ["open beside", "open elsewhere", "open here", "open inside", "open twice", "open unnamed"])
      const without = yield* textsWithout(["gone"])
      deepStrictEqual(without, ["open beside", "open here", "open inside"])
      const withoutFile = yield* textsWithout(["agent-gone"])
      deepStrictEqual(A.contains(withoutFile, "open beside"), false)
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
      assertFailure(none, { tag: "ViewStopped", reason: `Could not read the messages: ${noMessages}` })
      const damaged = yield* machineWith(O.some([gate]))
      const fs = yield* FileSystem.FileSystem
      const table = yield* messagesTable(damaged.folder)
      yield* fs.writeFileString(table, "no table")
      const unread = yield* damaged.search(["open"]).pipe(Effect.result, Effect.map(saidFailure))
      assertFailure(unread, { tag: "ViewStopped", reason: `Could not read the messages: ${damagedMessages}` })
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
