/**
 * The confirmed imports as atoms: the rows and the columns their lists follow, on the Activity page and on the first
 * screen. The query itself is the imports' (`pastImports`, `Imports.atoms.ts`), read once and shared.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { answerOf } from "@inventory/client/Api.atoms"

import { pastImports } from "../Imports.atoms.ts"
import { pastImportColumns, pastImportColumnsShort } from "./PastImports.data.ts"

const pastImportsAnswer = answerOf(pastImports)
/** The confirmed imports as a list follows them: empty until they have been read. */
export const pastImportRows = Atom.map(pastImportsAnswer, (answer) =>
  O.match(
    O.map(answer, (answer) => answer.imports),
    { onNone: A.empty, onSome: (imports) => imports }
  )
)
/** Every column, as Activity's list follows them. */
export const pastImportColumnList = Atom.make(pastImportColumns)
/** The few columns that fit the first screen, as its list follows them. */
export const pastImportShortColumnList = Atom.make(pastImportColumnsShort)
