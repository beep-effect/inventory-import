/** Schemas for the Claude Code hook's input, output and state. @packageDocumentation */
import * as SchemaTransformation from "effect/SchemaTransformation"
import { identity } from "effect/Function"
import * as A from "effect/Array"
import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import { SchemaIdiomKind } from "./SchemaIdiomHints.schema.ts"

const $I = $RepoCliId.create("commands/SchemaIdioms/SchemaIdiomsHook.schema")

/** The fields the hook reads from an Edit payload. */
export class SchemaIdiomEditHookInput extends S.Opaque<SchemaIdiomEditHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    session_id: S.NonEmptyString.pipe(S.annotateKey({ description: "The Claude Code session identifier" })),
    tool_name: S.tag("Edit").pipe(S.annotateKey({ description: "The tool called by Claude Code" })),
    tool_input: S.Struct({
      file_path: S.String.pipe(S.annotateKey({ description: "The edited TypeScript file" })),
      new_string: S.String.pipe(S.annotateKey({ description: "The replacement text" }))
    }).pipe(S.annotateKey({ description: "The arguments passed to the editing tool" }))
  }).pipe(
    $I.annoteSchema("SchemaIdiomEditHookInput", {
      description: "A PostToolUse payload for a Claude Code Edit call: the session, the edited file and the new string."
    })
  )
) {}

/** The fields the hook reads from a Write payload. */
export class SchemaIdiomWriteHookInput extends S.Opaque<SchemaIdiomWriteHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    session_id: S.NonEmptyString.pipe(S.annotateKey({ description: "The Claude Code session identifier" })),
    tool_name: S.tag("Write").pipe(S.annotateKey({ description: "The tool called by Claude Code" })),
    tool_input: S.Struct({
      file_path: S.String.pipe(S.annotateKey({ description: "The written TypeScript file" })),
      content: S.String.pipe(S.annotateKey({ description: "The new file content" }))
    }).pipe(S.annotateKey({ description: "The arguments passed to the editing tool" }))
  }).pipe(
    $I.annoteSchema("SchemaIdiomWriteHookInput", {
      description: "A PostToolUse payload for a Claude Code Write call: the session, the written file and its content."
    })
  )
) {}

const HookToolName = LiteralKit(["Edit", "Write"]).pipe(
  $I.annoteSchema("HookToolName", { description: "The editing tool that triggered the hook" })
)

/** The PostToolUse payloads accepted by the hook. */
export const SchemaIdiomHookInput = HookToolName.mapMembers(() =>
  Tuple.make(
    SchemaIdiomEditHookInput.annotateKey({ description: "An Edit payload" }),
    SchemaIdiomWriteHookInput.annotateKey({ description: "A Write payload" })
  )
).pipe(
  S.toTaggedUnion("tool_name"),
  $I.annoteSchema("SchemaIdiomHookInput", {
    description: "The Claude Code PostToolUse payloads the schema idiom hint reads, keyed by tool_name: Edit or Write."
  })
)

/**
 * @category models
 */
export type SchemaIdiomHookInput = typeof SchemaIdiomHookInput.Type

/** The advisory context sent to Claude Code. */
export class SchemaIdiomHookOutput extends S.Opaque<SchemaIdiomHookOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    hookSpecificOutput: S.Struct({
      hookEventName: S.tag("PostToolUse").pipe(
        S.annotateKey({ description: "The event that receives the advisory output" })
      ),
      additionalContext: S.String.pipe(S.annotateKey({ description: "The advisory message shown to Claude Code" }))
    }).pipe(S.annotateKey({ description: "The output passed to Claude Code" }))
  }).pipe(
    $I.annoteSchema("SchemaIdiomHookOutput", {
      description: "The PostToolUse hook output that injects the advisory message into the model's context."
    })
  )
) {}

const Sha256Hex = S.String.check(S.isPattern(/^[0-9a-f]{64}$/))
const isSeenDigest = S.is(Sha256Hex)

const SeenHints = S.Array(S.String.pipe(S.annotateKey({ description: "A stored state entry" }))).pipe(
  S.decodeTo(S.Array(Sha256Hex), SchemaTransformation.transform({ decode: A.filter(isSeenDigest), encode: identity })),
  $I.annoteSchema("SeenHints", {
    description: "Entries of the hint state file, oldest first; only SHA-256 digest entries are kept."
  })
)

export const SeenHintsJson = S.fromJsonString(SeenHints)

export const HintKey = S.Tuple([
  S.String.pipe(S.annotateKey({ description: "The Claude Code session" })),
  S.String.pipe(S.annotateKey({ description: "The edited file" })),
  S.String.pipe(S.annotateKey({ description: "The field" })),
  SchemaIdiomKind.pipe(S.annotateKey({ description: "The kind of hint" }))
]).pipe(
  $I.annoteSchema("SchemaIdiomHintKey", {
    description: "The (session, file, field, kind) tuple a shown hint is remembered by, before it is digested."
  })
)
