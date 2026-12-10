/**
 * The files one edit payload names, rewritten as the Claude payload `hook edit` already reads.
 *
 * **Details**
 *
 * Claude and Junie's Edit and Write send `tool_input.file_path`. Codex sends the patch in
 * `tool_input.command`. Junie's `apply_patch` sends the patch as `tool_input.patch` or as `tool_input` itself.
 * Grok's terminal sends `toolInput`. Cursor and the Agents Window send `file_path` at the top. A patch contributes
 * `*** Update File` and `*** Add File` and skips a delete, because that file is already gone. A payload that names
 * nothing is returned unchanged, so the hook stays silent as it does today.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

/** The capture at `at`, when the match has one. */
const groupAt = (input: { readonly matched: RegExpMatchArray; readonly at: number }): O.Option<string> => {
  const value = input.matched[input.at]
  return value === undefined ? O.none() : O.some(value)
}

/** Paths named by `*** Update File` and `*** Add File`, trimmed, empty lines dropped, each path once. */
const patchPaths = (command: string): ReadonlyArray<string> => {
  const patchFile = /^\*\*\* (?:Update|Add) File:[ \t]*(.*)$/gm
  return A.dedupe(
    A.flatMap(A.fromIterable(Str.matchAll(patchFile)(command)), (matched) =>
      O.match(groupAt({ matched, at: 1 }), {
        onNone: () => [],
        onSome: (path) => {
          const trimmed = Str.trim(path)
          return Str.isEmpty(trimmed) ? [] : [trimmed]
        }
      })
    )
  )
}

/** One decoded string, as a path list. */
const onePath = (decoded: O.Option<string>): ReadonlyArray<string> =>
  O.match(decoded, {
    onNone: () => [],
    onSome: (path) => {
      const trimmed = Str.trim(path)
      return Str.isEmpty(trimmed) ? [] : [trimmed]
    }
  })

/** The first list that names a file. */
const firstNonEmpty = (groups: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<string> =>
  pipe(
    A.findFirst(groups, A.isReadonlyArrayNonEmpty),
    O.getOrElse(() => [])
  )

/** `tool_input.file_path`, as Claude and Junie send an Edit or a Write. */
const claudePaths = (value: unknown): ReadonlyArray<string> =>
  onePath(
    O.map(
      S.decodeUnknownOption(S.Struct({ tool_input: S.Struct({ file_path: S.String }) }))(value),
      (decoded) => decoded.tool_input.file_path
    )
  )

/** Paths in `tool_input.command`, as Codex sends a patch. */
const commandPaths = (value: unknown): ReadonlyArray<string> =>
  O.match(S.decodeUnknownOption(S.Struct({ tool_input: S.Struct({ command: S.String }) }))(value), {
    onNone: () => [],
    onSome: (decoded) => patchPaths(decoded.tool_input.command)
  })

/** Paths in `tool_input.patch`, as Junie sends `apply_patch`. */
const patchFieldPaths = (value: unknown): ReadonlyArray<string> =>
  O.match(S.decodeUnknownOption(S.Struct({ tool_input: S.Struct({ patch: S.String }) }))(value), {
    onNone: () => [],
    onSome: (decoded) => patchPaths(decoded.tool_input.patch)
  })

/** Paths when `tool_input` itself is the patch text. */
const toolInputTextPaths = (value: unknown): ReadonlyArray<string> =>
  O.match(S.decodeUnknownOption(S.Struct({ tool_input: S.String }))(value), {
    onNone: () => [],
    onSome: (decoded) => patchPaths(decoded.tool_input)
  })

/** Grok's `toolInput` file, under whichever of the three keys the payload uses. */
const grokPaths = (value: unknown): ReadonlyArray<string> =>
  firstNonEmpty([
    onePath(
      O.map(
        S.decodeUnknownOption(S.Struct({ toolInput: S.Struct({ file_path: S.String }) }))(value),
        (decoded) => decoded.toolInput.file_path
      )
    ),
    onePath(
      O.map(
        S.decodeUnknownOption(S.Struct({ toolInput: S.Struct({ filePath: S.String }) }))(value),
        (decoded) => decoded.toolInput.filePath
      )
    ),
    onePath(
      O.map(
        S.decodeUnknownOption(S.Struct({ toolInput: S.Struct({ path: S.String }) }))(value),
        (decoded) => decoded.toolInput.path
      )
    )
  ])

/** Paths in `toolInput.command`. */
const grokCommandPaths = (value: unknown): ReadonlyArray<string> =>
  O.match(S.decodeUnknownOption(S.Struct({ toolInput: S.Struct({ command: S.String }) }))(value), {
    onNone: () => [],
    onSome: (decoded) => patchPaths(decoded.toolInput.command)
  })

/** Paths in `toolInput.patch`. */
const grokPatchPaths = (value: unknown): ReadonlyArray<string> =>
  O.match(S.decodeUnknownOption(S.Struct({ toolInput: S.Struct({ patch: S.String }) }))(value), {
    onNone: () => [],
    onSome: (decoded) => patchPaths(decoded.toolInput.patch)
  })

/** Paths when `toolInput` itself is the patch text. */
const grokTextPaths = (value: unknown): ReadonlyArray<string> =>
  O.match(S.decodeUnknownOption(S.Struct({ toolInput: S.String }))(value), {
    onNone: () => [],
    onSome: (decoded) => patchPaths(decoded.toolInput)
  })

/** Cursor's file, at the top of the payload. */
const cursorPaths = (value: unknown): ReadonlyArray<string> =>
  firstNonEmpty([
    onePath(O.map(S.decodeUnknownOption(S.Struct({ file_path: S.String }))(value), (decoded) => decoded.file_path)),
    onePath(O.map(S.decodeUnknownOption(S.Struct({ filePath: S.String }))(value), (decoded) => decoded.filePath))
  ])

/**
 * The files one payload names, in the order the payload names them, each once.
 *
 * @category converting
 */
const pathsOf = (value: unknown): ReadonlyArray<string> =>
  firstNonEmpty([
    claudePaths(value),
    commandPaths(value),
    patchFieldPaths(value),
    toolInputTextPaths(value),
    grokPaths(value),
    grokCommandPaths(value),
    grokPatchPaths(value),
    grokTextPaths(value),
    cursorPaths(value)
  ])

/** One file, as the Claude payload the rest of the hook reads. */
const claudePayload = (file_path: string): string => JSON.stringify({ tool_input: { file_path } })

/**
 * The Claude payloads one hook payload stands for. One file is one payload. Several files are one payload each, in
 * order, with a repeated path kept once. A payload that names no file is returned as it arrived.
 *
 * @category converting
 */
export const payloadsOf = (payload: string): ReadonlyArray<string> => {
  const parsed = S.decodeUnknownOption(S.UnknownFromJsonString)(payload)
  if (O.isNone(parsed)) return [payload]
  const paths = pathsOf(parsed.value)
  return A.isReadonlyArrayNonEmpty(paths) ? A.map(paths, claudePayload) : [payload]
}
