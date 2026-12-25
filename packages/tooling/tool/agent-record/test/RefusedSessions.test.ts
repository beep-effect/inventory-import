/**
 * The private list of erased sessions: what it refuses, how two readings of it come together, and what a machine does
 * when 1Password cannot be read. Every session here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as TestConsole from "effect/testing/TestConsole"

import { EvidenceSender } from "@beep/agent-record-model/Evidence"
import type { TransferStopped } from "@beep/agent-record/AgentRecordTool"
import { RefusalsStopped } from "@beep/agent-record/AgentRecordTool"

import { refusedCommand } from "../src/Refused.command.ts"
import { heldUntil, refusesEvidence, refusesFile } from "../src/RefusedSessions.rules.ts"
import type { RefusedSessions } from "../src/RefusedSessions.schema.ts"
import { heldRefusals, pullRefusals } from "../src/RefusedSessions.task.ts"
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
    field,
    copy: `${home}/.config/agent-record/refused/record.example.test.json`,
    refused: (args: ReadonlyArray<string>) =>
      Command.runWith(refusedCommand, { version: "0.0.0" })(args).pipe(listOn(field), atHome),
    pulled: pullRefusals(url).pipe(Effect.map(O.map(idsOf)), listOn(field), atHome),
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
  | CliError.CliError
  | Config.ConfigError
  | PlatformError.PlatformError
  | RefusalsStopped
  | S.SchemaError
  | TransferStopped
type Services = Command.Environment | FileSystem.FileSystem | Path.Path | Scope.Scope

layer(NodeServices.layer)("the list of erased sessions", (it) => {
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
      strictEqual(refuses({ harness: "Codex", file: "gone.jsonl" }), false)
    })
  )

  it.effect(
    "keeps another machine's session with the same id in the store",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* refusedList({ entries: [refusedSession({ sessionId: "gone" })] })
      const one = yield* EvidenceSender.decodeEffect({ person: "example", machine: "one" })
      const two = yield* EvidenceSender.decodeEffect({ person: "example", machine: "two" })
      const refuses = refusesEvidence(list)
      deepStrictEqual(
        A.map([one, two], (sender) => refuses({ harness: "ClaudeCode", file: "gone.jsonl", sender })),
        [true, false]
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
      yield* machine.refused(setUpArgs)
      const printed = yield* TestConsole.logLines
      deepStrictEqual(printed, ["1 session refused, list written 2031-01-01T00:00:00.000Z."])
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
      assertFailure(
        unset,
        RefusalsStopped.make({ reason: "No list of erased sessions is set up here. Give its place with --reference." })
      )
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
})
