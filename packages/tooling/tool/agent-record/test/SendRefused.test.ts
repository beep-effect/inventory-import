/**
 * What a sending does with the list of erased sessions: a run not begun goes without them, a run half sent is finished
 * as it was, and nothing goes while the list cannot be read or an erase holds the queue. Each sending also clears the
 * copies of what was sent before. Every session is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as TestClock from "effect/testing/TestClock"

import type { RebuildStopped, RefusalsStopped } from "@beep/agent-record/AgentRecordTool"
import { TransferStopped } from "@beep/agent-record/AgentRecordTool"

import { rebuild } from "../src/Rebuild.task.ts"
import { refusedCommand } from "../src/Refused.command.ts"
import type { RefusedSessions } from "../src/RefusedSessions.schema.ts"
import { sendCommand } from "../src/Transfer.command.ts"
import type { Sent } from "../src/Transfer.task.ts"
import { send } from "../src/Transfer.task.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { saidFailure } from "./support/Processes.fixture.ts"
import { queueRun, runNamed, workerTaking } from "./support/Queue.fixture.ts"
import { listOn, listReference, refusedList, refusedSession, refusedText } from "./support/Refused.fixture.ts"

type Fails =
  | CliError.CliError
  | Config.ConfigError
  | PlatformError.PlatformError
  | RebuildStopped
  | RefusalsStopped
  | S.SchemaError
  | TransferStopped
type Needs = Command.Environment | Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope

const url = "https://record.example.test"
const [first, second, third] = [runNamed(1), runNamed(2), runNamed(3)]
const erased = refusedSession({ sessionId: "gone" })

/** A machine with a writer token, an empty data folder, and a Worker that notes what it takes. */
const setUp = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly home: string
    readonly tokenFile: string
    readonly taken: Ref.Ref<ReadonlyArray<string>>
    /** Send what is queued with this list, to a Worker that fails on the file named. */
    readonly sending: (input: {
      readonly list: O.Option<RefusedSessions>
      readonly failsOn?: string
      readonly failsAs?: "Failed" | "Unauthorized"
    }) => Effect.Effect<Sent, Fails, FileSystem.FileSystem | Path.Path>
  },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const home = yield* fs.makeTempDirectoryScoped()
  const tokenFile = path.join(home, "token")
  yield* fs.writeFileString(tokenFile, "invented")
  const taken = yield* Ref.make<ReadonlyArray<string>>([])
  return {
    home,
    tokenFile,
    taken,
    sending: ({ list, ...worker }) =>
      send({ data: home, url, tokenFile, refusals: Effect.succeed(list) }).pipe(workerTaking({ taken, ...worker }))
  }
})

/** What the Worker took of one run, in the order it took them. */
const takenOf = ({ taken, run }: { readonly taken: Ref.Ref<ReadonlyArray<string>>; readonly run: string }) =>
  Ref.get(taken).pipe(
    Effect.map((names) => A.map(A.filter(names, Str.startsWith(`${run}/`)), (name) => Str.replace(`${run}/`, "")(name)))
  )

/** What a sending says when segments of an erased session went with a run that was begun before. */
const wentWith = ({ run, segments }: { readonly run: string; readonly segments: number }): string =>
  `Segments of erased sessions that went with ${run}, whose sending had begun before: ${segments}. Erase those sessions again.`

/** What a sending says when it took segments of erased sessions out of the copies of earlier runs. */
const removedFromCopies = (segments: string): string =>
  `Removed ${segments} of erased sessions from the copies of what was sent before.`

/** The end of a capture's own words on a source of which nothing was kept. */
const noneKept = "1 file could not be read; 0 segments were still kept"

/** What a sending says of a run that holds only what a failed read left behind. */
const passedOver = (run: string): string =>
  `Passed over ${run}: it holds pieces of a file that could not be read to its end, and no manifest names them. It stays in the outbox. The next capture reads that file again.`

const segmentsOf = (names: ReadonlyArray<string>) => A.map(A.sort(names, Str.Order), (name) => `segments/${name}`)

const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)

layer(services)("sending with a list of erased sessions", (it) => {
  it.effect(
    "leaves an erased session and its sub-agents out of a run not begun, and the rebuild finds no damage",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { home, taken, sending } = yield* setUp()
      yield* queueRun({ data: home, run: first, found: [{ root: "/a", files: ["before.jsonl"] }] })
      yield* sending({ list: O.none() })
      const names = yield* queueRun({
        data: home,
        run: second,
        found: [
          { root: "/a", files: ["stays.jsonl", "gone.jsonl", "gone/subagents/agent-a.jsonl"] },
          { root: "/b", files: ["gone.jsonl"] }
        ]
      })
      yield* queueRun({ data: home, run: third, found: [{ root: "/a", files: ["gone.jsonl"] }] })
      const list = yield* refusedList({ entries: [erased] })
      const sent = yield* sending({ list: O.some(list) })
      strictEqual(sent.runs, 2)
      const some = yield* takenOf({ taken, run: second })
      deepStrictEqual(some, [...segmentsOf(A.take(names, 1)), "receipts.json", "manifest.json"])
      const none = yield* takenOf({ taken, run: third })
      deepStrictEqual(none, ["receipts.json"])
      const texts = yield* Effect.forEach(
        [`${second}/receipts.json`, `${second}/manifest.json`, `${third}/receipts.json`],
        (file) => fs.readFileString(`${home}/sent/${file}`),
        { concurrency: 1 }
      )
      assertTrue(!A.some(texts, Str.includes("gone")))
      const said = yield* rebuild({ data: home })
      assertTrue(Str.includes("Read 2 sessions (session 2,")(said))
      assertTrue(Str.includes("with 0 unread rows.")(said))
    })
  )

  it.effect(
    "passes over a run that holds only what a failed read left behind, at each sending, and sends the ones after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { home, taken, sending } = yield* setUp()
      yield* queueRun({
        data: home,
        run: first,
        found: [
          { root: "/a", reason: noneKept },
          { root: "/b", reason: "Could not list it" }
        ]
      })
      const piece = `${home}/outbox/${first}/segments/${Str.repeat(64)("a")}.seg`
      yield* fs.writeFileString(piece, "a piece")
      const list = yield* refusedList({ entries: [erased] })
      yield* Effect.forEach(
        [second, third],
        Effect.fnUntraced(function* (run): Effect.fn.Return<void, Fails, Needs> {
          const names = yield* queueRun({ data: home, run, found: [{ root: "/a", files: ["stays.jsonl"] }] })
          const { value, lines } = yield* sending({ list: O.some(list) }).pipe(withLines)
          strictEqual(value.runs, 1)
          assertTrue(A.contains(lines, passedOver(first)))
          const went = yield* takenOf({ taken, run })
          deepStrictEqual(went, [...segmentsOf(names), "receipts.json", "manifest.json"])
        }),
        { concurrency: 1 }
      )
      const none = yield* takenOf({ taken, run: first })
      deepStrictEqual(none, [])
      const waiting = yield* fs.readDirectory(`${home}/outbox`)
      deepStrictEqual(waiting, [first])
      const isThere = yield* fs.exists(piece)
      assertTrue(isThere)
    }, Effect.scoped)
  )

  it.effect(
    "stops at a run that lost the manifest of what it kept, since those lines are not captured again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      for (const found of [
        [{ root: "/a", files: ["stays.jsonl"] }],
        [{ root: "/a", reason: "1 file could not be read; 1 segment was still kept" }],
        [{ root: "/a", reason: "1 file could not be read; 10 segments were still kept" }],
        [
          { root: "/a", reason: noneKept },
          { root: "/b", files: ["stays.jsonl"] }
        ]
      ]) {
        const { home, taken, sending } = yield* setUp()
        yield* queueRun({ data: home, run: first, found })
        yield* queueRun({ data: home, run: second, found: [{ root: "/a", files: ["later.jsonl"] }] })
        const dir = `${home}/outbox/${first}`
        yield* fs.writeFileString(`${dir}/segments/${Str.repeat(64)("a")}.seg`, "a piece")
        yield* fs.remove(`${dir}/manifest.json`, { force: true })
        const cut = yield* Effect.result(sending({ list: O.none() }))
        assertFailure(cut, TransferStopped.make({ reason: "A capture with segments is missing its manifest." }))
        const sent = yield* Ref.get(taken)
        deepStrictEqual(sent, [])
      }
    }, Effect.scoped)
  )

  it.effect(
    "finishes a run half sent before any other, as it was, and says what of an erased session went with it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { home, taken, sending } = yield* setUp()
      const found = [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }]
      const half = yield* queueRun({ data: home, run: second, found })
      const cut = yield* Effect.result(sending({ list: O.none(), failsOn: `${second}/receipts.json` }))
      assertFailure(
        cut,
        TransferStopped.make({
          reason: `The Worker did not acknowledge ${second}/receipts.json, or an erase is running; the run stays in the outbox.`
        })
      )
      yield* Ref.set(taken, [])
      // A clock set back gives a later run an earlier name.
      const later = yield* queueRun({ data: home, run: first, found })
      const list = yield* refusedList({ entries: [erased] })
      const { lines } = yield* withLines(sending({ list: O.some(list) }))
      const all = yield* Ref.get(taken)
      deepStrictEqual(all, [
        ...A.map([...segmentsOf(half), "receipts.json", "manifest.json"], (file) => `${second}/${file}`),
        ...A.map([...segmentsOf(A.take(later, 1)), "receipts.json", "manifest.json"], (file) => `${first}/${file}`)
      ])
      assertTrue(A.contains(lines, wentWith({ run: second, segments: 1 })))
    })
  )

  it.effect(
    "takes a run as not begun when the Worker refused the credential on its first file, and only then",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const list = yield* refusedList({ entries: [erased] })
      const sentAfter = Effect.fnUntraced(function* (
        failures: ReadonlyArray<"Failed" | "Unauthorized">
      ): Effect.fn.Return<
        { readonly names: ReadonlyArray<string>; readonly files: ReadonlyArray<string> },
        Fails,
        Needs
      > {
        const { home, taken, sending } = yield* setUp()
        yield* queueRun({ data: home, run: first, found: [{ root: "/a", files: ["before.jsonl"] }] })
        yield* sending({ list: O.none() })
        const found = [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }]
        const names = yield* queueRun({ data: home, run: second, found })
        const failsOn = `${second}/${A.join(A.take(segmentsOf(names), 1), "")}`
        yield* Effect.forEach(
          failures,
          Effect.fnUntraced(function* (failsAs): Effect.fn.Return<void, Fails, Needs> {
            const cut = yield* Effect.result(sending({ list: O.none(), failsOn, failsAs }))
            assertFailure(
              cut,
              TransferStopped.make({
                reason: `The Worker did not acknowledge ${failsOn}, or an erase is running; the run stays in the outbox.`
              })
            )
          }),
          { concurrency: 1, discard: true }
        )
        yield* sending({ list: O.some(list) })
        const files = yield* takenOf({ taken, run: second })
        return { names, files }
      })
      const refused = yield* sentAfter(["Unauthorized"])
      deepStrictEqual(refused.files, [...segmentsOf(A.take(refused.names, 1)), "receipts.json", "manifest.json"])
      // The first file may have been stored before the failure, and the refusal after it does not undo that.
      const failed = yield* sentAfter(["Failed", "Unauthorized"])
      deepStrictEqual(failed.files, [...segmentsOf(failed.names), "receipts.json", "manifest.json"])
    })
  )

  it.effect(
    "takes the oldest run as begun when no sending left a note, and trims the next",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { home, taken, sending } = yield* setUp()
      const found = [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }]
      const oldest = yield* queueRun({ data: home, run: first, found })
      const next = yield* queueRun({ data: home, run: second, found })
      const list = yield* refusedList({ entries: [erased] })
      const { lines } = yield* withLines(sending({ list: O.some(list) }))
      const whole = yield* takenOf({ taken, run: first })
      deepStrictEqual(whole, [...segmentsOf(oldest), "receipts.json", "manifest.json"])
      const trimmed = yield* takenOf({ taken, run: second })
      deepStrictEqual(trimmed, [...segmentsOf(A.take(next, 1)), "receipts.json", "manifest.json"])
      assertTrue(A.contains(lines, wentWith({ run: first, segments: 1 })))
      assertTrue(!A.contains(lines, wentWith({ run: second, segments: 1 })))
    })
  )

  it.effect(
    "asks for the list again before each run, so an erase that begins meanwhile is seen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const before = yield* refusedList({ entries: [] })
      const end = "1970-01-02T00:00:00.000Z"
      const holding = yield* refusedList({ entries: [erased], heldUntil: end })
      const listing = yield* refusedList({ entries: [erased] })
      const sendWhile = Effect.fnUntraced(function* (
        after: RefusedSessions
      ): Effect.fn.Return<
        { readonly sent: Sent; readonly names: ReadonlyArray<string>; readonly later: ReadonlyArray<string> },
        Fails,
        Needs
      > {
        const { home, tokenFile, taken } = yield* setUp()
        yield* queueRun({ data: home, run: first, found: [{ root: "/a", files: ["before.jsonl"] }] })
        const names = yield* queueRun({
          data: home,
          run: second,
          found: [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }]
        })
        const reads = yield* Ref.make(0)
        const refusals = Ref.getAndUpdate(reads, Num.increment).pipe(
          // The first two readings are for the copies of earlier runs and for the first run.
          Effect.map((count) => O.some(count < 2 ? before : after))
        )
        const sent = yield* send({ data: home, url, tokenFile, refusals }).pipe(workerTaking({ taken }))
        const later = yield* takenOf({ taken, run: second })
        return { sent, names, later }
      })
      const held = yield* sendWhile(holding)
      strictEqual(held.sent.runs, 1)
      assertSome(O.map(held.sent.heldUntil, DateTime.formatIso), end)
      deepStrictEqual(held.later, [])
      const listed = yield* sendWhile(listing)
      strictEqual(listed.sent.runs, 2)
      deepStrictEqual(listed.later, [...segmentsOf(A.take(listed.names, 1)), "receipts.json", "manifest.json"])
    })
  )

  it.effect(
    "sends as before without a list, and nothing while the list cannot be read or an erase holds the queue",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { home, tokenFile, taken } = yield* setUp()
      const field = yield* Ref.make(O.none<string>())
      const atHome = Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home }))
      const sendAll = Command.runWith(sendCommand, { version: "0.0.0" })([
        "--worker",
        url,
        "--token-file",
        tokenFile,
        "--data",
        home
      ]).pipe(workerTaking({ taken }), listOn(field), atHome)
      const waiting = fs.readDirectory(`${home}/outbox`)

      yield* queueRun({ data: home, run: first, found: [{ root: "/a", files: ["gone.jsonl"] }] })
      const unlisted = yield* withLines(sendAll)
      assertTrue(
        A.contains(
          unlisted.lines,
          "No list of erased sessions is set up for this store, so none is left out. See agents refused."
        )
      )
      const before = yield* Ref.get(taken)
      strictEqual(before.length, 3)

      yield* queueRun({ data: home, run: second, found: [{ root: "/a", files: ["stays.jsonl"] }] })
      const holding = yield* refusedText({ entries: [erased], heldUntil: "1970-01-02T00:00:00.000Z" })
      yield* Ref.set(field, O.some(holding))
      yield* Command.runWith(refusedCommand, { version: "0.0.0" })([
        "--worker",
        url,
        "--reference",
        listReference
      ]).pipe(listOn(field), atHome)
      yield* Ref.set(field, O.none())
      const unread = yield* Effect.result(sendAll)
      assertFailure(saidFailure(unread), {
        tag: "TransferStopped",
        reason:
          "The list of erased sessions could not be read from 1Password. The runs not sent yet stay in the outbox."
      })

      yield* Ref.set(field, O.some(holding))
      const held = yield* withLines(sendAll)
      assertTrue(
        A.contains(
          held.lines,
          "An erase holds the queue until 1970-01-02T00:00:00.000Z at the latest. The runs left wait for the next sending."
        )
      )
      const kept = yield* waiting
      deepStrictEqual(kept, [second])
      const during = yield* Ref.get(taken)
      deepStrictEqual(during, before)

      yield* TestClock.adjust("2 days")
      yield* sendAll
      const left = yield* waiting
      deepStrictEqual(left, [])
    })
  )

  it.effect(
    "takes an erased session out of the copies of what was sent, also with nothing queued and an erase at work",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { home, sending } = yield* setUp()
      const names = yield* queueRun({
        data: home,
        run: first,
        found: [{ root: "/a", files: ["stays.jsonl", "gone.jsonl", "gone/subagents/agent-a.jsonl"] }]
      })
      yield* queueRun({ data: home, run: second, found: [{ root: "/a", files: ["gone.jsonl"] }] })
      const whole = yield* queueRun({ data: home, run: third, found: [{ root: "/a", files: ["stays.jsonl"] }] })
      const unlisted = yield* sending({ list: O.none() })
      strictEqual(unlisted.cleared, 0)
      const copied = fs.readDirectory(`${home}/sent/${first}/segments`)
      const before = yield* copied
      strictEqual(before.length, 3)
      yield* fs.writeFileString(`${home}/sent/${third}/segments/stray.seg`, "left by a read that failed")

      const list = yield* refusedList({ entries: [erased], heldUntil: "2031-01-02T00:00:00.000Z" })
      const cleared = yield* withLines(sending({ list: O.some(list) }))
      strictEqual(cleared.value.cleared, 3)
      assertTrue(A.contains(cleared.lines, removedFromCopies("3 segments")))
      const after = yield* copied
      deepStrictEqual(after, A.take(names, 1))
      const none = yield* fs.readDirectory(`${home}/sent/${second}/segments`)
      deepStrictEqual(none, [])
      const other = yield* fs.readDirectory(`${home}/sent/${third}/segments`)
      deepStrictEqual(other, whole)
      const texts = yield* Effect.forEach(
        [`${first}/receipts.json`, `${first}/manifest.json`, `${second}/receipts.json`],
        (file) => fs.readFileString(`${home}/sent/${file}`),
        { concurrency: 1 }
      )
      assertTrue(!A.some(texts, Str.includes("gone")))
      const again = yield* sending({ list: O.some(list) })
      strictEqual(again.cleared, 0)
    })
  )

  it.effect(
    "says what it removed from the copies when the sending fails after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { home, sending } = yield* setUp()
      yield* queueRun({ data: home, run: first, found: [{ root: "/a", files: ["gone.jsonl"] }] })
      yield* sending({ list: O.none() })
      yield* queueRun({ data: home, run: second, found: [{ root: "/a", files: ["stays.jsonl"] }] })
      const list = yield* refusedList({ entries: [erased] })
      const failsOn = `${second}/receipts.json`
      const { value, lines } = yield* sending({ list: O.some(list), failsOn }).pipe(Effect.result, withLines)
      assertFailure(
        value,
        TransferStopped.make({
          reason: `The Worker did not acknowledge ${failsOn}, or an erase is running; the run stays in the outbox.`
        })
      )
      assertTrue(A.contains(lines, removedFromCopies("1 segment")))
    })
  )

  it.effect(
    "names a copy that it cannot clear and sends all the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const { home, taken, sending } = yield* setUp()
      const found = [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }]
      yield* queueRun({ data: home, run: first, found })
      const names = yield* queueRun({ data: home, run: second, found })
      yield* sending({ list: O.none() })
      yield* fs.writeFileString(`${home}/sent/${first}/manifest.json`, "no manifest")
      yield* fs.writeFileString(`${home}/sent/${second}/receipts.json`, "no receipts")
      const queued = yield* queueRun({ data: home, run: third, found: [{ root: "/a", files: ["stays.jsonl"] }] })
      const list = yield* refusedList({ entries: [erased] })
      const { value, lines } = yield* withLines(sending({ list: O.some(list) }))
      strictEqual(value.runs, 1)
      strictEqual(value.cleared, 1)
      assertTrue(A.contains(lines, removedFromCopies("1 segment")))
      assertTrue(
        A.contains(
          lines,
          `The copy of ${first} under ${home}/sent could not be cleared of erased sessions. It may still hold some.`
        )
      )
      assertTrue(
        A.contains(
          lines,
          `The receipts or the manifest of the copy of ${second} under ${home}/sent could not be rewritten and may still name erased sessions.`
        )
      )
      // The text of the session is gone even from the run whose receipts stopped the rest.
      const left = yield* fs.readDirectory(`${home}/sent/${second}/segments`)
      deepStrictEqual(left, A.take(names, 1))
      const later = yield* takenOf({ taken, run: third })
      deepStrictEqual(later, [...segmentsOf(queued), "receipts.json", "manifest.json"])
    })
  )
})
