/**
 * The `document-end` lint rule: whether a document ends with `...`. A fix never adds or removes a marker inside a block scalar.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext } from "../../YamlLintRule.schema.ts"
import { StyleVote, YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlToken } from "../../YamlToken.ts"
import { composeFirstDocument } from "../composer/document.ts"
import { $I } from "../identity.ts"
import { ParseOptionsInput } from "../options.ts"
import { isBlank, trimmed } from "../text.ts"
import { YamlTokenKind } from "../token.ts"

/**
 * Options for `document-end`: require (`true`, default) or forbid the marker.
 *
 * **Example** (Decode document-end options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { documentEndOptions } from "./documentEnd.ts";
 * import * as S from "effect/Schema";
 *
 * const options = await S.decodeEffect(documentEndOptions)({ present: false }).pipe(Effect.runPromise);
 * options.present // => false
 * ```
 *
 * @see {@link documentEndOptions.Encoded} for the `severity` and `present` fields
 * @category models
 */
export class documentEndOptions extends S.Opaque<documentEndOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for document-end marker findings, defaulting to `error`"
      })
    ),
    present: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the stream's final `...` marker is required (`true`, default) or forbidden (`false`)"
      })
    )
  }).pipe(
    $I.annotate("DocumentEndOptions", {
      description: "Options for `document-end`: require (`true`, default) or forbid the marker."
    })
  )
) {}

export declare namespace documentEndOptions {
  /**
   * `documentEndOptions` as it is encoded.
   *
   * @see {@link documentEndOptions} for the schema that checks the `severity` and `present` fields
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
    readonly present?: boolean
  }
}

const TRIVIA = HashSet.fromIterable(["Newline", "Whitespace", "Comment", "ByteOrderMark"])

const lastNonTriviaToken = (ctx: LintContext): O.Option<YamlToken> =>
  A.findLast(ctx.tokens, (t) => !HashSet.has(TRIVIA, t.kind))

const endsDocument = (tail: O.Option<YamlToken>): boolean =>
  O.exists(tail, (token) => YamlTokenKind.is.DocumentEnd(token.kind))

const endOfStreamPosition = (
  ctx: LintContext
): { readonly offset: number; readonly length: number; readonly line: number; readonly character: number } => {
  const offsetSitsOnLineAfterLastKeptLine = Str.endsWith("\n")(ctx.text) || Str.endsWith("\r")(ctx.text)
  const lastLine = O.match(A.last(ctx.lines), {
    onNone: () => ({ number: 0, width: 0 }),
    onSome: (line) => ({ number: line.number, width: line.text.length })
  })
  return {
    offset: ctx.text.length,
    length: 0,
    line: lastLine.number + (offsetSitsOnLineAfterLastKeptLine ? 1 : 0),
    character: offsetSitsOnLineAfterLastKeptLine ? 0 : lastLine.width
  }
}

const missingEndMarker: {
  (ctx: LintContext, tail: O.Option<YamlToken>): ReadonlyArray<YamlLintDiagnostic>
  (tail: O.Option<YamlToken>): (ctx: LintContext) => ReadonlyArray<YamlLintDiagnostic>
} = dual(2, (ctx: LintContext, tail: O.Option<YamlToken>): ReadonlyArray<YamlLintDiagnostic> => {
  if (endsDocument(tail) || isBlank(ctx.text)) return []
  const markerLineAfterTheNewlineEofNewlineOwns = Str.endsWith("\n")(ctx.text) ? "...\n" : "\n...\n"
  return [
    YamlLintDiagnostic.make({
      rule: "document-end",
      severity: "error",
      message: 'Missing "..." document end marker',
      ...endOfStreamPosition(ctx),
      fix: YamlEdit.make({
        offset: ctx.text.length,
        length: 0,
        content: markerLineAfterTheNewlineEofNewlineOwns
      })
    })
  ]
})

const isDocumentMarker = (token: YamlToken): boolean =>
  YamlTokenKind.is.DocumentStart(token.kind) || YamlTokenKind.is.DocumentEnd(token.kind)

const finalDocumentStart: {
  (ctx: LintContext, tail: YamlToken): number
  (tail: YamlToken): (ctx: LintContext) => number
} = dual(2, (ctx: LintContext, tail: YamlToken): number =>
  O.match(
    A.findLast(ctx.tokens, (token) => token.offset < tail.offset && isDocumentMarker(token)),
    {
      onNone: () => 0,
      onSome: (boundary) => {
        const endMarkerClosesPriorDocument = YamlTokenKind.is.DocumentEnd(boundary.kind)
        return boundary.offset + (endMarkerClosesPriorDocument ? boundary.length : 0)
      }
    }
  )
)

const isRemovableEndMarker: {
  (ctx: LintContext, tail: YamlToken): boolean
  (tail: YamlToken): (ctx: LintContext) => boolean
} = dual(2, (ctx: LintContext, tail: YamlToken): boolean => {
  const markerAloneOnLine = O.exists(A.get(ctx.lines, tail.line), (line) => trimmed(line.text) === "...")
  const finalDocument = composeFirstDocument(
    Str.slice(finalDocumentStart(ctx, tail))(ctx.text),
    ParseOptionsInput.make({ uniqueKeys: false })
  )
  const preservesDocument = P.isNotNull(finalDocument.contents) || finalDocument.hasDocumentStart === true
  return preservesDocument && markerAloneOnLine
})

const forbiddenEndMarker: {
  (ctx: LintContext, tail: YamlToken): YamlLintDiagnostic
  (tail: YamlToken): (ctx: LintContext) => YamlLintDiagnostic
} = dual(2, (ctx: LintContext, tail: YamlToken): YamlLintDiagnostic => {
  const markerLineCanGoWhole = isRemovableEndMarker(ctx, tail)
  const crlfOrLfTerminatorLength = Str.startsWith("\r\n", tail.offset + tail.length)(ctx.text) ? 2 : 1
  return YamlLintDiagnostic.make({
    rule: "document-end",
    severity: "error",
    message: 'Forbidden "..." document end marker',
    offset: tail.offset,
    length: tail.length,
    line: tail.line,
    character: tail.character,
    ...(markerLineCanGoWhole
      ? { fix: YamlEdit.make({ offset: tail.offset, length: tail.length + crlfOrLfTerminatorLength, content: "" }) }
      : {})
  })
})

/**
 * Checks the `...` marker at the tail of the stream.
 *
 * **Details**
 *
 * The rule requires the marker by default when enabled, or forbids it with
 * `present: false`. Only the stream tail is checked; mid-stream markers
 * are document structure. The rule is opt-in and absent from both presets.
 *
 * **Example** (Report document-end violations)
 *
 * ```ts
 * import { documentEnd } from "./documentEnd.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({ rules: { "document-end": "error" } });
 * const diagnostics = YamlLint.run("a: 1\n", [documentEnd], config);
 * diagnostics[0]?.message // => "Missing \"...\" document end marker"
 * ```
 *
 * @category constants
 */
export const documentEnd = YamlRule.make({
  id: "document-end",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const opts = P.isObject(options) ? options : {}
    const present = S.is(S.Boolean)(opts.present) ? opts.present : true
    const tail = lastNonTriviaToken(ctx)
    if (present) return missingEndMarker(ctx, tail)
    return tail.pipe(
      O.filter((token) => YamlTokenKind.is.DocumentEnd(token.kind)),
      O.match({ onNone: () => [], onSome: (marker) => [forbiddenEndMarker(ctx, marker)] })
    )
  }),
  infer: (ctx) => {
    if (isBlank(ctx.text)) return []
    return O.match(lastNonTriviaToken(ctx), {
      onNone: () => [],
      onSome: (tail) =>
        YamlTokenKind.is.DocumentEnd(tail.kind)
          ? [
              StyleVote.make({
                dimension: "present",
                value: true,
                offset: tail.offset,
                length: tail.length,
                line: tail.line,
                character: tail.character
              })
            ]
          : [StyleVote.make({ dimension: "present", value: false, ...endOfStreamPosition(ctx) })]
    })
  }
})
