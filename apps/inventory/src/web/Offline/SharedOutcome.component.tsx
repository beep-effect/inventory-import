/**
 * The stored Result of the shared import on the offline page, with this device's missing choices first.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { importAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { ResultParts } from "@inventory/catalog-web/Result/ResultParts.component"
import { headerLineSentence, resultTitle } from "@inventory/catalog-web/Result/ResultStep.rules"

import { outcome, sharing } from "./Offline.runtime.ts"
import { copySentence, omittedSentence } from "./SharedOutcome.rules.ts"
import { hasUncertain } from "./Sharing.rules.ts"

/**
 * Whether the member may still change the draft, which letting its copy go needs.
 *
 * @category models
 */
export interface SharedOutcomeProps {
  readonly editable: boolean
  /** This browser takes no new file, so the page names none to choose. */
  readonly noNewFiles: boolean
}

/**
 * It stays above the file choice after the copy is gone, until another file is chosen or the page is closed.
 *
 * @category constructors
 */
export function SharedOutcome({ editable, noNewFiles }: SharedOutcomeProps) {
  const found = useAtomValue(outcome)
  const uncertain = O.exists(useAtomValue(sharing), hasUncertain)
  if (O.isNone(found)) return null
  const { gone, omitted, result, view } = found.value
  return (
    <section
      aria-label="Result of the shared import"
      className="max-h-80 shrink-0 overflow-y-auto border-b py-3 text-sm"
    >
      <div className="flex flex-col gap-2 px-4 pb-2 sm:px-9">
        <h2 className="font-medium">{resultTitle(view)}</h2>
        <p>{omittedSentence(omitted)}</p>
        {A.isReadonlyArrayEmpty(omitted) ? null : (
          <ul className="flex flex-col gap-1">
            {A.map(omitted, (line) => (
              <li key={line.id} className="flex flex-wrap gap-x-3">
                <span className="tabular-nums">{line.label}</span>
                <span className="text-muted-foreground">{line.reason}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground">{headerLineSentence({ view, result })}</p>
      </div>
      <ResultParts result={result} fileName={view.fileName} />
      <p className="flex flex-wrap gap-x-3 px-4 sm:px-9">
        <span>{copySentence({ gone, editable, uncertain, noNewFiles })}</span>
        <a className="underline underline-offset-4" href={importAddress(view.id, "result")}>
          Open the online Result
        </a>
      </p>
    </section>
  )
}
