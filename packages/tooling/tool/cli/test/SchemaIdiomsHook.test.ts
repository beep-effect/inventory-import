import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as TestClock from "effect/testing/TestClock"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { IdiomHookOutput } from "../src/commands/IdiomHook/IdiomHook.schema.ts"
import {
  SCHEMA_IDIOM_STATE_ENV,
  schemaIdiomHookMain,
  schemaIdiomHookOutput
} from "../src/commands/SchemaIdioms/SchemaIdiomsHook.task.ts"
import { HookIO } from "./support/hookIO.ts"

const SOURCE = A.join(
  [
    'import * as S from "effect/Schema";',
    "export const Wire = S.Struct({",
    "  timeoutMs: S.Number,",
    "  listenPort: S.Int,",
    "});",
    ""
  ],
  "\n"
)

const COMMENTED = A.join(
  [
    'import * as S from "effect/Schema";',
    "export const Wire = S.Struct({",
    "  timeoutMs: S.Number,",
    "});",
    "/* Added documentation:",
    "timeoutMs: S.Number,",
    "*/",
    ""
  ],
  "\n"
)

const MULTI_TRANSIENT = A.join(
  ['import * as S from "effect/Schema";', "export const Wire = S.Struct({ timeoutMs: S.Number });", "/* final */", ""],
  "\n"
)

const COMMENT_EDIT = "/* Added documentation:\ntimeoutMs: S.Number,\n*/"

const SHA256_HEX = /^[0-9a-f]{64}$/

const OWNER_ONLY = 0o600

const StateEntries = S.String.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

const contextOf = (output: O.Option<string>) =>
  O.match(output, {
    onNone: () => Effect.succeedNone,
    onSome: (line) =>
      Effect.map(IdiomHookOutput.FromJson.decodeEffect(line), (decoded) =>
        O.some(decoded.hookSpecificOutput.additionalContext)
      )
  })

const hintedFields = Effect.fn(function* (
  output: O.Option<string>
): Effect.fn.Return<ReadonlyArray<string>, S.SchemaError> {
  const context = yield* contextOf(output)
  return O.match(context, {
    onNone: A.empty<string>,
    onSome: (text) => A.filter(["timeoutMs", "listenPort"], (field) => pipe(text, Str.includes(` ${field}: `)))
  })
})

type PayloadOptions = { readonly session?: O.Option<string> }

const payload: {
  (
    file: string,
    toolInput: Record<string, unknown>,
    options: PayloadOptions
  ): (toolName: string) => Effect.Effect<string, S.SchemaError, never>
  (
    toolName: string,
    file: string,
    toolInput: Record<string, unknown>,
    options: PayloadOptions
  ): Effect.Effect<string, S.SchemaError, never>
} = dual(
  4,
  (
    toolName: string,
    file: string,
    toolInput: Record<string, unknown>,
    { session = O.some("s1") }: PayloadOptions
  ): Effect.Effect<string, S.SchemaError, never> =>
    UnknownValue.FromJson.encodeEffect({
      ...O.match(session, { onNone: () => ({}), onSome: (session_id) => ({ session_id }) }),
      tool_name: toolName,
      tool_input: { file_path: file, ...toolInput }
    })
)

/** One hook call's payload: the file, the tool's input, the state file, and the session (`s1` when left out). */
interface HookCall {
  readonly file: string
  readonly toolInput: Record<string, unknown>
  readonly state: O.Option<string>
  readonly session?: O.Option<string>
}

const hook: {
  (
    call: HookCall
  ): (toolName: string) => Effect.Effect<O.Option<string>, S.SchemaError, FileSystem.FileSystem | Digest.Digest>
  (
    toolName: string,
    call: HookCall
  ): Effect.Effect<O.Option<string>, S.SchemaError, FileSystem.FileSystem | Digest.Digest>
} = dual(
  2,
  Effect.fn(function* (
    toolName: string,
    call: HookCall
  ): Effect.fn.Return<O.Option<string>, S.SchemaError, FileSystem.FileSystem | Digest.Digest> {
    const stdin = yield* payload(toolName, call.file, call.toolInput, { session: call.session ?? O.some("s1") })
    return yield* schemaIdiomHookOutput(stdin, call.state)
  })
)

const hookFields: {
  (
    call: HookCall
  ): (toolName: string) => Effect.Effect<ReadonlyArray<string>, S.SchemaError, FileSystem.FileSystem | Digest.Digest>
  (
    toolName: string,
    call: HookCall
  ): Effect.Effect<ReadonlyArray<string>, S.SchemaError, FileSystem.FileSystem | Digest.Digest>
} = dual(
  2,
  Effect.fn(function* (
    toolName: string,
    call: HookCall
  ): Effect.fn.Return<ReadonlyArray<string>, S.SchemaError, FileSystem.FileSystem | Digest.Digest> {
    const output = yield* hook(toolName, call)
    return yield* hintedFields(output)
  })
)

const sourceFile = Effect.fn(function* (
  source: string
): Effect.fn.Return<
  { readonly root: string; readonly file: string },
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const file = path.join(root, "Wire.ts")
  yield* fs.writeFileString(file, source)
  return { root, file }
})

const runHookMain: {
  (
    env: Record<string, string>
  ): (stdin: string) => Effect.Effect<string, never, HookIO | Stdio.Stdio | FileSystem.FileSystem | Digest.Digest>
  (
    stdin: string,
    env: Record<string, string>
  ): Effect.Effect<string, never, HookIO | Stdio.Stdio | FileSystem.FileSystem | Digest.Digest>
} = dual(
  2,
  Effect.fn(function* (
    stdin: string,
    env: Record<string, string>
  ): Effect.fn.Return<string, never, HookIO | Stdio.Stdio | FileSystem.FileSystem | Digest.Digest> {
    const fixture = yield* HookIO
    yield* fixture.reset({ stdin, env })
    yield* schemaIdiomHookMain
    return yield* fixture.output
  })
)

layer(Layer.merge(NodeServices.layer, HookIO.layer).pipe(Layer.provideMerge(Digest.layerWebCrypto)), {
  timeout: "30 seconds",
  buildPerTest: true
})((it) => {
  it.effect(
    "hints the text a Write or Edit call wrote",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const { file } = yield* sourceFile(SOURCE)
      const write = yield* hook("Write", { file, toolInput: { content: SOURCE }, state: O.none() })
      const writeFields = yield* hintedFields(write)
      const writeContext = yield* contextOf(write)
      expect(writeFields).toEqual(["timeoutMs", "listenPort"])
      expect(O.getOrThrow(writeContext)).toMatch(/^\[schema-idiom\] Advisory:/)
      const edit = yield* hookFields("Edit", {
        file,
        toolInput: { old_string: "x", new_string: "  listenPort: S.Int," },
        state: O.none()
      })
      expect(edit).toEqual(["listenPort"])
    })
  )

  it.effect(
    "a MultiEdit payload does not decode, so a transient edit hints nothing and consumes no key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(MULTI_TRANSIENT)
      const statePath = path.join(root, "fresh-multi.json")
      const transient = yield* hook("MultiEdit", {
        file,
        toolInput: {
          edits: [
            { old_string: "old", new_string: "timeoutMs: S.Number" },
            { old_string: "/* timeoutMs: S.Number */", new_string: "/* final */" }
          ]
        },
        state: O.some(statePath),
        session: O.some("r2-multi-transient")
      })
      assertNone(transient)
      const stateWritten = yield* fs.exists(statePath)
      expect(stateWritten).toBe(false)
      const control = yield* hookFields("Write", {
        file,
        toolInput: { content: MULTI_TRANSIENT },
        state: O.some(statePath)
      })
      expect(control).toEqual(["timeoutMs"])
    })
  )

  it.effect(
    "a hint is shown once per field per session",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const state = O.some(path.join(root, "state.json"))
      const first = yield* hookFields("Edit", { file, toolInput: { new_string: "  listenPort: S.Int," }, state })
      expect(first).toEqual(["listenPort"])
      const again = yield* hook("Edit", { file, toolInput: { new_string: "  listenPort: S.Int," }, state })
      assertNone(again)
      const wider = yield* hookFields("Write", { file, toolInput: { content: SOURCE }, state })
      expect(wider).toEqual(["timeoutMs"])
      const otherSession = yield* hookFields("Edit", {
        file,
        toolInput: { new_string: "  listenPort: S.Int," },
        state,
        session: O.some("s2")
      })
      expect(otherSession).toEqual(["listenPort"])
    })
  )

  it.effect(
    "decodes only Edit and Write payloads with a session",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const { file } = yield* sourceFile(SOURCE)
      const refused = yield* Effect.all(
        [
          hook("Read", { file, toolInput: {}, state: O.none() }),
          hook("Grep", { file, toolInput: { content: SOURCE }, state: O.none() }),
          hook("Write", { file, toolInput: { new_string: "  listenPort: S.Int," }, state: O.none() }),
          hook("Edit", { file, toolInput: { content: SOURCE }, state: O.none() }),
          hook("MultiEdit", { file, toolInput: { edits: [] }, state: O.none() }),
          hook("MultiEdit", {
            file,
            toolInput: { edits: [{ old_string: "x", new_string: "  listenPort: S.Int," }] },
            state: O.none()
          }),
          hook("Write", { file, toolInput: { content: SOURCE }, state: O.none(), session: O.none() }),
          hook("Write", { file, toolInput: { content: SOURCE }, state: O.none(), session: O.some("") })
        ],
        { concurrency: 1 }
      )
      A.forEach(refused, (output) => assertNone(output))
      const control = yield* hookFields("Write", { file, toolInput: { content: SOURCE }, state: O.none() })
      expect(control).toEqual(["timeoutMs", "listenPort"])
    })
  )

  it.effect(
    "an edit that only adds a comment repeating a field line hints nothing and consumes no key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(COMMENTED)
      const statePath = path.join(root, "state.json")
      const state = O.some(statePath)
      const silent = yield* Effect.all(
        [
          hook("Edit", { file, toolInput: { old_string: "/* old note */", new_string: COMMENT_EDIT }, state }),
          hook("Edit", { file, toolInput: { new_string: "timeoutMs: S.Number," }, state })
        ],
        { concurrency: 1 }
      )
      A.forEach(silent, (output) => assertNone(output))
      const stateWritten = yield* fs.exists(statePath)
      expect(stateWritten).toBe(false)
      const write = yield* hookFields("Write", { file, toolInput: { content: COMMENTED }, state })
      expect(write).toEqual(["timeoutMs"])
    })
  )

  it.effect(
    "stays silent on paths it does not hint, bad payloads and missing files",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const path = yield* Path.Path
      const { root } = yield* sourceFile(SOURCE)
      const silent = yield* Effect.all(
        [
          hook("Write", { file: path.join(root, "README.md"), toolInput: { content: "x" }, state: O.none() }),
          schemaIdiomHookOutput("not json", O.none()),
          schemaIdiomHookOutput('{"tool_name":"Edit"}', O.none()),
          hook("Write", { file: path.join(root, "Missing.ts"), toolInput: { content: SOURCE }, state: O.none() })
        ],
        { concurrency: 1 }
      )
      A.forEach(silent, (output) => assertNone(output))
    })
  )

  it.effect(
    "persists only owner-only digests of the hint keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const statePath = path.join(root, "state.json")
      const shown = yield* hookFields("Write", {
        file,
        toolInput: { content: SOURCE },
        state: O.some(statePath),
        session: O.some("session-secret")
      })
      expect(shown).toEqual(["timeoutMs", "listenPort"])
      const text = yield* fs.readFileString(statePath)
      const entries = yield* StateEntries.decodeEffect(text)
      expect(A.length(entries)).toBe(2)
      expect(A.every(entries, (entry) => SHA256_HEX.test(entry))).toBe(true)
      expect(
        A.filter([root, "session-secret", "timeoutMs", "listenPort"], (raw) => pipe(text, Str.includes(raw)))
      ).toEqual([])
      const info = yield* fs.stat(statePath)
      expect(info.mode & 0o777).toBe(OWNER_ONLY)
    })
  )

  it.effect(
    "discards legacy plaintext state entries and tightens an existing state file",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const statePath = path.join(root, "legacy.json")
      const legacy = yield* StateEntries.encodeEffect([`s1\t${file}\ttimeoutMs\tduration`])
      yield* fs.writeFileString(statePath, legacy, { mode: 0o644 })
      yield* fs.chmod(statePath, 0o644)
      const shown = yield* hookFields("Write", { file, toolInput: { content: SOURCE }, state: O.some(statePath) })
      expect(shown).toEqual(["timeoutMs", "listenPort"])
      const text = yield* fs.readFileString(statePath)
      expect(pipe(text, Str.includes(root))).toBe(false)
      const entries = yield* StateEntries.decodeEffect(text)
      expect(A.every(entries, (entry) => SHA256_HEX.test(entry))).toBe(true)
      const info = yield* fs.stat(statePath)
      expect(info.mode & 0o777).toBe(OWNER_ONLY)
    })
  )

  it.effect(
    "treats a corrupt or unwritable state file as empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const corrupt = path.join(root, "corrupt.json")
      yield* fs.writeFileString(corrupt, "{ not an array")
      const fromCorrupt = yield* hookFields("Write", { file, toolInput: { content: SOURCE }, state: O.some(corrupt) })
      expect(fromCorrupt).toEqual(["timeoutMs", "listenPort"])
      const rewritten = yield* fs.readFileString(corrupt)
      const entries = yield* StateEntries.decodeEffect(rewritten)
      expect(A.length(entries)).toBe(2)
      const unwritable = O.some(path.join(root, "absent", "state.json"))
      const first = yield* hookFields("Write", { file, toolInput: { content: SOURCE }, state: unwritable })
      const second = yield* hookFields("Write", { file, toolInput: { content: SOURCE }, state: unwritable })
      expect([first, second]).toEqual([
        ["timeoutMs", "listenPort"],
        ["timeoutMs", "listenPort"]
      ])
    })
  )

  it.effect(
    "refuses a state path that is a symbolic link and leaves its target untouched",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const target = path.join(root, "sentinel.txt")
      const link = path.join(root, "linked-state.json")
      yield* fs.writeFileString(target, "preserve me")
      yield* fs.symlink(target, link)
      const output = yield* hook("Write", { file, toolInput: { content: SOURCE }, state: O.some(link) })
      assertNone(output)
      const preserved = yield* fs.readFileString(target)
      expect(preserved).toBe("preserve me")
    })
  )

  it.effect(
    "two hooks at once in one session show each hint once, and the state keeps the keys of both",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const state = path.join(root, "state.json")
      const call = hookFields("Write", { file, toolInput: { content: SOURCE }, state: O.some(state) })
      // On the live clock: the second hook really waits for the first one's lock.
      const both = yield* TestClock.withLive(Effect.all([call, call], { concurrency: 2 }))
      // One hook shows the two hints; the other, reading the state after it, shows none of them again.
      expect(A.sort(A.map(both, A.length), Order.Number)).toEqual([0, 2])
      const text = yield* fs.readFileString(state)
      const entries = yield* StateEntries.decodeEffect(text)
      expect(A.length(entries)).toBe(2)
      const lockLeft = yield* fs.exists(`${state}.lock`)
      expect(lockLeft).toBe(false)
    })
  )

  it.effect(
    "waits for a lock another hook holds and then shows nothing, and takes over a lock left by a hook that ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const state = path.join(root, "state.json")
      const lock = `${state}.lock`
      yield* fs.makeDirectory(lock)
      const call = hookFields("Write", { file, toolInput: { content: SOURCE }, state: O.some(state) })
      const whileHeld = yield* TestClock.withLive(call)
      expect(whileHeld).toEqual([])
      // The same lock, a minute old: the hook that made it ended without removing it.
      const now = yield* TestClock.withLive(Clock.currentTimeMillis)
      const minuteAgo = (now - 60_000) / 1000
      yield* fs.utimes(lock, minuteAgo, minuteAgo)
      const afterStale = yield* TestClock.withLive(call)
      expect(afterStale).toEqual(["timeoutMs", "listenPort"])
      const lockLeft = yield* fs.exists(lock)
      expect(lockLeft).toBe(false)
    })
  )

  it.effect.prop(
    "a schema-derived hook output survives the JSON line round trip",
    [Arbitrary.schema(IdiomHookOutput)],
    Effect.fnUntraced(function* ([output]): Effect.fn.Return<void, S.SchemaError> {
      const line = yield* IdiomHookOutput.FromJson.encodeEffect(output)
      const context = yield* contextOf(O.some(line))
      assertSome(context, output.hookSpecificOutput.additionalContext)
      const decoded = yield* IdiomHookOutput.FromJson.decodeEffect(line)
      const again = yield* IdiomHookOutput.FromJson.encodeEffect(decoded)
      expect(again).toBe(line)
    })
  )

  it.effect(
    "the hook program reads stdin and the state variable and prints one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Stdio.Stdio | Digest.Digest | HookIO
    > {
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile(SOURCE)
      const stdin = yield* payload("Write", file, { content: SOURCE }, {})
      const stated = R.singleton(SCHEMA_IDIOM_STATE_ENV, path.join(root, "main-state.json"))
      const printed = yield* runHookMain(stdin, stated)
      expect(Str.endsWith("\n")(printed)).toBe(true)
      const printedFields = yield* hintedFields(O.some(Str.trimEnd(printed)))
      expect(printedFields).toEqual(["timeoutMs", "listenPort"])
      const repeated = yield* runHookMain(stdin, stated)
      expect(repeated).toBe("")
      const unstated = yield* runHookMain(stdin, R.singleton(SCHEMA_IDIOM_STATE_ENV, ""))
      const unstatedFields = yield* hintedFields(O.some(Str.trimEnd(unstated)))
      expect(unstatedFields).toEqual(["timeoutMs", "listenPort"])
      const empty = yield* runHookMain("", {})
      expect(empty).toBe("")
    })
  )
})
