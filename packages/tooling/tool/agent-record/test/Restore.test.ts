/**
 * Giving a stored session back as files. Every session and path here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { GitHubLogin, Harness, MachineName } from "@beep/agent-record-model/Common"
import { Receipt, Segment, Source, Unparsed, WholeFile } from "@beep/agent-record-model/Evidence"
import { LocalEnrollment } from "@beep/agent-record-model/LocalEnrollment"
import { Redactor } from "@beep/agent-record-model/Redactor"
import { RestoreStopped } from "@beep/agent-record/AgentRecordTool"
import { makeRedactor } from "@beep/agent-record/Redaction"

import type { LeftOut } from "../src/RefusedSessions.rules.ts"
import { RefusedCopy, SecretReference } from "../src/RefusedSessions.schema.ts"
import { restoreCommand } from "../src/Restore.command.ts"
import { restoreSession } from "../src/Restore.task.ts"
import type { NotCompared, RestoredFile } from "../src/RestoredFile.rules.ts"
import { hasFault, restoredLines } from "../src/RestoredFile.rules.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { listOn, listReference, refusedList, refusedSession, refusedText } from "./support/Refused.fixture.ts"
import { part, store } from "./support/Stored.fixture.ts"

const id = "11111111-2222-4333-8444-555555555555"
const secret = "invented-secret-value-0123456789"
const line = (text: string) => `{"sessionId":"${id}","text":"${text}"}\n`
const size = (text: string) => new TextEncoder().encode(text).length
/** The machine that the invented captures come from. */
const sample = { person: GitHubLogin.make("invented"), machine: MachineName.make("sample") }

type Fails = PlatformError.PlatformError | S.SchemaError
type Needs = FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope

/** A machine with a folder of projects, and an empty capture folder. */
const place = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly root: string; readonly data: string; readonly to: string },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const home = yield* fs.makeTempDirectoryScoped()
  const root = path.join(home, "projects", "-work-widgets")
  yield* fs.makeDirectory(root, { recursive: true })
  return { root, data: path.join(home, "data"), to: path.join(home, "restored") }
})

/** Store one range of a file as a run of the machine named `sample`, with the text it had after redaction. */
const keep = Effect.fnUntraced(function* (input: {
  readonly at: { readonly root: string; readonly data: string }
  readonly run: string
  readonly file?: string
  readonly text: string
  readonly from: number
  readonly to?: number
  readonly capturedAt?: string
  readonly machine?: string
  readonly person?: string
  /** Stored whole at each change, as a file that is rewritten is. */
  readonly isWhole?: boolean
}): Effect.fn.Return<void, Fails, Needs> {
  const { segment, bytes } = yield* part({ file: `${id}.jsonl`, ...input })
  const source = Source.make(Struct.assign(segment.source, { root: input.at.root }))
  yield* store({
    data: input.at.data,
    run: input.run,
    machine: input.machine ?? "sample",
    segment: Segment.make(
      Struct.assign(segment, {
        source,
        writer: Struct.assign(segment.writer, { person: GitHubLogin.make(input.person ?? sample.person) }),
        cursor: input.isWhole === true ? WholeFile.make({}) : segment.cursor
      })
    ),
    stored: bytes
  })
})

/** Write the original of a file on this machine. */
const original = Effect.fnUntraced(function* (input: {
  readonly at: { readonly root: string }
  readonly file?: string
  readonly text: string
}): Effect.fn.Return<void, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = path.join(input.at.root, input.file ?? `${id}.jsonl`)
  yield* fs.makeDirectory(path.dirname(file), { recursive: true })
  yield* fs.writeFileString(file, input.text)
})

const restored = Effect.fnUntraced(function* (input: {
  readonly at: { readonly data: string; readonly to: string }
  readonly refused?: LeftOut
  readonly own?: typeof sample
  readonly redactor?: Redactor["Service"]
}): Effect.fn.Return<ReadonlyArray<RestoredFile & { readonly text: string }>, Fails | RestoreStopped, Needs> {
  const fs = yield* FileSystem.FileSystem
  const { at, refused, own = sample, redactor = makeRedactor({ machineSecrets: [secret] }) } = input
  const { files } = yield* restoreSession({
    data: at.data,
    to: at.to,
    sessionId: id,
    own: O.some(own),
    ...(refused === undefined ? {} : { refused })
  }).pipe(Effect.provideService(Redactor, redactor))
  return yield* Effect.forEach(
    files,
    (file) => Effect.map(fs.readFileString(file.written), (text) => ({ ...file, text })),
    { concurrency: 1 }
  )
})

/** The command as it is typed, on a machine whose home folder is the one given. */
const run = ({ args, home = "/tmp/no-such-home" }: { readonly args: ReadonlyArray<string>; readonly home?: string }) =>
  Command.runWith(restoreCommand, { version: "0.0.0" })(args).pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ HOME: home, AGENT_RECORD_REBUILD: "synthetic-rebuild-credential" })
    )
  )

type RunFails = Effect.Error<ReturnType<typeof run>> | Effect.Success<ReturnType<typeof run>> | Fails
type RunNeeds = Effect.Services<ReturnType<typeof run>> | Needs

/** An empty home folder. */
const homeFolder = Effect.fnUntraced(function* (): Effect.fn.Return<string, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.makeTempDirectoryScoped()
})

/** A Worker over the runs of a capture folder, all sent by `sample`. It notes what was asked for and does `before` first. */
const workerOver = Effect.fnUntraced(function* (input: {
  readonly data: string
  readonly before: Effect.Effect<void>
}): Effect.fn.Return<
  { readonly client: HttpClient.HttpClient; readonly asked: Effect.Effect<ReadonlyArray<string>> },
  never,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const outbox = `${input.data}/outbox`
  const reads = yield* Ref.make<ReadonlyArray<string>>([])
  const answer = Effect.fnUntraced(function* (at: URL): Effect.fn.Return<Response, PlatformError.PlatformError> {
    yield* Ref.update(reads, A.append(at.pathname))
    yield* input.before
    if (at.pathname === "/rebuild/evidence") {
      const files = yield* fs.readDirectory(outbox, { recursive: true })
      const stored = A.filter(files, (file) => Str.endsWith(".json")(file) || Str.endsWith(".seg")(file))
      return Response.json({ keys: A.map(stored, (file) => `evidence/${sample.person}/${sample.machine}/${file}`) })
    }
    const bytes = yield* fs.readFile(`${outbox}/${at.searchParams.get("run")}/${at.searchParams.get("file")}`)
    return new Response(new Uint8Array(bytes), { headers: { "content-type": "application/octet-stream" } })
  })
  return {
    asked: Ref.getAndSet(reads, []),
    client: HttpClient.make((request, at) =>
      answer(at).pipe(
        Effect.orDie,
        Effect.map((response) => HttpClientResponse.fromWeb(request, response))
      )
    )
  }
})

/** Write one file of a home folder. */
const plant = Effect.fnUntraced(function* (input: {
  readonly file: string
  readonly text: string
}): Effect.fn.Return<void, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* fs.makeDirectory(path.dirname(input.file), { recursive: true })
  yield* fs.writeFileString(input.file, input.text)
})

/** Whether something is wrong with the files, where all of the store was read. */
const isFaulty = (files: ReadonlyArray<RestoredFile>): boolean => hasFault({ files, problems: [] })

/** A file that was not compared, and why. */
const notCompared = (reason: NotCompared): RestoredFile["compared"] => Result.fail(reason)

/** What is said of the files, without the folder that this test made. */
const said = ({ files, to }: { readonly files: ReadonlyArray<RestoredFile>; readonly to: string }) =>
  A.map(restoredLines({ files, to, problems: [] }), (one) => Str.replaceAll(to, "TO")(one))

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto, FetchHttpClient.layer))("agents restore", (it) => {
  it.effect(
    "gives a transcript that grew back as one file, with its secrets replaced",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const [first, second, third] = [line("one"), line(`the key is ${secret}`), line("three")]
      const redactor = makeRedactor({ machineSecrets: [secret] })
      const hidden = yield* redactor.redact(new TextEncoder().encode(second))
      const text = new TextDecoder().decode(hidden.bytes)
      yield* original({ at, text: `${first}${second}${third}` })
      yield* keep({ at, run: "b", text, from: size(first), to: size(first + second) })
      yield* keep({ at, run: "a", text: first, from: 0 })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, (file) => file.text),
        [first + text]
      )
      assertTrue(!Str.includes(secret)(text))
      deepStrictEqual(files[0]?.compared, Result.succeed({ different: 0, later: size(third) }))
      strictEqual(isFaulty(files), false)
      strictEqual(files[0]?.written, `${at.to}/invented/sample${at.root}/${id}.jsonl`)
      strictEqual(
        said({ files, to: at.to })[0],
        "Restored to TO. Files: 1. The same as the original with its secrets replaced: 1. Not compared: 0. Different or not whole: 0."
      )
    })
  )

  it.effect(
    "says that a range is missing, and where the original says something else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const [first, second, third] = [line("one"), line("two"), line("three")]
      yield* original({ at, text: `${first}${second}${third}` })
      yield* keep({ at, run: "a", text: line("eno"), from: 0 })
      yield* keep({ at, run: "b", text: third, from: size(first + second) })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, ({ missing, doubled, compared }) => ({ missing, doubled, compared })),
        [{ missing: size(second), doubled: 0, compared: Result.succeed({ different: 1, later: 0 }) }]
      )
      strictEqual(isFaulty(files), true)
      strictEqual(A.length(said({ files, to: at.to })), 2)
    })
  )

  it.effect(
    "keeps one of two readings of the same lines, and counts ranges that cross",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const [first, second, third] = [line("one"), line("two"), line("three")]
      yield* original({ at, text: `${first}${second}${third}` })
      yield* keep({ at, run: "a", text: first, from: 0 })
      yield* keep({ at, run: "b", text: first + second, from: 0, capturedAt: "2031-01-04T00:00:00Z" })
      const grown = yield* restored({ at })
      deepStrictEqual(
        A.map(grown, ({ text, doubled }) => [text, doubled]),
        [[first + second, 0]]
      )
      yield* keep({ at, run: "c", text: second + third, from: size(first) })
      const crossed = yield* restored({ at: { ...at, to: `${at.to}-again` } })
      deepStrictEqual(
        A.map(crossed, ({ text, doubled }) => [text, doubled]),
        [[first + second + second + third, 1]]
      )
      strictEqual(isFaulty(crossed), true)
    })
  )

  it.effect(
    "takes the newer of two readings of one range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const [before, after] = [line("a secret"), line("[hidden]")]
      const range = { from: 0, to: size(before) }
      yield* keep({ at, run: "a", text: before, ...range })
      yield* keep({ at, run: "b", text: after, ...range, capturedAt: "2031-01-04T00:00:00Z" })
      yield* keep({ at, run: "c", text: before, ...range, capturedAt: "2031-01-02T00:00:00Z" })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, ({ text, doubled }) => [text, doubled]),
        [[after, 0]]
      )
    })
  )

  it.effect(
    "counts what was stored of a shorter file that took the place of the first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const [first, second] = [line("one"), line("two")]
      yield* keep({ at, run: "a", text: first + second, from: 0 })
      yield* keep({ at, run: "b", text: line("1"), from: 0, capturedAt: "2031-01-04T00:00:00Z" })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, ({ text, leftOut }) => [text, leftOut]),
        [[first + second, 1]]
      )
      strictEqual(isFaulty(files), true)
      strictEqual(
        Str.endsWith(
          "ranges of another file at the same path, left out: 1; not compared, the original is not on this machine"
        )(said({ files, to: at.to })[1] ?? ""),
        true
      )
    })
  )

  it.effect(
    "gives back the newest reading of a file that is rewritten",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const file = `${id}/notes.json`
      yield* original({ at, file, text: "newer words" })
      yield* keep({
        at,
        run: "b",
        file,
        text: "newer words",
        from: 0,
        isWhole: true,
        capturedAt: "2031-01-05T00:00:00Z"
      })
      yield* keep({ at, run: "a", file, text: "old", from: 0, isWhole: true })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, ({ text, compared }) => ({ text, compared })),
        [{ text: "newer words", compared: Result.succeed({ different: 0, later: 0 }) }]
      )
    })
  )

  it.effect(
    "gives back a file that went back to an old text, and not the text between",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const file = `${id}/notes.json`
      const day = (number: number) => `2031-01-0${number}T00:00:00Z`
      yield* original({ at, file, text: "first" })
      yield* keep({ at, run: "a", file, text: "first", from: 0, isWhole: true, capturedAt: day(3) })
      yield* keep({ at, run: "b", file, text: "other", from: 0, isWhole: true, capturedAt: day(4) })
      yield* keep({ at, run: "c", file, text: "first", from: 0, isWhole: true, capturedAt: day(5) })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, ({ text, compared }) => ({ text, compared })),
        [{ text: "first", compared: Result.succeed({ different: 0, later: 0 }) }]
      )
    })
  )

  it.effect(
    "tells a file that was written again since its capture from one that is stored wrongly",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const file = `${id}/notes.json`
      const writtenOn = (day: string) =>
        fs.utimes(
          `${at.root}/${file}`,
          DateTime.toDateUtc(DateTime.makeUnsafe(day)),
          DateTime.toDateUtc(DateTime.makeUnsafe(day))
        )
      yield* original({ at, file, text: "words of today" })
      yield* keep({ at, run: "a", file, text: "words", from: 0, isWhole: true })
      yield* writtenOn("2031-02-01T00:00:00Z")
      const rewritten = yield* restored({ at })
      yield* writtenOn("2031-01-01T00:00:00Z")
      const wrong = yield* restored({ at: { ...at, to: `${at.to}-again` } })
      deepStrictEqual(
        A.map([...rewritten, ...wrong], ({ compared }) => compared),
        [notCompared("Rewritten"), Result.succeed({ different: 1, later: 0 })]
      )
      deepStrictEqual([isFaulty(rewritten), isFaulty(wrong)], [false, true])
      assertTrue(
        Str.endsWith("not compared, the original was written again after it was captured")(
          said({ files: rewritten, to: at.to })[1] ?? ""
        )
      )
    })
  )

  it.effect(
    "tells a file that is written again while it is compared from one that is stored wrongly",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const file = `${id}/notes.json`
      const writtenOn = (day: string) => {
        const date = DateTime.toDateUtc(DateTime.makeUnsafe(day))
        return fs.utimes(`${at.root}/${file}`, date, date)
      }
      yield* original({ at, file, text: "words of today" })
      yield* writtenOn("2031-01-01T00:00:00Z")
      yield* keep({ at, run: "a", file, text: "words", from: 0, isWhole: true })
      const { redact } = makeRedactor({ machineSecrets: [] })
      const files = yield* restored({
        at,
        redactor: {
          redact: (bytes) => writtenOn("2031-02-01T00:00:00Z").pipe(Effect.orDie, Effect.andThen(redact(bytes)))
        }
      })
      deepStrictEqual(
        A.map(files, ({ compared }) => compared),
        [notCompared("Rewritten")]
      )
    })
  )

  it.effect(
    "counts the ranges that lie beside a whole reading of the same path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      const file = `${id}/notes.json`
      yield* keep({ at, run: "a", file, text: "whole", from: 0, isWhole: true })
      yield* keep({ at, run: "b", file, text: "one", from: 0 })
      yield* keep({ at, run: "c", file, text: "two", from: 3 })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, ({ text, leftOut }) => [text, leftOut]),
        [["whole", 2]]
      )
      strictEqual(isFaulty(files), true)
    })
  )

  it.effect(
    "goes on when an original cannot be read, and says so of that file alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const file = `${id}/notes.json`
      yield* original({ at, text: line("one") })
      // A link to itself is there and can be opened by nobody.
      yield* fs.makeDirectory(`${at.root}/${id}`)
      yield* fs.symlink(`${at.root}/${file}`, `${at.root}/${file}`)
      yield* keep({ at, run: "a", file, text: "words", from: 0, isWhole: true })
      yield* keep({ at, run: "b", text: line("one"), from: 0 })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.map(files, ({ compared }) => compared),
        [notCompared("Unreadable"), Result.succeed({ different: 0, later: 0 })]
      )
      strictEqual(isFaulty(files), false)
      assertTrue(Str.endsWith("not compared, the original could not be read")(said({ files, to: at.to })[1] ?? ""))
    })
  )

  it.effect(
    "keeps the files of two people and two machines apart, and compares only this machine's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      yield* original({ at, text: line("here") })
      yield* keep({ at, run: "a", text: line("here"), from: 0 })
      yield* keep({ at, run: "b", text: line("there"), from: 0, machine: "second" })
      yield* keep({ at, run: "c", text: line("theirs"), from: 0, person: "somebody" })
      const files = yield* restored({ at, own: { ...sample, person: GitHubLogin.make("Invented") } })
      const under = (who: string) => `${at.to}/${who}${at.root}/${id}.jsonl`
      deepStrictEqual(
        A.map(files, ({ written, text, compared }) => ({ written, text, compared })),
        [
          {
            written: under("invented/sample"),
            text: line("here"),
            compared: Result.succeed({ different: 0, later: 0 })
          },
          { written: under("invented/second"), text: line("there"), compared: notCompared("OtherMachine") },
          { written: under("somebody/sample"), text: line("theirs"), compared: notCompared("OtherMachine") }
        ]
      )
      strictEqual(isFaulty(files), false)
      assertTrue(Str.endsWith("not compared, it was captured on another machine")(said({ files, to: at.to })[1] ?? ""))
    })
  )

  it.effect(
    "stops and writes nothing over when two stored files belong at one place",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof restored>> | Effect.Success<ReturnType<typeof restored>>,
      Needs
    > {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      yield* keep({ at, run: "a", file: `${id}/notes.json`, text: "first", from: 0, isWhole: true })
      yield* keep({
        at: { ...at, root: `${at.root}/` },
        run: "b",
        file: `${id}/notes.json`,
        text: "second",
        from: 0,
        isWhole: true
      })
      const stopped = yield* Effect.flip(restored({ at }))
      const written = `${at.to}/invented/sample${at.root}/${id}/notes.json`
      const text = yield* fs.readFileString(written)
      strictEqual(text, "first")
      strictEqual(
        stopped.message,
        `Two stored files belong at ${written}. The second was not written, nor any after it.`
      )
    })
  )

  it.effect(
    "gives back the sub-agents' files of the session, and those of no other one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RestoreStopped, Needs> {
      const at = yield* place()
      yield* keep({ at, run: "a", text: line("one"), from: 0 })
      yield* keep({ at, run: "b", file: `${id}/subagents/agent-1.jsonl`, text: line("helper"), from: 0 })
      yield* keep({ at, run: "c", file: "agent-2.jsonl", text: line("older helper"), from: 0 })
      yield* keep({ at, run: "d", file: "agent-3.jsonl", text: `{"sessionId":"another"}\n`, from: 0 })
      yield* keep({ at, run: "e", file: "another.jsonl", text: `{"sessionId":"another"}\n`, from: 0 })
      const files = yield* restored({ at })
      deepStrictEqual(
        A.sort(
          A.map(files, ({ text }) => text),
          Str.Order
        ),
        [line("helper"), line("older helper"), line("one")]
      )
      strictEqual(isFaulty(files), false)
      strictEqual(
        said({ files, to: at.to })[0],
        "Restored to TO. Files: 3. The same as the original with its secrets replaced: 0. Not compared: 3. Different or not whole: 0."
      )
    })
  )

  it.effect(
    "writes nothing of an erased session, of an unknown one, or into a folder that is there",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof restored>> | Effect.Success<ReturnType<typeof restored>>,
      Needs
    > {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const empty = yield* Effect.flip(restored({ at }))
      yield* keep({ at, run: "a", text: line("one"), from: 0 })
      const refused = yield* refusedList({
        entries: [{ ...refusedSession({ sessionId: id }), sender: { person: "invented", machine: "sample" } }]
      })
      const erased = yield* Effect.flip(restored({ at, refused }))
      const isMade = yield* fs.exists(at.to)
      strictEqual(isMade, false)
      yield* fs.makeDirectory(at.to)
      const there = yield* Effect.flip(restored({ at }))
      deepStrictEqual(
        [empty.message, erased.message, there.message],
        [
          "No file of that session is in the store. Nothing was written.",
          "No file of that session is in the store. Nothing was written.",
          `${at.to} is already there. Give a folder that does not exist yet.`
        ]
      )
      const left = yield* fs.readDirectory(at.to)
      deepStrictEqual(left, [])
    })
  )

  it.effect(
    "writes a session as a command, and fails after it said that a range is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const [first, second, third] = [line("one"), line("two"), line("three")]
      yield* keep({ at, run: "a", text: first, from: 0 })
      const { lines } = yield* run({ args: [id, "--to", at.to, "--data", at.data] }).pipe(withLines)
      const text = yield* fs.readFileString(`${at.to}/invented/sample${at.root}/${id}.jsonl`)
      strictEqual(text, first)
      strictEqual(A.length(lines), 2)
      yield* keep({ at, run: "b", text: third, from: size(first + second) })
      const again = `${at.to}-again`
      const holed = yield* run({ args: [id, "--to", again, "--data", at.data] }).pipe(Effect.flip, withLines)
      assertTrue(Str.includes("Different or not whole: 1.")(holed.lines[0] ?? ""))
      assertTrue(RestoreStopped.is(holed.value))
      const both = yield* Effect.flip(
        run({ args: [id, "--to", at.to, "--data", at.data, "--worker", "https://invented.test"] })
      )
      strictEqual(both.message, "Choose either --worker or --data.")
    })
  )

  it.effect(
    "never calls a session whole beside a run that cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const damage = (run: string) => fs.writeFileString(`${at.data}/outbox/${run}/manifest.json`, "{")
      yield* keep({ at, run: "a", text: line("one"), from: 0 })
      yield* keep({ at, run: "b", text: line("two"), from: size(line("one")) })
      yield* damage("b")
      const { lines, value } = yield* run({ args: [id, "--to", at.to, "--data", at.data] }).pipe(Effect.flip, withLines)
      const text = yield* fs.readFileString(`${at.to}/invented/sample${at.root}/${id}.jsonl`)
      strictEqual(text, line("one"))
      const said =
        "Run b has no manifest that can be read, so it may hold more of this session. A run that is being sent now looks the same."
      deepStrictEqual(A.drop(lines, 2), [said])
      strictEqual(value.message, "The session did not come back whole, or nobody can tell. The lines above say where.")
      yield* damage("a")
      const again = `${at.to}-again`
      const none = yield* Effect.flip(run({ args: [id, "--to", again, "--data", at.data] }))
      strictEqual(
        none.message,
        `No file of that session was found, and not all of the store could be read. Nothing was written. ${Str.replace("Run b", "Run a")(said)} ${said}`
      )
      const isMade = yield* fs.exists(again)
      strictEqual(isMade, false)
    })
  )

  it.effect(
    "says that a stored range has no entry in its run's manifest, and nothing of another harness",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      yield* keep({ at, run: "a", text: line("one"), from: 0 })
      yield* plant({ file: `${at.data}/outbox/a/segments/other.seg`, text: line("two") })
      const { segment } = yield* part({ file: "one.jsonl", text: "one", from: 0 })
      const receipts = yield* Receipt.Collection.FromJson.encodeEffect([
        Receipt.make({
          source: Source.make(Struct.assign(segment.source, { harness: Harness.Enum.Codex })),
          writer: segment.writer,
          ranAt: segment.capturedAt,
          coverage: Unparsed.make({ reason: "a rollout could not be read" })
        })
      ])
      yield* fs.writeFileString(`${at.data}/outbox/a/receipts.json`, receipts)
      const { lines } = yield* run({ args: [id, "--to", at.to, "--data", at.data] }).pipe(withLines)
      deepStrictEqual(A.drop(lines, 2), [
        "Also in the store, and nothing of this session as far as its runs say: segment has no manifest entry: 1, the first at a/segments/other.seg."
      ])
    })
  )

  it.effect(
    "does not call a session whole beside a sub-agent's file of which nothing opens",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const file = "agent-a1b2.jsonl"
      yield* keep({ at, run: "a", text: line("one"), from: 0 })
      yield* keep({ at, run: "b", file, text: line("two"), from: 0 })
      yield* fs.remove(`${at.data}/outbox/b/segments`, { recursive: true })
      const { lines } = yield* run({ args: [id, "--to", at.to, "--data", at.data] }).pipe(Effect.flip, withLines)
      deepStrictEqual(A.drop(lines, 2), [
        `Nothing of ${at.root}/${file} can be opened, so it may be a sub-agent's file of this session.`
      ])
    })
  )

  it.effect(
    "compares nothing on a machine without a name, and its own captures on one that has it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const home = yield* homeFolder()
      const at = yield* place()
      yield* original({ at, text: line("one") })
      yield* keep({ at, run: "a", text: line("one"), from: 0 })
      const nameless = yield* run({ home, args: [id, "--to", at.to, "--data", at.data] }).pipe(withLines)
      assertTrue(
        Str.endsWith("not compared, this machine has no enrollment that gives its name")(nameless.lines[1] ?? "")
      )
      const enrollment = yield* LocalEnrollment.decodeUnknownEffect({
        ...sample,
        repositories: [{ repository: "invented/widgets", clones: [at.root] }]
      }).pipe(Effect.flatMap(LocalEnrollment.FromJson.encodeEffect))
      yield* plant({ file: `${home}/.config/agent-record/enrollment.json`, text: enrollment })
      const named = yield* run({ home, args: [id, "--to", `${at.to}-again`, "--data", at.data] }).pipe(withLines)
      deepStrictEqual(A.map(named.lines, Str.includes("The same as the original with its secrets replaced: 1.")), [
        true
      ])
    })
  )

  it.effect(
    "gives back no session of a capture folder that a list on this machine names, whoever sent it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const fs = yield* FileSystem.FileSystem
      const home = yield* homeFolder()
      const at = yield* place()
      yield* keep({ at, run: "a", text: line("one"), from: 0 })
      const copyOf = Effect.fnUntraced(function* (sessionId: string): Effect.fn.Return<string, S.SchemaError> {
        const list = yield* refusedList({ entries: [refusedSession({ sessionId })] })
        return yield* RefusedCopy.FromJson.encodeEffect(
          RefusedCopy.make({ reference: SecretReference.make(listReference), list })
        )
      })
      const folder = `${home}/.config/agent-record/refused`
      yield* plant({ file: `${folder}/one.example.test.json`, text: yield* copyOf("another") })
      yield* run({ home, args: [id, "--to", at.to, "--data", at.data] }).pipe(withLines)
      yield* plant({ file: `${folder}/two.example.test.json`, text: yield* copyOf(id) })
      const again = `${at.to}-again`
      const erased = yield* Effect.flip(run({ home, args: [id, "--to", again, "--data", at.data] }))
      yield* plant({ file: `${folder}/two.example.test.json`, text: "{" })
      const damaged = yield* Effect.flip(run({ home, args: [id, "--to", again, "--data", at.data] }))
      deepStrictEqual(
        [erased.message, damaged.message],
        [
          "That session was erased from a store. Nothing was written.",
          `The copy of the list of erased sessions at ${folder}/two.example.test.json cannot be read. ` +
            "Set it up again with --reference."
        ]
      )
      const isMade = yield* fs.exists(again)
      strictEqual(isMade, false)
    })
  )

  it.effect(
    "asks the Worker for nothing while this machine has no list of erased sessions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const home = yield* homeFolder()
      const stopped = yield* Effect.flip(
        run({ home, args: [id, "--to", `${home}/restored`, "--worker", "https://invented.test"] })
      )
      assertTrue(Str.startsWith("No list of erased sessions is set up here for that store")(stopped.message))
    })
  )

  it.effect(
    "writes nothing from the Worker unless the list of erased sessions was read before the fetch and after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFails, RunNeeds> {
      const fs = yield* FileSystem.FileSystem
      const home = yield* homeFolder()
      const at = yield* place()
      yield* keep({ at, run: "2031-01-03T00-00-00-000Z-aaaaaa", text: line("one"), from: 0 })
      const another = { entries: [refusedSession({ sessionId: "another" })] }
      const copy = RefusedCopy.make({
        reference: SecretReference.make(listReference),
        list: yield* refusedList(another)
      })
      yield* plant({
        file: `${home}/.config/agent-record/refused/invented.test.json`,
        text: yield* RefusedCopy.FromJson.encodeEffect(copy)
      })
      const without = yield* refusedText(another)
      const known = O.some(without)
      const own = Struct.assign(refusedSession({ sessionId: id }), {
        sender: { person: sample.person, machine: sample.machine }
      })
      const holding = yield* refusedText({ entries: [own] })
      const erased = O.some(holding)
      /** Restore with the list as it is before the fetch and as it is from then on, where nothing is one not to be read. */
      const restoring = Effect.fnUntraced(function* (input: {
        readonly to: string
        readonly first: O.Option<string>
        readonly then: O.Option<string>
      }): Effect.fn.Return<
        { readonly said: string; readonly isMade: boolean; readonly wasAsked: boolean },
        RunFails,
        RunNeeds
      > {
        const field = yield* Ref.make(input.first)
        const worker = yield* workerOver({ data: at.data, before: Ref.set(field, input.then) })
        const ended = yield* run({ home, args: [id, "--to", input.to, "--worker", "https://invented.test"] }).pipe(
          withLines,
          listOn(field),
          Effect.provideService(HttpClient.HttpClient, worker.client),
          Effect.result
        )
        const isMade = yield* fs.exists(input.to)
        const asked = yield* worker.asked
        const said = Result.match(ended, { onSuccess: () => "", onFailure: ({ message }) => message })
        return { said, isMade, wasAsked: A.isReadonlyArrayNonEmpty(asked) }
      })
      const unread = "The list of erased sessions could not be read from 1Password. Nothing was written."
      const whole = yield* restoring({ to: `${home}/whole`, first: known, then: known })
      const lost = yield* restoring({ to: `${home}/lost`, first: known, then: O.none() })
      const never = yield* restoring({ to: `${home}/never`, first: O.none(), then: O.none() })
      const gone = yield* restoring({ to: `${home}/gone`, first: known, then: erased })
      deepStrictEqual(
        [whole, lost, never, gone],
        [
          { said: "", isMade: true, wasAsked: true },
          { said: unread, isMade: false, wasAsked: true },
          { said: unread, isMade: false, wasAsked: false },
          { said: "No file of that session is in the store. Nothing was written.", isMade: false, wasAsked: true }
        ]
      )
    })
  )
})
