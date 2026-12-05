/**
 * Where a session's title, name and model are read from: the T3 CLI, Claude Code's files under `~/.claude`, Codex's
 * state under `~/.codex`, and the clone's git config. Every outside tool detection uses goes through this one
 * service, so a test stands in for all of them.
 *
 * **Details**
 *
 * Must not break: nothing here prints, and nothing read here is a Codex thread's `title` or `first_user_message`
 * (its raw prompt): the query selects `id`, `name`, `model` and `source` only. A file that is not there is no
 * answer, not a failure; a tool that fails or answers what does not decode is a `LookupFailed`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { SessionKey } from "./Provenance.schema.ts"
import type { T3Thread } from "./Sources.schema.ts"
import {
  ClaudeCustomTitle,
  ClaudeIndex,
  ClaudeTranscriptLine,
  CodexIndexLine,
  CodexThreadRow,
  LookupFailed,
  T3ThreadShow
} from "./Sources.schema.ts"

/** How much of a transcript's end is read for its last model: a transcript can be hundreds of megabytes. */
const TRANSCRIPT_TAIL = 1024 * 1024

/** Which thread to show, through which T3 CLI. */
class T3Lookup extends S.Opaque<T3Lookup, { readonly brand: unique symbol }>()(
  S.Struct({
    cli: S.String.pipe(S.annotateKey({ description: "The T3 CLI from T3CODE_CLI_PATH" })),
    threadId: S.String.pipe(S.annotateKey({ description: "The thread identifier to read" }))
  }).pipe($I.annotate("T3Lookup", { description: "A request to read a T3 thread" }))
) {}

/**
 * A request to read a T3 thread
 *
 * @category models
 */
export type { T3Lookup }

/**
 * Build a request with the CLI and thread identifier used by the parent walk.
 *
 * @category constructors
 */
export const t3Lookup = (input: { readonly cli: string; readonly threadId: string }): T3Lookup => T3Lookup.make(input)

/**
 * The outside tools a session's facts come from.
 *
 * @category services
 */
export interface SessionSourcesShape {
  /** One T3 thread, through `t3 thread show <id> --json --messages 0`. */
  readonly t3Thread: (lookup: T3Lookup) => Effect.Effect<T3Thread, LookupFailed>
  /** The live index file of the Claude Code process `pid`, when there is one. */
  readonly claudeIndex: (pid: number) => Effect.Effect<O.Option<ClaudeIndex>, LookupFailed>
  /** A Claude Code session's title sidecar, under any project folder. */
  readonly claudeTitle: (sessionId: string) => Effect.Effect<O.Option<string>, LookupFailed>
  /** The model of a Claude Code session's last assistant message, read from its transcript's end. */
  readonly claudeModel: (sessionId: string) => Effect.Effect<O.Option<string>, LookupFailed>
  /** The Codex thread at the root of `threadId`'s spawn chain, from `~/.codex/state_5.sqlite`. */
  readonly codexRoot: (threadId: string) => Effect.Effect<O.Option<CodexThreadRow>, LookupFailed>
  /** A Codex thread's name in `~/.codex/session_index.jsonl`, its last line for the thread. */
  readonly codexIndexName: (threadId: string) => Effect.Effect<O.Option<string>, LookupFailed>
  /** `git config beep.provenance.titles`, when it is set. */
  readonly titlesSetting: Effect.Effect<O.Option<string>, LookupFailed>
}

/**
 * The outside tools a session's facts come from.
 *
 * @category services
 */
export class SessionSources extends Context.Service<SessionSources, SessionSourcesShape>()($I.id("SessionSources")) {}

/** The first line a tool said, for a sentence. */
const firstLine = (text: string): string =>
  O.match(A.head(Str.split("\n")(Str.trim(text))), { onNone: () => "", onSome: (line) => line })

/**
 * The query for a Codex thread's root: walk `thread_spawn_edges` up from `threadId` and take the farthest thread that
 * has a row. It selects `id`, `name`, `model` and `source`, never `title` or `first_user_message`. `threadId` is a
 * `SessionKey` (letters, digits, `-` and `_`), so it cannot close the quoted literal.
 *
 * @category converting
 */
export const codexRootQuery = (threadId: SessionKey): string =>
  A.join(
    [
      "WITH RECURSIVE up(id, depth) AS (",
      `  SELECT '${threadId}', 0`,
      "  UNION ALL SELECT e.parent_thread_id, up.depth + 1 FROM thread_spawn_edges e",
      "  JOIN up ON e.child_thread_id = up.id WHERE up.depth < 16",
      ")",
      "SELECT t.id AS id, t.name AS name, t.model AS model, t.source AS source",
      "FROM up JOIN threads t ON t.id = up.id ORDER BY up.depth DESC LIMIT 1;"
    ],
    "\n"
  )

/**
 * The kind of a transcript line, as Claude Code writes it. The line's word is read as any string and asked with this
 * kit, so a kind Claude Code adds later is passed over instead of refusing the line.
 */
// literal-case: Claude Code's transcript line types
const TranscriptLineType = LiteralKit(["assistant", "user"])

/** The last assistant message's model among a transcript's lines, read from the end. */
const lastModel = (text: string): O.Option<string> =>
  A.findFirst(A.reverse(Str.split("\n")(text)), (line) =>
    Str.includes('"assistant"')(line)
      ? O.flatMap(S.decodeOption(S.fromJsonString(ClaudeTranscriptLine))(line), (record) =>
          TranscriptLineType.is.assistant(record.type)
            ? O.flatMap(record.message, (message) => message.model)
            : O.none()
        )
      : O.none()
  )

/**
 * The real sources: the T3 CLI and `sqlite3` started from the repository's root, files read under `$HOME`.
 *
 * @category layers
 */
export const SessionSourcesLive: Layer.Layer<SessionSources, never, Repo | FileSystem.FileSystem | Path.Path> =
  Layer.effect(
    SessionSources,
    Effect.gen(function* () {
      const repo = yield* Repo
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      const failed = (lookup: string) => (cause: { readonly message: string }) =>
        LookupFailed.make({ lookup, reason: firstLine(cause.message) })
      const home = Config.String("HOME").pipe(Effect.mapError(failed("HOME")))
      const readText: {
        (file: string): (lookup: string) => Effect.Effect<string, LookupFailed>
        (lookup: string, file: string): Effect.Effect<string, LookupFailed>
      } = dual(2, (lookup: string, file: string) => fs.readFileString(file).pipe(Effect.mapError(failed(lookup))))
      // An absent file is false (FileSystem.exists says so for NotFound); any other failure is the lookup's, said.
      const exists: {
        (file: string): (lookup: string) => Effect.Effect<boolean, LookupFailed>
        (lookup: string, file: string): Effect.Effect<boolean, LookupFailed>
      } = dual(2, (lookup: string, file: string) => fs.exists(file).pipe(Effect.mapError(failed(lookup))))

      /** The first project folder holding `name`, under `~/.claude/projects`. */
      const inAnyProject = Effect.fn("SessionSources.inAnyProject")(function* (
        name: string
      ): Effect.fn.Return<O.Option<string>, LookupFailed> {
        const root = yield* home
        const projects = path.join(root, ".claude", "projects")
        if (!(yield* exists("~/.claude/projects", projects))) return O.none()
        const slugs = yield* fs.readDirectory(projects).pipe(Effect.mapError(failed("~/.claude/projects")))
        const candidates = A.map(slugs, (slug) => path.join(projects, slug, name))
        const found = yield* Effect.filter(candidates, (file: string) => exists("~/.claude/projects", file), {
          concurrency: 8
        })
        return A.head(found)
      })

      const t3Thread: SessionSourcesShape["t3Thread"] = Effect.fn("SessionSources.t3Thread")(function* (
        lookup: T3Lookup
      ): Effect.fn.Return<T3Thread, LookupFailed> {
        const answer = yield* repo
          .run(lookup.cli, ["thread", "show", lookup.threadId, "--json", "--messages", "0"], { stdin: "" })
          .pipe(Effect.mapError(failed("t3 thread show")))
        if (answer.code !== 0) {
          return yield* LookupFailed.make({
            lookup: "t3 thread show",
            reason: `exit ${answer.code}${Str.isEmpty(Str.trim(answer.stderr)) ? "" : `: ${firstLine(answer.stderr)}`}`
          })
        }
        const shown = yield* S.decodeEffect(S.fromJsonString(T3ThreadShow))(answer.stdout).pipe(
          Effect.mapError(failed("t3 thread show"))
        )
        return shown.thread
      })

      const claudeIndex: SessionSourcesShape["claudeIndex"] = Effect.fn("SessionSources.claudeIndex")(function* (
        pid: number
      ): Effect.fn.Return<O.Option<ClaudeIndex>, LookupFailed> {
        const root = yield* home
        const file = path.join(root, ".claude", "sessions", `${pid}.json`)
        if (!(yield* exists("~/.claude/sessions", file))) return O.none()
        const text = yield* readText("~/.claude/sessions", file)
        const index = yield* S.decodeEffect(S.fromJsonString(ClaudeIndex))(text).pipe(
          Effect.mapError(failed("~/.claude/sessions"))
        )
        return O.some(index)
      })

      const claudeTitle: SessionSourcesShape["claudeTitle"] = Effect.fn("SessionSources.claudeTitle")(function* (
        sessionId: string
      ): Effect.fn.Return<O.Option<string>, LookupFailed> {
        const file = yield* inAnyProject(path.join(sessionId, "custom-title.json"))
        if (O.isNone(file)) return O.none()
        const text = yield* readText("custom-title.json", file.value)
        const sidecar = yield* S.decodeEffect(S.fromJsonString(ClaudeCustomTitle))(text).pipe(
          Effect.mapError(failed("custom-title.json"))
        )
        return O.some(sidecar.customTitle)
      })

      const claudeModel: SessionSourcesShape["claudeModel"] = Effect.fn("SessionSources.claudeModel")(function* (
        sessionId: string
      ): Effect.fn.Return<O.Option<string>, LookupFailed> {
        const file = yield* inAnyProject(`${sessionId}.jsonl`)
        if (O.isNone(file)) return O.none()
        const info = yield* fs.stat(file.value).pipe(Effect.mapError(failed("the Claude transcript")))
        const size = Number(info.size)
        const tail = yield* fs
          .stream(file.value, { offset: size > TRANSCRIPT_TAIL ? size - TRANSCRIPT_TAIL : 0 })
          .pipe(Stream.decodeText, Stream.mkString, Effect.mapError(failed("the Claude transcript")))
        return lastModel(tail)
      })

      const codexRoot: SessionSourcesShape["codexRoot"] = Effect.fn("SessionSources.codexRoot")(function* (
        threadId: string
      ): Effect.fn.Return<O.Option<CodexThreadRow>, LookupFailed> {
        const root = yield* home
        const database = path.join(root, ".codex", "state_5.sqlite")
        if (!(yield* exists("~/.codex/state_5.sqlite", database))) return O.none()
        const key = yield* S.decodeEffect(SessionKey)(threadId).pipe(Effect.mapError(failed("CODEX_THREAD_ID")))
        const answer = yield* repo
          .run("sqlite3", ["-readonly", "-json", database, codexRootQuery(key)], { stdin: "" })
          .pipe(Effect.mapError(failed("sqlite3")))
        if (answer.code !== 0) {
          return yield* LookupFailed.make({
            lookup: "sqlite3",
            reason: `exit ${answer.code}: ${firstLine(answer.stderr)}`
          })
        }
        if (Str.isEmpty(Str.trim(answer.stdout))) return O.none()
        const rows = yield* S.decodeEffect(CodexThreadRow.pipe(S.Array, S.fromJsonString))(answer.stdout).pipe(
          Effect.mapError(failed("sqlite3"))
        )
        return A.head(rows)
      })

      const codexIndexName: SessionSourcesShape["codexIndexName"] = Effect.fn("SessionSources.codexIndexName")(
        function* (threadId: string): Effect.fn.Return<O.Option<string>, LookupFailed> {
          const root = yield* home
          const file = path.join(root, ".codex", "session_index.jsonl")
          if (!(yield* exists("~/.codex/session_index.jsonl", file))) return O.none()
          const text = yield* readText("~/.codex/session_index.jsonl", file)
          return A.findFirst(A.reverse(Str.split("\n")(text)), (line) =>
            Str.includes(threadId)(line)
              ? O.flatMap(S.decodeOption(S.fromJsonString(CodexIndexLine))(line), (entry) =>
                  entry.id === threadId ? entry.thread_name : O.none()
                )
              : O.none()
          )
        }
      )

      // git config exits 1, saying nothing, when the key is not set: that is no setting. Any other answer that is not 0
      // (a config file git cannot read, a checkout git does not see) is a lookup that failed, and is said.
      const titlesSetting: SessionSourcesShape["titlesSetting"] = Effect.gen(function* (): Effect.fn.Return<
        O.Option<string>,
        LookupFailed
      > {
        const answer = yield* repo
          .run("git", ["config", "--get", "beep.provenance.titles"], { stdin: "" })
          .pipe(Effect.mapError(failed("git config beep.provenance.titles")))
        if (answer.code === 0) return yield* Effect.asSome(readLine(answer.stdout))
        if (answer.code === 1 && Str.isEmpty(Str.trim(answer.stderr))) return O.none()
        return yield* LookupFailed.make({
          lookup: "git config beep.provenance.titles",
          reason: `exit ${answer.code}${Str.isEmpty(Str.trim(answer.stderr)) ? "" : `: ${firstLine(answer.stderr)}`}`
        })
      }).pipe(Effect.withSpan("SessionSources.titlesSetting"))

      return SessionSources.of({
        t3Thread,
        claudeIndex,
        claudeTitle,
        claudeModel,
        codexRoot,
        codexIndexName,
        titlesSetting
      })
    })
  )
