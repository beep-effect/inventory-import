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
import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * What the reader could not take at the file's word, said above the table before the person imports: each warning
 * in the sentence the reader wrote, with the cells or rows it names. Nothing here changes a row's outcome.
 *
 * @category models
 */
export type ReaderWarningsProps = { readonly table: Pick<StagedTable, "notes"> }

/**
 * Display the spreadsheet reader’s warnings alongside the staged review.
 *
 * @category constructors
 */
export function ReaderWarnings(props: ReaderWarningsProps) {
  const warnings = readerWarnings(props.table)
  // The same side room the review below takes, from the room the page has (the sidebar is already taken off).
  const narrow = useAtomValue(isNarrow)
  const say = useAtomValue(readerWording).say(reviewScreen)
  if (A.isReadonlyArrayEmpty(warnings)) return null
  return (
    <Alert className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{say(ReviewScreen.cases.CheckWarnings.make({ count: warnings.length }))}</AlertTitle>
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
