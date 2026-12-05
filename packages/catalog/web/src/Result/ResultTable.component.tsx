/**
 * Cells of the Result step's table that draw more than a word: a value of the file, or "Not set" where the file left
 * it empty, and where a row stands as a pill.
 *
 * @packageDocumentation
 */

import * as Str from "effect/String"

import type { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { Code } from "@inventory/ui/Code.component"
import { NotSet } from "@inventory/ui/NotSet.component"
import type { Tone } from "@inventory/ui/StatusPill.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"

import { importWords } from "../Import/ImportWords.data.ts"

/**
 * What a value cell takes: the file's text for it.
 *
 * @category models
 */
export type ResultTableTextProps = { readonly value: string }

/**
 * A cell's text, or "Not set" in grey when the file left it empty.
 *
 * @category constructors
 */
export function ResultTableText(props: ResultTableTextProps) {
  return Str.isEmpty(Str.trim(props.value)) ? <NotSet /> : <>{props.value}</>
}

const outcomeTone = {
  Created: "Success",
  Updated: "Success",
  Already: "Neutral",
  NotImported: "Danger",
  TakenBack: "Outline"
} as const satisfies Record<OutcomeKind, Tone>

/**
 * What the outcome cell takes: what the confirm did with the row.
 *
 * @category models
 */
export type ResultTableOutcomeProps = { readonly outcome: OutcomeKind }

/**
 * Where a row stands, in words and colour.
 *
 * @category constructors
 */
export function ResultTableOutcome(props: ResultTableOutcomeProps) {
  return <StatusPill tone={outcomeTone[props.outcome]}>{importWords[props.outcome]}</StatusPill>
}

/**
 * The name of the item in this row.
 *
 * @category models
 */
export type ResultTableNameProps = { readonly name: string }

/**
 * The name column shows the file's text.
 *
 * @category constructors
 */
export function ResultTableName(props: ResultTableNameProps) {
  return <ResultTableText value={props.name} />
}

/**
 * The outcome of this row.
 *
 * @category models
 */
export type ResultTableStatusProps = { readonly outcome: OutcomeKind }

/**
 * The status column shows the outcome as a pill.
 *
 * @category constructors
 */
export function ResultTableStatus(props: ResultTableStatusProps) {
  return <ResultTableOutcome outcome={props.outcome} />
}

/**
 * The SKU of the item in this row.
 *
 * @category models
 */
export type ResultTableSkuProps = { readonly sku: string }

/**
 * The SKU column shows the file's code.
 *
 * @category constructors
 */
export function ResultTableSku(props: ResultTableSkuProps) {
  return (
    <Code>
      <ResultTableText value={props.sku} />
    </Code>
  )
}
