/**
 * The lint rule model: the context handed to every rule, the public
 * rule interface, the severity vocabulary and the lint diagnostic.
 *
 * **Details**
 *
 * Cycle firewall: built-in rules must construct `YamlLintDiagnostic` while the
 * facade must import the built-in catalog — one module owning both would close the cycle
 * `YamlLint → rules → YamlLint` (`noImportCycles` is error-level). So the
 * model lives here, the built-in rules import it, and the `YamlLint`
 * module (config + facade) imports both. Nothing imports this module back.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { YamlDocument } from "./YamlDocument.ts"
import { YamlEdit } from "./YamlEdit.schema.ts"
import { YamlToken } from "./YamlToken.ts"
import { $I } from "./internal/identity.ts"

/**
 * Lint diagnostic severities. `"off"` is a config-level disable only and never reaches a diagnostic — a rule set
 * to `"off"` is not run.
 *
 * **Example** (Decode a reporting severity)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { YamlLintSeverity } from "@beep/yaml/YamlLintRule"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(YamlLintSeverity)("warning").pipe(Effect.runPromise) // => "warning"
 * ```
 *
 * @see {@link YamlLintSeverity.Encoded} for the input alternatives `"error"` and `"warning"`
 * @category models
 */
// literal-case: yamllint's rule levels, which a config file writes as is
export const YamlLintSeverity = LiteralKit(["error", "warning"]).pipe(
  $I.annotate("YamlLintSeverity", {
    description:
      'Lint diagnostic severities. `"off"` is a config-level disable only and never reaches a diagnostic — a rule set to `"off"` is not run.'
  })
)

export type YamlLintSeverity = typeof YamlLintSeverity.Type

export declare namespace YamlLintSeverity {
  /**
   * `YamlLintSeverity` as it is encoded.
   *
   * @see {@link YamlLintSeverity} for the schema that distinguishes the cases `"error"` and `"warning"`
   * @category models
   */
  export type Encoded = "error" | "warning"
}

/**
 * A single lint finding: the reporting rule, its severity, a positioned span and optionally a surgical fix.
 *
 * **Details**
 *
 * Deliberately separate from the engine's `YamlDiagnostic`: that type is the
 * lexer/parser/composer/stringifier error-code union and the single source
 * of truth for engine fatality — it carries no severity and no fix, and
 * lint-layer concerns must not pollute it. The `parse-validity` rule bridges
 * the two by mapping engine diagnostics into this shape.
 *
 * **Example** (Construct a positioned lint finding)
 *
 * ```ts
 * import { YamlLintDiagnostic } from "@beep/yaml/YamlLintRule"
 *
 * const diagnostic = YamlLintDiagnostic.make({
 *   rule: "trailing-spaces",
 *   severity: "warning",
 *   message: "Remove trailing spaces",
 *   offset: 8,
 *   length: 2,
 *   line: 0,
 *   character: 8
 * })
 *
 * diagnostic.message // => "Remove trailing spaces"
 * ```
 *
 * @see {@link YamlLintDiagnostic.Encoded} for fields such as `length` and `message`
 * @category models
 */
export class YamlLintDiagnostic extends S.Opaque<YamlLintDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: S.String.pipe(S.annotateKey({ description: "Identifier of the lint rule reporting the finding" })),
    severity: YamlLintSeverity.pipe(
      S.annotateKey({
        description: "Effective reporting level, either `error` or `warning`; disabled rules produce no findings"
      })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "Human-readable explanation of the reported lint finding"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 source offset where the reported span begins"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Length of the reported source span in UTF-16 code units"
      })
    ),
    line: S.Finite.pipe(S.annotateKey({ description: "Zero-based source line where the reported span begins" })),
    character: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 column where the reported span begins"
      })
    ),
    fix: S.optionalKey(YamlEdit).pipe(
      S.annotateKey({
        description: "Optional source replacement supplied by the rule to repair the finding"
      })
    )
  }).pipe(
    $I.annotate("YamlLintDiagnostic", {
      description:
        "A single lint finding: the reporting rule, its severity, a positioned span and optionally a surgical fix."
    })
  )
) {}

export declare namespace YamlLintDiagnostic {
  /**
   * `YamlLintDiagnostic` as it is encoded.
   *
   * @see {@link YamlLintDiagnostic} for the schema that checks fields such as `length` and `message`
   * @category models
   */
  export interface Encoded {
    readonly length: number
    readonly message: string
    readonly offset: number
    readonly line: number
    readonly character: number
    readonly rule: string
    readonly severity: YamlLintSeverity.Encoded
    readonly fix?: YamlEdit.Encoded
  }
}

/**
 * A positioned source line without its line terminator
 *
 * **Details**
 *
 * One source line of the linted document: its text (without the line
 * terminator — `\n`, lone `\r`, or the `\r\n` pair), the offset of
 * its first character, and its zero-based line number.
 *
 * **Example** (Validate a positioned source line)
 *
 * ```ts
 * import { LintLine } from "@beep/yaml/YamlLintRule";
 * import * as S from "effect/Schema";
 *
 * S.is(LintLine)({ text: "a: 1", offset: 0, number: 0 }) // => true
 * ```
 *
 * @see {@link LintLine.Encoded} for fields such as `text` and `offset`
 * @category models
 */
export class LintLine extends S.Opaque<LintLine, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Source line text excluding its LF, CR, or CRLF terminator" })),
    offset: S.Finite.pipe(
      S.annotateKey({ description: "Zero-based UTF-16 source offset of the line's first character" })
    ),
    number: S.Finite.pipe(S.annotateKey({ description: "Zero-based source line number" }))
  }).pipe($I.annotate("LintLine", { description: "A positioned source line without its line terminator" }))
) {}

export declare namespace LintLine {
  /**
   * `LintLine` as it is encoded.
   *
   * @see {@link LintLine} for the schema that checks fields such as `text` and `offset`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly offset: number
    readonly number: number
  }
}

/**
 * Shared eager lint input with source, positioned lines, tokens, and the recovered first document
 *
 * **Details**
 *
 * The context handed to every rule.
 *
 * The engine tokenizes ONCE and every rule
 * shares the one materialized `tokens` array — linting is inherently
 * multi-pass and random-access (layout rules need lookahead and lookbehind),
 * so the context is eager by nature; the streaming token form exists for
 * other consumers.
 *
 * `text`, `lines` and `tokens` cover the FULL source; `document` is the
 * FIRST document of the stream (matching `Yaml.parse` — split the stream
 * `Yaml.parseAll`-style to lint every document). It is always present,
 * including for input that does not parse: it is built from the engine's
 * recovered compose, and its `errors`/`warnings` carry what went wrong (the
 * `parse-validity` rule reports them).
 *
 * **Example** (Validate the shared lint context)
 *
 * ```ts
 * import type { YamlLintDiagnostic } from "@beep/yaml/YamlLintRule";
 * import { LintContext, YamlRule } from "@beep/yaml/YamlLintRule";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 * import { dual } from "effect/Function";
 * import * as S from "effect/Schema";
 *
 * const probe = YamlRule.make({ id: "context", check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> => {
 *   S.is(LintContext)(ctx) // => true
 *   return [];
 * }) });
 * YamlLint.run("a: 1\n", [probe], YamlLintConfig.make({ rules: { context: "error" } }));
 * ```
 *
 * @see {@link LintContext.Encoded} for fields such as `text` and `lines`
 * @category models
 */
export class LintContext extends S.Opaque<LintContext, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Complete original YAML source text" })),
    lines: S.Array(LintLine).pipe(
      S.annotateKey({ description: "Positioned source lines covering the complete stream" })
    ),
    tokens: S.Array(YamlToken).pipe(
      S.annotateKey({ description: "Materialized positioned tokens shared by every lint rule" })
    ),
    document: YamlDocument.pipe(
      S.annotateKey({
        description: "Recovered first document, including parse errors and warnings"
      })
    )
  }).pipe(
    $I.annotate("LintContext", {
      description: "Shared eager lint input with source, positioned lines, tokens, and the recovered first document"
    })
  )
) {}

export declare namespace LintContext {
  /**
   * `LintContext` as it is encoded.
   *
   * @see {@link LintContext} for the schema that checks fields such as `text` and `lines`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly lines: ReadonlyArray<LintLine.Encoded>
    readonly tokens: ReadonlyArray<YamlToken.Encoded>
    readonly document: YamlDocument.Encoded
  }
}

/**
 * One categorical style observation: a single occurrence of a style choice in the source, voting a `value` for
 * an inference `dimension`.
 *
 * **Details**
 *
 * The `dimension` IS the rule's option key and the `value` IS that option's
 * value (`"double"` for `quoteType`, `2` for `spaces`, `false` for
 * `present`), so the inference resolvers can turn unanimous or dominant
 * votes into a config entry with no per-rule knowledge — which is what lets
 * custom rules participate in inference for free. The position points at the
 * occurrence that voted, so a strict-resolution conflict can name where each
 * spelling was seen.
 *
 * The `_tag` literal is the RUNTIME discriminator between the two
 * observation kinds: class instances are structurally assignable, so a
 * custom rule may yield a plain object shaped like a vote, and the evidence
 * builder must still sort it into the right tally without `instanceof`.
 * `.make` defaults it — construction sites never pass `_tag`.
 *
 * **Example** (Record an indentation style vote)
 *
 * ```ts
 * import { StyleVote } from "@beep/yaml/YamlLintRule"
 *
 * const vote = StyleVote.make({
 *   dimension: "spaces",
 *   value: 2,
 *   offset: 9,
 *   length: 2,
 *   line: 1,
 *   character: 0
 * })
 *
 * vote.value // => 2
 * ```
 *
 * @see {@link StyleVote.Encoded} for fields such as `_tag` and `dimension`
 * @category models
 */
export class StyleVote extends S.Opaque<StyleVote, { readonly brand: unique symbol }>()(
  S.TaggedStruct("StyleVote", {
    dimension: S.String.pipe(
      S.annotateKey({
        description: "Rule option key supported by this source observation, such as `quoteType`, `spaces`, or `present`"
      })
    ),
    value: S.Union([S.String, S.Finite, S.Boolean]).pipe(
      S.annotateKey({
        description: "Option choice supported by this source occurrence, used when resolving inferred configuration"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 source offset of the occurrence supporting this option choice"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Source span length in UTF-16 code units of the occurrence supporting this option choice"
      })
    ),
    line: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based source line of the occurrence supporting this option choice"
      })
    ),
    character: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 column of the occurrence supporting this option choice"
      })
    )
  }).pipe(
    $I.annotate("StyleVote", {
      description:
        "One categorical style observation: a single occurrence of a style choice in the source, voting a `value` for an inference `dimension`."
    })
  )
) {
  static readonly is = S.is(this)
}

export declare namespace StyleVote {
  /**
   * `StyleVote` as it is encoded.
   *
   * @see {@link StyleVote} for the schema that checks fields such as `_tag` and `dimension`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StyleVote"
    readonly dimension: string
    readonly value: string | number | boolean
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly character: number
  }
}

/**
 * One measured style floor: a value the source PROVES is at least `value`, without proving what the configured
 * limit should be — the longest observed line proves `line-length.max` is at least that long, not what it is.
 * Floors are carried in the evidence for callers that want them and are never resolved into config options;
 * fabricating a max from the largest value one happened to see would be lying with a straight face.
 *
 * **Details**
 *
 * The `_tag` literal discriminates a floor from a {@link StyleVote} at
 * runtime (see there); `.make` defaults it.
 *
 * **Gotchas**
 *
 * Floors are carried in the evidence for callers that want them and are
 * never resolved into config options; fabricating a max from the largest
 * value one happened to see would be lying with a straight face.
 *
 * **Example** (Record a measured line length floor)
 *
 * ```ts
 * import { StyleFloor } from "@beep/yaml/YamlLintRule"
 *
 * const floor = StyleFloor.make({ dimension: "max", value: 80 })
 *
 * floor.value // => 80
 * ```
 *
 * @see {@link StyleFloor.Encoded} for fields such as `_tag` and `dimension`
 * @category models
 */
export class StyleFloor extends S.Opaque<StyleFloor, { readonly brand: unique symbol }>()(
  S.TaggedStruct("StyleFloor", {
    dimension: S.String.pipe(
      S.annotateKey({
        description: "Rule option key for which the source establishes a measured lower bound"
      })
    ),
    value: S.Finite.pipe(
      S.annotateKey({
        description:
          "Measured lower bound established by the source, such as longest line length; never resolved into a configured limit"
      })
    )
  }).pipe(
    $I.annotate("StyleFloor", {
      description:
        "One measured style floor: a value the source PROVES is at least `value`, without proving what the configured limit should be — the longest observed line proves `line-length.max` is at least that long, not what it is. Floors are carried in the evidence for callers that want them and are never resolved into config options; fabricating a max from the largest value one happened to see would be lying with a straight face."
    })
  )
) {}

export declare namespace StyleFloor {
  /**
   * `StyleFloor` as it is encoded.
   *
   * @see {@link StyleFloor} for the schema that checks fields such as `_tag` and `dimension`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StyleFloor"
    readonly dimension: string
    readonly value: number
  }
}

/**
 * What a rule's `infer` hook yields per occurrence: a categorical
 * {@link StyleVote} or a measured {@link StyleFloor}.
 *
 * @category models
 */
export type StyleObservation = StyleVote | StyleFloor

type RuleCheck = {
  (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic>
  (options: unknown): (ctx: LintContext) => Iterable<YamlLintDiagnostic>
}

type RuleInfer = (ctx: LintContext) => Iterable<StyleObservation>

const RuleCheck = S.declare((u: unknown): u is RuleCheck => P.isFunction(u)).pipe(
  $I.annotate("RuleCheck", { description: "A rule's dual check function." })
)

const RuleInfer = S.declare((u: unknown): u is RuleInfer => P.isFunction(u)).pipe(
  $I.annotate("RuleInfer", { description: "A rule's optional style-inference hook." })
)

/**
 * A lint rule: its config-facing `id`, the dual `check` that reports diagnostics, and the optional `infer` hook
 * that reports style observations. Built-in and custom rules share this one shape.
 *
 * **Details**
 *
 * The public rule model — built-ins and custom rules are the same
 * shape, and config references either by `id`; there is no privileged
 * built-in mechanism a custom rule cannot reach.
 *
 * `options` is the validated per-rule options object from the config entry
 * (or `undefined` when the entry was a bare severity literal); built-in
 * rules receive options already validated against their exported options
 * schema, custom rules validate their own.
 *
 * `infer` is the optional config-inference hook: it reports the style
 * the source already follows as per-occurrence {@link StyleObservation}s, so
 * detection logic lives beside the check logic that polices the same
 * dimension (and shares its fixtures). Rules with no detectable style — the
 * policy rules, whose only evidence is violations — simply omit the hook and
 * stay default-driven under every resolver.
 *
 * **Example** (Define a custom rule)
 *
 * ```ts
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
 * import { YamlRule } from "@beep/yaml/YamlLintRule"
 * import type { LintContext, YamlLintDiagnostic } from "@beep/yaml/YamlLintRule"
 * import { dual } from "effect/Function"
 *
 * const silent = YamlRule.make({
 *   id: "silent",
 *   check: dual(2, (_ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> => []),
 * })
 * YamlLint.run("a: 1\n", [silent], YamlLintConfig.make({ rules: { silent: "error" } })).length // => 0
 * ```
 *
 * @see {@link YamlRule.Encoded} for fields such as `check` and `id`
 * @category models
 */
export class YamlRule extends S.Opaque<YamlRule, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "Rule identifier that lint configuration entries reference" })),
    check: RuleCheck.pipe(
      S.annotateKey({
        description: "Dual check function yielding the rule's diagnostics for a lint context and its options"
      })
    ),
    infer: S.optionalKey(RuleInfer).pipe(
      S.annotateKey({
        description: "Optional config-inference hook reporting the style observations the source already follows"
      })
    )
  }).pipe(
    $I.annotate("YamlRule", {
      description:
        "A lint rule: its config-facing `id`, the dual `check` that reports diagnostics, and the optional `infer` hook that reports style observations. Built-in and custom rules share this one shape."
    })
  )
) {}

export declare namespace YamlRule {
  /**
   * `YamlRule` as it is encoded.
   *
   * @see {@link YamlRule} for the schema that checks fields such as `check` and `id`
   * @category models
   */
  export interface Encoded {
    readonly check: RuleCheck
    readonly id: string
    readonly infer?: RuleInfer
  }
}
