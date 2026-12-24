/**
 * The `document-start` lint rule: whether a document starts with `---`. A fix never puts a marker after a directive's line that needs it before the content.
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
import { $I } from "../identity.ts"
import { YamlTokenKind } from "../token.ts"

/**
 * Options for `document-start`: require (`true`, default) or forbid the marker.
 *
 * **Example** (Decode document-start options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { documentStartOptions } from "./documentStart.ts";
 * import * as S from "effect/Schema";
 *
 * const options = await S.decodeEffect(documentStartOptions)({ present: false }).pipe(Effect.runPromise);
 * options.present // => false
 * ```
 *
 * @see {@link documentStartOptions.Encoded} for the `severity` and `present` fields
 * @category models
 */
export class documentStartOptions extends S.Opaque<documentStartOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for document-start marker findings, defaulting to `error`"
      })
    ),
    present: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the stream's initial `---` marker is required (`true`, default) or forbidden (`false`)"
      })
    )
  }).pipe(
    $I.annotate("DocumentStartOptions", {
      description: "Options for `document-start`: require (`true`, default) or forbid the marker."
    })
  )
) {}

export declare namespace documentStartOptions {
  /**
   * `documentStartOptions` as it is encoded.
   *
   * @see {@link documentStartOptions} for the schema that checks the `severity` and `present` fields
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
    readonly present?: boolean
  }
}

const TRIVIA = HashSet.fromIterable(["Newline", "Whitespace", "Comment", "ByteOrderMark", "Directive"])

const hasDirectivesThatRequireStartMarker = (ctx: LintContext): boolean =>
  A.some(ctx.tokens, (t) => YamlTokenKind.is.Directive(t.kind))

const firstNonTriviaToken = (ctx: LintContext): O.Option<YamlToken> =>
  A.findFirst(ctx.tokens, (t) => !HashSet.has(TRIVIA, t.kind))

const isBlankByTrimWhitespaceSet = (text: string): boolean => /^\s*$/u.test(text)

const MARKER_ALONE = /^\s*---\s*$/u

const missingStartMarker: {
  (ctx: LintContext, first: O.Option<YamlToken>): ReadonlyArray<YamlLintDiagnostic>
  (first: O.Option<YamlToken>): (ctx: LintContext) => ReadonlyArray<YamlLintDiagnostic>
} = dual(2, (ctx: LintContext, first: O.Option<YamlToken>): ReadonlyArray<YamlLintDiagnostic> => {
  if (O.exists(first, (token) => YamlTokenKind.is.DocumentStart(token.kind)) || isBlankByTrimWhitespaceSet(ctx.text))
    return []
  return [
    YamlLintDiagnostic.make({
      rule: "document-start",
      severity: "error",
      message: 'Missing "---" document start marker',
      offset: 0,
      length: 0,
      line: 0,
      character: 0,
      ...(hasDirectivesThatRequireStartMarker(ctx)
        ? {}
        : { fix: YamlEdit.make({ offset: Str.startsWith("\uFEFF")(ctx.text) ? 1 : 0, length: 0, content: "---\n" }) })
    })
  ]
})

const isRemovableStartMarker: {
  (ctx: LintContext, first: YamlToken): boolean
  (first: YamlToken): (ctx: LintContext) => boolean
} = dual(2, (ctx: LintContext, first: YamlToken): boolean => {
  const markerAloneOnLine = O.exists(A.get(ctx.lines, first.line), (line) => MARKER_ALONE.test(line.text))
  const contentOrEndMarkerKeepsFirstDocument =
    P.isNotNull(ctx.document.contents) || ctx.document.hasDocumentEnd === true
  return !hasDirectivesThatRequireStartMarker(ctx) && contentOrEndMarkerKeepsFirstDocument && markerAloneOnLine
})

const forbiddenStartMarker: {
  (ctx: LintContext, first: YamlToken): YamlLintDiagnostic
  (first: YamlToken): (ctx: LintContext) => YamlLintDiagnostic
} = dual(2, (ctx: LintContext, first: YamlToken): YamlLintDiagnostic => {
  const markerLineCanGoWhole = isRemovableStartMarker(ctx, first)
  const crlfOrLfTerminatorLength =
    Str.slice(first.offset + first.length, first.offset + first.length + 2)(ctx.text) === "\r\n" ? 2 : 1
  return YamlLintDiagnostic.make({
    rule: "document-start",
    severity: "error",
    message: 'Forbidden "---" document start marker',
    offset: first.offset,
    length: first.length,
    line: first.line,
    character: first.character,
    ...(markerLineCanGoWhole
      ? { fix: YamlEdit.make({ offset: first.offset, length: first.length + crlfOrLfTerminatorLength, content: "" }) }
      : {})
  })
})

/**
 * Checks the `---` marker at the head of the stream.
 *
 * **Details**
 *
 * The rule requires the marker by default when enabled, or forbids it with
 * `present: false`. It is opt-in and absent from both presets because many
 * real-world corpora, especially workflow files, never carry the marker.
 *
 * **Gotchas**
 *
 * Separators between documents are structure, not style: removing one
 * would merge two documents. Streams with directives require a start marker;
 * the rule does not synthesize or remove markers in those streams. Removal
 * fixes also require a marker alone on its line and must preserve an empty
 * first document. A stream BOM stays before an inserted marker.
 *
 * **Example** (Report document-start violations)
 *
 * ```ts
 * import { documentStart } from "./documentStart.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({ rules: { "document-start": "error" } });
 * const diagnostics = YamlLint.run("a: 1\n", [documentStart], config);
 * diagnostics[0]?.message // => "Missing \"---\" document start marker"
 * ```
 *
 * @category constants
 */
export const documentStart = YamlRule.make({
  id: "document-start",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const opts = P.isObject(options) ? options : {}
    const present = S.is(S.Boolean)(opts.present) ? opts.present : true
    const first = firstNonTriviaToken(ctx)
    if (present) return missingStartMarker(ctx, first)
    return first.pipe(
      O.filter((token) => YamlTokenKind.is.DocumentStart(token.kind)),
      O.match({ onNone: () => [], onSome: (marker) => [forbiddenStartMarker(ctx, marker)] })
    )
  }),
  infer: (ctx) => {
    if (isBlankByTrimWhitespaceSet(ctx.text)) return []
    const head = firstNonTriviaToken(ctx)
    if (O.isNone(head)) return []
    const first = head.value
    const headed = YamlTokenKind.is.DocumentStart(first.kind)
    const malformedUnmarkedDirectiveStream = !headed && hasDirectivesThatRequireStartMarker(ctx)
    if (malformedUnmarkedDirectiveStream) return []
    return [
      StyleVote.make(
        headed
          ? {
              dimension: "present",
              value: true,
              offset: first.offset,
              length: first.length,
              line: first.line,
              character: first.character
            }
          : { dimension: "present", value: false, offset: 0, length: 0, line: 0, character: 0 }
      )
    ]
  }
})
