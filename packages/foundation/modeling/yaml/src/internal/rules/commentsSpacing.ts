/**
 * The `comments-spacing` lint rule: the space after `#` and the spaces before a trailing comment. Its fix changes only spaces, never the comment's text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext } from "../../YamlLintRule.schema.ts"
import { StyleVote, YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlToken } from "../../YamlToken.ts"
import { $I } from "../identity.ts"
import { YamlTokenKind } from "../token.ts"
import { nonNegativeIntegerOption } from "./util.ts"

/**
 * Options for `comments-spacing`: `minSpacesBefore` between content and a trailing `#` (default 1 — the kit's
 * own emission spelling) and `requireSpaceAfter` the `#` (default `true`).
 *
 * **Example** (Decode comments-spacing options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { commentsSpacingOptions } from "./commentsSpacing.ts";
 * import * as S from "effect/Schema";
 *
 * const options = await S.decodeEffect(commentsSpacingOptions)({ minSpacesBefore: 2, requireSpaceAfter: true }).pipe(Effect.runPromise);
 * options.minSpacesBefore // => 2
 * ```
 *
 * @see {@link commentsSpacingOptions.Encoded} for fields such as `severity` and `minSpacesBefore`
 * @category models
 */
export class commentsSpacingOptions extends S.Opaque<commentsSpacingOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for comment-spacing findings, defaulting to `error`"
      })
    ),
    minSpacesBefore: S.optionalKey(nonNegativeIntegerOption).pipe(
      S.annotateKey({
        description: "Minimum spaces or tabs between line content and a trailing comment's `#`, defaulting to 1"
      })
    ),
    requireSpaceAfter: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Whether nonempty comments require a space or tab after `#`, defaulting to `true` and exempting an initial shebang"
      })
    )
  }).pipe(
    $I.annotate("CommentsSpacingOptions", {
      description:
        "Options for `comments-spacing`: `minSpacesBefore` between content and a trailing `#` (default 1 — the kit's own emission spelling) and `requireSpaceAfter` the `#` (default `true`)."
    })
  )
) {}

export declare namespace commentsSpacingOptions {
  /**
   * `commentsSpacingOptions` as it is encoded.
   *
   * @see {@link commentsSpacingOptions} for the schema that checks fields such as `severity` and `minSpacesBefore`
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
    readonly minSpacesBefore?: number
    readonly requireSpaceAfter?: boolean
  }
}

const spacingBeforeSharedByCheckAndInfer: {
  (ctx: LintContext, token: YamlToken): { readonly spaces: number; readonly isTrailingComment: boolean }
  (token: YamlToken): (ctx: LintContext) => { readonly spaces: number; readonly isTrailingComment: boolean }
} = dual(2, (ctx: LintContext, token: YamlToken): { readonly spaces: number; readonly isTrailingComment: boolean } => {
  let i = token.offset - 1
  let spaces = 0
  while (i >= 0 && isSpaceOrTab(ctx.text[i])) {
    spaces++
    i--
  }
  return { spaces, isTrailingComment: hasContentAt(ctx.text, i) }
})

const isSpaceOrTab = (c: string | undefined): boolean => c === " " || c === "\t"

const hasContentAt: {
  (text: string, i: number): boolean
  (i: number): (text: string) => boolean
} = dual(
  2,
  (text: string, i: number): boolean =>
    i >= 0 && text[i] !== "\n" && text[i] !== "\r" && !(i === 0 && text[i] === "\uFEFF")
)

const isShebang = (token: YamlToken): boolean => token.offset === 0 && Str.startsWith("#!")(token.text)

const readCommentOptions = (options: unknown): { readonly minBefore: number; readonly requireAfter: boolean } => {
  const opts = P.isObject(options) ? options : {}
  return {
    minBefore: P.isNumber(opts.minSpacesBefore) ? opts.minSpacesBefore : 1,
    requireAfter: S.is(S.Boolean)(opts.requireSpaceAfter) ? opts.requireSpaceAfter : true
  }
}

const lintableComments = (ctx: LintContext): ReadonlyArray<YamlToken> =>
  A.filter(ctx.tokens, (token) => YamlTokenKind.is.Comment(token.kind) && !isShebang(token))

const hasSpaceAfterHash = (token: YamlToken): boolean => /[ \t]/.test(Str.slice(1, 2)(token.text))

const proseFollowsHashWithoutSpace = (token: YamlToken): boolean => token.text.length > 1 && !hasSpaceAfterHash(token)

const missingSpaceAfter = (token: YamlToken): YamlLintDiagnostic =>
  YamlLintDiagnostic.make({
    rule: "comments-spacing",
    severity: "error",
    message: 'Missing space after "#"',
    offset: token.offset,
    length: 1,
    line: token.line,
    character: token.character,
    fix: YamlEdit.make({ offset: token.offset + 1, length: 0, content: " " })
  })

const spacingBeforeFinding: {
  (ctx: LintContext, token: YamlToken, minBefore: number): YamlLintDiagnostic | undefined
  (token: YamlToken, minBefore: number): (ctx: LintContext) => YamlLintDiagnostic | undefined
} = dual(3, (ctx: LintContext, token: YamlToken, minBefore: number): YamlLintDiagnostic | undefined => {
  const { spaces, isTrailingComment } = spacingBeforeSharedByCheckAndInfer(ctx, token)
  if (!isTrailingComment || spaces >= minBefore) return undefined
  return YamlLintDiagnostic.make({
    rule: "comments-spacing",
    severity: "error",
    message: `Too few spaces before comment (${spaces} < ${minBefore})`,
    offset: token.offset - spaces,
    length: spaces,
    line: token.line,
    character: token.character - spaces,
    fix: YamlEdit.make({
      offset: token.offset,
      length: 0,
      content: Str.repeat(minBefore - spaces)(" ")
    })
  })
})

const spaceAfterVote = (token: YamlToken): StyleVote =>
  StyleVote.make({
    dimension: "requireSpaceAfter",
    value: hasSpaceAfterHash(token),
    offset: token.offset,
    length: token.length,
    line: token.line,
    character: token.character
  })

const spacingBeforeVote: {
  (ctx: LintContext, token: YamlToken): StyleVote | undefined
  (token: YamlToken): (ctx: LintContext) => StyleVote | undefined
} = dual(2, (ctx: LintContext, token: YamlToken): StyleVote | undefined => {
  const { spaces, isTrailingComment } = spacingBeforeSharedByCheckAndInfer(ctx, token)
  if (!isTrailingComment) return undefined
  return StyleVote.make({
    dimension: "minSpacesBefore",
    value: spaces,
    offset: token.offset - spaces,
    length: spaces,
    line: token.line,
    character: token.character - spaces
  })
})

/**
 * Enforces spacing after the `#`, and before a trailing comment's `#`.
 *
 * **Details**
 *
 * Spaces or tabs separate comment prose from the hash and trailing comments
 * from preceding line content. Own-line comments do not contribute
 * before-spacing evidence. A shebang at the very start of the stream is exempt.
 *
 * **Example** (Report comments-spacing violations)
 *
 * ```ts
 * import { commentsSpacing } from "./commentsSpacing.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({ rules: { "comments-spacing": "error" } });
 * const diagnostics = YamlLint.run("a: 1 #text\n", [commentsSpacing], config);
 * diagnostics[0]?.message // => "Missing space after \"#\""
 * ```
 *
 * @category constants
 */
export const commentsSpacing = YamlRule.make({
  id: "comments-spacing",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const { minBefore, requireAfter } = readCommentOptions(options)
    const out: Array<YamlLintDiagnostic> = []
    for (const token of lintableComments(ctx)) {
      if (requireAfter && proseFollowsHashWithoutSpace(token)) out.push(missingSpaceAfter(token))
      const before = spacingBeforeFinding(ctx, token, minBefore)
      if (P.isNotUndefined(before)) out.push(before)
    }
    return out
  }),
  infer: (ctx) => {
    const out: Array<StyleVote> = []
    for (const token of lintableComments(ctx)) {
      const bareHashSaysNothingAboutAfterSpacing = token.text.length <= 1
      if (!bareHashSaysNothingAboutAfterSpacing) out.push(spaceAfterVote(token))
      const before = spacingBeforeVote(ctx, token)
      if (P.isNotUndefined(before)) out.push(before)
    }
    return out
  }
})
