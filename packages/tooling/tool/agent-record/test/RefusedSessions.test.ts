/**
 * The private list of erased sessions: what it refuses, how two readings of it come together, and what a machine does
 * when 1Password cannot be read. Every session here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { EvidenceSender, Manifest } from "@beep/agent-record-model/Evidence"
import type {
  CaptureStopped,
  EnrollmentUnreadable,
  LedgerUnreadable,
  OutboxUnwritable,
  TransferStopped
} from "@beep/agent-record/AgentRecordTool"
import { RebuildStopped, RefusalsStopped } from "@beep/agent-record/AgentRecordTool"
import { projectFolder } from "@beep/agent-record/ClaudeCodeReader"

import { agentsCaptureCommand } from "../src/Agents.command.ts"
import { readReference } from "../src/OnePassword.task.ts"
import { refusedCommand } from "../src/Refused.command.ts"
import { heldUntil, refusesEvidence, refusesFile } from "../src/RefusedSessions.rules.ts"
import type { RefusedSessions } from "../src/RefusedSessions.schema.ts"
import { heldRefusals, pullRefusals } from "../src/RefusedSessions.task.ts"
import { unheldStore } from "../src/SharedRebuild.task.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { effectfulSpawner, saidFailure } from "./support/Processes.fixture.ts"
import { listOn, listReference, refusedList, refusedSession, refusedText } from "./support/Refused.fixture.ts"

const url = "https://record.example.test"
const other = "https://other.example.test"
const setUpArgs = ["--worker", url, "--reference", listReference]
const unread = RefusalsStopped.make({ reason: "The list of erased sessions could not be read from 1Password." })

const idsOf = (list: Pick<RefusedSessions, "entries">) => A.map(list.entries, (entry) => entry.sessionId)

/** The commands and tasks at work in one home folder, over one 1Password field. */
const machineAt = ({ home, field }: { readonly home: string; readonly field: Ref.Ref<O.Option<string>> }) => {
  const atHome = Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home }))
  return {
    home,
    field,
    copy: `${home}/.config/agent-record/refused/record.example.test.json`,
    refused: (args: ReadonlyArray<string>) =>
      Command.runWith(refusedCommand, { version: "0.0.0" })(args).pipe(listOn(field), atHome),
    captured: Command.runWith(agentsCaptureCommand, { version: "0.0.0" })([]).pipe(atHome),
    pulled: pullRefusals(url).pipe(Effect.map(O.map(idsOf)), listOn(field), atHome),
    unheld: unheldStore(url).pipe(Effect.flatten, listOn(field), atHome),
    held: (from: string) => heldRefusals(from).pipe(Effect.map(O.map((copy) => idsOf(copy.list))), atHome)
  }
}

/** A machine whose 1Password field holds one refused session. */
const setUp = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReturnType<typeof machineAt>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const home = yield* fs.makeTempDirectoryScoped()
  const first = yield* refusedText({ entries: [refusedSession({ sessionId: "first" })] })
  const field = yield* Ref.make(O.some(first))
  return machineAt({ home, field })
})

type Stops =
  | CaptureStopped
  | CliError.CliError
  | Config.ConfigError
  | ConfigProvider.SourceError
  | EnrollmentUnreadable
  | LedgerUnreadable
  | OutboxUnwritable
  | PlatformError.PlatformError
  | RebuildStopped
  | RefusalsStopped
  | S.SchemaError
  | TransferStopped
type Services = Command.Environment | Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))("the list of erased sessions", (it) => {
  it.effect(
    "refuses a session's own files and its sub-agents' at capture, whoever sent them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* refusedList({ entries: [refusedSession({ sessionId: "gone", machine: "renamed" })] })
      const refuses = refusesFile(list)
      deepStrictEqual(
        A.map(["gone.jsonl", "gone/subagents/agent-a.jsonl", "stays.jsonl", "gone-too.jsonl"], (file) =>
          refuses({ harness: "ClaudeCode", file })
        ),
        [true, true, false, false]
      )
      strictEqual(refuses({ harness: "Codex", file: "gone.codex-rollout.jsonl" }), false)
    })
  )

  it.effect(
    "refuses one sender's session in the store, and keeps another machine's with the same id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* refusedList({ entries: [refusedSession({ sessionId: "gone" })] })
      const one = yield* EvidenceSender.decodeEffect({ person: "example", machine: "one" })
      const typed = yield* EvidenceSender.decodeEffect({ person: "Example", machine: "one" })
      const two = yield* EvidenceSender.decodeEffect({ person: "example", machine: "two" })
      const refuses = refusesEvidence(list)
      deepStrictEqual(
        A.map([one, typed, two], (sender) => refuses({ harness: "ClaudeCode", file: "gone.jsonl", sender })),
        [true, true, false]
      )
    })
  )

  it.effect(
    "holds until the last erase ends, and no longer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* refusedList({ entries: [], heldUntil: "2031-01-02T00:00:00.000Z" })
      const at = (time: string) => O.map(heldUntil({ list, now: DateTime.makeUnsafe(time) }), DateTime.formatIso)
      assertSome(at("2031-01-01T23:59:59.000Z"), "2031-01-02T00:00:00.000Z")
      assertNone(at("2031-01-02T00:00:00.000Z"))
    })
  )

  it.effect(
    "sets up one store's list and says how many it refuses, never which",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const fs = yield* FileSystem.FileSystem
      const machine = yield* setUp()
      const printed = yield* withLines(machine.refused(setUpArgs))
      deepStrictEqual(printed.lines, ["1 session refused, list written 2031-01-01T00:00:00.000Z."])
      const { mode } = yield* fs.stat(machine.copy)
      strictEqual(mode & 0o777, 0o600)
      const here = yield* machine.held(url)
      assertSome(here, ["first"])
      const elsewhere = yield* machine.held(other)
      assertNone(elsewhere)
    })
  )

  it.effect(
    "keeps what this machine knew when 1Password answers with an older list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      yield* machine.refused(setUpArgs)
      const older = yield* refusedText({ entries: [refusedSession({ sessionId: "second" })] })
      yield* Ref.set(machine.field, O.some(older))
      const ids = yield* machine.pulled
      assertSome(ids, ["first", "second"])
    })
  )

  it.effect(
    "stops when a list that is set up cannot be read, until its place is named again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const fs = yield* FileSystem.FileSystem
      const machine = yield* setUp()
      const before = yield* machine.pulled
      assertNone(before)
      const unset = yield* Effect.result(machine.refused(["--worker", url]))
      assertFailure(saidFailure(unset), {
        tag: "RefusalsStopped",
        reason: "No list of erased sessions is set up here. Give its place with --reference."
      })
      yield* machine.refused(setUpArgs)
      yield* Ref.set(machine.field, O.none())
      const away = yield* Effect.result(machine.pulled)
      assertFailure(away, unread)
      const kept = yield* machine.held(url)
      assertSome(kept, ["first"])
      yield* fs.writeFileString(machine.copy, "{")
      const broken = yield* Effect.result(machine.held(url))
      assertFailure(
        broken,
        RefusalsStopped.make({
          reason: `The copy of the list of erased sessions at ${machine.copy} cannot be read. Set it up again with --reference.`
        })
      )
      const again = yield* refusedText({ entries: [refusedSession({ sessionId: "again" })] })
      yield* Ref.set(machine.field, O.some(again))
      yield* machine.refused(setUpArgs)
      const repaired = yield* machine.held(url)
      assertSome(repaired, ["again"])
    })
  )

  it.effect(
    "stops a rebuild while an erase holds the store, by this machine's copy when 1Password is away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      yield* machine.unheld
      yield* machine.refused(setUpArgs)
      yield* machine.unheld
      const now = yield* DateTime.now
      const until = now.pipe(DateTime.add({ hours: 1 }), DateTime.formatIso)
      const holding = yield* refusedText({ entries: [], heldUntil: until })
      yield* Ref.set(machine.field, O.some(holding))
      const running = RebuildStopped.make({
        reason: `An erase is running. Nothing was published. Run this again after ${until}.`
      })
      const stopped = yield* Effect.result(machine.unheld)
      assertFailure(stopped, running)
      yield* Ref.set(machine.field, O.none())
      const away = yield* Effect.result(machine.unheld)
      assertFailure(away, running)
      yield* TestClock.adjust("1 hour")
      yield* machine.unheld
    })
  )

  it.effect(
    "takes no list with an entry that names a file, since it would refuse nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      const text = yield* refusedText({ entries: [refusedSession({ sessionId: "first" })] })
      for (const written of ["first.jsonl", "first.json", "projects/first", "first ", ".."]) {
        yield* Ref.set(machine.field, O.some(Str.replace('"first"', `"${written}"`)(text)))
        const taken = yield* Effect.result(machine.refused(setUpArgs))
        assertFailure(saidFailure(taken), {
          tag: "RefusalsStopped",
          reason:
            "The 1Password field does not hold a list of erased sessions, or an entry in it is wrong. A sessionId has no path and no file ending."
        })
      }
      const held = yield* machine.held(url)
      assertNone(held)
    })
  )

  it.effect(
    "counts a 1Password that gives no answer within a minute as one that cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const asked = yield* readReference({ reference: listReference }).pipe(
        Effect.provideService(
          ChildProcessSpawner.ChildProcessSpawner,
          effectfulSpawner(() => Effect.never)
        ),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("1 minute")
      const answer = yield* Fiber.join(asked)
      assertNone(answer)
    })
  )

  it.effect(
    "stops on a Worker address without its scheme, which would find no list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      for (const address of ["record.example.test", "record.example.test:8787"]) {
        const held = yield* Effect.result(machine.held(address))
        assertFailure(
          held,
          RefusalsStopped.make({
            reason: `The Worker's address "${address}" is not one that starts with https://. Correct it in the enrollment.`
          })
        )
      }
    })
  )

  it.effect(
    "leaves a listed session out of what `agents capture` queues, by the copy that `agents refused` set up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const fs = yield* FileSystem.FileSystem
      const machine = yield* setUp()
      const projects = `${machine.home}/.claude/projects/${projectFolder("/invented/widgets")}`
      yield* fs.makeDirectory(projects, { recursive: true })
      yield* Effect.forEach(
        ["first", "stays"],
        (session) => fs.writeFileString(`${projects}/${session}.jsonl`, '{"type":"user","cwd":"/invented/widgets"}\n'),
        { concurrency: 1, discard: true }
      )
      yield* machine.refused(setUpArgs)
      yield* fs.writeFileString(
        `${machine.home}/.config/agent-record/enrollment.json`,
        `{"person":"octocat","machine":"invented","worker":"${url}","repositories":[{"repository":"invented/widgets","clones":["/invented/widgets"]}]}`
      )
      const { lines } = yield* withLines(machine.captured)
      const outbox = `${machine.home}/.local/share/agent-record/outbox`
      const runs = yield* fs.readDirectory(outbox)
      const captured = yield* Effect.forEach(
        runs,
        (run) =>
          fs.readFileString(`${outbox}/${run}/manifest.json`).pipe(Effect.flatMap(Manifest.FromJson.decodeEffect)),
        { concurrency: 1 }
      )
      const files = A.map(
        A.flatMap(captured, ({ segments }) => segments),
        ({ file }) => file
      )
      deepStrictEqual(files, ["stays.jsonl"])
      assertTrue(A.some(lines, Str.includes("Files of erased sessions left out: 1.")))
    })
  )
})
