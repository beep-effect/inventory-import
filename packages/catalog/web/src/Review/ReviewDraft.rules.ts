/**
 * How the review names decisions taken back by a column match.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { fieldLabels } from "@inventory/catalog-contract/values/Field.value"

/** A row as the person knows it: "row 55". */
const rowSentence = (rowId: string): string => Str.replace("-", " ")(rowId)

/** A field as the person knows it: "Unit cost". */
const fieldSentence = (field: string): string =>
  O.match(R.get<string, string>(fieldLabels, field), { onNone: () => field, onSome: (label) => label })

/**
 * The decisions the server did not apply, in a sentence, each by what it was and its row: "Unit cost on row 55; the
 * Replace on row 7 (SKU matched again)". An accept is named by its field alone, as it always was.
 */
export const acceptsSentence = (accepts: ReadonlyArray<StaleAccept>): string =>
  A.join(
    A.map(accepts, (taken) => {
      const row = rowSentence(taken.rowId)
      const field = fieldSentence(taken.field)
      const said: Record<TakenBackKind, string> = {
        Accept: `${field} on ${row}`,
        Stored: `the keep-or-replace on ${row} (${field} matched again)`,
        Twin: `the row kept of two on ${row} (${field} matched again)`,
        Undo: `the undone fix of ${field} on ${row}`
      }
      return said[taken.kind]
    }),
    "; "
  )
