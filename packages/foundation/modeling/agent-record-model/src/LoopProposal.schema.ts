/**
 * A loop proposal: what the agent loop states on a pull request it opens. It names the one skill, rule, hook or doc it
 * changes, the evidence as counts with how many cases it could not judge, the outcome rate it expects to move and the
 * day it is settled. A proposal carries no session content: its one sentence of prose refuses a redaction placeholder,
 * and a body that quotes a cut session is refused before it is opened.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepositoryName } from "./Common.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the loop's pull request changes
 *
 * @see {@link ChangeKind.Encoded} for the accepted change kind values
 * @category models
 */
export const ChangeKind = LiteralKit(["Skill", "Rule", "Hook", "Doc"]).pipe(
  $I.annotate("ChangeKind", { description: "What the loop's pull request changes" }),
  withStatics((schema) => ({
    /**
     * The change kind, in the words the pull request body uses.
     *
     * @category getters
     */
    changeWords: schema.match({
      Skill: () => "skill",
      Rule: () => "rule",
      Hook: () => "hook",
      Doc: () => "doc"
    })
  }))
)
export type ChangeKind = typeof ChangeKind.Type
export declare namespace ChangeKind {
  /**
   * A change kind, as written out.
   *
   * @see {@link ChangeKind} for the schema that checks the accepted change kind values
   * @category models
   */
  export type Encoded = ChangeKind
}

/**
 * The outcome rate a loop pull request expects to lower
 *
 * @see {@link Measure.Encoded} for the accepted measure values
 * @category models
 */
export const Measure = LiteralKit(["ReworkRate", "RedMainRate"]).pipe(
  $I.annotate("Measure", { description: "The outcome rate a loop pull request expects to lower" }),
  withStatics((schema) => ({
    /**
     * The measure, in the words the pull request body uses.
     *
     * @category getters
     */
    measureWords: schema.match({
      ReworkRate: () => "the thirty-day rework rate",
      RedMainRate: () => "the red-main rate"
    })
  }))
)
export type Measure = typeof Measure.Type
export declare namespace Measure {
  /**
   * A measure, as written out.
   *
   * @see {@link Measure} for the schema that checks the accepted measure values
   * @category models
   */
  export type Encoded = Measure
}

/**
 * The fewest failing cases the loop must show, and the fewest days they must span, before it opens a pull request.
 *
 * @category constants
 */
export const loopBar = { cases: 5, spanDays: 14 } as const

/**
 * How many of the loop's pull requests may be open at once.
 *
 * @category constants
 */
export const loopOpenLimit = 1

/**
 * The label that marks a pull request as the loop's. The public footer gains no mark, so the label is the mark.
 *
 * @category constants
 */
export const loopLabel = "agent-loop"

const redactionPlaceholder = "[REDACTED:"

const LoopText = S.String.check(
  S.isMinLength(1),
  S.isMaxLength(200),
  S.makeFilter((text: string) => !Str.includes(redactionPlaceholder)(text), {
    expected: "text that carries no redaction placeholder"
  })
).pipe($I.annotate("LoopText", { description: "One sentence the loop writes, with no redaction placeholder" }))

const ChangedPath = S.String.check(
  S.isPattern(/^(?!.*\.\.)[A-Za-z0-9_.@-][A-Za-z0-9_./@-]{0,255}$/, {
    expected: "a path in the repository, with no parent step"
  })
).pipe($I.annotate("ChangedPath", { description: "The repository path of the one file the loop changes" }))

const Day = S.String.check(S.isPattern(/^\d{4}-\d\d-\d\d$/, { expected: "a day as YYYY-MM-DD" })).pipe(
  $I.annotate("Day", { description: "A calendar day as YYYY-MM-DD" })
)

const Count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * What a loop pull request states
 *
 * **Details**
 *
 * The cases are failing sessions that show the same pattern, each reworked or reverted. A proposal below the bar of
 * five cases over two weeks does not decode, so the loop cannot open one.
 *
 * @see {@link LoopProposal.Encoded} for fields such as `repository` and `kind`
 * @category models
 */
export class LoopProposal extends S.Opaque<LoopProposal, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The enrolled repository the cases came from" })),
    kind: ChangeKind.pipe(S.annotateKey({ description: "What the pull request changes" })),
    path: ChangedPath.pipe(S.annotateKey({ description: "The one file it changes" })),
    pattern: LoopText.pipe(S.annotateKey({ description: "The failure the cases share, in the loop's own words" })),
    reworked: Count.pipe(S.annotateKey({ description: "Cases whose merge was rewritten within thirty days" })),
    reverted: Count.pipe(S.annotateKey({ description: "Cases whose merge a later commit reverted" })),
    notJudged: Count.pipe(S.annotateKey({ description: "Sessions the loop read but could not judge" })),
    spanDays: Count.pipe(S.annotateKey({ description: "Days between the first case and the last" })),
    expects: Measure.pipe(S.annotateKey({ description: "The rate it expects to lower" })),
    settleBy: Day.pipe(S.annotateKey({ description: "The day its own outcome rows are read" }))
  })
    .check(
      S.makeFilter(
        (proposal: { readonly reworked: number; readonly reverted: number; readonly spanDays: number }) =>
          proposal.reworked + proposal.reverted >= loopBar.cases && proposal.spanDays >= loopBar.spanDays,
        { expected: "at least five failing cases over at least fourteen days" }
      )
    )
    .pipe($I.annotate("LoopProposal", { description: "What a loop pull request states" }))
) {
  static readonly decodeEffect = S.decodeEffect(LoopProposal)
  static readonly decodeOption = S.decodeOption(LoopProposal)
  static readonly is = S.is(LoopProposal)
}

export declare namespace LoopProposal {
  /**
   * A loop proposal, as written out.
   *
   * @see {@link LoopProposal} for the schema that checks fields such as `repository` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly kind: ChangeKind.Encoded
    readonly path: string
    readonly pattern: string
    readonly reworked: number
    readonly reverted: number
    readonly notJudged: number
    readonly spanDays: number
    readonly expects: Measure.Encoded
    readonly settleBy: string
  }
}

/**
 * The dated prediction shared by publication and settlement.
 *
 * @category getters
 */
export const loopPrediction = (proposal: Pick<LoopProposal, "expects" | "settleBy">): string =>
  `Expects to lower ${Measure.measureWords(proposal.expects)}. Read this pull request's own outcome rows starting on ${proposal.settleBy}, at least thirty days after merge.`

/**
 * The body of a loop pull request: counts and the expectation, never a quote from a session.
 *
 * @category getters
 */
export const loopBody = (proposal: LoopProposal): string =>
  A.join(
    [
      `Opened by the agent loop (label \`${loopLabel}\`).`,
      "",
      `Changes one ${ChangeKind.changeWords(proposal.kind)}: \`${proposal.path}\`.`,
      "",
      `Pattern: ${proposal.pattern}`,
      "",
      "| Evidence | Count |",
      "| --- | --- |",
      `| Cases reworked within thirty days | ${proposal.reworked} |`,
      `| Cases reverted | ${proposal.reverted} |`,
      `| Sessions it could not judge | ${proposal.notJudged} |`,
      `| Days the cases span | ${proposal.spanDays} |`,
      "",
      loopPrediction(proposal)
    ],
    "\n"
  )

const quoteMinLength = 12

/**
 * Whether a body quotes a cut session: any run of twelve or more characters of a session's text, between spaces or
 * JSON punctuation, found in the body.
 *
 * @category predicates
 */
export const quotesSession: {
  /**
   * Data-last: the session texts first, for a pipe.
   *
   * **Example** (Checking a body in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { quotesSession } from "./LoopProposal.schema.ts"
   *
   * pipe("Five sessions failed the same way.", quotesSession(['{"text":"PLANTED-MARKER-7f3a"}']))
   * // => false
   * ```
   */
  (transcripts: ReadonlyArray<string>): (body: string) => boolean
  /**
   * Data-first: the body and the session texts.
   *
   * **Example** (Catching a quoted session)
   *
   * ```ts
   * import { quotesSession } from "./LoopProposal.schema.ts"
   *
   * quotesSession("It said PLANTED-MARKER-7f3a.", ['{"text":"PLANTED-MARKER-7f3a"}'])
   * // => true
   * ```
   */
  (body: string, transcripts: ReadonlyArray<string>): boolean
} = dual(2, (body: string, transcripts: ReadonlyArray<string>): boolean =>
  A.some(transcripts, (transcript) =>
    pipe(
      Str.split(/[\s"{}[\],:]+/)(transcript),
      A.filter((piece) => piece.length >= quoteMinLength),
      A.some((piece) => Str.includes(piece)(body))
    )
  )
)

/**
 * Why a run opens no pull request because enough of the loop's are already open, or none when it may open one.
 *
 * @category getters
 */
export const openRefusal = (open: number): O.Option<string> =>
  open >= loopOpenLimit
    ? O.some(`Loop pull requests open: ${open}, allowed: ${loopOpenLimit}. This run opens none.`)
    : O.none()
