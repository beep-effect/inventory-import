/**
 * What `agents owners` prints, over invented sessions: the counts, then the places read and not read. It names no session.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertInclude, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { UnknownValue } from "@beep/schema/Wire"

import { ownersCommand } from "../src/Owners.command.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { listPrivateModels, modelLine } from "./support/ModelLines.fixture.ts"
import { answerOf, scriptedSpawner } from "./support/Processes.fixture.ts"

const now = DateTime.makeUnsafe("2031-01-02T00:00:00Z")
const hoursAgo = (hours: number) => now.pipe(DateTime.subtract({ hours }), DateTime.toDateUtc)
/** Each planted file is filled with spaces to one size, so the sizes printed do not depend on its words. */
const size = 1000

type Fails = Command.Error<typeof ownersCommand> | CliError.CliError | PlatformError.PlatformError | S.SchemaError
type Files = FileSystem.FileSystem | Path.Path | Scope.Scope
type Needs = Files | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner | Command.Environment

interface Home {
  readonly home: string
  /** The person's own folder of work, by the list of owners. */
  readonly work: string
  readonly at: (...parts: ReadonlyArray<string>) => string
  /** Write a session of one size, last changed so many hours ago, in which a model ran unless it is said that none did. */
  readonly plant: (made: {
    readonly file: string
    readonly hours: number
    readonly records: ReadonlyArray<unknown>
    readonly isUnanswered?: boolean
  }) => Effect.Effect<void, Fails>
  /** What the command prints with these words. */
  readonly run: (args: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>, Fails, Needs>
  /** The file that lists the private models. */
  readonly privateModelsFile: string
}

/** An invented home with a list of owners in its place: the person, who works in `work`, and a client, in `acme`. */
const makeHome = Effect.fnUntraced(function* (
  more: { readonly otherProjects?: ReadonlyArray<string> } = {}
): Effect.fn.Return<Home, Fails, Files> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const home = yield* Effect.flatMap(fs.makeTempDirectoryScoped(), (made) => fs.realPath(made))
  const at = (...parts: ReadonlyArray<string>) => path.join(home, ...parts)
  const list = yield* UnknownValue.FromJson.encodeUnknownEffect({
    listed: [
      { owner: { kind: "Mine" }, folders: [at("work")] },
      { owner: { kind: "Client", name: "acme" }, folders: [at("acme")], names: ["Acme"] }
    ],
    otherProjects: A.map(more.otherProjects ?? [], (folder) => at(folder))
  })
  yield* fs.makeDirectory(at(".config/agent-record"), { recursive: true })
  yield* fs.writeFileString(at(".config/agent-record/owners.json"), list)
  const privateModelsFile = yield* listPrivateModels(at(".config/agent-record"))
  yield* now.pipe(DateTime.toEpochMillis, TestClock.setTime)
  return {
    home,
    work: at("work"),
    at,
    privateModelsFile,
    plant: Effect.fnUntraced(function* (made: {
      readonly file: string
      readonly hours: number
      readonly records: ReadonlyArray<unknown>
      readonly isUnanswered?: boolean
    }): Effect.fn.Return<void, Fails> {
      yield* fs.makeDirectory(path.dirname(at(made.file)), { recursive: true })
      const lines = yield* Effect.forEach(made.records, (one) => UnknownValue.FromJson.encodeUnknownEffect(one), {
        concurrency: 1
      })
      const text = `${A.join(lines, "\n")}\n${made.isUnanswered === true ? "" : modelLine()}`
      yield* fs.writeFileString(at(made.file), Str.padEnd(size - 1)(text) + "\n")
      yield* fs.utimes(at(made.file), hoursAgo(made.hours), hoursAgo(made.hours))
    }),
    run: Effect.fnUntraced(function* (
      args: ReadonlyArray<string>
    ): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
      const { lines } = yield* Command.runWith(ownersCommand, { version: "0.0.0" })(args).pipe(
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home })),
        withLines
      )
      return lines
    })
  }
})

const ran = (cwd: string) => ({ type: "user", cwd, message: { content: "go" } })
const startedBy = (id: string | null) => ({ type: "derived-from", sessions: [{ id, via: "launch" }] })
const sizeOf = (files: number) => Str.padStart(12)(ByteSize.format(ByteSize.bytes(files * size)))
const noStarters =
  "Starters looked for by a thread's first message: 0 sessions follow theirs. For 0 it was not found, and for 0 it is uncertain, because the same words may belong to another thread or to a person. Those are to sort unless a client's sign settles them."
const noSameWords =
  "The same words before: of the 0 sessions that follow theirs, 0 open with words that a thread kept in another store gave a tool earlier too. Those are to sort as well."
const legend =
  "Active: a line was added in the last twelve hours. As starter: the thread that started it changed where it is kept, or why."

/** Stand in for the machine's file index, which knows these files and archives. Every other program fails. */
const indexOf = ({
  files,
  archives
}: {
  readonly files: ReadonlyArray<string>
  readonly archives: ReadonlyArray<string>
}) =>
  Effect.provideService(
    ChildProcessSpawner.ChildProcessSpawner,
    scriptedSpawner(
      answerOf({
        exact: {
          "plocate --existing --basename *-????-????-????-????????????.jsonl": A.join(files, "\n"),
          "plocate --existing --basename *claude*projects*": A.join(archives, "\n")
        },
        prefixes: []
      })
    )
  )
/** A machine on which every program fails. */
const noIndex = Effect.provideService(
  ChildProcessSpawner.ChildProcessSpawner,
  scriptedSpawner(answerOf({ exact: {}, prefixes: [] }))
)

/** The name of an invented session's file, as Claude Code writes one. */
const sessionFile = (digit: number) => `0000000${digit}-0000-4000-8000-000000000000.jsonl`

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("agents owners", (it) => {
  it.effect(
    "prints how many threads go to each store and why, from the folders given alone, and names no session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, at, plant, run } = yield* makeHome()
      yield* plant({ file: "first/-a/session-one.jsonl", hours: 13, records: [ran(at("acme"))] })
      yield* plant({ file: "first/-a/session-two.jsonl", hours: 11, records: [startedBy("session-one"), ran(work)] })
      yield* plant({ file: "first/-a/session-three.jsonl", hours: 13, records: [ran(work)] })
      yield* plant({ file: "first/-a/session-four.jsonl", hours: 13, records: [startedBy(null), ran(work)] })
      // A newer copy of the same session, which counts once, and a session that copied it.
      yield* plant({ file: "second/-a/session-three.jsonl", hours: 11, records: [ran(work)] })
      yield* plant({
        file: "second/-a/session-five.jsonl",
        hours: 13,
        records: [{ ...ran(work), forkedFrom: { sessionId: "session-three" } }]
      })
      // One that nobody gave.
      yield* plant({ file: ".claude/projects/-a/session-six.jsonl", hours: 13, records: [ran(work)] })

      const printed = yield* run(["--projects", at("first"), "--projects", at("second")])
      deepStrictEqual(printed, [
        "5 sessions are 4 threads. Nothing was written or sent.",
        "Store                    Threads        Size  Active   As starter  Why",
        `client-acme                    2${sizeOf(2)}       1            1  it ran in the client's folder or opened its files`,
        `mine                           1${sizeOf(2)}       1            0  most of it ran in your folders`,
        `private                        1${sizeOf(1)}       0            0  to sort: the thread that started it was not found`,
        "Sessions of the private launcher, which go to no store: 0.",
        "Sessions held back because one whose words they hold was not found: 0.",
        "Sessions that name no model yet, so they were not looked into: 0.",
        "Could not be read: 0 files, 0 lines and 0 repositories.",
        noStarters,
        noSameWords,
        legend,
        `Read: ${at("first")}: 4 sessions`,
        `Read: ${at("second")}: 2 sessions`,
        "Only the folders given were read, and no others were looked for."
      ])
    })
  )

  it.effect(
    "leaves a session out, with its sub-agents and its copies, when any of its files names a private model",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, at, plant, run } = yield* makeHome()
      const mark = { type: "api-request", params: { model: "private/one" } }
      yield* plant({ file: "first/-a/session-one.jsonl", hours: 13, records: [ran(work)] })
      yield* plant({ file: "first/-a/session-one/subagents/agent-a.jsonl", hours: 13, records: [ran(work), mark] })
      yield* plant({ file: "first/-b/session-one.jsonl", hours: 13, records: [ran(at("acme"))] })
      yield* plant({ file: "first/-a/session-two.jsonl", hours: 13, records: [ran(work)] })
      const printed = yield* run(["--projects", at("first")])
      deepStrictEqual(A.take(printed, 4), [
        "1 sessions are 1 threads. Nothing was written or sent.",
        "Store                    Threads        Size  Active   As starter  Why",
        `mine                           1${sizeOf(1)}       0            0  most of it ran in your folders`,
        "Sessions of the private launcher, which go to no store: 1."
      ])
    })
  )

  it.effect(
    "sends a session that holds the words of one that is not here to sort, and counts it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, at, plant, run } = yield* makeHome()
      const copied = { ...ran(work), forkedFrom: { sessionId: "session-gone" } }
      const unfound = "to sort: the thread it is a copy or a later half of was not found"
      yield* plant({ file: "first/-a/session-one.jsonl", hours: 13, records: [ran(work)] })
      yield* plant({ file: "first/-a/session-two.jsonl", hours: 13, records: [copied] })
      const printed = yield* run(["--projects", at("first")])
      deepStrictEqual(A.take(printed, 7), [
        "2 sessions are 2 threads. Nothing was written or sent.",
        "Store                    Threads        Size  Active   As starter  Why",
        `mine                           1${sizeOf(1)}       0            0  most of it ran in your folders`,
        `private                        1${sizeOf(1)}       0            0  ${unfound}`,
        "Sessions of the private launcher, which go to no store: 0.",
        "Sessions held back because one whose words they hold was not found: 1.",
        "Sessions that name no model yet, so they were not looked into: 0."
      ])
    })
  )

  it.effect(
    "stops before it looks into any session where the list of private models is missing or cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { work, at, plant, run, privateModelsFile } = yield* makeHome()
      yield* plant({ file: "first/-a/session-one.jsonl", hours: 13, records: [ran(work)] })
      const attempt = run(["--projects", at("first")]).pipe(
        Effect.match({ onFailure: String, onSuccess: () => "It ran." })
      )
      yield* fs.writeFileString(privateModelsFile, '{"prefixes":"secret-word"}')
      const broken = yield* attempt
      assertInclude(broken, `No session was looked into: ${privateModelsFile} is missing or holds no list.`)
      assertTrue(!Str.includes("secret-word")(broken))
      yield* fs.remove(privateModelsFile)
      const missing = yield* attempt
      strictEqual(missing, broken)
    })
  )

  it.effect(
    "looks into no session until one of its files names a model, and counts those that wait",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, at, plant, run } = yield* makeHome()
      const unanswered = { hours: 13, records: [ran(at("acme"))], isUnanswered: true }
      yield* plant({ file: "first/-a/session-one.jsonl", ...unanswered })
      yield* plant({ file: "first/-a/session-one/subagents/agent-a.jsonl", ...unanswered })
      // A sub-agent of this one was answered, so its own transcript shows where it belongs.
      yield* plant({ file: "first/-a/session-two.jsonl", ...unanswered })
      yield* plant({ file: "first/-a/session-two/subagents/agent-a.jsonl", hours: 13, records: [ran(work)] })
      const printed = yield* run(["--projects", at("first")])
      deepStrictEqual(A.take(printed, 7), [
        "1 sessions are 1 threads. Nothing was written or sent.",
        "Store                    Threads        Size  Active   As starter  Why",
        `client-acme                    1${sizeOf(2)}       0            0  it ran in the client's folder or opened its files`,
        "Sessions of the private launcher, which go to no store: 0.",
        "Sessions held back because one whose words they hold was not found: 0.",
        "Sessions that name no model yet, so they were not looked into: 1.",
        "Could not be read: 0 files, 0 lines and 0 repositories."
      ])
    })
  )

  it.effect(
    "reads every place it finds, once each, and names each that holds threads and was not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { work, at, plant, run } = yield* makeHome({ otherProjects: ["copies"] })
      const account = ".t3/userdata/claude-usage/second/projects"
      yield* plant({ file: `.claude/projects/-a/${sessionFile(1)}`, hours: 13, records: [ran(work)] })
      yield* plant({ file: `.claude-old/projects/-a/${sessionFile(2)}`, hours: 13, records: [ran(work)] })
      yield* plant({ file: `${account}/-a/${sessionFile(3)}`, hours: 13, records: [ran(work)] })
      yield* plant({ file: `copies/-a/${sessionFile(4)}`, hours: 13, records: [ran(work)] })
      yield* fs.symlink(at(".claude"), at(".claude-linked"))
      yield* fs.makeDirectory(at(".claude-bare"))
      yield* fs.makeDirectory(at(".codex/sessions"), { recursive: true })

      const printed = yield* run([]).pipe(
        indexOf({
          files: [
            at(".claude/projects/-a", sessionFile(1)),
            at(".codex/sessions/-a", sessionFile(5)),
            at("kept/claude/-a", sessionFile(1)),
            at("kept/claude/-b", sessionFile(6)),
            // T3 Code's samples of what was used, which are no transcripts.
            at(".t3/userdata/usage/codex-samples/one", sessionFile(7))
          ],
          archives: [
            at("kept/claude-projects-1.tar.zst"),
            at("kept/claude-projects.tgz"),
            at("kept/claude-projects.md")
          ]
        })
      )
      deepStrictEqual(printed, [
        "4 sessions are 4 threads. Nothing was written or sent.",
        "Store                    Threads        Size  Active   As starter  Why",
        `mine                           3${sizeOf(3)}       0            0  most of it ran in your folders`,
        // Another transcript of the first session stands in a place that nobody named.
        `private                        1${sizeOf(1)}       0            0  to sort: a part of it, or a place that may hold one, was not read`,
        "Sessions of the private launcher, which go to no store: 0.",
        "Sessions held back because one whose words they hold was not found: 0.",
        "Sessions that name no model yet, so they were not looked into: 0.",
        "Could not be read: 0 files, 0 lines and 0 repositories.",
        noStarters,
        noSameWords,
        legend,
        `Read: ${at(".claude/projects")}: 1 sessions`,
        `Read: ${at(".claude-old/projects")}: 1 sessions`,
        `Read: ${at(account)}: 1 sessions`,
        `Read: ${at("copies")}: 1 sessions`,
        `Not read: ${at(".codex/sessions")}: threads of Codex`,
        `Not read: ${at("kept/claude")}: 2 sessions, 1 of them in no place that was read`,
        `Not read: ${at("kept/claude-projects-1.tar.zst")}: an archive that may hold sessions`,
        `Not read: ${at("kept/claude-projects.tgz")}: an archive that may hold sessions`,
        "The file index was asked for more places. It is as old as its last update and leaves out caches, temporary folders and other disks."
      ])
    })
  )

  it.effect(
    "counts the threads that T3 Code started, by whether their starter was found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, at, plant, run } = yield* makeHome()
      const words = ["Read the first page.", "Read the second page.", "Read the third page."]
      const asks = (tasks: ReadonlyArray<string>) => ({
        type: "assistant",
        cwd: work,
        timestamp: "2031-01-01T00:00:00Z",
        message: {
          content: A.map(tasks, (task) => ({ type: "tool_use", name: "mcp__t3-code__delegate_task", input: { task } }))
        }
      })
      const sent = (task: string) => ({
        ...ran(work),
        timestamp: "2031-01-01T00:00:01Z",
        message: { content: `[T3 Code: this message came through T3 Code's tools, not from the user.] ${task}` }
      })
      yield* plant({ file: "given/-a/lead.jsonl", hours: 13, records: [ran(work), asks(A.take(words, 2))] })
      yield* plant({ file: "given/-a/twin.jsonl", hours: 13, records: [ran(work), asks(A.drop(words, 1))] })
      const children = [words[0], words[2], words[1], "Nobody asked this."]
      yield* Effect.forEach(
        children,
        (task, place) => plant({ file: `given/-a/child-${place}.jsonl`, hours: 13, records: [sent(`${task}`)] }),
        { concurrency: 1 }
      )
      const printed = yield* run(["--projects", at("given")])
      deepStrictEqual(A.filter(printed, Str.startsWith("Starters looked for by a thread's first message")), [
        "Starters looked for by a thread's first message: 2 sessions follow theirs. For 1 it was not found, and for 1 it is uncertain, because the same words may belong to another thread or to a person. Those are to sort unless a client's sign settles them."
      ])
    })
  )

  it.effect(
    "says that there may be more places when the machine's file index gives no answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, plant, run } = yield* makeHome()
      yield* plant({ file: `.claude/projects/-a/${sessionFile(1)}`, hours: 13, records: [ran(work)] })
      const printed = yield* noIndex(run([]))
      deepStrictEqual(
        A.last(printed),
        O.some("The file index knew no session or gave no answer, so there may be places that nobody named.")
      )
    })
  )

  it.effect(
    "keeps every thread without a client's file to sort while a listed place is not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, at, plant, run } = yield* makeHome({ otherProjects: ["gone"] })
      yield* plant({ file: `.claude/projects/-a/${sessionFile(1)}`, hours: 13, records: [ran(work)] })
      yield* plant({ file: `.claude/projects/-a/${sessionFile(2)}`, hours: 13, records: [ran(at("acme"))] })
      const printed = yield* noIndex(run([]))
      deepStrictEqual(A.take(printed, 12), [
        "2 sessions are 2 threads. Nothing was written or sent.",
        "Store                    Threads        Size  Active   As starter  Why",
        `client-acme                    1${sizeOf(1)}       0            0  it ran in the client's folder or opened its files`,
        `private                        1${sizeOf(1)}       0            0  to sort: a part of it, or a place that may hold one, was not read`,
        "Sessions of the private launcher, which go to no store: 0.",
        "Sessions held back because one whose words they hold was not found: 0.",
        "Sessions that name no model yet, so they were not looked into: 0.",
        "Could not be read: 0 files, 0 lines and 0 repositories.",
        noStarters,
        noSameWords,
        legend,
        `Read: ${at(".claude/projects")}: 2 sessions`
      ])
      deepStrictEqual(A.get(printed, 12), O.some(`Not read: ${at("gone")}: it could not be listed`))
    })
  )

  it.effect(
    "tells a session's own transcript apart from its sub-agents' when it says what is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { work, at, plant, run } = yield* makeHome()
      const session = Str.replace(/\.jsonl$/, "")(sessionFile(1))
      yield* plant({ file: `.claude/projects/-a/${session}/subagents/agent-1.jsonl`, hours: 13, records: [ran(work)] })
      const printed = yield* run([]).pipe(indexOf({ files: [at("kept/-a", sessionFile(1))], archives: [] }))
      deepStrictEqual(A.filter(printed, Str.startsWith("Not read")), [
        `Not read: ${at("kept")}: 1 sessions, 1 of them in no place that was read`
      ])
    })
  )
})
