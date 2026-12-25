/**
 * Fetch invented evidence twice, over the same client that reads the real Worker, and count what is asked for again.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"

import { Manifest, Segment } from "@beep/agent-record-model/Evidence"
import { RebuildStopped } from "@beep/agent-record/AgentRecordTool"

import { eraseSnapshot } from "../src/EraseSnapshot.task.ts"
import { fetchEvidence, keptEvidenceFolder, readerFolders } from "../src/KeptEvidence.task.ts"
import { remote } from "../src/Transfer.task.ts"

const url = "https://record.example.test"
const earlier = "2031-01-01T00-00-00-000Z-000001"
const later = "2031-01-02T00-00-00-000Z-000002"
const keyIn = (run: string) => (file: string) => `evidence/example/one/${run}/${file}`
const folderOf = (run: string) => `example.one.${run}`
const stopped = (where: string) => RebuildStopped.make({ reason: `Stopped at ${where}` })

type Needs = FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
type Stops = PlatformError.PlatformError | RebuildStopped
type Entry = readonly [string, string]

/** A Worker that holds `first`, lists two keys to a page, notes each object asked for and does `before` it answers. */
const inventedWorker = Effect.fnUntraced(function* (first: ReadonlyArray<Entry>): Effect.fn.Return<{
  readonly held: Ref.Ref<HashMap.HashMap<string, string>>
  readonly asked: Effect.Effect<ReadonlyArray<string>>
  readonly before: Ref.Ref<(key: string) => Effect.Effect<void>>
  readonly client: HttpClient.HttpClient
}> {
  const held = yield* Ref.make(HashMap.fromIterable(first))
  const reads = yield* Ref.make<ReadonlyArray<string>>([])
  const before = yield* Ref.make<(key: string) => Effect.Effect<void>>(() => Effect.void)
  const answer = Effect.fnUntraced(function* (at: URL): Effect.fn.Return<Response> {
    const asked = (name: string) => at.searchParams.get(name) ?? ""
    if (at.pathname === "/rebuild/evidence") {
      const objects = yield* Ref.get(held)
      const keys = objects.pipe(HashMap.keys, A.fromIterable, A.sort(Order.String))
      const from = Num.parse(asked("cursor")).pipe(O.getOrElse(() => 0))
      const page = pipe(keys, A.drop(from), A.take(2))
      return Response.json({ keys: page, ...(from + 2 < keys.length ? { cursor: `${from + 2}` } : {}) })
    }
    const key = `evidence/${asked("person")}/${asked("machine")}/${asked("run")}/${asked("file")}`
    yield* Ref.update(reads, A.append(key))
    const act = yield* Ref.get(before)
    yield* act(key)
    const objects = yield* Ref.get(held)
    return objects.pipe(
      HashMap.get(key),
      O.match({
        onNone: () => new Response(null, { status: 404 }),
        onSome: (text) => new Response(text, { headers: { "content-type": "application/octet-stream" } })
      })
    )
  })
  return {
    held,
    before,
    asked: Ref.getAndSet(reads, []).pipe(Effect.map(A.sort(Order.String))),
    client: HttpClient.make((request, at) =>
      answer(at).pipe(Effect.map((response) => HttpClientResponse.fromWeb(request, response)))
    )
  }
})

/** Fetch into a scope that stays open, and read back what the reader was given, by key. */
const open = Effect.fnUntraced(function* (input: {
  readonly client: HttpClient.HttpClient
  readonly kept: string
}): Effect.fn.Return<
  { readonly given: Effect.Effect<ReadonlyArray<Entry>, PlatformError.PlatformError> },
  Stops,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const { rebuild } = yield* remote({ url, credential: Redacted.make("synthetic-rebuild-credential") }).pipe(
    Effect.provideService(HttpClient.HttpClient, input.client)
  )
  const { objects } = yield* fetchEvidence({ client: rebuild, kept: input.kept, stopped })
  return {
    given: Effect.forEach(
      objects,
      ({ key, path }) => fs.readFileString(path).pipe(Effect.map((text): Entry => [key, text])),
      { concurrency: 1 }
    )
  }
})

/** Fetch, read back what the reader was given, and leave. */
const visit = (input: { readonly client: HttpClient.HttpClient; readonly kept: string }) =>
  open(input).pipe(
    Effect.flatMap((reader) => reader.given),
    Effect.scoped
  )

/** The files under the folder that keeps the evidence. */
const filesIn = Effect.fnUntraced(function* (
  kept: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const names = yield* fs.readDirectory(kept, { recursive: true })
  return pipe(
    names,
    A.filter((name) => Str.endsWith(".seg")(name) || Str.endsWith(".json")(name)),
    A.sort(Order.String)
  )
})

const digestOf = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
})

/** An empty private folder, and the file name of each segment text. */
const prepare = Effect.fnUntraced(function* (
  texts: ReadonlyArray<string>
): Effect.fn.Return<
  { readonly kept: string; readonly names: ReadonlyArray<string> },
  PlatformError.PlatformError,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const names = yield* Effect.forEach(
    texts,
    (text) => digestOf(text).pipe(Effect.map((hex) => `segments/${hex}.seg`)),
    {
      concurrency: 1
    }
  )
  return { kept: path.join(root, "evidence", "record.example.test"), names }
})

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))("the evidence kept on this disk", (it) => {
  it.effect(
    "names the folders of readers in order, and none when nothing was ever kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const { kept } = yield* prepare([])
      const never = yield* readerFolders(kept)
      deepStrictEqual(never, [])
      const fs = yield* FileSystem.FileSystem
      yield* Effect.forEach(
        [".run-second", folderOf(earlier), ".run-first"],
        (name) => fs.makeDirectory(`${kept}/${name}`, { recursive: true }),
        { concurrency: 1, discard: true }
      )
      const names = yield* readerFolders(kept)
      deepStrictEqual(names, [".run-first", ".run-second"])
    })
  )

  it.effect(
    "asks a second time only for the manifests, and sees one that an erase wrote anew",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const { kept, names } = yield* prepare(["invented line\n"])
      const at = keyIn(earlier)
      const before = [
        [at("manifest.json"), "before"],
        [at("receipts.json"), "[]"],
        ...A.map(names, (name): Entry => [at(name), "invented line\n"])
      ] as const
      const worker = yield* inventedWorker(before)
      const first = yield* visit({ client: worker.client, kept })
      deepStrictEqual(first, before)
      const askedFirst = yield* worker.asked
      deepStrictEqual(
        askedFirst,
        A.map(before, ([key]) => key)
      )
      const second = yield* visit({ client: worker.client, kept })
      deepStrictEqual(second, before)
      const askedAgain = yield* worker.asked
      deepStrictEqual(askedAgain, [at("manifest.json")])
      yield* Ref.update(worker.held, HashMap.set(at("manifest.json"), "after"))
      const third = yield* visit({ client: worker.client, kept })
      deepStrictEqual(third[0], [at("manifest.json"), "after"])
    })
  )

  it.effect(
    "removes what the Worker no longer lists, but not from under a reader that has it open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const { kept, names } = yield* prepare(["erased\n", "remains\n"])
      const [erased = "", remains = ""] = names
      const worker = yield* inventedWorker([
        [keyIn(earlier)(erased), "erased\n"],
        [keyIn(earlier)(remains), "remains\n"],
        [keyIn(later)(erased), "erased\n"]
      ])
      const reader = yield* open({ client: worker.client, kept })
      const whole = yield* reader.given
      yield* Ref.update(worker.held, HashMap.removeMany([keyIn(earlier)(erased), keyIn(later)(erased)]))
      const next = yield* visit({ client: worker.client, kept })
      deepStrictEqual(next, [[keyIn(earlier)(remains), "remains\n"]])
      const fs = yield* FileSystem.FileSystem
      const folders = yield* fs.readDirectory(kept)
      deepStrictEqual(A.filter(folders, Str.startsWith("example.")), [folderOf(earlier)])
      const segments = yield* fs.readDirectory(`${kept}/${folderOf(earlier)}/segments`)
      deepStrictEqual(segments, [Str.replace("segments/", "")(remains)])
      strictEqual(whole.length, 3)
      const still = yield* reader.given
      deepStrictEqual(still, whole)
    })
  )

  it.effect(
    "stops at a kept segment that an erase takes from the Worker during the fetch, and removes the copy",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const { kept, names } = yield* prepare(["erased\n"])
      const [name = ""] = names
      const at = keyIn(earlier)
      const worker = yield* inventedWorker([
        [at("manifest.json"), "invented"],
        [at(name), "erased\n"]
      ])
      yield* visit({ client: worker.client, kept })
      const files = yield* filesIn(kept)
      deepStrictEqual(files, [`${folderOf(earlier)}/${name}`])
      yield* Ref.set(worker.before, () => Ref.update(worker.held, HashMap.remove(at(name))))
      const refused = yield* visit({ client: worker.client, kept }).pipe(Effect.result)
      assertFailure(refused, stopped(at(name)))
      const left = yield* filesIn(kept)
      deepStrictEqual(left, [])
    })
  )

  it.effect(
    "removes a copy that it kept itself when the Worker no longer has it by the time another fetch fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { kept, names } = yield* prepare(["erased\n"])
      const [name = ""] = names
      const first = keyIn(earlier)(name)
      const second = keyIn(later)(name)
      const worker = yield* inventedWorker([
        [first, "erased\n"],
        [second, "erased\n"]
      ])
      const onceKept = fs
        .exists(`${kept}/${folderOf(earlier)}/${name}`)
        .pipe(Effect.repeat({ until: (there) => there }), Effect.orDie)
      yield* Ref.set(worker.before, (key) =>
        key === second
          ? onceKept.pipe(Effect.andThen(Ref.update(worker.held, HashMap.removeMany([first, second]))))
          : Effect.void
      )
      const refused = yield* visit({ client: worker.client, kept }).pipe(Effect.result)
      assertFailure(refused, stopped(second))
      const left = yield* filesIn(kept)
      deepStrictEqual(left, [])
    })
  )

  it.effect(
    "fetches a damaged copy again and puts the whole one in its place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { kept, names } = yield* prepare(["invented line\n"])
      const [name = ""] = names
      const at = keyIn(earlier)
      const worker = yield* inventedWorker([
        [at("receipts.json"), "[]"],
        [at(name), "invented line\n"]
      ])
      const first = yield* visit({ client: worker.client, kept })
      yield* worker.asked
      const files = yield* filesIn(kept)
      strictEqual(files.length, 2)
      yield* Effect.forEach(files, (file) => fs.writeFileString(`${kept}/${file}`, "["), { concurrency: 1 })
      const second = yield* visit({ client: worker.client, kept })
      deepStrictEqual(second, first)
      const askedAgain = yield* worker.asked
      deepStrictEqual(askedAgain, [at("receipts.json"), at(name)])
      yield* visit({ client: worker.client, kept })
      const askedLast = yield* worker.asked
      deepStrictEqual(askedLast, [])
    })
  )

  it.effect(
    "gives a segment that does not match its name as it came, and keeps neither it nor receipts it cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const { kept } = yield* prepare([])
      const at = keyIn(earlier)
      const held = [
        [at("receipts.json"), "unreadable"],
        [at(`segments/${Str.repeat("a", 64)}.seg`), "damaged"]
      ] as const
      const worker = yield* inventedWorker(held)
      const given = yield* visit({ client: worker.client, kept })
      deepStrictEqual(given, held)
      const files = yield* filesIn(kept)
      deepStrictEqual(files, [])
      yield* worker.asked
      yield* visit({ client: worker.client, kept })
      const askedAgain = yield* worker.asked
      strictEqual(askedAgain.length, 2)
    })
  )

  it.effect(
    "stops at a key that is not evidence and leaves what it kept as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const { kept, names } = yield* prepare(["invented line\n"])
      const [name = ""] = names
      const worker = yield* inventedWorker([[keyIn(earlier)(name), "invented line\n"]])
      yield* visit({ client: worker.client, kept })
      const files = yield* filesIn(kept)
      strictEqual(files.length, 1)
      yield* Ref.set(worker.held, HashMap.make(["evidence/example/one/../escape", "invented"]))
      const refused = yield* visit({ client: worker.client, kept }).pipe(Effect.result)
      assertFailure(refused, stopped("an unrecognized evidence key"))
      const after = yield* filesIn(kept)
      deepStrictEqual(after, files)
    })
  )

  it.effect(
    "removes the folder of a reader that was killed a day ago, and not one of today's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { kept } = yield* prepare([])
      const now = yield* TestClock.withLive(DateTime.now)
      yield* now.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const folders = [
        [".run-killed", Duration.days(2)],
        [".run-working", Duration.hours(2)]
      ] as const
      for (const [name, age] of folders) {
        const made = now.pipe(DateTime.subtractDuration(age), DateTime.toDateUtc)
        yield* fs.makeDirectory(`${kept}/${name}`, { recursive: true })
        yield* fs.utimes(`${kept}/${name}`, made, made)
      }
      const worker = yield* inventedWorker([])
      yield* visit({ client: worker.client, kept })
      const left = yield* fs.readDirectory(kept)
      deepStrictEqual(left, [".run-working"])
    })
  )

  it.effect(
    "gives an erase the copies that a rebuild kept, and stops it at a segment that is not what its name says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops | S.SchemaError, Needs> {
      const { kept, names } = yield* prepare(["invented line\n"])
      const [name = ""] = names
      const at = keyIn(earlier)
      const segment = yield* Segment.decodeEffect({
        source: {
          harness: "ClaudeCode",
          repository: "sample/repo",
          root: "/invented",
          capture: { kind: "AppendOnly" }
        },
        writer: { person: "example", machine: "one", account: { kind: "Unknown" } },
        file: "session.jsonl",
        sha256: pipe(name, Str.replace("segments/", ""), Str.replace(".seg", "")),
        cursor: { kind: "Bytes", from: 0, to: 14 },
        size: 14,
        capturedAt: "2031-01-01T00:00:00Z"
      })
      const manifest = yield* Manifest.FromJson.encodeEffect(
        Manifest.make({ writer: segment.writer, createdAt: segment.capturedAt, segments: [segment], redactions: [] })
      )
      const worker = yield* inventedWorker([
        [at("manifest.json"), manifest],
        [at(name), "invented line\n"]
      ])
      yield* visit({ client: worker.client, kept })
      yield* worker.asked
      const snapshot = eraseSnapshot({ url, kept }).pipe(
        Effect.provideService(HttpClient.HttpClient, worker.client),
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({ AGENT_RECORD_REBUILD: "synthetic-rebuild-credential" })
        )
      )
      const { captures, objects } = yield* snapshot.pipe(Effect.orDie)
      strictEqual(captures.length, 1)
      assertTrue(HashMap.has(objects, at(name)))
      const asked = yield* worker.asked
      deepStrictEqual(asked, [at("manifest.json")])
      const damaged = at(`segments/${Str.repeat("a", 64)}.seg`)
      yield* Ref.update(worker.held, HashMap.set(damaged, "damaged"))
      const refused = yield* snapshot.pipe(Effect.result)
      assertFailure(
        refused,
        RebuildStopped.make({
          reason: `Evidence could not be fully read or decoded at ${damaged}. No erase started; coverage is incomplete.`
        })
      )
    })
  )

  it.effect(
    "keeps the evidence of two Workers apart",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Needs> {
      const folder = (worker: string) =>
        keptEvidenceFolder(worker).pipe(
          Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: "/invented/home" })),
          Effect.orDie
        )
      const shared = yield* folder(url)
      strictEqual(shared, "/invented/home/.cache/agent-record/evidence/record.example.test")
      const local = yield* folder("http://127.0.0.1:8787")
      strictEqual(local, "/invented/home/.cache/agent-record/evidence/127.0.0.1_8787")
    })
  )
})
