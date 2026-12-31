/**
 * Why the last file did not go in: the file's own problem, or a read or save that failed.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import { SheetList } from "./SheetList.component.tsx"
import { whichSheetHeading } from "./SheetsToPick.rules.ts"
import { uploadProblem } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { uploadState } from "./UploadProgress.atoms.ts"
import type { RefusedWorkbook } from "./values/RefusedWorkbook.value.ts"
import { UploadFailureStep } from "./values/UploadFailureStep.value.ts"

/**
 * Whether the reader may import, and what reads the picked sheet of a refused workbook.
 *
 * @category models
 */
export type UploadProblemsProps = {
  readonly canImport: boolean
  readonly onRead: (chosen: { readonly file: File; readonly sheet: O.Option<string> }) => void
}

// The control the person used is gone while a file is read, so the keyboard goes on from the question. React calls this
// on arrival only.
const focusOnce = (heading: HTMLHeadingElement | null) => {
  if (P.isNotNull(heading)) heading.focus()
}

/** The sheets of the refused workbook, under the refusal that stays. */
function OtherSheet({ canImport, onRead, workbook }: UploadProblemsProps & { readonly workbook: RefusedWorkbook }) {
  const { file, sheets } = workbook
  return (
    <section className="flex flex-col gap-3">
      <h2 ref={focusOnce} tabIndex={-1} className="text-base font-semibold focus:outline-none">
        {whichSheetHeading}
      </h2>
      <SheetList
        fileName={file.name}
        sheets={sheets}
        suggested={O.none()}
        disabled={!canImport}
        onRead={(sheet) => onRead({ file, sheet: O.some(sheet) })}
      />
    </section>
  )
}

/**
 * The file's problem as data (what is wrong with it, then what to do; nothing was saved) with the sheets of its
 * workbook to choose from, then the screen's own problem or the failure that ended the upload.
 *
 * @category constructors
 */
export function UploadProblems(props: UploadProblemsProps) {
  const state = useAtomValue(uploadState)
  const problem = useAtomValue(uploadProblem)
  const failed = O.liftPredicate(UploadState.State.guards.Failed)(state)
  const refusal = O.liftPredicate(UploadState.State.guards.Refused)(state)
  const refused = O.map(refusal, (refusal) => refusal.problem)
  const workbook = O.flatMap(refusal, (refusal) => refusal.workbook)
  return (
    <>
      {O.match(refused, {
        onNone: () => null,
        onSome: (refused) => (
          <Alert variant="destructive" aria-live="polite">
            <AlertTitle>{fileProblemTitle(refused.kind, "items")}</AlertTitle>
            <AlertDescription>
              <p>{refused.problem}</p>
              <p>{refused.todo}</p>
            </AlertDescription>
          </Alert>
        )
      })}
      {O.match(workbook, {
        onNone: () => null,
        onSome: (workbook) => <OtherSheet {...props} workbook={workbook} />
      })}
      {problem.pipe(
        O.orElse(() => O.map(failed, (failure) => failure.message)),
        O.match({
          onNone: () => null,
          onSome: (message) => (
            <Alert variant="destructive">
              <AlertTitle>
                {O.exists(failed, (failure) => UploadFailureStep.is.Save(failure.step))
                  ? "The file was not saved"
                  : "The file was not read"}
              </AlertTitle>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )
        })
      )}
    </>
  )
}
