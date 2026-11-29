// The grid's own part: each enum's guard, made once for every file of the grid. `ReviewGrid.tsx` and its parts
// under `grid/` read them; nothing here is exported from the package.

import { CellMark, ColumnMatch, Entry } from "@inventory/review/ReviewTypes"

// Each enum's own guard, made once: these run for every row and every cell.
export const isCellMarkApplied = CellMark.guards.applied
export const isCellMarkProposed = CellMark.guards.proposed
export const isColumnMatchUnmatched = ColumnMatch.guards.unmatched
export const isEntryGroup = Entry.guards.group
export const isEntryRow = Entry.guards.row
