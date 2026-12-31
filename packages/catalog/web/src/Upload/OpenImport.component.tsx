/**
 * An unfinished import shows its remaining rows and who loaded it. Only an editor can remove it.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { when, whenShort } from "@inventory/ui/Dates.rules"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { leaveFailedCount, openCountSaidOf } from "./OpenCounts.atoms.ts"
import { RemoveImport } from "./RemoveImport.component.tsx"

/**
 * The open import and permissions used to present its resume action.
 *
 * @category models
 */
export type OpenImportProps = { readonly line: OpenImportLine; readonly lead: boolean; readonly canImport: boolean }

/**
 * A file that is open for review: continue it, or remove it. Removing asks first, because the decisions made on it go
 * with it. One that was confirmed and opened again has no Remove while items it wrote are in force: the server keeps
 * it with them.
 *
 * @category constructors
 */
export function OpenImport(props: OpenImportProps) {
  const { line } = props
  const registry = useAtomValue(registryOf)
  const left = useAtomValue(openCountSaidOf(line.id))
  return (
    <Item variant="outline" className="flex-wrap">
      <ItemContent className="min-w-56">
        <ItemTitle className="max-w-full">
          <span className="truncate">{line.fileName}</span>
        </ItemTitle>
        {/* Two descriptions, the same on a desk and a phone: what is left to do, then who loaded it and when. The
            first wraps where the card is narrow, so both of its counts are read on a phone; the second stays one
            line, since a wrapping one ended in a dot or split a name. A viewer is not told the rows need them.
            The first has room for its longest sentence, three lines on a narrow screen and two on a wide one, so no
            card moves when a count lands or is asked again. A description cuts its text after two lines, and an
            inline block is one line to it, so the sentence is never cut. */}
        <ItemDescription>
          <span className="inline-block min-h-15.75 align-top md:min-h-10.5">{left}</span>
        </ItemDescription>
        <ItemDescription>
          <span className="block truncate" title={when(line.createdAt)}>
            {line.startedBy} · {whenShort(line.createdAt, apiNow(registry))}
          </span>
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {props.canImport ? <RemoveImport line={line} /> : null}
        <Button
          // A viewer can look and cannot decide: for them it is not the screen's filled button, and it says "Open".
          variant={props.lead && props.canImport ? "default" : "outline"}
          onClick={() => {
            leaveFailedCount({ registry, id: line.id })
            navigate(importAddress(line.id, "review"), { replace: false })
          }}
        >
          {props.canImport ? "Continue" : "Open"}
          <span className="sr-only"> {line.fileName}</span>
        </Button>
      </ItemActions>
    </Item>
  )
}
