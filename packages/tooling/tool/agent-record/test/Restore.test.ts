/**
 * Giving a stored session back as files. Every session and path here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { Segment, Source, WholeFile } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import { RestoreStopped } from "@beep/agent-record/AgentRecordTool"
import { makeRedactor } from "@beep/agent-record/Redaction"

import type { LeftOut } from "../src/RefusedSessions.rules.ts"
import { restoreCommand } from "../src/Restore.command.ts"
import { restoreSession } from "../src/Restore.task.ts"
import type { RestoredFile } from "../src/RestoredFile.rules.ts"
import { hasFault, restoredLines } from "../src/RestoredFile.rules.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"
import { part, store } from "./support/Stored.fixture.ts"

const id = "11111111-2222-4333-8444-555555555555"
const secret = "invented-secret-value-0123456789"
const line = (text: string) => `{"sessionId":"${id}","text":"${text}"}\n`
const size = (text: string) => new TextEncoder().encode(text).length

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
  /** Stored whole at each change, as a file that is rewritten is. */
  readonly isWhole?: boolean
}): Effect.fn.Return<void, Fails, Needs> {
  const { segment, bytes } = yield* part({ file: `${id}.jsonl`, ...input })
  const source = Source.make(Struct.assign(segment.source, { root: input.at.root }))
  yield* store({
    data: input.at.data,
    run: input.run,
    machine: "sample",
    segment: Segment.make(
      Struct.assign(segment, { source, cursor: input.isWhole === true ? WholeFile.make({}) : segment.cursor })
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
}): Effect.fn.Return<ReadonlyArray<RestoredFile & { readonly text: string }>, Fails | RestoreStopped, Needs> {
  const fs = yield* FileSystem.FileSystem
  const { at, refused } = input
  const files = yield* restoreSession({
    data: at.data,
    to: at.to,
    sessionId: id,
    ...(refused === undefined ? {} : { refused })
  }).pipe(Effect.provideService(Redactor, makeRedactor({ machineSecrets: [secret] })))
  return yield* Effect.forEach(
    files,
    (file) => Effect.map(fs.readFileString(file.written), (text) => ({ ...file, text })),
    { concurrency: 1 }
  )
})

/** The command as it is typed. */
const run = Command.runWith(restoreCommand, { version: "0.0.0" })

/** What is said of the files, without the folder that this test made. */
const said = ({ files, to }: { readonly files: ReadonlyArray<RestoredFile>; readonly to: string }) =>
  A.map(restoredLines({ files, to }), (one) => Str.replaceAll(to, "TO")(one))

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
      deepStrictEqual(files[0]?.compared, O.some({ different: 0, later: size(third) }))
      strictEqual(hasFault(files), false)
      strictEqual(files[0]?.written, `${at.to}/sample${at.root}/${id}.jsonl`)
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
        [{ missing: size(second), doubled: 0, compared: O.some({ different: 1, later: 0 }) }]
      )
      strictEqual(hasFault(files), true)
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
      strictEqual(hasFault(crossed), true)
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
      strictEqual(hasFault(files), true)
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
        [{ text: "newer words", compared: O.some({ different: 0, later: 0 }) }]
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
      strictEqual(hasFault(files), false)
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
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof run>> | Effect.Success<ReturnType<typeof run>> | Fails,
      Effect.Services<ReturnType<typeof run>> | Needs
    > {
      const fs = yield* FileSystem.FileSystem
      const at = yield* place()
      const [first, second, third] = [line("one"), line("two"), line("three")]
      yield* keep({ at, run: "a", text: first, from: 0 })
      const { lines } = yield* run([id, "--to", at.to, "--data", at.data]).pipe(withLines)
      const text = yield* fs.readFileString(`${at.to}/sample${at.root}/${id}.jsonl`)
      strictEqual(text, first)
      strictEqual(A.length(lines), 2)
      yield* keep({ at, run: "b", text: third, from: size(first + second) })
      const again = `${at.to}-again`
      const holed = yield* run([id, "--to", again, "--data", at.data]).pipe(Effect.flip, withLines)
      assertTrue(Str.includes("Different or not whole: 1.")(holed.lines[0] ?? ""))
      assertTrue(RestoreStopped.is(holed.value))
      const both = yield* Effect.flip(run([id, "--to", at.to, "--data", at.data, "--worker", "https://invented.test"]))
      strictEqual(both.message, "Choose either --worker or --data.")
    })
  )
})
