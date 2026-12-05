/**
 * The schema idiom scanner and its Claude Code `PostToolUse` hook program: the shared idiom hook core
 * (`commands/IdiomHook`) runs {@link schemaIdiomScanner} and remembers shown hints in the file
 * {@link SCHEMA_IDIOM_STATE_ENV} names.
 *
 * **Details**
 *
 * The scanner reads the paths {@link isSchemaIdiomHintPath} accepts and remembers each hint by its `(field, kind)`
 * within the session and file, so a declined hint is not repeated on the next edit. The rule not to break: the
 * variable's name and the key parts stay as they were before the shared core, so `beep hook schema-idiom` and
 * a state file written earlier keep working.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import type * as O from "effect/Option"
import type * as Stdio from "effect/Stdio"
import type * as Digest from "effect/crypto/Digest"

import type { ParseResult } from "oxc-parser"

import type { IdiomScanner } from "../IdiomHook/IdiomHook.rules.ts"
import type { IdiomScanSource } from "../IdiomHook/IdiomHook.schema.ts"
import { idiomHookMain, idiomHookOutput } from "../IdiomHook/IdiomHook.task.ts"
import { isSchemaIdiomHintPath, schemaIdiomHintsOfParse } from "./SchemaIdiomHints.rules.ts"
import type { SchemaIdiomHint } from "./SchemaIdiomHints.schema.ts"
import { SchemaIdiomHintInput, schemaIdiomKindKey } from "./SchemaIdiomHints.schema.ts"
import { renderSchemaIdiomHintMessage } from "./SchemaIdiomsRender.rules.ts"

/**
 * Environment variable naming the file that remembers which hints a session has already seen;
 * `beep hook schema-idiom` reads it, and names one per checkout when it is not set (`commands/Hook/EditHook.task.ts`).
 *
 * @category constants
 */
export const SCHEMA_IDIOM_STATE_ENV = "BEEP_SCHEMA_IDIOM_STATE"

/**
 * The schema idiom scanner of the idiom hook: name-tell hints of a schema field, keyed by `(field, kind)` and
 * rendered as one advisory message.
 *
 * @category constants
 */
export const schemaIdiomScanner: IdiomScanner<SchemaIdiomHint> = {
  id: "schema-idiom",
  accepts: isSchemaIdiomHintPath,
  hints: dual(2, (source: IdiomScanSource, parsed: ParseResult): ReadonlyArray<SchemaIdiomHint> =>
    schemaIdiomHintsOfParse(
      SchemaIdiomHintInput.make({ file: source.file, text: source.text, written: source.written }),
      parsed
    )
  ),
  keyParts: (hint) => [hint.field, schemaIdiomKindKey(hint.kind)],
  render: renderSchemaIdiomHintMessage
}

/**
 * Compute the hook's stdout for one `PostToolUse` payload with the schema idiom scanner alone.
 *
 * **Details**
 *
 * A `Write` hints the whole file; an `Edit` hints only fields lying inside its new string when that string occurs
 * exactly once in the edited file. With a state file, each hint is shown once per `(session, file, field, kind)` key.
 * The rest of the behaviour is {@link idiomHookOutput}'s.
 *
 * `self` — The raw hook payload.
 *
 * `statePath` — The file that remembers hints already shown, if any.
 *
 * Returns the JSON line to print, or none.
 *
 *
 * @category programs
 */
export const schemaIdiomHookOutput: {
  /**
   * Data-last. Ignoring an edit outside TypeScript.
   *
   * **Example** (Ignoring an edit outside TypeScript)
   *
   * ```ts
   * import { schemaIdiomHookOutput } from "./SchemaIdiomsHook.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Layer from "effect/Layer"
   * import * as Digest from "effect/crypto/Digest"
   * import * as NodeServices from "@effect/platform-node/NodeServices"
   *
   * const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
   *
   * const input = JSON.stringify({ tool_name: "Write", session_id: "sample", tool_input: { file_path: "notes.txt", content: "notes" } })
   * const answer = await Effect.runPromise(schemaIdiomHookOutput(O.none())(input).pipe(Effect.provide(services)))
   * O.isNone(answer) // => true
   * ```
   */
  (
    statePath: O.Option<string>
  ): (self: string) => Effect.Effect<O.Option<string>, never, FileSystem.FileSystem | Digest.Digest>
  /**
   * Data-first. Ignoring malformed hook input.
   *
   * **Example** (Ignoring malformed hook input)
   *
   * ```ts
   * import { schemaIdiomHookOutput } from "./SchemaIdiomsHook.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Layer from "effect/Layer"
   * import * as Digest from "effect/crypto/Digest"
   * import * as NodeServices from "@effect/platform-node/NodeServices"
   *
   * const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
   *
   * const answer = await Effect.runPromise(schemaIdiomHookOutput("invalid", O.none()).pipe(Effect.provide(services)))
   * O.isNone(answer) // => true
   * ```
   */
  (
    self: string,
    statePath: O.Option<string>
  ): Effect.Effect<O.Option<string>, never, FileSystem.FileSystem | Digest.Digest>
} = dual(2, (self: string, statePath: O.Option<string>) => idiomHookOutput([schemaIdiomScanner], self, statePath))

/**
 * The hook program: read the payload from stdin and the state file path from {@link SCHEMA_IDIOM_STATE_ENV}, then
 * print the output line when there is one.
 *
 * @category programs
 */
export const schemaIdiomHookMain: Effect.Effect<void, never, FileSystem.FileSystem | Stdio.Stdio | Digest.Digest> =
  idiomHookMain([schemaIdiomScanner], SCHEMA_IDIOM_STATE_ENV)
