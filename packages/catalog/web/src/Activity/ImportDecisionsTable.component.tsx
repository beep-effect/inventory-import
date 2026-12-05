/**
 * The cells of the decisions list that draw more than a word: the item, with "taken back" beside it when its import
 * was taken back; what the value was and is now; who proposed it and how sure; the file as a link to its result; and
 * when the import wrote it.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import type * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { Code } from "@inventory/ui/Code.component"
import { whenShort } from "@inventory/ui/Dates.rules"
import { ProposedValue } from "@inventory/ui/ProposedValue.component"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { confidenceOf, proposedBy } from "./ImportDecisions.rules.ts"

/**
 * What the item cell takes: its row, one changed value.
 *
 * @category models
 */
export type ImportDecisionsTableSkuProps = ChangeRecord

/**
 * The item the value went into. A value whose import was taken back is kept still; the item it went into is gone.
 *
 * @category constructors
 */
export function ImportDecisionsTableSku(change: ImportDecisionsTableSkuProps) {
  return change.takenBack ? (
    <>
      <Code>{change.sku}</Code> <span className="font-normal text-muted-foreground">taken back</span>
    </>
  ) : (
    <Code>{change.sku}</Code>
  )
}

/**
 * What the was-and-now cell takes: its row, one changed value.
 *
 * @category models
 */
export type ImportDecisionsTableChangeProps = ChangeRecord

/**
 * What the value was in the file, "empty" for an empty cell, and what it is now.
 *
 * @category constructors
 */
export function ImportDecisionsTableChange({ change }: ImportDecisionsTableChangeProps) {
  return <ProposedValue from={Str.isEmpty(change.from) ? "empty" : change.from} to={change.to} />
}

/**
 * What the proposed-by cell takes: its row, one changed value.
 *
 * @category models
 */
export type ImportDecisionsTableSourceProps = ChangeRecord

/**
 * Who proposed the value and how sure they were, in one column.
 *
 * @category constructors
 */
export function ImportDecisionsTableSource(change: ImportDecisionsTableSourceProps) {
  return (
    <>
      {proposedBy(change)}
      {O.match(confidenceOf(change), {
        onNone: () => null,
        onSome: (confidence) => <span className="text-muted-foreground"> · {confidence}</span>
      })}
    </>
  )
}

/**
 * What the file cell takes: its row, one changed value.
 *
 * @category models
 */
export type ImportDecisionsTableFileProps = ChangeRecord

/**
 * The way back to a confirmed import: its result, with the rows not imported and the take-back.
 *
 * @category constructors
 */
export function ImportDecisionsTableFile(change: ImportDecisionsTableFileProps) {
  return (
    <a className="underline underline-offset-4" href={importAddress(change.importId, "result")}>
      {change.fileName}
    </a>
  )
}

type ImportDecisionsTableDateProps = { readonly at: DateTime.Utc }

function ImportDecisionsTableDate({ at }: ImportDecisionsTableDateProps) {
  const registry = useAtomValue(registryOf)
  return whenShort(at, apiNow(registry))
}

/**
 * What the when cell takes: its row, one changed value.
 *
 * @category models
 */
export type ImportDecisionsTableWhenProps = ChangeRecord

/**
 * When the import wrote the value, in the short form of the Activity page's lists.
 *
 * @category constructors
 */
export function ImportDecisionsTableWhen(change: ImportDecisionsTableWhenProps) {
  return <ImportDecisionsTableDate at={change.createdAt} />
}
