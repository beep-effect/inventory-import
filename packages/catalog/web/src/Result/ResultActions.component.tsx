/**
 * The Result step's actions: after a take-back, view the items or review again; otherwise download and fix what was
 * not imported, take the import back, and view the items.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { PageHeaderActions } from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"

import { reopenImport } from "../Import/Imports.atoms.ts"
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
type TakenBackActionsProps = { readonly canImport: boolean; readonly onReopen: () => void }

function TakenBackActions(props: TakenBackActionsProps) {
  const reopening = useAtomValue(reopenImport).waiting
  return (
    <>
      <Button variant="outline" onClick={viewItems}>
        View items
      </Button>
      {props.canImport ? (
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
      {props.offered ? <ResultTakeBack view={props.view} ready={props.ready} onTakeBack={props.onTakeBack} /> : null}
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
  return (
    <PageHeaderActions>
      {ImportStatus.is.TakenBack(props.view.status) ? (
        <TakenBackActions canImport={canImport} onReopen={props.onReopen} />
      ) : (
        <ImportedActions {...rest} canFix={canImport && props.result.notImported > 0} />
      )}
    </PageHeaderActions>
  )
}
