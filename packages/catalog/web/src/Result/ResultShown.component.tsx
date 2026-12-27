/**
 * What the Result step draws from its read: the step's skeleton until the read answers, why it could not be read,
 * "Writing your items" while the confirm's items are being written, or the result. The one thing not to break: the
 * counts and the rows the step draws come from this one read.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import type * as AsyncResult from "effect/reactivity/AsyncResult"

import type * as React from "react"

import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerWording } from "@inventory/client/Reader.atoms"
import { sayError } from "@inventory/client/SayError.rules"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import { openedOf } from "../Catalog/Drawn.rules.ts"
import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { ResultAnswer } from "./ResultRead.atoms.ts"
import { ResultWriting } from "./ResultWriting.component.tsx"

/**
 * The import and its Result read (`resultAnswerOf`), the file's name, the step's skeleton, and how the step is drawn
 * for a result.
 *
 * @category models
 */
export type ResultShownProps = {
  readonly read: AsyncResult.AsyncResult<ResultAnswer, unknown>
  readonly importId: ImportId
  readonly fileName: string
  readonly skeleton: React.ReactNode
  readonly drawResult: (result: ImportResult) => React.ReactNode
}

/**
 * See what the import did, once its items are written: until then the step says they are being written.
 *
 * @category constructors
 */
export function ResultShown(props: ResultShownProps) {
  const reader = useAtomValue(readerWording)
  // An answer from before stays drawn while the read is asked again, also after it failed once more.
  const shown = openedOf({ read: props.read, isGone: () => false })
  return O.match(shown.data, {
    onNone: () =>
      O.match(shown.refused, {
        onNone: () => props.skeleton,
        onSome: (error) => {
          const said = sayError(error, { fields: {}, reader, refusal: importRefusalFor(reader) })
          return (
            <div className="mx-auto max-w-2xl px-4 pt-6 sm:px-9">
              <Alert variant="destructive">
                <AlertTitle>The result of this import could not be read</AlertTitle>
                <AlertDescription>
                  <p>
                    {said.sentence}
                    <ReferenceLine reference={said.reference} />
                  </p>
                </AlertDescription>
              </Alert>
            </div>
          )
        }
      }),
    onSome: (answer) =>
      ResultAnswer.$match(answer, {
        Counted: ({ result }) => props.drawResult(result),
        Writing: ({ confirmed }) => (
          <ResultWriting importId={props.importId} fileName={props.fileName} confirmed={confirmed} />
        ),
        // An import with no confirm in force shows the result its view keeps; one with none draws nothing.
        Stored: ({ result }) => O.match(result, { onNone: () => null, onSome: props.drawResult })
      })
  })
}
