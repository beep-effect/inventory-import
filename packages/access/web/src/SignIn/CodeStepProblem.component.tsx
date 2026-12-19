/**
 * An inline refusal in a code form, with Reload ({@link reloadAction}) when the auth client failed to load.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { readerWording } from "@inventory/client/Reader.atoms"
import { reloadAction } from "@inventory/client/Toast.browser"
import { Button } from "@inventory/ui/components/button"

import { codeStepBook } from "./CodeStep.catalog.ts"
import { CodeStepProblem as Problem, codeStepProblemBook } from "./CodeStepProblem.catalog.ts"

type CodeStepProblemProps = { readonly problem: O.Option<Problem> }

/**
 * Show a refusal in red under the form fields. {@link readerWording} selects the reader's language
 * for the message from {@link codeStepProblemBook}.
 *
 * @category constructors
 */
export function CodeStepProblem({ problem }: CodeStepProblemProps) {
  const words = useAtomValue(readerWording)
  return O.match(problem, {
    onNone: () => null,
    onSome: (failure) => (
      <>
        <p role="alert" className="text-sm text-destructive">
          {words.say(failure, codeStepProblemBook)}
        </p>
        {Problem.is.Reload(failure) ? (
          <Button type="button" variant="ghost" size="touch" onClick={reloadAction.onAction}>
            {words.say("Reload", codeStepBook)}
          </Button>
        ) : null}
      </>
    )
  })
}
