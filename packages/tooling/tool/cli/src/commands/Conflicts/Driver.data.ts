/**
 * The merge driver's names: what git calls it, the command git runs for it, the marker that holds a table's place
 * while git merges a plan's prose, and the pages generated from the code with the command that writes each again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { door } from "../../Door.data.ts"
import type { DriverKind } from "./Conflicts.schema.ts"

/**
 * The driver's name, as the attributes file names it (`merge=beep`) and git's configuration holds it.
 *
 * @category data
 */
export const driverName = "beep"

/**
 * The command git runs for a file of the driver: the base, this side and the other side as files git wrote, then the
 * file's own path. The result is written into this side's file; a non-zero exit is a conflict.
 *
 * @category data
 */
export const driverCommand = `${door} conflicts merge %O %A %B %P`

/**
 * What the driver is called where git lists it.
 *
 * @category data
 */
export const driverWords = "beep: plans merged row by row, generated pages kept and written again by their command"

/**
 * The line that holds the place of a table's rows while git merges the rest of a plan, numbered from 0.
 *
 * @category data
 */
export const tableMarker = (index: number): string => `<!-- beep conflicts merge: the rows of table ${index} -->`

/**
 * The pages written from the code, each with the command that writes it again.
 *
 * @category data
 */
export const generatedPages: ReadonlyArray<readonly [string, string]> = [
  ["docs/commands.md", `${door} docs commands --write`],
  ["docs/map.md", `${door} docs map --write`]
]

/**
 * The command that writes a generated page again, or nothing when the path is not one.
 *
 * @category data
 */
export const rewriteOf = (path: string): O.Option<string> =>
  O.map(
    A.findFirst(generatedPages, ([page]) => page === path),
    ([, command]) => command
  )

/**
 * What the driver does with a path: a generated page is kept, anything else is merged as a plan.
 *
 * @category data
 */
export const driverKindOf = (path: string): DriverKind => (O.isSome(rewriteOf(Str.trim(path))) ? "generated" : "plan")
