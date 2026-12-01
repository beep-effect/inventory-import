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

import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fieldLabels, fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"

import { takenBackWords } from "../Import/Rematch.rules.ts"
import type { FieldColumns } from "../Import/values/FieldColumns.value.ts"
import { FieldColumn } from "../Import/values/FieldColumns.value.ts"
import type { TakenBack } from "../Import/values/TakenBack.value.ts"
import { plural } from "../Words.rules.ts"

/**
 * The words recorded when a closed import is reopened.
 *
 * @category behavior
 * @since 0.0.0
 */
export const reopenedLine = ({ fileName, takenBack }: { readonly fileName: string; readonly takenBack: boolean }) => ({
  action: "Reopened an import" as const,
  detail: takenBack
    ? `${fileName}: to review again after it was taken back`
    : `${fileName}: to fix the rows that were not imported`
})

/**
 * The words recorded when an open import is removed.
 *
 * @category behavior
 * @since 0.0.0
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
  action: "Removed an import" as const,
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
 * @example nameUuidOf("DraftRows:Import/x:matching:2") // O.some("xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx")
 *
 * @category behavior
 * @since 0.0.0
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
 * The id of a match's "Matched a column" line: worked out from the import and the match's matching, so one match has one
 * line on every store, however often its write is handed. Activity reads every line's id as a UUID, so the key is
 * written as one: `nameUuidOf` of `DraftRows:Import/<import>:matching:<n>`, never equal for two matches of any import.
 *
 * @example matchedLineId({ importId: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55", matching: 2 }) // O.some("xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx")
 *
 * @category behavior
 * @since 0.0.0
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
} = dual(
  2,
  (a: FieldColumn, b: FieldColumn): boolean =>
    a.kind === b.kind && (!FieldColumn.guards.column(a) || (FieldColumn.guards.column(b) && a.index === b.index))
)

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
  const given = A.filter(moved, (field) => FieldColumn.guards.column(after[field]))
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
 * The words recorded when a column is matched to a field, as the legacy match batch writes them: the field and the
 * column it reads now, or that it reads none, in the file, then what the match took back counted by kind. The same
 * sentence whether or not the match recorded who made it: who did it is the line's name, apart from its words
 * (Benjamin, 2026-11-30).
 *
 * @example matchedLine({ fileName: "items.csv", columns, before, after, takenBack })
 * // { action: "Matched a column", detail: 'Unit cost reads column F "List price" in items.csv; took back 3 accepted proposals' }
 *
 * @category behavior
 * @since 0.0.0
 */
export const matchedLine = (input: {
  readonly fileName: string
  readonly columns: ReadonlyArray<StagedColumn>
  readonly before: FieldColumns
  readonly after: FieldColumns
  readonly takenBack: ReadonlyArray<TakenBack>
}) => {
  const said = A.map(pressedOf(input.before, input.after), (field) => {
    const now = input.after[field]
    const found = FieldColumn.guards.column(now)
      ? A.findFirst(input.columns, (column) => column.index === now.index)
      : O.none<StagedColumn>()
    const label = fieldLabels[field]
    return O.match(found, {
      onNone: () => `${label}: no column, in ${input.fileName}`,
      onSome: (column) => `${label} reads column ${column.letter} "${column.label}" in ${input.fileName}`
    })
  })
  return {
    action: "Matched a column" as const,
    detail: `${A.join(said, "; ")}${takenBackWords(countsOf(input.takenBack))}`
  }
}
