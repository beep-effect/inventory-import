/**
 * The repository's complexity gate for functions that the native audit exempts because they occur in tests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"

class AuditFunction extends S.Opaque<AuditFunction, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "Source file relative to the audit root" })),
    line: S.Int.pipe(S.annotateKey({ description: "First source line of the function" })),
    name: S.String.pipe(S.annotateKey({ description: "Function name reported by Fallow" })),
    cyclomatic: S.Int.pipe(S.annotateKey({ description: "Cyclomatic complexity of this function" })),
    cognitive: S.Int.pipe(S.annotateKey({ description: "Cognitive complexity of this function" })),
    introduced: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the audit attributes the finding to the change" })
    ),
    gate_exemption: S.String.pipe(
      S.annotateKey({ description: "Native gate exemption when one applies" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe($I.annotate("AuditFunction", { description: "A function in the native Fallow audit" }))
) {}

// literal-case: Fallow writes its rule ids in kebab case.
const FunctionRule = LiteralKit([
  "high-cyclomatic-complexity",
  "high-cognitive-complexity",
  "high-crap-score",
  "long-file"
]).pipe($I.annotate("FunctionRule", { description: "A health rule whose finding measures a function or a file" }))

// The list is closed, so a rule Fallow adds or renames fails the read instead of passing the gate unread.
// literal-case: Fallow writes its rule ids in kebab case.
const HealthRule = LiteralKit([
  ...FunctionRule.literals,
  "invalid-threshold-override",
  "css-token-drift",
  "css-duplicate-block",
  "css-selector-complexity",
  "css-dead-surface",
  "css-broken-reference",
  "prop-drilling",
  "untested-file",
  "untested-export"
]).pipe($I.annotate("HealthRule", { description: "A rule of the native audit's health section" }))

const isFunctionRule = S.is(FunctionRule)
const decodeFunctions = S.decodeUnknownEffect(S.Array(AuditFunction))

class HealthFinding extends S.Opaque<HealthFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: HealthRule.pipe(S.annotateKey({ description: "The rule the finding breaks" })),
    details: S.Unknown.pipe(
      S.annotateKey({ description: "What the rule measured: a function's measurements under a function rule" })
    )
  }).pipe($I.annotate("HealthFinding", { description: "One broken rule of the health section" }))
) {}

class AuditLimits extends S.Opaque<AuditLimits, { readonly brand: unique symbol }>()(
  S.Struct({
    max_cyclomatic_threshold: S.Int.pipe(S.annotateKey({ description: "Configured inclusive cyclomatic maximum" })),
    max_cognitive_threshold: S.Int.pipe(S.annotateKey({ description: "Configured inclusive cognitive maximum" }))
  }).pipe($I.annotate("AuditLimits", { description: "The complexity limits used by this audit" }))
) {}

class AuditHealth extends S.Opaque<AuditHealth, { readonly brand: unique symbol }>()(
  S.Struct({
    findings: S.Array(HealthFinding).pipe(
      S.annotateKey({ description: "One finding for each rule a function, a file or a style breaks" })
    ),
    summary: AuditLimits.pipe(S.annotateKey({ description: "Limits resolved by Fallow for this run" }))
  }).pipe($I.annotate("AuditHealth", { description: "The native audit's health section" }))
) {}

class FunctionAudit extends S.Opaque<FunctionAudit, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Fallow writes its native report kind as the lowercase string "audit".
    kind: S.Literal("audit").pipe(S.annotateKey({ description: "A native Fallow audit report" })),
    health: AuditHealth.pipe(S.annotateKey({ description: "Function measurements and attribution" }))
  }).pipe($I.annotate("FunctionAudit", { description: "The native audit consumed by the test-function gate" }))
) {}

/**
 * Fail on each introduced test function whose cyclomatic or cognitive measurement exceeds the configured maximum.
 *
 * **Details**
 *
 * Fallow reports a function once for each limit it exceeds, with every measurement on each finding. The gate prints
 * the function once.
 *
 * @category programs
 */
export const fallowTestsStep = Effect.fn("Ci.fallowTests")(function* (
  file: string
): Effect.fn.Return<void, RepoError | CheckFailed, Repo> {
  const repo = yield* Repo
  const { health } = yield* repo.json(FunctionAudit)(repo.resolve(repo.root, file))
  const { max_cyclomatic_threshold: cyclomatic, max_cognitive_threshold: cognitive } = health.summary
  const measured = A.filter(health.findings, (finding) => isFunctionRule(finding.rule))
  const functions = yield* decodeFunctions(A.map(measured, (finding) => finding.details)).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: file, message: `Fallow's function measurements could not be read: ${cause.message}` })
    )
  )
  const blockers = A.filter(
    functions,
    (finding) =>
      finding.introduced &&
      O.contains(finding.gate_exemption, "test-file") &&
      (finding.cyclomatic > cyclomatic || finding.cognitive > cognitive)
  )
  if (A.isReadonlyArrayEmpty(blockers)) return
  const lines = A.map(
    blockers,
    (finding) =>
      `${finding.path}:${finding.line} ${finding.name} (introduced test function): cyclomatic ${finding.cyclomatic}/${cyclomatic}, cognitive ${finding.cognitive}/${cognitive}`
  )
  for (const line of A.dedupe(lines)) yield* Console.error(line)
  return yield* CheckFailed.make({})
})
