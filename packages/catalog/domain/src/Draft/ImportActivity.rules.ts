/**
 * The Activity lines for reopening and removing an import, shared by `DraftRows` and today's memory twin.
 *
 * @packageDocumentation
 */

import { plural } from "../Words.rules.ts"

/**
 * The words recorded when a closed import is reopened.
 *
 * @category behavior
 * @since 0.0.0
 */
export const reopenedLine = ({ fileName, takenBack }: { readonly fileName: string; readonly takenBack: boolean }) => ({
  action: "Reopened an import" as const,
  detail: takenBack
    ? `${fileName}: to review again after it was taken back`
    : `${fileName}: to fix the rows that were not imported`
})

/**
 * The words recorded when an open import is removed.
 *
 * @category behavior
 * @since 0.0.0
 */
export const removedLine = ({
  fileName,
  rowCount,
  imported
}: {
  readonly fileName: string
  readonly rowCount: number
  readonly imported: boolean
}) => ({
  action: "Removed an import" as const,
  detail: `${fileName}: ${plural(rowCount, "row", "rows")}, ${imported ? "every item it created had been taken back" : "nothing had been imported"}`
})
