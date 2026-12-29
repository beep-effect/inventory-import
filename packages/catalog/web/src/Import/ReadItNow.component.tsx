/**
 * The button that reads an import again now, the same where its first read failed and where a later one did.
 *
 * @packageDocumentation
 */

import { useAtomSet } from "@effect/atom-react"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Button } from "@inventory/ui/components/button"

import { readAgain } from "./ImportPage.atoms.ts"

/**
 * The import a press of the button reads again, and the button's size where it stands.
 *
 * @category models
 */
export type ReadItNowProps = { readonly importId: ImportId; readonly size: "xs" | "sm" }

/**
 * Reads the import again now: its view and its rows, whichever could not be read.
 *
 * @category constructors
 */
export function ReadItNow(props: ReadItNowProps) {
  const again = useAtomSet(readAgain)
  return (
    <Button variant="outline" size={props.size} onClick={() => again(props.importId)}>
      Read it now
    </Button>
  )
}
