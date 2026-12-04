/**
 * Checks that model responses refer to the actual review input and keep warnings outside the set of proposed edits.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { RepoError } from "../../Cli.errors.ts"
import { docGotchas } from "./DocBlock.rules.ts"
import type { DocFinding, DocReviewTarget, DocVerdict } from "./DocLoopReview.schema.ts"
import { DocFindingKind, DocLensReport, DocVerdictReport } from "./DocLoopReview.schema.ts"

/**
 * Selects the source evidence shared with the documentation lens and its independent verifier.
 *
 * @category getters
 */
export const reviewEvidence = (target: DocReviewTarget): DocReviewTarget =>
  Struct.pick(target, ["id", "file", "line", "kind", "text", "code", "context", "categoryMissing"])

interface Span {
  readonly start: number
  readonly end: number
}

const overlaps =
  (span: Span) =>
  (other: Span): boolean =>
    span.start < other.end && span.end > other.start

/**
 * Whether the lens can propose changes to a target. Protected line comments stay in the code the reader can see.
 *
 * @category predicates
 */
export const isDocReviewTarget = (target: DocReviewTarget): boolean =>
  !(target.kind === "ProseComment" && /(?:^|\r?\n)[\t ]*\/\/[\t ]*hazard:/i.test(target.text))

const refusal = (message: string): RepoError => RepoError.make({ path: "docs loop", message })

const checkLensReport = S.decodeUnknownEffect(DocLensReport, { onExcessProperty: "error", errors: "all" })
const checkVerdictReport = S.decodeUnknownEffect(DocVerdictReport, { onExcessProperty: "error", errors: "all" })

const evidenceSpan = Effect.fn("DocLoop.evidenceSpan")(function* ({
  finding,
  target
}: {
  readonly finding: DocFinding
  readonly target: DocReviewTarget
}): Effect.fn.Return<Span, RepoError> {
  const text = target.text
  const first = Str.indexOf(finding.evidence)(text)
  if (
    Str.isEmpty(Str.trim(finding.evidence)) ||
    O.isNone(first) ||
    !O.contains(first.value)(Str.lastIndexOf(finding.evidence)(text))
  ) {
    return yield* refusal(`Finding "${finding.id}" must quote a unique, nonblank excerpt from "${finding.targetId}".`)
  }
  const span: Span = { start: first.value, end: first.value + finding.evidence.length }
  if (target.kind === "DocBlock" && A.some(docGotchas(text), overlaps(span))) {
    return yield* refusal(`Finding "${finding.id}" overlaps a protected Gotchas section.`)
  }
  return span
})

/**
 * Accepts a lens report only when all findings point at distinct, editable excerpts of known targets.
 *
 * @category programs
 */
export const validateDocFindings = Effect.fn("DocLoop.validateFindings")(function* (input: {
  readonly targets: ReadonlyArray<DocReviewTarget>
  readonly payload: unknown
}): Effect.fn.Return<ReadonlyArray<DocFinding>, RepoError> {
  const { findings } = yield* checkLensReport(input.payload).pipe(
    Effect.mapError((error) => refusal(`The documentation lens returned an invalid report. ${error.message}`))
  )
  const targetsById = MutableHashMap.empty<string, DocReviewTarget>()
  for (const target of input.targets) {
    if (MutableHashMap.has(targetsById, target.id)) return yield* refusal(`Duplicate review target "${target.id}".`)
    MutableHashMap.set(targetsById, target.id, target)
  }
  const reviewed = MutableHashMap.empty<string, ReadonlyArray<Span>>()
  const findingIds = MutableHashSet.empty<string>()
  for (const finding of findings) {
    if (MutableHashSet.has(findingIds, finding.id)) return yield* refusal(`Duplicate finding "${finding.id}".`)
    MutableHashSet.add(findingIds, finding.id)
    const target = MutableHashMap.get(targetsById, finding.targetId)
    if (O.isNone(target)) return yield* refusal(`Finding "${finding.id}" names unknown target "${finding.targetId}".`)
    if (!isDocReviewTarget(target.value)) return yield* refusal(`Finding "${finding.id}" targets a hazard comment.`)
    if (target.value.categoryOnly === true && !DocFindingKind.is.WrongCategory(finding.kind))
      return yield* refusal(`Finding "${finding.id}" is outside the target's category review.`)
    const span = yield* evidenceSpan({ finding, target: target.value })
    const prior = O.getOrElse(MutableHashMap.get(reviewed, finding.targetId), A.empty<Span>)
    if (A.some(prior, overlaps(span))) return yield* refusal(`Finding "${finding.id}" overlaps an earlier finding.`)
    MutableHashMap.set(reviewed, finding.targetId, A.append(prior, span))
  }
  return findings
})

/**
 * Returns one verdict per finding in the supplied finding order, or reports incomplete or ambiguous coverage.
 *
 * @category programs
 */
export const validateDocVerdicts = Effect.fn("DocLoop.validateVerdicts")(function* (input: {
  readonly findings: ReadonlyArray<DocFinding>
  readonly payload: unknown
}): Effect.fn.Return<ReadonlyArray<DocVerdict>, RepoError> {
  const { verdicts } = yield* checkVerdictReport(input.payload).pipe(
    Effect.mapError((error) => refusal(`The documentation verifier returned an invalid report. ${error.message}`))
  )
  const expected = MutableHashSet.fromIterable(A.map(input.findings, (finding) => finding.id))
  if (MutableHashSet.size(expected) !== input.findings.length) return yield* refusal("The findings have duplicate IDs.")
  const byFinding = MutableHashMap.empty<string, DocVerdict>()
  for (const verdict of verdicts) {
    if (!MutableHashSet.has(expected, verdict.findingId)) {
      return yield* refusal(`Verdict names unknown finding "${verdict.findingId}".`)
    }
    if (MutableHashMap.has(byFinding, verdict.findingId)) {
      return yield* refusal(`Duplicate verdict for finding "${verdict.findingId}".`)
    }
    MutableHashMap.set(byFinding, verdict.findingId, verdict)
  }
  return yield* Effect.forEach(
    input.findings,
    (finding) =>
      MutableHashMap.get(byFinding, finding.id).pipe(
        Effect.fromOption,
        Effect.mapError(() => refusal(`Missing verdict for finding "${finding.id}".`))
      ),
    { concurrency: 1 }
  )
})
