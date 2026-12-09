/**
 * Whether a column can be matched from the review now, and the press that matches one.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { importReviewOf } from "../Import/Imports.atoms.ts"
import { useColumnMatch } from "../Match/ColumnMatch.hook.ts"
import { liveReviewReadyOf, liveReviewWaitingOf } from "./LiveReview.atoms.ts"
import { matchAllowed } from "./ReviewBody.rules.ts"

/**
 * The review's column match: allowed to a reader who may import while the live review is ready with nothing waiting,
 * no match is being sent, and the review reads the same matching as the Match step.
 *
 * @category constructors
 */
export function useReviewMatch(input: {
  readonly id: ImportId
  readonly table: StagedTable
  readonly canImport: boolean
}) {
  const modelWaiting = useAtomValue(liveReviewWaitingOf(input.id))
  const modelReady = useAtomValue(liveReviewReadyOf(input.id))
  const { open, matching, match } = useColumnMatch({ id: input.id, table: input.table })
  const reviewMatching = useAtomValue(importReviewOf(input.id)).pipe(
    AsyncResult.value,
    O.flatMap((read) => A.last(read.columnsAt))
  )
  const canMatch = matchAllowed({
    canImport: input.canImport,
    modelReady,
    matching,
    modelWaiting,
    sameMatching: O.exists(open, (state) => O.exists(reviewMatching, ({ matching }) => state.matching === matching))
  })
  return { canMatch, match }
}
