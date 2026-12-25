/**
 * What a sending does with the list of erased sessions: a run not begun goes without them, a run half sent is finished
 * as it was, and nothing goes while the list cannot be read or an erase holds the queue. Every session is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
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
import * as TestConsole from "effect/testing/TestConsole"

import type { RebuildStopped, RefusalsStopped } from "@beep/agent-record/AgentRecordTool"
import { TransferStopped } from "@beep/agent-record/AgentRecordTool"

import { rebuild } from "../src/Rebuild.task.ts"
import { refusedCommand } from "../src/Refused.command.ts"
import type { RefusedSessions } from "../src/RefusedSessions.schema.ts"
import { sendCommand } from "../src/Transfer.command.ts"
import type { Sent } from "../src/Transfer.task.ts"
import { send } from "../src/Transfer.task.ts"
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
    "finishes a run half sent as it was, and trims the one after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { home, taken, sending } = yield* setUp()
      yield* queueRun({ data: home, run: first, found: [{ root: "/a", files: ["before.jsonl"] }] })
      yield* sending({ list: O.none() })
      const found = [{ root: "/a", files: ["stays.jsonl", "gone.jsonl"] }]
      const half = yield* queueRun({ data: home, run: second, found })
      const later = yield* queueRun({ data: home, run: third, found })
      const cut = yield* Effect.result(sending({ list: O.none(), failsOn: `${second}/receipts.json` }))
      assertFailure(
        cut,
        TransferStopped.make({
          reason: `The Worker did not acknowledge ${second}/receipts.json, or an erase is running; the run stays in the outbox.`
        })
      )
      yield* Ref.set(taken, [])
      const list = yield* refusedList({ entries: [erased] })
      yield* sending({ list: O.some(list) })
      const finished = yield* takenOf({ taken, run: second })
      deepStrictEqual(finished, [...segmentsOf(half), "receipts.json", "manifest.json"])
      const trimmed = yield* takenOf({ taken, run: third })
      deepStrictEqual(trimmed, [...segmentsOf(A.take(later, 1)), "receipts.json", "manifest.json"])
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
      yield* sendAll
      const unlisted = yield* TestConsole.logLines
      assertTrue(
        A.contains(
          unlisted,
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
      assertFailure(
        unread,
        TransferStopped.make({
          reason:
            "The list of erased sessions could not be read from 1Password. The runs not sent yet stay in the outbox."
        })
      )

      yield* Ref.set(field, O.some(holding))
      yield* sendAll
      const held = yield* TestConsole.logLines
      assertTrue(
        A.contains(
          held,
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
})
