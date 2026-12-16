/**
 * What the review step shows for an import that was started before its file was staged through the catalog's model:
 * it cannot be reviewed any more, so the person is told to load the file again, and an editor can remove it.
 *
 * @packageDocumentation
 */

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import { RemoveImport } from "../Upload/RemoveImport.component.tsx"

/**
 * The import the notice is for, and whether the person may remove it.
 *
 * @category models
 */
export type StartedBeforeUpdateProps = { readonly view: ImportView; readonly canImport: boolean }

/**
 * The notice in place of the review for an import started before an update: what happened, what to do, and Remove
 * for an editor. Nothing of it is converted; the decisions saved on it stay with it until it is removed.
 *
 * @category constructors
 */
export function StartedBeforeUpdate(props: StartedBeforeUpdateProps) {
  const { view } = props
  return (
    <section className="flex flex-col gap-4 px-4 py-6 sm:px-9">
      <h1 className="truncate text-xl font-semibold tracking-tight">{view.fileName}</h1>
      <Alert>
        <AlertTitle>This import was started before an update and can no longer be reviewed</AlertTitle>
        <AlertDescription>
          {props.canImport
            ? `Load ${view.fileName} again to review it and make your decisions there. Remove this one so it does not stay in the list.`
            : `Someone who can import has to load ${view.fileName} again before it can be reviewed.`}
        </AlertDescription>
      </Alert>
      {props.canImport ? (
        <div>
          <RemoveImport view={view} />
        </div>
      ) : null}
    </section>
  )
}
