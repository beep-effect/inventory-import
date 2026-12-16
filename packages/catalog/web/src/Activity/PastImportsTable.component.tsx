/**
 * The cells of the confirmed imports' list that draw more than a word: the file's name as a link to its result, the
 * status as a pill, and when it was confirmed.
 *
 * @packageDocumentation
 */

import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { Tone } from "@inventory/ui/StatusPill.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { ActivityDate } from "./ActivityDate.component.tsx"

/**
 * What the file cell takes: its row, one confirmed import.
 *
 * @category models
 */
export type PastImportsTableFileProps = PastImport

/**
 * The file's name, linking to the import's result: what it imported, the rows it left out, the take-back.
 *
 * @category constructors
 */
export function PastImportsTableFile(past: PastImportsTableFileProps) {
  return (
    <a className="underline underline-offset-4" href={importAddress(past.id, "result")}>
      {past.fileName}
    </a>
  )
}

/**
 * What the status cell takes: the status's words and the pill's tone.
 *
 * @category models
 */
export type PastImportsTableStatusProps = { readonly words: string; readonly tone: Tone }

/**
 * The import's status as a pill: its words, in the tone of the status.
 *
 * @category constructors
 */
export function PastImportsTableStatus({ words, tone }: PastImportsTableStatusProps) {
  return <StatusPill tone={tone}>{words}</StatusPill>
}

/**
 * What the when cell takes: its row, one confirmed import.
 *
 * @category models
 */
export type PastImportsTableWhenProps = PastImport

/**
 * When the import was confirmed last, in the short form of the Activity page's lists.
 *
 * @category constructors
 */
export function PastImportsTableWhen(past: PastImportsTableWhenProps) {
  return <ActivityDate at={past.confirmedAt} />
}
