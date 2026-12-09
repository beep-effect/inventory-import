import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import type { YamlLintRuleSetting, YamlStyleConflictError } from "@beep/yaml/YamlLint"
import { StyleEvidence, YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
import type { LintContext } from "@beep/yaml/YamlLintRule"
import { YamlLintDiagnostic, YamlRule } from "@beep/yaml/YamlLintRule"

/** Positional subset-match expectation for one diagnostic. */
export interface ExpectedDiagnostic {
  readonly character?: number
  readonly length?: number
  readonly line: number
  readonly messageIncludes?: string
  readonly severity?: "error" | "warning"
}

/** One rule fixture: input → expected diagnostics (→ fixed output). */
export interface RuleFixture {
  readonly expected: ReadonlyArray<ExpectedDiagnostic>
  /**
   * Declares the input DELIBERATELY broken: the harness otherwise fails any
   * fixture whose input carries parse-validity errors, because an
   * expectation against a rejected document asserts nothing (the vacuous-
   * fixture trap). The guard is bidirectional — an opted-out fixture whose
   * input actually parses cleanly fails too, so opt-outs cannot go stale.
   */
  readonly expectsParseErrors?: boolean
  /** Expected `YamlLint.fix` output; present only when the rule fixes this shape. */
  readonly fixed?: string
  readonly input: string
  readonly name: string
  /** Config entry for the rule (defaults to `"error"`). */
  readonly setting?: YamlLintRuleSetting
}

/**
 * Resolve a built-in rule by id, throwing a named error when absent — the
 * ONE lookup every rule test file shares, so a missing builtin fails the
 * test that uses it instead of surfacing as a module-collection error.
 */
export function builtin(id: string): YamlRule {
  return O.getOrThrowWith(
    A.findFirst(YamlLint.builtins, (r) => r.id === id),
    () => Error(`builtin rule "${id}" is not in YamlLint.builtins`)
  )
}

const configFor: {
  (fixture: RuleFixture): (rule: YamlRule) => YamlLintConfig
  (rule: YamlRule, fixture: RuleFixture): YamlLintConfig
} = dual(2, (rule: YamlRule, fixture: RuleFixture): YamlLintConfig =>
  rule.id === "parse-validity"
    ? YamlLintConfig.make({ rules: {} })
    : O.match(O.fromUndefinedOr(fixture.setting), {
        onNone: () => YamlLintConfig.make({ rules: { [rule.id]: "error" } }),
        onSome: (setting: YamlLintRuleSetting) => YamlLintConfig.make({ rules: { [rule.id]: setting } })
      })
)

const ruleFindings: {
  (fixture: RuleFixture, impl: YamlRule): (rule: YamlRule) => ReadonlyArray<YamlLintDiagnostic>
  (rule: YamlRule, fixture: RuleFixture, impl: YamlRule): ReadonlyArray<YamlLintDiagnostic>
} = dual(3, (rule: YamlRule, fixture: RuleFixture, impl: YamlRule): ReadonlyArray<YamlLintDiagnostic> =>
  A.filter(YamlLint.run(fixture.input, [impl], configFor(rule, fixture)), (d) => d.rule === rule.id)
)

/** Register the uniform fixture suite (and mutation proofs) for one rule. */
export const testRule: {
  (fixtures: ReadonlyArray<RuleFixture>): (rule: YamlRule) => void
  (rule: YamlRule, fixtures: ReadonlyArray<RuleFixture>): void
} = dual(2, (rule: YamlRule, fixtures: ReadonlyArray<RuleFixture>): void => {
  describe(`rule ${rule.id}`, () => {
    for (const fixture of fixtures) {
      it(fixture.name, () => {
        const parseErrors = A.filter(
          YamlLint.run(
            fixture.input,
            A.filter(YamlLint.builtins, (r) => r.id === "parse-validity"),
            YamlLintConfig.make({ rules: {} })
          ),
          (d) => d.severity === "error"
        )
        if (fixture.expectsParseErrors === true) {
          assert.isAbove(parseErrors.length, 0, "fixture declares parse errors but its input parses cleanly")
        } else {
          assert.strictEqual(
            parseErrors.length,
            0,
            `fixture input must parse cleanly (or declare expectsParseErrors), since an expectation against a rejected document asserts nothing: ${A.join(
              A.map(parseErrors, (d) => `${d.line}:${d.character} ${d.message}`),
              " | "
            )}`
          )
        }
        const diagnostics = ruleFindings(rule, fixture, rule)
        assert.strictEqual(
          diagnostics.length,
          fixture.expected.length,
          `expected ${fixture.expected.length} diagnostic(s), got ${diagnostics.length}: ${A.join(
            A.map(diagnostics, (d) => `${d.line}:${d.character} ${d.message}`),
            " | "
          )}`
        )
        A.forEach(fixture.expected, (expected, i) => {
          const actual = diagnostics[i]
          assert.isDefined(actual)
          assert.strictEqual(actual.line, expected.line, `diagnostic ${i} line`)
          if (P.isNotUndefined(expected.character)) {
            assert.strictEqual(actual.character, expected.character, `diagnostic ${i} character`)
          }
          if (P.isNotUndefined(expected.length)) {
            assert.strictEqual(actual.length, expected.length, `diagnostic ${i} length`)
          }
          if (P.isNotUndefined(expected.severity)) {
            assert.strictEqual(actual.severity, expected.severity, `diagnostic ${i} severity`)
          }
          if (P.isNotUndefined(expected.messageIncludes)) {
            assert.include(actual.message, expected.messageIncludes, `diagnostic ${i} message`)
          }
          assert.isAtLeast(actual.offset, 0, `diagnostic ${i} span must start inside the document`)
          assert.isAtMost(
            actual.offset + actual.length,
            fixture.input.length,
            `diagnostic ${i} span must end inside the document`
          )
        })
        if (P.isNotUndefined(fixture.fixed)) {
          const result = YamlLint.fix(fixture.input, [rule], configFor(rule, fixture))
          assertSuccess(result, fixture.fixed)
          if (Result.isSuccess(result)) {
            assert.strictEqual(result.success, fixture.fixed)
          }
        }
      })
    }

    it("mutation proof: the dead-rule mutant fails the fixture set", () => {
      const dead = YamlRule.make({
        id: rule.id,
        check: dual(2, (_ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> => [])
      })
      const discriminates = A.some(
        fixtures,
        (fixture) => fixture.expected.length !== ruleFindings(rule, fixture, dead).length
      )
      assert.isTrue(discriminates, "at least one fixture must expect a diagnostic, or a dead rule passes the whole set")
    })

    const fixing = A.filter(fixtures, (f) => P.isNotUndefined(f.fixed) && f.fixed !== f.input)
    if (fixing.length > 0) {
      it("mutation proof: the unfixing mutant fails the fixed expectations", () => {
        const unfixing = YamlRule.make({
          id: rule.id,
          check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> =>
            A.map([...rule.check(ctx, options)], ({ fix: _fix, ...rest }) => YamlLintDiagnostic.make(rest))
          )
        })
        const discriminates = A.some(fixing, (fixture) => {
          const result = YamlLint.fix(fixture.input, [unfixing], configFor(rule, fixture))
          return Result.isSuccess(result) && result.success !== fixture.fixed
        })
        assert.isTrue(discriminates, "stripping fixes must change some fixture's fixed output")
      })
    }
  })
})

/** Expected strict-resolution outcome for one rule over an EMPTY base config. */
export type InferenceExpectation =
  | { readonly kind: "options"; readonly options: Record<string, unknown> }
  | { readonly kind: "none" }
  | { readonly kind: "conflict"; readonly dimension: string; readonly values: ReadonlyArray<unknown> }

/**
 * One inference fixture: N inputs observed and merged (the multi-file
 * evidence path) → the strict outcome, an optional explicit lenient pick
 * (required for conflict fixtures that assert a dominant), and optional
 * expected floors.
 */
export interface InferenceFixture {
  /** Expected floor values carried in the evidence for this rule. */
  readonly floors?: Record<string, number>
  readonly inputs: ReadonlyArray<string>
  /** Expected lenient entry; defaults to the strict outcome for non-conflict fixtures. */
  readonly lenient?: Record<string, unknown>
  readonly name: string
  readonly strict: InferenceExpectation
}

const emptyBase = YamlLintConfig.make({ rules: {} })

const evidenceFor: {
  (inputs: ReadonlyArray<string>): (impl: YamlRule) => StyleEvidence
  (impl: YamlRule, inputs: ReadonlyArray<string>): StyleEvidence
} = dual(2, (impl: YamlRule, inputs: ReadonlyArray<string>): StyleEvidence =>
  A.reduce(inputs, StyleEvidence.empty, (acc, input) => StyleEvidence.combine(acc, YamlLint.observe(input, [impl])))
)

type StrictResolution = Result.Result<YamlLintConfig, YamlStyleConflictError>
type ConflictExpectation = Extract<InferenceExpectation, { readonly kind: "conflict" }>
type StyleConflictCandidate = YamlStyleConflictError["conflicts"][number]["candidates"][number]

const assertFloors: {
  (rule: YamlRule, evidence: StyleEvidence, floors: Record<string, number>): void
  (evidence: StyleEvidence, floors: Record<string, number>): (rule: YamlRule) => void
} = dual(3, (rule: YamlRule, evidence: StyleEvidence, floors: Record<string, number>): void => {
  for (const [dimension, value] of R.toEntries(floors)) {
    const floor = O.getOrUndefined(A.findFirst(evidence.floors, (f) => f.rule === rule.id && f.dimension === dimension))
    assert.isDefined(floor, `expected a floor for ${rule.id}.${dimension}`)
    assert.strictEqual(floor?.value, value, `floor ${rule.id}.${dimension}`)
  }
})

const assertRealOccurrence: {
  (inputs: ReadonlyArray<string>, candidate: StyleConflictCandidate): void
  (candidate: StyleConflictCandidate): (inputs: ReadonlyArray<string>) => void
} = dual(2, (inputs: ReadonlyArray<string>, candidate: StyleConflictCandidate): void => {
  assert.isAtLeast(candidate.count, 1, "every named spelling carries a real occurrence count")
  assert.isAtLeast(candidate.offset, 0, "every named spelling carries a real occurrence position")
  assert.isTrue(
    A.some(inputs, (input) => candidate.offset <= input.length),
    "candidate position must fall inside an observed input"
  )
})

const assertStrictConflict: {
  (rule: YamlRule, fixture: InferenceFixture, expectation: ConflictExpectation, strict: StrictResolution): void
  (fixture: InferenceFixture, expectation: ConflictExpectation, strict: StrictResolution): (rule: YamlRule) => void
} = dual(
  4,
  (rule: YamlRule, fixture: InferenceFixture, expectation: ConflictExpectation, strict: StrictResolution): void => {
    assertFailure(strict, strict.pipe(Result.flip, Result.getOrThrow))
    if (!Result.isFailure(strict)) return
    const conflict = O.getOrUndefined(
      A.findFirst(strict.failure.conflicts, (c) => c.rule === rule.id && c.dimension === expectation.dimension)
    )
    assert.isDefined(conflict, `expected a conflict on ${rule.id}.${expectation.dimension}`)
    if (P.isUndefined(conflict)) return
    assert.sameDeepMembers(
      A.map(conflict.candidates, (c) => c.value),
      [...expectation.values],
      "conflicting spellings"
    )
    for (const candidate of conflict.candidates) assertRealOccurrence(fixture.inputs, candidate)
  }
)

const assertStrictResolved: {
  (rule: YamlRule, expectation: InferenceExpectation, strict: StrictResolution): void
  (expectation: InferenceExpectation, strict: StrictResolution): (rule: YamlRule) => void
} = dual(3, (rule: YamlRule, expectation: InferenceExpectation, strict: StrictResolution): void => {
  assertSuccess(strict, Result.getOrThrow(strict))
  if (!Result.isSuccess(strict)) return
  if (expectation.kind === "options") {
    assert.deepStrictEqual(strict.success.rules[rule.id], expectation.options)
  } else {
    assert.isUndefined(strict.success.rules[rule.id], "unobserved must fall back to defaults, not infer")
  }
})

const assertLenient: {
  (rule: YamlRule, fixture: InferenceFixture, evidence: StyleEvidence): void
  (fixture: InferenceFixture, evidence: StyleEvidence): (rule: YamlRule) => void
} = dual(3, (rule: YamlRule, fixture: InferenceFixture, evidence: StyleEvidence): void => {
  const lenient = YamlLint.resolveLenientWith(evidence, emptyBase)
  const expectation = fixture.strict
  if (P.isNotUndefined(fixture.lenient)) {
    assert.deepStrictEqual(lenient.rules[rule.id], fixture.lenient, "the fixture's explicit lenient pick")
  } else if (expectation.kind === "options") {
    assert.deepStrictEqual(
      lenient.rules[rule.id],
      expectation.options,
      "lenient must agree with the strict outcome: unanimity implies the dominant IS the unanimous"
    )
  } else if (expectation.kind === "none") {
    assert.isUndefined(
      lenient.rules[rule.id],
      "lenient must agree with the strict outcome: unanimity implies the dominant IS the unanimous"
    )
  }
})

const checkInferenceFixture: {
  (rule: YamlRule, fixture: InferenceFixture): void
  (fixture: InferenceFixture): (rule: YamlRule) => void
} = dual(2, (rule: YamlRule, fixture: InferenceFixture): void => {
  const evidence = evidenceFor(rule, fixture.inputs)
  if (P.isNotUndefined(fixture.floors)) assertFloors(rule, evidence, fixture.floors)
  const expectation = fixture.strict
  const strict = YamlLint.resolveStrictWith(evidence, emptyBase)
  if (expectation.kind === "conflict") assertStrictConflict(rule, fixture, expectation, strict)
  else assertStrictResolved(rule, expectation, strict)
  assertLenient(rule, fixture, evidence)
})

/**
 * Register the uniform inference fixture suite (and the dead-infer mutation
 * proof) for one rule — the inference analog of {@link testRule}, so the
 * inferable rules cannot drift into bespoke dialects of "tested" either.
 */
export const testRuleInference: {
  (fixtures: ReadonlyArray<InferenceFixture>): (rule: YamlRule) => void
  (rule: YamlRule, fixtures: ReadonlyArray<InferenceFixture>): void
} = dual(2, (rule: YamlRule, fixtures: ReadonlyArray<InferenceFixture>): void => {
  describe(`rule ${rule.id} inference`, () => {
    for (const fixture of fixtures) {
      it(fixture.name, () => checkInferenceFixture(rule, fixture))
    }

    it("mutation proof: the dead-infer mutant fails the fixture set", () => {
      const dead = YamlRule.make({ id: rule.id, check: rule.check, infer: () => [] })
      const discriminates = A.some(fixtures, (fixture) => {
        const evidence = evidenceFor(dead, fixture.inputs)
        if (P.isNotUndefined(fixture.floors) && R.keys(fixture.floors).length > 0 && evidence.floors.length === 0) {
          return true
        }
        const strict = YamlLint.resolveStrictWith(evidence, emptyBase)
        if (fixture.strict.kind === "conflict") return Result.isSuccess(strict)
        if (fixture.strict.kind === "options") {
          return Result.isSuccess(strict) && P.isUndefined(strict.success.rules[rule.id])
        }
        return false
      })
      assert.isTrue(
        discriminates,
        "at least one fixture must expect inferred options, a conflict or a floor — a dead infer hook passes the set otherwise"
      )
    })
  })
})
