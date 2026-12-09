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

/**
 * **Example** (Decode document-end options)
 *
 * ```ts
 * import { documentEndOptions } from "./documentEnd.ts";
 * import * as S from "effect/Schema";
 *
 * const options = S.decodeUnknownSync(documentEndOptions)({ present: false });
 * console.log(options.present); // false
 * ```
 *
 * @category schemas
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

const TRIVIA = HashSet.fromIterable(["newline", "whitespace", "comment", "byte-order-mark"])

const lastNonTriviaToken = (ctx: LintContext): YamlToken | undefined =>
  O.getOrUndefined(A.findLast(ctx.tokens, (t) => !HashSet.has(TRIVIA, t.kind)))

const endOfStreamPosition = (
  ctx: LintContext
): { readonly offset: number; readonly length: number; readonly line: number; readonly character: number } => {
  const lastLine = O.getOrUndefined(A.last(ctx.lines))
  const offsetSitsOnLineAfterLastKeptLine = Str.endsWith("\n")(ctx.text) || Str.endsWith("\r")(ctx.text)
  return {
    offset: ctx.text.length,
    length: 0,
    line: (lastLine?.number ?? 0) + (offsetSitsOnLineAfterLastKeptLine ? 1 : 0),
    character: offsetSitsOnLineAfterLastKeptLine ? 0 : (lastLine?.text.length ?? 0)
  }
}

const missingEndMarker: {
  (ctx: LintContext, tail: YamlToken | undefined): ReadonlyArray<YamlLintDiagnostic>
  (tail: YamlToken | undefined): (ctx: LintContext) => ReadonlyArray<YamlLintDiagnostic>
} = dual(2, (ctx: LintContext, tail: YamlToken | undefined): ReadonlyArray<YamlLintDiagnostic> => {
  if (tail?.kind === "document-end" || isBlank(ctx.text)) return []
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

const isDocumentMarker = (token: YamlToken): boolean => token.kind === "document-start" || token.kind === "document-end"

const finalDocumentStart: {
  (ctx: LintContext, tail: YamlToken): number
  (tail: YamlToken): (ctx: LintContext) => number
} = dual(2, (ctx: LintContext, tail: YamlToken): number => {
  const boundary = O.getOrUndefined(
    A.findLast(ctx.tokens, (token) => token.offset < tail.offset && isDocumentMarker(token))
  )
  if (P.isUndefined(boundary)) return 0
  const endMarkerClosesPriorDocument = boundary.kind === "document-end"
  return boundary.offset + (endMarkerClosesPriorDocument ? boundary.length : 0)
})

const isRemovableEndMarker: {
  (ctx: LintContext, tail: YamlToken): boolean
  (tail: YamlToken): (ctx: LintContext) => boolean
} = dual(2, (ctx: LintContext, tail: YamlToken): boolean => {
  const lineText = ctx.lines[tail.line]?.text ?? ""
  const finalDocument = composeFirstDocument(
    Str.slice(finalDocumentStart(ctx, tail))(ctx.text),
    ParseOptionsInput.make({ uniqueKeys: false })
  )
  const preservesDocument = P.isNotNull(finalDocument.contents) || finalDocument.hasDocumentStart === true
  return preservesDocument && trimmed(lineText) === "..."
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
 * console.log(diagnostics[0]?.message); // Missing "..." document end marker
 * ```
 *
 * @category validation
 */
export const documentEnd = YamlRule.make({
  id: "document-end",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const opts = P.isObject(options) ? options : {}
    const present = S.is(S.Boolean)(opts.present) ? opts.present : true
    const tail = lastNonTriviaToken(ctx)
    if (present) return missingEndMarker(ctx, tail)
    return tail?.kind === "document-end" ? [forbiddenEndMarker(ctx, tail)] : []
  }),
  infer: (ctx) => {
    if (isBlank(ctx.text)) return []
    const tail = lastNonTriviaToken(ctx)
    if (P.isUndefined(tail)) return []
    const ended = tail.kind === "document-end"
    if (ended) {
      return [
        StyleVote.make({
          dimension: "present",
          value: true,
          offset: tail.offset,
          length: tail.length,
          line: tail.line,
          character: tail.character
        })
      ]
    }
    return [StyleVote.make({ dimension: "present", value: false, ...endOfStreamPosition(ctx) })]
  }
})
