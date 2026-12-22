/**
 * What the outside tools answer, as far as provenance reads them: T3's `thread show`, Claude Code's session files,
 * Codex's state database and index, and `gh`'s pull requests. Each schema names only the fields read; a field it
 * does not name is dropped as it is decoded, so a Codex thread's `title` and `first_user_message` (the raw prompt)
 * cannot reach a footer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"

import type { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import { PrNumber } from "./Provenance.schema.ts"

const jsonOption =
  <Value extends S.Constraint>(value: Value) =>
  (annotations: S.Annotations.Key<Value["Type"] | null>) =>
    S.NullOr(value).pipe(
      S.annotateKey<S.NullOr<Value>>(annotations),
      S.optionalKey,
      S.decodeTo(
        S.Option(S.toType(value)),
        SchemaTransformation.transformOptional<O.Option<Value["Type"]>, Value["Type"] | null>({
          decode: (present) => present.pipe(O.filter(P.isNotNull), O.some),
          encode: O.flatten
        })
      )
    )

/**
 * A source of a session's title, name or model could not be read
 *
 * **Details**
 *
 * A lookup of one source failed: which, and what it said. Detection says it and goes on.
 *
 * @see {@link LookupFailed.Encoded} for fields such as `_tag` and `lookup`
 * @category errors
 */
export class LookupFailed extends S.TaggedError<LookupFailed, { readonly brand: unique symbol }>($I.id("LookupFailed"))(
  "LookupFailed",
  {
    lookup: S.String.pipe(S.annotateKey({ description: "The lookup, as a person reads it: `t3 thread show`" })),
    reason: S.String.pipe(S.annotateKey({ description: "What failed, in one line" }))
  },
  { description: "A source of a session's title, name or model could not be read" }
) {
  /** The first line of a source diagnosis. */
  static readonly reasonLine = (text: string): string => O.getOrElse(A.head(Str.split("\n")(Str.trim(text))), () => "")

  /** Name the lookup and retain the diagnosis in one line. */
  static readonly fromError =
    (lookup: string) => (cause: Config.ConfigError | PlatformError.PlatformError | RepoError | S.SchemaError) =>
      LookupFailed.make({ lookup, reason: LookupFailed.reasonLine(cause.message) })
}

export declare namespace LookupFailed {
  /**
   * The encoded form accepted by the `LookupFailed` schema, with `lookup`, `reason`.
   *
   * @see {@link LookupFailed} for the schema that checks fields such as `_tag` and `lookup`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LookupFailed"
    readonly lookup: string
    readonly reason: string
  }
}

/**
 * A T3 thread, as far as provenance reads it
 *
 * **Details**
 *
 * A T3 thread as `t3 thread show <id> --json --messages 0` prints it: its id, title, parent and model.
 *
 * @see {@link T3Thread.Encoded} for fields such as `threadId` and `title`
 * @category models
 */
export class T3Thread extends S.Opaque<T3Thread, { readonly brand: unique symbol }>()(
  S.Struct({
    threadId: S.String.pipe(S.annotateKey({ description: "The thread's id" })),
    title: jsonOption(S.String)({ description: "The thread's title" }),
    parentThreadId: jsonOption(S.String)({ description: "The thread that spawned it, for a sub-agent's thread" }),
    model: jsonOption(S.String)({ description: "The thread's model" })
  }).pipe($I.annotate("T3Thread", { description: "A T3 thread, as far as provenance reads it" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(T3Thread)
  static readonly encodeOption = S.encodeOption(T3Thread)
}

export declare namespace T3Thread {
  /**
   * The encoded form accepted by the `T3Thread` schema.
   *
   * @see {@link T3Thread} for the schema that checks fields such as `threadId` and `title`
   * @category models
   */
  export interface Encoded {
    readonly threadId: string
    readonly title?: string | null
    readonly parentThreadId?: string | null
    readonly model?: string | null
  }
}

/**
 * The answer of `t3 thread show --json`
 *
 * **Details**
 *
 * The answer is an envelope whose single `thread` key holds the `T3Thread`. `FromJson` decodes it from the JSON text.
 *
 * @see {@link T3ThreadShow.Encoded} for the `thread` field
 * @see {@link T3Thread} for the thread returned in the response
 * @category models
 */
export class T3ThreadShow extends S.Opaque<T3ThreadShow, { readonly brand: unique symbol }>()(
  // The key is not annotated: `annotateKey` on an `S.Opaque` class rebuilds it as its plain struct, losing the class.
  S.Struct({ thread: T3Thread }).pipe(
    $I.annotate("T3ThreadShow", { description: "The answer of `t3 thread show --json`" })
  )
) {
  static readonly FromJson = S.fromJsonString(T3ThreadShow).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace T3ThreadShow {
  /**
   * The encoded form accepted by the `T3ThreadShow` schema, with `thread`.
   *
   * @see {@link T3ThreadShow} for the schema that checks the `thread` field
   * @category models
   */
  export interface Encoded {
    readonly thread: T3Thread.Encoded
  }
}

/**
 * A live Claude Code session's index file
 *
 * **Details**
 *
 * A live Claude Code session's index file, `~/.claude/sessions/<pid>.json`.
 *
 * @see {@link ClaudeIndex.Encoded} for fields such as `sessionId` and `name`
 * @category models
 */
export class ClaudeIndex extends S.Opaque<ClaudeIndex, { readonly brand: unique symbol }>()(
  S.Struct({
    sessionId: S.String.pipe(S.annotateKey({ description: "The session the process runs" })),
    name: jsonOption(S.String)({ description: "The session's name" }),
    entrypoint: jsonOption(S.String)({ description: "How the session was started" })
  }).pipe($I.annotate("ClaudeIndex", { description: "A live Claude Code session's index file" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(ClaudeIndex)
  static readonly FromJson = S.fromJsonString(ClaudeIndex).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace ClaudeIndex {
  /**
   * The encoded form accepted by the `ClaudeIndex` schema, with `sessionId`, `name`, `entrypoint`.
   *
   * @see {@link ClaudeIndex} for the schema that checks fields such as `sessionId` and `name`
   * @category models
   */
  export interface Encoded {
    readonly sessionId: string
    readonly name?: string | null
    readonly entrypoint?: string | null
  }
}

/**
 * A Claude Code session's title sidecar
 *
 * **Details**
 *
 * A Claude Code session's title sidecar, `~/.claude/projects/<slug>/<session>/custom-title.json`.
 *
 * @see {@link ClaudeCustomTitle.Encoded} for the `customTitle` field
 * @category models
 */
export class ClaudeCustomTitle extends S.Opaque<ClaudeCustomTitle, { readonly brand: unique symbol }>()(
  S.Struct({ customTitle: S.String.pipe(S.annotateKey({ description: "The title the session was given" })) }).pipe(
    $I.annotate("ClaudeCustomTitle", { description: "A Claude Code session's title sidecar" })
  )
) {
  static readonly FromJson = S.fromJsonString(ClaudeCustomTitle).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace ClaudeCustomTitle {
  /**
   * The encoded form accepted by the `ClaudeCustomTitle` schema, with `customTitle`.
   *
   * @see {@link ClaudeCustomTitle} for the schema that checks the `customTitle` field
   * @category models
   */
  export interface Encoded {
    readonly customTitle: string
  }
}

/**
 * A transcript line's kind and model
 *
 * **Details**
 *
 * One line of a Claude Code transcript, as far as its model is read.
 *
 * @see {@link ClaudeTranscriptLine.Encoded} for the `type` and `message` fields
 * @category models
 */
export class ClaudeTranscriptLine extends S.Opaque<ClaudeTranscriptLine, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String.pipe(S.annotateKey({ description: "The kind of line: assistant, user, …" })),
    message: jsonOption(
      S.Struct({
        model: jsonOption(S.String)({ description: "The model that wrote the message" })
      })
    )({ description: "The message" })
  }).pipe($I.annotate("ClaudeTranscriptLine", { description: "A transcript line's kind and model" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(ClaudeTranscriptLine)
  static readonly FromJson = S.fromJsonString(ClaudeTranscriptLine).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec)
    }))
  )
}

export declare namespace ClaudeTranscriptLine {
  /**
   * The encoded form accepted by the `ClaudeTranscriptLine` schema, with `type`, `message`, `model`.
   *
   * @see {@link ClaudeTranscriptLine} for the schema that checks the `type` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly type: string
    readonly message?: { readonly model?: string | null } | null
  }
}

/**
 * A Codex thread's row, without its prompt
 *
 * **Details**
 *
 * A Codex thread at the root of its spawn chain, as `sqlite3 -json` prints the row: its id, name, model and source.
 * Its `title` and `first_user_message` columns hold the raw prompt; they are not selected, and not read if present.
 *
 * @see {@link CodexThreadRow.Encoded} for fields such as `id` and `name`
 * @category models
 */
export class CodexThreadRow extends S.Opaque<CodexThreadRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The thread's id" })),
    name: jsonOption(S.String)({ description: "The name a person gave it" }),
    model: jsonOption(S.String)({ description: "Its model" }),
    source: jsonOption(S.String)({ description: "How it was started: cli, exec, vscode…" })
  }).pipe($I.annotate("CodexThreadRow", { description: "A Codex thread's row, without its prompt" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(CodexThreadRow)

  static readonly Collection = jsonCollection(CodexThreadRow)
}

export declare namespace CodexThreadRow {
  /**
   * The encoded form accepted by the `CodexThreadRow` schema.
   *
   * @see {@link CodexThreadRow} for the schema that checks fields such as `id` and `name`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly name?: string | null
    readonly model?: string | null
    readonly source?: string | null
  }
}

/**
 * A line of Codex's session index
 *
 * **Details**
 *
 * One line of `~/.codex/session_index.jsonl`.
 *
 * @see {@link CodexIndexLine.Encoded} for the `id` and `thread_name` fields
 * @category models
 */
export class CodexIndexLine extends S.Opaque<CodexIndexLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The thread's id" })),
    thread_name: jsonOption(S.String)({ description: "The thread's name" })
  }).pipe($I.annotate("CodexIndexLine", { description: "A line of Codex's session index" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(CodexIndexLine)
  static readonly FromJson = S.fromJsonString(CodexIndexLine).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec)
    }))
  )
}

export declare namespace CodexIndexLine {
  /**
   * The encoded form accepted by the `CodexIndexLine` schema, with `id`, `thread_name`.
   *
   * @see {@link CodexIndexLine} for the schema that checks the `id` and `thread_name` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly thread_name?: string | null
  }
}

/**
 * A pull request, as far as provenance reads it
 *
 * **Details**
 *
 * A pull request as `gh pr list` and `gh pr view` print it with `--json number,url,body,baseRefName,headRefName`.
 *
 * @see {@link PullRequest.Encoded} for fields such as `number` and `url`
 * @category models
 */
export class PullRequest extends S.Opaque<PullRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber.pipe(S.annotateKey({ description: "Its number" })),
    url: S.URLFromString.pipe(S.annotateKey({ description: "Its address" })),
    body: S.String.pipe(S.annotateKey({ description: "Its body as it stands" })),
    baseRefName: S.String.pipe(S.annotateKey({ description: "The branch it merges into" })),
    headRefName: S.String.pipe(S.annotateKey({ description: "Its branch" }))
  }).pipe($I.annotate("PullRequest", { description: "A pull request, as far as provenance reads it" }))
) {
  static readonly FromJson = S.fromJsonString(PullRequest).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )

  static readonly Collection = jsonCollection(PullRequest)
}

export declare namespace PullRequest {
  /**
   * The encoded form accepted by the `PullRequest` schema.
   *
   * @see {@link PullRequest} for the schema that checks fields such as `number` and `url`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly url: string
    readonly body: string
    readonly baseRefName: string
    readonly headRefName: string
  }
}

/**
 * An open pull request, as far as goals done reads it
 *
 * **Details**
 *
 * As `gh pr list --state open` prints it with `--json number,title,url,body,headRefName`: what `goals done` reads to
 * tell a goal's pull requests from the others.
 *
 * @see {@link OpenPullRequest.Encoded} for fields such as `number` and `title`
 * @category models
 */
export class OpenPullRequest extends S.Opaque<OpenPullRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber.pipe(S.annotateKey({ description: "Its number" })),
    title: S.String.pipe(S.annotateKey({ description: "Its title" })),
    url: S.URLFromString.pipe(S.annotateKey({ description: "Its address" })),
    body: S.String.pipe(S.annotateKey({ description: "Its body as it stands" })),
    headRefName: S.String.pipe(S.annotateKey({ description: "Its branch" }))
  }).pipe($I.annotate("OpenPullRequest", { description: "An open pull request, as far as goals done reads it" }))
) {
  static readonly Collection = jsonCollection(OpenPullRequest)
}

export declare namespace OpenPullRequest {
  /**
   * An open pull request, as far as goals done reads it
   *
   * @see {@link OpenPullRequest} for the schema that checks fields such as `number` and `title`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly url: string
    readonly body: string
    readonly headRefName: string
  }
}
