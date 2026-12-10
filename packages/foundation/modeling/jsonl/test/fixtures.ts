import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Tuple from "effect/Tuple"

import { Envelope } from "@beep/jsonl/Envelope"
import type { JournalConfig } from "@beep/jsonl/Journal"
import type { JournalShape } from "@beep/jsonl/Journal"
import { Journal } from "@beep/jsonl/Journal"
import type { InvalidJournalConfig, InvalidUtf8 } from "@beep/jsonl/JsonlError"
import { JsonlEvent } from "@beep/jsonl/JsonlEvent"

import { $I } from "../src/internal/identity.ts"
import * as MemoryFileSystem from "./support/memoryFileSystem.ts"

export const path = "/journal/events.jsonl"
export const at = DateTime.makeUnsafe("2026-01-01T00:00:00.000Z")
export const Noted = JsonlEvent.make("noted", {
  data: S.Struct({ round: S.Finite, label: S.String, optional: S.optionalKey(S.String) })
})
export const Ended = JsonlEvent.make("ended", { data: S.Null, terminal: true })
export const Reopened = JsonlEvent.make("reopened", { data: S.Null, reopen: true })
export const events = Tuple.make(Noted, Ended, Reopened)
export class TestJournal extends Journal.Service<TestJournal>()($I.id("TestJournal"), { events }) {}
export const labelledLine: { (label: string): (round: number) => string; (round: number, label: string): string } =
  dual(2, (round: number, label: string): string =>
    Result.getOrThrow(Envelope.encodeResult({ at, event: "noted", data: { round, label } }, events))
  )
export const line = (round: number): string => labelledLine(round, "seed")
export const openWith: {
  (
    config: JournalConfig.Encoded
  ): (
    fs: FileSystem.FileSystem
  ) => Effect.Effect<
    JournalShape<
      [
        JsonlEvent<
          "noted",
          S.Struct<{ readonly round: S.Finite; readonly label: S.String; readonly optional: S.optionalKey<S.String> }>,
          false,
          false
        >,
        JsonlEvent<"ended", S.Null, true, false>,
        JsonlEvent<"reopened", S.Null, false, true>
      ]
    >,
    PlatformError.PlatformError | InvalidUtf8 | InvalidJournalConfig,
    Scope.Scope
  >
  (
    fs: FileSystem.FileSystem,
    config: JournalConfig.Encoded
  ): Effect.Effect<
    JournalShape<
      [
        JsonlEvent<
          "noted",
          S.Struct<{ readonly round: S.Finite; readonly label: S.String; readonly optional: S.optionalKey<S.String> }>,
          false,
          false
        >,
        JsonlEvent<"ended", S.Null, true, false>,
        JsonlEvent<"reopened", S.Null, false, true>
      ]
    >,
    PlatformError.PlatformError | InvalidUtf8 | InvalidJournalConfig,
    Scope.Scope
  >
} = dual(
  2,
  Effect.fn("JsonlTest.open")(function* (
    fs: FileSystem.FileSystem,
    config: JournalConfig.Encoded
  ): Effect.fn.Return<
    JournalShape<
      [
        JsonlEvent<
          "noted",
          S.Struct<{ readonly round: S.Finite; readonly label: S.String; readonly optional: S.optionalKey<S.String> }>,
          false,
          false
        >,
        JsonlEvent<"ended", S.Null, true, false>,
        JsonlEvent<"reopened", S.Null, false, true>
      ]
    >,
    PlatformError.PlatformError | InvalidUtf8 | InvalidJournalConfig,
    Scope.Scope
  > {
    const context = yield* Layer.build(
      TestJournal.layer(config).pipe(Layer.provide(Layer.succeed(FileSystem.FileSystem, fs)))
    )
    return Context.get(context, TestJournal)
  })
)
export const open = (fs: FileSystem.FileSystem) => openWith(fs, { path })
export const memory = Effect.fn("JsonlTest.memory")(function* (): Effect.fn.Return<
  FileSystem.FileSystem,
  PlatformError.PlatformError
> {
  const fs = yield* MemoryFileSystem.make
  yield* fs.makeDirectory("/journal")
  return fs
})
export const externalAppend: {
  (text: string): (fs: FileSystem.FileSystem) => Effect.Effect<void, PlatformError.PlatformError>
  (fs: FileSystem.FileSystem, text: string): Effect.Effect<void, PlatformError.PlatformError>
} = dual(
  2,
  Effect.fn("JsonlTest.externalAppend")(function* (
    fs: FileSystem.FileSystem,
    text: string
  ): Effect.fn.Return<void, PlatformError.PlatformError, Scope.Scope> {
    const handle = yield* fs.open(path, { flag: "a" })
    yield* handle.writeAll(new TextEncoder().encode(text))
  }, Effect.scoped)
)
