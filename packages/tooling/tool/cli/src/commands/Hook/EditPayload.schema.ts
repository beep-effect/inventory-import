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

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

/** Paths named by `*** Update File` and `*** Add File`, trimmed, empty lines dropped, each path once. */
const patchPaths = (command: string): ReadonlyArray<string> => {
  const patchFile = /^\*\*\* (?:Update|Add) File:[ \t]*(.*)$/gm
  return A.dedupe(
    A.flatMap(A.fromIterable(Str.matchAll(patchFile)(command)), (matched) => {
      const value = matched[1]
      if (value === undefined) return []
      const trimmed = Str.trim(value)
      return Str.isEmpty(trimmed) ? [] : [trimmed]
    })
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

/**
 * One string field of a payload, as paths. `patch` reads a Codex or Junie patch; otherwise the field is one path.
 */
const readField = <D extends S.ConstraintDecoder<unknown>>(input: {
  readonly schema: D
  readonly read: (decoded: D["Type"]) => string
  readonly value: unknown
  readonly patch: boolean
}): ReadonlyArray<string> => {
  const decoded = S.decodeUnknownOption(input.schema)(input.value)
  return input.patch
    ? O.match(decoded, { onNone: () => [], onSome: (one) => patchPaths(input.read(one)) })
    : onePath(decoded.pipe(O.map(input.read)))
}

/**
 * The files one payload names, in the order the payload names them, each once.
 *
 * @category converting
 */
const pathsOf = (value: unknown): ReadonlyArray<string> =>
  firstNonEmpty([
    readField({
      schema: S.Struct({ tool_input: S.Struct({ file_path: S.String }) }),
      read: (decoded) => decoded.tool_input.file_path,
      value,
      patch: false
    }),
    readField({
      schema: S.Struct({ tool_input: S.Struct({ command: S.String }) }),
      read: (decoded) => decoded.tool_input.command,
      value,
      patch: true
    }),
    readField({
      schema: S.Struct({ tool_input: S.Struct({ patch: S.String }) }),
      read: (decoded) => decoded.tool_input.patch,
      value,
      patch: true
    }),
    readField({
      schema: S.Struct({ tool_input: S.String }),
      read: (decoded) => decoded.tool_input,
      value,
      patch: true
    }),
    firstNonEmpty([
      readField({
        schema: S.Struct({ toolInput: S.Struct({ file_path: S.String }) }),
        read: (decoded) => decoded.toolInput.file_path,
        value,
        patch: false
      }),
      readField({
        schema: S.Struct({ toolInput: S.Struct({ filePath: S.String }) }),
        read: (decoded) => decoded.toolInput.filePath,
        value,
        patch: false
      }),
      readField({
        schema: S.Struct({ toolInput: S.Struct({ path: S.String }) }),
        read: (decoded) => decoded.toolInput.path,
        value,
        patch: false
      })
    ]),
    readField({
      schema: S.Struct({ toolInput: S.Struct({ command: S.String }) }),
      read: (decoded) => decoded.toolInput.command,
      value,
      patch: true
    }),
    readField({
      schema: S.Struct({ toolInput: S.Struct({ patch: S.String }) }),
      read: (decoded) => decoded.toolInput.patch,
      value,
      patch: true
    }),
    readField({
      schema: S.Struct({ toolInput: S.String }),
      read: (decoded) => decoded.toolInput,
      value,
      patch: true
    }),
    firstNonEmpty([
      readField({
        schema: S.Struct({ file_path: S.String }),
        read: (decoded) => decoded.file_path,
        value,
        patch: false
      }),
      readField({
        schema: S.Struct({ filePath: S.String }),
        read: (decoded) => decoded.filePath,
        value,
        patch: false
      })
    ])
  ])

/** One file, as the Claude payload the rest of the hook reads. */
const claudePayloadCodec = S.fromJsonString(S.Struct({ tool_input: S.Struct({ file_path: S.String }) })).pipe(
  withStatics((codec) => ({
    encodeOption: S.encodeOption(codec)
  }))
)

const claudePayload = (file_path: string): string =>
  O.getOrElse(claudePayloadCodec.encodeOption({ tool_input: { file_path } }), () => "")

/**
 * The Claude payloads one hook payload stands for. One file is one payload. Several files are one payload each, in
 * order, with a repeated path kept once. A payload that names no file is returned as it arrived.
 *
 * @category converting
 */
export const payloadsOf = (payload: string): ReadonlyArray<string> => {
  const parsed = UnknownValue.FromJson.decodeOption(payload)
  if (O.isNone(parsed)) return [payload]
  const paths = pathsOf(parsed.value)
  return A.isReadonlyArrayNonEmpty(paths) ? A.map(paths, claudePayload) : [payload]
}
