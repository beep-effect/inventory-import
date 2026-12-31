/**
 * This page opens the import step named in the address. Keep the import and step in the address so a refresh
 * or a copied link can reopen the server's staged import.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as React from "react"

import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { member } from "@inventory/client/Member.atoms"
import { hasRole } from "@inventory/kernel/Role"
import { location } from "@inventory/ui/Route.atoms"
import { navigate } from "@inventory/ui/Route.browser"
import { Stepper, StepperContent } from "@inventory/ui/components/stepper"

import { openedOf } from "../Catalog/Drawn.rules.ts"
import { LazyScreen } from "../Catalog/LazyScreen.component.tsx"
import { followAnswerOf, resultAnswerOf } from "../Result/ResultRead.atoms.ts"
import { ResultShown } from "../Result/ResultShown.component.tsx"
import type { UploadStepProps } from "../Upload/UploadStep.screen.tsx"
import { UploadStep } from "../Upload/UploadStep.screen.tsx"
import { importInAddress, stepInAddress } from "./ImportAddress.rules.ts"
import {
  followRemovalOf,
  importReviewSaidOf,
  noImport,
  nothingToFollow,
  readAgainWhenBackOf
} from "./ImportPage.atoms.ts"
import { importStepOf, stepAddress } from "./ImportPage.rules.ts"
import { ImportPageBody } from "./ImportPageBody.component.tsx"
import { ImportPageSkeleton } from "./ImportPageSkeleton.component.tsx"
import { ImportPageSteps } from "./ImportPageSteps.component.tsx"
import { importPageViewOf, importTableOf } from "./ImportView.atoms.ts"
import { lineHeldOf, noLine } from "./Imports.atoms.ts"
import { followPressOf } from "./PressBefore.atoms.ts"
import { ImportStep } from "./values/ImportStep.value.ts"

// The steps after Upload are separate chunks: the first screen does not wait for the review table's code. While one
// is on its way the person sees a skeleton of that step, in its own boxes.
// A step whose code did not load (a deploy replaced it) reads "A newer version is out" in its place (LazyScreen).
const matchStep = loadChunk(() => import("../Match/MatchStep.screen.tsx")).pipe(
  Effect.map((module) => module.MatchStep)
)
const reviewStep = loadChunk(() => import("../Review/ReviewStep.screen.tsx")).pipe(
  Effect.map((module) => module.ReviewStep)
)
const resultStep = loadChunk(() => import("../Result/ResultStep.screen.tsx")).pipe(
  Effect.map((module) => module.ResultStep)
)

/**
 * What the app adds to the import page.
 *
 * @category models
 */
export type ImportPageProps = Pick<UploadStepProps, "offlineOffer">

/**
 * Bringing a file in, as steps. The import and the step are in the address, and the file is staged on the server,
 * so a refresh or a copied link lands on the same screen.
 *
 * @category constructors
 */
export function ImportPage({ offlineOffer }: ImportPageProps) {
  const { params } = useAtomValue(location)
  const { id: importId, malformed } = importInAddress(params)
  const actor = useAtomValue(member)
  // The server enforces this. The screen mirrors it so nobody is offered a button that will be refused.
  const canImport = O.exists(actor, (who) => hasRole(who.role, "editor"))
  // Found removed: what the person's tabs kept for it is let go and named, above the page.
  useAtomMount(O.match(importId, { onNone: () => nothingToFollow, onSome: followRemovalOf }))
  // Confirmed anew or taken back: the Result step's answer of the confirm before is not shown for it.
  useAtomMount(O.match(importId, { onNone: () => nothingToFollow, onSome: followAnswerOf }))
  // Could not be read: read again by itself once the connection is back.
  useAtomMount(O.match(importId, { onNone: () => nothingToFollow, onSome: readAgainWhenBackOf }))
  // Loaded again just after a press on Import: what became of it is asked, and said above the step.
  useAtomMount(O.match(importId, { onNone: () => nothingToFollow, onSome: followPressOf }))
  const viewRead = useAtomValue(O.match(importId, { onNone: () => noImport, onSome: importPageViewOf }))
  const tableRead = useAtomValue(O.match(importId, { onNone: () => noImport, onSome: importTableOf }))
  const view = openedOf({ read: viewRead, isGone: ImportNotFound.is })
  const table = openedOf({ read: tableRead, isGone: ImportNotFound.is })
  // Confirmed, or confirmed and taken back: either way the result screen is where it stands.
  const imported = O.exists(view.data, (value) => !ImportStatus.is.Open(value.status))
  const standing = { named: O.isSome(importId), loaded: O.isSome(view.data), imported }
  const step = importStepOf({ ...standing, malformed, wanted: stepInAddress(params) })
  // The Result step's counts and rows: read only while it is the step drawn, so no other step asks the model for them.
  const resultRead = useAtomValue(
    importId.pipe(
      O.filter(() => ImportStep.is.result(step)),
      O.match({ onNone: () => noImport, onSome: resultAnswerOf })
    )
  )

  // The Review step's own read: followed only while it is the step drawn, and once the import and its rows are here.
  const reviewRead = useAtomValue(
    importId.pipe(
      O.filter(() => ImportStep.is.review(step) && O.isSome(view.data) && O.isSome(table.data)),
      O.match({ onNone: () => noImport, onSome: importReviewSaidOf })
    )
  )

  // The stepper hands back the value of one of the steps, as text.
  const go = (value: string) =>
    ImportStep.decodeUnknownOption(value).pipe(
      O.flatMap((to) => stepAddress({ importId, to })),
      O.map((address) => navigate(address, { replace: false }))
    )

  // Named from the import once it is here, and until then from the list the person came from, if they did.
  const line = useAtomValue(O.match(importId, { onNone: () => noLine, onSome: lineHeldOf }))
  const skeleton = <ImportPageSkeleton step={step} file={O.orElse(view.data, () => line)} />
  const body = (drawStep: () => React.ReactNode) => (
    <ImportPageBody
      importId={importId}
      malformed={malformed}
      view={view}
      table={table}
      review={openedOf({ read: reviewRead, isGone: () => false })}
      skeleton={skeleton}
      drawStep={drawStep}
    />
  )

  return (
    // Manual activation: arrow keys move between the steps without leaving the one shown; Enter or a click goes.
    <Stepper
      value={step}
      onValueChange={go}
      activation="manual"
      aria-label="Import steps"
      className="flex h-full flex-col"
    >
      <ImportPageSteps step={step} importId={importId} standing={standing} />
      <StepperContent value="upload" className="min-h-0 flex-1">
        <UploadStep canImport={canImport} viewOnly={O.isSome(actor) && !canImport} offlineOffer={offlineOffer} />
      </StepperContent>
      <StepperContent value="match" className="min-h-0 flex-1">
        {body(() =>
          O.isNone(view.data) || O.isNone(table.data) ? null : (
            <LazyScreen
              key="match"
              screen={matchStep}
              props={{ view: view.data.value, table: table.data.value, canImport }}
            />
          )
        )}
      </StepperContent>
      <StepperContent value="review" className="min-h-0 flex-1">
        {body(() =>
          O.isNone(view.data) || O.isNone(table.data) ? null : (
            <LazyScreen
              key="review"
              screen={reviewStep}
              props={{ view: view.data.value, table: table.data.value, canImport }}
            />
          )
        )}
      </StepperContent>
      <StepperContent value="result" className="min-h-0 flex-1">
        {body(() =>
          O.match(O.all({ opened: view.data, rows: table.data }), {
            onNone: () => null,
            onSome: ({ opened, rows }) => (
              <ResultShown
                read={resultRead}
                importId={opened.id}
                fileName={opened.fileName}
                skeleton={skeleton}
                drawResult={(result) => (
                  <LazyScreen
                    key="result"
                    screen={resultStep}
                    props={{ view: opened, result, table: rows, canImport }}
                  />
                )}
              />
            )
          })
        )}
      </StepperContent>
    </Stepper>
  )
}
