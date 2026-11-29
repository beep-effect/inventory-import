/**
 * What the outside tools answer, as far as provenance reads them: T3's `thread show`, Claude Code's session files,
 * Codex's state database and index, and `gh`'s pull requests. Each schema names only the fields read; a field it
 * does not name is dropped as it is decoded, so a Codex thread's `title` and `first_user_message` (the raw prompt)
 * cannot reach a footer.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"
import * as S from "effect/Schema"
import { PrNumber } from "./Provenance.schema.ts"

const $I = $RepoCliId.create("commands/Pr/Sources.schema")

/**
 * A lookup of one source failed: which, and what it said. Detection says it and goes on.
 *
 * @category errors
 */
export class LookupFailed extends S.TaggedError<LookupFailed, { readonly brand: unique symbol }>($I`LookupFailed`)(
  "LookupFailed",
  {
    lookup: S.String.pipe(S.annotateKey({ description: "The lookup, as a person reads it: `t3 thread show`" })),
    reason: S.String.pipe(S.annotateKey({ description: "What failed, in one line" }))
  },
  $I.annote("LookupFailed", { description: "A source of a session's title, name or model could not be read" })
) {}

/**
 * `LookupFailed` as it is written.
 *
 * @category models
 */
export declare namespace LookupFailed {
  export interface Encoded {
    readonly _tag: "LookupFailed"
    readonly lookup: string
    readonly reason: string
  }
}

/**
 * A T3 thread as `t3 thread show <id> --json --messages 0` prints it: its id, title, parent and model.
 *
 * @category schemas
 */
export class T3Thread extends S.Opaque<T3Thread, { readonly brand: unique symbol }>()(
  S.Struct({
    threadId: S.String.pipe(S.annotateKey({ description: "The thread's id" })),
    title: S.String.pipe(S.annotateKey({ description: "The thread's title" }), S.OptionFromOptionalNullOr),
    parentThreadId: S.String.pipe(
      S.annotateKey({ description: "The thread that spawned it, for a sub-agent's thread" }),
      S.OptionFromOptionalNullOr
    ),
    model: S.String.pipe(S.annotateKey({ description: "The thread's model" }), S.OptionFromOptionalNullOr)
  }).pipe($I.annoteSchema("T3Thread", { description: "A T3 thread, as far as provenance reads it" }))
) {}

/**
 * `T3Thread` as it is written.
 *
 * @category models
 */
export declare namespace T3Thread {
  export interface Encoded {
    readonly threadId: string
    readonly title?: string | null | undefined
    readonly parentThreadId?: string | null | undefined
    readonly model?: string | null | undefined
  }
}

/**
 * What `t3 thread show --json` prints.
 *
 * @category schemas
 */
export class T3ThreadShow extends S.Opaque<T3ThreadShow, { readonly brand: unique symbol }>()(
  // The key is not annotated: `annotateKey` on an `S.Opaque` class rebuilds it as its plain struct, losing the class.
  S.Struct({ thread: T3Thread }).pipe(
    $I.annoteSchema("T3ThreadShow", { description: "The answer of `t3 thread show --json`" })
  )
) {
  /** The JSON text read from this session source. */
  static readonly json = S.fromJsonString(T3ThreadShow)
}

/**
 * `T3ThreadShow` as it is written.
 *
 * @category models
 */
export declare namespace T3ThreadShow {
  export interface Encoded {
    readonly thread: T3Thread.Encoded
  }
}

/**
 * A live Claude Code session's index file, `~/.claude/sessions/<pid>.json`.
 *
 * @category schemas
 */
export class ClaudeIndex extends S.Opaque<ClaudeIndex, { readonly brand: unique symbol }>()(
  S.Struct({
    sessionId: S.String.pipe(S.annotateKey({ description: "The session the process runs" })),
    name: S.String.pipe(S.annotateKey({ description: "The session's name" }), S.OptionFromOptionalNullOr),
    entrypoint: S.String.pipe(S.annotateKey({ description: "How the session was started" }), S.OptionFromOptionalNullOr)
  }).pipe($I.annoteSchema("ClaudeIndex", { description: "A live Claude Code session's index file" }))
) {
  /** The JSON text read from this session source. */
  static readonly json = S.fromJsonString(ClaudeIndex)
}

/**
 * `ClaudeIndex` as it is written.
 *
 * @category models
 */
export declare namespace ClaudeIndex {
  export interface Encoded {
    readonly sessionId: string
    readonly name?: string | null | undefined
    readonly entrypoint?: string | null | undefined
  }
}

/**
 * A Claude Code session's title sidecar, `~/.claude/projects/<slug>/<session>/custom-title.json`.
 *
 * @category schemas
 */
export class ClaudeCustomTitle extends S.Opaque<ClaudeCustomTitle, { readonly brand: unique symbol }>()(
  S.Struct({ customTitle: S.String.pipe(S.annotateKey({ description: "The title the session was given" })) }).pipe(
    $I.annoteSchema("ClaudeCustomTitle", { description: "A Claude Code session's title sidecar" })
  )
) {
  /** The JSON text read from this session source. */
  static readonly json = S.fromJsonString(ClaudeCustomTitle)
}

/**
 * `ClaudeCustomTitle` as it is written.
 *
 * @category models
 */
export declare namespace ClaudeCustomTitle {
  export interface Encoded {
    readonly customTitle: string
  }
}

/**
 * One line of a Claude Code transcript, as far as its model is read.
 *
 * @category schemas
 */
export class ClaudeTranscriptLine extends S.Opaque<ClaudeTranscriptLine, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String.pipe(S.annotateKey({ description: "The kind of line: assistant, user, …" })),
    message: S.Struct({
      model: S.String.pipe(
        S.annotateKey({ description: "The model that wrote the message" }),
        S.OptionFromOptionalNullOr
      )
    }).pipe(S.annotateKey({ description: "The message" }), S.OptionFromOptionalNullOr)
  }).pipe($I.annoteSchema("ClaudeTranscriptLine", { description: "A transcript line's kind and model" }))
) {
  /** The JSON text read from this session source. */
  static readonly json = S.fromJsonString(ClaudeTranscriptLine)
}

/**
 * `ClaudeTranscriptLine` as it is written.
 *
 * @category models
 */
export declare namespace ClaudeTranscriptLine {
  export interface Encoded {
    readonly type: string
    readonly message?: { readonly model?: string | null | undefined } | null | undefined
  }
}

/**
 * A Codex thread at the root of its spawn chain, as `sqlite3 -json` prints the row: its id, name, model and source.
 * Its `title` and `first_user_message` columns hold the raw prompt; they are not selected, and not read if present.
 *
 * @category schemas
 */
export class CodexThreadRow extends S.Opaque<CodexThreadRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The thread's id" })),
    name: S.String.pipe(S.annotateKey({ description: "The name a person gave it" }), S.OptionFromOptionalNullOr),
    model: S.String.pipe(S.annotateKey({ description: "Its model" }), S.OptionFromOptionalNullOr),
    source: S.String.pipe(
      S.annotateKey({ description: "How it was started: cli, exec, vscode…" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe($I.annoteSchema("CodexThreadRow", { description: "A Codex thread's row, without its prompt" }))
) {
  /** The JSON text read from this session source. */
  static readonly json = CodexThreadRow.pipe(S.Array, S.fromJsonString)
}

/**
 * `CodexThreadRow` as it is written.
 *
 * @category models
 */
export declare namespace CodexThreadRow {
  export interface Encoded {
    readonly id: string
    readonly name?: string | null | undefined
    readonly model?: string | null | undefined
    readonly source?: string | null | undefined
  }
}

/**
 * One line of `~/.codex/session_index.jsonl`.
 *
 * @category schemas
 */
export class CodexIndexLine extends S.Opaque<CodexIndexLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The thread's id" })),
    thread_name: S.String.pipe(S.annotateKey({ description: "The thread's name" }), S.OptionFromOptionalNullOr)
  }).pipe($I.annoteSchema("CodexIndexLine", { description: "A line of Codex's session index" }))
) {
  /** The JSON text read from this session source. */
  static readonly json = S.fromJsonString(CodexIndexLine)
}

/**
 * `CodexIndexLine` as it is written.
 *
 * @category models
 */
export declare namespace CodexIndexLine {
  export interface Encoded {
    readonly id: string
    readonly thread_name?: string | null | undefined
  }
}

/**
 * A pull request as `gh pr list` and `gh pr view` print it with `--json number,url,body,baseRefName,headRefName`.
 *
 * @category schemas
 */
export class PullRequest extends S.Opaque<PullRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber.pipe(S.annotateKey({ description: "Its number" })),
    url: S.URLFromString.pipe(S.annotateKey({ description: "Its address" })),
    body: S.String.pipe(S.annotateKey({ description: "Its body as it stands" })),
    baseRefName: S.String.pipe(S.annotateKey({ description: "The branch it merges into" })),
    headRefName: S.String.pipe(S.annotateKey({ description: "Its branch" }))
  }).pipe($I.annoteSchema("PullRequest", { description: "A pull request, as far as provenance reads it" }))
) {}

/**
 * `PullRequest` as it is written.
 *
 * @category models
 */
export declare namespace PullRequest {
  export interface Encoded {
    readonly number: number
    readonly url: string
    readonly body: string
    readonly baseRefName: string
    readonly headRefName: string
  }
}
