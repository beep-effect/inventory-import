/**
 * Calculate a loop proposal from assessed replay candidates and the current Witness generation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepositoryName } from "@beep/agent-record-model/Common"
import { ObjectKey } from "@beep/agent-record-model/Evidence"
import { ChangeKind, LoopProposal, Measure, loopBar, quotesSession } from "@beep/agent-record-model/LoopProposal"
import type { ReplayCandidate } from "@beep/agent-record-model/ReplayCandidate"
import { candidateKey } from "@beep/agent-record-model/ReplayCandidate"
import type { SessionKey, WitnessSession } from "@beep/agent-record-model/Witness"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const Pattern = S.String.check(S.isPattern(/^[^\r\n]{1,200}$/)).pipe(
  $I.annotate("Pattern", { description: "One line in the assessing agent's words" })
)

class CaseAssessment extends S.Opaque<CaseAssessment, { readonly brand: unique symbol }>()(
  S.Struct({
    key: ObjectKey.pipe(S.annotateKey({ description: "The stored replay candidate assessed" })),
    pattern: Pattern.pipe(S.annotateKey({ description: "The failure pattern observed in that candidate" }))
  }).pipe($I.annotate("CaseAssessment", { description: "A private assessment of one replay candidate" }))
) {}

/**
 * The assessing agent's private input to the loop
 *
 * **Details**
 *
 * The runner derives counts and dates from the evidence.
 *
 * @see {@link LoopAssessment.Encoded} for fields such as `kind` and `path`
 * @category models
 */
export class LoopAssessment extends S.Opaque<LoopAssessment, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: ChangeKind.pipe(S.annotateKey({ description: "The kind of change prepared" })),
    path: S.NonEmptyString.pipe(S.annotateKey({ description: "The repository path of the prepared change" })),
    expects: Measure.pipe(S.annotateKey({ description: "Which outcome the change is expected to improve" })),
    pattern: Pattern.pipe(S.annotateKey({ description: "The assessed pattern addressed by the prepared change" })),
    cases: S.Array(CaseAssessment).pipe(
      S.annotateKey({ description: "Private observations keyed by replay candidate" })
    )
  }).pipe($I.annotate("LoopAssessment", { description: "The assessing agent's private input to the loop" }))
) {
  static readonly decodeEffect = S.decodeEffect(LoopAssessment)
  static readonly FromJson = S.fromJsonString(LoopAssessment).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace LoopAssessment {
  /**
   * The assessment as it is read from the private file.
   *
   * @see {@link LoopAssessment} for the schema that checks fields such as `kind` and `path`
   * @category models
   */
  export interface Encoded {
    readonly kind: ChangeKind.Encoded
    readonly path: string
    readonly expects: Measure.Encoded
    readonly pattern: string
    readonly cases: ReadonlyArray<{ readonly key: ObjectKey.Encoded; readonly pattern: string }>
  }
}

const sessionId = (session: Pick<SessionKey, "harness" | "sessionId">) => `${session.harness}:${session.sessionId}`
const sameSegments = (input: { readonly witnessed: ReadonlyArray<string>; readonly stored: ReadonlyArray<string> }) =>
  input.witnessed.length === input.stored.length &&
  A.every(input.witnessed, (segment, index) => segment === input.stored[index])

const only = <T>(rows: ReadonlyArray<T>) => (rows.length === 1 ? A.head(rows) : O.none<T>())

/**
 * Whole elapsed days between the first and last witnessed dates.
 *
 * @category getters
 */
export const loopSpanDays = (dates: ReadonlyArray<DateTime.Utc>): number => {
  const times = A.sort(dates, DateTime.Order)
  return O.all({ first: A.head(times), last: A.last(times) }).pipe(
    O.map(({ first, last }) => Math.floor(first.pipe(DateTime.distance(last), Duration.toDays))),
    O.getOrElse(() => 0)
  )
}

/**
 * Bind distinct replay candidates to current Witness rows with matching segment digests and usable dates.
 *
 * @category programs
 */
export const witnessedLoopCases = (input: {
  readonly repository: RepositoryName
  readonly sessions: ReadonlyArray<Pick<WitnessSession, "session" | "evidence" | "startedAt">>
  readonly candidates: ReadonlyArray<ReplayCandidate>
  readonly now: DateTime.Utc
}) => {
  const sessions = A.groupBy(input.sessions, (row) => sessionId(row.session))
  const candidates = A.filter(input.candidates, (row) => row.repository === input.repository)
  const bySession = A.groupBy(candidates, (row) => sessionId(row.session))
  const byMerge = A.groupBy(candidates, (row) => row.merge)
  const distinct = A.filter(
    candidates,
    (candidate) =>
      R.get(bySession, sessionId(candidate.session)).pipe(O.flatMap(only), O.isSome) &&
      R.get(byMerge, candidate.merge).pipe(O.flatMap(only), O.isSome)
  )
  const witnessed = pipe(
    distinct,
    A.map((candidate) =>
      O.flatMap(R.get(sessions, sessionId(candidate.session)), only).pipe(
        O.filter(
          ({ evidence, startedAt }) =>
            sameSegments({ witnessed: evidence, stored: candidate.segments }) &&
            DateTime.isLessThanOrEqualTo(startedAt, input.now)
        ),
        O.map(({ startedAt }) => ({ candidate, startedAt }))
      )
    ),
    A.getSomes
  )
  return { witnessed, sessionsRead: R.size(sessions), candidatesRead: candidates.length }
}

/**
 * Count one case per distinct session and merge, with a matching current Witness row and exactly one assessment.
 * The dates are the witnessed session start times. Sessions without usable assessments count as unjudged.
 *
 * @category programs
 */
export const assessLoop = (input: {
  readonly repository: RepositoryName
  readonly sessions: ReadonlyArray<Pick<WitnessSession, "session" | "evidence" | "startedAt">>
  readonly candidates: ReadonlyArray<ReplayCandidate>
  readonly assessment: LoopAssessment
  readonly now: DateTime.Utc
}) => {
  const { witnessed, sessionsRead, candidatesRead } = witnessedLoopCases(input)
  const assessments = A.groupBy(input.assessment.cases, (row) => row.key)
  const assessed = pipe(
    witnessed,
    A.map(({ candidate, startedAt }) =>
      O.flatMap(R.get(assessments, candidateKey(candidate)), only).pipe(
        O.map((review) => ({ pattern: review.pattern, failure: candidate.failure.kind, startedAt }))
      )
    ),
    A.getSomes
  )
  const groups = A.groupBy(assessed, (row) => row.pattern)
  const matching = R.get(groups, input.assessment.pattern).pipe(O.getOrElse(() => []))
  const spanDays = pipe(
    matching,
    A.map((row) => row.startedAt),
    loopSpanDays
  )
  const reworked = A.countBy(matching, (row) => row.failure === "Reworked")
  const reverted = matching.length - reworked
  const notJudged = sessionsRead - assessed.length
  const { kind, path, pattern, expects } = input.assessment
  const proposal =
    matching.length < loopBar.cases || spanDays < loopBar.spanDays
      ? O.none<LoopProposal>()
      : LoopProposal.decodeOption({
          repository: input.repository,
          kind,
          path,
          pattern,
          expects,
          reworked,
          reverted,
          notJudged,
          spanDays,
          settleBy: input.now.pipe(DateTime.addDuration(Duration.days(31)), DateTime.formatIsoDateUtc)
        })
  return { sessionsRead, candidatesRead, reworked, reverted, notJudged, spanDays, proposal }
}

/**
 * Check the publication text without printing the text or the matching private evidence.
 *
 * @category predicates
 */
export const carriesLoopEvidence: {
  /**
   * Data-last: supply the private candidates first, for a pipe.
   *
   * **Example** (Checking publication text in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { carriesLoopEvidence } from "./LoopProposal.task.ts"
   *
   * pipe("The validation was missed.", carriesLoopEvidence([]))
   * // => false
   * ```
   */
  (candidates: ReadonlyArray<ReplayCandidate>): (text: string) => boolean
  /**
   * Data-first: supply the publication text and private candidates.
   *
   * **Example** (Refusing a redaction placeholder)
   *
   * ```ts
   * import { carriesLoopEvidence } from "./LoopProposal.task.ts"
   *
   * carriesLoopEvidence("A placeholder remains [REDACTED:key].", [])
   * // => true
   * ```
   */
  (text: string, candidates: ReadonlyArray<ReplayCandidate>): boolean
} = dual(
  2,
  (text: string, candidates: ReadonlyArray<ReplayCandidate>): boolean =>
    Str.includes("[REDACTED:")(text) ||
    quotesSession(
      text,
      A.map(candidates, (row) => row.transcript)
    ) ||
    A.some(
      candidates,
      (row) =>
        Str.includes(candidateKey(row))(text) ||
        (row.session.sessionId.length >= 12 && Str.includes(row.session.sessionId)(text)) ||
        A.some(row.segments, (digest) => Str.includes(digest)(text))
    )
)
