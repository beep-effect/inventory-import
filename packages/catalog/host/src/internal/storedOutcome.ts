/**
 * The columns of an outcome as `importOutcomeRow` holds it, in each format its reason was stored in. The store's
 * reader and the table's full row both build from them, so the two read one row alike.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"

import { storedFormat } from "./storedFormat.ts"

// Who left the row out is stored as the JSON of `DecidedBy`.
const outcomeColumns = () => ({ ...BatchOutcome.fields, decidedBy: S.fromJsonString(DecidedBy) })

/**
 * The columns of an outcome whose reason was stored as a case.
 *
 * @category constructors
 */
export const currentStoredOutcome = () => ({
  ...outcomeColumns(),
  reasonFormat: storedFormat.current,
  reason: S.fromJsonString(OutcomeReason)
})

/**
 * The columns of an outcome whose reason was stored as English, as earlier rows hold it.
 *
 * @category constructors
 */
export const earlierStoredOutcome = () => ({
  ...outcomeColumns(),
  reasonFormat: storedFormat.earlier,
  reason: S.String
})
