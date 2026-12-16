/**
 * The merge driver's names: what git calls it, the command git runs for it, the marker that holds a table's place
 * while git merges a plan's prose, and the pages generated from the code with the command that writes each again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

import { door } from "../../Door.data.ts"
import type { DriverKind } from "./Conflicts.schema.ts"
import { GeneratedPage } from "./Conflicts.schema.ts"

/**
 * The driver's name, as the attributes file names it (`merge=beep`) and git's configuration holds it.
 *
 * @category constants
 */
export const driverName = "beep"

/**
 * The command git runs for a file of the driver: the base, this side and the other side as files git wrote, then the
 * file's own path. The result is written into this side's file; a non-zero exit is a conflict.
 *
 * @category constants
 */
export const driverCommand = `${door} conflicts merge %O %A %B %P`

/**
 * What the driver is called where git lists it.
 *
 * @category constants
 */
export const driverWords = "beep: plans merged row by row, generated pages kept and written again by their command"

/**
 * The line that holds the place of a table's rows while git merges the rest of a plan, numbered from 0.
 *
 * @category formatting
 */
export const tableMarker = (index: number): string => `<!-- beep conflicts merge: the rows of table ${index} -->`

/**
 * The pages written from the code, each with the command that writes it again.
 *
 * @category constants
 */
export const generatedPages = [
  GeneratedPage.make({ path: "docs/commands.md", command: "commands" }),
  GeneratedPage.make({ path: "docs/map.md", command: "map" })
]

/**
 * What the driver does with a path: defer a generated page until commit, or merge a plan.
 *
 * @category getters
 */
export const driverKindOf = (path: string): DriverKind =>
  A.some(generatedPages, (page) => page.path === Str.trim(path)) ? "Generated" : "Plan"
