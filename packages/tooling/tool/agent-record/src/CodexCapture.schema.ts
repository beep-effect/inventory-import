/**
 * Native Codex thread and history records at the capture and rebuild boundary.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"
const row = S.Record(S.String, S.Unknown)

/**
 * A Codex thread identifier safe in an evidence path
 *
 * @see {@link CodexThreadId.Encoded} for the codex thread id supplied as a string
 * @category models
 */
export const CodexThreadId = S.String.check(S.isPattern(/^[A-Za-z0-9_-]+$/)).pipe(
  $I.annotate("CodexThreadId", { description: "A Codex thread identifier safe in an evidence path" }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema),
    is: S.is(schema)
  }))
)
export type CodexThreadId = typeof CodexThreadId.Type
export declare namespace CodexThreadId {
  /**
   * The CodexThreadId representation on the wire.
   *
   * @see {@link CodexThreadId} for the schema that checks the codex thread id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Codex thread identity and its recorded settings
 *
 * @see {@link CodexThread.Encoded} for fields such as `id` and `created_at_ms`
 * @category models
 */
export class CodexThread extends S.Opaque<CodexThread, { readonly brand: unique symbol }>()(
  S.Struct({
    id: CodexThreadId.pipe(S.annotateKey({ description: "Native Codex thread identifier" })),
    created_at_ms: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "Thread creation time" })),
    cwd: S.NonEmptyString.pipe(S.annotateKey({ description: "Working directory recorded for the thread" })),
    git_branch: S.String.pipe(S.annotateKey({ description: "Git branch recorded for the thread" }), S.OptionFromNullOr),
    model: S.String.pipe(S.annotateKey({ description: "Model recorded in the thread header" }), S.OptionFromNullOr),
    reasoning_effort: S.String.pipe(
      S.annotateKey({ description: "Reasoning effort recorded for the thread" }),
      S.OptionFromNullOr
    ),
    cli_version: S.String.pipe(S.annotateKey({ description: "Codex CLI version" })),
    model_provider: S.String.pipe(S.annotateKey({ description: "Configured provider identifier" }))
  }).pipe($I.annotate("CodexThread", { description: "Codex thread identity and its recorded settings" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(CodexThread)
}

export declare namespace CodexThread {
  /**
   * The CodexThread representation on the wire.
   *
   * @see {@link CodexThread} for the schema that checks fields such as `id` and `created_at_ms`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly created_at_ms: number
    readonly cwd: string
    readonly git_branch: string | null
    readonly model: string | null
    readonly reasoning_effort: string | null
    readonly cli_version: string
    readonly model_provider: string
  }
}

class CodexPageData extends S.Opaque<CodexPageData, { readonly brand: unique symbol }>()(
  S.Struct({
    thread: CodexThread.pipe(S.annotateKey({ description: "Thread that owns the captured rows" })),
    rows: S.NonEmptyArray(row).pipe(S.annotateKey({ description: "Rows from a native Codex store" }))
  }).pipe($I.annotate("CodexPageData", { description: "Captured Codex state or history rows" }))
) {}

/**
 * JSON evidence for native Codex data
 *
 * @see {@link CodexPage.Encoded} for the codex page supplied as a string
 * @category models
 */
export const CodexPage = CodexPageData.pipe(
  S.fromJsonString,
  $I.annotate("CodexPage", { description: "JSON evidence for native Codex data" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type CodexPage = typeof CodexPage.Type
export declare namespace CodexPage {
  /**
   * The CodexPage representation on the wire.
   *
   * @see {@link CodexPage} for the schema that checks the codex page supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Recover a Codex thread identifier from its evidence path.
 *
 * @category converting
 */
export const codexThreadOf = (file: string): string =>
  Str.replace(/\.codex-(?:(?:state|thread_items|thread_turns|thread_realtime_items)\.json|rollout\.jsonl)$/, "")(file)
