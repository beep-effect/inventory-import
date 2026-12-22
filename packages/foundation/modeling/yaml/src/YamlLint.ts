/**
 * The lint engine: the rule-aware config schema and the `YamlLint`
 * facade (`run`, `fix`, `builtins`). The rule model (`LintContext`,
 * `YamlRule`, `YamlLintDiagnostic`) lives in `YamlLintRule.ts` — see the
 * cycle-firewall note there.
 *
 * **Details**
 *
 * The governing constraint: this is the pure half only. No file discovery, no
 * config-file loading, no IO, no CLI — strings in, diagnostics or a fixed
 * string out. The runner is someone else's tier.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { defect } from "@beep/utils/Defect"

import { YamlParseError } from "./Yaml.ts"
import { documentFromRaw } from "./YamlDocument.ts"
import { YamlEdit } from "./YamlEdit.schema.ts"
import type { StyleObservation, YamlLintSeverity, YamlRule } from "./YamlLintRule.schema.ts"
import { LintContext, LintLine, StyleVote, YamlLintDiagnostic } from "./YamlLintRule.schema.ts"
import { YamlTokens } from "./YamlToken.ts"
import { composeFirstDocument } from "./internal/composer/document.ts"
import { isFatalCode } from "./internal/diagnostics.ts"
import { $I } from "./internal/identity.ts"
import { ParseOptionsInput } from "./internal/options.ts"
import { builtinOptionsSchemas, builtinRules } from "./internal/rules/catalog.ts"

/**
 * One entry of the config `rules` map: a bare severity literal (the common case), `"off"` to disable, or a typed
 * per-rule options object (the tuning case; may carry its own `severity`).
 *
 * **Example** (Decode a disabled rule)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { YamlLintRuleSetting } from "@beep/yaml/YamlLint";
 * import * as S from "effect/Schema";
 *
 * await S.decodeEffect(YamlLintRuleSetting)("off").pipe(Effect.runPromise) // => "off"
 * ```
 *
 * @see {@link YamlLintRuleSetting.Encoded} for the severity names and rule options record
 * @see {@link YamlLintConfig} for the configuration that holds the rules map
 * @category models
 */
export const YamlLintRuleSetting = S.Union([
  // literal-case: yamllint's rule levels, which a config file writes as is
  S.Literals(["error", "warning", "off"]),
  S.Record(S.String, S.Unknown)
]).pipe(
  $I.annotate("YamlLintRuleSetting", {
    description:
      'One entry of the config `rules` map: a bare severity literal (the common case), `"off"` to disable, or a typed per-rule options object (the tuning case; may carry its own `severity`).'
  })
)

export type YamlLintRuleSetting = typeof YamlLintRuleSetting.Type

export declare namespace YamlLintRuleSetting {
  /**
   * `YamlLintRuleSetting` as it is encoded.
   *
   * @see {@link YamlLintRuleSetting} for the schema that checks the severity names and rule options record
   * @category models
   */
  export type Encoded = "error" | "warning" | "off" | { readonly [x: string]: unknown }
}

const validateParseValidityEntry = (entry: YamlLintRuleSetting): string | undefined => {
  if (entry === "off" || entry === "warning") {
    return `Rule "parse-validity" is always-on and cannot be set to "${entry}"`
  }
  return P.isObjectOrArray(entry) ? `Rule "parse-validity" accepts no options` : undefined
}

const validateBuiltinOptions: {
  (id: string, entry: YamlLintRuleSetting): string | undefined
  (entry: YamlLintRuleSetting): (id: string) => string | undefined
} = dual(2, (id: string, entry: YamlLintRuleSetting): string | undefined => {
  if (!P.isObjectOrArray(entry)) return undefined
  const optionsSchema = HashMap.get(builtinOptionsSchemas, id)
  if (O.isNone(optionsSchema)) return undefined
  const decoded = S.decodeResult(optionsSchema.value, {
    onExcessProperty: "error"
  })(entry)
  return Result.isFailure(decoded) ? `Invalid options for rule "${id}": ${String(decoded.failure)}` : undefined
})

const validateRulesMap = (rules: R.ReadonlyRecord<string, YamlLintRuleSetting>): string | undefined => {
  for (const [id, entry] of R.toEntries(rules)) {
    const error = id === "parse-validity" ? validateParseValidityEntry(entry) : validateBuiltinOptions(id, entry)
    if (P.isNotUndefined(error)) return error
  }
  return undefined
}

/**
 * The lint configuration: a `rules` map keying rule ids (built-in or custom) to a severity literal or a typed
 * per-rule options object.
 *
 * **Details**
 *
 * Validation is rule-aware for the built-in catalog — a mistyped option on a
 * built-in rule fails schema validation with a typed error naming the rule,
 * and any attempt to demote or disable the always-on `parse-validity` rule
 * is rejected. Custom rule ids are accepted with a bare severity or an
 * opaque options object the custom rule validates itself.
 *
 * Presets ship as the statics {@link YamlLintConfig.default} and
 * {@link YamlLintConfig.relaxed} — composing one is object spread over a
 * static, not an `extends` string resolution step (this package owns no
 * config-file loader).
 *
 * **Example** (Compose a preset with a disabled style rule)
 *
 * ```ts
 * import { YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({
 *   rules: { ...YamlLintConfig.default.rules, "line-length": "off" },
 * });
 * config.rules["line-length"] // => "off"
 * ```
 *
 * @see {@link YamlLintConfig.Encoded} for the `rules` field
 * @see {@link YamlLintRuleSetting} for the settings accepted for each rule
 * @category models
 */
export class YamlLintConfig extends S.Opaque<YamlLintConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    rules: S.Record(S.String, YamlLintRuleSetting).pipe(
      S.check(S.makeFilter(validateRulesMap)),
      S.annotateKey({
        description:
          "Rule identifiers mapped to severities, `off`, or per-rule options, with built-in options validated and `parse-validity` always enforced"
      })
    )
  }).pipe(
    $I.annotate("YamlLintConfig", {
      description:
        "The lint configuration: a `rules` map keying rule ids (built-in or custom) to a severity literal or a typed per-rule options object."
    })
  )
) {
  /**
   * The default preset: the built-in rules at their default settings. The
   * `quoted-strings` rule defaults to DOUBLE quotes here.
   *
   * **Example** (Inspect the default line-length severity)
   *
   * ```ts
   * import { YamlLintConfig } from "@beep/yaml/YamlLint";
   *
   * YamlLintConfig.default.rules["line-length"] // => "error"
   * ```
   *
   * @category configuration
   */
  static readonly default: YamlLintConfig = YamlLintConfig.make({
    rules: {
      "line-length": "error",
      "trailing-spaces": "error",
      "empty-lines": "error",
      "eof-newline": "error",
      "key-duplicates": "error",
      "quoted-strings": { quoteType: "double" },
      truthy: "error",
      "comments-spacing": "error",
      "colon-spacing": "error",
      "hyphen-spacing": "error",
      indentation: "error"
    }
  })

  /**
   * The relaxed preset: style rules demoted to warnings.
   *
   * **Example** (Inspect relaxed style and duplicate-key severities)
   *
   * ```ts
   * import { YamlLintConfig } from "@beep/yaml/YamlLint";
   *
   * YamlLintConfig.relaxed.rules["line-length"] // => "warning"
   * YamlLintConfig.relaxed.rules["key-duplicates"] // => "error"
   * ```
   *
   * @category configuration
   */
  static readonly relaxed: YamlLintConfig = YamlLintConfig.make({
    rules: {
      "line-length": "warning",
      "trailing-spaces": "warning",
      "empty-lines": "warning",
      "eof-newline": "warning",
      "key-duplicates": "error",
      "quoted-strings": { quoteType: "double", severity: "warning" },
      truthy: "warning",
      "comments-spacing": "warning",
      "colon-spacing": "warning",
      "hyphen-spacing": "warning",
      indentation: "warning"
    }
  })
}

export declare namespace YamlLintConfig {
  /**
   * `YamlLintConfig` as it is encoded.
   *
   * @see {@link YamlLintConfig} for the schema that checks the `rules` field
   * @category models
   */
  export interface Encoded {
    readonly rules: { readonly [x: string]: "error" | "warning" | "off" | { readonly [x: string]: unknown } }
  }
}

const buildLines = (text: string): ReadonlyArray<LintLine> => {
  if (Str.isEmpty(text)) return []
  const lines: Array<LintLine> = []
  let offset = 0
  let number = 0
  while (offset <= text.length) {
    if (offset === text.length && number > 0) break
    const end = lineContentEnd(text, offset)
    lines.push(LintLine.make({ text: Str.slice(offset, end)(text), offset, number }))
    if (end === text.length) break
    offset = end + lineTerminatorWidth(text, end)
    number++
  }
  return lines
}

const lineContentEnd: {
  (text: string, offset: number): number
  (offset: number): (text: string) => number
} = dual(2, (text: string, offset: number): number => {
  let end = offset
  while (end < text.length && text[end] !== "\r" && text[end] !== "\n") end++
  return end
})

const lineTerminatorWidth: {
  (text: string, end: number): number
  (end: number): (text: string) => number
} = dual(2, (text: string, end: number): number => (text[end] === "\r" && text[end + 1] === "\n" ? 2 : 1))

const buildContext = (text: string): LintContext => {
  const tokensEvenForMalformedSyntax = Result.match(YamlTokens.tokenize(text), {
    onFailure: defect,
    onSuccess: identity
  })
  const keyDuplicatesRuleOwnsDuplicatePolicy = ParseOptionsInput.make({ uniqueKeys: false })
  return LintContext.make({
    text,
    lines: buildLines(text),
    tokens: tokensEvenForMalformedSyntax,
    document: documentFromRaw(composeFirstDocument(text, keyDuplicatesRuleOwnsDuplicatePolicy), text)
  })
}

const StyleCandidateValue = S.Union([S.String, S.Finite, S.Boolean]).pipe(
  $I.annotate("StyleCandidateValue", {
    description: "String, finite-number, or boolean option choice observed by a lint rule"
  })
)

const encodeStyleCandidateJson = S.encodeResult(S.fromJsonString(StyleCandidateValue))

/**
 * An accumulated tally of one StyleVote spelling: how many times a `value` was voted for a `(rule, dimension)`
 * pair, and the position of the FIRST occurrence seen (merging keeps the left operand's position, so on a
 * multi-file merge the first file that exhibited the spelling names it).
 *
 * **Example** (Retain a spelling count and first position)
 *
 * ```ts
 * import { StyleVoteTally } from "@beep/yaml/YamlLint";
 *
 * const tally = StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 });
 * tally.count // => 2
 * tally.line // => 0
 * ```
 *
 * @see {@link StyleVoteTally.Encoded} for fields such as `rule` and `dimension`
 * @category models
 */
export class StyleVoteTally extends S.Opaque<StyleVoteTally, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: S.String.pipe(
      S.annotateKey({
        description: "Identifier of the lint rule that supplied the accumulated style observations"
      })
    ),
    dimension: S.String.pipe(
      S.annotateKey({
        description: "Rule option key whose observed choices are being tallied"
      })
    ),
    value: StyleCandidateValue.pipe(
      S.annotateKey({
        description: "Observed option choice shared by the occurrences counted in this tally"
      })
    ),
    count: S.Finite.pipe(
      S.annotateKey({
        description: "Number of observations supporting this option choice for the rule and dimension"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 source offset of the first occurrence supporting this option choice"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Source span length in UTF-16 code units of the first occurrence supporting this option choice"
      })
    ),
    line: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based source line of the first occurrence supporting this option choice"
      })
    ),
    character: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 column of the first occurrence supporting this option choice"
      })
    )
  }).pipe(
    $I.annotate("StyleVoteTally", {
      description:
        "An accumulated tally of one StyleVote spelling: how many times a `value` was voted for a `(rule, dimension)` pair, and the position of the FIRST occurrence seen (merging keeps the left operand's position, so on a multi-file merge the first file that exhibited the spelling names it)."
    })
  )
) {}

export declare namespace StyleVoteTally {
  /**
   * `StyleVoteTally` as it is encoded.
   *
   * @see {@link StyleVoteTally} for the schema that checks fields such as `rule` and `dimension`
   * @category models
   */
  export interface Encoded {
    readonly rule: string
    readonly dimension: string
    readonly value: string | number | boolean
    readonly count: number
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly character: number
  }
}

/**
 * An accumulated StyleFloor for a `(rule, dimension)` pair: the largest value the observed sources prove the
 * limit is AT LEAST. Merging takes the maximum. Floors are informational — never resolved into config options
 * (see StyleFloor).
 *
 * **Example** (Record a measured lower bound)
 *
 * ```ts
 * import { StyleFloorTally } from "@beep/yaml/YamlLint";
 *
 * const floor = StyleFloorTally.make({ rule: "line-length", dimension: "max", value: 80 });
 * floor.value // => 80
 * ```
 *
 * @see {@link StyleFloorTally.Encoded} for fields such as `rule` and `dimension`
 * @see {@link StyleObservation} for the rule result that carries a measured `StyleFloor`
 * @see {@link StyleEvidence.combine} for how merging retains the largest observed floor
 * @category models
 */
export class StyleFloorTally extends S.Opaque<StyleFloorTally, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: S.String.pipe(
      S.annotateKey({
        description: "Identifier of the lint rule that supplied the measured lower bound"
      })
    ),
    dimension: S.String.pipe(
      S.annotateKey({
        description: "Rule option key whose lower bound is measured from the observed sources"
      })
    ),
    value: S.Finite.pipe(
      S.annotateKey({
        description:
          "Largest observed lower bound for the rule option; retained as evidence without setting the configured limit"
      })
    )
  }).pipe(
    $I.annotate("StyleFloorTally", {
      description:
        "An accumulated StyleFloor for a `(rule, dimension)` pair: the largest value the observed sources prove the limit is AT LEAST. Merging takes the maximum. Floors are informational — never resolved into config options (see StyleFloor)."
    })
  )
) {}

export declare namespace StyleFloorTally {
  /**
   * `StyleFloorTally` as it is encoded.
   *
   * @see {@link StyleFloorTally} for the schema that checks fields such as `rule` and `dimension`
   * @category models
   */
  export interface Encoded {
    readonly rule: string
    readonly dimension: string
    readonly value: number
  }
}

const typeDiscriminatingValueKey = (value: string | number | boolean): string =>
  `${P.isString(value) ? "string" : P.isNumber(value) ? "number" : "boolean"}:${value}`

const encodeVoteKey = S.encodeResult(S.fromJsonString(S.Tuple([S.String, S.String, S.String])))
const encodeFloorKey = S.encodeResult(S.fromJsonString(S.Tuple([S.String, S.String])))

const accumulateVote: {
  (votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>, tally: StyleVoteTally): void
  (tally: StyleVoteTally): (votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>) => void
} = dual(2, (votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>, tally: StyleVoteTally): void => {
  const key = Result.match(encodeVoteKey([tally.rule, tally.dimension, typeDiscriminatingValueKey(tally.value)]), {
    onFailure: defect,
    onSuccess: identity
  })
  const seen = MutableHashMap.get(votes, key)
  MutableHashMap.set(
    votes,
    key,
    O.isSome(seen) ? StyleVoteTally.make(Struct.assign(seen.value, { count: seen.value.count + tally.count })) : tally
  )
})

const accumulateFloor: {
  (floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>, floor: StyleFloorTally): void
  (floor: StyleFloorTally): (floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>) => void
} = dual(2, (floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>, floor: StyleFloorTally): void => {
  const key = Result.match(encodeFloorKey([floor.rule, floor.dimension]), { onFailure: defect, onSuccess: identity })
  const seen = MutableHashMap.get(floors, key)
  MutableHashMap.set(floors, key, O.isSome(seen) && seen.value.value >= floor.value ? seen.value : floor)
})

const accumulateObservations: {
  (
    votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>,
    floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>,
    rule: string,
    observations: Iterable<StyleObservation>
  ): void
  (
    floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>,
    rule: string,
    observations: Iterable<StyleObservation>
  ): (votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>) => void
} = dual(
  4,
  (
    votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>,
    floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>,
    rule: string,
    observations: Iterable<StyleObservation>
  ): void => {
    for (const observation of observations) {
      if (StyleVote.is(observation)) {
        accumulateVote(
          votes,
          StyleVoteTally.make({
            rule,
            count: 1,
            dimension: observation.dimension,
            value: observation.value,
            offset: observation.offset,
            length: observation.length,
            line: observation.line,
            character: observation.character
          })
        )
      } else {
        accumulateFloor(
          floors,
          StyleFloorTally.make({ rule, dimension: observation.dimension, value: observation.value })
        )
      }
    }
  }
)

const materializeEvidence: {
  (
    votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>,
    floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>
  ): StyleEvidence
  (
    floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>
  ): (votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>) => StyleEvidence
} = dual(
  2,
  (
    votes: MutableHashMap.MutableHashMap<string, StyleVoteTally>,
    floors: MutableHashMap.MutableHashMap<string, StyleFloorTally>
  ): StyleEvidence =>
    StyleEvidence.make({
      votes: votes.pipe(MutableHashMap.values, A.sort(byVoteOrder)),
      floors: floors.pipe(MutableHashMap.values, A.sort(byTallyOrder))
    })
)

const byTallyOrder = Order.make<{ readonly rule: string; readonly dimension: string }>(
  (a, b) => Order.String(a.rule, b.rule) || Order.String(a.dimension, b.dimension)
)

const byVoteOrder = Order.combine(
  byTallyOrder,
  Order.mapInput(Order.String, (tally: StyleVoteTally) => typeDiscriminatingValueKey(tally.value))
)

const byDescendingCount = Order.mapInput(Order.flip(Order.Number), (tally: StyleVoteTally) => tally.count)

/**
 * Per-dimension style evidence: what the observed sources say about each inferable `(rule, dimension)` — vote
 * histograms with first-seen positions, and measured floors.
 *
 * **Details**
 *
 * Evidence is a MONOID: {@link StyleEvidence.empty} is the identity and
 * {@link StyleEvidence.combine} is associative, so multi-file inference is
 * observe-per-file, merge, resolve — and the N-file loop stays the caller's
 * (no IO enters the package). `combine` normalizes: counts of the same
 * `(rule, dimension, value)` add, the left operand's first-seen position
 * wins, floors take the maximum, and the result is canonically sorted — so
 * every value `observe`/`combine`/`fromObservations` produces is canonical
 * and the monoid laws hold structurally over them.
 *
 * **Example** (Merge evidence from two sources)
 *
 * ```ts
 * import { StyleEvidence, StyleVoteTally } from "@beep/yaml/YamlLint";
 *
 * const source = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] });
 * const merged = StyleEvidence.combine(source, source);
 * merged.votes[0]?.count // => 4
 * ```
 *
 * @see {@link StyleEvidence.Encoded} for the `votes` and `floors` fields
 * @category models
 */
export class StyleEvidence extends S.Opaque<StyleEvidence, { readonly brand: unique symbol }>()(
  S.Struct({
    votes: S.Array(StyleVoteTally).pipe(
      S.annotateKey({
        description:
          "Accumulated option-choice counts and first-seen source positions used to resolve inferred lint settings"
      })
    ),
    floors: S.Array(StyleFloorTally).pipe(
      S.annotateKey({
        description:
          "Measured lower bounds per rule option, retained for inspection without resolving them into configuration"
      })
    )
  }).pipe(
    $I.annotate("StyleEvidence", {
      description:
        "Per-dimension style evidence: what the observed sources say about each inferable `(rule, dimension)` — vote histograms with first-seen positions, and measured floors."
    })
  )
) {
  /**
   * The monoid identity: no observations.
   *
   * **Example** (Inspect the identity evidence)
   *
   * ```ts
   * import { StyleEvidence } from "@beep/yaml/YamlLint";
   *
   * StyleEvidence.empty.votes.length // => 0
   * StyleEvidence.empty.floors.length // => 0
   * ```
   *
   * @category constants
   */
  static readonly empty: StyleEvidence = StyleEvidence.make({ votes: [], floors: [] })

  /**
   * Merge two bodies of evidence (associative; {@link StyleEvidence.empty}
   * is the identity). Vote counts add, the left operand's first-seen
   * position wins per spelling, floors take the maximum.
   *
   * **Example** (Add counts for the same observed spelling)
   *
   * ```ts
   * import { StyleEvidence, StyleVoteTally } from "@beep/yaml/YamlLint";
   *
   * const source = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] });
   * StyleEvidence.combine(source, source).votes[0]?.count // => 4
   * ```
   *
   * @category combinators
   */
  static readonly combine: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Add two tallies)
     *
     * ```ts
     * import { StyleEvidence, StyleVoteTally } from "@beep/yaml/YamlLint"
     *
     * const source = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] })
     * StyleEvidence.combine(source, source).votes[0]?.count // => 4
     * ```
     */
    (a: StyleEvidence, b: StyleEvidence): StyleEvidence
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Add two tallies in a pipe)
     *
     * ```ts
     * import { StyleEvidence, StyleVoteTally } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     *
     * const source = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] })
     * pipe(source, StyleEvidence.combine(source)).votes[0]?.count // => 4
     * ```
     */
    (b: StyleEvidence): (a: StyleEvidence) => StyleEvidence
  } = dual(2, (a: StyleEvidence, b: StyleEvidence): StyleEvidence => {
    const votes = MutableHashMap.empty<string, StyleVoteTally>()
    const floors = MutableHashMap.empty<string, StyleFloorTally>()
    for (const tally of a.votes) accumulateVote(votes, tally)
    for (const tally of b.votes) accumulateVote(votes, tally)
    for (const floor of a.floors) accumulateFloor(floors, floor)
    for (const floor of b.floors) accumulateFloor(floors, floor)
    return materializeEvidence(votes, floors)
  })

  /**
   * Build canonical evidence from one rule's raw observations — the
   * homomorphism from observation lists into the monoid
   * (`fromObservations(r, [...a, ...b])` equals
   * `combine(fromObservations(r, a), fromObservations(r, b))`). `observe`
   * uses it per rule; it is public so custom tooling can construct evidence
   * without a {@link LintContext}.
   *
   * **Example** (Tally custom-rule observations)
   *
   * ```ts
   * import { StyleEvidence } from "@beep/yaml/YamlLint";
   * import { StyleVote } from "@beep/yaml/YamlLintRule";
   *
   * const evidence = StyleEvidence.fromObservations("custom", [
   *   StyleVote.make({ dimension: "spacing", value: 2, offset: 0, length: 2, line: 0, character: 0 }),
   * ]);
   * evidence.votes[0]?.count // => 1
   * ```
   *
   * @category constructors
   */
  static readonly fromObservations: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Tally one vote)
     *
     * ```ts
     * import { StyleEvidence } from "@beep/yaml/YamlLint"
     * import { StyleVote } from "@beep/yaml/YamlLintRule"
     *
     * const vote = StyleVote.make({ dimension: "spacing", value: 2, offset: 0, length: 2, line: 0, character: 0 })
     * StyleEvidence.fromObservations("custom", [vote]).votes[0]?.count // => 1
     * ```
     */
    (rule: string, observations: Iterable<StyleObservation>): StyleEvidence
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Tally one vote in a pipe)
     *
     * ```ts
     * import { StyleEvidence } from "@beep/yaml/YamlLint"
     * import { StyleVote } from "@beep/yaml/YamlLintRule"
     * import { pipe } from "effect/Function"
     *
     * const vote = StyleVote.make({ dimension: "spacing", value: 2, offset: 0, length: 2, line: 0, character: 0 })
     * pipe("custom", StyleEvidence.fromObservations([vote])).votes[0]?.count // => 1
     * ```
     */
    (observations: Iterable<StyleObservation>): (rule: string) => StyleEvidence
  } = dual(2, (rule: string, observations: Iterable<StyleObservation>): StyleEvidence => {
    const votes = MutableHashMap.empty<string, StyleVoteTally>()
    const floors = MutableHashMap.empty<string, StyleFloorTally>()
    accumulateObservations(votes, floors, rule, observations)
    return materializeEvidence(votes, floors)
  })
}

export declare namespace StyleEvidence {
  /**
   * `StyleEvidence` as it is encoded.
   *
   * @see {@link StyleEvidence} for the schema that checks the `votes` and `floors` fields
   * @category models
   */
  export interface Encoded {
    readonly votes: ReadonlyArray<StyleVoteTally.Encoded>
    readonly floors: ReadonlyArray<StyleFloorTally.Encoded>
  }
}

/**
 * One strict-resolution conflict: a `(rule, dimension)` whose observed spellings disagree. `candidates` carries
 * every spelling with its count and first-seen position, ordered by count descending (dominant first).
 *
 * **Example** (Inspect a conflicting dimension)
 *
 * ```ts
 * import { StyleConflict, StyleVoteTally } from "@beep/yaml/YamlLint";
 *
 * const conflict = StyleConflict.make({
 *   rule: "quoted-strings", dimension: "quoteType", candidates: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })],
 * });
 * conflict.dimension // => "quoteType"
 * ```
 *
 * @see {@link StyleConflict.Encoded} for fields such as `rule` and `dimension`
 * @category models
 */
export class StyleConflict extends S.Opaque<StyleConflict, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: S.String.pipe(
      S.annotateKey({
        description: "Identifier of the lint rule whose observed option choices disagree"
      })
    ),
    dimension: S.String.pipe(
      S.annotateKey({
        description: "Rule option key with multiple conflicting observed choices"
      })
    ),
    candidates: S.Array(StyleVoteTally).pipe(
      S.annotateKey({
        description: "All conflicting option choices with counts and first-seen positions, ordered by descending count"
      })
    )
  }).pipe(
    $I.annotate("StyleConflict", {
      description:
        "One strict-resolution conflict: a `(rule, dimension)` whose observed spellings disagree. `candidates` carries every spelling with its count and first-seen position, ordered by count descending (dominant first)."
    })
  )
) {}

export declare namespace StyleConflict {
  /**
   * `StyleConflict` as it is encoded.
   *
   * @see {@link StyleConflict} for the schema that checks fields such as `rule` and `dimension`
   * @category models
   */
  export interface Encoded {
    readonly rule: string
    readonly dimension: string
    readonly candidates: ReadonlyArray<StyleVoteTally.Encoded>
  }
}

/**
 * Raised by strict config inference when observed evidence is not unanimous: carries every conflicting `(rule,
 * dimension)` as a structured StyleConflict — dimension, all spellings, counts and positions — never a collapsed
 * `reason` string (the structure-preserving-errors house rule). Unobserved dimensions never conflict: they fall
 * back to the base config's defaults.
 *
 * **Details**
 *
 * The `message` renders each candidate's first-seen position 1-based
 * (`line + 1:character + 1`) for human readers; the structured
 * {@link StyleVoteTally} `line`/`character` fields stay 0-based.
 *
 * **Example** (Inspect structured conflict evidence)
 *
 * ```ts
 * import { YamlStyleConflictError, StyleConflict } from "@beep/yaml/YamlLint";
 *
 * const conflict = StyleConflict.make({ rule: "quoted-strings", dimension: "quoteType", candidates: [] });
 * const error = YamlStyleConflictError.make({ conflicts: [conflict] });
 * error.conflicts[0]?.dimension // => "quoteType"
 * ```
 *
 * @see {@link YamlStyleConflictError.Encoded} for the `_tag` and `conflicts` fields
 * @category errors
 */
export class YamlStyleConflictError extends S.TaggedError<YamlStyleConflictError, { readonly brand: unique symbol }>(
  $I.id("YamlStyleConflictError")
)(
  "YamlStyleConflictError",
  {
    conflicts: S.Array(StyleConflict).pipe(
      S.annotateKey({
        description: "Every rule option with disagreeing observations that prevents strict configuration inference"
      })
    )
  },
  {
    description:
      "Raised by strict config inference when observed evidence is not unanimous: carries every conflicting `(rule, dimension)` as a structured StyleConflict — dimension, all spellings, counts and positions — never a collapsed `reason` string (the structure-preserving-errors house rule). Unobserved dimensions never conflict: they fall back to the base config's defaults."
  }
) {
  /**
   * Renders conflicts with spelling counts and human-readable first-seen positions.
   *
   * **Details**
   *
   * Positions in this message are 1-based; the structured tally fields remain 0-based.
   *
   * **Example** (Render a candidate position)
   *
   * ```ts
   * import { StyleConflict, StyleVoteTally, YamlStyleConflictError } from "@beep/yaml/YamlLint";
   *
   * const conflict = StyleConflict.make({
   *   rule: "quoted-strings", dimension: "quoteType", candidates: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })],
   * });
   * const error = YamlStyleConflictError.make({ conflicts: [conflict] });
   * error.message // => 'Conflicting style for quoted-strings.quoteType: "double" (2×, first at 1:1)'
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return pipe(
      this.conflicts,
      A.map(
        (conflict) =>
          `Conflicting style for ${conflict.rule}.${conflict.dimension}: ${pipe(
            conflict.candidates,
            A.map(
              (c) =>
                `${Result.match(encodeStyleCandidateJson(c.value), { onFailure: defect, onSuccess: identity })} (${c.count}×, first at ${c.line + 1}:${c.character + 1})`
            ),
            A.join(" vs ")
          )}`
      ),
      A.join("; ")
    )
  }
}

export declare namespace YamlStyleConflictError {
  /**
   * `YamlStyleConflictError` as it is encoded.
   *
   * @see {@link YamlStyleConflictError} for the schema that checks the `_tag` and `conflicts` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "YamlStyleConflictError"
    readonly conflicts: ReadonlyArray<StyleConflict.Encoded>
  }
}

const groupVotes = (
  evidence: StyleEvidence
): MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, Array<StyleVoteTally>>> => {
  const byRule = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<string, Array<StyleVoteTally>>>()
  for (const tally of evidence.votes) {
    byRule.pipe(
      MutableHashMap.get(tally.rule),
      O.match({
        onNone: () => {
          MutableHashMap.set(byRule, tally.rule, MutableHashMap.make([tally.dimension, [tally]]))
        },
        onSome: (dims) =>
          dims.pipe(
            MutableHashMap.get(tally.dimension),
            O.match({
              onNone: () => {
                MutableHashMap.set(dims, tally.dimension, [tally])
              },
              onSome: (tallies) => {
                tallies.push(tally)
              }
            })
          )
      })
    )
  }
  return byRule
}

const overlayConfig: {
  (
    base: YamlLintConfig,
    picks: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>
  ): YamlLintConfig
  (
    picks: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>
  ): (base: YamlLintConfig) => YamlLintConfig
} = dual(
  2,
  (
    base: YamlLintConfig,
    picks: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>
  ): YamlLintConfig => {
    const rules = R.fromEntries(R.toEntries(base.rules))
    for (const [ruleId, dims] of picks) {
      const entry = R.get(rules, ruleId)
      if (!O.exists(entry, (setting) => setting === "off")) R.assignProperty(rules, ruleId, mergeRuleEntry(entry, dims))
    }
    return YamlLintConfig.make({ rules })
  }
)

const mergeRuleEntry: {
  (
    entry: O.Option<YamlLintRuleSetting>,
    dims: MutableHashMap.MutableHashMap<string, string | number | boolean>
  ): Record<string, unknown>
  (
    dims: MutableHashMap.MutableHashMap<string, string | number | boolean>
  ): (entry: O.Option<YamlLintRuleSetting>) => Record<string, unknown>
} = dual(
  2,
  (
    entry: O.Option<YamlLintRuleSetting>,
    dims: MutableHashMap.MutableHashMap<string, string | number | boolean>
  ): Record<string, unknown> => {
    const merged: Record<string, unknown> = R.fromEntries(
      entry.pipe(
        O.match({ onNone: () => [], onSome: (setting) => (P.isObjectOrArray(setting) ? R.toEntries(setting) : []) })
      )
    )
    if (O.exists(entry, (setting) => setting === "warning")) R.assignProperty(merged, "severity", "warning")
    for (const [dimension, value] of dims) R.assignProperty(merged, dimension, value)
    return merged
  }
)

const setPick: {
  (
    picks: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>,
    ruleId: string,
    dimension: string,
    value: string | number | boolean
  ): void
  (
    ruleId: string,
    dimension: string,
    value: string | number | boolean
  ): (
    picks: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>
  ) => void
} = dual(
  4,
  (
    picks: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>,
    ruleId: string,
    dimension: string,
    value: string | number | boolean
  ): void => {
    picks.pipe(
      MutableHashMap.get(ruleId),
      O.match({
        onNone: () => {
          MutableHashMap.set(picks, ruleId, MutableHashMap.make([dimension, value]))
        },
        onSome: (dimPicks) => {
          MutableHashMap.set(dimPicks, dimension, value)
        }
      })
    )
  }
)

const observeContext: {
  (ctx: LintContext, rules: ReadonlyArray<YamlRule>): StyleEvidence
  (rules: ReadonlyArray<YamlRule>): (ctx: LintContext) => StyleEvidence
} = dual(2, (ctx: LintContext, rules: ReadonlyArray<YamlRule>): StyleEvidence => {
  const votes = MutableHashMap.empty<string, StyleVoteTally>()
  const floors = MutableHashMap.empty<string, StyleFloorTally>()
  for (const rule of rules) {
    if (P.isUndefined(rule.infer)) continue
    accumulateObservations(votes, floors, rule.id, rule.infer(ctx))
  }
  return materializeEvidence(votes, floors)
})

const resolveStrictEvidence: {
  (evidence: StyleEvidence, base: YamlLintConfig): Result.Result<YamlLintConfig, YamlStyleConflictError>
  (base: YamlLintConfig): (evidence: StyleEvidence) => Result.Result<YamlLintConfig, YamlStyleConflictError>
} = dual(2, (evidence: StyleEvidence, base: YamlLintConfig): Result.Result<YamlLintConfig, YamlStyleConflictError> => {
  const conflicts: Array<StyleConflict> = []
  const picks = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>()
  for (const [ruleId, dims] of groupVotes(evidence)) {
    for (const [dimension, tallies] of dims) {
      if (tallies.length > 1) {
        conflicts.push(
          StyleConflict.make({
            rule: ruleId,
            dimension,
            candidates: A.sort(tallies, byDescendingCount)
          })
        )
        continue
      }
      const soleTallyGroupVotesInserted = A.getUnsafe(tallies, 0)
      setPick(picks, ruleId, dimension, soleTallyGroupVotesInserted.value)
    }
  }
  if (A.isReadonlyArrayNonEmpty(conflicts)) return Result.fail(YamlStyleConflictError.make({ conflicts }))
  return Result.succeed(overlayConfig(base, picks))
})

const dominantTally = <T extends { readonly count: number }>(tallies: ReadonlyArray<T>): T => {
  let dominant = A.getUnsafe(tallies, 0)
  for (const tally of tallies) {
    if (tally.count > dominant.count) dominant = tally
  }
  return dominant
}

const resolveLenientEvidence: {
  (evidence: StyleEvidence, base: YamlLintConfig): YamlLintConfig
  (base: YamlLintConfig): (evidence: StyleEvidence) => YamlLintConfig
} = dual(2, (evidence: StyleEvidence, base: YamlLintConfig): YamlLintConfig => {
  const picks = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<string, string | number | boolean>>()
  for (const [ruleId, dims] of groupVotes(evidence)) {
    for (const [dimension, tallies] of dims) setPick(picks, ruleId, dimension, dominantTally(tallies).value)
  }
  return overlayConfig(base, picks)
})

/**
 * Plain lenient inference report containing inferred configuration and remaining diagnostics
 *
 * **Details**
 *
 * A lenient inference report: the inferred config plus the residual — the
 * diagnostics that config still produces on the observed text ("here is your
 * config, and the places that do not match it").
 *
 * **Example** (Validate a plain inference report)
 *
 * ```ts
 * import { YamlLint, YamlLintInference } from "@beep/yaml/YamlLint";
 * import * as S from "effect/Schema";
 *
 * const report = YamlLint.inferLenient("a: 1\n", YamlLint.builtins);
 * S.is(YamlLintInference)(report) // => true
 * ```
 *
 * @see {@link YamlLintInference.Encoded} for the `config` and `residual` fields
 * @category models
 */
export class YamlLintInference extends S.Opaque<YamlLintInference, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Lint configuration inferred from observed source style and the base settings. */
    config: YamlLintConfig,
    residual: S.Array(YamlLintDiagnostic).pipe(
      S.annotateKey({
        description: "Diagnostics that remain when the inferred configuration is applied to the observed text"
      })
    )
  }).pipe(
    $I.annotate("YamlLintInference", {
      description: "Plain lenient inference report containing inferred configuration and remaining diagnostics"
    })
  )
) {}

export declare namespace YamlLintInference {
  /**
   * `YamlLintInference` as it is encoded.
   *
   * @see {@link YamlLintInference} for the schema that checks the `config` and `residual` fields
   * @category models
   */
  export interface Encoded {
    readonly config: YamlLintConfig.Encoded
    readonly residual: ReadonlyArray<YamlLintDiagnostic.Encoded>
  }
}

const resolveSeverity = (entry: Exclude<YamlLintRuleSetting, "off">): YamlLintSeverity => {
  if (entry === "error" || entry === "warning") return entry
  return O.match(R.get(entry, "severity"), {
    onNone: () => "error",
    onSome: (severity) => (severity === "error" || severity === "warning" ? severity : "error")
  })
}

const byPosition = Order.make<YamlLintDiagnostic>(
  (a, b) => Order.Number(a.offset, b.offset) || Order.Number(a.length, b.length) || Order.String(a.rule, b.rule)
)

const runRule: {
  (ctx: LintContext, rule: YamlRule, config: YamlLintConfig, out: Array<YamlLintDiagnostic>): void
  (rule: YamlRule, config: YamlLintConfig, out: Array<YamlLintDiagnostic>): (ctx: LintContext) => void
} = dual(4, (ctx: LintContext, rule: YamlRule, config: YamlLintConfig, out: Array<YamlLintDiagnostic>): void => {
  const alwaysOn = isAlwaysOnRule(rule)
  const found = ruleSetting(rule, config)
  if (O.isNone(found) || found.value === "off") return
  const entry = found.value
  const severity = resolveSeverity(entry)
  const options = P.isObjectOrArray(entry) ? entry : undefined
  for (const diagnostic of rule.check(ctx, options)) {
    out.push(alwaysOn ? diagnostic : withSeverity(diagnostic, severity))
  }
})

const isAlwaysOnRule = (rule: YamlRule): boolean => rule.id === "parse-validity"

const ruleSetting: {
  (rule: YamlRule, config: YamlLintConfig): O.Option<YamlLintRuleSetting>
  (config: YamlLintConfig): (rule: YamlRule) => O.Option<YamlLintRuleSetting>
} = dual(2, (rule: YamlRule, config: YamlLintConfig): O.Option<YamlLintRuleSetting> =>
  isAlwaysOnRule(rule) ? O.some("error") : R.get(config.rules, rule.id)
)

const withSeverity: {
  (diagnostic: YamlLintDiagnostic, severity: YamlLintSeverity): YamlLintDiagnostic
  (severity: YamlLintSeverity): (diagnostic: YamlLintDiagnostic) => YamlLintDiagnostic
} = dual(2, (diagnostic: YamlLintDiagnostic, severity: YamlLintSeverity): YamlLintDiagnostic =>
  diagnostic.severity === severity ? diagnostic : YamlLintDiagnostic.make(Struct.assign(diagnostic, { severity }))
)

const runRules: {
  (ctx: LintContext, rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): ReadonlyArray<YamlLintDiagnostic>
  (rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): (ctx: LintContext) => ReadonlyArray<YamlLintDiagnostic>
} = dual(
  3,
  (ctx: LintContext, rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): ReadonlyArray<YamlLintDiagnostic> => {
    const out: Array<YamlLintDiagnostic> = []
    for (const rule of rules) runRule(ctx, rule, config, out)
    return A.sort(out, byPosition)
  }
)

/**
 * Lints YAML text against a rule set, applies the rules' non-overlapping
 * fixes, and infers a lint config from the style a corpus already follows.
 * Not instantiable.
 *
 * **Details**
 *
 * Pure and synchronous throughout — the lint engine is the pure half only:
 * strings in, diagnostics or a fixed string out. File discovery, config-file
 * loading and autofix-to-disk belong to a consumer's tier, not here.
 *
 * **Example** (Find and fix YAML spacing violations)
 *
 * ```ts
 * import { pipe } from "effect/Function"
 * import * as A from "effect/Array"
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 * import * as Result from "effect/Result";
 *
 * const text = "a:   1\nb: 2   \n";
 * const diagnostics = YamlLint.run(text, YamlLint.builtins, YamlLintConfig.default);
 * // A colon-spacing finding on line 0 and a trailing-spaces finding on line 1 (zero-based).
 * pipe(diagnostics, A.map((finding) => `${finding.rule}:${finding.line}`), A.join(", ")) // => "colon-spacing:0, trailing-spaces:1"
 * const fixed = YamlLint.fix(text, YamlLint.builtins, YamlLintConfig.default);
 * Result.getOrThrow(fixed) // => "a: 1\nb: 2\n"
 * ```
 *
 * @category programs
 */
export class YamlLint {
  private constructor() {}

  /**
   * The built-in rule catalog. Custom usage is array concatenation:
   * `YamlLint.run(text, [...YamlLint.builtins, myRule], config)`.
   *
   * **Example** (Find the always-on parse rule)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { YamlLint } from "@beep/yaml/YamlLint";
   *
   * A.some(YamlLint.builtins, (rule) => rule.id === "parse-validity") // => true
   * ```
   *
   * @category constants
   */
  static readonly builtins: ReadonlyArray<YamlRule> = builtinRules

  /**
   * Run `rules` over `text` under `config`, returning every finding sorted
   * by position.
   *
   * **Details**
   *
   * Document-driven rules see the FIRST document of the stream (matching
   * `Yaml.parse`; split the stream `Yaml.parseAll`-style to lint every
   * document), while token- and line-driven rules cover the full source —
   * see {@link LintContext}.
   *
   * A rule runs when its config entry is a severity or an options object;
   * `"off"` and absent entries skip it — except `parse-validity`, which is
   * always-on. The resolved severity (explicit-in-options, else the bare
   * literal, else `"error"`) overrides what the rule emitted, again except
   * for `parse-validity`, whose bridged engine diagnostics keep the
   * engine's own grading.
   *
   * - `text`: The YAML source to lint.
   * - `rules`: The rules to run, e.g. {@link YamlLint.builtins}.
   * - `config`: The {@link YamlLintConfig} choosing each rule's severity and options.
   *
   * Returns every finding, sorted by position.
   *
   * **Example** (Report a trailing-space finding)
   *
   * ```ts
   * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
   *
   * const config = YamlLintConfig.make({ rules: { "trailing-spaces": "warning" } });
   * const findings = YamlLint.run("a: 1   \n", YamlLint.builtins, config);
   * findings[0]?.rule // => "trailing-spaces"
   * findings[0]?.severity // => "warning"
   * ```
   *
   * @category validation
   */
  static readonly run: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Report trailing spaces)
     *
     * ```ts
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     *
     * const config = YamlLintConfig.make({ rules: { "trailing-spaces": "warning" } })
     * YamlLint.run("a: 1   \n", YamlLint.builtins, config)[0]?.rule // => "trailing-spaces"
     * ```
     */
    (text: string, rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): ReadonlyArray<YamlLintDiagnostic>
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Report trailing spaces in a pipe)
     *
     * ```ts
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     *
     * const config = YamlLintConfig.make({ rules: { "trailing-spaces": "warning" } })
     * pipe("a: 1   \n", YamlLint.run(YamlLint.builtins, config))[0]?.rule // => "trailing-spaces"
     * ```
     */
    (rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): (text: string) => ReadonlyArray<YamlLintDiagnostic>
  } = dual(
    3,
    (text: string, rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): ReadonlyArray<YamlLintDiagnostic> =>
      runRules(buildContext(text), rules, config)
  )

  /**
   * Run `rules` and apply every non-overlapping surgical fix, returning the
   * fixed text. Fails with {@link YamlParseError} when the FIRST document
   * of the stream has a fatal parse error — a document the engine cannot
   * compose is not safely fixable. The gate matches `Yaml.parse`'s scope:
   * later documents of a multi-document stream are not composed (split the
   * stream `Yaml.parseAll`-style to lint every document), though token- and
   * line-driven fixes still cover the full source. Fixes route exclusively through `YamlEdit.applyAll` (never a
   * reformat), so applying them is comment-safe by construction; when two
   * fixes overlap — or start at the same offset — the earlier one in
   * {@link YamlLint.run} order (position, then rule id) wins and the later
   * is dropped (its diagnostic remains reported by {@link YamlLint.run}).
   *
   * **Details**
   *
   * - `text`: The YAML source to fix.
   * - `rules`: The rules to run, e.g. {@link YamlLint.builtins}.
   * - `config`: The {@link YamlLintConfig} choosing each rule's severity and options.
   *
   * Returns A `Result` succeeding with the fixed text, or failing with {@link YamlParseError}.
   *
   * **Example** (Remove trailing spaces without reformatting)
   *
   * ```ts
   * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
   * import * as Result from "effect/Result";
   *
   * const config = YamlLintConfig.make({ rules: { "trailing-spaces": "error" } });
   * const fixed = YamlLint.fix("a: 1   \n", YamlLint.builtins, config);
   * Result.getOrThrow(fixed) // => "a: 1\n"
   * ```
   *
   * @category formatting
   */
  static readonly fix: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Remove trailing spaces)
     *
     * ```ts
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import * as Result from "effect/Result"
     *
     * const config = YamlLintConfig.make({ rules: { "trailing-spaces": "error" } })
     * Result.getOrThrow(YamlLint.fix("a: 1   \n", YamlLint.builtins, config)) // => "a: 1\n"
     * ```
     */
    (text: string, rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): Result.Result<string, YamlParseError>
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Remove trailing spaces in a pipe)
     *
     * ```ts
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     *
     * const config = YamlLintConfig.make({ rules: { "trailing-spaces": "error" } })
     * Result.getOrThrow(pipe("a: 1   \n", YamlLint.fix(YamlLint.builtins, config))) // => "a: 1\n"
     * ```
     */
    (rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): (text: string) => Result.Result<string, YamlParseError>
  } = dual(
    3,
    (text: string, rules: ReadonlyArray<YamlRule>, config: YamlLintConfig): Result.Result<string, YamlParseError> => {
      const gateAndRulesContext = buildContext(text)
      const fatalEvenWithUniqueKeysOff = A.filter(gateAndRulesContext.document.errors, (e) => isFatalCode(e.code))
      if (A.isReadonlyArrayNonEmpty(fatalEvenWithUniqueKeysOff)) {
        return Result.fail(YamlParseError.make({ diagnostics: fatalEvenWithUniqueKeysOff, input: text }))
      }
      const noFixes: ReadonlyArray<YamlEdit> = A.empty()
      const fixes = A.reduce(runRules(gateAndRulesContext, rules, config), noFixes, (accepted, diagnostic) => {
        const fix = diagnostic.fix
        if (P.isUndefined(fix)) return accepted
        const overlapsAccepted = A.some(
          accepted,
          (earlier) =>
            fix.offset === earlier.offset ||
            (fix.offset < earlier.offset + earlier.length && earlier.offset < fix.offset + fix.length)
        )
        return overlapsAccepted ? accepted : A.append(accepted, fix)
      })
      return Result.succeed(YamlEdit.applyAll(text, fixes))
    }
  )

  /**
   * Observe the style `text` already follows: run every rule's
   * optional `infer` hook over one eagerly-built context and merge the
   * observations into canonical {@link StyleEvidence}. Pure and total —
   * strings in, evidence out; observing N files is N `observe` calls merged
   * with {@link StyleEvidence.combine}, and the N-file loop stays the
   * caller's (no IO enters the package).
   *
   * **Example** (Observe style in an empty source)
   *
   * ```ts
   * import { YamlLint } from "@beep/yaml/YamlLint";
   *
   * const evidence = YamlLint.observe("", YamlLint.builtins);
   * evidence.votes.length // => 0
   * ```
   *
   * @category diagnostics
   */
  static readonly observe: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Observe an empty document)
     *
     * ```ts
     * import { YamlLint } from "@beep/yaml/YamlLint"
     *
     * YamlLint.observe("", YamlLint.builtins).votes.length // => 0
     * ```
     */
    (text: string, rules: ReadonlyArray<YamlRule>): StyleEvidence
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Observe an empty document in a pipe)
     *
     * ```ts
     * import { YamlLint } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     *
     * pipe("", YamlLint.observe(YamlLint.builtins)).votes.length // => 0
     * ```
     */
    (rules: ReadonlyArray<YamlRule>): (text: string) => StyleEvidence
  } = dual(2, (text: string, rules: ReadonlyArray<YamlRule>): StyleEvidence =>
    observeContext(buildContext(text), rules)
  )

  /**
   * Strict resolution: every OBSERVED dimension must be unanimous, and the
   * unanimous picks overlay `base` (default {@link YamlLintConfig.default})
   * into an exact config. Conflicting evidence fails with
   * {@link YamlStyleConflictError} naming every conflicting dimension, all
   * spellings, counts and first-seen positions. Unobserved is NOT
   * conflicting: a corpus with no comments says nothing about
   * `comments-spacing`, so that dimension falls back to `base` rather than
   * failing. A rule `base` sets to `"off"` stays off — an explicit disable
   * outranks inference.
   *
   * **Example** (Keep defaults for unobserved dimensions)
   *
   * ```ts
   * import { YamlLint, StyleEvidence } from "@beep/yaml/YamlLint";
   * import * as Result from "effect/Result";
   *
   * const resolved = YamlLint.resolveStrict(StyleEvidence.empty);
   * Result.getOrThrow(resolved).rules["line-length"] // => "error"
   * ```
   *
   * @category configuration
   */
  static readonly resolveStrict = (evidence: StyleEvidence): Result.Result<YamlLintConfig, YamlStyleConflictError> =>
    resolveStrictEvidence(evidence, YamlLintConfig.default)

  /**
   * Strict resolution over a chosen `base`: as {@link YamlLint.resolveStrict},
   * with `base` in place of {@link YamlLintConfig.default}.
   *
   * **Example** (Resolve over an empty base)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { YamlLint, YamlLintConfig, StyleEvidence } from "@beep/yaml/YamlLint";
   * import * as Result from "effect/Result";
   *
   * const resolved = YamlLint.resolveStrictWith(StyleEvidence.empty, YamlLintConfig.make({ rules: {} }));
   * R.size(Result.getOrThrow(resolved).rules) // => 0
   * ```
   *
   * @category configuration
   */
  static readonly resolveStrictWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Resolve no evidence strictly in a pipe)
     *
     * ```ts
     * import * as R from "effect/Record"
     * import { StyleEvidence, YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     *
     * const resolved = pipe(StyleEvidence.empty, YamlLint.resolveStrictWith(YamlLintConfig.make({ rules: {} })))
     * R.size(Result.getOrThrow(resolved).rules) // => 0
     * ```
     */
    (base: YamlLintConfig): (evidence: StyleEvidence) => Result.Result<YamlLintConfig, YamlStyleConflictError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Resolve no evidence strictly)
     *
     * ```ts
     * import * as R from "effect/Record"
     * import { StyleEvidence, YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import * as Result from "effect/Result"
     *
     * const resolved = YamlLint.resolveStrictWith(StyleEvidence.empty, YamlLintConfig.make({ rules: {} }))
     * R.size(Result.getOrThrow(resolved).rules) // => 0
     * ```
     */
    (evidence: StyleEvidence, base: YamlLintConfig): Result.Result<YamlLintConfig, YamlStyleConflictError>
  } = dual(2, (evidence: StyleEvidence, base: YamlLintConfig): Result.Result<YamlLintConfig, YamlStyleConflictError> =>
    resolveStrictEvidence(evidence, base)
  )

  /**
   * Lenient resolution: the dominant (plurality) spelling per observed
   * dimension overlays `base` (default {@link YamlLintConfig.default}); a
   * tie breaks deterministically to the first candidate in canonical
   * value order. Total — lenient resolution cannot fail; the places that do
   * not match the inferred config surface as the residual report (run the
   * lint with the inferred config, or use {@link YamlLint.inferLenient}).
   *
   * **Example** (Apply an observed quote preference)
   *
   * ```ts
   * import { YamlLint, StyleEvidence, StyleVoteTally } from "@beep/yaml/YamlLint";
   *
   * const evidence = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] });
   * const config = YamlLint.resolveLenient(evidence);
   * config.rules["quoted-strings"] // => {"quoteType":"double"}
   * ```
   *
   * @category configuration
   */
  static readonly resolveLenient = (evidence: StyleEvidence): YamlLintConfig =>
    resolveLenientEvidence(evidence, YamlLintConfig.default)

  /**
   * Lenient resolution over a chosen `base`: as {@link YamlLint.resolveLenient},
   * with `base` in place of {@link YamlLintConfig.default}.
   *
   * **Example** (Apply an observed quote preference)
   *
   * ```ts
   * import { YamlLint, YamlLintConfig, StyleEvidence, StyleVoteTally } from "@beep/yaml/YamlLint";
   *
   * const evidence = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] });
   * const config = YamlLint.resolveLenientWith(evidence, YamlLintConfig.make({ rules: {} }));
   * config.rules["quoted-strings"] // => {"quoteType":"double"}
   * ```
   *
   * @category configuration
   */
  static readonly resolveLenientWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Resolve a quote style leniently in a pipe)
     *
     * ```ts
     * import { StyleEvidence, StyleVoteTally, YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     *
     * const evidence = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] })
     * const config = pipe(evidence, YamlLint.resolveLenientWith(YamlLintConfig.make({ rules: {} })))
     * config.rules["quoted-strings"] // => {"quoteType":"double"}
     * ```
     */
    (base: YamlLintConfig): (evidence: StyleEvidence) => YamlLintConfig
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Resolve a quote style leniently)
     *
     * ```ts
     * import { StyleEvidence, StyleVoteTally, YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     *
     * const evidence = StyleEvidence.make({ votes: [StyleVoteTally.make({ rule: "quoted-strings", dimension: "quoteType", value: "double", count: 2, offset: 0, length: 3, line: 0, character: 0 })], floors: [] })
     * const config = YamlLint.resolveLenientWith(evidence, YamlLintConfig.make({ rules: {} }))
     * config.rules["quoted-strings"] // => {"quoteType":"double"}
     * ```
     */
    (evidence: StyleEvidence, base: YamlLintConfig): YamlLintConfig
  } = dual(2, (evidence: StyleEvidence, base: YamlLintConfig): YamlLintConfig => resolveLenientEvidence(evidence, base))

  /**
   * Single-text strict inference: `observe` then {@link YamlLint.resolveStrict}
   * in one step. Multi-file callers observe each file and merge with
   * {@link StyleEvidence.combine} before resolving.
   *
   * **Example** (Infer defaults from an empty source)
   *
   * ```ts
   * import { YamlLint } from "@beep/yaml/YamlLint";
   * import * as Result from "effect/Result";
   *
   * const inferred = YamlLint.inferStrict("", YamlLint.builtins);
   * Result.getOrThrow(inferred).rules["line-length"] // => "error"
   * ```
   *
   * @category configuration
   */
  static readonly inferStrict: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Infer a configuration strictly in a pipe)
     *
     * ```ts
     * import { YamlLint } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     *
     * Result.getOrThrow(pipe("", YamlLint.inferStrict(YamlLint.builtins))).rules["line-length"] // => "error"
     * ```
     */
    (rules: ReadonlyArray<YamlRule>): (text: string) => Result.Result<YamlLintConfig, YamlStyleConflictError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Infer a configuration strictly)
     *
     * ```ts
     * import { YamlLint } from "@beep/yaml/YamlLint"
     * import * as Result from "effect/Result"
     *
     * Result.getOrThrow(YamlLint.inferStrict("", YamlLint.builtins)).rules["line-length"] // => "error"
     * ```
     */
    (text: string, rules: ReadonlyArray<YamlRule>): Result.Result<YamlLintConfig, YamlStyleConflictError>
  } = dual(2, (text: string, rules: ReadonlyArray<YamlRule>): Result.Result<YamlLintConfig, YamlStyleConflictError> =>
    resolveStrictEvidence(YamlLint.observe(text, rules), YamlLintConfig.default)
  )

  /**
   * Single-text strict inference over a chosen `base`: as
   * {@link YamlLint.inferStrict}, with `base` in place of
   * {@link YamlLintConfig.default}.
   *
   * **Example** (Infer over an empty base)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
   * import * as Result from "effect/Result";
   *
   * const inferred = YamlLint.inferStrictWith("", YamlLint.builtins, YamlLintConfig.make({ rules: {} }));
   * R.size(Result.getOrThrow(inferred).rules) // => 0
   * ```
   *
   * @category configuration
   */
  static readonly inferStrictWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Infer strictly over a base in a pipe)
     *
     * ```ts
     * import * as R from "effect/Record"
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     *
     * const inferred = pipe("", YamlLint.inferStrictWith(YamlLint.builtins, YamlLintConfig.make({ rules: {} })))
     * R.size(Result.getOrThrow(inferred).rules) // => 0
     * ```
     */
    (
      rules: ReadonlyArray<YamlRule>,
      base: YamlLintConfig
    ): (text: string) => Result.Result<YamlLintConfig, YamlStyleConflictError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Infer strictly over a base)
     *
     * ```ts
     * import * as R from "effect/Record"
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import * as Result from "effect/Result"
     *
     * const inferred = YamlLint.inferStrictWith("", YamlLint.builtins, YamlLintConfig.make({ rules: {} }))
     * R.size(Result.getOrThrow(inferred).rules) // => 0
     * ```
     */
    (
      text: string,
      rules: ReadonlyArray<YamlRule>,
      base: YamlLintConfig
    ): Result.Result<YamlLintConfig, YamlStyleConflictError>
  } = dual(
    3,
    (
      text: string,
      rules: ReadonlyArray<YamlRule>,
      base: YamlLintConfig
    ): Result.Result<YamlLintConfig, YamlStyleConflictError> =>
      resolveStrictEvidence(YamlLint.observe(text, rules), base)
  )

  /**
   * Single-text lenient inference: `observe`, resolve dominant picks over
   * `base`, then run the lint with the inferred config — returning the
   * config AND the residual diagnostics it still produces ("here is your
   * config, and the places that do not match it"). One context serves both
   * the observation and the residual run. Multi-file callers compose the
   * primitives instead: observe each file, {@link StyleEvidence.combine},
   * {@link YamlLint.resolveLenient}, then {@link YamlLint.run} per file.
   *
   * **Example** (Inspect the residual lint report)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { YamlLint } from "@beep/yaml/YamlLint";
   *
   * const report = YamlLint.inferLenient("a: 1   \n", YamlLint.builtins);
   * A.some(report.residual, (finding) => finding.rule === "trailing-spaces") // => true
   * ```
   *
   * @category configuration
   */
  static readonly inferLenient: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Infer leniently in a pipe)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { YamlLint } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     *
     * const report = pipe("a: 1   \n", YamlLint.inferLenient(YamlLint.builtins))
     * A.some(report.residual, (finding) => finding.rule === "trailing-spaces") // => true
     * ```
     */
    (rules: ReadonlyArray<YamlRule>): (text: string) => YamlLintInference
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Infer leniently)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { YamlLint } from "@beep/yaml/YamlLint"
     *
     * const report = YamlLint.inferLenient("a: 1   \n", YamlLint.builtins)
     * A.some(report.residual, (finding) => finding.rule === "trailing-spaces") // => true
     * ```
     */
    (text: string, rules: ReadonlyArray<YamlRule>): YamlLintInference
  } = dual(2, (text: string, rules: ReadonlyArray<YamlRule>): YamlLintInference =>
    YamlLint.inferLenientWith(text, rules, YamlLintConfig.default)
  )

  /**
   * Single-text lenient inference over a chosen `base`: as
   * {@link YamlLint.inferLenient}, with `base` in place of
   * {@link YamlLintConfig.default}.
   *
   * **Example** (Infer leniently over an empty base)
   *
   * ```ts
   * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
   *
   * const report = YamlLint.inferLenientWith("a: 1\n", YamlLint.builtins, YamlLintConfig.make({ rules: {} }));
   * report.residual.length // => 0
   * ```
   *
   * @category configuration
   */
  static readonly inferLenientWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Infer leniently over a base in a pipe)
     *
     * ```ts
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     * import { pipe } from "effect/Function"
     *
     * const report = pipe("a: 1\n", YamlLint.inferLenientWith(YamlLint.builtins, YamlLintConfig.make({ rules: {} })))
     * report.residual.length // => 0
     * ```
     */
    (rules: ReadonlyArray<YamlRule>, base: YamlLintConfig): (text: string) => YamlLintInference
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Infer leniently over a base)
     *
     * ```ts
     * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
     *
     * const report = YamlLint.inferLenientWith("a: 1\n", YamlLint.builtins, YamlLintConfig.make({ rules: {} }))
     * report.residual.length // => 0
     * ```
     */
    (text: string, rules: ReadonlyArray<YamlRule>, base: YamlLintConfig): YamlLintInference
  } = dual(3, (text: string, rules: ReadonlyArray<YamlRule>, base: YamlLintConfig): YamlLintInference => {
    const ctx = buildContext(text)
    const config = resolveLenientEvidence(observeContext(ctx, rules), base)
    return YamlLintInference.make({ config, residual: runRules(ctx, rules, config) })
  })
}
