/**
 * Schemas for the shared idiom `PostToolUse` hook: the Claude Code payloads it reads, the output it prints, the
 * source every scanner reads, and the key and state a shown hint is remembered by. The rule not to break: a hint key
 * is the JSON array `[session, file, ...key parts]` and the state holds only SHA-256 digests of those keys, so a
 * schema idiom hint shown before the shared core existed is still recognised as seen.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { withJsonText } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

/**
 * A PostToolUse payload for a Claude Code Edit call: the session, the edited file and the new string.
 *
 * **Details**
 *
 * The fields the hook reads from an Edit payload.
 *
 * @see {@link IdiomEditHookInput.Encoded} for fields such as `session_id` and `tool_name`
 * @category models
 */
export class IdiomEditHookInput extends S.Opaque<IdiomEditHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    session_id: S.NonEmptyString.pipe(S.annotateKey({ description: "The Claude Code session identifier" })),
    tool_name: S.tag("Edit").pipe(S.annotateKey({ description: "The tool called by Claude Code" })),
    tool_input: S.Struct({
      file_path: S.String.pipe(S.annotateKey({ description: "The edited TypeScript file" })),
      new_string: S.String.pipe(S.annotateKey({ description: "The replacement text" }))
    }).pipe(S.annotateKey({ description: "The arguments passed to the editing tool" }))
  }).pipe(
    $I.annotate("IdiomEditHookInput", {
      description: "A PostToolUse payload for a Claude Code Edit call: the session, the edited file and the new string."
    })
  )
) {}

export declare namespace IdiomEditHookInput {
  /**
   * The encoded form accepted by the `IdiomEditHookInput` schema.
   *
   * @see {@link IdiomEditHookInput} for the schema that checks fields such as `session_id` and `tool_name`
   * @category models
   */
  export interface Encoded {
    readonly session_id: string
    readonly tool_name: "Edit"
    readonly tool_input: { readonly file_path: string; readonly new_string: string }
  }
}

/**
 * A PostToolUse payload for a Claude Code Write call: the session, the written file and its content.
 *
 * **Details**
 *
 * The fields the hook reads from a Write payload.
 *
 * @see {@link IdiomWriteHookInput.Encoded} for fields such as `session_id` and `tool_name`
 * @category models
 */
export class IdiomWriteHookInput extends S.Opaque<IdiomWriteHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    session_id: S.NonEmptyString.pipe(S.annotateKey({ description: "The Claude Code session identifier" })),
    tool_name: S.tag("Write").pipe(S.annotateKey({ description: "The tool called by Claude Code" })),
    tool_input: S.Struct({
      file_path: S.String.pipe(S.annotateKey({ description: "The written TypeScript file" })),
      content: S.String.pipe(S.annotateKey({ description: "The new file content" }))
    }).pipe(S.annotateKey({ description: "The arguments passed to the editing tool" }))
  }).pipe(
    $I.annotate("IdiomWriteHookInput", {
      description: "A PostToolUse payload for a Claude Code Write call: the session, the written file and its content."
    })
  )
) {}

export declare namespace IdiomWriteHookInput {
  /**
   * The encoded form accepted by the `IdiomWriteHookInput` schema.
   *
   * @see {@link IdiomWriteHookInput} for the schema that checks fields such as `session_id` and `tool_name`
   * @category models
   */
  export interface Encoded {
    readonly session_id: string
    readonly tool_name: "Write"
    readonly tool_input: { readonly file_path: string; readonly content: string }
  }
}

const HookToolName = LiteralKit(["Edit", "Write"])

/**
 * The Claude Code PostToolUse payloads the idiom hook reads, keyed by tool_name: Edit or Write.
 *
 * **Details**
 *
 * Nothing else is accepted: a `MultiEdit` or any other tool does not decode.
 *
 * @see {@link IdiomHookInput.Encoded} for the input alternatives `IdiomEditHookInput.Encoded` and `IdiomWriteHookInput.Encoded`
 * @see {@link IdiomWriteHookInput} for the fields sent for a write
 * @see {@link IdiomEditHookInput} for the fields sent for an edit
 * @category models
 */
export const IdiomHookInput = HookToolName.mapMembers(() =>
  Tuple.make(
    IdiomEditHookInput.annotateKey({ description: "An Edit payload" }),
    IdiomWriteHookInput.annotateKey({ description: "A Write payload" })
  )
).pipe(
  S.toTaggedUnion("tool_name"),
  $I.annotate("IdiomHookInput", {
    description: "The Claude Code PostToolUse payloads the idiom hook reads, keyed by tool_name: Edit or Write."
  }),
  withJsonText
)
export type IdiomHookInput = typeof IdiomHookInput.Type
export declare namespace IdiomHookInput {
  /**
   * The encoded form accepted by the `IdiomHookInput` schema.
   *
   * @see {@link IdiomHookInput} for the schema that distinguishes the cases `IdiomEditHookInput.Encoded` and `IdiomWriteHookInput.Encoded`
   * @category models
   */
  export type Encoded = IdiomEditHookInput.Encoded | IdiomWriteHookInput.Encoded
}

/**
 * The PostToolUse hook output that injects the advisory message into the model's context.
 *
 * **Details**
 *
 * `hookSpecificOutput` wraps the message and fixes `hookEventName` to `PostToolUse`; `FromJson` reads and writes the
 * output as JSON text.
 *
 * @see {@link IdiomHookOutput.Encoded} for the `hookSpecificOutput` field
 * @category models
 */
export class IdiomHookOutput extends S.Opaque<IdiomHookOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    hookSpecificOutput: S.Struct({
      hookEventName: S.tag("PostToolUse").pipe(
        S.annotateKey({ description: "The event that receives the advisory output" })
      ),
      additionalContext: S.String.pipe(S.annotateKey({ description: "The advisory message shown to Claude Code" }))
    }).pipe(S.annotateKey({ description: "The output passed to Claude Code" }))
  }).pipe(
    $I.annotate("IdiomHookOutput", {
      description: "The PostToolUse hook output that injects the advisory message into the model's context."
    })
  )
) {
  static readonly FromJson = S.fromJsonString(IdiomHookOutput).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec),
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace IdiomHookOutput {
  /**
   * The encoded form accepted by the `IdiomHookOutput` schema, with `hookSpecificOutput`, `hookEventName`, `additionalContext`.
   *
   * @see {@link IdiomHookOutput} for the schema that checks the `hookSpecificOutput` field
   * @category models
   */
  export interface Encoded {
    readonly hookSpecificOutput: { readonly hookEventName: "PostToolUse"; readonly additionalContext: string }
  }
}

/**
 * What every idiom scanner reads: the edited file's path and full text, and for an Edit the new string it wrote; a Write leaves `written` empty, so the whole file is scanned.
 *
 * **Details**
 *
 * What every idiom scanner reads of one edited file.
 *
 * @see {@link IdiomScanSource.Encoded} for fields such as `file` and `text`
 * @category models
 */
export class IdiomScanSource extends S.Opaque<IdiomScanSource, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The edited file's path, as the payload names it" })),
    text: S.String.pipe(S.annotateKey({ description: "The edited file's full text, read after the edit" })),
    written: S.String.pipe(
      S.annotateKey({ description: "One fragment the edit wrote" }),
      S.NonEmptyArray,
      S.Option,
      S.annotateKey({ description: "The new string of an Edit; none for a Write, so the whole file is scanned" })
    )
  }).pipe(
    $I.annotate("IdiomScanSource", {
      description:
        "What every idiom scanner reads: the edited file's path and full text, and for an Edit the new string it wrote; a Write leaves `written` empty, so the whole file is scanned."
    })
  )
) {}

export declare namespace IdiomScanSource {
  /**
   * The encoded form accepted by the `IdiomScanSource` schema, with `file`, `text`, `written`.
   *
   * @see {@link IdiomScanSource} for the schema that checks fields such as `file` and `text`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly text: string
    readonly written: O.Option<A.NonEmptyReadonlyArray<string>>
  }
}

/**
 * The (session, file, ...key parts) array a shown hint is remembered by, before it is digested.
 *
 * **Details**
 *
 * Its JSON text is
 * what the digest is taken of, so its encoding is the state's compatibility.
 *
 * @see {@link IdiomHintKey.Encoded} for the nonempty sequence of key parts
 * @see {@link IdiomSeenHints} for the collection used to suppress repeated hints
 * @category models
 */
export const IdiomHintKey = S.NonEmptyArray(S.String.pipe(S.annotateKey({ description: "One part of the key" }))).pipe(
  $I.annotate("IdiomHintKey", {
    description: "The (session, file, ...key parts) array a shown hint is remembered by, before it is digested."
  }),
  withJsonText
)
export type IdiomHintKey = typeof IdiomHintKey.Type
export declare namespace IdiomHintKey {
  /**
   * The encoded form accepted by the `IdiomHintKey` schema.
   *
   * @see {@link IdiomHintKey} for the schema that checks the nonempty sequence of key parts
   * @category models
   */
  export type Encoded = A.NonEmptyReadonlyArray<string>
}

const Sha256Hex = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * Entries of the hint state file, oldest first; only SHA-256 digest entries are kept.
 *
 * **Details**
 *
 * The entries of the hint state file, oldest first: only SHA-256 digests in lowercase hexadecimal are kept when it is
 * read, and any other entry is dropped.
 *
 * @see {@link IdiomSeenHints.Encoded} for the stored strings before decoding discards invalid digests
 * @see {@link IdiomHintKey} for the key whose JSON text is hashed
 * @category models
 */
export const IdiomSeenHints = S.Array(S.String.pipe(S.annotateKey({ description: "A stored state entry" }))).pipe(
  S.decodeTo(
    S.Array(Sha256Hex),
    SchemaTransformation.transform<ReadonlyArray<string>, ReadonlyArray<string>>({
      decode: A.filter(Sha256Hex.is),
      encode: identity
    })
  ),
  $I.annotate("IdiomSeenHints", {
    description: "Entries of the hint state file, oldest first; only SHA-256 digest entries are kept."
  }),
  withJsonText
)
export type IdiomSeenHints = typeof IdiomSeenHints.Type
export declare namespace IdiomSeenHints {
  /**
   * The encoded form accepted by the `IdiomSeenHints` schema.
   *
   * @see {@link IdiomSeenHints} for the schema that checks the list of previously seen hints
   * @category models
   */
  export type Encoded = ReadonlyArray<string>
}

/**
 * The state file's path from the environment; none when it is empty
 *
 * **Details**
 *
 * The state file's path, as the hook's environment names it: none when the variable is empty, as when it is missing.
 * Read one way, from the environment.
 *
 * @see {@link StatePath.Encoded} for the state path supplied as a string
 * @category models
 */
export const StatePath = S.String.pipe(
  S.decodeTo(S.Option(S.NonEmptyString), {
    decode: SchemaGetter.transform((value: string) => O.liftPredicate(value, Str.isNonEmpty)),
    encode: SchemaGetter.forbidden(() => "the state file's path is read from the environment, never written to it")
  }),
  $I.annotate("StatePath", { description: "The state file's path from the environment; none when it is empty" })
)

export type StatePath = typeof StatePath.Type

export declare namespace StatePath {
  /**
   * The encoded value of `StatePath`, written out.
   *
   * @see {@link StatePath} for the schema that checks the state path supplied as a string
   * @category models
   */
  export type Encoded = string
}
