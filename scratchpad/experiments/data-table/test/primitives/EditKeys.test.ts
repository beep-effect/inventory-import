/**
 * The keys of editing in a cell: which presses reach an edit or an undo and which never do, what Enter, F2 and Ctrl+Z
 * do for an editor and a viewer, that every other key still does what the grid does, that the menus' shortcuts do
 * nothing from inside an editor, and that each kind of editor has a sequence of keys alone that ends in a save.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { CellAt, EditProblem, EditValue, RecordKey } from "@beep/table-schema/Edit"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import { initial } from "@inventory/data-table/CellEdit.data"
import { update } from "@inventory/data-table/CellEdit.rules"
import type { KeyPress } from "@inventory/data-table/EditKeys.rules"
import { doubleClickIntent, editIntent, editKeyOf, editorKeyOf, tabTarget } from "@inventory/data-table/EditKeys.rules"
import { editorOf } from "@inventory/data-table/EditPolicy.rules"
import { readingOf } from "@inventory/data-table/EditReading.rules"
import { headingLine, totalsLine } from "@inventory/data-table/GridMove.data"
import { gridIntent, itemLine, rowKeyOfLine, settle } from "@inventory/data-table/GridMove.rules"
import type { EditableElement } from "@inventory/data-table/MenuKeys.rules"
import { isEditableElement } from "@inventory/data-table/MenuKeys.rules"
import { DraftReading } from "@inventory/data-table/values/DraftReading.value"
import { EditAccess, EditIntent, EditKey, EditorKey } from "@inventory/data-table/values/EditorKey.value"
import type { EditorKind } from "@inventory/data-table/values/EditorKind.value"
import {
  GridAt,
  GridFocus,
  GridIntent,
  GridKey,
  GridLine,
  GridOutline
} from "@inventory/data-table/values/GridState.value"
import { Intent } from "@inventory/data-table/values/Intent.value"
import { Message } from "@inventory/data-table/values/Message.value"

import { itemsTable } from "../../DataTable.data.tsx"
import { itemReadingOf } from "../../source/ItemReadings.data.ts"

/** Whether a press holds no modifier key. */
const isPlain = (event: KeyPress): boolean => !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey

/** Whether a press may open an edit: a plain Enter or F2 outside an editor. */
const opensAnEdit = (input: { readonly event: KeyPress; readonly inEditor: boolean }): boolean =>
  !input.inEditor && isPlain(input.event) && (input.event.key === "Enter" || input.event.key === "F2")

/** Whether a press may undo an edit: an editor's Ctrl+Z or Cmd+Z alone, outside an editor. */
const undoesAnEdit = (input: {
  readonly event: KeyPress
  readonly inEditor: boolean
  readonly isEditor: boolean
}): boolean => {
  const { event, inEditor, isEditor } = input
  return !inEditor && isEditor && event.ctrlKey !== event.metaKey && !event.altKey && !event.shiftKey
}

// A key pressed alone; a press with modifiers spreads this one and sets them.
const press = (key: string): KeyPress => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false
})

const columns = ["name", "uom", "unitCost", "quantityOnHand", "firstReceivedOn", "sku"] as const
const edits = ["name", "uom", "unitCost", "quantityOnHand", "firstReceivedOn"]
const outline = GridOutline.make({
  lines: [
    GridLine.cases.Heading.make({}),
    GridLine.cases.Item.make({ key: itemLine("a") }),
    GridLine.cases.Item.make({ key: itemLine("b") }),
    GridLine.cases.Totals.make({})
  ],
  columns: [...columns],
  page: 2
})
const editor = EditAccess.cases.Editor.make({ edits })
const viewer = EditAccess.cases.Viewer.make({})

// What the focus is on besides its cell: a control in it, or a column's resize handle.
interface Held {
  readonly control: boolean
  readonly handle: boolean
}

// The focus on a cell, and what it is on there.
const atWith: {
  (column: string, held: Held): (line: string) => GridAt
  (line: string, column: string, held: Held): GridAt
} = dual(3, (line: string, column: string, held: Held): GridAt =>
  GridAt.make({
    focus: settle(outline, O.some(GridFocus.make({ cell: { line, column }, line: 0, column: 0 }))),
    control: held.control,
    handle: held.handle
  })
)

// The focus on a cell, on neither a control nor a handle.
const at: {
  (column: string): (line: string) => GridAt
  (line: string, column: string): GridAt
} = dual(2, (line: string, column: string): GridAt => atWith(line, column, { control: false, handle: false }))

const enter = EditKey.cases.Grid.make({ key: "Enter" })
const f2 = EditKey.cases.F2.make({})
const undo = EditKey.cases.Undo.make({})
const grid = (intent: GridIntent) => EditIntent.cases.Grid.make({ intent })
const pass = grid(GridIntent.cases.Pass.make({}))

describe("the keys of editing as schemas", () => {
  it.each([
    ["EditKey", EditKey],
    ["EditAccess", EditAccess],
    ["EditIntent", EditIntent],
    ["EditorKey", EditorKey]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 40 })
  })
})

describe("which presses reach an edit or an undo", () => {
  const never = [
    press("/"),
    { ...press("k"), ctrlKey: true },
    { ...press("k"), metaKey: true },
    { ...press("S"), ctrlKey: true, shiftKey: true },
    { ...press("F"), ctrlKey: true, shiftKey: true },
    press("Backspace"),
    press("Delete")
  ]

  it('"/", Ctrl+K, Ctrl+Shift+S and F, Backspace and Delete never reach Edit or Undo, for an editor or a viewer', () => {
    A.forEach(never, (event) => {
      const key = editKeyOf(event, false)
      A.forEach([editor, viewer], (access) =>
        A.forEach([at(itemLine("a"), "quantityOnHand"), at(itemLine("a"), "sku"), at(headingLine, "name")], (from) =>
          O.match(key, {
            onNone: () => undefined,
            onSome: (read) => {
              const intent = editIntent(outline, from, read, access)
              expect(EditIntent.guards.Edit(intent) || EditIntent.guards.Undo(intent)).toBe(false)
            }
          })
        )
      )
    })
  })

  it("Ctrl+Z and Cmd+Z with no other modifier are undo; with Shift or Alt, or both Ctrl and Cmd, they are not", () => {
    expect(
      A.map(
        [
          { ...press("z"), ctrlKey: true },
          { ...press("z"), metaKey: true }
        ],
        editKeyOf(false)
      )
    ).toEqual([O.some(undo), O.some(undo)])
    expect(
      A.map(
        [
          { ...press("z"), ctrlKey: true, shiftKey: true },
          { ...press("z"), ctrlKey: true, altKey: true },
          { ...press("z"), ctrlKey: true, metaKey: true },
          press("z")
        ],
        editKeyOf(false)
      )
    ).toEqual([O.none(), O.none(), O.none(), O.none()])
  })

  it("inside an editor every key is the editor's own: Ctrl+Z is the box's text undo, Enter and F2 reach nothing", () => {
    expect(
      A.map([{ ...press("z"), ctrlKey: true }, press("Enter"), press("F2"), press("ArrowDown")], editKeyOf(true))
    ).toEqual([O.none(), O.none(), O.none(), O.none()])
  })

  it.prop(
    "an edit opens only on a plain Enter or F2, and an undo only on Ctrl+Z or Cmd+Z alone",
    [
      // A press of a key the editor reads, a menu's shortcut, a key the grid moves on, or another.
      S.Struct({
        // literal-case: a key as the browser's KeyboardEvent.key writes it
        key: S.Literals([
          "Enter",
          "F2",
          "z",
          "Z",
          "/",
          "k",
          "s",
          "f",
          "Backspace",
          "Delete",
          "ArrowDown",
          "Home",
          "Tab",
          "x"
        ]),
        ctrlKey: S.Boolean,
        metaKey: S.Boolean,
        altKey: S.Boolean,
        shiftKey: S.Boolean
      }),
      S.Boolean,
      S.Boolean,
      S.Literals([...columns])
    ],
    ([event, inEditor, isEditor, column]) => {
      O.match(editKeyOf(event, inEditor), {
        onNone: () => undefined,
        onSome: (key) => {
          const intent = editIntent(outline, at(itemLine("a"), column), key, isEditor ? editor : viewer)
          if (EditIntent.guards.Edit(intent) || EditIntent.guards.Explain(intent))
            expect(opensAnEdit({ event, inEditor })).toBe(true)
          if (EditIntent.guards.Undo(intent)) expect(undoesAnEdit({ event, inEditor, isEditor })).toBe(true)
        }
      })
    },
    { arbitrary: { runs: 300 } }
  )
})

describe("what Enter, F2 and Ctrl+Z do", () => {
  it("an editor's Enter or F2 on a cell whose column edits opens its editor", () => {
    const from = at(itemLine("a"), "quantityOnHand")
    const opened = EditIntent.cases.Edit.make({ cell: { line: itemLine("a"), column: "quantityOnHand" } })
    expect([editIntent(outline, from, enter, editor), editIntent(outline, from, f2, editor)]).toEqual([opened, opened])
  })

  it("an editor's Enter or F2 on a cell whose column does not edit says why", () => {
    const from = at(itemLine("b"), "sku")
    const explain = EditIntent.cases.Explain.make({ column: "sku" })
    expect([editIntent(outline, from, enter, editor), editIntent(outline, from, f2, editor)]).toEqual([
      explain,
      explain
    ])
  })

  it("a viewer's Enter does what the grid does, and nothing is said; F2 and Ctrl+Z are left to the browser", () => {
    const from = at(itemLine("a"), "quantityOnHand")
    expect(editIntent(outline, from, enter, viewer)).toEqual(grid(gridIntent(outline, from, "Enter")))
    expect([editIntent(outline, from, f2, viewer), editIntent(outline, from, undo, viewer)]).toEqual([pass, pass])
  })

  it("Enter on a heading, the totals, a control or a resize handle is the grid's, for an editor too", () => {
    A.forEach(
      [
        at(headingLine, "name"),
        at(totalsLine, "unitCost"),
        atWith(itemLine("a"), "name", { control: true, handle: false }),
        atWith(headingLine, "name", { control: false, handle: true })
      ],
      (from) => {
        expect(editIntent(outline, from, enter, editor)).toEqual(grid(gridIntent(outline, from, "Enter")))
        expect(editIntent(outline, from, f2, editor)).toEqual(pass)
      }
    )
  })

  it("an editor's Ctrl+Z undoes anywhere in the grid", () => {
    A.forEach(
      [at(headingLine, "sku"), at(itemLine("b"), "sku"), atWith(totalsLine, "name", { control: false, handle: true })],
      (from) => expect(editIntent(outline, from, undo, editor)).toEqual(EditIntent.cases.Undo.make({}))
    )
  })

  it.prop(
    "every grid key but Enter does what the grid does, wherever it is pressed and for whoever presses it",
    [
      GridKey,
      S.Literals([headingLine, itemLine("a"), itemLine("b"), totalsLine]),
      S.Literals([...columns]),
      S.Boolean,
      S.Boolean
    ],
    ([key, line, column, control, isEditor]) => {
      if (key === "Enter") return
      const from = atWith(line, column, { control, handle: false })
      expect(editIntent(outline, from, EditKey.cases.Grid.make({ key }), isEditor ? editor : viewer)).toEqual(
        grid(gridIntent(outline, from, key))
      )
    },
    { arbitrary: { runs: 200 } }
  )
})

describe("the menus' shortcuts from inside an editor", () => {
  const element: {
    (inEditor: boolean): (tagName: string) => EditableElement
    (tagName: string, inEditor: boolean): EditableElement
  } = dual(2, (tagName: string, inEditor: boolean): EditableElement => ({
    tagName,
    isContentEditable: false,
    closest: (selector: string) => (inEditor && selector === "[data-cell-editor]" ? { selector } : null)
  }))

  it("a list's item and a calendar's day inside a cell's editor count as typing, so no shortcut acts there", () => {
    expect(A.map([element("BUTTON", true), element("DIV", true), element("INPUT", true)], isEditableElement)).toEqual([
      true,
      true,
      true
    ])
  })

  it("outside an editor a button does not count, and a box, a text area and a select still do", () => {
    expect(
      A.map(
        [element("BUTTON", false), element("INPUT", false), element("TEXTAREA", false), element("SELECT", false)],
        isEditableElement
      )
    ).toEqual([false, true, true, true])
  })
})

// The kind of editor a column opens, and what the last step of a run of its keys asked for.
interface KeysRun {
  readonly kind: EditorKind
  readonly intents: ReadonlyArray<Intent>
}

describe("each kind of editor saves with keys alone", () => {
  const items = Result.getOrThrow(itemsTable)
  const columnOf = (name: string) => O.getOrThrow(A.findFirst(items.columns, (column) => column.property.name === name))
  const boxOf = (name: string) => readingOf(items.kit, columnOf(name), itemReadingOf(columnOf(name)))
  const cellOf = (name: string) =>
    CellAt.make({ row: RecordKey.make("00000001-0000-4000-8000-000000000001"), property: PropertyApiName.make(name) })

  // What the atoms do with a confirm: read the draft through the column's box, or keep the opened value.
  const confirmedOf: {
    (key: EditorKey, draft: string, before: EditValue): (name: string) => Message
    (name: string, key: EditorKey, draft: string, before: EditValue): Message
  } = dual(4, (name: string, key: EditorKey, draft: string, before: EditValue): Message =>
    EditorKey.match(key, {
      Abandon: () => Message.cases.Abandoned.make({}),
      Keep: ({ leave }) =>
        Message.cases.Confirmed.make({ reading: DraftReading.cases.Read.make({ value: before }), leave }),
      Confirm: ({ leave }) =>
        Message.cases.Confirmed.make({
          leave,
          reading: Result.match(S.decodeResult(boxOf(name))(draft), {
            onSuccess: (value) => DraftReading.cases.Read.make({ value }),
            onFailure: (error) =>
              DraftReading.cases.Unread.make({
                problem: EditProblem.make({ property: PropertyApiName.make(name), words: error.message })
              })
          })
        })
    })
  )

  // Enter on the cell, then the keys typed into the box (each one Typed), then the key that confirms.
  const typedThenPressed: {
    (before: EditValue, typed: string, last: KeyPress): (name: string) => KeysRun
    (name: string, before: EditValue, typed: string, last: KeyPress): KeysRun
  } = dual(4, (name: string, before: EditValue, typed: string, last: KeyPress): KeysRun => {
    const kind: EditorKind = editorOf(columnOf(name).property.definition)
    const open = editIntent(outline, at(itemLine("a"), name), enter, editor)
    expect(EditIntent.guards.Edit(open)).toBe(true)
    const shown = Result.getOrThrow(S.encodeResult(boxOf(name))(before))
    const opened = update(initial, cellOf(name), Message.cases.Opened.make({ before, text: shown, revision: 1 }))
    const typedIn = update(opened.state, cellOf(name), Message.cases.Typed.make({ text: typed }))
    const key = O.getOrThrow(editorKeyOf(kind, last))
    const done = update(typedIn.state, cellOf(name), confirmedOf(name, key, typed, before))
    return { kind, intents: done.intents }
  })

  const saves = (intents: ReadonlyArray<Intent>) => A.filter(intents, Intent.guards.Save)

  it.each([
    ["name", "Text", EditValue.cases.String.make({ value: "Brass Washer M6" }), "Brass Washer M8"],
    ["quantityOnHand", "Whole", EditValue.cases.Integer.make({ value: 2455 }), "12"],
    ["unitCost", "Exact", EditValue.cases.Decimal.make({ value: BigDecimal.fromStringUnsafe("26.99") }), "27.50"],
    ["firstReceivedOn", "Day", EditValue.cases.Blank.make({}), "2024-06-19"]
  ] as const)("%s (%s): type, Enter", (name, kind, before, typed) => {
    const run = typedThenPressed(name, before, typed, press("Enter"))
    expect(run.kind).toBe(kind)
    expect(saves(run.intents)).toHaveLength(1)
    expect(A.filter(run.intents, Intent.guards.Move)).toEqual([Intent.cases.Move.make({ leave: "Stay" })])
  })

  it("Whole: type, Tab saves and moves right", () => {
    const run = typedThenPressed("quantityOnHand", EditValue.cases.Integer.make({ value: 2455 }), "12", press("Tab"))
    expect(saves(run.intents)).toHaveLength(1)
    expect(A.filter(run.intents, Intent.guards.Move)).toEqual([Intent.cases.Move.make({ leave: "Next" })])
  })

  it("Choice: Down, Enter picks the next value and saves", () => {
    const name = "uom"
    const options = O.getOrThrow(columnOf(name).property.definition.options)
    const before = EditValue.cases.String.make({ value: options[0] })
    const kind = editorOf(columnOf(name).property.definition)
    expect(kind).toBe("Choice")
    // Down is the list's own: it moves the highlight, and the editor reads nothing from it.
    expect(editorKeyOf(kind, press("ArrowDown"))).toEqual(O.none())
    const highlighted = O.getOrThrow(A.get(options, 1))
    const run = typedThenPressed(name, before, highlighted, press("Enter"))
    expect(A.map(saves(run.intents), (save) => save.edit.after)).toEqual([
      EditValue.cases.String.make({ value: highlighted })
    ])
  })

  it("Choice: Tab leaves with no pick and saves nothing", () => {
    const name = "uom"
    const options = O.getOrThrow(columnOf(name).property.definition.options)
    const second = O.getOrThrow(A.get(options, 1))
    const run = typedThenPressed(name, EditValue.cases.String.make({ value: options[0] }), second, press("Tab"))
    expect(saves(run.intents)).toEqual([])
    expect(run.intents).toEqual([Intent.cases.Move.make({ leave: "Next" })])
  })

  it("Escape abandons in every kind", () => {
    A.forEach(["Choice", "Whole", "Exact", "Text", "Day"] as const, (kind) =>
      expect(editorKeyOf(kind, press("Escape"))).toEqual(O.some(EditorKey.cases.Abandon.make({})))
    )
  })
})

describe("a double-click, and where Tab goes", () => {
  it("an editor's double-click opens a cell whose column edits and says why on one that does not; a viewer's does nothing", () => {
    const edited = at(itemLine("a"), "quantityOnHand")
    const read = at(itemLine("b"), "sku")
    expect(doubleClickIntent(outline, edited, editor)).toEqual(
      EditIntent.cases.Edit.make({ cell: { line: itemLine("a"), column: "quantityOnHand" } })
    )
    expect(doubleClickIntent(outline, read, editor)).toEqual(EditIntent.cases.Explain.make({ column: "sku" }))
    expect([doubleClickIntent(outline, edited, viewer), doubleClickIntent(outline, read, viewer)]).toEqual([pass, pass])
  })

  it("a double-click on a heading, the totals or a control does nothing new", () => {
    A.forEach(
      [
        at(headingLine, "name"),
        at(totalsLine, "unitCost"),
        atWith(itemLine("a"), "name", { control: true, handle: false })
      ],
      (from) => expect(doubleClickIntent(outline, from, editor)).toEqual(pass)
    )
  })

  it("Tab goes to the next column that edits, Shift+Tab to the one before; at the last, or first, focus stays", () => {
    const drawn = ["name", "sku", "category", "uom", "unitCost", "quantityOnHand", "active", "vendors"]
    const editing = ["name", "category", "uom", "unitCost", "quantityOnHand"]
    expect(tabTarget(drawn, "name", "Next", editing)).toEqual(O.some("category"))
    expect(tabTarget(drawn, "category", "Previous", editing)).toEqual(O.some("name"))
    expect(tabTarget(drawn, "quantityOnHand", "Next", editing)).toEqual(O.none())
    expect(tabTarget(drawn, "name", "Previous", editing)).toEqual(O.none())
    expect([tabTarget(drawn, "uom", "Stay", editing), tabTarget(drawn, "uom", "Away", editing)]).toEqual([
      O.none(),
      O.none()
    ])
  })

  it("an item's line gives back its row's key, and no other line does", () => {
    expect(rowKeyOfLine(itemLine("a-1"))).toEqual(O.some("a-1"))
    expect([rowKeyOfLine(headingLine), rowKeyOfLine(totalsLine), rowKeyOfLine("item:")]).toEqual([
      O.none(),
      O.none(),
      O.none()
    ])
  })
})
