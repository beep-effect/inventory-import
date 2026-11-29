/**
 * The Claude Code `PostToolUse` hook program for schema idiom hints: decode
 * the hook input from stdin, hint the just-written text of the edited file,
 * drop hints this session already saw, and print them as
 * `hookSpecificOutput.additionalContext`.
 *
 * **Details**
 *
 * The program never fails and prints nothing when there is no new hint, when
 * the input does not decode, or on any error: the hint is advisory. Only an
 * `Edit` or `Write` payload with a non-empty `session_id` decodes; a
 * `MultiEdit` payload does not, because a new string found in the final file
 * does not prove which occurrence an earlier edit of the same call wrote.
 * The hook sends `additionalContext` to Claude Code. Its owner-only state
 * file stores SHA-256 digests of the `(session, file, field, kind)` keys.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Digest from "effect/crypto/Digest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { constFalse, dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import { SchemaIdiomHintInput } from "./SchemaIdiomHints.schema.ts"
import { isSchemaIdiomHintPath, schemaIdiomHints } from "./SchemaIdiomHints.rules.ts"
import { renderSchemaIdiomHintMessage } from "./SchemaIdiomsRender.rules.ts"
import type * as PlatformError from "effect/PlatformError"
import type { SchemaIdiomHint } from "./SchemaIdiomHints.schema.ts"

import {
  HintKey,
  isSeenDigest,
  SchemaIdiomHookInput,
  SchemaIdiomHookOutput,
  SeenHintsJson
} from "./SchemaIdiomsHook.schema.ts"

/**
 * Environment variable naming the file that remembers which hints a session
 * has already seen; `.claude/hooks/schema-idiom.sh` sets it.
 *
 * @category configuration
 */
export const SCHEMA_IDIOM_STATE_ENV = "BEEP_SCHEMA_IDIOM_STATE"

const STATE_LIMIT = 2000

const STATE_FILE_MODE = 0o600

const decodeHookInput = S.decodeUnknownEffect(S.fromJsonString(SchemaIdiomHookInput))
const encodeHookOutput = S.encodeEffect(S.fromJsonString(SchemaIdiomHookOutput))
const encodeHintKey = S.encodeEffect(S.fromJsonString(HintKey))

const writtenFragments = (input: SchemaIdiomHookInput): O.Option<A.NonEmptyReadonlyArray<string>> =>
  SchemaIdiomHookInput.match(input, {
    Edit: (edit) => O.some(A.of(edit.tool_input.new_string)),
    Write: () => O.none()
  })

const hintKey: {
  (file: string, hint: SchemaIdiomHint): (session: string) => Effect.Effect<string, S.SchemaError, Digest.Digest>
  (session: string, file: string, hint: SchemaIdiomHint): Effect.Effect<string, S.SchemaError, Digest.Digest>
} = dual(
  3,
  Effect.fn("SchemaIdioms.hintKey")(function* (
    session: string,
    file: string,
    hint: SchemaIdiomHint
  ): Effect.fn.Return<string, S.SchemaError, Digest.Digest> {
    const digest = yield* Digest.Digest
    const key = yield* encodeHintKey([session, file, hint.field, hint.kind])
    return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(key))
  })
)

const isSymbolicLinkState = Effect.fn("SchemaIdioms.isSymbolicLinkState")(function* (
  statePath: O.Option<string>
): Effect.fn.Return<boolean, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* O.match(statePath, {
    onNone: () => Effect.succeed(false),
    onSome: (file) =>
      fs.lstat(file).pipe(
        Effect.map((info) => info.type === "SymbolicLink"),
        Effect.orElseSucceed(constFalse)
      )
  })
})

const readSeen = Effect.fn("SchemaIdioms.readSeenHints")(function* (
  statePath: O.Option<string>
): Effect.fn.Return<ReadonlyArray<string>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* O.match(statePath, {
    onNone: () => Effect.succeed(A.empty<string>()),
    onSome: (file) =>
      fs
        .readFileString(file)
        .pipe(
          Effect.flatMap(S.decodeUnknownEffect(SeenHintsJson)),
          Effect.map(A.filter(isSeenDigest)),
          Effect.orElseSucceed(A.empty<string>)
        )
  })
})

const writeSeen: {
  (seen: ReadonlyArray<string>): (statePath: O.Option<string>) => Effect.Effect<void, never, FileSystem.FileSystem>
  (statePath: O.Option<string>, seen: ReadonlyArray<string>): Effect.Effect<void, never, FileSystem.FileSystem>
} = dual(
  2,
  Effect.fn("SchemaIdioms.writeSeenHints")(function* (
    statePath: O.Option<string>,
    seen: ReadonlyArray<string>
  ): Effect.fn.Return<void, never, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    yield* O.match(statePath, {
      onNone: () => Effect.void,
      onSome: (file) =>
        S.encodeEffect(SeenHintsJson)(A.takeRight(seen, STATE_LIMIT)).pipe(
          Effect.flatMap((text) => fs.writeFileString(file, text, { mode: STATE_FILE_MODE })),
          Effect.andThen(fs.chmod(file, STATE_FILE_MODE)),
          Effect.ignore({ log: "Debug", message: "The seen hints could not be written" })
        )
    })
  })
)

/**
 * Compute the hook's stdout for one `PostToolUse` payload.
 *
 * **Details**
 *
 * Hints the edited file only when {@link isSchemaIdiomHintPath} accepts it.
 * A `Write` hints the whole file; an `Edit` hints only fields lying inside
 * its new string when that string occurs exactly once in the edited file.
 * With a state file, each hint is shown once per
 * `(session, file, field, kind)` key, remembered there as a SHA-256 digest;
 * a hint that is not shown consumes no key. A state path that is a symbolic
 * link is refused: nothing is printed and its target is not written.
 *
 * @param stdin - The raw hook payload.
 * @param statePath - The file that remembers hints already shown, if any.
 * @returns The JSON line to print, or none.
 * @category use-cases
 */
export const schemaIdiomHookOutput: {
  (
    statePath: O.Option<string>
  ): (stdin: string) => Effect.Effect<O.Option<string>, never, FileSystem.FileSystem | Digest.Digest>
  (
    stdin: string,
    statePath: O.Option<string>
  ): Effect.Effect<O.Option<string>, never, FileSystem.FileSystem | Digest.Digest>
} = dual(
  2,
  Effect.fn("SchemaIdioms.schemaIdiomHookOutput")(
    function* (
      stdin: string,
      statePath: O.Option<string>
    ): Effect.fn.Return<
      O.Option<string>,
      S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const input = yield* decodeHookInput(stdin)
      const file = input.tool_input.file_path
      const refusedState = yield* isSymbolicLinkState(statePath)
      if (refusedState || !isSchemaIdiomHintPath(file)) {
        return O.none<string>()
      }
      const text = yield* fs.readFileString(file)
      const hints = schemaIdiomHints(SchemaIdiomHintInput.make({ file, text, written: writtenFragments(input) }))
      if (!A.isReadonlyArrayNonEmpty(hints)) {
        return O.none<string>()
      }
      const keyed = yield* Effect.forEach(
        hints,
        (hint) =>
          Effect.map(hintKey(input.session_id, file, hint), (key): readonly [SchemaIdiomHint, string] => [hint, key]),
        { concurrency: 1 }
      )
      const seen = yield* readSeen(statePath)
      const seenSet = HashSet.fromIterable(seen)
      const fresh = A.filter(keyed, ([, key]) => !HashSet.has(seenSet, key))
      if (!A.isReadonlyArrayNonEmpty(fresh)) {
        return O.none<string>()
      }
      yield* writeSeen(
        statePath,
        A.appendAll(
          seen,
          A.map(fresh, ([, key]) => key)
        )
      )
      const output = yield* encodeHookOutput(
        SchemaIdiomHookOutput.make({
          hookSpecificOutput: {
            additionalContext: renderSchemaIdiomHintMessage(A.map(fresh, ([hint]) => hint))
          }
        })
      )
      return O.some(output)
    },
    Effect.catchCause(() => Effect.succeed(O.none<string>()))
  )
)

/**
 * The hook program: read the payload from stdin and the state file path from
 * {@link SCHEMA_IDIOM_STATE_ENV}, then print the output line when there is one.
 *
 * @category use-cases
 */
export const schemaIdiomHookMain: Effect.Effect<void, never, FileSystem.FileSystem | Stdio.Stdio | Digest.Digest> =
  Effect.gen(function* () {
    const stdio = yield* Stdio.Stdio
    const stdin = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
    const statePath = yield* Config.option(Config.String(SCHEMA_IDIOM_STATE_ENV)).pipe(
      Config.map(O.filter(Str.isNonEmpty))
    )
    const output = yield* schemaIdiomHookOutput(stdin, statePath)
    yield* O.match(output, {
      onNone: () => Effect.void,
      onSome: (line) => Stream.run(Stream.make(`${line}\n`), stdio.stdout())
    })
  }).pipe(
    Effect.ignoreCause({ log: "Debug", message: "The schema idioms hook failed; a hook never stops an edit" }),
    Effect.withSpan("SchemaIdioms.schemaIdiomHookMain")
  )
