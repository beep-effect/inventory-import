/**
 * A table's editing in cells, as atoms: one machine a cell, keyed by table, row and property and
 * kept while the page is, so a row the window stops drawing keeps its save; this visit's log of saved edits; the line
 * under the toolbar; the cell the last editor opened on (the harness acts on it); and the one cell waiting to open until
 * its row's save answers. Every message goes through `update`, and the work a step asks for is run here: a save sent
 * through the table's write side, its answer turned into the cell's, the log's and the line's.
 *
 * **Details**
 *
 * Decisions a-row-with-a-save-out-opens-no-other-editor, the-line-after-a-save-sits-under-the-toolbar-and-names-the-record,
 * a-save-to-a-record-that-is-gone-says-so and a-saved-edit-is-undone-while-the-record-is-unchanged.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, memoize } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"
import * as English from "@beep/locale/English"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import type { Revision } from "@beep/table-schema/Edit"
import {
  CellAt,
  CellEdit,
  ColumnAccess,
  EditLog,
  EditProblem,
  EditValue,
  LogNote,
  RecordKey,
  SentEdit,
  UndoRefused
} from "@beep/table-schema/Edit"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyType } from "@beep/table-schema/Property"

import { initial } from "./CellEdit.data.ts"
import { update } from "./CellEdit.rules.ts"
import { formatWhole } from "./CellFormat.rules.ts"
import { clock } from "./Clock.atoms.ts"
import { cellSentence, lineAfterStep, nameOfRecord } from "./EditLine.rules.ts"
import {
  afterSent,
  cannotUndoSentence,
  conflictSentence,
  earlierDroppedSentence,
  forgetRow,
  refusedSentence,
  savedSentence,
  sending,
  undoOf,
  undoRefusedSentence,
  undoneSentence
} from "./EditLog.rules.ts"
import { editorOf } from "./EditPolicy.rules.ts"
import type { ColumnReading, EditReading, ReadColumn } from "./EditReading.rules.ts"
import { boxTextOf, readingOf, rowValueOf } from "./EditReading.rules.ts"
import { checkWords, unreadWords } from "./EditWords.data.ts"
import type { ReaderSettings } from "./Formatted.rules.ts"
import { readerSettings } from "./Formatted.rules.ts"
import { rowKeyOfLine } from "./GridMove.rules.ts"
import type { Kit } from "./Kit.rules.ts"
import type { Metadata } from "./Metadata.rules.ts"
import { queryWords } from "./QueryWords.data.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { saidOf } from "./Said.rules.ts"
import { BoxText } from "./values/BoxText.value.ts"
import { DraftReading } from "./values/DraftReading.value.ts"
import { EditLine } from "./values/EditLine.value.ts"
import { EditAccess, EditIntent } from "./values/EditorKey.value.ts"
import { EditorKind } from "./values/EditorKind.value.ts"
import type { GridCell } from "./values/GridState.value.ts"
import { Intent } from "./values/Intent.value.ts"
import type { Leave } from "./values/Leave.value.ts"
import { Message } from "./values/Message.value.ts"
import { RecordTitle } from "./values/RecordTitle.value.ts"
import { SaveAnswer } from "./values/SaveAnswer.value.ts"
import type { TableWrite } from "./values/SaveRefused.value.ts"
import { SaveRefused } from "./values/SaveRefused.value.ts"
import { Spoken } from "./values/Spoken.value.ts"
import { State } from "./values/State.value.ts"

/**
 * What a table gives its editing: its columns and how each reads a box, its rows and their write side, and how a row
 * is named.
 *
 * @category models
 */
export interface CellEditConfig<Row> {
  /** Which table this is ("items"): the cells' keys start with it. */
  readonly table: string
  readonly metadata: Metadata<Row>
  readonly kit: Kit
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  /** The table's own reading of a column's box, where it names one. */
  readonly own: (column: ReadColumn) => O.Option<ColumnReading>
  /** What a column says before a value saves, where the value changes what other cells of its row mean. */
  readonly notice: (property: string) => O.Option<(row: Row, after: EditValue) => O.Option<string>>
  /** Every row the table holds. */
  readonly rows: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Row>, unknown>>
  /** The table's write side, where its screen gives one: none reads only. */
  readonly write: Atom.Atom<AsyncResult.AsyncResult<O.Option<TableWrite<Row>>, unknown>>
  readonly rowKey: (row: Row) => string
  readonly titleOf: (row: Row) => string
  /** The reader's language: an edit's line says its values in it, as the cells write them. */
  readonly locale: Atom.Atom<LocaleTag>
  /** What a box shows beside what is typed, by the row: "$" before a cost, a quantity's unit after it. */
  readonly addons: {
    (row: Row): (property: string) => BoxAddons
    (property: string, row: Row): BoxAddons
  }
  /** Told of each answer to a save of this visit, with the row as stored when it wrote. */
  readonly answered?: {
    (stored: O.Option<Row>): (row: RecordKey) => void
    (row: RecordKey, stored: O.Option<Row>): void
  }
}

/**
 * What a cell's box shows at its start and its end, beside what is typed.
 *
 * @category models
 */
export interface BoxAddons {
  readonly start: O.Option<string>
  readonly end: O.Option<string>
}

/**
 * One value of a list editor: the value, its key in the list, and its owner's words.
 *
 * @category models
 */
export interface Choice {
  readonly value: EditValue
  readonly key: string
  readonly words: string
}

/**
 * What the screen and the grid work with: who may edit, each cell's machine, the line, and the steps a person takes.
 *
 * @category models
 */
export interface CellEditKit<Row> {
  readonly access: Atom.Atom<EditAccess>
  readonly stateOf: (cell: CellAt) => Atom.Writable<State>
  readonly line: Atom.Atom<O.Option<EditLine>>
  /** The cell the last editor opened on: what the harness meddles with. */
  readonly lastCell: Atom.Atom<O.Option<CellAt>>
  readonly columnOf: (property: string) => O.Option<ResolvedColumn<Row>>
  readonly editorOf: (column: ResolvedColumn<Row>) => EditorKind
  readonly choicesOf: (column: ResolvedColumn<Row>) => ReadonlyArray<Choice>
  /** The notice said under a cell's box for a value: none where its column has no notice or its row is not held. */
  readonly noticeOf: {
    /**
     * Data-last: the value first, for asking it of each cell.
     *
     * **Example** (The notices of a value in several cells)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import type { CellAt, EditValue } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     *
     * export const noticesOf =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (value: EditValue) =>
     *   (cells: ReadonlyArray<CellAt>) =>
     *     A.getSomes(A.map(cells, kit.noticeOf(value)))
     * ```
     */
    (value: EditValue): (cell: CellAt) => O.Option<string>
    /**
     * Data-first: the cell and the value.
     *
     * **Example** (Ask whether a value earns a notice)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import type { CellAt, EditValue } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     *
     * export const hasNotice =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (cell: CellAt) =>
     *   (value: EditValue): boolean =>
     *     O.isSome(kit.noticeOf(cell, value))
     * ```
     */
    (cell: CellAt, value: EditValue): O.Option<string>
  }
  readonly addonsOf: (cell: CellAt) => BoxAddons
  /** A cell's value as the table holds it now: none for a row or a column it does not hold. */
  readonly storedOf: (cell: CellAt) => O.Option<EditValue>
  /**
   * A value of a row as the line and the conflict say it: a number or a day as the row's cell prints it, a list's value
   * in its owner's words, else as its box writes it.
   */
  readonly spoken: {
    /**
     * Data-last: the value and the row first, for saying it in a column.
     *
     * **Example** (Say a value in the column the line names)
     *
     * ```ts
     * import type { EditValue, RecordKey } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     *
     * export const sayIn =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (value: EditValue) =>
     *   (row: RecordKey) =>
     *     kit.spoken(value, row)
     * ```
     */
    (value: EditValue, row: RecordKey): (column: ResolvedColumn<Row>) => string
    /**
     * Data-first: the column, the value and the row.
     *
     * **Example** (Say a stored value in a sentence)
     *
     * ```ts
     * import type { EditValue, RecordKey } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     *
     * export const said =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (column: ResolvedColumn<Row>) =>
     *   (row: RecordKey) =>
     *   (value: EditValue): string =>
     *     kit.spoken(column, value, row)
     * ```
     */
    (column: ResolvedColumn<Row>, value: EditValue, row: RecordKey): string
  }
  /** The grid's Edit, Explain and Undo. */
  readonly act: (intent: EditIntent) => void
  /**
   * One message to a cell's editor: its machine moves on, the line follows, a save it asks for is sent, and the intents
   * it gave are returned for the screen to act on.
   */
  readonly step: {
    /**
     * Data-last: the message first, for sending it to a cell.
     *
     * **Example** (What the box holds now)
     *
     * ```ts
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     * import { Message } from "@inventory/data-table/values/Message.value"
     *
     * export const typed =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (text: string) =>
     *     kit.step(Message.cases.Typed.make({ text }))
     * ```
     */
    (message: Message): (cell: CellAt) => ReadonlyArray<Intent>
    /**
     * Data-first: the cell and the message.
     *
     * **Example** (Escape leaves the editor)
     *
     * ```ts
     * import type { CellAt } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     * import { Message } from "@inventory/data-table/values/Message.value"
     *
     * export const abandon =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (cell: CellAt) =>
     *     kit.step(cell, Message.cases.Abandoned.make({}))
     * ```
     */
    (cell: CellAt, message: Message): ReadonlyArray<Intent>
  }
  /** Enter, Tab or focus leaving a box: what is typed, read through the column's box. */
  readonly confirm: {
    /**
     * Data-last: the draft and how the person left first, for a pipe from the cell.
     *
     * **Example** (Tab confirms and moves on)
     *
     * ```ts
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     *
     * export const tabbed =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (draft: string) =>
     *     kit.confirm(draft, "Next")
     * ```
     */
    (draft: string, leave: Leave): (cell: CellAt) => ReadonlyArray<Intent>
    /**
     * Data-first: the cell, the draft and how the person left.
     *
     * **Example** (Focus leaving the box confirms it)
     *
     * ```ts
     * import type { CellAt } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     *
     * export const leftBox =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (cell: CellAt) =>
     *   (draft: string) =>
     *     kit.confirm(cell, draft, "Away")
     * ```
     */
    (cell: CellAt, draft: string, leave: Leave): ReadonlyArray<Intent>
  }
  /** A pick from a list or the calendar, or leaving a list with nothing picked (the value the editor opened on). */
  readonly pick: {
    /**
     * Data-last: the value and how the person left first, for a pipe from the cell.
     *
     * **Example** (A pick from the list stays on the cell)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import type { EditValue } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     *
     * export const picked =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (value: EditValue) =>
     *     kit.pick(O.some(value), "Stay")
     * ```
     */
    (value: O.Option<EditValue>, leave: Leave): (cell: CellAt) => ReadonlyArray<Intent>
    /**
     * Data-first: the cell, the value and how the person left.
     *
     * **Example** (Leaving a list with nothing picked)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import type { CellAt } from "@beep/table-schema/Edit"
     * import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
     *
     * export const leftList =
     *   <Row>(kit: CellEditKit<Row>) =>
     *   (cell: CellAt) =>
     *     kit.pick(cell, O.none(), "Away")
     * ```
     */
    (cell: CellAt, value: O.Option<EditValue>, leave: Leave): ReadonlyArray<Intent>
  }
  readonly undo: () => void
}

const keyOf: {
  (cell: CellAt): (table: string) => string
  (table: string, cell: CellAt): string
} = dual(2, (table: string, cell: CellAt): string => `${table}\u001f${cell.row}\u001f${cell.property}`)

const states = perKey((_key: string) => Atom.keepAlive(Atom.make<State>(initial)))

const sameValue = S.toEquivalence(EditValue)

/**
 * The source's answer to a save, as one cell needs it: the revision written, the refusal with its words (a record that
 * is gone in its own), or the cell's value as stored now.
 *
 * @category constructors
 */
export const answerOf = <Row>(input: {
  readonly metadata: Metadata<Row>
  readonly column: ResolvedColumn<Row>
  readonly revisionOf: (row: Row) => Revision
  readonly result: Result.Result<Row, SaveRefused<Row>>
}): SaveAnswer => {
  const { metadata, column, revisionOf, result } = input
  return Result.match(result, {
    onSuccess: (saved) => SaveAnswer.cases.Saved.make({ saved: revisionOf(saved) }),
    onFailure: SaveRefused.$match({
      Invalid: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "Invalid", problem }),
      NotAllowed: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "NotAllowed", problem }),
      Unavailable: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "Unavailable", problem }),
      Gone: () =>
        SaveAnswer.cases.Refused.make({
          refusal: "Gone",
          problem: EditProblem.make({ property: PropertyApiName.make(column.property.name), words: checkWords.gone })
        }),
      ChangedMeanwhile: ({ stored, revision }) =>
        SaveAnswer.cases.ChangedMeanwhile.make({ stored: rowValueOf(metadata, column, stored), revision })
    })
  })
}

/**
 * A table's editing in cells over `config`, made once for the page: its atoms, and its steps over the registry.
 *
 * @category constructors
 */
export const cellEditKit = <Row>(config: CellEditConfig<Row>): Atom.Atom<CellEditKit<Row>> => {
  const log = Atom.make(EditLog.make({})).pipe(Atom.keepAlive)
  const line = Atom.make<O.Option<EditLine>>(O.none()).pipe(Atom.keepAlive)
  const lastCell = Atom.make<O.Option<CellAt>>(O.none()).pipe(Atom.keepAlive)
  const waiting = Atom.make<O.Option<CellAt>>(O.none()).pipe(Atom.keepAlive)
  const edits = A.map(
    A.filter(config.columns, (column) => ColumnAccess.is.Edits(column.access)),
    (column) => column.property.name
  )
  const access = Atom.keepAlive(
    Atom.make((get) =>
      get(config.write).pipe(AsyncResult.value, O.flatten, O.isSome)
        ? EditAccess.cases.Editor.make({ edits })
        : EditAccess.cases.Viewer.make({})
    )
  )
  const columnOf = (property: string) => A.findFirst(config.columns, (column) => column.property.name === property)
  // Each column's box, read once.
  const readingFor = memoize((column: ResolvedColumn<Row>): EditReading =>
    readingOf(config.kit, column, config.own(column))
  )
  const editorOfColumn = (column: ResolvedColumn<Row>): EditorKind => editorOf(column.property.definition)
  const wordsOf: {
    (held: unknown): (column: ResolvedColumn<Row>) => string
    (column: ResolvedColumn<Row>, held: unknown): string
  } = dual(2, (column: ResolvedColumn<Row>, held: unknown): string => saidOf(column, held).text)
  const choiceOf: {
    (value: EditValue, held: boolean | string): (column: ResolvedColumn<Row>) => Choice
    (column: ResolvedColumn<Row>, value: EditValue, held: boolean | string): Choice
  } = dual(3, (column: ResolvedColumn<Row>, value: EditValue, held: boolean | string): Choice => ({
    value,
    key: String(held),
    words: wordsOf(column, held)
  }))
  const choicesOf = (column: ResolvedColumn<Row>): ReadonlyArray<Choice> => {
    const definition = column.property.definition
    return PropertyType.guards.Boolean(definition.dataType)
      ? A.map([true, false], (held) => choiceOf(column, EditValue.cases.Boolean.make({ value: held }), held))
      : O.match(definition.options, {
          onNone: (): ReadonlyArray<Choice> => [],
          onSome: (options) =>
            A.map(options, (held) => choiceOf(column, EditValue.cases.String.make({ value: held }), held))
        })
  }
  // A value in its column's box: as the column's reading writes it; a value it cannot write leaves the box empty.
  const boxTextIn: {
    (value: EditValue): (column: ResolvedColumn<Row>) => string
    (column: ResolvedColumn<Row>, value: EditValue): string
  } = dual(2, (column: ResolvedColumn<Row>, value: EditValue): string =>
    readingFor(column).pipe(boxTextOf(value), BoxText.match({ Written: ({ text }) => text, Unwritten: () => "" }))
  )
  const boxWords: {
    (value: EditValue): (column: ResolvedColumn<Row>) => string
    (column: ResolvedColumn<Row>, value: EditValue): string
  } = dual(2, (column: ResolvedColumn<Row>, value: EditValue): string =>
    EditValue.match(value, {
      Blank: () => queryWords.notSet,
      NotOwn: ({ shown }) => shown,
      Boolean: ({ value: held }) => wordsOf(column, held),
      // The box is typed in English, so its words are too.
      Integer: ({ value: held }) => formatWhole(held, English.formatters),
      Decimal: () => boxTextIn(column, value),
      Date: () => boxTextIn(column, value),
      String: ({ value: held }) =>
        EditorKind.is.Choice(editorOfColumn(column))
          ? wordsOf(column, held)
          : readingFor(column).pipe(
              boxTextOf(value),
              BoxText.match({ Written: ({ text }) => text, Unwritten: () => held })
            )
    })
  )

  return Atom.keepAlive(
    Atom.readable((get): CellEditKit<Row> => {
      const registry: AtomRegistry.AtomRegistry = get.registry
      const stateOf = (cell: CellAt) => states(keyOf(config.table, cell))
      // The rows the source has given, none until it answers.
      const rowsNow = (): O.Option<ReadonlyArray<Row>> => AsyncResult.value(registry.get(config.rows))
      const writeNow = (): O.Option<TableWrite<Row>> => registry.get(config.write).pipe(AsyncResult.value, O.flatten)
      // The reader's settings: the time from the table's clock, none until its first reading answers, and the reader's
      // language.
      const readingOf = (): O.Option<ReaderSettings> =>
        registry.get(clock).pipe(AsyncResult.value, O.map(readerSettings(registry.get(config.locale))))
      const rowOf = (key: string): O.Option<Row> =>
        O.flatMap(rowsNow(), (rows) => A.findFirst(rows, (row) => config.rowKey(row) === key))
      // Each record's name as it was when its editor opened: a record removed since is still named.
      const titles = MutableHashMap.empty<string, string>()
      const recordTitleOf = (key: RecordKey): RecordTitle =>
        titles.pipe(
          MutableHashMap.get<string>(key),
          O.match({
            onSome: (name) => RecordTitle.cases.Saved.make({ name }),
            onNone: () =>
              O.match(rowOf(key), {
                onSome: (row) => RecordTitle.cases.Current.make({ name: config.titleOf(row) }),
                onNone: () => RecordTitle.cases.KeyOnly.make({ key })
              })
          })
        )
      const titleOf = (key: RecordKey): string => nameOfRecord(recordTitleOf(key))
      const spokenOf: {
        (value: EditValue, row: RecordKey): (column: ResolvedColumn<Row>) => Spoken
        (column: ResolvedColumn<Row>, value: EditValue, row: RecordKey): Spoken
      } = dual(3, (column: ResolvedColumn<Row>, value: EditValue, row: RecordKey): Spoken =>
        O.all({ found: rowOf(row), reading: readingOf() }).pipe(
          O.flatMap(({ found, reading }) => cellSentence(column, found, value, reading)),
          O.match({
            onSome: (text) => Spoken.cases.InSentence.make({ text }),
            onNone: () => Spoken.cases.InBox.make({})
          })
        )
      )
      const spoken: {
        (value: EditValue, row: RecordKey): (column: ResolvedColumn<Row>) => string
        (column: ResolvedColumn<Row>, value: EditValue, row: RecordKey): string
      } = dual(3, (column: ResolvedColumn<Row>, value: EditValue, row: RecordKey): string =>
        EditValue.guards.Integer(value) || EditValue.guards.Decimal(value) || EditValue.guards.Date(value)
          ? Spoken.match(spokenOf(column, value, row), {
              InSentence: ({ text }) => text,
              InBox: () => boxWords(column, value)
            })
          : boxWords(column, value)
      )
      const say = (said: Parameters<typeof EditLine.make>[0]) => registry.set(line, O.some(EditLine.make(said)))

      const lineOfSave: {
        (answer: SaveAnswer, notes: ReadonlyArray<LogNote>): (edit: CellEdit) => O.Option<void>
        (edit: CellEdit, answer: SaveAnswer, notes: ReadonlyArray<LogNote>): O.Option<void>
      } = dual(3, (edit: CellEdit, answer: SaveAnswer, notes: ReadonlyArray<LogNote>): O.Option<void> =>
        O.map(columnOf(edit.property), (column) => {
          const title = titleOf(edit.row)
          const dropped = A.filterMap(notes, (note) =>
            LogNote.guards.EarlierDropped(note) ? Result.succeed(earlierDroppedSentence(title)) : Result.failVoid
          )
          const words = {
            title,
            label: column.label,
            old: spoken(column, edit.before, edit.row),
            now: spoken(column, edit.after, edit.row)
          }
          const about = O.some(CellAt.make({ row: edit.row, property: edit.property }))
          SaveAnswer.match(answer, {
            Saved: ({ saved }) =>
              A.some(notes, LogNote.guards.CannotUndo)
                ? say({ lead: cannotUndoSentence(words), undo: false, after: dropped })
                : say({ lead: savedSentence(words), undo: saved === edit.revision + 1, after: dropped }),
            Refused: ({ problem }) =>
              say({ lead: refusedSentence({ title, words: problem.words }), undo: false, about }),
            ChangedMeanwhile: ({ stored }) =>
              say({
                lead: refusedSentence({
                  title,
                  words: conflictSentence({
                    label: column.label,
                    stored: spoken(column, stored, edit.row),
                    unchanged: sameValue(stored, edit.before)
                  })
                }),
                undo: false,
                about
              })
          })
        })
      )

      const lineOfUndo: {
        (answer: SaveAnswer, next: EditLog): (edit: CellEdit) => O.Option<void>
        (edit: CellEdit, answer: SaveAnswer, next: EditLog): O.Option<void>
      } = dual(3, (edit: CellEdit, answer: SaveAnswer, next: EditLog): O.Option<void> =>
        O.map(columnOf(edit.property), (column) =>
          SaveAnswer.guards.Saved(answer) && answer.saved === edit.revision + 1
            ? say({
                lead: undoneSentence({
                  title: titleOf(edit.row),
                  label: column.label,
                  old: spoken(column, edit.before, edit.row),
                  now: spoken(column, edit.after, edit.row)
                }),
                undo: A.isReadonlyArrayNonEmpty(next.edits)
              })
            : say({
                lead: undoRefusedSentence(UndoRefused.cases.ChangedSince.make({ row: edit.row }), titleOf),
                undo: false
              })
        )
      )

      // The source answered what this visit sent: the cell's machine, the log, the line, and a cell waiting to open.
      const answered: {
        (result: Result.Result<Row, SaveRefused<Row>>, write: TableWrite<Row>): (sent: SentEdit) => O.Option<void>
        (sent: SentEdit, result: Result.Result<Row, SaveRefused<Row>>, write: TableWrite<Row>): O.Option<void>
      } = dual(
        3,
        (sent: SentEdit, result: Result.Result<Row, SaveRefused<Row>>, write: TableWrite<Row>): O.Option<void> =>
          O.map(columnOf(sent.edit.property), (column) => {
            const edit = sent.edit
            const answer = answerOf({ metadata: config.metadata, column, revisionOf: write.revisionOf, result })
            const cell = CellAt.make({ row: edit.row, property: edit.property })
            if (SentEdit.guards.Save(sent)) step(cell, Message.cases.Answered.make({ answer }))
            const next = afterSent(registry.get(log), sent, answer)
            registry.set(log, next.log)
            if (SentEdit.guards.Save(sent)) lineOfSave(edit, answer, next.notes)
            else lineOfUndo(edit, answer, next.log)
            config.answered?.(edit.row, Result.getSuccess(result))
            registry.get(waiting).pipe(
              O.filter((cellWaiting) => cellWaiting.row === edit.row),
              O.map((cellWaiting) => {
                registry.set(waiting, O.none())
                if (SaveAnswer.guards.Saved(answer)) open(cellWaiting)
              })
            )
          })
      )

      const send = (sent: SentEdit): void =>
        O.match(writeNow(), {
          onNone: () => undefined,
          onSome: (write) => {
            registry.set(log, sending(registry.get(log), sent.edit.row))
            Effect.runFork(
              write.save(sent.edit).pipe(
                Effect.result,
                Effect.flatMap((result) => Effect.sync(() => answered(sent, result, write)))
              )
            )
          }
        })

      const step: {
        (message: Message): (cell: CellAt) => ReadonlyArray<Intent>
        (cell: CellAt, message: Message): ReadonlyArray<Intent>
      } = dual(2, (cell: CellAt, message: Message): ReadonlyArray<Intent> => {
        const atom = stateOf(cell)
        const next = update(registry.get(atom), cell, message)
        registry.set(atom, next.state)
        registry.set(line, lineAfterStep(registry.get(line), cell, message))
        A.forEach(next.intents, (intent) => {
          if (Intent.guards.Save(intent)) send(SentEdit.cases.Save.make({ edit: intent.edit }))
        })
        return next.intents
      })

      // Opens a cell's editor on the row as the table holds it, unless its row has a save out: then once it answers.
      const open = (cell: CellAt): void => {
        if (HashSet.has(registry.get(log).out, cell.row)) {
          registry.set(waiting, O.some(cell))
          return
        }
        O.map(
          O.all({
            row: rowOf(cell.row),
            column: O.filter(columnOf(cell.property), (column) => ColumnAccess.is.Edits(column.access)),
            write: writeNow()
          }),
          ({ row, column, write }) => {
            const before = rowValueOf(config.metadata, column, row)
            MutableHashMap.set(titles, cell.row, config.titleOf(row))
            registry.set(lastCell, O.some(cell))
            step(
              cell,
              Message.cases.Opened.make({
                before,
                text: boxTextIn(column, before),
                revision: write.revisionOf(row)
              })
            )
          }
        )
      }

      const undo = (): void => {
        O.map(writeNow(), (write) => {
          const revisions = rowsNow().pipe(
            O.match({
              onNone: (): ReadonlyArray<readonly [RecordKey, Revision]> => [],
              onSome: (rows) =>
                A.map(rows, (row) => [RecordKey.make(config.rowKey(row)), write.revisionOf(row)] as const)
            }),
            HashMap.fromIterable
          )
          Result.match(undoOf(registry.get(log), revisions), {
            onFailure: (refused) => {
              if (UndoRefused.guards.ChangedSince(refused)) registry.set(log, forgetRow(registry.get(log), refused.row))
              say({ lead: undoRefusedSentence(refused, titleOf), undo: false })
            },
            onSuccess: (edit) => send(SentEdit.cases.Undo.make({ edit }))
          })
        })
      }

      const cellOf = (at: GridCell): O.Option<CellAt> =>
        O.map(rowKeyOfLine(at.line), (row) =>
          CellAt.make({ row: RecordKey.make(row), property: PropertyApiName.make(at.column) })
        )

      return {
        access,
        stateOf,
        line,
        lastCell,
        columnOf,
        editorOf: editorOfColumn,
        choicesOf,
        spoken,
        noticeOf: dual(2, (cell: CellAt, value: EditValue): O.Option<string> =>
          O.flatMap(O.all({ notice: config.notice(cell.property), row: rowOf(cell.row) }), ({ notice, row }) =>
            notice(row, value)
          )
        ),
        addonsOf: (cell) =>
          O.match(rowOf(cell.row), {
            onNone: (): BoxAddons => ({ start: O.none(), end: O.none() }),
            onSome: (row) => config.addons(cell.property, row)
          }),
        storedOf: (cell) =>
          O.map(O.all({ row: rowOf(cell.row), column: columnOf(cell.property) }), ({ row, column }) =>
            rowValueOf(config.metadata, column, row)
          ),
        act: (intent) =>
          EditIntent.match(intent, {
            Grid: () => undefined,
            Undo: undo,
            Edit: ({ cell }) => {
              O.map(cellOf(cell), open)
            },
            Explain: ({ column }) => {
              O.map(columnOf(column), (found) => say({ lead: `${found.label} ${unreadWords.None}`, undo: false }))
            }
          }),
        step,
        confirm: dual(3, (cell: CellAt, draft: string, leave: Leave): ReadonlyArray<Intent> =>
          O.match(columnOf(cell.property), {
            onNone: () => [],
            onSome: (column) => {
              const reading = Result.match(S.decodeResult(readingFor(column))(draft), {
                onSuccess: (value) => DraftReading.cases.Read.make({ value }),
                onFailure: (error) =>
                  DraftReading.cases.Unread.make({
                    problem: EditProblem.make({ property: cell.property, words: error.message })
                  })
              })
              const intents = step(cell, Message.cases.Confirmed.make({ leave, reading }))
              // A typed value refused is said on the line too, naming the record, while its words stay by the box.
              if (DraftReading.guards.Unread(reading) && State.guards.Editing(registry.get(stateOf(cell))))
                say({
                  lead: refusedSentence({ title: titleOf(cell.row), words: reading.problem.words }),
                  undo: false,
                  about: O.some(cell)
                })
              return intents
            }
          })
        ),
        pick: dual(3, (cell: CellAt, value: O.Option<EditValue>, leave: Leave): ReadonlyArray<Intent> => {
          const now = registry.get(stateOf(cell))
          const chosen = O.orElse(value, () => (State.guards.Editing(now) ? O.some(now.before) : O.none()))
          return O.match(chosen, {
            onNone: () => [],
            onSome: (found) =>
              step(
                cell,
                Message.cases.Confirmed.make({ reading: DraftReading.cases.Read.make({ value: found }), leave })
              )
          })
        }),
        undo
      }
    })
  )
}
