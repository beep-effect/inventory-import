/**
 * "Why flagged?" for the rows on screen: each row named, with every reason it has (not only the first the table
 * shows), and what is proposed for it with its evidence. Answered by the same rules the review and the confirm run,
 * so it works with no model. The row reason catalog words each Problem.reason. Proposal.basis supplies its evidence.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { WordsShape } from "@beep/locale/Words"

import { proposalEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import { rowReasons } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { proposalTraits } from "@inventory/catalog-contract/Import/values/Proposal.value"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import { problemKinds, rowPlace } from "@inventory/catalog-domain/Review/Review.rules"
import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import type { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { Code } from "@inventory/ui/Code.component"

import { SuggestionConfidence } from "../Import/SuggestionConfidence.component.tsx"
import { ReviewScreen, reviewKindLabel, reviewScreen } from "./ReviewScreen.catalog.ts"
import { readerProposalPresentation } from "./WhyFlagged.rules.ts"

/** How many rows the panel lists in full; past it, it says how many more and how to narrow the view. */
const listed = 100

const kindLabel =
  (words: WordsShape) =>
  (id: string): string =>
    O.match(
      A.findFirst(problemKinds, (kind) => kind.id === id),
      { onNone: () => id, onSome: (kind) => reviewKindLabel(words)(kind.id) }
    )

/**
 * The review rows and decisions used to explain why an item was flagged.
 *
 * @category models
 */
export type WhyFlaggedProps = { readonly rows: ReadonlyArray<ReviewRow>; readonly current: Review }

/**
 * The still-open reasons of the flagged rows on screen, listed for a capped number of rows, the rows named, counted by kind first.
 *
 * @category constructors
 */
export function WhyFlagged(props: WhyFlaggedProps) {
  const words = useAtomValue(readerWording)
  const formatters = useAtomValue(readerFormatters)
  const say = words.say(reviewScreen)
  const c = ReviewScreen.cases
  const found = A.filterMap(
    props.rows,
    Filter.fromPredicateOption((row) =>
      O.flatMap(
        A.findFirst(props.current.rows, (candidate) => candidate.id === row.id),
        (reviewed) => {
          // A form-only fix already in force is not a reason the row waits: it is listed under the row's changes.
          const open = A.filter(
            reviewed.problems,
            (problem) =>
              !O.exists(
                problem.proposal,
                (proposal) =>
                  proposalTraits(proposal.reading).lossless &&
                  O.exists(problem.field, (field) => reviewed.values[field] === proposal.to)
              )
          )
          return A.isReadonlyArrayEmpty(open) ? O.none() : O.some(Struct.assign(reviewed, { problems: open }))
        }
      )
    )
  )
  const counts = R.map(
    A.groupBy(
      A.flatMap(found, (row) => A.map(row.problems, (problem) => problem.kind)),
      (kind): string => kind
    ),
    (problems) => problems.length
  )
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p>
        {say(c.FlaggedRows.make({ count: found.length }))}:{" "}
        {A.join(
          A.map(
            A.sort(
              R.toEntries(counts),
              Order.mapInput(Order.flip(Order.Number), ([, count]: [string, number]) => count)
            ),
            ([kind, n]) => `${kindLabel(words)(kind)} ${formatters.count(n)}`
          ),
          " · "
        )}
      </p>
      <ol className="flex flex-col gap-3">
        {A.map(A.take(found, listed), (row) => (
          <li key={row.id} className="flex flex-col gap-1 border-b pb-3 last:border-b-0">
            <span className="font-medium">
              {say(
                c.Row.make({
                  place: rowPlace({ rowNumber: row.rowNumber, label: O.map(row.part, (part) => part.label) })
                })
              )}
              {" · "}
              {Str.isEmpty(Str.trim(row.file.name)) ? (
                <span className="text-muted-foreground">{say(c.NoName.make({}))}</span>
              ) : (
                row.file.name
              )}
              {Str.isEmpty(Str.trim(row.file.sku)) ? null : (
                <>
                  {" · "}
                  <Code>{row.file.sku}</Code>
                </>
              )}
            </span>
            <ul className="flex flex-col gap-1.5 ps-4">
              {A.map(row.problems, (problem, at) => (
                <li
                  key={O.match(problem.field, {
                    onNone: () => `${problem.kind}::${at}`,
                    onSome: (field) => `${problem.kind}:${field}:${at}`
                  })}
                  className="list-disc"
                >
                  <span className="text-muted-foreground">{kindLabel(words)(problem.kind)}: </span>
                  {words.say(problem.reason, rowReasons)}
                  {O.match(problem.proposal, {
                    onNone: () => null,
                    onSome: (proposal) => {
                      const { confidence, scoreLabel, sentence } = readerProposalPresentation(words)(proposal)
                      return (
                        <span className="block text-muted-foreground">
                          {sentence}{" "}
                          {O.isSome(scoreLabel) ? (
                            <>
                              <SuggestionConfidence confidence={confidence} scoreLabel={scoreLabel} />{" "}
                            </>
                          ) : null}
                          {words.say(proposal.basis, proposalEvidence)}
                        </span>
                      )
                    }
                  })}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {found.length <= listed ? null : (
        <p className="text-muted-foreground">{say(c.MoreRows.make({ count: found.length - listed }))}</p>
      )}
      <p className="text-xs text-muted-foreground">{say(c.RuleAnswer.make({}))}</p>
    </div>
  )
}
