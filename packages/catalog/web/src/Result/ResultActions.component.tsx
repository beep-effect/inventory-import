/**
 * The Result step's actions: after a take-back, view the items or review again; otherwise download and fix what was
 * not imported, take the import back, and view the items. An import from before the catalog's model has no review left
 * to fix rows in, so Fix is never offered on it; its rows not imported can still be downloaded. Taken back, it offers
 * Review again only when none of its items still stands: opening it again is then the way to remove it.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { purchasingAvailable } from "@inventory/client/Purchasing.atoms"
import { PageHeaderActions } from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"

import { reopenImport } from "../Import/Imports.atoms.ts"
import { removeOffered } from "../Upload/UploadStep.rules.ts"
import { openPurchasing } from "./Purchasing.atoms.ts"
import { saveNotImported } from "./ResultStep.atoms.ts"
import { ResultTakeBack } from "./ResultTakeBack.component.tsx"

/**
 * The import and its result, whether the reader may change it, whether Take back is offered and ready, and the presses.
 *
 * @category models
 */
export type ResultActionsProps = {
  readonly view: ImportView
  readonly result: ImportResult
  readonly canImport: boolean
  readonly offered: boolean
  readonly ready: boolean
  readonly onReopen: () => void
  readonly onTakeBack: () => void
}

const viewItems = () => navigate("/items", { replace: false })

/**
 * The actions of an import that was taken back: view the items, and review the file again.
 *
 * @category models
 */
type TakenBackActionsProps = { readonly canReopen: boolean; readonly onReopen: () => void }

function TakenBackActions(props: TakenBackActionsProps) {
  const reopening = useAtomValue(reopenImport).waiting
  return (
    <>
      <Button variant="outline" onClick={viewItems}>
        View items
      </Button>
      {props.canReopen ? (
        <Button disabled={reopening} onClick={() => props.onReopen()}>
          {reopening ? "Opening the review" : "Review again"}
        </Button>
      ) : null}
    </>
  )
}

/**
 * The actions of a standing import: download and fix the rows not imported, take it back, view the items.
 *
 * @category models
 */
type ImportedActionsProps = Omit<ResultActionsProps, "canImport"> & { readonly canFix: boolean }

function PurchaseSample({ view, ready }: Pick<ResultActionsProps, "view" | "ready">) {
  const available = useAtomValue(purchasingAvailable)
  const opening = useAtomValue(openPurchasing)
  const problem = AsyncResult.error(opening)
  const open = useAtomSet(openPurchasing)
  const last = A.last(view.takeBack.confirms)
  if (!available || O.isNone(last)) return null
  return (
    <>
      <Button
        variant="outline"
        disabled={!ready || opening.waiting}
        focusableWhenDisabled={opening.waiting}
        data-agent-confirm="Opens Purchasing with the three saved sample items and leaves this page"
        onClick={() => open({ importId: view.id, batchId: last.value })}
      >
        {opening.waiting ? "Opening Purchasing" : "Open in Purchasing"}
      </Button>
      {O.isSome(problem) && !opening.waiting ? (
        <span className="text-sm text-destructive" role="alert">
          {problem.value}
        </span>
      ) : null}
    </>
  )
}

function ConfirmedActions({ view, result, ready, onTakeBack }: ImportedActionsProps) {
  const completeSample =
    !view.legacyReview &&
    ImportStatus.is.Imported(view.status) &&
    view.fileName === "food_suppliers.csv" &&
    view.rowCount === 3 &&
    result.created === 3 &&
    view.takeBack.removable === 3
  return (
    <>
      <ResultTakeBack view={view} ready={ready} onTakeBack={onTakeBack} />
      {completeSample ? <PurchaseSample view={view} ready={ready} /> : null}
    </>
  )
}

function ImportedActions(props: ImportedActionsProps) {
  const reopening = useAtomValue(reopenImport).waiting
  const saveNow = useAtomSet(saveNotImported)
  const { notImported } = props.result
  return (
    <>
      {notImported === 0 ? null : (
        <Button variant="outline" onClick={() => saveNow(props.view)}>
          Download {notImported} not imported
        </Button>
      )}
      {props.canFix ? (
        <Button variant="outline" disabled={reopening} onClick={() => props.onReopen()}>
          {reopening ? "Opening the review" : `Fix ${notImported} not imported`}
        </Button>
      ) : null}
      {props.offered ? <ConfirmedActions {...props} /> : null}
      <Button onClick={viewItems}>View items</Button>
    </>
  )
}

/**
 * What the person can do next on the Result step.
 *
 * @category constructors
 */
export function ResultActions(props: ResultActionsProps) {
  const { canImport, ...rest } = props
  const { legacyReview } = props.view
  const canReopen = canImport && (!legacyReview || removeOffered(props.view))
  const canFix = canImport && !legacyReview && props.result.notImported > 0
  return (
    <PageHeaderActions>
      {ImportStatus.is.TakenBack(props.view.status) ? (
        <TakenBackActions canReopen={canReopen} onReopen={props.onReopen} />
      ) : (
        <ImportedActions {...rest} canFix={canFix} />
      )}
    </PageHeaderActions>
  )
}
