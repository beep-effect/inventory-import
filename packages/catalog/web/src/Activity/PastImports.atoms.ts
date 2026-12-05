/**
 * The confirmed imports as atoms: the rows and the columns their lists follow, on the Activity page and on the first
 * screen. Upload reads the newest confirmations and Activity reads the complete list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { answerOf } from "@inventory/client/Api.atoms"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogApi } from "../Catalog.runtime.ts"
import { pastImports } from "../Import/Imports.atoms.ts"
import { pastImportColumns, pastImportColumnsShort } from "./PastImports.data.ts"

/** The table has no rows until its query has an answer. */
const rowsUntilRead = (answer: O.Option<ReadonlyArray<PastImport>>): ReadonlyArray<PastImport> =>
  O.match(answer, { onNone: A.empty, onSome: (rows) => rows })

/**
 * Every confirmed import of the current organization, in confirmation order.
 *
 * @category constants
 */
export const confirmedImports = catalogApi.query((api) => api.imports.confirmed(), {
  keep: "Unwatched",
  reactivityKeys: O.some(catalogKeys.pastImports)
})
/**
 * The complete history for the Activity table.
 *
 * @category constants
 */
export const confirmedImportRows = Atom.map(answerOf(confirmedImports), rowsUntilRead)

const pastImportsAnswer = answerOf(pastImports)
/**
 * The confirmed imports as a list follows them: empty until they have been read.
 *
 * @category constants
 */
export const pastImportRows = Atom.map(pastImportsAnswer, (answer) =>
  answer.pipe(
    O.map((page) => page.imports),
    rowsUntilRead
  )
)
/**
 * Every column, as Activity's list follows them.
 *
 * @category constants
 */
export const pastImportColumnList = Atom.make(pastImportColumns)
/**
 * The few columns that fit the first screen, as its list follows them.
 *
 * @category constants
 */
export const pastImportShortColumnList = Atom.make(pastImportColumnsShort)

/**
 * The Imports badge before the list opens, including confirmations outside the bounded response.
 *
 * @category getters
 */
export const pastImportCount = Atom.mapResult(pastImports, (page) => page.imports.length + page.older)

/**
 * The count of rows in the open Imports list.
 *
 * @category getters
 */
export const confirmedImportCount = Atom.mapResult(confirmedImports, (rows) => rows.length)
