/**
 * The files one edit payload names, rewritten as the Claude payload `hook edit` already reads.
 *
 * **Details**
 *
 * Claude and Junie's Edit and Write send `tool_input.file_path`. Codex sends the patch in
 * `tool_input.command`. Junie's `apply_patch` sends the patch as `tool_input.patch` or as `tool_input` itself.
 * Grok's terminal sends `toolInput`. Cursor and the Agents Window send `file_path` at the top. A patch contributes
 * `*** Update File` and `*** Add File` and skips a delete, because that file is already gone. A payload that names
 * nothing is returned unchanged, so the hook stays silent as it does today. Cursor reads the hook's answer back as
 * the JSON of `CursorEditReply` on standard output, never as exit 2.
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

import { $I } from "../../internal/identity.ts"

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

/**
 * The most text Cursor carries from one hook's `additional_context` to the agent; a longer one is dropped whole.
 *
 * @category constants
 */
export const cursorContextLimit = 10_000

/**
 * What hook edit answers Cursor after an edit: the words Cursor adds to the agent's context.
 *
 * **Details**
 *
 * Cursor gives the agent a `postToolUse` hook's `additional_context` and nothing of its standard error, and drops the
 * whole text past `cursorContextLimit` characters. A refusal is therefore said here, with exit 0.
 *
 * @see {@link CursorEditReply.Encoded} for the `additional_context` field
 * @category models
 */
export class CursorEditReply extends S.Opaque<CursorEditReply, { readonly brand: unique symbol }>()(
  S.Struct({
    additional_context: S.String.pipe(S.annotateKey({ description: "The words Cursor adds to the agent's context" }))
  }).pipe(
    $I.annotate("CursorEditReply", {
      description: "What hook edit answers Cursor after an edit: the words Cursor adds to the agent's context."
    })
  )
) {
  static readonly FromJson = S.fromJsonString(CursorEditReply).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec),
      encodeOption: S.encodeOption(codec)
    }))
  )
}

export declare namespace CursorEditReply {
  /**
   * The encoded form accepted by the `CursorEditReply` schema, with `additional_context`.
   *
   * @see {@link CursorEditReply} for the schema that checks the `additional_context` field
   * @category models
   */
  export interface Encoded {
    readonly additional_context: string
  }
}

/**
 * The blank line between two files' words when one reply carries the words of several.
 *
 * @category constants
 */
export const replySeparator = "\n\n"

/**
 * The reply Cursor reads for the words of one call, cut to `cursorContextLimit` characters so Cursor keeps them; none
 * when there are no words.
 *
 * @category converting
 */
export const cursorReplyOf = (said: ReadonlyArray<string>): O.Option<string> =>
  A.match(said, {
    onEmpty: () => O.none(),
    onNonEmpty: (words) =>
      CursorEditReply.FromJson.encodeOption(
        CursorEditReply.make({ additional_context: Str.takeLeft(A.join(words, replySeparator), cursorContextLimit) })
      )
  })

/**
 * Cursor's reply and the number of files whose answers fit in full, including silent files in the original order.
 * The first spoken answer has no separator before it. A cut inside an answer leaves its correction unconfirmed.
 *
 * @category converting
 */
export const cursorDeliveryOf = (answers: ReadonlyArray<O.Option<string>>) => {
  const gap = Str.length(replySeparator)
  const ends = A.scan(answers, -gap, (end, words) => (O.isSome(words) ? end + gap + Str.length(words.value) : end))
  return {
    line: cursorReplyOf(A.getSomes(answers)),
    complete: A.takeWhile(A.drop(ends, 1), (end) => end <= cursorContextLimit).length
  }
}
