/**
 * The warnings above the review use the sentences the file reader supplied.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"

import { TriangleAlertIcon } from "lucide-react"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { readerWarnings } from "@inventory/catalog-domain/Staging/Staging.rules"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

/**
 * What the reader could not take at the file's word, said above the table before the person imports: each warning
 * in the sentence the reader wrote, with the cells or rows it names. Nothing here changes a row's outcome.
 */
export type ReaderWarningsProps = { readonly table: Pick<StagedTable, "notes"> }

export function ReaderWarnings(props: ReaderWarningsProps) {
  const warnings = readerWarnings(props.table)
  // The same side room the review below takes, from the room the page has (the sidebar is already taken off).
  const narrow = useAtomValue(isNarrow)
  if (A.isReadonlyArrayEmpty(warnings)) return null
  return (
    <Alert className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>
        {warnings.length === 1
          ? "Check this before you import"
          : `Check these ${warnings.length} things before you import`}
      </AlertTitle>
      <AlertDescription>
        {warnings.length === 1 ? (
          <p>{warnings[0]?.message}</p>
        ) : (
          <ul className="list-disc ps-4">
            {A.map(warnings, (warning) => (
              <li key={warning.message}>{warning.message}</li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  )
}
