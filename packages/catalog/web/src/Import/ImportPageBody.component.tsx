/**
 * What a step of the import page draws below the steps: why the import could not be opened, the step's skeleton
 * while it loads, or the step itself under a line when it could not be read again.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerWording } from "@inventory/client/Reader.atoms"
import { sayError } from "@inventory/client/SayError.rules"
import { navigate } from "@inventory/ui/Route.browser"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import type { Opened } from "../Catalog/Drawn.rules.ts"
import { importRefusalFor } from "./ImportWords.rules.ts"
import { NotReadAgain } from "./NotReadAgain.component.tsx"
import { PressNotice } from "./PressNotice.component.tsx"
import { readAgainSentence } from "./ReadAgain.rules.ts"
import { ReadItNow } from "./ReadItNow.component.tsx"

/**
 * The import the address names, whether the address names none it can read, the import, its table and its review as
 * drawn, the step's skeleton, and the step.
 *
 * @category models
 */
export type ImportPageBodyProps = {
  readonly importId: O.Option<ImportId>
  readonly malformed: boolean
  readonly view: Opened<ImportView>
  readonly table: Opened<StagedTable>
  /** What the Review step opens on, while it is the step: nothing read on any other. */
  readonly review: Opened<unknown>
  readonly skeleton: React.ReactNode
  readonly drawStep: () => React.ReactNode
}

/**
 * The import, and why it could not be opened: found gone, refused, or an address that names none.
 *
 * @category models
 */
type RefusedProps = {
  readonly importId: O.Option<ImportId>
  readonly refused: O.Option<unknown>
  readonly gone: boolean
}

/** Why a first read failed, and when it is made again by itself. */
const couldNotOpen = (input: { readonly error: unknown; readonly reader: Atom.Type<typeof readerWording> }): string =>
  `${sayError(input.error, { fields: {}, reader: input.reader, refusal: importRefusalFor(input.reader) }).sentence}${readAgainSentence(input.error)}`

function Refused(props: RefusedProps) {
  const reader = useAtomValue(readerWording)
  const { gone } = props
  // What could not be read can be read again; what is gone, or was never named, cannot.
  const readable = O.filter(props.importId, () => !gone && O.isSome(props.refused))
  return (
    <>
      <AboveStep importId={readable} behind={O.none()} />
      <div className="mx-auto max-w-2xl px-4 pt-6 sm:px-9">
        <Alert variant="destructive">
          <AlertTitle>{gone ? "This import is not here any more" : "This import could not be opened"}</AlertTitle>
          <AlertDescription>
            {gone
              ? "Somebody removed it, or it belongs to another organization. The first screen lists the imports there are: continue one of them, or choose a file."
              : O.match(props.refused, {
                  onNone: () => "The address does not name an import. Check the link, or choose a file.",
                  onSome: (error) => couldNotOpen({ error, reader })
                })}
            <div className="flex flex-wrap gap-2">
              {O.isSome(readable) ? <ReadItNow importId={readable.value} size="sm" /> : null}
              <Button variant="outline" size="sm" onClick={() => navigate("/", { replace: false })}>
                {gone ? "Go to the first screen" : "Choose a file"}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </div>
    </>
  )
}

/**
 * The import, and what failed when it was read again, if anything did.
 *
 * @category models
 */
type AboveStepProps = { readonly importId: O.Option<ImportId>; readonly behind: O.Option<unknown> }

/** The lines above the step, or above its skeleton: a press of the page before, and an import not read again. */
function AboveStep(props: AboveStepProps) {
  const { importId, behind } = props
  return O.isNone(importId) ? null : (
    <>
      <PressNotice importId={importId.value} />
      {O.isSome(behind) ? <NotReadAgain importId={importId.value} error={behind.value} /> : null}
    </>
  )
}

/**
 * The step's place on the page, each case in its own boxes.
 *
 * @category constructors
 */
export function ImportPageBody(props: ImportPageBodyProps) {
  const { view, table, review } = props
  // One line for the import, whichever of its reads failed: the first of them says why.
  const refused = O.firstSomeOf([view.refused, table.refused, review.refused])
  const behind = O.firstSomeOf([view.behind, table.behind, review.behind])
  if (O.isSome(refused) || props.malformed) {
    return <Refused importId={props.importId} refused={refused} gone={view.gone || table.gone} />
  }
  const loading = O.isSome(props.importId) && (O.isNone(view.data) || O.isNone(table.data))
  // The same boxes with a line above the step and without it: the step stays the one that is drawn, with whatever is
  // being typed in it, when the line comes and goes. A press made before the page was loaded again is told of above the
  // skeleton too: the first read waits while an import is written.
  return (
    <div className="flex h-full flex-col">
      <AboveStep importId={props.importId} behind={behind} />
      <div className="min-h-0 flex-1">
        {loading ? props.skeleton : <React.Suspense fallback={props.skeleton}>{props.drawStep()}</React.Suspense>}
      </div>
    </div>
  )
}
