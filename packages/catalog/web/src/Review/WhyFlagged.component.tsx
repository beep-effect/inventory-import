/**
 * "Why flagged?" for the rows on screen: each row named, with every reason it has (not only the first the table
 * shows), and what is proposed for it with its evidence. Answered by the same rules the review and the confirm run,
 * so it works with no model. The row reason catalog words each Problem.reason. Proposal.basis supplies its evidence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { englishEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import { englishReason } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import { problemKinds, rowPlace } from "@inventory/catalog-domain/Review/Review.rules"
import { countText } from "@inventory/catalog-domain/Review/ValueText.rules"
import type { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { Code } from "@inventory/ui/Code.component"

import { proposalSentence } from "./WhyFlagged.rules.ts"

/** How many rows the panel lists in full; past it, it says how many more and how to narrow the view. */
const listed = 100

const kindLabel = (id: string): string =>
  O.match(
    A.findFirst(problemKinds, (kind) => kind.id === id),
    { onNone: () => id, onSome: (kind) => kind.label }
  )

export type WhyFlaggedProps = { readonly rows: ReadonlyArray<ReviewRow>; readonly current: Review }

/** Every reason of each flagged row on screen, the rows named, counted by kind first. */
export function WhyFlagged(props: WhyFlaggedProps) {
  const found = A.getSomes(
    A.map(props.rows, (row) =>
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
                  proposal.lossless && O.exists(problem.field, (field) => reviewed.values[field] === proposal.to)
              )
          )
          return A.isReadonlyArrayEmpty(open) ? O.none() : O.some({ ...reviewed, problems: open })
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
        {countText(String(found.length))} {found.length === 1 ? "row" : "rows"}:{" "}
        {A.join(
          A.map(
            A.sort(
              R.toEntries(counts),
              Order.mapInput(Order.flip(Order.Number), ([, count]: [string, number]) => count)
            ),
            ([kind, n]) => `${kindLabel(kind)} ${countText(String(n))}`
          ),
          " · "
        )}
      </p>
      <ol className="flex flex-col gap-3">
        {A.map(A.take(found, listed), (row) => (
          <li key={row.id} className="flex flex-col gap-1 border-b pb-3 last:border-b-0">
            <span className="font-medium">
              Row {rowPlace({ rowNumber: row.rowNumber, label: O.map(row.part, (part) => part.label) })}
              {" · "}
              {Str.isEmpty(Str.trim(row.file.name)) ? (
                <span className="text-muted-foreground">no name</span>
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
                  <span className="text-muted-foreground">{kindLabel(problem.kind)}: </span>
                  {englishReason(problem.reason)}
                  {O.match(problem.proposal, {
                    onNone: () => null,
                    onSome: (proposal) => (
                      <span className="block text-muted-foreground">
                        {proposalSentence(proposal)} {englishEvidence(proposal.basis)}
                      </span>
                    )
                  })}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {found.length <= listed ? null : (
        <p className="text-muted-foreground">
          {countText(String(found.length - listed))} more rows are not listed here. Choose a problem kind or search to
          ask about fewer.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Answered by the rules: the same checks the review and the confirm run.
      </p>
    </div>
  )
}
