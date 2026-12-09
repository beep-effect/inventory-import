/**
 * Labels on the data table tab buttons.
 *
 * @packageDocumentation
 */

import { TableTab } from "./reference/TodaysTable.atoms.ts"

/** The labels shown for each table tab. */
export const tabWords = {
  [TableTab.Enum.Derived]: "Derived",
  [TableTab.Enum.Todays]: "Today's",
  [TableTab.Enum.EveryType]: "Every type"
} as const
