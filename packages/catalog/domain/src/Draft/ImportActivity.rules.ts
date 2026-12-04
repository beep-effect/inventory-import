/**
 * The Activity lines `DraftRows` writes for an import: reopening and removing it, shared with today's memory twin, and a
 * match of a column, in the words the legacy match batch writes (`importColumns.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fieldLabels, fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { ActivityFact, MatchCount, MatchPart } from "@inventory/kernel/ActivityCatalog"

import { takenBackWords } from "../Import/Rematch.rules.ts"
import type { FieldColumns } from "../Import/values/FieldColumns.value.ts"
import { FieldColumn } from "../Import/values/FieldColumns.value.ts"
import type { TakenBack } from "../Import/values/TakenBack.value.ts"
import { plural } from "../Words.rules.ts"

/**
 * The words recorded when a closed import is reopened.
 *
 * @category formatting
 */
export const reopenedLine = ({ fileName, takenBack }: { readonly fileName: string; readonly takenBack: boolean }) => ({
  fact: O.some(
    takenBack
      ? ActivityFact.cases.ReopenedAfterTakeBack.make({ fileName })
      : ActivityFact.cases.ReopenedForRows.make({ fileName })
  ),
  action: "ReopenedAnImport" as const,
  detail: takenBack
    ? `${fileName}: to review again after it was taken back`
    : `${fileName}: to fix the rows that were not imported`
})

/**
 * The words recorded when an open import is removed.
 *
 * @category formatting
 */
export const removedLine = ({
  fileName,
  rowCount,
  imported
}: {
  readonly fileName: string
  readonly rowCount: number
  readonly imported: boolean
}) => ({
  fact: O.some(
    imported
      ? ActivityFact.cases.RemovedAfterTakeBack.make({ fileName, rows: rowCount })
      : ActivityFact.cases.RemovedOpen.make({ fileName, rows: rowCount })
  ),
  action: "RemovedAnImport" as const,
  detail: `${fileName}: ${plural(rowCount, "row", "rows")}, ${imported ? "every item it created had been taken back" : "nothing had been imported"}`
})

/** The bytes of a text's MD5, when the installed Effect gives the digest at hand (it does: `Digest.md5`). */
const md5Of = (text: string): O.Option<Uint8Array> =>
  O.map(O.fromUndefinedOr(Digest.md5.implementation), (digest) => digest(new TextEncoder().encode(text)))

/**
 * A key worked out from `name`, written as a UUID: the MD5 of the name, with the version and variant bits of a v4 (as
 * a name-based UUID is made). The same name gives the same key on every store; two names give two keys. Activity reads
 * every line's id as a UUID, so a line keyed by what wrote it is keyed by this.
 *
 * **Example** (Deriving a stable UUID for a matching change)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nameUuidOf } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
 *
 * nameUuidOf("DraftRows:Import/x:matching:2")
 * // => O.some("5729396f-32e1-4bc1-b4ec-4e146c964155")
 * ```
 *
 * @category converting
 */
export const nameUuidOf = (name: string): O.Option<string> =>
  O.map(md5Of(name), (bytes) => {
    const hex = A.join(
      A.map(A.fromIterable(bytes), (byte, at) =>
        Str.padStart(2, "0")((at === 6 ? (byte & 0x0f) | 0x40 : at === 8 ? (byte & 0x3f) | 0x80 : byte).toString(16))
      ),
      ""
    )
    // An MD5 is 16 bytes, so `hex` is 32 digits: the last part runs from 20 to 32.
    const part: {
      (to: number): (from: number) => string
      (from: number, to: number): string
    } = dual(2, (from: number, to: number): string => Str.slice(from, to)(hex))
    return `${part(0, 8)}-${part(8, 12)}-${part(12, 16)}-${part(16, 20)}-${part(20, 32)}`
  })

/**
 * The id of a match's "MatchedAColumn" line: worked out from the import and the match's matching, so one match has one
 * line on every store, however often its write is handed. Activity reads every line's id as a UUID, so the key is
 * written as one: `nameUuidOf` of `DraftRows:Import/<import>:matching:<n>`, never equal for two matches of any import.
 *
 * **Example** (Keep the same Activity id when replaying a match)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { matchedLineId } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
 *
 * const first = matchedLineId({ importId: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55", matching: 2 })
 * const next = matchedLineId({ importId: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55", matching: 3 })
 *
 * O.isSome(first) && O.isSome(next) && first.value !== next.value
 * // => true
 * ```
 *
 * @category converting
 */
export const matchedLineId = ({
  importId,
  matching
}: {
  readonly importId: string
  readonly matching: number
}): O.Option<string> => nameUuidOf(`DraftRows:Import/${importId}:matching:${matching}`)

const sameColumn: {
  (b: FieldColumn): (a: FieldColumn) => boolean
  (a: FieldColumn, b: FieldColumn): boolean
} = dual(2, S.toEquivalence(FieldColumn))

/**
 * The fields a match pressed, in the item's order: the ones it gave a column they did not read; when it gave none a
 * column, the ones it cleared. A field that lost its column to another is not pressed: the legacy line names only the
 * field matched.
 */
const pressedOf: {
  (after: FieldColumns): (before: FieldColumns) => ReadonlyArray<Field>
  (before: FieldColumns, after: FieldColumns): ReadonlyArray<Field>
} = dual(2, (before: FieldColumns, after: FieldColumns): ReadonlyArray<Field> => {
  const moved = A.filter(fields, (field) => !sameColumn(before[field], after[field]))
  const given = A.filter(moved, (field) => FieldColumn.guards.Column(after[field]))
  return A.isReadonlyArrayNonEmpty(given) ? given : moved
})

const isRowId = S.is(RowId)

/**
 * What a match took back, counted as the legacy batch counts it: the rows of each field and kind, each row once, then
 * summed by kind.
 */
const countsOf = (
  takenBack: ReadonlyArray<TakenBack>
): ReadonlyArray<{ readonly kind: TakenBackKind; readonly count: number }> =>
  A.map(
    A.dedupeWith(
      A.filter(takenBack, (part) => isRowId(part.rowId)),
      (a: TakenBack, b: TakenBack) => a.rowId === b.rowId && a.field === b.field && a.kind === b.kind
    ),
    (part) => ({ kind: part.kind, count: 1 })
  )

/**
 * The column and decision counts as the write saw them.
 *
 * @category models
 */
export const matchActivityFact = (input: {
  readonly fileName: string
  readonly fields: ReadonlyArray<{ readonly key: Field; readonly column: O.Option<StagedColumn> }>
  readonly took: ReadonlyArray<{ readonly kind: TakenBackKind; readonly count: number }>
}) => {
  const parts = A.map(input.fields, ({ key, column }) => {
    const field = { key, field: fieldLabels[key], fileName: input.fileName }
    return O.match(column, {
      onNone: () => MatchPart.cases.Cleared.make(field),
      onSome: (one) => MatchPart.cases.Assigned.make({ ...field, letter: one.letter, heading: one.label })
    })
  })
  const takeBacks = A.flatMap(TakenBackKind.literals, (kind) => {
    const count = A.reduce(input.took, 0, (n, entry) => (entry.kind === kind ? n + entry.count : n))
    return count === 0 ? [] : [MatchCount.cases[kind].make({ count })]
  })
  return A.isReadonlyArrayEmpty(takeBacks)
    ? ActivityFact.cases.Matched.make({ parts, takeBacks })
    : ActivityFact.cases.MatchedWithTakeBacks.make({ parts, takeBacks })
}

/**
 * The words recorded when a column is matched to a field, as the legacy match batch writes them: the field and the
 * column it reads now, or that it reads none, in the file, then what the match took back counted by kind. The same
 * sentence whether or not the match recorded who made it: who did it is the line's name, apart from its words.
 *
 * **Example** (Name the column and the three proposals the match took back)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as A from "effect/Array"
 * import { ColumnAt, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
 * import { matchedLine } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
 *
 * const before = fieldColumnsOf([])
 * const columns = [StagedColumn.make({ index: 5, letter: "F", label: "List price" })]
 * const line = matchedLine({
 *   fileName: "items.csv", columns, before, after: { ...before, unitCost: ColumnAt.make({ index: 5 }) },
 *   takenBack: A.map(["row-2", "row-3", "row-4"], (rowId) =>
 *     TakenBack.make({ rowId, field: "unitCost", kind: "Accept", matching: 1, group: O.none() })
 *   )
 * })
 *
 * line.action // => "MatchedAColumn"
 * line.detail // => 'Unit cost reads column F "List price" in items.csv; took back 3 accepted proposals'
 * ```
 *
 * @category formatting
 */
export const matchedLine = (input: {
  readonly fileName: string
  readonly columns: ReadonlyArray<StagedColumn>
  readonly before: FieldColumns
  readonly after: FieldColumns
  readonly takenBack: ReadonlyArray<TakenBack>
}) => {
  const matched = A.map(pressedOf(input.before, input.after), (field) => {
    const now = input.after[field]
    const found = FieldColumn.guards.Column(now)
      ? A.findFirst(input.columns, (column) => column.index === now.index)
      : O.none<StagedColumn>()
    return { key: field, column: found }
  })
  const said = A.map(matched, ({ key: field, column: found }) => {
    const label = fieldLabels[field]
    return O.match(found, {
      onNone: () => `${label}: no column, in ${input.fileName}`,
      onSome: (column) => `${label} reads column ${column.letter} "${column.label}" in ${input.fileName}`
    })
  })
  return {
    fact: O.some(matchActivityFact({ fileName: input.fileName, fields: matched, took: countsOf(input.takenBack) })),
    action: "MatchedAColumn" as const,
    detail: `${A.join(said, "; ")}${takenBackWords(countsOf(input.takenBack))}`
  }
}
