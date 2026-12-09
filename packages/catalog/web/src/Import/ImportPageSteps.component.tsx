/**
 * The import's steps: in the shell's top bar on a desk, in a band of their own on a phone.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import * as ReactDOM from "react-dom"

import { portalTarget } from "@beep/browser/Dom"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { barSlot as barSlotAtom } from "@inventory/ui/ShellSlots.atoms"
import {
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperSeparator,
  StepperTitle,
  StepperTrigger
} from "@inventory/ui/components/stepper"

import { SheetButton } from "../Upload/SheetButton.component.tsx"
import { stepReachable } from "./ImportPage.rules.ts"
import { ImportStep } from "./values/ImportStep.value.ts"

const steps: ReadonlyArray<{ readonly value: ImportStep; readonly title: string }> = [
  { value: ImportStep.Enum.upload, title: "Upload" },
  { value: ImportStep.Enum.match, title: "Match" },
  { value: ImportStep.Enum.review, title: "Review" },
  { value: ImportStep.Enum.result, title: "Result" }
]

/**
 * The step drawn, the import the address names, and what the page knows of it.
 *
 * @category models
 */
export type ImportPageStepsProps = {
  readonly step: ImportStep
  readonly importId: O.Option<ImportId>
  readonly standing: { readonly named: boolean; readonly loaded: boolean; readonly imported: boolean }
}

/**
 * The steps, each reachable or not, the current one named, and the sheet button beside them on Review.
 *
 * @category constructors
 */
export function ImportPageSteps(props: ImportPageStepsProps) {
  const { step, importId } = props
  const barSlot = portalTarget(useAtomValue(barSlotAtom))
  const narrow = useAtomValue(isNarrow)
  const reachable = (value: ImportStep): boolean => stepReachable({ ...props.standing, value })
  const stepNav = (
    <>
      <div className="min-w-0 flex-1">
        <StepperList id="import-steps">
          {A.map(steps, (entry) => (
            <StepperItem key={entry.value} value={entry.value} disabled={!reachable(entry.value)}>
              {/* Only the current step shows its name: the others are a number with the name for a screen
                  reader and on hover, because every word here counts against the screen's budget. */}
              <StepperTrigger aria-label={entry.title} title={entry.title}>
                <StepperIndicator />
                {entry.value === step ? <StepperTitle>{entry.title}</StepperTitle> : null}
              </StepperTrigger>
              <StepperSeparator />
            </StepperItem>
          ))}
        </StepperList>
      </div>
      <div className="flex items-center gap-2" />
      {O.isSome(importId) && step === "review" ? <SheetButton importId={importId.value} /> : null}
    </>
  )
  // Keyed by which steps can be reached: the stepper renumbers a step whose `disabled` changes after mount.
  const stepsKey = A.join(
    A.map(steps, (entry) => `${reachable(entry.value)}`),
    ","
  )
  return O.isSome(barSlot) && !narrow ? (
    // On a desk the steps sit in the shell's top bar, beside the breadcrumb: one bar, and the review table
    // gets the band's height.
    ReactDOM.createPortal(stepNav, barSlot.value, stepsKey)
  ) : (
    // On a phone, a band of their own. One height whatever the step puts beside it (the sheet button),
    // so the step below never moves when that button arrives.
    <div key={stepsKey} className="flex h-14 flex-none items-center gap-4 border-b px-4 sm:px-9 md:h-12">
      {stepNav}
    </div>
  )
}
