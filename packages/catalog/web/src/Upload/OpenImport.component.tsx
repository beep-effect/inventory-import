/**
 * An unfinished import shows its remaining rows and who loaded it. Only an editor can remove it.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { when, whenShort } from "@inventory/ui/Dates.rules"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { leftToDecide } from "../Import/ImportWords.rules.ts"
import { giveView } from "../Import/Imports.atoms.ts"
import { RemoveImport } from "./RemoveImport.component.tsx"

/**
 * The open import and permissions used to present its resume action.
 *
 * @category models
 */
export type OpenImportProps = { readonly view: ImportView; readonly lead: boolean; readonly canImport: boolean }

/**
 * A file somebody loaded and nobody has confirmed: continue its review, or remove it. Removing asks first, because
 * the decisions made on it go with it. One that has already created items (confirmed once, then opened again) has
 * no Remove: the server keeps it with what it wrote.
 *
 * @category constructors
 */
export function OpenImport(props: OpenImportProps) {
  const { view } = props
  const registry = useAtomValue(registryOf)
  const giveNext = useAtomSet(giveView)
  return (
    <Item variant="outline" className="flex-wrap">
      <ItemContent className="min-w-56">
        <ItemTitle className="max-w-full">
          <span className="truncate">{view.fileName}</span>
        </ItemTitle>
        {/* Two descriptions, the same on a desk and a phone: what is left to do, then who loaded it and when. The
            first wraps where the card is narrow, so both of its counts are read on a phone; the second stays one
            line, since a wrapping one ended in a dot or split a name. A viewer is not told the rows need them. */}
        <ItemDescription>{leftToDecide(view.progress)}</ItemDescription>
        <ItemDescription>
          <span className="block truncate" title={when(view.createdAt)}>
            {view.startedBy} · {whenShort(view.createdAt, apiNow(registry))}
          </span>
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {props.canImport ? <RemoveImport view={view} /> : null}
        <Button
          // A viewer can look and cannot decide: for them it is not the screen's filled button, and it says "Open".
          variant={props.lead && props.canImport ? "default" : "outline"}
          onClick={() => {
            giveNext(view)
            navigate(importAddress(view.id, "review"), { replace: false })
          }}
        >
          {props.canImport ? "Continue" : "Open"}
          <span className="sr-only"> {view.fileName}</span>
        </Button>
      </ItemActions>
    </Item>
  )
}
