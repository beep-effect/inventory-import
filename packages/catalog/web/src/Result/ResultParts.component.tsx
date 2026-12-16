/**
 * The lines under the Result step's views: the parts of what was not imported, the outcomes added up to the rows of
 * the file, and why an earlier import's unsettled rows are counted together.
 *
 * @packageDocumentation
 */

import * as Str from "effect/String"

import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"

import { importWords } from "../Import/ImportWords.data.ts"
import { notImportedSentence, someUnsplit, sumSentence } from "./ResultParts.rules.ts"

/**
 * The stored result and the file it came from.
 *
 * @category models
 */
export type ResultPartsProps = { readonly result: ImportResult; readonly fileName: string }

/**
 * The named parts of Not imported, the sum of every outcome, and the note for rows that cannot be split.
 *
 * @category constructors
 */
export function ResultParts(props: ResultPartsProps) {
  const { result } = props
  const parts = notImportedSentence(result)
  return (
    <div
      aria-label="What happened to the rows"
      className="px-4 pb-2 text-sm text-muted-foreground tabular-nums sm:px-9"
    >
      {Str.isEmpty(parts) ? null : <p>{parts}</p>}
      <p>{sumSentence({ result, fileName: props.fileName })}</p>
      {someUnsplit(result) ? <p>{importWords.unsplitNote}</p> : null}
    </div>
  )
}
