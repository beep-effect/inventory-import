/**
 * This module translates between the catalog review and the review region. A row's problem must be the first
 * one still open after applying the current decisions, since accepting a fix does not make the region
 * check the row again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"

import type { Formatters } from "@beep/locale/Formatters"
import type { WordsShape } from "@beep/locale/Words"

import { proposalEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import { englishWords, rowReasons } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import type { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { proposalTraits } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { proposalGroupKey } from "@inventory/catalog-contract/Import/values/ProposalGroup.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { decisionOfRow } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import type { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Field, fields } from "@inventory/catalog-contract/values/Field.value"
import { fieldLabels, fieldWords, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { compared, readCount, readUnitCost } from "@inventory/catalog-domain/Review/CellReading.rules"
import { filledAt } from "@inventory/catalog-domain/Review/CellRules.rules"
import type { Proposal, Review, RivalGroups, StoredDifference } from "@inventory/catalog-domain/Review/Review.rules"
import { Problem } from "@inventory/catalog-domain/Review/Review.rules"
import { ReviewedRow, problemKinds, rowPlace, shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"
import { costText, countText } from "@inventory/catalog-domain/Review/ValueText.rules"
import { ProblemKindId } from "@inventory/catalog-domain/Review/values/ProblemKindId.value"
import { DecisionFlags, fromFlags, toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import type { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import type { SavedDecisions as RegionDecisions } from "@inventory/review/Draft/values/SavedDecisions.value"
import { Choice } from "@inventory/review/Region/values/Choice.value"
import { ColumnMatch as RegionColumnMatch } from "@inventory/review/Region/values/ColumnMatch.value"
import { Confidence as RegionConfidence } from "@inventory/review/Region/values/Confidence.value"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { FixSource } from "@inventory/review/Region/values/FixSource.value"
import { Problem as RegionProblem } from "@inventory/review/Region/values/Problem.value"
import type { ProblemAnswer } from "@inventory/review/Region/values/ProblemAnswer.value"
import { ProblemKind, ProblemTone } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { RivalGroup } from "@inventory/review/Region/values/RivalGroup.value"
import type { RowStanding } from "@inventory/review/Region/values/RowStanding.value"

import { suggestionScoreLabel } from "../Import/SuggestionScore.rules.ts"
import { dimensionsCellText, tagsCellText, vendorsCellText } from "../Items/ItemText.rules.ts"
import { storedChoice } from "./ImportReview.data.ts"
import { ReviewScreen, reviewFieldLabel, reviewKindLabel, reviewScreen } from "./ReviewScreen.catalog.ts"
import { StoredAnswer, isStoredAnswer } from "./values/StoredAnswer.value.ts"

// The catalog's own words for a problem's tone, a proposal's source and its confidence, in the review region's words:
// the catalog keeps its words until its own kits are renamed.
const regionTone: Record<Problem["tone"], ProblemTone> = {
  Blocker: ProblemTone.Enum.Blocker,
  Decision: ProblemTone.Enum.Decision
}
const regionSource: Record<Proposal["by"], FixSource> = { Model: FixSource.Enum.Model, Rule: FixSource.Enum.Rule }
const regionConfidence: Record<Confidence, RegionConfidence> = {
  High: RegionConfidence.Enum.High,
  Medium: RegionConfidence.Enum.Medium,
  Low: RegionConfidence.Enum.Low
}

/**
 * The problem kinds in the region's shape, in the order their headings show.
 *
 * @category converting
 */
export const regionKindsFor = (words: WordsShape): ReadonlyArray<ProblemKind> =>
  A.map(problemKinds, (kind) =>
    ProblemKind.make({
      id: kind.id,
      label: reviewKindLabel(words)(kind.id),
      tone: regionTone[kind.tone],
      // Every kind of the import is one the person can settle on the review screen.
      fixable: true
    })
  )

/**
 * Problem kinds with English descriptions for the review region.
 *
 * @category constants
 */
export const regionKinds = regionKindsFor(englishWords)

// Spaces round a SKU end in a different value on every row (" BLT-0042" is "BLT-0042", "XRR-0266 " is "XRR-0266"), so the
// rule's own groups would be one row each. One group per column, named by what the fix does, settles them all at once;
// each row still shows its own old and new value and is given its own.
const c = ReviewScreen.cases

const toFix: {
  (reason: O.Option<string>, words: WordsShape): (proposal: Proposal) => Fix
  (proposal: Proposal, reason: O.Option<string>, words: WordsShape): Fix
} = dual(3, (proposal: Proposal, reason: O.Option<string>, words: WordsShape): Fix => {
  const { alternatives, confidence, labels, targets } = proposalTraits(proposal.reading)
  return Fix.make({
    reason,
    column: proposal.field,
    to: proposal.to,
    by: O.some(regionSource[proposal.by]),
    confidence: O.some(regionConfidence[confidence]),
    kind: proposal.kind,
    group: O.some(ProblemKindId.is.Spaces(proposal.kind) ? `${proposal.field}:trim` : proposalGroupKey(proposal.group)),
    label: ProblemKindId.is.Spaces(proposal.kind) ? O.some(words.say(c.TrimValue.make({}), reviewScreen)) : O.none(),
    why: {
      basis: words.say(proposal.basis, proposalEvidence),
      scoreLabel: suggestionScoreLabel(words)(proposal),
      // What each value means, when the values do not speak for themselves (for example, which part of an ambiguous
      // date is the month): the words on
      // the buttons that take them.
      ...(A.isReadonlyArrayEmpty(labels) ? {} : { labels: A.map(labels, words.say(proposalEvidence)) }),
      ...(A.isReadonlyArrayEmpty(alternatives) ? {} : { alternatives: alternatives }),
      // An answer that writes another column ("No discontinued date" on a question asked on Active): the region
      // writes it there as a typed value, which the domain's `recheckRow` and the commit read alike.
      ...(A.isReadonlyArrayEmpty(targets) ? {} : { targets: targets })
    }
  })
})

/** The most fields a keep-or-replace button names; the row's question names every one. */
const fieldsOnAButton = 3

type StoredDifferenceSide = keyof Omit<StoredDifference.Encoded, "field">

/**
 * One side of a stored item that differs, on the button that keeps that side: each field with its value as Items
 * holds it (`stored`) or as the file has it (`file`), at most three, then how many more.
 *
 */
const sideNote: {
  (side: StoredDifferenceSide, words: WordsShape): (differences: ReadonlyArray<StoredDifference>) => O.Option<string>
  (differences: ReadonlyArray<StoredDifference>, side: StoredDifferenceSide, words: WordsShape): O.Option<string>
} = dual(
  3,
  (differences: ReadonlyArray<StoredDifference>, side: StoredDifferenceSide, words: WordsShape): O.Option<string> => {
    if (A.isReadonlyArrayEmpty(differences)) return O.none()
    const named = A.map(
      A.take(differences, fieldsOnAButton),
      (difference) => `${reviewFieldLabel(words)(difference.field)} ${compared(difference[side])}`
    )
    const more = differences.length - fieldsOnAButton
    const details = A.join(named, "; ")
    return O.some(more > 0 ? words.say(c.SideMore.make({ details, count: more }), reviewScreen) : details)
  }
)

// The side of the stored item each answer keeps, said on its button.
const sideOf: R.ReadonlyRecord<string, StoredDifferenceSide> = {
  Keep: "stored",
  Replace: "file"
} satisfies Record<StoredAnswer, StoredDifferenceSide>

const lowerInPrompt = S.decodeOption(S.String.pipe(S.decode(SchemaTransformation.toLowerCase())))

const fieldInPrompt =
  (words: WordsShape) =>
  (field: Field): string => {
    if (Field.is.sku(field)) return fieldLabels[field]
    const label = reviewFieldLabel(words)(field)
    const lower = lowerInPrompt(label)
    return O.isSome(lower) ? lower.value : label
  }

const askFor: {
  (words: WordsShape): (problem: Problem) => O.Option<string>
  (problem: Problem, words: WordsShape): O.Option<string>
} = dual(2, (problem: Problem, words: WordsShape): O.Option<string> =>
  O.map(problem.ask, (english) => {
    if (words.tag === englishWords.tag) return english
    const say = words.say(reviewScreen)
    const typeField = () =>
      c.TypeField.make({
        field: O.match(problem.field, {
          onNone: () => reviewKindLabel(words)(problem.kind),
          onSome: fieldInPrompt(words)
        })
      })
    return say(
      ProblemKindId.matchOrElse(
        problem.kind,
        {
          Name: () => c.ShortenName.make({}),
          Category: () => c.PickCategory.make({}),
          Uom: () => c.PickUnit.make({}),
          Boolean: () => c.ChooseBoolean.make({}),
          Discontinued: () => c.ChooseNotActive.make({}),
          Date: () => c.TypeDate.make({}),
          Tags: () => c.TypeTags.make({}),
          Dimensions: () => c.CorrectDimensions.make({}),
          Vendors: () =>
            RowReason.guards.PreferredVendors(problem.reason)
              ? c.ChoosePreferredVendor.make({})
              : c.CorrectVendors.make({}),
          Clash: () => c.TypeAnotherSku.make({}),
          Duplicate: () => c.TypeAnotherSku.make({})
        },
        typeField
      )
    )
  })
)

/**
 * The values a person picks from when a cell has to be one of a short list and no rule has a reading of it: the
 * categories, the units of measure, true or false, or what to do with a stored item that differs. The list is the
 * domain's (`Problem.choices`). None is proposed in the cell and none is suggested. Keep and replace each name the
 * values they keep: the stored item's on Keep, the file's on Replace (`differences`, the row's own).
 */
type ProblemChoices = O.Option<{ readonly ask: string; readonly choices: ReadonlyArray<Choice> }>

const choicesFor: {
  (differences: ReadonlyArray<StoredDifference>, words: WordsShape): (problem: Problem) => ProblemChoices
  (problem: Problem, differences: ReadonlyArray<StoredDifference>, words: WordsShape): ProblemChoices
} = dual(3, (problem: Problem, differences: ReadonlyArray<StoredDifference>, words: WordsShape): ProblemChoices => {
  if (O.isSome(problem.proposal) || A.isReadonlyArrayEmpty(problem.choices)) return O.none()
  const say = words.say(reviewScreen)
  return O.map(problem.field, (field) => ({
    ask: ProblemKindId.is.Changed(problem.kind)
      ? say(c.KeepOrReplace.make({}))
      : O.match(askFor(problem, words), {
          onNone: () =>
            say(
              c.ChooseField.make({
                field:
                  words.tag === englishWords.tag
                    ? Field.is.sku(field)
                      ? "sku"
                      : fieldWords[field]
                    : fieldInPrompt(words)(field)
              })
            ),
          onSome: (ask) => ask
        }),
    choices: A.map(problem.choices, (value) =>
      Choice.make({
        value,
        label:
          ProblemKindId.is.Changed(problem.kind) && isStoredAnswer(value)
            ? StoredAnswer.match(value, {
                Keep: () => say(c.KeepStored.make({})),
                Replace: () => say(c.ReplaceStored.make({}))
              })
            : value,
        note: ProblemKindId.is.Changed(problem.kind)
          ? O.flatMap(R.get(sideOf, value), (side) => sideNote(differences, side, words))
          : O.none()
      })
    )
  }))
})

// The review's rows that share a SKU as the region holds them: each group made once, under the key a problem's
// `rivals` names, and handed to every row of the group.
type RegionRivalGroups = R.ReadonlyRecord<string, RivalGroup>

/**
 * The review's rows that share a SKU as the region holds them, each group made once for all its rows.
 *
 * @category converting
 */
export const regionRivalGroups = (groups: RivalGroups): RegionRivalGroups =>
  R.filterMap(groups, (ids) =>
    A.isReadonlyArrayNonEmpty(ids) ? Result.succeed(RivalGroup.make({ ids })) : Result.failVoid
  )

/**
 * A domain problem as the region shows it. Its proposal rides along as the fix; a value with no proposal that has to
 * be one of a short list is a pick between equal buttons (`choices`) instead of a box to type in. The rows it names as
 * its rivals are the group its `rivals` key names in `groups`.
 */
interface ProblemDisplay {
  readonly withoutRivals: boolean
  readonly groups: RegionRivalGroups
  readonly stored: ReadonlyArray<StoredDifference>
}

type ReaderProblemDisplay = ProblemDisplay & { readonly problem: Problem; readonly words: WordsShape }

/**
 * Project a row problem and its proposed fix into the reader’s review region.
 *
 * @category converting
 */
export const readerRegionProblem = (options: ReaderProblemDisplay): RegionProblem => {
  const { problem, words } = options
  const pick = choicesFor(problem, options.stored, words)
  const column = ProblemKindId.is.Changed(problem.kind) ? O.some(storedChoice) : problem.field
  // A pick between equal buttons, else the proposal, else a value to type into its column.
  const answer = O.match(O.all({ pick, column }), {
    onSome: ({ pick, column }): ProblemAnswer => ({ kind: "Pick", column, choices: pick.choices }),
    onNone: () =>
      O.match(problem.proposal, {
        onSome: (proposal): ProblemAnswer => ({ kind: "Fix", column, fix: toFix(proposal, O.none(), words) }),
        onNone: () =>
          O.match(column, {
            onSome: (column): ProblemAnswer => ({ kind: "Type", column }),
            onNone: (): ProblemAnswer => ({ kind: "None" })
          })
      })
  })
  return RegionProblem.make({
    kind: problem.kind,
    tone: O.some(Problem.match(problem, { Blocker: () => regionTone.Blocker, Decision: () => regionTone.Decision })),
    reason: O.some(words.say(problem.reason, rowReasons)),
    answer,
    ask: pick.pipe(
      O.map((pick) => pick.ask),
      O.orElse(() => askFor(problem, words))
    ),
    note: O.map(problem.note, (note) => {
      if (words.tag === englishWords.tag) return note
      if (RowReason.guards.StoredDiffers(problem.reason))
        return words.say(c.DifferentValues.make({ count: problem.reason.differences.length }), reviewScreen)
      return words.say(problem.reason, rowReasons)
    }),
    rivals: options.withoutRivals ? O.none() : O.flatMap(problem.rivals, (key) => R.get(options.groups, key))
  })
}

/**
 * Project a row problem into the English review region.
 *
 * @category converting
 */
export const toRegionProblem: {
  /**
   * Data-last. Keeping the problem kind for grouping in the review.
   *
   * **Example** (Keeping the problem kind for grouping in the review)
   *
   * ```ts
   * import { toRegionProblem } from "@inventory/catalog-web/Review/ImportReview.rules"
   * import { Problem } from "@inventory/catalog-domain/Review/Review.rules"
   * import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
   * import * as O from "effect/Option"
   *
   * const problem = Problem.make({ tone: "Blocker", kind: "Sku", field: O.some("sku"), reason: RowReason.cases.InvalidSku.make({ cell: "?" }), ask: O.none() })
   *
   * toRegionProblem({ withoutRivals: true, groups: {}, stored: [] })(problem).kind // => "Sku"
   * ```
   */
  (options: ProblemDisplay): (problem: Problem) => RegionProblem
  /**
   * Data-first. Offering a typed correction for an invalid SKU.
   *
   * **Example** (Offering a typed correction for an invalid SKU)
   *
   * ```ts
   * import { toRegionProblem } from "@inventory/catalog-web/Review/ImportReview.rules"
   * import { Problem } from "@inventory/catalog-domain/Review/Review.rules"
   * import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
   * import * as O from "effect/Option"
   *
   * const problem = Problem.make({ tone: "Blocker", kind: "Sku", field: O.some("sku"), reason: RowReason.cases.InvalidSku.make({ cell: "?" }), ask: O.none() })
   *
   * toRegionProblem(problem, { withoutRivals: false, groups: {}, stored: [] }).answer.kind // => "Type"
   * ```
   */
  (problem: Problem, options: ProblemDisplay): RegionProblem
} = dual(2, (problem: Problem, options: ProblemDisplay) =>
  readerRegionProblem({ ...options, problem, words: englishWords })
)

/**
 * The problem still open on a row after its typed values were checked again.
 *
 * **Details**
 *
 * The check reads the typed values and never asks keep-or-replace. A row whose own problem is that question keeps
 * it, with its stored values, until the person answers: a typed value settles nothing about the stored item.
 *
 * @category getters
 */
export const openAfterRecheck = (input: {
  readonly checked: O.Option<RegionProblem>
  readonly row: ReviewRow
  readonly cells: R.ReadonlyRecord<string, string>
}): O.Option<RegionProblem> =>
  O.orElse(input.checked, () =>
    O.filter(
      ReviewRow.problemOf(input.row),
      ({ kind }) => ProblemKindId.is.Changed(kind) && !O.exists(R.get(input.cells, storedChoice), isStoredAnswer)
    )
  )

/**
 * A row's reason on screen: its first problem's sentence and, when the row has more, how many more wait behind it
 * (`ReviewedRow.reasons` holds one sentence per problem). They come up one at a time as each is settled.
 *
 */
const reasonShownFor: {
  (count: number, words: WordsShape): (first: string) => string
  (first: string, count: number, words: WordsShape): string
} = dual(3, (first: string, count: number, words: WordsShape): string =>
  count > 1 ? words.say(c.ReasonMore.make({ first, count: count - 1 }), reviewScreen) : first
)

/**
 * Show the first reason and the number of others in English.
 *
 * @category formatting
 */
export const reasonShown: {
  /**
   * Data-last. Showing a single reason in full.
   *
   * **Example** (Showing a single reason in full)
   *
   * ```ts
   * import { reasonShown } from "@inventory/catalog-web/Review/ImportReview.rules"
   *
   * reasonShown(1)("SKU is empty.") // => "SKU is empty."
   * ```
   */
  (count: number): (first: string) => string
  /**
   * Data-first. Show the first reason and the number of others in English.
   *
   * **Example** (Show the first reason and the number of others in English)
   *
   * ```ts
   * import { reasonShown } from "@inventory/catalog-web/Review/ImportReview.rules"
   *
   * reasonShown("SKU is empty.", 3) // => "SKU is empty. And 2 more."
   * ```
   */
  (first: string, count: number): string
} = dual(2, (first: string, count: number): string => reasonShownFor(first, count, englishWords))

/**
 * What a row left out for a kept row offers, as the region takes it: the SKU the two share and the kept row as its
 * one rival. The button's words are the review's own for two rows with one SKU (`problemsOf`'s `ask`), which the
 * review no longer hands over once the row is left out.
 *
 * **Example** (Remembering the rival of a row that was left out)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { leftOutOffer } from "@inventory/catalog-web/Review/ImportReview.rules"
 *
 * O.map(leftOutOffer("row-4").rivals, (group) => group.ids) // => O.some(["row-4"])
 * ```
 */
const leftOutOfferFor =
  (words: WordsShape) =>
  (kept: string): RegionProblem =>
    RegionProblem.make({
      kind: ProblemKindId.Enum.Clash,
      answer: { kind: "Type", column: "sku" },
      ask: O.some(words.say(c.TypeAnotherSku.make({}), reviewScreen)),
      rivals: O.some(RivalGroup.make({ ids: [kept] }))
    })

/**
 * Offer a new SKU to the reader for a row left out in favor of a twin.
 *
 * @category converting
 */
export const leftOutOffer = leftOutOfferFor(englishWords)

/** What every row of one review is read with: the decisions, the reader's words and the groups of shared SKUs. */
interface RowContext {
  readonly decisions: SavedDecisions
  readonly words: WordsShape
  readonly groups: RegionRivalGroups
  /** Under each group's key, its first two rows whose SKU the person typed: a row's rival typed one if either is not it. */
  readonly typedSku: R.ReadonlyRecord<string, ReadonlyArray<string>>
}

const toRegionRow: {
  (context: RowContext): (row: ReviewedRow) => ReviewRow
  (row: ReviewedRow, context: RowContext): ReviewRow
} = dual(2, (row: ReviewedRow, context: RowContext): ReviewRow => {
  const { decisions, words } = context
  const where = {
    id: row.id,
    line: row.rowNumber,
    label: O.map(row.part, (part) => rowPlace({ rowNumber: row.rowNumber, label: O.some(part.label) }))
  }
  // Already stored: nothing to decide and nothing written; the region counts it apart under All with its tag.
  if (ReviewedRow.guards.Already(row))
    return ReviewRow.make({ ...where, cells: row.file, standing: { kind: "Stored" } })
  const decided = decisionOfRow(decisions, row.id)
  const accepted = decided.accepted
  // A lossless rule fix is always offered through `applied` (the region holds it back or puts it in force from
  // the decisions). A fix the person accepted joins them, so the region shows it in force and moves on.
  // Each carries the domain's sentence for the value it changes, so a fix held back for the person says why too.
  const applied = A.map(
    A.filter(
      row.proposals,
      (proposal) => proposalTraits(proposal.reading).lossless || A.contains(accepted, proposal.field)
    ),
    (proposal) => {
      const message = A.findFirst(row.problems, (problem) => O.contains(problem.field, proposal.field))
      return toFix(
        proposal,
        O.map(message, (problem) => reasonShownFor(words.say(problem.reason, rowReasons), row.reasons.length, words)),
        words
      )
    }
  )
  const open = A.findFirst(
    row.problems,
    (problem) => !O.exists(problem.proposal, (proposal) => proposalTraits(proposal.reading).lossless)
  )
  // The region settles a row with rivals by itself once a rival's SKU was typed, and reads a kept row from its
  // rivals' decisions. The server knows more (a typed SKU can collide again, and it sees every row that shares the
  // SKU), so on a kept row and beside a typed SKU the problem is handed over without its rivals and stays open until
  // the domain says it is settled.
  const stricter = O.exists(
    open,
    (open) =>
      hasKeep(decided) ||
      open.rivals.pipe(
        O.flatMap((key) => R.get(context.typedSku, key)),
        O.exists((typed) => A.some(typed, (id) => id !== row.id))
      )
  )
  const problem = open.pipe(
    O.map((open) =>
      RegionProblem.make(
        Struct.assign(
          readerRegionProblem({
            problem: open,
            words,
            withoutRivals: stricter,
            groups: context.groups,
            stored: shownDifferences(row.stored, row.values.uom)
          }),
          {
            reason: O.some(reasonShownFor(words.say(open.reason, rowReasons), row.reasons.length, words))
          }
        )
      )
    ),
    O.orElse(
      // What such a row still offers: the kept row side by
      // side, and another SKU, which makes it its own row again. The region does not ask it or count it.
      () => O.map(row.leftOutFor, leftOutOfferFor(words))
    )
  )
  const standing = row.leftOutFor.pipe(
    // Left out because another row with its SKU was kept: the review's own sentence, which names the kept row.
    O.flatMap(() => row.reason),
    O.match({
      onSome: (reason): RowStanding => ({ kind: "LeftOut", reason: words.say(reason, rowReasons), problem }),
      onNone: () =>
        O.match(problem, {
          onNone: (): RowStanding => ({ kind: "Open" }),
          // Where the domain counts the row: Cannot import when any problem needs a typed value, however the first
          // reads.
          onSome: (problem): RowStanding => ({
            kind: "Problem",
            problem,
            blocked: ReviewedRow.isAnyOf(["Decision", "Cannot"])(row)
              ? O.some(ReviewedRow.guards.Cannot(row))
              : O.none()
          })
        })
    })
  )
  return ReviewRow.make({
    ...where,
    cells: row.file,
    ...(A.isReadonlyArrayEmpty(applied) ? {} : { applied }),
    standing
  })
})

/**
 * A review with its rows as the person reads them, and what those rows were worded from.
 *
 * @category models
 */
export interface WordedReview {
  readonly current: Review
  readonly decisions: SavedDecisions
  readonly words: WordsShape
  readonly rows: ReadonlyArray<ReviewRow>
}

/**
 * Words a review's rows, handing back the row worded before where nothing it is worded from changed: its own review and
 * decision, in the same words. A row read with its group of shared SKUs changes with the others, so it is always worded
 * again.
 */
const wordedAfter =
  ({ before, context }: { readonly before: WordedReview; readonly context: RowContext }) =>
  (row: ReviewedRow, index: number): ReviewRow =>
    O.match(O.all({ was: A.get(before.current.rows, index), worded: A.get(before.rows, index) }), {
      onNone: () => toRegionRow(row, context),
      onSome: ({ was, worded }) =>
        before.words === context.words &&
        !A.some(row.problems, (problem) => O.isSome(problem.rivals)) &&
        Eq.equals(was, row) &&
        Eq.equals(decisionOfRow(before.decisions, row.id), decisionOfRow(context.decisions, row.id))
          ? worded
          : toRegionRow(row, context)
    })

/**
 * The rows the person reviews: every item row of the file, the ones whose SKU is already stored as `stored` rows
 * (counted apart, nothing to decide), so the tabs add up to the file and a second load of the same file says so.
 *
 * **Details**
 *
 * With the review worded `before`, a row that did not change is handed back as the object it was. Wording a row takes
 * far longer than comparing it, and a decision changes few of a file's rows.
 *
 * @category converting
 */
export const readerRegionRows = ({
  current,
  decisions,
  words,
  before
}: Omit<WordedReview, "rows"> & { readonly before: O.Option<WordedReview> }): ReadonlyArray<ReviewRow> => {
  // Each group of rows sharing a SKU is worked out once here, never once per row: a SKU on thousands of rows would
  // otherwise cost the square of them.
  const context: RowContext = {
    decisions,
    words,
    groups: regionRivalGroups(current.rivalGroups),
    typedSku: R.map(current.rivalGroups, (ids) =>
      A.take(
        A.filter(ids, (id) => R.has(decisionOfRow(decisions, id).edits, "sku")),
        2
      )
    )
  }
  return A.map(
    current.rows,
    O.match(before, {
      onNone: () => (row: ReviewedRow) => toRegionRow(row, context),
      onSome: (before) => wordedAfter({ before, context })
    })
  )
}

/**
 * Project the import and its saved decisions into English review rows.
 *
 * @category converting
 */
export const toRegionRows: {
  /**
   * Data-last. Keeping row identities when applying saved decisions.
   *
   * **Example** (Keeping row identities when applying saved decisions)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { toRegionRows } from "@inventory/catalog-web/Review/ImportReview.rules"
   * import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
   * import { review, noHistory } from "@inventory/catalog-domain/Review/Review.rules"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import * as O from "effect/Option"
   *
   * const table = StagedTable.make({ fileName: "rows.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, columns: [{ index: 0, letter: "A", label: "SKU" }], rows: [{ rowNumber: 2, cells: [{ text: "BOLT-01", shown: O.none() }] }], notes: [] })
   * const current = review({ ...noHistory, table, formatters: englishReviewFormatters, choices: [], decisions: {}, storedItems: [] })
   *
   * A.map(toRegionRows({})(current), (row) => row.id) // => ["row-2"]
   * ```
   */
  (decisions: SavedDecisions): (current: Review) => ReadonlyArray<ReviewRow>
  /**
   * Data-first. Keeping spreadsheet row numbers in the review.
   *
   * **Example** (Keeping spreadsheet row numbers in the review)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { toRegionRows } from "@inventory/catalog-web/Review/ImportReview.rules"
   * import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
   * import { review, noHistory } from "@inventory/catalog-domain/Review/Review.rules"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import * as O from "effect/Option"
   *
   * const table = StagedTable.make({ fileName: "rows.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, columns: [{ index: 0, letter: "A", label: "SKU" }], rows: [{ rowNumber: 2, cells: [{ text: "BOLT-01", shown: O.none() }] }], notes: [] })
   * const current = review({ ...noHistory, table, formatters: englishReviewFormatters, choices: [], decisions: {}, storedItems: [] })
   *
   * A.map(toRegionRows(current, {}), (row) => row.line) // => [2]
   * ```
   */
  (current: Review, decisions: SavedDecisions): ReadonlyArray<ReviewRow>
} = dual(2, (current: Review, decisions: SavedDecisions): ReadonlyArray<ReviewRow> =>
  readerRegionRows({ current, decisions, words: englishWords, before: O.none() })
)

/**
 * The region's decisions as the server takes them: the region's `ReviewDecision` as the flags the server stores, and a
 * keep-or-replace answer moved from the typed values (`edits[storedChoice]`) to `stored`, where the review reads it.
 *
 * @category converting
 */
export const toServerDecision = (decision: ReviewDecision): RowDecision => {
  // Decode the review library's encoded flags once, so edited fields are required from here on.
  const row = RowDecision.fromFlags(toFlags(decision))
  return R.get(decision.edits, storedChoice).pipe(
    O.filter(isStoredAnswer),
    O.match({
      onNone: () => row,
      onSome: (answer) =>
        Struct.assign(row, {
          edits: R.remove(row.edits, storedChoice),
          stored: StoredAnswer.match(answer, {
            Keep: (): StoredChoice => StoredChoice.cases.Keep.make({}),
            Replace: (): StoredChoice => StoredChoice.cases.Replace.make({})
          })
        })
    })
  )
}

/**
 * Convert each decision shown in the region to the catalog's saved decision.
 *
 * @category converting
 */
export const toServerDecisions = (decisions: RegionDecisions): SavedDecisions => R.map(decisions, toServerDecision)

/**
 * The server's decisions as the region holds them: the inverse of `toServerDecisions`.
 *
 * @category converting
 */
export const toRegionDecisions = (decisions: SavedDecisions): RegionDecisions =>
  R.map(decisions, (decision) => {
    const { stored, ...flags } = RowDecision.toFlags(decision)
    return fromFlags(
      DecisionFlags.make(stored === "Undecided" ? flags : { ...flags, edits: R.set(flags.edits, storedChoice, stored) })
    )
  })

// The name and the description are sentences: they share the room and end in an ellipsis, whole on hover. Every other
// column is as wide as its longest value, measured by the region, and never cut; short of room the lowest priority
// moves into the row's detail and the SKU under the name. What is drawn for a cost, the tags, the dimensions and the
// vendors is what the Items page draws; the file's text is what the checks and the edits see.
const layout: Record<Field, Omit<Parameters<typeof ReviewColumn.make>[0], "id" | "label" | "match">> = {
  name: { display: identity, size: "Fill", width: O.some(200), core: true },
  sku: { display: identity, search: true, under: true, context: true, code: true, priority: O.some(9) },
  category: { display: identity, core: true, facet: true, priority: O.some(8) },
  uom: { display: identity, core: true, facet: true, context: true, priority: O.some(8) },
  unitCost: { align: O.some("right"), core: true, priority: O.some(7), display: costText },
  // A quantity is counted in the row's own unit of measure; an empty one is imported as the default the brief gives.
  quantityOnHand: {
    align: O.some("right"),
    priority: O.some(6),
    unitFrom: O.some("uom"),
    byDefault: O.some("0"),
    display: countText
  },
  reorderPoint: { align: O.some("right"), priority: O.some(3), unitFrom: O.some("uom"), display: countText },
  isActive: { display: identity, priority: O.some(4), byDefault: O.some("true") },
  lotTracked: { display: identity, priority: O.some(2), byDefault: O.some("false") },
  tags: { priority: O.some(2), display: tagsCellText },
  firstReceivedOn: { display: identity, priority: O.some(3) },
  discontinuedOn: { display: identity, priority: O.some(4) },
  dimensions: { priority: O.some(1), display: dimensionsCellText },
  vendors: { priority: O.some(5), display: vendorsCellText },
  description: { display: identity, size: "Fill", width: O.some(200), hidden: true }
}

// The fields in the screens' order, the name moved first and the description last: a new field gets a column.
const order: ReadonlyArray<Field> = [
  Field.Enum.name,
  ...A.filter(fields, (field) => !Field.is.name(field) && !Field.is.description(field)),
  Field.Enum.description
]

/** Three values of a file column, for the person choosing which column feeds a field. */
const samplesOf: {
  (index: number): (table: StagedTable) => ReadonlyArray<string>
  (table: StagedTable, index: number): ReadonlyArray<string>
} = dual(2, (table: StagedTable, index: number): ReadonlyArray<string> => {
  const steps = Iterable.scan(table.rows, { seen: A.empty<string>(), sample: O.none<string>() }, ({ seen }, row) => {
    const sample = O.filter(filledAt(row, index), (text) => !A.contains(seen, text))
    return { seen: O.match(sample, { onNone: () => seen, onSome: (text) => A.append(seen, text) }), sample }
  })
  return A.fromIterable(
    Iterable.take(
      Iterable.filterMap(
        steps,
        Filter.fromPredicateOption(({ sample }) => sample)
      ),
      3
    )
  )
})

/** The region's columns, from the file's mapping, its unused columns and its staged table. */
type ColumnsOf = {
  /**
   * Data-last: the unused columns and the table first, for a pipe over the mapping.
   */
  (
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): (mapping: ReadonlyArray<ColumnMatch>) => ReadonlyArray<ReviewColumn>
  /**
   * Data-first: the mapping, the unused columns and the table.
   */
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn>
}

/**
 * Our fields as the region's columns, the name first, each saying which file column fed it. A required field with
 * no column is marked unmatched with the unused file columns as candidates: the region then asks for it before
 * anything can be imported.
 *
 * @category constructors
 */
export const regionColumns: {
  /**
   * Data-first: the mapping, the unused columns and the table.
   *
   * **Example** (Including the stored-item answer as a hidden column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { regionColumns } from "@inventory/catalog-web/Review/ImportReview.rules"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import * as O from "effect/Option"
   *
   * const table = StagedTable.make({ fileName: "rows.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, columns: [{ index: 0, letter: "A", label: "SKU" }], rows: [{ rowNumber: 2, cells: [{ text: "BOLT-01", shown: O.none() }] }], notes: [] })
   *
   * O.map(A.findFirst(regionColumns([], [], table), (column) => column.id === "storedItem"), (column) => column.hidden) // => O.some(true)
   * ```
   */
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn>
  /**
   * Data-last: the unused columns and the table first, for a pipe over the mapping.
   *
   * **Example** (Keeping the stored-item answer separate from the file columns)
   *
   * ```ts
   * import { regionColumns } from "@inventory/catalog-web/Review/ImportReview.rules"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import * as O from "effect/Option"
   *
   * const table = StagedTable.make({ fileName: "rows.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, columns: [{ index: 0, letter: "A", label: "SKU" }], rows: [{ rowNumber: 2, cells: [{ text: "BOLT-01", shown: O.none() }] }], notes: [] })
   *
   * regionColumns([], table)([]).at(-1)?.label // => "Stored item"
   * ```
   */
  (
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): (mapping: ReadonlyArray<ColumnMatch>) => ReadonlyArray<ReviewColumn>
} = dual(
  3,
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn> => [
    ...itemColumns(mapping, unused, table),
    // Holds the answer for a row whose SKU is stored with other values; never a column of the file.
    ReviewColumn.make({ display: identity, id: storedChoice, label: "Stored item", hidden: true })
  ]
)

const itemColumns: ColumnsOf = dual(
  3,
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn> =>
    A.map(order, (field) => {
      const match = A.findFirst(mapping, (candidate) => candidate.field === field)
      const column = O.flatMap(match, matchedColumn)
      const missing =
        O.isSome(match) && O.isNone(column) && A.contains(requiredFields, field) && A.isReadonlyArrayNonEmpty(unused)
      return ReviewColumn.make({
        id: field,
        label: fieldLabels[field],
        ...layout[field],
        match: column.pipe(
          O.map((column) =>
            RegionColumnMatch.cases.Matched.make({
              source: column.header,
              by: "Name",
              samples: column.examples
            })
          ),
          O.orElse(() =>
            missing
              ? RegionColumnMatch.cases.Unmatched.makeOption({
                  candidates: A.map(unused, (column) => ({
                    source: column.label,
                    samples: samplesOf(table, column.index)
                  }))
                })
              : O.none()
          )
        )
      })
    })
)

/**
 * Reader-specific headings and numeric cells. Unreadable file values stay as typed for the person to fix.
 *
 * @category converting
 */
export const readerColumns = (input: {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly formatters: Formatters
  readonly words: WordsShape
}) =>
  A.map(input.columns, (column) => {
    const field = A.findFirst(fields, (field) => field === column.id)
    if (O.isNone(field))
      return column.id === storedChoice
        ? ReviewColumn.make(Struct.assign(column, { label: input.words.say(c.StoredItem.make({}), reviewScreen) }))
        : column
    const label = reviewFieldLabel(input.words)(field.value)
    const display = (text: string) => {
      if (Field.is.unitCost(field.value))
        return O.match(readUnitCost(text), {
          onNone: () => text,
          onSome: (cost) => input.formatters.money(cost, "USD")
        })
      if (Field.is.quantityOnHand(field.value) || Field.is.reorderPoint(field.value))
        return O.match(readCount(text), { onNone: () => text, onSome: input.formatters.count })
      return column.display(text)
    }
    return ReviewColumn.make(Struct.assign(column, { label, display }))
  })
