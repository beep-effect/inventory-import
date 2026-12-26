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
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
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
  PrivateModelsUnreadable,
  TransferStopped
} from "@beep/agent-record/AgentRecordTool"
import { RebuildStopped, RefusalsStopped } from "@beep/agent-record/AgentRecordTool"
import { projectFolder } from "@beep/agent-record/ClaudeCodeReader"
import { UnknownValue } from "@beep/schema/Wire"

import { agentsCaptureCommand } from "../src/Agents.command.ts"
import { readReference } from "../src/OnePassword.task.ts"
import { refusedCommand } from "../src/Refused.command.ts"
import type { RefusalChange } from "../src/RefusedSessions.rules.ts"
import { heldUntil, namesSession, refusesEvidence, refusesFile, withChange } from "../src/RefusedSessions.rules.ts"
import { RefusedSession, RefusedSessions } from "../src/RefusedSessions.schema.ts"
import { heldRefusals, pullRefusals, writeRefusals } from "../src/RefusedSessions.task.ts"
import { unheldStore } from "../src/SharedRebuild.task.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { listPrivateModels, modelLine } from "./support/ModelLines.fixture.ts"
import { printed as answered, effectfulSpawner, saidFailure } from "./support/Processes.fixture.ts"
import type { OpCommand } from "./support/Refused.fixture.ts"
import {
  editsList,
  itemText,
  listOn,
  listReference,
  opOver,
  refusedList,
  refusedSession,
  refusedText
} from "./support/Refused.fixture.ts"

const url = "https://record.example.test"
const other = "https://other.example.test"
const setUpArgs = ["--worker", url, "--reference", listReference]
const unread = RefusalsStopped.make({ reason: "The list of erased sessions could not be read from 1Password." })

const unwritten = RefusalsStopped.make({
  reason: "The list of erased sessions could not be written to 1Password and read back."
})

const idsOf = (list: Pick<RefusedSessions, "entries">) => A.map(list.entries, (entry) => entry.sessionId)

/** A stand-in for the `op` command. */
type Op = ReturnType<typeof opOver>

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
    /** Write a change through the stand-in for `op`, or through the one a test gives. */
    written: ({ change, op = opOver(field) }: { readonly change: RefusalChange; readonly op?: Op }) =>
      writeRefusals({ url, change }).pipe(
        Effect.map(O.map(idsOf)),
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, effectfulSpawner(op)),
        atHome
      ),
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

/** An erase that refuses the sessions given, and holds until `ends` hours from now while `ends` is given. */
const changeOf = Effect.fnUntraced(function* (input: {
  readonly ids: ReadonlyArray<string>
  readonly ends?: number
}): Effect.fn.Return<RefusalChange, S.SchemaError> {
  const now = yield* DateTime.now
  const entries = yield* Effect.forEach(
    input.ids,
    (sessionId) => S.decodeEffect(RefusedSession)(refusedSession({ sessionId })),
    { concurrency: 1 }
  )
  const hold = O.map(O.fromUndefinedOr(input.ends), (hours) => ({
    until: DateTime.add(now, { hours }),
    enough: DateTime.add(now, { hours: 1 })
  }))
  return { id: "this-erase", entries, hold }
})

/** The commands that a stand-in for `op` got, beside the stand-in itself. */
const watched = Effect.fnUntraced(function* (
  op: Op
): Effect.fn.Return<{ readonly seen: Ref.Ref<ReadonlyArray<OpCommand>>; readonly op: Op }> {
  const seen = yield* Ref.make<ReadonlyArray<OpCommand>>([])
  return { seen, op: (command) => Ref.update(seen, A.append(command)).pipe(Effect.andThen(op(command))) }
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
  | PrivateModelsUnreadable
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
      const unnamed = { entries: [{ harness: "ClaudeCode", sessionId: "gone" } as const] }
      strictEqual(refusesFile(unnamed)({ harness: "ClaudeCode", file: "gone.jsonl" }), true)
      strictEqual(refusesEvidence(unnamed)({ harness: "ClaudeCode", file: "gone.jsonl", sender: one }), false)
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
    "changes only its own hold, keeps every entry with its first time, and drops a hold a day after it ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const now = DateTime.makeUnsafe("2031-02-02T00:00:00.000Z")
      const later = { ...refusedSession({ sessionId: "first" }), refusedAt: "2031-02-01T00:00:00.000Z" }
      const read = yield* S.decodeEffect(RefusedSessions)({
        writtenAt: "2031-01-01T00:00:00.000Z",
        holds: [
          { id: "this-erase", until: "2031-02-02T00:10:00.000Z" },
          { id: "at-work", until: "2031-02-02T01:00:00.000Z" },
          { id: "just-ended", until: "2031-02-01T00:00:01.000Z" },
          { id: "long-ended", until: "2031-02-01T00:00:00.000Z" }
        ],
        entries: [refusedSession({ sessionId: "first" })]
      })
      const known = yield* refusedList({ entries: [refusedSession({ sessionId: "known" })] })
      const entries = yield* Effect.forEach(
        [later, refusedSession({ sessionId: "new" })],
        (entry) => S.decodeEffect(RefusedSession)(entry),
        {
          concurrency: 1
        }
      )
      const until = DateTime.add(now, { hours: 2 })
      const change = { id: "this-erase", entries, hold: O.some({ until, enough: until }) }
      const list = withChange({ read, known, change, now })
      const holds = (of: RefusedSessions) => A.map(of.holds, ({ id }) => id)
      deepStrictEqual(holds(list), ["at-work", "just-ended", "this-erase"])
      assertSome(heldUntil({ list, now }), until)
      deepStrictEqual(A.sort(idsOf(list), Str.Order), ["first", "known", "new"])
      const first = A.findFirst(list.entries, ({ sessionId }) => sessionId === "first")
      assertSome(
        O.map(first, ({ refusedAt }) => DateTime.formatIso(refusedAt)),
        "2031-01-01T00:00:00.000Z"
      )
      const lifted = withChange({ read: list, known, change: Struct.assign(change, { hold: O.none() }), now })
      deepStrictEqual(holds(lifted), ["at-work", "just-ended"])
    })
  )

  it.effect(
    "writes an erase's change on standard input alone, and leaves the item's other fields as they were",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      const change = yield* changeOf({ ids: ["second"], ends: 2 })
      const nowhere = yield* machine.written({ change })
      assertNone(nowhere)
      yield* machine.refused(setUpArgs)
      const { seen, op } = yield* machine.field.pipe(opOver, watched)
      const ids = yield* machine.written({ change, op })
      assertSome(ids, ["second", "first"])
      const here = yield* machine.held(url)
      assertSome(here, ["second", "first"])
      const commands = yield* Ref.get(seen)
      const [edit, ...more] = A.filter(commands, editsList)
      strictEqual(more.length, 0)
      const list = yield* machine.field.pipe(Ref.get, Effect.map(O.getOrElse(() => "")))
      const expected = yield* itemText({ list }).pipe(Effect.flatMap(UnknownValue.FromJson.decodeEffect))
      const sent = yield* UnknownValue.FromJson.decodeEffect(edit?.stdin ?? "")
      deepStrictEqual(sent, expected)
      const words = A.flatMap(commands, ({ args }) => args)
      assertTrue(!A.some(words, (word) => Str.includes("second")(word) || Str.includes("first")(word)))
    })
  )

  it.effect(
    "writes a hold again only when under an hour of it is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      yield* machine.refused(setUpArgs)
      const { seen, op } = yield* machine.field.pipe(opOver, watched)
      const edits = Ref.get(seen).pipe(Effect.map((commands) => A.filter(commands, editsList).length))
      const hold = changeOf({ ids: [], ends: 2 }).pipe(
        Effect.flatMap((change) => machine.written({ change, op })),
        Effect.andThen(edits)
      )
      const first = yield* hold
      yield* TestClock.adjust("30 minutes")
      const early = yield* hold
      yield* TestClock.adjust("1 hour")
      const late = yield* hold
      deepStrictEqual([first, early, late], [1, 1, 2])
      const lifted = yield* changeOf({ ids: [] })
      yield* machine.written({ change: lifted, op })
      yield* machine.unheld
    })
  )

  it.effect(
    "keeps another machine's entry that lands while it writes, and writes one that only this machine knew",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      yield* machine.refused(setUpArgs)
      const elsewhere = yield* refusedText({ entries: [refusedSession({ sessionId: "elsewhere" })] })
      const landed = yield* Ref.make(false)
      const op = opOver(machine.field)
      const change = yield* changeOf({ ids: ["second"] })
      const interrupted = Effect.fnUntraced(function* (
        command: OpCommand
      ): Effect.fn.Return<Effect.Success<ReturnType<Op>>> {
        const lands = A.contains(command.args, "get") && !(yield* Ref.getAndSet(landed, true))
        if (lands) yield* Ref.set(machine.field, O.some(elsewhere))
        return yield* op(command)
      })
      const ids = yield* machine.written({ change, op: interrupted })
      assertSome(O.map(ids, A.sort(Str.Order)), ["elsewhere", "first", "second"])
    })
  )

  it.effect(
    "stops after three writes when 1Password says yes and stores nothing, and when two fields hold the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Services> {
      const machine = yield* setUp()
      yield* machine.refused(setUpArgs)
      const change = yield* changeOf({ ids: ["second"] })
      const over = opOver(machine.field)
      const deaf = yield* watched((command) => (editsList(command) ? Effect.succeed(answered("")) : over(command)))
      const unstored = yield* Effect.result(machine.written({ change, op: deaf.op }))
      assertFailure(unstored, unwritten)
      const tries = yield* Ref.get(deaf.seen)
      strictEqual(A.filter(tries, editsList).length, 3)
      const list = yield* machine.field.pipe(Ref.get, Effect.map(O.getOrElse(() => "")))
      const twice = yield* itemText({ list, other: list })
      const doubled = yield* watched((command) =>
        A.contains(command.args, "get") ? Effect.succeed(answered(twice)) : over(command)
      )
      const unclear = yield* Effect.result(machine.written({ change, op: doubled.op }))
      assertFailure(unclear, unwritten)
      const asked = yield* Ref.get(doubled.seen)
      strictEqual(A.filter(asked, editsList).length, 0)
      const here = yield* machine.held(url)
      assertSome(here, ["first"])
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
    "names a session by its harness and id, and by its sender only when one is given",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* refusedList({ entries: [refusedSession({ sessionId: "gone" })] })
      const sender = yield* EvidenceSender.decodeEffect({ person: "example", machine: "one" })
      const another = yield* EvidenceSender.decodeEffect({ person: "example", machine: "two" })
      const gone = { harness: "ClaudeCode", sessionId: "gone" } as const
      deepStrictEqual(
        A.map(
          [
            gone,
            { ...gone, sender },
            { ...gone, sender: another },
            { ...gone, harness: "Codex" } as const,
            { ...gone, sessionId: "stays" }
          ],
          namesSession(list)
        ),
        [true, true, false, false, false]
      )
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
        (session) =>
          fs.writeFileString(
            `${projects}/${session}.jsonl`,
            '{"type":"user","cwd":"/invented/widgets"}\n' + modelLine()
          ),
        { concurrency: 1, discard: true }
      )
      yield* machine.refused(setUpArgs)
      yield* fs.writeFileString(
        `${machine.home}/.config/agent-record/enrollment.json`,
        `{"person":"octocat","machine":"invented","worker":"${url}","repositories":[{"repository":"invented/widgets","clones":["/invented/widgets"]}]}`
      )
      const unlisted = yield* machine.captured.pipe(
        Effect.match({ onFailure: String, onSuccess: () => "It captured." })
      )
      assertTrue(Str.includes("No session was looked into")(unlisted))
      const outbox = `${machine.home}/.local/share/agent-record/outbox`
      const isQueued = yield* fs.exists(outbox)
      assertTrue(!isQueued)
      yield* listPrivateModels(`${machine.home}/.config/agent-record`)
      const { lines } = yield* withLines(machine.captured)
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
