/**
 * Why the last file did not go in: the file's own problem, or a read or save that failed.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import { uploadProblem } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { uploadState } from "./UploadProgress.atoms.ts"
import { UploadFailureStep } from "./values/UploadFailureStep.value.ts"

/**
 * The file's problem as data (what is wrong with it, then what to do; nothing was saved), then the screen's own
 * problem or the failure that ended the upload.
 *
 * @category constructors
 */
export function UploadProblems() {
  const state = useAtomValue(uploadState)
  const problem = useAtomValue(uploadProblem)
  const failed = O.liftPredicate(UploadState.State.guards.Failed)(state)
  const refused = O.map(O.liftPredicate(UploadState.State.guards.Refused)(state), (refused) => refused.problem)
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
