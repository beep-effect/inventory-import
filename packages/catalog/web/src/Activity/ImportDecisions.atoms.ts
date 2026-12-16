/**
 * The organization's import decisions as atoms: the model's query, read once and shared, and the rows and columns its
 * list follows. A confirm or a take-back says `catalogKeys.changes` changed, and the decisions are asked again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { answerOf } from "@inventory/client/Api.atoms"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { importDecisionColumns } from "./ImportDecisionsTable.data.ts"

/**
 * Every changed value the organization's imports wrote, newest first: a confirm or a take-back changes it. The
 * catalog's model answers it (`ImportChanges`), asked with the receipts this read owes.
 *
 * @category constants
 */
export const importDecisions = catalogModel.queried((client, _get, atLeast) => client.ImportChanges({}, { atLeast }), {
  keep: "Unwatched",
  reactivityKeys: catalogKeys.changes
})

const importDecisionAnswer = answerOf(importDecisions)
/**
 * The decisions' rows as the list follows them: empty until the decisions have been read.
 *
 * @category constants
 */
export const importDecisionRows = Atom.map(importDecisionAnswer, (answer) =>
  O.match(answer, { onNone: A.empty, onSome: identity })
)
/**
 * The decisions' columns as the list follows them.
 *
 * @category constants
 */
export const importDecisionColumnList: Atom.Atom<typeof importDecisionColumns> = Atom.make(importDecisionColumns)
