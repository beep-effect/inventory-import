/**
 * Take an erased session out of a queued run, also when an earlier try stopped halfway. Every session here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { Manifest, Receipt, Segment } from "@beep/agent-record-model/Evidence"
import { TransferStopped } from "@beep/agent-record/AgentRecordTool"

import type { ClearedCopy } from "../src/TrimRun.task.ts"
import { clearCopy, trimRun } from "../src/TrimRun.task.ts"
import { queueRun, runNamed } from "./support/Queue.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

type Fails = PlatformError.PlatformError | S.SchemaError | TransferStopped
type Needs = Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope

const run = runNamed(1)

/** One queued run with what it found, and the ways a test acts on it and looks at it. */
const setUp = Effect.fnUntraced(function* (found: Parameters<typeof queueRun>[0]["found"]): Effect.fn.Return<
  {
    readonly dir: string
    readonly names: ReadonlyArray<string>
    readonly trim: Effect.Effect<number, Fails, FileSystem.FileSystem | Path.Path>
    /** Clear the run as if it had been sent. */
    readonly clear: Effect.Effect<ClearedCopy, Fails, FileSystem.FileSystem | Path.Path>
  },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const data = yield* fs.makeTempDirectoryScoped()
  const names = yield* queueRun({ data, run, found })
  const dir = path.join(data, "outbox", run)
  const refused = yield* refusedList({ entries: [refusedSession({ sessionId: "gone" })] })
  const input = { dir, staging: data, refused }
  return { dir, names, trim: trimRun(input), clear: clearCopy(input) }
})

const coverageAt = Effect.fnUntraced(function* (
  dir: string
): Effect.fn.Return<ReadonlyArray<Receipt["coverage"]["kind"]>, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(`${dir}/receipts.json`)
  const receipts = yield* Receipt.Collection.FromJson.decodeEffect(text)
  return A.map(receipts, ({ coverage }) => coverage.kind)
})

const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)

layer(services)("taking an erased session out of a queued run", (it) => {
  it.effect(
    "finishes a trim that stopped at any removal, whether or not the run keeps a segment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const off = PlatformError.badArgument({ module: "FileSystem", method: "remove" })
      const gone = ["gone.jsonl", "gone/subagents/agent-a.jsonl"]
      const some = { files: [...gone, "stays.jsonl"], left: ["stays.jsonl"], coverage: "Covered" as const }
      const none = { files: gone, left: [], coverage: "Idle" as const }
      for (const { files, left, coverage, removals } of [
        { ...some, removals: 0 },
        { ...some, removals: 1 },
        { ...none, removals: 1 },
        { ...none, removals: 2 }
      ]) {
        const { dir, names, trim } = yield* setUp([{ root: "/a", files }])
        const done = yield* Ref.make(0)
        const remove = (file: string) =>
          Ref.getAndUpdate(done, Num.increment).pipe(
            Effect.flatMap((count) => (count < removals ? fs.remove(file) : Effect.fail(off)))
          )
        const stopping = FileSystem.FileSystem.of(Struct.assign(fs, { remove }))
        const stopped = yield* trim.pipe(Effect.provideService(FileSystem.FileSystem, stopping), Effect.result)
        assertFailure(stopped, off)
        const between = yield* fs.readDirectory(`${dir}/segments`)
        strictEqual(between.length, files.length - removals)
        const isMarked = yield* fs.exists(`${dir}/manifest.json`)
        assertTrue(isMarked)
        yield* trim
        const segments = yield* fs.readDirectory(`${dir}/segments`)
        deepStrictEqual(segments, A.drop(names, files.length - left.length))
        const seen = yield* coverageAt(dir)
        deepStrictEqual(seen, [coverage])
        const hasManifest = yield* fs.exists(`${dir}/manifest.json`)
        strictEqual(hasManifest, A.isReadonlyArrayNonEmpty(left))
        if (!hasManifest) continue
        const text = yield* fs.readFileString(`${dir}/manifest.json`)
        const manifest = yield* Manifest.FromJson.decodeEffect(text)
        deepStrictEqual(
          A.map(manifest.segments, ({ file }) => file),
          left
        )
      }
    })
  )

  it.effect(
    "removes a segment that the manifest never named, and leaves the rest as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { dir, names, trim } = yield* setUp([{ root: "/a", files: ["stays.jsonl"] }])
      const manifest = yield* fs.readFileString(`${dir}/manifest.json`)
      yield* fs.writeFileString(`${dir}/segments/stray.seg`, "left by a read that failed")
      const removed = yield* trim
      strictEqual(removed, 0)
      const segments = yield* fs.readDirectory(`${dir}/segments`)
      deepStrictEqual(segments, names)
      const after = yield* fs.readFileString(`${dir}/manifest.json`)
      strictEqual(after, manifest)
    })
  )

  it.effect(
    "stops before it changes the manifest when a segment that stays is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { dir, names, trim } = yield* setUp([{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }])
      const manifest = yield* fs.readFileString(`${dir}/manifest.json`)
      yield* Effect.forEach(A.take(names, 1), (name) => fs.remove(`${dir}/segments/${name}`), { concurrency: 1 })
      const result = yield* Effect.result(trim)
      assertFailure(
        result,
        TransferStopped.make({
          reason: "A queued run misses a segment that its manifest names; the run stays in the outbox."
        })
      )
      const segments = yield* fs.readDirectory(`${dir}/segments`)
      deepStrictEqual(segments, A.drop(names, 1))
      const after = yield* fs.readFileString(`${dir}/manifest.json`)
      strictEqual(after, manifest)
    })
  )

  it.effect(
    "counts each table of one database by itself, and leaves the receipts of a table that loses nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const staying = { root: "/a", table: "threads", files: ["one.jsonl", "two.jsonl", "three.jsonl"] }
      const untouched = yield* setUp([staying, { root: "/a", table: "messages", files: ["four.jsonl", "five.jsonl"] }])
      const before = yield* fs.readFileString(`${untouched.dir}/receipts.json`)
      yield* untouched.clear
      const after = yield* fs.readFileString(`${untouched.dir}/receipts.json`)
      strictEqual(after, before)

      const cut = yield* setUp([staying, { root: "/a", table: "messages", files: ["gone.jsonl"] }])
      const receiptsAt = fs
        .readFileString(`${cut.dir}/receipts.json`)
        .pipe(Effect.flatMap((text) => Receipt.Collection.FromJson.decodeEffect(text)))
      const [threads] = yield* receiptsAt
      const cleared = yield* cut.clear
      deepStrictEqual(cleared, { removed: 1, left: O.none(), unfinished: O.none() })
      const left = yield* receiptsAt
      deepStrictEqual(left[0], threads)
      const kinds = yield* coverageAt(cut.dir)
      deepStrictEqual(kinds, ["Covered", "Idle"])
    })
  )

  it.effect(
    "takes the erased session's name out of the reason why a source could not be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { dir, trim } = yield* setUp([
        { root: "/a", reason: "Could not read /a/gone.jsonl" },
        { root: "/b", reason: "Could not read /b/stays.jsonl" }
      ])
      const removed = yield* trim
      strictEqual(removed, 0)
      const receipts = yield* fs.readFileString(`${dir}/receipts.json`)
      assertTrue(!Str.includes("gone")(receipts))
      assertTrue(Str.includes("A file could not be read.")(receipts))
      assertTrue(Str.includes("Could not read /b/stays.jsonl")(receipts))
    })
  )

  it.effect(
    "clears a sent run that an earlier clearing left halfway, and takes what no manifest names from any other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const half = yield* setUp([{ root: "/a", files: ["stays.jsonl", "gone.jsonl", "gone/subagents/agent-a.jsonl"] }])
      const manifestFile = `${half.dir}/manifest.json`
      const off = PlatformError.badArgument({ module: "FileSystem", method: "rename" })
      const stopping = FileSystem.FileSystem.of(Struct.assign(fs, { rename: () => Effect.fail(off) }))
      const stopped = yield* half.clear.pipe(Effect.provideService(FileSystem.FileSystem, stopping))
      deepStrictEqual(stopped, { removed: 2, left: O.none(), unfinished: O.some(off) })
      // The erased text is gone already, and the manifest still tells the next clearing what is left to do.
      const between = yield* fs.readDirectory(`${half.dir}/segments`)
      deepStrictEqual(between, A.take(half.names, 1))
      const unfinished = yield* fs.readFileString(manifestFile)
      assertTrue(Str.includes("gone.jsonl")(unfinished))
      const tidied = yield* half.clear
      deepStrictEqual(tidied, { removed: 0, left: O.none(), unfinished: O.none() })
      const finished = yield* fs.readFileString(manifestFile)
      assertTrue(!Str.includes("gone")(finished))
      const kept = yield* fs.readDirectory(`${half.dir}/segments`)
      deepStrictEqual(kept, A.take(half.names, 1))

      const whole = yield* setUp([
        { root: "/a", files: ["stays.jsonl"] },
        { root: "/b", reason: "Could not read /b/gone.jsonl" }
      ])
      const manifest = yield* fs.readFileString(`${whole.dir}/manifest.json`)
      yield* fs.writeFileString(`${whole.dir}/segments/stray.seg`, "left by a read that failed")
      const cleared = yield* whole.clear
      deepStrictEqual(cleared, { removed: 0, left: O.none(), unfinished: O.none() })
      const named = yield* fs.readDirectory(`${whole.dir}/segments`)
      deepStrictEqual(named, whole.names)
      const receipts = yield* fs.readFileString(`${whole.dir}/receipts.json`)
      assertTrue(!Str.includes("gone")(receipts))
      const same = yield* fs.readFileString(`${whole.dir}/manifest.json`)
      strictEqual(same, manifest)
    })
  )

  it.effect(
    "takes a file that no manifest names also from a sent run whose receipts cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { dir, names, clear } = yield* setUp([{ root: "/a", files: ["stays.jsonl"] }])
      yield* fs.writeFileString(`${dir}/segments/stray.seg`, "left by a read that failed")
      yield* fs.writeFileString(`${dir}/receipts.json`, "no receipts")
      const unread = TransferStopped.make({
        reason: "The receipts of a queued run cannot be read; the run stays in the outbox."
      })
      const cleared = yield* clear
      deepStrictEqual(cleared, { removed: 0, left: O.none(), unfinished: O.some(unread) })
      const segments = yield* fs.readDirectory(`${dir}/segments`)
      deepStrictEqual(segments, names)
    })
  )

  it.effect(
    "counts what it removed from a sent run when another file cannot be removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { names, clear } = yield* setUp([
        { root: "/a", files: ["stays.jsonl", "gone.jsonl", "gone/subagents/agent-a.jsonl"] }
      ])
      const off = PlatformError.badArgument({ module: "FileSystem", method: "remove" })
      const isStuck = Str.includes(names[1] ?? "none")
      const remove = (file: string) => (isStuck(file) ? Effect.fail(off) : fs.remove(file))
      const stopping = FileSystem.FileSystem.of(Struct.assign(fs, { remove }))
      const stopped = yield* clear.pipe(Effect.provideService(FileSystem.FileSystem, stopping))
      deepStrictEqual(stopped, { removed: 1, left: O.some(off), unfinished: O.none() })
      const rest = yield* clear
      deepStrictEqual(rest, { removed: 1, left: O.none(), unfinished: O.none() })
    })
  )

  it.effect(
    "goes around a file of a sent run that cannot be removed, and takes it once it can be",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const off = PlatformError.badArgument({ module: "FileSystem", method: "remove" })
      const remove = (file: string) => (Str.endsWith("stray.seg")(file) ? Effect.fail(off) : fs.remove(file))
      const stopping = FileSystem.FileSystem.of(Struct.assign(fs, { remove }))
      // The read that failed left the file behind, so the receipt of its source says that it was not read whole.
      const partly = { root: "/b", reason: "1 file could not be read; 0 segments were still kept" }
      for (const { found, kinds } of [
        { found: [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }], kinds: ["Covered"] as const },
        {
          found: [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }, partly],
          kinds: ["Covered", "Unparsed"] as const
        },
        { found: [{ root: "/a", files: ["gone.jsonl"] }], kinds: ["Idle"] as const },
        { found: [{ root: "/a", files: ["gone.jsonl"] }, partly], kinds: ["Idle", "Unparsed"] as const }
      ]) {
        const { dir, names, clear } = yield* setUp(found)
        const kept = A.take(names, names.length - 1)
        yield* fs.writeFileString(`${dir}/segments/stray.seg`, "left by a read that failed")
        const cleared = yield* clear.pipe(Effect.provideService(FileSystem.FileSystem, stopping))
        deepStrictEqual(cleared, { removed: 1, left: O.some(off), unfinished: O.none() })
        const between = yield* fs.readDirectory(`${dir}/segments`)
        deepStrictEqual(A.sort(between, Order.String), A.sort([...kept, "stray.seg"], Order.String))
        const seen = yield* coverageAt(dir)
        deepStrictEqual(seen, kinds)
        const rest = yield* clear
        deepStrictEqual(rest, { removed: 0, left: O.none(), unfinished: O.none() })
        const after = yield* fs.readDirectory(`${dir}/segments`)
        deepStrictEqual(after, kept)
        const same = yield* coverageAt(dir)
        deepStrictEqual(same, kinds)
        const hasManifest = yield* fs.exists(`${dir}/manifest.json`)
        strictEqual(hasManifest, A.isReadonlyArrayNonEmpty(kept))
        const manifest = hasManifest ? yield* fs.readFileString(`${dir}/manifest.json`) : ""
        assertTrue(!Str.includes("gone")(manifest))
      }
    })
  )

  it.effect(
    "leaves a queued run that has lost its manifest as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { dir, names, trim } = yield* setUp([{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }])
      yield* fs.remove(`${dir}/manifest.json`)
      const before = yield* fs.readFileString(`${dir}/receipts.json`)
      const removed = yield* trim
      strictEqual(removed, 0)
      const segments = yield* fs.readDirectory(`${dir}/segments`)
      deepStrictEqual(A.sort(segments, Order.String), A.sort(names, Order.String))
      const after = yield* fs.readFileString(`${dir}/receipts.json`)
      strictEqual(after, before)
    })
  )

  it.effect(
    "keeps the files and the receipts of a sent run that has lost its manifest, and says that it cannot tell",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const lost = TransferStopped.make({
        reason: "A sent run has segment files and no manifest, so nothing tells whose they are."
      })
      const unread = TransferStopped.make({
        reason: "The receipts of a queued run cannot be read; the run stays in the outbox."
      })
      const partly = yield* setUp([{ root: "/a", reason: "1 file could not be read; 1 segment was still kept" }])
      const partlyRead = yield* fs.readFileString(`${partly.dir}/receipts.json`)
      for (const { receipts, failure } of [
        { receipts: O.none(), failure: lost },
        { receipts: O.some(partlyRead), failure: lost },
        { receipts: O.some("no receipts"), failure: unread }
      ]) {
        const { dir, names, clear } = yield* setUp([{ root: "/a", files: ["stays.jsonl"] }])
        const file = `${dir}/receipts.json`
        yield* fs.remove(`${dir}/manifest.json`)
        yield* receipts.pipe(
          O.map((text) => fs.writeFileString(file, text)),
          Effect.transposeOption
        )
        const before = yield* fs.readFileString(file)
        const cleared = yield* Effect.result(clear)
        assertFailure(cleared, failure)
        const segments = yield* fs.readDirectory(`${dir}/segments`)
        deepStrictEqual(segments, names)
        const after = yield* fs.readFileString(file)
        strictEqual(after, before)
      }
    })
  )

  it.effect(
    "corrects a receipt that counts segments of which the manifest names none, and leaves the other kinds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const counted = yield* setUp([
        { root: "/a", files: ["stays.jsonl"] },
        { root: "/b", files: ["later.jsonl"] }
      ])
      const wrong = yield* fs.readFileString(`${counted.dir}/receipts.json`)
      const { dir, clear } = yield* setUp([
        { root: "/a", files: ["stays.jsonl"] },
        { root: "/b" },
        { root: "/c", reason: "Could not read /c" }
      ])
      const right = yield* fs.readFileString(`${dir}/receipts.json`)
      const own = yield* Receipt.Collection.FromJson.decodeEffect(right)
      const others = yield* Receipt.Collection.FromJson.decodeEffect(wrong)
      const mixed = yield* Receipt.Collection.FromJson.encodeEffect([...others, ...A.drop(own, 2)])
      yield* fs.writeFileString(`${dir}/receipts.json`, mixed)
      yield* clear
      const kinds = yield* coverageAt(dir)
      deepStrictEqual(kinds, ["Covered", "Idle", "Unparsed"])
      yield* clear
      const again = yield* coverageAt(dir)
      deepStrictEqual(again, kinds)
    })
  )

  it.effect(
    "counts two erased segments that are stored as one file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { dir, names, clear } = yield* setUp([{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }])
      const file = `${dir}/manifest.json`
      const text = yield* fs.readFileString(file)
      const manifest = yield* Manifest.FromJson.decodeEffect(text)
      const twice = A.flatMap(manifest.segments, (segment) =>
        segment.file === "gone.jsonl"
          ? A.make(segment, Segment.make(Struct.assign(segment, { file: "gone/subagents/agent-a.jsonl" })))
          : A.make(segment)
      )
      const changed = yield* Manifest.FromJson.encodeEffect(Manifest.make(Struct.assign(manifest, { segments: twice })))
      yield* fs.writeFileString(file, changed)
      const cleared = yield* clear
      deepStrictEqual(cleared, { removed: 2, left: O.none(), unfinished: O.none() })
      const segments = yield* fs.readDirectory(`${dir}/segments`)
      deepStrictEqual(segments, A.take(names, 1))
    })
  )

  it.effect(
    "counts a source again when a trim by another list stopped before the manifest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { dir, trim } = yield* setUp([{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }])
      const receipts = yield* fs.readFileString(`${dir}/receipts.json`)
      const off = PlatformError.badArgument({ module: "FileSystem", method: "rename" })
      const rename: FileSystem.FileSystem["rename"] = (from, to) =>
        Str.endsWith("manifest.json")(to) ? Effect.fail(off) : fs.rename(from, to)
      const stopping = FileSystem.FileSystem.of(Struct.assign(fs, { rename }))
      const stopped = yield* trim.pipe(Effect.provideService(FileSystem.FileSystem, stopping), Effect.result)
      assertFailure(stopped, off)
      const between = yield* fs.readFileString(`${dir}/receipts.json`)
      assertTrue(between !== receipts)
      const other = yield* refusedList({ entries: [refusedSession({ sessionId: "another" })] })
      const removed = yield* trimRun({ dir, staging: dir, refused: other })
      strictEqual(removed, 0)
      const after = yield* fs.readFileString(`${dir}/receipts.json`)
      strictEqual(after, receipts)
    })
  )
})
