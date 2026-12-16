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

import type { RepoError } from "../../Cli.errors.ts"
import { CheckFailed } from "../../Cli.errors.ts"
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
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("AuditFunction", { description: "A function in the native Fallow audit" }))
) {}

class AuditLimits extends S.Opaque<AuditLimits, { readonly brand: unique symbol }>()(
  S.Struct({
    max_cyclomatic_threshold: S.Int.pipe(S.annotateKey({ description: "Configured inclusive cyclomatic maximum" })),
    max_cognitive_threshold: S.Int.pipe(S.annotateKey({ description: "Configured inclusive cognitive maximum" }))
  }).pipe($I.annotate("AuditLimits", { description: "The complexity limits used by this audit" }))
) {}

class AuditComplexity extends S.Opaque<AuditComplexity, { readonly brand: unique symbol }>()(
  S.Struct({
    findings: S.Array(AuditFunction).pipe(S.annotateKey({ description: "Functions exceeding a health threshold" })),
    summary: AuditLimits.pipe(S.annotateKey({ description: "Limits resolved by Fallow for this run" }))
  }).pipe($I.annotate("AuditComplexity", { description: "The native audit's complexity section" }))
) {}

class FunctionAudit extends S.Opaque<FunctionAudit, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Fallow writes its native report kind as the lowercase string "audit".
    kind: S.Literal("audit").pipe(S.annotateKey({ description: "A native Fallow audit report" })),
    complexity: AuditComplexity.pipe(S.annotateKey({ description: "Function measurements and attribution" }))
  }).pipe($I.annotate("FunctionAudit", { description: "The native audit consumed by the test-function gate" }))
) {}

/**
 * Fail on each introduced test function whose cyclomatic or cognitive measurement exceeds the configured maximum.
 *
 * @category programs
 */
export const fallowTestsStep = Effect.fn("Ci.fallowTests")(function* (
  file: string
): Effect.fn.Return<void, RepoError | CheckFailed, Repo> {
  const repo = yield* Repo
  const { complexity } = yield* repo.json(FunctionAudit)(repo.resolve(repo.root, file))
  const { max_cyclomatic_threshold: cyclomatic, max_cognitive_threshold: cognitive } = complexity.summary
  const blockers = A.filter(
    complexity.findings,
    (finding) =>
      finding.introduced &&
      O.contains(finding.gate_exemption, "test-file") &&
      (finding.cyclomatic > cyclomatic || finding.cognitive > cognitive)
  )
  if (A.isReadonlyArrayEmpty(blockers)) return
  for (const finding of blockers) {
    yield* Console.error(
      `${finding.path}:${finding.line} ${finding.name} (introduced test function): cyclomatic ${finding.cyclomatic}/${cyclomatic}, cognitive ${finding.cognitive}/${cognitive}`
    )
  }
  return yield* CheckFailed.make({})
})
