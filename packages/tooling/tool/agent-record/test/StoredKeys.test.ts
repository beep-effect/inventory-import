/**
 * The count of secrets in the store finds each planted one, prints numbers alone, asks the Worker only to read, and
 * works on a machine whose disk takes no write. Every session, name and secret is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertSuccess, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { Sha256 } from "@beep/agent-record-model/Common"
import { Manifest, Segment } from "@beep/agent-record-model/Evidence"

import { packSegment } from "../src/SegmentBytes.rules.ts"
import { storedKeysCommand } from "../src/StoredKeys.command.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import { saidFailure } from "./support/Processes.fixture.ts"
import { part } from "./support/Stored.fixture.ts"

type Needs = Command.Environment | Digest.Digest

/** An invented GitHub token, in two parts so that no scan of this file takes it for a real one. */
const token = A.join(["gh", "p_CanaryCanaryCanary0123456789abcdefgh"], "")

const run = "evidence/invented/sample/2031-01-03T00-00-00-000Z-000001"
const kept = "11111111-1111-4111-8111-111111111111"
const hidden = "22222222-2222-4222-8222-222222222222"

/** A line of a transcript with this text in it. */
const said = (text: string): string => `{"type":"user","text":"${text}"}\n`

/** What a store holds, by key. An object that is gone is still listed, and does not come. */
type Objects = HashMap.HashMap<string, O.Option<Uint8Array>>

/** One stored segment with the entry that its manifest holds for it. */
interface Stored {
  readonly segment: Segment
  readonly bytes: Uint8Array
}

/** One range of a session's file, stored as it is or packed. */
const stored = Effect.fnUntraced(function* (input: {
  readonly file: string
  readonly text: string
  readonly from?: number
  readonly isPacked?: boolean
}): Effect.fn.Return<Stored, S.SchemaError, Digest.Digest> {
  const digest = yield* Digest.Digest
  const { segment, bytes } = yield* part({ from: 0, ...input })
  const held = input.isPacked === true ? packSegment(bytes) : bytes
  const sha256 = yield* digest.digestHex(Digest.sha256, held)
  return {
    segment: Segment.make(Struct.assign(segment, { sha256: Sha256.make(sha256) })),
    bytes: held
  }
})

const keyOf = ({ segment }: Stored): string => `${run}/segments/${segment.sha256}.seg`

/** The store that holds these segments, and the manifest that names them. */
const holding = Effect.fnUntraced(function* (
  segments: A.NonEmptyReadonlyArray<Stored>
): Effect.fn.Return<Objects, S.SchemaError> {
  const [{ segment }] = segments
  const manifest = yield* Manifest.FromJson.encodeEffect(
    Manifest.make({
      writer: segment.writer,
      createdAt: segment.capturedAt,
      segments: A.map(segments, ({ segment }) => segment),
      redactions: []
    })
  )
  return HashMap.fromIterable<string, O.Option<Uint8Array>>([
    [`${run}/manifest.json`, O.some(new TextEncoder().encode(manifest))] as const,
    ...A.map(segments, (one) => [keyOf(one), O.some(one.bytes)] as const)
  ])
})

/** A Worker that holds these objects, lists them in pages of two, and keeps how it was asked. */
const worker = Effect.fnUntraced(function* (objects: Objects): Effect.fn.Return<{
  readonly client: HttpClient.HttpClient
  readonly methods: Ref.Ref<ReadonlyArray<string>>
}> {
  const methods = yield* Ref.make<ReadonlyArray<string>>([])
  const answer = (at: URL): Response => {
    const asked = (name: string) => at.searchParams.get(name) ?? ""
    if (at.pathname === "/rebuild/evidence") {
      const keys = objects.pipe(HashMap.keys, A.fromIterable)
      const from = Num.parse(asked("cursor")).pipe(O.getOrElse(() => 0))
      const page = pipe(keys, A.drop(from), A.take(2))
      return Response.json({
        keys: page,
        ...(from + 2 < keys.length ? { cursor: `${from + 2}` } : {})
      })
    }
    return objects.pipe(
      HashMap.get(`evidence/${asked("person")}/${asked("machine")}/${asked("run")}/${asked("file")}`),
      O.flatten,
      O.match({
        onNone: () => new Response(null, { status: 404 }),
        onSome: (bytes) =>
          new Response(Uint8Array.from(bytes), {
            headers: { "content-type": "application/octet-stream" }
          })
      })
    )
  }
  return {
    methods,
    client: HttpClient.make((request, at) =>
      Ref.update(methods, A.append(request.method)).pipe(Effect.as(HttpClientResponse.fromWeb(request, answer(at))))
    )
  }
})

/** A disk with nothing on it. It refuses every read and every write. */
const noDisk = FileSystem.makeNoop({})

/** A disk that gives the list of private models and nothing else. It refuses every write. */
const readOnly = FileSystem.makeNoop({
  readFileString: (file) =>
    file === "/invented/.config/agent-record/private-models.json"
      ? Effect.succeed('{"prefixes":["private/"]}')
      : noDisk.readFileString(file)
})

/** Run the command on a store that holds these objects. Gives what it printed and how it asked the Worker. */
const counted = Effect.fnUntraced(function* (
  objects: Objects
): Effect.fn.Return<{ readonly lines: ReadonlyArray<string>; readonly methods: ReadonlyArray<string> }, never, Needs> {
  const { client, methods } = yield* worker(objects)
  const ended = yield* Command.runWith(storedKeysCommand, { version: "0.0.0" })([
    "--worker",
    "https://record.example.test"
  ]).pipe(
    Effect.provideService(HttpClient.HttpClient, client),
    Effect.provideService(FileSystem.FileSystem, readOnly),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ HOME: "/invented", AGENT_RECORD_REBUILD: "synthetic-rebuild-credential" })
    ),
    Effect.result,
    Effect.map(saidFailure),
    withLines
  )
  assertSuccess(ended.value, undefined)
  const used = yield* Ref.get(methods)
  return { lines: ended.lines, methods: A.dedupe(used) }
})

/** What the command prints for these numbers. */
const report = (numbers: {
  readonly read: number
  readonly unread?: number
  readonly holding: number
  readonly tokens: number
  readonly lines: number
  readonly unreadable?: number
  readonly leftOut?: number
  readonly unnamed?: number
}): ReadonlyArray<string> => [
  `Stored objects read: ${numbers.read}. Could not be read: ${numbers.unread ?? 0}.`,
  `Objects with something that looks like a key: ${numbers.holding}.`,
  "  AnthropicKey: 0",
  "  OpenAiKey: 0",
  `  GitHubToken: ${numbers.tokens}`,
  "  AwsAccessKey: 0",
  "  SlackToken: 0",
  "  OnePasswordToken: 0",
  "  PrivateKey: 0",
  "  Jwt: 0",
  "  HighEntropy: 0",
  "  MachineSecret: 0",
  `Lines of transcripts: ${numbers.lines}. Lines that are not whole: ${numbers.unreadable ?? 0}.`,
  `Sessions left out since a private model ran in them: ${numbers.leftOut ?? 0}.`,
  `Segments not read since no manifest names them: ${numbers.unnamed ?? 0}.`,
  "HighEntropy is text that only looks random. MachineSecret knows the secrets of this command's environment alone.",
  "Nothing was written."
]

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))("the count of stored keys", (it) => {
  it.effect(
    "finds a key at a line's start and after an escape, in plain and in packed segments, and only reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const atStart = yield* stored({
        file: `${kept}/tool-results/a.txt`,
        text: `${token}\nplain words\n`
      })
      const packedStart = yield* stored({
        file: `${kept}/tool-results/b.txt`,
        text: `words\n${token}\n`,
        isPacked: true
      })
      const escaped = yield* stored({ file: `${kept}.jsonl`, text: said(`first\\n${token}`) })
      const packedEscaped = yield* stored({
        file: `${kept}.jsonl`,
        from: 500,
        text: `${said(`again\\n${token} and\\n${token}`)}{"cut":\n`,
        isPacked: true
      })
      const objects = yield* holding([atStart, packedStart, escaped, packedEscaped])
      const { lines, methods } = yield* counted(objects)
      deepStrictEqual(lines, report({ read: 5, holding: 4, tokens: 5, lines: 3, unreadable: 1 }))
      deepStrictEqual(methods, ["GET"])
    })
  )

  it.effect(
    "says nothing of what it read but numbers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const one = yield* stored({ file: `${kept}.jsonl`, text: said(`\\n${token}`) })
      const objects = yield* holding([one])
      const { lines } = yield* counted(objects)
      const printed = A.join(lines, "\n")
      const secrets = [token, "Canary", kept, one.segment.sha256, "invented", "sample", "2031", "evidence/", "/sample"]
      deepStrictEqual(
        A.filter(secrets, (secret) => Str.includes(secret)(printed)),
        []
      )
      assertTrue(Str.includes("GitHubToken: 1")(printed))
    })
  )

  it.effect(
    "leaves out the whole session of a private model, whichever of its files names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const words = yield* stored({ file: `${hidden}.jsonl`, text: said(`\\n${token}`) })
      const child = yield* stored({
        file: `${hidden}/subagents/agent-a.jsonl`,
        text: modelLine("private/large")
      })
      const other = yield* stored({
        file: `${kept}.jsonl`,
        text: `${modelLine()}${said(`\\n${token}`)}`
      })
      const objects = yield* holding([words, child, other])
      const { lines } = yield* counted(objects)
      deepStrictEqual(lines, report({ read: 2, holding: 1, tokens: 1, lines: 2, leftOut: 1 }))
    })
  )

  it.effect(
    "counts what it could not read: a damaged segment, one that is gone, and one that no manifest names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Needs> {
      const damaged = yield* stored({ file: `${kept}.jsonl`, text: said("whole"), isPacked: true })
      const cut: Uint8Array = Uint8Array.from(A.take(damaged.bytes, 12))
      const gone = yield* stored({ file: `${kept}.jsonl`, from: 300, text: said("gone") })
      const unnamed = yield* stored({ file: `${kept}.jsonl`, from: 900, text: said(token) })
      const named = yield* holding([damaged, gone])
      const objects = named.pipe(
        HashMap.set(keyOf(damaged), O.some(cut)),
        HashMap.set(keyOf(gone), O.none()),
        HashMap.set(keyOf(unnamed), O.some(unnamed.bytes))
      )
      const { lines } = yield* counted(objects)
      deepStrictEqual(lines, report({ read: 1, unread: 2, holding: 0, tokens: 0, lines: 0, unnamed: 1 }))
    })
  )
})
