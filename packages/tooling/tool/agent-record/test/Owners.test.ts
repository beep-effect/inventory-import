/**
 * What `agents owners` prints, over invented sessions in two projects folders. It names no session and no folder.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { UnknownValue } from "@beep/schema/Wire"

import { ownersCommand } from "../src/Owners.command.ts"

const now = DateTime.makeUnsafe("2031-01-02T00:00:00Z")
const hoursAgo = (hours: number) => now.pipe(DateTime.subtract({ hours }), DateTime.toDateUtc)
/** Each planted file is filled with spaces to one size, so the sizes printed do not depend on its words. */
const size = 1000

type Fails = Command.Error<typeof ownersCommand> | CliError.CliError | PlatformError.PlatformError | S.SchemaError

layer(NodeServices.layer)("agents owners", (it) => {
  it.effect(
    "prints how many threads go to each store and why, and names none of them",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Fails,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Command.Environment | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const home = yield* fs.makeTempDirectoryScoped()
      const work = path.join(home, "work")
      const plant = Effect.fnUntraced(function* (made: {
        readonly file: string
        readonly hours: number
        readonly records: ReadonlyArray<unknown>
      }): Effect.fn.Return<void, Fails> {
        const target = path.join(home, made.file)
        yield* fs.makeDirectory(path.dirname(target), { recursive: true })
        const lines = yield* Effect.forEach(made.records, (one) => UnknownValue.FromJson.encodeUnknownEffect(one), {
          concurrency: 1
        })
        yield* fs.writeFileString(target, Str.padEnd(size - 1)(A.join(lines, "\n")) + "\n")
        yield* fs.utimes(target, hoursAgo(made.hours), hoursAgo(made.hours))
      })
      const ran = (cwd: string) => ({ type: "user", cwd, message: { content: "go" } })
      const startedBy = (id: string | null) => ({ type: "derived-from", sessions: [{ id, via: "launch" }] })
      const list = yield* UnknownValue.FromJson.encodeUnknownEffect({
        listed: [
          { owner: { kind: "Mine" }, folders: [work] },
          { owner: { kind: "Client", name: "acme" }, folders: [path.join(home, "acme")], names: ["Acme"] }
        ]
      })
      const owners = path.join(home, "owners.json")
      yield* fs.writeFileString(owners, list)
      yield* plant({ file: "first/-a/session-one.jsonl", hours: 13, records: [ran(path.join(home, "acme"))] })
      yield* plant({ file: "first/-a/session-two.jsonl", hours: 11, records: [startedBy("session-one"), ran(work)] })
      yield* plant({ file: "first/-a/session-three.jsonl", hours: 13, records: [ran(work)] })
      yield* plant({ file: "first/-a/session-four.jsonl", hours: 13, records: [startedBy(null), ran(work)] })
      // The same session under another account, and a copy of it.
      yield* plant({ file: "second/-a/session-three.jsonl", hours: 11, records: [ran(work)] })
      yield* plant({
        file: "second/-a/session-five.jsonl",
        hours: 13,
        records: [{ ...ran(work), forkedFrom: { sessionId: "session-three" } }]
      })
      yield* now.pipe(DateTime.toEpochMillis, TestClock.setTime)

      const args = ["--owners", owners, "--projects", path.join(home, "first"), "--projects", path.join(home, "second")]
      yield* Command.runWith(ownersCommand, { version: "0.0.0" })(args).pipe(
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home }))
      )
      const printed = yield* Effect.map(TestConsole.logLines, A.filter(P.isString))
      const sizeOf = (files: number) => Str.padStart(12)(ByteSize.format(ByteSize.bytes(files * size)))
      deepStrictEqual(printed, [
        "5 sessions are 4 threads. Nothing was written or sent.",
        "Store                    Threads        Size  Active   As starter  Why",
        `client-acme                    2${sizeOf(2)}       1            1  it ran in the client's folder or opened its files`,
        `mine                           1${sizeOf(3)}       1            0  it ran mostly in your folders`,
        `private                        1${sizeOf(1)}       0            0  to sort: the thread that started it was not found`,
        "Could not be read: 0 files, 0 lines and 0 repositories.",
        "Active: a line was added in the last twelve hours. As starter: it follows the thread that started it."
      ])
    })
  )
})
