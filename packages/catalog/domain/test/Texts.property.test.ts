/**
 * The rules compare `Columns`, `Flags`, `Rows` and `Patch` as text. The command schemas read those texts through
 * the codecs that write them. Equal values must produce equal text so a repeated match or decision records nothing.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import {
  matchedByHeading,
  matchedByPerson,
  notMatched
} from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { RowDecision, decisionOf, nothingDecided } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Field, fields } from "@inventory/catalog-contract/values/Field.value"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { Columns } from "@inventory/catalog-domain/Import/values/Columns.value"
import {
  ColumnAt,
  ColumnsText,
  FieldColumn,
  FieldColumns,
  NoneOnPurpose,
  NotMatched,
  columnRead,
  fieldColumnsOf
} from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { rowsOf } from "@inventory/catalog-domain/Review/ReviewFold.rules"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { NO_DECISION } from "@inventory/catalog-domain/Row/Row.state"
import { Flags } from "@inventory/catalog-domain/values/Flags.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { Patch as PatchText } from "@inventory/catalog-domain/values/Patch.value"
import { Rows } from "@inventory/catalog-domain/values/Rows.value"

import { RowKey } from "../src/values/RowKey.id.ts"
const sameColumn = S.toEquivalence(FieldColumn)
const sameDecision = S.toEquivalence(RowDecision)

/** One field's match, as `matchColumns` would give it: a column by its heading or by hand, as `byHand` says. */
const matchOf: {
  (column: FieldColumn, byHand: boolean): (field: Field) => ColumnMatch
  (field: Field, column: FieldColumn, byHand: boolean): ColumnMatch
} = dual(3, (field: Field, column: FieldColumn, byHand: boolean): ColumnMatch =>
  FieldColumn.match(column, {
    column: ({ index }) => {
      const pick = ColumnPick.make({ index, header: `Column ${index}`, examples: [] })
      return byHand ? matchedByPerson({ field, column: O.some(pick) }) : matchedByHeading({ field, column: pick })
    },
    noneOnPurpose: () => matchedByPerson({ field, column: O.none() }),
    notMatched: () => notMatched({ field })
  })
)

const matchesOf: {
  (byHand: (field: Field) => boolean): (columns: FieldColumns) => ReadonlyArray<ColumnMatch>
  (columns: FieldColumns, byHand: (field: Field) => boolean): ReadonlyArray<ColumnMatch>
} = dual(2, (columns: FieldColumns, byHand: (field: Field) => boolean): ReadonlyArray<ColumnMatch> =>
  A.map(fields, (field) => matchOf(field, columns[field], byHand(field)))
)

/** The largest file staged, each row one item, each id at the 16 characters `Rows` is sized for. */
const longestIds = A.makeBy(50_000, (n) => `row-${Str.padStart(12, "0")(String(n))}`)

it.effect.prop(
  "each text has one encoder: the same value is the same text, a different value another, and it reads back",
  {
    columns: FieldColumns,
    hands: S.Array(Field),
    field: Field,
    other: FieldColumn,
    decision: RowDecision,
    turn: S.Int.check(S.isBetween({ minimum: 0, maximum: 49_999 })),
    rows: S.Array(RowKey),
    patches: S.Array(Patch).check(S.isMaxLength(4))
  },
  ({ columns, decision, field, hands, other, patches, rows, turn }) =>
    Effect.gen(function* () {
      // Columns: by heading or by hand, the same column is the same text.
      const byHeading = fieldColumnsOf(matchesOf(columns, () => false))
      const mixed = fieldColumnsOf(matchesOf(columns, (name) => A.contains(hands, name)))
      const text = yield* S.encodeEffect(ColumnsText)(byHeading)
      const mixedText = yield* S.encodeEffect(ColumnsText)(mixed)
      expect(byHeading).toEqual(columns)
      expect(mixedText).toBe(text)
      // The same value built in another order of fields is the same text.
      const { sku, ...rest } = columns
      const backwards = yield* S.encodeEffect(ColumnsText)({ ...rest, sku })
      expect(backwards).toBe(text)
      // Fifteen fields fit the import's `Columns`, and read back.
      expect(text.length).toBeLessThan(10_000)
      expect(S.is(Columns)(text)).toBe(true)
      const columnsBack = yield* S.decodeEffect(ColumnsText)(text)
      expect(columnsBack).toEqual(columns)
      // A difference in one field is another text.
      const next = sameColumn(columns[field], other)
        ? FieldColumn.guards.notMatched(other)
          ? NoneOnPurpose.make({})
          : NotMatched.make({})
        : other
      const changedText = yield* S.encodeEffect(ColumnsText)({ ...columns, [field]: next })
      expect(changedText).not.toBe(text)
      // None on purpose is not no column found, though neither reads a column.
      const onPurpose = { ...columns, [field]: NoneOnPurpose.make({}) }
      const notFound = { ...columns, [field]: NotMatched.make({}) }
      const onPurposeText = yield* S.encodeEffect(ColumnsText)(onPurpose)
      const notFoundText = yield* S.encodeEffect(ColumnsText)(notFound)
      expect(onPurposeText).not.toBe(notFoundText)
      expect(columnRead(onPurpose, { field, columnCount: 5 })).toEqual(O.none())
      expect(columnRead(notFound, { field, columnCount: 5 })).toEqual(O.none())
      // A position the file does not have is read as no column.
      const at = { ...columns, [field]: ColumnAt.make({ index: 5 }) }
      expect(columnRead(at, { field, columnCount: 6 })).toEqual(O.some(5))
      expect(columnRead(at, { field, columnCount: 5 })).toEqual(O.none())

      // Rows: 50,000 ids at their longest fit, and the same ids in another order, named twice, are the same text.
      const inOrder = yield* S.encodeEffect(GroupRows)([rowsOf(longestIds)])
      const turned = [...A.reverse(A.drop(longestIds, turn)), ...A.take(longestIds, turn), ...A.take(longestIds, 3)]
      const again = yield* S.encodeEffect(GroupRows)([rowsOf(turned)])
      expect(again).toBe(inOrder)
      expect(S.is(Rows)(inOrder)).toBe(true)
      const few = yield* S.encodeEffect(GroupRows)([rowsOf(rows), rowsOf(A.reverse(rows))])
      const fewBack = yield* S.decodeEffect(GroupRows)(few)
      expect(fewBack).toEqual([rowsOf(rows), rowsOf(rows)])

      // Patch: what a group does reads back, and a text that fits is a `Patch`.
      const patchText = yield* S.encodeEffect(GroupPatches)(patches)
      const patchesBack = yield* S.decodeEffect(GroupPatches)(patchText)
      expect(patchesBack).toEqual(patches)
      expect(S.is(PatchText)(patchText)).toBe(patchText.length <= 10_000)

      // Flags: two equal decisions are one text, no decision is "{}", and the text reads back.
      const flags = yield* S.encodeEffect(FlagsText)(decision)
      const equal = decisionOf({ ...decision, edits: R.fromEntries(A.reverse(R.toEntries(decision.edits))) })
      expect(sameDecision(equal, decision)).toBe(true)
      const equalFlags = yield* S.encodeEffect(FlagsText)(equal)
      expect(equalFlags).toBe(flags)
      expect(S.is(Flags)(flags)).toBe(true)
      const decisionBack = yield* S.decodeEffect(FlagsText)(flags)
      expect(sameDecision(decisionBack, decision)).toBe(true)
      const none = yield* S.encodeEffect(FlagsText)(nothingDecided)
      expect(none).toBe(NO_DECISION)
    }),
  { arbitrary: { runs: 40 } }
)

it.effect.prop(
  "the command fields accept each encoder's text and keep its canonical bytes",
  {
    columns: FieldColumns,
    decision: RowDecision,
    patches: S.toType(GroupPatches),
    rows: S.toType(GroupRows)
  },
  Effect.fnUntraced(function* ({ columns, decision, patches, rows }): Effect.fn.Return<void, S.SchemaError> {
    const columnsText = yield* S.encodeEffect(ColumnsText)(columns)
    const flagsText = yield* S.encodeEffect(FlagsText)(decision)
    const patchText = yield* S.encodeEffect(GroupPatches)(patches)
    const rowsText = yield* S.encodeEffect(GroupRows)(rows)
    const fields = [
      { field: StageImport.Command.fields.columns, text: columnsText },
      { field: MatchColumn.Command.fields.columns, text: columnsText },
      { field: DecideRow.Command.fields.flags, text: flagsText },
      { field: DecideGroup.Command.fields.patch, text: patchText },
      { field: DecideGroup.Command.fields.rows, text: rowsText }
    ]
    for (const { field, text } of fields) {
      const canonical = yield* S.decodeEffect(field)(text)
      const withSpace = yield* S.decodeEffect(field)(` ${text}`)
      expect(canonical).toBe(text)
      expect(withSpace).toBe(text)
      expect(S.decodeOption(field)("{")).toEqual(O.none())
    }
  })
)
