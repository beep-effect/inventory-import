/**
 * The similar-code review: every candidate a discovery of fallow's similar functions lists has a recorded verdict in the
 * committed verdicts folder. The night asks for it as a report, which lists what is open and fails for none of it. A discovery fallow left partial is said as a warning, with what stopped it:
 * fallow fixes its run limits. One partial part fails: functions the run left without a vector, which a later run on a
 * warmer cache would compare.
 *
 * **Details**
 *
 * decision: a-similar-code-scan-that-leaves-functions-without-a-vector-fails
 *
 * fallow's own `similar-code review` joins the discovery's candidates with the verdicts; this step reads both of its
 * documents and says, in words, what is open: each candidate with no
 * verdict, its two functions and its score, and how to record one; and the phases a partial discovery did not finish.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SynchronizedRef from "effect/SynchronizedRef"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { byteSizeText } from "../../internal/reportFormatting.ts"
import { gitListed } from "../Alchemy/AlchemyCheck.check.ts"
import { readingText } from "../Check/CheckRecord.schema.ts"
import { ProcessMeter } from "../Check/ProcessMeter.service.ts"
import { Runner } from "./Runner.service.ts"

/**
 * The committed verdicts folder, from the root: one JSON file for each verdict, named by its candidate id.
 *
 * **Details**
 *
 * One file for each verdict, so two pull requests that each record verdicts change different files: in one shared
 * array, every merge made the pull requests queued behind it conflict, and the merge queue runs no merge driver. It
 * sits beside `.fallowrc.jsonc`, not in `.fallow/`: fallow writes `.fallow/.gitignore` as `*` on every run, which
 * ignores everything in that folder, and a committed file there is then one `.gitignore` names.
 *
 * @category constants
 */
export const verdictsFolder = ".fallow-similar-code-verdicts"

class PhaseCompletion extends S.Opaque<PhaseCompletion, { readonly brand: unique symbol }>()(
  S.Struct({
    phase: S.String.pipe(S.annotateKey({ description: "The phase of the discovery, such as comparison" })),
    status: S.String.pipe(S.annotateKey({ description: "complete, partial, skipped or timed-out" })),
    processed: S.Int.pipe(S.annotateKey({ description: "How many inputs the phase processed" })),
    total: S.NullOr(S.Int).pipe(
      S.annotateKey({ description: "How many inputs the phase knew of, when it knew" }),
      S.OptionFromOptionalKey
    ),
    reason: S.NullOr(S.String).pipe(
      S.annotateKey({ description: "Why the phase did not complete" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("PhaseCompletion", { description: "How far one phase of a similar-code discovery went" }))
) {}

class Skip extends S.Opaque<Skip, { readonly brand: unique symbol }>()(
  S.Struct({
    phase: S.String.pipe(S.annotateKey({ description: "The phase that skipped work" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why, such as comparison-limit" })),
    count: S.Int.pipe(S.annotateKey({ description: "How many inputs it skipped for that reason" }))
  }).pipe($I.annotate("Skip", { description: "Work a similar-code discovery skipped, counted by reason" }))
) {}

// literal-case: fallow writes its completion status in lowercase.
const CompletionStatus = LiteralKit(["complete", "partial"]).pipe(
  $I.annotate("CompletionStatus", { description: "Whether a similar-code discovery, or one of its phases, completed" })
)

// literal-case: fallow writes how a verdict matched a candidate in kebab case.
const VerdictMatch = LiteralKit(["candidate-id", "review-key", "unverified", "ambiguous-review-key"]).pipe(
  $I.annotate("VerdictMatch", { description: "How a verdict matched a similar-code candidate, if one did" })
)

class Completion extends S.Opaque<Completion, { readonly brand: unique symbol }>()(
  S.Struct({
    status: CompletionStatus.pipe(S.annotateKey({ description: "Whether every phase completed" })),
    phases: S.Array(PhaseCompletion).pipe(S.annotateKey({ description: "Each phase, in pipeline order" })),
    skips: S.Array(Skip).pipe(S.annotateKey({ description: "The skipped work, by phase and reason" }))
  }).pipe($I.annotate("Completion", { description: "Whether a similar-code discovery finished its work" }))
) {}

class CandidateKeys extends S.Opaque<CandidateKeys, { readonly brand: unique symbol }>()(
  S.Struct({
    candidate_id: S.String.pipe(S.annotateKey({ description: "The candidate's id in this discovery" })),
    review_key: S.String.pipe(S.annotateKey({ description: "The id a verdict keeps while the code is unchanged" }))
  }).pipe($I.annotate("CandidateKeys", { description: "The two ids a verdict can name a candidate by" }))
) {}

class ScanRecord extends S.Opaque<ScanRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    slices: S.Array(S.String).pipe(S.annotateKey({ description: "The slices the scan set out to compare, by name" })),
    done: S.Array(S.String).pipe(S.annotateKey({ description: "Those it compared to their end" }))
  }).pipe($I.annotate("ScanRecord", { description: "How far a full scan went, slice by slice" }))
) {}

/**
 * Where a full scan keeps its record, in its own folder: which slices it set out to compare and which it finished.
 *
 * **Details**
 *
 * It is written before the first slice and after each one, so a scan stopped at any moment leaves behind what it did not
 * reach. The review reads it and names those slices.
 *
 * @category constants
 */
export const scanRecordFile = "scan-record.json"

const decided = S.NullOr(S.Boolean).pipe(S.optionalKey)

/**
 * A reviewer's verdict on one similar-code candidate
 *
 * **Details**
 *
 * One file of the verdicts folder, and one entry of the document `fallow similar-code review --verdicts` reads: the
 * candidate's two ids, fallow's outcome and the reason for it.
 *
 * @see {@link SimilarCodeVerdict.Encoded} for fields such as `candidate_id` and `review_key`
 * @see {@link SimilarCodeVerdicts} for the file format for a collection of decisions
 * @category models
 */
export class SimilarCodeVerdict extends S.Opaque<SimilarCodeVerdict, { readonly brand: unique symbol }>()(
  S.Struct({
    candidate_id: S.String.pipe(S.annotateKey({ description: "The candidate's id when the verdict was given" })),
    review_key: S.String.pipe(S.annotateKey({ description: "The candidate's review key" })),
    candidate_worthy: decided.pipe(S.annotateKey({ description: "Whether the pair is worth a review" })),
    behaviorally_equivalent: decided.pipe(S.annotateKey({ description: "Whether the two behave alike" })),
    refactor_safe: decided.pipe(S.annotateKey({ description: "Whether consolidating them is safe" })),
    outcome: S.String.pipe(S.annotateKey({ description: "fallow's outcome, such as related-but-distinct" })),
    rationale: S.String.pipe(S.annotateKey({ description: "Why, from the inspected sources" }))
  }).pipe($I.annotate("SimilarCodeVerdict", { description: "A reviewer's verdict on one similar-code candidate" }))
) {}

/**
 * The committed verdicts on similar-code candidates
 *
 * **Details**
 *
 * The document `fallow similar-code review --verdicts` reads: its version and one verdict for each reviewed candidate.
 * The gate builds it from the verdicts folder.
 *
 * @see {@link SimilarCodeVerdicts.Encoded} for the `schema_version` and `verdicts` fields
 * @see {@link SimilarCodeVerdict} for the decision recorded for one candidate
 * @category models
 */
export class SimilarCodeVerdicts extends S.Opaque<SimilarCodeVerdicts, { readonly brand: unique symbol }>()(
  S.Struct({
    schema_version: S.String.pipe(S.annotateKey({ description: "The verdict document's version" })),
    verdicts: S.Array(SimilarCodeVerdict).pipe(
      S.annotateKey({ description: "One verdict for each reviewed candidate" })
    )
  }).pipe($I.annotate("SimilarCodeVerdicts", { description: "The committed verdicts on similar-code candidates" }))
) {}

export declare namespace SimilarCodeVerdict {
  /**
   * One verdict file, as it is committed.
   *
   * @see {@link SimilarCodeVerdict} for the schema that checks fields such as `candidate_id` and `review_key`
   * @category models
   */
  export interface Encoded {
    readonly candidate_id: string
    readonly review_key: string
    readonly candidate_worthy?: boolean | null
    readonly behaviorally_equivalent?: boolean | null
    readonly refactor_safe?: boolean | null
    readonly outcome: string
    readonly rationale: string
  }
}

export declare namespace SimilarCodeVerdicts {
  /**
   * The verdicts document as fallow reads it.
   *
   * @see {@link SimilarCodeVerdicts} for the schema that checks the `schema_version` and `verdicts` fields
   * @category models
   */
  export interface Encoded {
    readonly schema_version: string
    readonly verdicts: ReadonlyArray<{
      readonly candidate_id: string
      readonly review_key: string
      readonly candidate_worthy?: boolean | null
      readonly behaviorally_equivalent?: boolean | null
      readonly refactor_safe?: boolean | null
      readonly outcome: string
      readonly rationale: string
    }>
  }
}

class ScanScope extends S.Opaque<ScanScope, { readonly brand: unique symbol }>()(
  S.Struct({
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "The files it covers, from the root" }))
  }).pipe($I.annotate("ScanScope", { description: "The files whose pairs a similar-code discovery covers" }))
) {}

class ScanGeneration extends S.Opaque<ScanGeneration, { readonly brand: unique symbol }>()(
  S.Struct({
    scope: ScanScope.pipe(S.annotateKey({ description: "What the run was asked about" }))
  }).pipe($I.annotate("ScanGeneration", { description: "What a similar-code discovery was made with" }))
) {}

/**
 * A similar-code discovery, as the gate reads it
 *
 * **Details**
 *
 * The part of `fallow similar-code --format json` the gate reads: the files the run covered, whether it completed, and
 * the ids of its candidates, which pick the verdicts that belong to it.
 *
 * @see {@link SimilarCodeDiscovery.Encoded} for fields such as `generation` and `completion`
 * @category models
 */
export class SimilarCodeDiscovery extends S.Opaque<SimilarCodeDiscovery, { readonly brand: unique symbol }>()(
  S.Struct({
    generation: ScanGeneration.pipe(S.annotateKey({ description: "What the discovery was made with" })),
    completion: Completion.pipe(S.annotateKey({ description: "Whether the discovery finished its work" })),
    candidates: S.Array(CandidateKeys).pipe(S.annotateKey({ description: "The ids of every candidate it lists" }))
  }).pipe($I.annotate("SimilarCodeDiscovery", { description: "A similar-code discovery, as the gate reads it" }))
) {}

export declare namespace SimilarCodeDiscovery {
  /**
   * The discovery as fallow writes it.
   *
   * @see {@link SimilarCodeDiscovery} for the schema that checks fields such as `generation` and `completion`
   * @category models
   */
  export interface Encoded {
    readonly generation: { readonly scope: { readonly paths: ReadonlyArray<string> } }
    readonly completion: {
      readonly status: "complete" | "partial"
      readonly phases: ReadonlyArray<{
        readonly phase: string
        readonly status: string
        readonly processed: number
        readonly total?: number | null
        readonly reason?: string | null
      }>
      readonly skips: ReadonlyArray<{ readonly phase: string; readonly reason: string; readonly count: number }>
    }
    readonly candidates: ReadonlyArray<{ readonly candidate_id: string; readonly review_key: string }>
  }
}

class FunctionPlace extends S.Opaque<FunctionPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The function's file, from the root" })),
    name: S.String.pipe(S.annotateKey({ description: "The function's name" })),
    start_line: S.Int.pipe(S.annotateKey({ description: "The function's first line" }))
  }).pipe($I.annotate("FunctionPlace", { description: "One function of a similar-code candidate" }))
) {}

class Candidate extends S.Opaque<Candidate, { readonly brand: unique symbol }>()(
  S.Struct({
    candidate_id: S.String.pipe(S.annotateKey({ description: "The candidate's id in this discovery" })),
    review_key: S.String.pipe(S.annotateKey({ description: "The id a verdict keeps while the code is unchanged" })),
    left: FunctionPlace.pipe(S.annotateKey({ description: "The first function" })),
    right: FunctionPlace.pipe(S.annotateKey({ description: "The second function" })),
    similarity: S.Finite.pipe(S.annotateKey({ description: "The model's cosine similarity of the two" }))
  }).pipe($I.annotate("Candidate", { description: "Two functions the model finds alike" }))
) {}

class ReviewedCandidate extends S.Opaque<ReviewedCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    candidate: Candidate.pipe(S.annotateKey({ description: "The candidate as the discovery listed it" })),
    verdict_match: S.String.pipe(
      S.annotateKey({
        description: "How a verdict matched it: candidate-id, review-key, unverified or ambiguous-review-key"
      })
    )
  }).pipe($I.annotate("ReviewedCandidate", { description: "A candidate joined with its verdict, if one matched" }))
) {}

/**
 * fallow's join of a discovery's candidates with the verdicts
 *
 * **Details**
 *
 * The part of `fallow similar-code review --format json` the gate reads: each candidate and how a verdict matched it.
 *
 * @see {@link SimilarCodeReview.Encoded} for the `candidates` field
 * @see {@link SimilarCodeVerdicts} for the decisions for reviewed candidates
 * @see {@link SimilarCodeDiscovery} for how the candidates are identified
 * @category models
 */
export class SimilarCodeReview extends S.Opaque<SimilarCodeReview, { readonly brand: unique symbol }>()(
  S.Struct({
    candidates: S.Array(ReviewedCandidate).pipe(S.annotateKey({ description: "Every candidate, in its order" }))
  }).pipe(
    $I.annotate("SimilarCodeReview", { description: "fallow's join of a discovery's candidates with the verdicts" })
  )
) {}

export declare namespace SimilarCodeReview {
  /**
   * The review as fallow writes it.
   *
   * @see {@link SimilarCodeReview} for the schema that checks the `candidates` field
   * @category models
   */
  export interface Encoded {
    readonly candidates: ReadonlyArray<{
      readonly candidate: {
        readonly candidate_id: string
        readonly review_key: string
        readonly left: { readonly path: string; readonly name: string; readonly start_line: number }
        readonly right: { readonly path: string; readonly name: string; readonly start_line: number }
        readonly similarity: number
      }
      readonly verdict_match: string
    }>
  }
}

// literal-case: fallow writes its skip reasons in kebab case.
const EmbeddingStop = LiteralKit(["provider-failure", "timeout"]).pipe(
  $I.annotate("EmbeddingStop", {
    description: "Why the embedding phase left a function without a vector: the run's time limit, not the function"
  })
)

const isEmbeddingStop = S.is(EmbeddingStop)

/** How many a phase of a discovery skipped for the reasons `isReason` names. */
const skippedCount = (input: {
  readonly discovery: SimilarCodeDiscovery
  readonly phase: string
  readonly isReason: (reason: string) => boolean
}): number =>
  A.reduce(input.discovery.completion.skips, 0, (sum, skip) =>
    skip.phase === input.phase && input.isReason(skip.reason) ? sum + skip.count : sum
  )

/**
 * How many functions a discovery left without a vector because its run stopped, not because of the function: the
 * embedding phase's `provider-failure` and `timeout` skips. A run that resumes from the vectors cache embeds them.
 *
 * @category getters
 */
export const unembedded = (discovery: SimilarCodeDiscovery): number =>
  skippedCount({ discovery, phase: "embedding", isReason: isEmbeddingStop })

// literal-case: fallow writes its skip reasons in kebab case.
const ReadingStop = LiteralKit(["input-limit"]).pipe(
  $I.annotate("ReadingStop", {
    description: "Why the extraction phase left a file unread: fallow's fixed limit of functions in one run"
  })
)

const isReadingStop = S.is(ReadingStop)

/**
 * How many files a discovery did not read because it had fallow's limit of functions: the extraction phase's
 * `input-limit` skips.
 *
 * @category getters
 */
export const unreadFiles = (discovery: SimilarCodeDiscovery): number =>
  skippedCount({ discovery, phase: "extraction", isReason: isReadingStop })

/**
 * How many times `ci similar-code-scan` runs the discovery at most: each run embeds what the last one left, from the
 * vectors it cached. A run embeds 2,300 to 2,500 functions in fallow's 15 minutes on a hosted runner, so four runs end
 * just short of the 10,000 functions fallow reads at most. A cold cache needs a fifth, from a second scan.
 *
 * @category constants
 */
export const scanAttempts = 4

/**
 * Every similar-code candidate has a verdict, or what is open
 *
 * **Details**
 *
 * What `ci similar-code` finds: each candidate reviewed; or a partial discovery with its unfinished phases and skips;
 * or the functions a discovery left without a vector; or the candidates with no verdict, each with its two functions; or
 * a review fallow could not give.
 *
 * @see {@link SimilarCodeFinding.Encoded} for the cases tagged `Reviewed` and `Partial` among others
 * @category models
 */
export const SimilarCodeFinding = S.TaggedUnion({
  Reviewed: {
    count: S.Int.pipe(
      S.annotateKey({ description: "How many candidates the discoveries listed, each with a verdict" })
    ),
    discoveries: S.Int.pipe(S.annotateKey({ description: "How many discovery files were read" }))
  },
  Partial: {
    file: S.String.pipe(S.annotateKey({ description: "The discovery's JSON file" }))
  },
  Phase: {
    phase: S.String.pipe(S.annotateKey({ description: "The phase that did not complete" })),
    status: S.String.pipe(S.annotateKey({ description: "How it ended" })),
    done: S.String.pipe(S.annotateKey({ description: "How much of it was done, as processed of total" })),
    why: S.String.pipe(S.annotateKey({ description: "fallow's reason, or none" }))
  },
  Skipped: {
    phase: S.String.pipe(S.annotateKey({ description: "The phase that skipped work" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why it skipped it" })),
    count: S.Int.pipe(S.annotateKey({ description: "How many inputs it skipped" }))
  },
  Unembedded: {
    file: S.String.pipe(S.annotateKey({ description: "The discovery's JSON file" })),
    count: S.Int.pipe(S.annotateKey({ description: "How many functions the discovery left without a vector" }))
  },
  Unscanned: {
    folder: S.String.pipe(S.annotateKey({ description: "The scan's folder" })),
    slices: S.Int.pipe(S.annotateKey({ description: "How many slices the scan set out to compare, 0 when unknown" })),
    missing: S.Array(S.String).pipe(S.annotateKey({ description: "Those it did not finish, by name" }))
  },
  Unreviewed: {
    count: S.Int.pipe(S.annotateKey({ description: "How many candidates have no verdict" })),
    candidates: S.String.pipe(S.annotateKey({ description: "The discovery's JSON file, for `inspect`" }))
  },
  Open: {
    id: S.String.pipe(S.annotateKey({ description: "The candidate's id" })),
    key: S.String.pipe(S.annotateKey({ description: "The candidate's review key" })),
    score: S.Finite.pipe(S.annotateKey({ description: "The model's similarity of the two functions" })),
    left: S.String.pipe(S.annotateKey({ description: "The first function, as file:line name" })),
    right: S.String.pipe(S.annotateKey({ description: "The second function, as file:line name" }))
  },
  ReviewFailed: {
    file: S.String.pipe(S.annotateKey({ description: "The discovery's JSON file" })),
    code: S.Int.pipe(S.annotateKey({ description: "The exit code fallow's review ended with" })),
    why: S.String.pipe(S.annotateKey({ description: "What fallow said, or why its answer could not be read" }))
  }
}).pipe(
  $I.annotate("SimilarCodeFinding", { description: "Every similar-code candidate has a verdict, or what is open" })
)

export type SimilarCodeFinding = typeof SimilarCodeFinding.Type
export declare namespace SimilarCodeFinding {
  /**
   * `SimilarCodeFinding` encoded.
   *
   * @see {@link SimilarCodeFinding} for the schema that checks the cases tagged `Reviewed` and `Partial` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Reviewed"; readonly count: number; readonly discoveries: number }
    | { readonly _tag: "Partial"; readonly file: string }
    | {
        readonly _tag: "Phase"
        readonly phase: string
        readonly status: string
        readonly done: string
        readonly why: string
      }
    | { readonly _tag: "Skipped"; readonly phase: string; readonly reason: string; readonly count: number }
    | { readonly _tag: "Unembedded"; readonly file: string; readonly count: number }
    | {
        readonly _tag: "Unscanned"
        readonly folder: string
        readonly slices: number
        readonly missing: ReadonlyArray<string>
      }
    | { readonly _tag: "Unreviewed"; readonly count: number; readonly candidates: string }
    | {
        readonly _tag: "Open"
        readonly id: string
        readonly key: string
        readonly score: number
        readonly left: string
        readonly right: string
      }
    | { readonly _tag: "ReviewFailed"; readonly file: string; readonly code: number; readonly why: string }
}

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const similarCodeSentence: (finding: SimilarCodeFinding) => Line = SimilarCodeFinding.match({
  Reviewed: ({ count, discoveries }) =>
    out(
      `similar-code OK  each of the ${count} candidates of ${discoveries} discoveries has a verdict in ${verdictsFolder}`
    ),
  // A partial discovery warns: fallow fixes its run limits (time, comparisons, extraction), and no flag, setting or
  // variable raises them, so a pull request is held to a verdict for every candidate it found. Functions left without
  // a vector are the one part that fails, as `Unembedded`.
  Partial: ({ file }) =>
    out(
      `similar-code WARN  ${file} is a partial discovery: fallow stopped at limits it fixes, so other candidates may exist beyond them; what stopped it:`
    ),
  Phase: ({ phase, status, done, why }) =>
    out(`  phase ${phase} ${status} (${done})${Str.isEmpty(why) ? "" : `: ${why}`}`),
  Skipped: ({ phase, reason, count }) => out(`  ${count} skipped in ${phase}: ${reason}`),
  Unembedded: ({ file, count }) =>
    err(
      `similar-code FAIL  ${file} left ${count} functions without a vector after ${scanAttempts} runs of the discovery: fallow stops embedding at 15 minutes, so pairs with them were never compared. Run the job again; each run embeds from the vectors the last one cached`
    ),
  Unscanned: ({ folder, slices, missing }) =>
    err(
      slices === 0
        ? `similar-code FAIL  ${folder} holds no scan, or one that left no record that can be read: nothing in it was reviewed`
        : `similar-code FAIL  the scan did not finish ${missing.length} of the ${slices} slices of ${folder}, so pairs of functions in them went uncompared: ${A.join(missing, ", ")}`
    ),
  Unreviewed: ({ count, candidates }) =>
    err(
      `similar-code FAIL  ${count} candidates have no verdict in ${verdictsFolder}. Inspect each (bunx fallow similar-code inspect <id> --candidates ${candidates}); consolidate a real duplicate into one implementation, or record {"candidate_id", "review_key", "candidate_worthy", "behaviorally_equivalent", "refactor_safe", "outcome", "rationale"} for it as ${verdictsFolder}/<the candidate id's last part>.json:`
    ),
  Open: ({ id, key, score, left, right }) => err(`  ${id}  review_key ${key}  ${score.toFixed(3)}  ${left}  ${right}`),
  ReviewFailed: ({ file, code, why }) =>
    err(`similar-code FAIL  fallow similar-code review of ${file} ended with exit code ${code}: ${why}`)
})

const doneOf = (phase: PhaseCompletion): string =>
  phase.total.pipe(
    O.flatMap(O.fromNullOr),
    O.match({ onNone: () => `${phase.processed}`, onSome: (total) => `${phase.processed} of ${total}` })
  )

/**
 * What a partial discovery leaves undone: each phase that did not complete, each count of skipped work, and, failing,
 * the functions its run left without a vector. A complete discovery leaves nothing.
 *
 * @category getters
 */
export const partialFindings = (input: {
  readonly discovery: SimilarCodeDiscovery
  readonly file: string
}): ReadonlyArray<SimilarCodeFinding> => {
  const { completion } = input.discovery
  if (CompletionStatus.is.complete(completion.status)) return []
  const phases = A.map(
    A.filter(completion.phases, (phase) => !CompletionStatus.is.complete(phase.status)),
    (phase) =>
      SimilarCodeFinding.cases.Phase.make({
        phase: phase.phase,
        status: phase.status,
        done: doneOf(phase),
        why: phase.reason.pipe(
          O.flatMap(O.fromNullOr),
          O.getOrElse(() => "")
        )
      })
  )
  const skips = A.map(completion.skips, (skip) =>
    SimilarCodeFinding.cases.Skipped.make({ phase: skip.phase, reason: skip.reason, count: skip.count })
  )
  const left = unembedded(input.discovery)
  const stopped = left === 0 ? [] : [SimilarCodeFinding.cases.Unembedded.make({ file: input.file, count: left })]
  return [SimilarCodeFinding.cases.Partial.make({ file: input.file }), ...phases, ...skips, ...stopped]
}

const placeOf = (place: Pick<FunctionPlace, "path" | "name" | "start_line">): string =>
  `${place.path}:${place.start_line} ${place.name}`

const isMatched = (reviewed: ReviewedCandidate): boolean =>
  VerdictMatch.is["candidate-id"](reviewed.verdict_match) || VerdictMatch.is["review-key"](reviewed.verdict_match)

/**
 * What fallow's review of one discovery says: each candidate has a verdict, or each candidate that has none, with its
 * two functions.
 *
 * @category getters
 */
export const reviewFindings = (input: {
  readonly review: SimilarCodeReview
  readonly file: string
}): ReadonlyArray<SimilarCodeFinding> => {
  const all = input.review.candidates
  const open = A.filter(all, (reviewed) => !isMatched(reviewed))
  if (A.isReadonlyArrayEmpty(open)) {
    return [SimilarCodeFinding.cases.Reviewed.make({ count: all.length, discoveries: 1 })]
  }
  const lines = A.map(open, ({ candidate }) =>
    SimilarCodeFinding.cases.Open.make({
      id: candidate.candidate_id,
      key: candidate.review_key,
      score: candidate.similarity,
      left: placeOf(candidate.left),
      right: placeOf(candidate.right)
    })
  )
  return [SimilarCodeFinding.cases.Unreviewed.make({ count: open.length, candidates: input.file }), ...lines]
}

const decodeReview = S.decodeUnknownResult(S.fromJsonString(SimilarCodeReview))

/** A review that ended without an answer to read: what it said for itself, or else the given reason. */
const reviewFailed = (input: {
  readonly answer: { readonly code: number; readonly stdout: string; readonly stderr: string }
  readonly file: string
  readonly otherwise: string
}): SimilarCodeFinding => {
  const { answer, file, otherwise } = input
  const said = A.findFirst([Str.trim(answer.stderr), Str.trim(answer.stdout)], Str.isNonEmpty)
  return SimilarCodeFinding.cases.ReviewFailed.make({
    file,
    code: answer.code,
    why: O.getOrElse(said, () => otherwise)
  })
}

/**
 * What fallow's answer to `similar-code review --format json` says of one discovery, whatever its exit code: a
 * candidate with no verdict makes `--require-verdict-for-each-candidate` exit non-zero, and its JSON still says which.
 *
 * @category getters
 */
export const answerFindings = (input: {
  readonly answer: { readonly code: number; readonly stdout: string; readonly stderr: string }
  readonly file: string
}): ReadonlyArray<SimilarCodeFinding> =>
  Result.match(decodeReview(input.answer.stdout), {
    onSuccess: (review) => reviewFindings({ review, file: input.file }),
    onFailure: (issue) => [reviewFailed({ ...input, otherwise: issue.message })]
  })

/**
 * What the discoveries say together: the warnings of every partial discovery first, then every finding that fails,
 * discovery by discovery; or, when none fails, one line counting the candidates of every discovery, each with its
 * verdict.
 *
 * @category getters
 */
export const joinedFindings = (
  discoveries: ReadonlyArray<ReadonlyArray<SimilarCodeFinding>>
): ReadonlyArray<SimilarCodeFinding> => {
  const all = A.flatten(discoveries)
  const warned = A.filter(all, SimilarCodeFinding.isAnyOf(["Partial", "Phase", "Skipped"]))
  const failing = A.filter(
    all,
    SimilarCodeFinding.isAnyOf(["Unscanned", "Unembedded", "Unreviewed", "Open", "ReviewFailed"])
  )
  if (A.isReadonlyArrayNonEmpty(failing)) return A.appendAll(warned, failing)
  const count = A.reduce(all, 0, (sum, finding) =>
    SimilarCodeFinding.guards.Reviewed(finding) ? sum + finding.count : sum
  )
  return A.append(warned, SimilarCodeFinding.cases.Reviewed.make({ count, discoveries: discoveries.length }))
}

/**
 * The verdicts that belong to one discovery: for each of its candidates, the verdict that names its id, or, when none
 * does, the first that names its review key (the code is unchanged and fallow matches by the key). fallow's review
 * refuses a verdict for a candidate the discovery does not list, two verdicts that resolve to one candidate, and a
 * review key given twice for candidates it does not list, so a verdict that only shares a key with a candidate that
 * has its own is left out. A discovery of a pull request, or of one slice, lists only part of what the folder reviews.
 *
 * @category getters
 */
export const verdictsOf = (input: {
  readonly verdicts: SimilarCodeVerdicts
  readonly discovery: SimilarCodeDiscovery
}): SimilarCodeVerdicts => {
  const all = input.verdicts.verdicts
  const chosen = A.flatMap(input.discovery.candidates, (candidate) =>
    A.findFirst(all, (verdict) => verdict.candidate_id === candidate.candidate_id).pipe(
      O.orElse(() => A.findFirst(all, (verdict) => verdict.review_key === candidate.review_key)),
      O.match({ onNone: (): ReadonlyArray<SimilarCodeVerdict> => [], onSome: (verdict) => [verdict] })
    )
  )
  return SimilarCodeVerdicts.make({
    schema_version: input.verdicts.schema_version,
    verdicts: A.dedupeWith(chosen, (one, other) => one.candidate_id === other.candidate_id)
  })
}

/**
 * The file of the verdicts folder that holds a candidate's verdict: its id's last part, which fallow writes as a hash,
 * with `.json`. fallow needs a verdict for each candidate id, and several candidates can share one review key (ten
 * identical one-line methods of one class), so the id, not the key, names the file.
 *
 * @category getters
 */
export const verdictFileName = (candidateId: string): string =>
  `${O.getOrElse(A.last(Str.split(candidateId, ":")), () => candidateId)}.json`

/**
 * The verdicts document built from the files of the verdicts folder, or why it cannot be: a file whose name is not its
 * candidate id's. One file for each candidate id keeps the candidates apart; fallow refuses a document that names one
 * twice.
 *
 * @category constructors
 */
export const gatheredVerdicts = (
  read: ReadonlyArray<{ readonly file: string; readonly verdict: SimilarCodeVerdict }>
): Result.Result<SimilarCodeVerdicts, string> => {
  const misnamed = A.findFirst(read, ({ file, verdict }) => file !== verdictFileName(verdict.candidate_id))
  if (O.isSome(misnamed)) {
    const { file, verdict } = misnamed.value
    return Result.fail(
      `${file} holds the verdict on ${verdict.candidate_id}, whose file is ${verdictFileName(verdict.candidate_id)}`
    )
  }
  return Result.succeed(
    SimilarCodeVerdicts.make({ schema_version: "1", verdicts: A.map(read, ({ verdict }) => verdict) })
  )
}

/**
 * Every verdict of the verdicts folder, read once for all the discoveries, in the order of the files' names.
 */
const committedVerdicts = Effect.fn("Ci.similarCodeVerdicts")(function* (): Effect.fn.Return<
  SimilarCodeVerdicts,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const entries = yield* repo.entries(repo.join(repo.root, verdictsFolder))
  const files = A.sort(
    A.filterMap(entries, (entry) =>
      !entry.directory && Str.endsWith(entry.name, ".json") ? Result.succeed(entry) : Result.failVoid
    ),
    Order.mapInput(Order.String, (entry: { readonly name: string }) => entry.name)
  )
  const read = yield* Effect.forEach(
    files,
    (entry) => Effect.map(repo.json(SimilarCodeVerdict)(entry.path), (verdict) => ({ file: entry.name, verdict })),
    { concurrency: 1 }
  )
  const gathered = gatheredVerdicts(read)
  if (Result.isFailure(gathered)) return yield* RepoError.make({ path: verdictsFolder, message: gathered.failure })
  return gathered.success
})

const encodeVerdicts = S.encodeUnknownEffect(S.fromJsonString(SimilarCodeVerdicts))

/**
 * The verdicts file the folder replaced, from the root: one array of every verdict, which `ci similar-code-split` moves
 * into the folder.
 *
 * @category constants
 */
export const formerVerdictsFile = ".fallow-similar-code-verdicts.json"

const encodeVerdictText = S.encodeEffect(S.fromJsonString(SimilarCodeVerdict, { space: 2 }))

/** Writes a verdict to its candidate's file of the folder, unless that file is there; whether it wrote it. */
const placeVerdict = Effect.fn("Ci.similarCodePlace")(function* (
  verdict: SimilarCodeVerdict
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  const target = repo.join(repo.root, verdictsFolder, verdictFileName(verdict.candidate_id))
  if (yield* repo.exists(target)) return false
  const text = yield* encodeVerdictText(verdict).pipe(
    Effect.mapError((issue) => RepoError.make({ path: target, message: issue.message }))
  )
  yield* repo.write(target, `${text}\n`)
  return true
})

/**
 * `ci similar-code-split`: moves every verdict left in the former verdicts file into the folder, one file for each,
 * skipping a candidate whose file is there, then deletes the former file. A branch runs it after merging `main`, so
 * the verdicts it added to the former file are kept.
 *
 * @category programs
 */
export const similarCodeSplitStep = Effect.fn("Ci.similarCodeSplit")(function* (): Effect.fn.Return<
  void,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const former = repo.join(repo.root, formerVerdictsFile)
  if (!(yield* repo.exists(former))) {
    yield* Console.log(`similar-code split: there is no ${formerVerdictsFile}; every verdict is in ${verdictsFolder}`)
    return
  }
  const document = yield* repo.json(SimilarCodeVerdicts)(former)
  const placed = yield* Effect.forEach(document.verdicts, placeVerdict, { concurrency: 1 })
  yield* repo.remove(former)
  const moved = A.length(A.filter(placed, (wrote) => wrote))
  yield* Console.log(
    `similar-code split: moved ${moved} verdicts into ${verdictsFolder}, left ${placed.length - moved} whose candidate had its file there, and deleted ${formerVerdictsFile}`
  )
})

const review = (input: { readonly file: string; readonly verdicts: string; readonly required: boolean }) => {
  const required = input.required ? ["--require-verdict-for-each-candidate"] : []
  return [
    "fallow",
    "similar-code",
    "review",
    "--candidates",
    input.file,
    "--verdicts",
    input.verdicts,
    ...required,
    "--format",
    "json",
    "--quiet"
  ]
}

/** How the verdicts written beside a discovery are named, after the discovery's own name. */
const verdictsSuffix = ".verdicts.json"

/** What one path gives the review: the discoveries to read, how far a recorded scan went, and what it did not reach. */
interface ScanFound {
  readonly files: ReadonlyArray<string>
  readonly reached: O.Option<string>
  readonly missed: ReadonlyArray<SimilarCodeFinding>
}

/** The slice a discovery belongs to: its halves and its second comparison with the last files bear its number. */
const sliceOf = (name: string): string => Str.replace(/^(?:slice|last)-(\d+).*$/, "slice-$1")(name)

/** What the review has of a folder that holds no scan, or whose record was cut off as it was written. */
const noScan = (folder: string): ScanFound => ({
  files: [],
  reached: O.some("How much was scanned is unknown: the scan left no record that can be read."),
  missed: [SimilarCodeFinding.cases.Unscanned.make({ folder, slices: 0, missing: [] })]
})

/**
 * The discoveries of a scan that kept a record, with the slices it did not finish. A discovery of such a slice is not
 * read: it may be cut off in the middle, and its slice is named as missing.
 */
const recordedScan = Effect.fn("Ci.similarCodeRecorded")(function* (input: {
  readonly path: string
  readonly discoveries: ReadonlyArray<string>
}): Effect.fn.Return<ScanFound, never, Repo> {
  const { path, discoveries } = input
  const repo = yield* Repo
  const record = yield* Effect.option(repo.json(ScanRecord)(repo.resolve(repo.root, repo.join(path, scanRecordFile))))
  if (O.isNone(record)) return noScan(path)
  const { slices, done } = record.value
  const missing = A.difference(slices, done)
  return {
    files: A.map(
      A.filter(discoveries, (name) => A.contains(done, sliceOf(name))),
      (name) => repo.join(path, name)
    ),
    reached: O.some(`${done.length} of ${slices.length} slices scanned.`),
    missed: A.isReadonlyArrayEmpty(missing)
      ? []
      : [SimilarCodeFinding.cases.Unscanned.make({ folder: path, slices: slices.length, missing })]
  }
})

/** Whether a file of a scan's folder is a discovery, not its record nor the verdicts a review wrote beside one. */
const isDiscovery = (name: string): boolean =>
  Str.endsWith(".json")(name) && !Str.endsWith(verdictsSuffix)(name) && name !== scanRecordFile

/**
 * The discoveries a path stands for, a folder's in the order of their names or the file itself, with what the folder's
 * scan did not reach.
 */
const scanAt = Effect.fn("Ci.similarCodeScanAt")(function* (
  path: string
): Effect.fn.Return<ScanFound, RepoError, Repo> {
  const repo = yield* Repo
  const whole = repo.resolve(repo.root, path)
  const beside = yield* repo.entries(repo.join(whole, ".."))
  const found = A.findFirst(beside, (entry) => entry.path === whole)
  if (O.isNone(found) && !Str.endsWith(".json")(path)) return noScan(path)
  if (!O.exists(found, (entry) => entry.directory)) return { files: [path], reached: O.none(), missed: [] }
  const held = yield* repo.entries(whole)
  const names = A.map(held, (entry) => entry.name)
  const discoveries = A.sort(A.filter(names, isDiscovery), Order.String)
  if (A.contains(names, scanRecordFile)) return yield* recordedScan({ path, discoveries })
  if (A.isReadonlyArrayEmpty(discoveries)) return noScan(path)
  return { files: A.map(discoveries, (name) => repo.join(path, name)), reached: O.none(), missed: [] }
})

/**
 * One discovery file: its completion, then fallow's review of its candidates against the verdicts that belong to it,
 * written beside it. The review runs once with `--require-verdict-for-each-candidate`, whose answer lists every
 * candidate when each has a verdict. When it refuses, it says only that a verdict is required, so the review runs
 * again without the requirement to name each open candidate. A refusal that names none still fails.
 */
const discoveryFindings = Effect.fn("Ci.similarCodeDiscovery")(function* (input: {
  readonly file: string
  readonly committed: SimilarCodeVerdicts
}): Effect.fn.Return<ReadonlyArray<SimilarCodeFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const { file, committed } = input
  const discovery = yield* repo.json(SimilarCodeDiscovery)(repo.resolve(repo.root, file))
  const own = `${file}${verdictsSuffix}`
  const text = yield* encodeVerdicts(verdictsOf({ verdicts: committed, discovery })).pipe(
    Effect.mapError((issue) => RepoError.make({ path: own, message: issue.message }))
  )
  yield* repo.write(repo.resolve(repo.root, own), text)
  const partial = partialFindings({ discovery, file })
  const strict = yield* repo.run("bunx", review({ file, verdicts: own, required: true }))
  if (strict.code === 0) return [...partial, ...answerFindings({ answer: strict, file })]
  const listed = answerFindings({
    answer: yield* repo.run("bunx", review({ file, verdicts: own, required: false })),
    file
  })
  const named = !A.every(listed, SimilarCodeFinding.guards.Reviewed)
  if (named) return [...partial, ...listed]
  // The strict review refused, and the plain one finds no open candidate.
  const otherwise = "it refused the verdicts and gave no reason"
  return [...partial, reviewFailed({ answer: strict, file, otherwise })]
})

/** The same line as a report has it: said, and failing nothing. */
const reportedSentence = (finding: SimilarCodeFinding): Line =>
  out(Str.replace("similar-code FAIL  ", "similar-code FOUND  ")(similarCodeSentence(finding).text))

/**
 * How many runs of fallow work at once, whether they scan a slice or review a discovery: each is a process that works on
 * one core once the vectors are made, and a runner has four.
 */
const runsAtOnce = 4

/**
 * `ci similar-code <candidates>...`: each discovery's JSON file, one per shard of the scan, is complete, and fallow's
 * review finds a verdict in the committed verdicts folder for each of its candidates.
 *
 * **Details**
 *
 * A folder stands for every discovery in it, however often the scan was halved, and not for the verdicts an earlier
 * review wrote beside them. A folder with none fails: nothing was compared. So does a full scan that stopped before its
 * last slice, naming each one it did not finish: a list of open pairs alone reads like the whole of them.
 *
 * As a `report` it lists the same, in the log and in the run's summary, and fails for nothing it found. How far the scan
 * went is in the summary before the review begins, so a review stopped at its time limit leaves that much.
 *
 * @category programs
 */
export const similarCodeStep = Effect.fn("Ci.similarCode")(function* (input: {
  readonly paths: ReadonlyArray<string>
  readonly report: boolean
}): Effect.fn.Return<void, RepoError | CheckFailed, Repo | Runner> {
  const { paths, report } = input
  const committed = yield* committedVerdicts()
  const scans = yield* Effect.forEach(paths, scanAt, { concurrency: 1 })
  const runner = yield* Runner
  if (report) {
    const reached = A.getSomes(A.map(scans, (scan) => scan.reached))
    yield* runner.summary(
      `### Similar functions\n\n${A.join(A.append(reached, "What the review found follows; with nothing below, it was cut short."), " ")}\n\n`
    )
  }
  const files = A.flatMap(scans, (scan) => scan.files)
  const found = yield* Effect.forEach(files, (file) => discoveryFindings({ file, committed }), {
    concurrency: runsAtOnce
  })
  const missed = A.flatMap(scans, (scan) => scan.missed)
  const findings = joinedFindings(A.isReadonlyArrayEmpty(missed) ? found : A.prepend(found, missed))
  if (!report) {
    yield* emit(similarCodeSentence)(findings)
    return
  }
  yield* emit(reportedSentence)(findings)
  const lines = A.map(findings, (finding) => reportedSentence(finding).text)
  yield* runner.summary(`\`\`\`text\n${A.join(lines, "\n")}\n\`\`\`\n`)
})

const discover = (input: { readonly base: string; readonly file: string }) => [
  "fallow",
  "similar-code",
  "--changed-since",
  input.base,
  "--format",
  "json",
  "--quiet",
  "--output-file",
  input.file
]

const scanOnce = Effect.fn("Ci.similarCodeScanOnce")(function* (input: {
  readonly args: ReadonlyArray<string>
  readonly file: string
  readonly attempt: number
}): Effect.fn.Return<number, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("bunx", input.args)
  if (answer.code !== 0) {
    return yield* RepoError.make({
      path: input.file,
      message: `fallow similar-code ended with exit code ${answer.code}: ${Str.trim(answer.stderr)}`
    })
  }
  const discovery = yield* repo.json(SimilarCodeDiscovery)(repo.resolve(repo.root, input.file))
  const left = unembedded(discovery)
  yield* Console.log(
    left === 0
      ? `similar-code scan ${input.attempt}: every function has a vector`
      : `similar-code scan ${input.attempt}: ${left} functions have no vector yet; the next run embeds them from the cache`
  )
  return left
})

const scanFrom = (input: {
  readonly args: ReadonlyArray<string>
  readonly file: string
  readonly attempt: number
}): Effect.Effect<number, RepoError, Repo> =>
  scanOnce(input).pipe(
    Effect.filterOrElse(
      (left) => left === 0 || input.attempt >= scanAttempts,
      () => scanFrom({ ...input, attempt: input.attempt + 1 })
    )
  )

/**
 * How many source files one slice of a full scan starts with: about 80 functions, whose pairs with every other function
 * stay under fallow's 1,000,000 comparisons. A slice that still reaches the limit is halved.
 *
 * @category constants
 */
export const sliceFiles = 48

/**
 * The most candidates fallow lists in one discovery (its `max_candidates`): a slice's discovery lists all it found.
 *
 * @category constants
 */
export const sliceCandidates = 4096

// literal-case: fallow writes its skip reasons in kebab case.
const ComparisonStop = LiteralKit(["comparison-limit"]).pipe(
  $I.annotate("ComparisonStop", {
    description: "Why the comparison phase left pairs uncompared: fallow's fixed limit of comparisons in one run"
  })
)

const isComparisonStop = S.is(ComparisonStop)

/**
 * Whether a discovery left pairs uncompared at fallow's comparison limit: its slice holds too many functions for one
 * run.
 *
 * @category predicates
 */
export const comparisonCapped = (discovery: SimilarCodeDiscovery): boolean =>
  A.some(discovery.completion.skips, (skip) => skip.phase === "comparison" && isComparisonStop(skip.reason))

/**
 * Every source file a full scan slices, from git: TypeScript and JavaScript, not declarations.
 *
 * @category constants
 */
export const sourcePathspecs = [
  "*.ts",
  "*.tsx",
  "*.mts",
  "*.cts",
  "*.js",
  "*.jsx",
  "*.mjs",
  "*.cjs",
  ":(exclude)*.d.ts"
]

/**
 * The argv of fallow's discovery of every pair touching one slice's files, all its candidates listed, into `file`.
 *
 * @category constructors
 */
export const sliceDiscovery = (input: {
  readonly files: ReadonlyArray<string>
  readonly file: string
}): ReadonlyArray<string> => [
  "fallow",
  "similar-code",
  ...A.flatMap(input.files, (path) => ["--file", path]),
  "--top",
  `${sliceCandidates}`,
  "--format",
  "json",
  "--quiet",
  "--output-file",
  input.file
]

/**
 * One slice's files in two halves, the first the larger.
 *
 * @category getters
 */
export const halves = (files: ReadonlyArray<string>): readonly [ReadonlyArray<string>, ReadonlyArray<string>] =>
  A.splitAt(files, Math.ceil(files.length / 2))

interface Slice {
  readonly dir: string
  readonly name: string
  readonly files: ReadonlyArray<string>
  /** The configuration fallow reads in place of the repository's own. */
  readonly config: O.Option<string>
}

const halvedSlices = (slice: Slice): ReadonlyArray<Slice> => {
  const [first, second] = halves(slice.files)
  return [
    { ...slice, name: `${slice.name}a`, files: first },
    { ...slice, name: `${slice.name}b`, files: second }
  ]
}

const sliceFile = (slice: Pick<Slice, "dir" | "name">): string => `${slice.dir}/${slice.name}.json`

/**
 * A slice's discovery kept, or, when it reached the comparison limit, replaced by those of the slice's halves. A single
 * file that reaches the limit is kept, its discovery partial. Answers the discovery files kept.
 */
const settledSlice: (slice: Slice) => Effect.Effect<ReadonlyArray<string>, RepoError, Repo> = Effect.fn(
  "Ci.similarCodeSettled"
)(function* (slice: Slice): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const file = sliceFile(slice)
  const discovery = yield* repo.json(SimilarCodeDiscovery)(repo.resolve(repo.root, file))
  if (!comparisonCapped(discovery) || slice.files.length < 2) return [file]
  yield* repo.remove(repo.resolve(repo.root, file))
  yield* Console.log(
    `similar-code slice ${slice.name}: comparison limit reached; halving its ${slice.files.length} files`
  )
  const kept = yield* Effect.forEach(halvedSlices(slice), scanSlice, { concurrency: 1 })
  return A.flatten(kept)
})

/** One slice scanned, resumed while functions lack a vector, and halved while it reaches the comparison limit. */
const scanSlice = Effect.fn("Ci.similarCodeSlice")(function* (
  slice: Slice
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const file = sliceFile(slice)
  const config = O.match(slice.config, { onNone: () => [], onSome: (path) => ["--config", path] })
  const args = A.appendAll(sliceDiscovery({ files: slice.files, file }), config)
  yield* scanFrom({ args, file, attempt: 1 })
  return yield* settledSlice(slice)
})

/** A discovery a scan names itself, whole or halved, or the verdicts a review wrote beside one. */
const ownFile = /^(?:slice|last)-\d{3,}[ab]*\.json(?:\.verdicts\.json)?$/

/** Removes what an earlier scan of the same folder left, whose halves this one may not write over, and its record. */
const clearSlices = Effect.fn("Ci.similarCodeClear")(function* (dir: string): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const held = yield* repo.entries(repo.resolve(repo.root, dir))
  const former = A.filter(
    held,
    (entry) => !entry.directory && (ownFile.test(entry.name) || entry.name === scanRecordFile)
  )
  yield* Effect.forEach(former, (entry) => repo.remove(entry.path), { concurrency: 1, discard: true })
})

/**
 * `ci similar-code-scan <base> <dir>`: fallow's discovery of the functions changed since `base`, written to `dir`, run
 * again while its run limit left functions without a vector, at most `scanAttempts` times. Each run reuses the vectors
 * the last one cached, so the discovery a pull request is held to does not depend on how warm the cache was.
 *
 * **Details**
 *
 * decision: a-change-s-similar-code-scan-is-split-when-it-reaches-the-comparison-limit
 *
 * A change too large for one run is scanned again in halves of its files, as the full scan's slices are, until each
 * discovery compared every pair it was asked about. Only a single file that reaches the limit alone stays partial.
 * Answers the discovery files kept, for `ci similar-code` to review. What an earlier scan left in the folder is
 * removed first, so the folder holds this scan's discoveries alone.
 *
 * @category programs
 */
export const similarCodeScanStep = Effect.fn("Ci.similarCodeScan")(function* (input: {
  readonly base: string
  readonly dir: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  yield* clearSlices(input.dir)
  const change: Slice = { dir: input.dir, name: "slice-000", files: [], config: O.none() }
  const file = sliceFile(change)
  yield* scanFrom({ args: discover({ base: input.base, file }), file, attempt: 1 })
  const discovery = yield* repo.json(SimilarCodeDiscovery)(repo.resolve(repo.root, file))
  return yield* settledSlice({ ...change, files: discovery.generation.scope.paths })
})

/** The most files any of these discoveries did not read. */
const mostUnread = Effect.fn("Ci.similarCodeUnread")(function* (
  kept: ReadonlyArray<string>
): Effect.fn.Return<number, RepoError, Repo> {
  const repo = yield* Repo
  const counts = yield* Effect.forEach(
    kept,
    (file) => repo.json(SimilarCodeDiscovery)(repo.resolve(repo.root, file)).pipe(Effect.map(unreadFiles)),
    { concurrency: 1 }
  )
  return A.reduce(counts, 0, (most, count) => Math.max(most, count))
})

/**
 * How many source files one discovery made for its vectors begins with.
 *
 * **Details**
 *
 * A discovery that reaches fallow's 1,000,000 comparisons makes vectors only for the functions it compared, and so for
 * no more than 1,414 of those it was asked about. The repository's densest 240 files hold 1,311. When any 160 files
 * come near 1,414, ask about fewer at once.
 *
 * @category constants
 */
export const vectorFiles = 160

/**
 * `ci similar-code-vectors <dir>`: discoveries made for the vectors they leave in fallow's cache, which between them
 * hold every function of the repository. Answers their files, which nothing reviews.
 *
 * **When to use**
 *
 * Use where main saves its vectors, so neither a scan of a change nor the night's scan of the whole repository makes
 * them again.
 *
 * **Details**
 *
 * fallow reads at most 10,000 functions a run: those of the files it is asked about first, then the rest in path
 * order. The first discovery asks about the last few files, few enough to stay under the comparison limit, or its
 * halves do. It therefore makes a vector for every function it reads, and it says how many files it did not read.
 * The others ask about those, the ones before the first discovery's in path order, and a slice's more, for a file
 * fallow and git order differently.
 *
 * @category programs
 */
export const similarCodeVectorsStep = Effect.fn("Ci.similarCodeVectors")(function* (
  dir: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const files = yield* gitListed(sourcePathspecs)
  const last = A.takeRight(files, sliceFiles)
  const first = yield* scanSlice({ dir, name: "slice-000", files: last, config: O.none() })
  const unread = yield* mostUnread(first)
  const before = unread === 0 ? [] : A.takeRight(A.dropRight(files, sliceFiles), unread + sliceFiles)
  const others = yield* Effect.forEach(
    A.chunksOf(before, vectorFiles),
    (asked, index) => {
      const file = `${dir}/vectors-${index}.json`
      return scanFrom({ args: sliceDiscovery({ files: asked, file }), file, attempt: 1 }).pipe(Effect.as(file))
    },
    { concurrency: 1 }
  )
  return [...first, ...others]
})

/**
 * How many parts the night deals a full scan's slices into, one for each runner.
 *
 * @category constants
 */
export const scanParts = 8

/**
 * One part of a full scan, counted from 1
 *
 * @see {@link ScanPart.Encoded} for the number a workflow's matrix gives
 * @category models
 */
export const ScanPart = S.Int.check(
  S.isBetween({ minimum: 1, maximum: scanParts }, { expected: `a part from 1 to ${scanParts}` })
).pipe($I.annotate("ScanPart", { description: "One part of a full scan, counted from 1" }))

export type ScanPart = typeof ScanPart.Type

export declare namespace ScanPart {
  /**
   * The part's number as a flag gives it.
   *
   * @see {@link ScanPart} for the schema that refuses a part no runner has
   * @category models
   */
  export type Encoded = number
}

/** A slice of a full scan before a folder is chosen for it: its name and its files. */
type NamedSlice = Pick<Slice, "name" | "files">

/**
 * The slices of a full scan, or those of one of its parts: every `scanParts`th slice, from the part's own.
 *
 * **Details**
 *
 * The files of `scanParts` slices are dealt to them in turn. Neighbours in path order are alike: a folder of files with
 * many functions, left together, made one slice that was halved over and over, and its part ran about twice as long as
 * the others. Dealt so, each part takes its share of such a folder.
 *
 * A slice keeps the name its place among all the slices gives it, so the parts' discoveries lie side by side without
 * one replacing another. Every part cuts the same list, so together the parts hold each slice once.
 *
 * @category constructors
 */
export const scanSlices = (input: {
  readonly files: ReadonlyArray<string>
  readonly part: O.Option<ScanPart>
}): ReadonlyArray<NamedSlice> => {
  const dealt = A.flatMap(A.chunksOf(input.files, sliceFiles * scanParts), (round) =>
    A.makeBy(Num.min(scanParts, round.length), (turn) => A.filter(round, (_, index) => index % scanParts === turn))
  )
  const slices = A.map(dealt, (files, index) => ({
    name: `slice-${Str.padStart(3, "0")(`${index}`)}`,
    files
  }))
  return O.match(input.part, {
    onNone: () => slices,
    onSome: (part) => A.filter(slices, (_, index) => index % scanParts === part - 1)
  })
}

/**
 * The files a slice is compared with once more, itself among them, or none when its first run missed no pair of its own.
 *
 * **Details**
 *
 * A slice's run reads the slice first, so the files it leaves out reach back `unread` files and the slice's own from the
 * end. The last files are those and a slice's more, for a file fallow leaves out or orders otherwise than git. A slice
 * among them is compared again with them alone.
 *
 * Two slices whose first runs each left the other out are then compared all the same. The one that left more files out
 * is among the last files, for the other left it out too, and its second run holds the other.
 *
 * **Example** (The last files, for a slice among them)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { lastFiles } from "./SimilarCode.task.ts"
 *
 * const files = A.makeBy(200, (index) => `${index}.ts`)
 *
 * lastFiles({ files, slice: ["199.ts"], unread: 2 }).length // => 98
 * lastFiles({ files, slice: ["0.ts"], unread: 2 }).length // => 0
 * ```
 *
 * @category getters
 */
export const lastFiles = (input: {
  readonly files: ReadonlyArray<string>
  readonly slice: ReadonlyArray<string>
  readonly unread: number
}): ReadonlyArray<string> => {
  if (input.unread === 0) return []
  const last = A.takeRight(input.files, input.unread + 2 * sliceFiles)
  const held = HashSet.fromIterable(last)
  if (!A.some(input.slice, (file) => HashSet.has(held, file))) return []
  return A.appendAll(
    A.filter(input.slice, (file) => !HashSet.has(held, file)),
    last
  )
}

/**
 * Where a scan writes the configuration that hides every file but the last from one slice, from the root: a folder git
 * ignores. Each slice has its own, since several are scanned at once and hide different files.
 *
 * @category getters
 */
export const lastFilesConfig = (slice: string): string => `.fallow/last-files-${slice}.json`

/** The repository's configuration with files hidden from the similar-code scan, each by a glob of its own. */
const encodeHidden = S.encodeEffect(
  S.fromJsonString(S.Struct({ extends: S.String, similarCode: S.Struct({ ignore: S.Array(S.String) }) }))
)

/** A path as a glob that matches it alone. */
const literally = Str.replace(/[[\]{}*?]/g, "[$&]")

/**
 * A slice compared again with the last files alone, when it is among those its own run left files of unread. Answers
 * the discovery files kept, none when no pair was missed.
 */
const lastScan = Effect.fn("Ci.similarCodeLast")(function* (input: {
  readonly files: ReadonlyArray<string>
  readonly slice: Slice
  readonly kept: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const { files, slice } = input
  const unread = yield* mostUnread(input.kept)
  const among = lastFiles({ files, slice: slice.files, unread })
  if (A.isReadonlyArrayEmpty(among)) return []
  const repo = yield* Repo
  const config = lastFilesConfig(slice.name)
  const read = HashSet.fromIterable(among)
  const hidden = A.filter(files, (file) => !HashSet.has(read, file))
  const text = yield* encodeHidden({
    extends: "../.fallowrc.jsonc",
    similarCode: { ignore: A.map(hidden, literally) }
  }).pipe(Effect.mapError((issue) => RepoError.make({ path: config, message: issue.message })))
  yield* repo.write(repo.join(repo.root, config), text)
  const name = Str.replace("slice", "last")(slice.name)
  yield* Console.log(
    `similar-code ${slice.name}: ${unread} files unread; compared again with the last ${among.length}, as ${name}`
  )
  return yield* scanSlice({ ...slice, name, config: O.some(config) })
})

const encodeRecord = S.encodeEffect(S.fromJsonString(ScanRecord))

/** Writes how far a full scan went. */
const keepRecord = Effect.fn("Ci.similarCodeRecord")(function* (input: {
  readonly dir: string
  readonly record: ScanRecord
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const file = repo.join(input.dir, scanRecordFile)
  const text = yield* encodeRecord(input.record).pipe(
    Effect.mapError((issue) => RepoError.make({ path: file, message: issue.message }))
  )
  yield* repo.write(repo.resolve(repo.root, file), text)
})

/**
 * `ci similar-code-full [--part <n>] <dir>`: fallow's similar-code discovery of the whole repository, in slices of
 * source files, so that no run reaches fallow's fixed comparison limit. Each slice's discovery is a JSON file in `dir`,
 * for `ci similar-code` to review; a pair across two slices is listed by both. With a part, only that part's slices are
 * scanned.
 *
 * **Details**
 *
 * fallow reads at most 10,000 functions a run, the slice's own first and then the rest in path order, so the last files
 * of the repository go unread. A slice among them is compared a second time with those files alone (`last-NNN.json`), and
 * every pair of files is then compared in one discovery or another. The folder's `scan-record.json` says which slices
 * are done, for a review of a scan that was stopped.
 *
 * The first slice is scanned alone: its run makes the vectors the cache lacks. The others then only read them, so four
 * are scanned at once.
 *
 * **Gotchas**
 *
 * `ci similar-code` still warns of the files each first run left unread. A `last-NNN.json` that leaves files unread
 * means the last files hold more than 10,000 functions themselves, and pairs among them are missed again.
 *
 * @category programs
 */
export const similarCodeFullStep = Effect.fn("Ci.similarCodeFull")(function* (input: {
  readonly dir: string
  readonly part: O.Option<ScanPart>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const { dir, part } = input
  const files = yield* gitListed(sourcePathspecs)
  const slices = scanSlices({ files, part })
  const scan = O.match(part, {
    onNone: () => "similar-code full scan",
    onSome: (one) => `similar-code full scan, part ${one} of ${scanParts}`
  })
  const repo = yield* Repo
  yield* clearSlices(dir)
  const names = A.map(slices, (slice) => slice.name)
  yield* keepRecord({ dir, record: ScanRecord.make({ slices: names, done: [] }) })
  // One slice at a time adds itself and writes, so no record leaves out a slice that an earlier one held.
  const finished = yield* SynchronizedRef.make<ReadonlyArray<string>>([])
  yield* repo.write(repo.resolve(repo.root, repo.join(dir, "sources.txt")), `${A.join(files, "\n")}\n`)
  yield* Console.log(`${scan}: ${slices.length} slices of the ${files.length} source files`)
  const scanOne = Effect.fnUntraced(function* (
    named: NamedSlice
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
    const slice: Slice = { ...named, dir, config: O.none() }
    const first = yield* scanSlice(slice)
    const again = yield* lastScan({ files, slice, kept: first })
    yield* SynchronizedRef.updateEffect(finished, (before) => {
      const done = A.intersection(names, A.append(before, slice.name))
      return keepRecord({ dir, record: ScanRecord.make({ slices: names, done }) }).pipe(Effect.as(done))
    })
    return A.appendAll(first, again)
  })
  // One slice that fails ends the scan, whichever others are under way, and the error names it.
  const scanNamed = (named: NamedSlice) =>
    scanOne(named).pipe(
      Effect.mapError(({ path, message }) =>
        RepoError.make({ path, message: `${scan}: ${named.name} was not scanned: ${message}` })
      )
    )
  const warmed = yield* Effect.forEach(A.take(slices, 1), scanNamed, { concurrency: 1 })
  const others = yield* Effect.forEach(A.drop(slices, 1), scanNamed, { concurrency: runsAtOnce })
  const kept = A.flatten([...warmed, ...others])
  yield* Console.log(`${scan}: ${kept.length} discoveries in ${dir}`)
  return kept
})

/**
 * {@link similarCodeFullStep}, which says at its end, passed or failed, what the scan cost: its CPU, the most memory its
 * runs of fallow held side by side, and the least the host had left.
 *
 * @category programs
 */
export const measuredFullScan = Effect.fn("Ci.similarCodeMeasured")(function* (
  input: Parameters<typeof similarCodeFullStep>[0]
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | ProcessMeter | Scope.Scope> {
  const meter = yield* ProcessMeter
  const window = yield* meter.open
  const host = yield* meter.host
  const ofAll = O.match(host, { onNone: () => "", onSome: ({ memory }) => ` of ${byteSizeText(memory)}` })
  return yield* similarCodeFullStep(input).pipe(
    Effect.ensuring(
      Effect.flatMap(window.end, (reading) => Console.log(`similar-code full scan: ${readingText(reading)}${ofAll}`))
    )
  )
}, Effect.scoped)
