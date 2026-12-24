/**
 * Claude Code's `PostToolUse` hook on `Edit`, `Write` and `MultiEdit` (the Imports standard, IM-1): after an agent
 * edits a file, the file's own checkout's oxfmt formats that one file, so
 * its imports are in their layers and the rest of it is as `bun run format` leaves it, and the agent's next read is
 * the file `format:check` wants. The one thing not to break: it never refuses and never fails. Formatting is a repair,
 * so a payload it cannot read, a file oxfmt does not format, a checkout without oxfmt or an oxfmt that fails all end
 * with nothing said.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { checkoutOf } from "./Scripts.check.ts"

/**
 * A PostToolUse payload for an edit: its file
 *
 * **Details**
 *
 * What the hook reads of Claude Code's payload: the file an edit wrote.
 *
 * @see {@link FormatHookInput.Encoded} for the `tool_input` field
 * @category models
 */
export class FormatHookInput extends S.Opaque<FormatHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    tool_input: S.Struct({
      file_path: S.String.pipe(S.annotateKey({ description: "The file the edit wrote, absolute" }))
    }).pipe(S.annotateKey({ description: "The arguments of the Edit, Write or MultiEdit call" }))
  }).pipe($I.annotate("FormatHookInput", { description: "A PostToolUse payload for an edit: its file" }))
) {
  static readonly FromJson = S.fromJsonString(FormatHookInput).pipe(
    withStatics((codec) => ({
      decodeUnknownOption: S.decodeUnknownOption(codec)
    }))
  )
}

export declare namespace FormatHookInput {
  /**
   * The encoded form accepted by the `FormatHookInput` schema, with `tool_input`, `file_path`.
   *
   * @see {@link FormatHookInput} for the schema that checks the `tool_input` field
   * @category models
   */
  export interface Encoded {
    readonly tool_input: { readonly file_path: string }
  }
}

/**
 * The files oxfmt formats: code, JSON and CSS. A Markdown file is left as it is written.
 *
 * @category constants
 */
export const formatted = /\.(?:[cm]?[jt]sx?|jsonc?|css)$/

/**
 * Formats the file one payload names, in its own checkout, with that checkout's oxfmt; says whether it ran.
 *
 * @category programs
 */
export const formatHook = Effect.fn("FormatHook.formatHook")(
  function* (stdin: string): Effect.fn.Return<boolean, RepoError, Repo> {
    const payload = FormatHookInput.FromJson.decodeUnknownOption(stdin)
    if (O.isNone(payload)) return false
    const repo = yield* Repo
    const file = repo.resolve(payload.value.tool_input.file_path)
    if (O.isNone(Str.match(formatted)(file)) || !(yield* repo.exists(file))) return false
    const root = yield* checkoutOf(repo.dirname(file))
    if (O.isNone(root)) return false
    const oxfmt = repo.join(root.value, "node_modules", ".bin", "oxfmt")
    if (!(yield* repo.exists(oxfmt))) return false
    const answer = yield* repo.run(oxfmt, ["--no-error-on-unmatched-pattern", file], { cwd: root.value })
    return answer.code === 0
  },
  Effect.catchCause(() => Effect.succeed(false))
)

/**
 * The hook's program: read the payload from standard input and format its file. It prints nothing and always ends
 * with exit 0.
 *
 * @category programs
 */
export const formatHookMain = Effect.fn("FormatHook.formatHookMain")(function* (): Effect.fn.Return<
  void,
  never,
  Repo | Stdio.Stdio
> {
  const stdio = yield* Stdio.Stdio
  const stdin = yield* stdio.stdin.pipe(
    Stream.decodeText(),
    Stream.mkString,
    Effect.orElseSucceed(() => "")
  )
  yield* formatHook(stdin)
})
