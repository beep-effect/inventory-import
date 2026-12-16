/**
 * Cells of the Result step's table that draw more than a word: a value of the file, or "Not set" where the file left
 * it empty, where a row stands as a pill, its SKU as code, and its row number with its split part when it has one.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Str from "effect/String"

import type { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import type { RowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import { rowPlace } from "@inventory/catalog-domain/Review/Review.rules"
import type { CellProps } from "@inventory/data-table/Kit.rules"
import type { CellReadingProps } from "@inventory/data-table/NamedCell.rules"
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
 * What the table gives the Name cell: the item's name as the file wrote it.
 *
 * @category models
 */
export type ResultTableNameProps = CellProps<string>

/**
 * The name column shows the file's text.
 *
 * @category constructors
 */
export function ResultTableName({ value }: ResultTableNameProps) {
  return <ResultTableText value={value} />
}

/**
 * What the table gives the Status cell: the row's outcome.
 *
 * @category models
 */
export type ResultTableStatusProps = CellProps<OutcomeKind>

/**
 * The status column shows the outcome as a pill.
 *
 * @category constructors
 */
export function ResultTableStatus({ value }: ResultTableStatusProps) {
  return <ResultTableOutcome outcome={value} />
}

/**
 * What the table gives the SKU cell: the item's code as the file wrote it.
 *
 * @category models
 */
export type ResultTableSkuProps = CellProps<string>

/**
 * The SKU column shows the file's code.
 *
 * @category constructors
 */
export function ResultTableSku({ value }: ResultTableSkuProps) {
  return (
    <span title={value}>
      <Code>
        <ResultTableText value={value} />
      </Code>
    </span>
  )
}

/**
 * What the table gives the Row cell: the Excel row number and its split part when the row held several items.
 *
 * @category models
 */
export type ResultTableRowNumberProps = CellReadingProps<RowNumber, { readonly part: O.Option<number> }>

/**
 * One of several items on its row says which ("8 · 2"); a row that is one item shows its number alone.
 *
 * @category constructors
 */
export function ResultTableRowNumber({ value, fields }: ResultTableRowNumberProps) {
  return <>{rowPlace({ rowNumber: value, label: O.map(fields.part, String) })}</>
}
