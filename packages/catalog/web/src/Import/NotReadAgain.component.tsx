/**
 * The line above an import's step that stays drawn when the import could not be read again: why, that what is shown is
 * how it was when last read, when it is read again by itself, and a button to read it now. The one thing not to break:
 * the step below stays the one drawn, with whatever is typed in it.
 *
 * @packageDocumentation
 */

import { useAtomSet } from "@effect/atom-react"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { isTransient, sayError } from "@inventory/client/SayError.rules"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { readAgain } from "./ImportPage.atoms.ts"

/**
 * The import that could not be read again, and what it failed with.
 *
 * @category models
 */
export type NotReadAgainProps = { readonly importId: ImportId; readonly error: unknown }

/**
 * Above a step that stays drawn: the import could not be read again, and when it will be.
 *
 * @category constructors
 */
export function NotReadAgain(props: NotReadAgainProps) {
  const again = useAtomSet(readAgain)
  return (
    <div className="max-h-1/3 flex-none overflow-y-auto">
      <Alert className="mx-4 my-3 w-auto sm:mx-9">
        <AlertTitle>This import could not be read again</AlertTitle>
        <AlertDescription>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="min-w-0">
              {sayError(props.error, { fields: {} }).sentence} What you see is how it was when it was last read.
              {isTransient(props.error)
                ? " It is read again by itself every half minute, and at once when the connection comes back."
                : ""}
              <ReferenceLine reference={sayError(props.error, { fields: {} }).reference} />
            </p>
            <Button variant="outline" size="xs" onClick={() => again(props.importId)}>
              Read it now
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  )
}
