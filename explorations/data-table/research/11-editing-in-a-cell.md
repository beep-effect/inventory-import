---
type: Research
title: "Editing a value in its cell"
description: "Proposes cell editing: declared columns, a five-state cell, one store, an undo chain."
---

# Editing a value in its cell

Read on 2026-12-04 from the worktree of branch `data-table/slice-5-handled` at `d34420b63`. Nothing was run: no
test, type-check, server or browser; every claim is read from source at the path and line given. Paths that start
with `packages/`, `docs/`, `decisions/`, `explorations/`, `node_modules/` or `apps/` are relative to the repository
root; every other path is relative to the experiment's folder, `scratchpad/experiments/data-table/`. Every Effect
name below was looked up in `node_modules/effect/src` (Effect 4) before it was written, with its line. The keyboard
model this slice builds on is the handling build's plan (build 3's plan and critique, kept in the session's
scratchpad, not in the repository): at this commit it is planned, not built (`rg gridIntent` finds nothing in the
experiment), so a key rule taken from it says "from the plan". This is the second version: two reviewers read the
first, and section 11 says what their reading changed.

## What this proposes, in short

- A column edits only when its table says so: `access`, Reads or Edits. A derived property never edits, and a
  column whose format reads a sibling (Qty on hand reads UoM) edits its own value only. For Items, the eight columns
  that Items' own form already edits (question 2).
- An edit is data: `CellEdit` (the row's key, the property, the value before, the value after, the revision the
  editor opened on), a subclass of `CellAt`; a saved one, `SavedEdit`, adds the revision its save wrote.
- A cell is one machine with five states (Reading, Editing, Saving, Refused, Conflicted), pure, with every state and
  message written out in one table (section 2.4) and its invariants held by property tests.
- A save is sent at the revision its editor opened on, never at the newest one the table knows. That is what makes
  the conflict decision hold: a change by someone else between opening and Enter always meets ChangedMeanwhile.
- The table's source gains a write side, its own `Context.Service` beside the read side. In the experiment it writes
  the one store that the decided scratch Alchemy query already reads, so there are not two copies of the rows
  (question 3).
- What a person types is read at three levels, the most specific winning, as the match decision says: the data
  type's floor reuses the reader the filter inputs already use (`operandOf`); the Items table names readers built
  over the import's own (`readCount`, `readUnitCost`, `readDate`) with the sentences Items' form says today.
- Undo is a save of the old value. It walks back only along a chain of this visit's own writes to a row; the moment
  anyone else's write enters that chain, the row's older edits leave the list, said once. No undo is sent while a
  save is out.
- Signalt's interactions are taken as the house-style decision says: a click elsewhere saves a typed value, and a
  pick from a list or a calendar saves at once.
- Nineteen questions close the report (section 10), the most consequential first; who may edit is the first. The
  design holds under each recommended answer, and each question says what changes under the others.

## 1. What editing means here

A person who may change a table's records focuses a cell whose column edits and presses Enter or F2 or
double-clicks it (`decisions/2026-12-04-editing-a-cell-starts-with-enter-f2-or-a-double-click.md`). An editor chosen
by the column's data type opens over the cell with the value selected. What they type is read by the column's
reader; a value it cannot read is refused in the cell, naming the column. Enter or Tab saves that one value at once
(`decisions/2026-12-04-an-edit-in-a-cell-is-saved-when-confirmed.md`); so does a click elsewhere, and a pick from a
list or a calendar. The cell shows it saving, then the stored value, and a line says what changed, with Undo. If
someone else saved the record after the editor opened, nothing is written: the row shows what is stored, the cell
shows the person's value beside the stored one, and they choose
(`decisions/2026-12-04-an-edit-to-a-record-changed-meanwhile-is-refused-and-shown.md`). Escape always abandons.

Out of this slice, as the reading set and the binding decisions keep them out: selection, drag select, a context
menu, typing on a focused cell to start, redo, editing several cells at once, paste, adding or removing a row,
editing in a phone's card (section 6), editing a moment in time or a group of fields (section 3), and anything of
the Items page itself (section 9). `explorations/data-table/BRIEF.md:183` still says "No selection, drag select,
context menu or inline editing"; for inline editing it is superseded by
`explorations/data-table/decisions/2026-12-04-the-table-edits-a-value-in-its-cell.md`.

## 2. The schemas

### 2.1 A column that edits

A table's definition is a schema
(`explorations/data-table/decisions/2026-12-04-a-tables-definition-is-a-schema-with-the-builder-on-top.md`), answered
but not built: no `TableDefinition` exists yet (`rg TableDefinition` finds none), and a column is still described by
the builder's `Override` (`table/Resolve.ts:98`). So editing is one word, said in both places:

```ts
// table/Edit.ts
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/** Whether a column's value may be changed in its cell. */
export const ColumnAccess = LiteralKit(["Reads", "Edits"]).pipe(
  $I.annotate("ColumnAccess", { description: "Whether a column's value may be changed in its cell" })
)
export type ColumnAccess = typeof ColumnAccess.Type
export declare namespace ColumnAccess {
  export type Encoded = "Reads" | "Edits"
}
```

The definition schema's column gains `access: ColumnAccess`, required and with no default (SF-5: never a default
for an authority). The builder gains `edit?: true` on `Override`, and resolving writes `Reads` for a column that
does not say `edit`. That is the one place a missing word is read, and it can only take an authority away, never
give one; I read SF-5's rule as aimed at a default that grants. The alternative, `access` on every builder call,
costs one word on each of the Items table's fifteen columns and the Every type table's thirteen, and protects
nothing more.

Two rules hold when a table is resolved, each one more `TableProblem` case (`table/Table.ts:47`), named and tested
to be absent from every screen's tables:

- `DerivedDoesNotEdit { name }`: a derived property never edits. Today nothing marks a property as derived once
  `Metadata.withDerived` has added it (`table/Metadata.ts:345` adds each as an ordinary property). The metadata keeps
  the names `withDerived` added, read from `derived.properties` (`table/Derived.ts:34`), so the list is never written
  twice. Under the decision that a derived value may come from the view's row
  (`explorations/data-table/decisions/2026-12-04-a-derived-property-is-named-or-comes-from-the-views-row.md`), a
  value that arrives as an ordinary field of the row is not derived and may edit; a named derivation may not.
- `KindDoesNotEdit { name, dataType }`: `edit` on a column whose data type's policy row is `None` (section 3.1).

A column whose own format reads a sibling
(`explorations/data-table/decisions/2026-12-04-a-format-may-read-the-sibling-it-names.md`) edits its own value
only: Qty on hand's editor writes `quantityOnHand` and shows the row's UoM beside the box. Changing the unit is an
edit of the UoM column, and question 6 asks what that edit says.

Where I disagree with the easy reading: "a column edits when its data type can" would make every column of a
run-time table (`Table.fromMetadata`) writable without anyone choosing it. Editing is an authority over a person's
data, so it is declared per column and never derived.

The draft named an editor per column (`EditorName`, an `editor` field, an `EditorNotInKit` problem). No decision asks
for it: the slice decision says the editor "is matched on the column's data type". It is left out, and comes back
with the first column that needs an editor its data type does not give.

### 2.2 The value an edit carries

`table/CellValue.ts` already tags a value by its data type, as a TypeScript type with no codec. An edit's values are
a schema instead, because the machine's property tests draw them with `TestSchema` and the "nothing changed" test
needs one equivalence for every case: `S.toEquivalence(EditValue)` (`node_modules/effect/src/Schema.ts:18034`). Its
decimal case compares through BigDecimal's own `Equal`, which compares the values
(`node_modules/effect/src/BigDecimal.ts:71`), so "12.5" retyped as "12.50" is no change (read, not run). Each case
holds its data type's decoded value through the port's codec (`sharedCodec`, `core/Value/Value.behavior.ts:44`),
with two exceptions said below.

```ts
import type { BooleanValue } from "../core/Value/Value.model.ts"
import { DecimalText } from "../core/Value/Value.model.ts"
import { sharedCodec } from "../core/Value/Value.behavior.ts"

/** A cell's value before or after an edit: one case per data type that edits, blank, or a value not the column's. */
export const EditValue = S.TaggedUnion({
  Blank: {},
  NotOwn: {},
  Boolean: { value: sharedCodec.Boolean.pipe(S.annotateKey({ description: "Yes or no" })) },
  Integer: { value: sharedCodec.Integer.pipe(S.annotateKey({ description: "A safe whole number" })) },
  Decimal: { value: DecimalText.pipe(S.annotateKey({ description: "An exact decimal, read from its digits" })) },
  String: { value: sharedCodec.String.pipe(S.annotateKey({ description: "The text" })) },
  Date: { value: sharedCodec.Date.pipe(S.annotateKey({ description: "A day, as written" })) }
}).pipe($I.annotate("EditValue", { description: "A cell's value before or after an edit, by its data type" }))
export type EditValue = typeof EditValue.Type
export declare namespace EditValue {
  export type Blank = Extract<EditValue, { readonly _tag: "Blank" }>
  export namespace Blank {
    export interface Encoded {
      readonly _tag: "Blank"
    }
  }
  export type NotOwn = Extract<EditValue, { readonly _tag: "NotOwn" }>
  export namespace NotOwn {
    export interface Encoded {
      readonly _tag: "NotOwn"
    }
  }
  export type Boolean = Extract<EditValue, { readonly _tag: "Boolean" }>
  export namespace Boolean {
    export interface Encoded {
      readonly _tag: "Boolean"
      readonly value: BooleanValue.Encoded
    }
  }
  // Integer, Decimal, String and Date in the same shape; Decimal's value is encoded as a string.
  export type Encoded = Blank.Encoded | NotOwn.Encoded | Boolean.Encoded // | the four others
}
```

The cases are the five data types that edit under question 8's recommended answer (the types the Items table edits).
Under the answer "eleven", Byte, Short, Long, Float, Double and Array gain a case each, in the same shape.

`Decimal` does not use `sharedCodec.Decimal`. That codec is `DecimalValue` (`core/Value/Value.model.ts:521`), a union
whose second member decodes a JSON number (`:523` to `:531`, "Decoding also accepts a JSON number", `:503`), so an
edit decoded from outside (a test, a later wire) could carry a value that went through a float. `DecimalText` is the
text-only member, `DecimalFromText` (`:486`, through `BigDecimal.fromStringUnsafe` at `:490`), exported under that
name; today it is private. The namespace names the port's own encoded types (`BooleanValue.Encoded` at
`core/Value/Value.model.ts:90`, `IntegerValue` at `:254`, `StringValue` at `:599`, `DateValue` at `:686`), never a
`typeof`, as SF-9 asks.

`NotOwn` is the value a cell holds when it is not its column's own
(`decisions/2026-12-04-a-value-not-its-columns-own-is-said-in-its-cell-and-read-as-blank.md`: 21.5 in a whole-number
column). Such a value has no case of its own type, and reading it as `Blank` would make the undo of an edit from it
write a blank over it. So the editor opens on it with its text as the draft, its `before` is `NotOwn`, and the edit
cannot be undone (section 2.5, question 18). The decision notes no row of the Items sample is like this.

The table's value, not the row's: a catalog day is held as midnight UTC (`IsoDate`) and read as a `Day` by
`ValueType.reading` (`kit/CatalogValueTypes.data.ts:65`, `receivedDayType`), so an edit of First received holds a
`Day`. `ValueType` keeps only the decoding today (`read`, `table/ValueType.ts:93`); it gains
`write: O.Option<(value: A) => O.Option<unknown>>`, built with `S.encodeOption(codec)`
(`node_modules/effect/src/Schema.ts:2119`) beside the existing `S.decodeUnknownOption(codec)`, and the write side
turns the day back into what the row holds with it.

What the alternatives cost: holding `unknown` checked by a guard, as `CellValue` does, saves this schema but leaves
the machine's states without a generator and "nothing changed" without one equivalence; holding the typed text
instead of the value reads it twice, and a reader changed between a save and its undo would undo to another value.

### 2.3 The edit

```ts
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"

/** A row's primary key, written as text: an id as it is, a whole-number key as its digits. */
export const RowKey = S.NonEmptyString.pipe(
  S.brand("RowKey"),
  $I.annotate("RowKey", { description: "A row's primary key, written as text" })
)
export type RowKey = typeof RowKey.Type
export declare namespace RowKey {
  export type Encoded = string
}

/** Which version of a record: 1 as created, one more after each save. */
export const Revision = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("Revision", { description: "Which version of a record: 1 as created, one more after each save" })
)
export type Revision = typeof Revision.Type
export declare namespace Revision {
  export type Encoded = number
}

/** One cell: a row by its key, and a property. */
export class CellAt extends S.Class<CellAt, { readonly brand: unique symbol }>($I.id("CellAt"))(
  {
    row: RowKey.pipe(S.annotateKey({ description: "The row's primary key" })),
    property: PropertyApiName.pipe(S.annotateKey({ description: "The property the column shows" }))
  },
  { description: "One cell: a row by its key, and a property" }
) {}
export declare namespace CellAt {
  export interface Encoded {
    readonly row: string
    readonly property: string
  }
}

/** One edit asked for: the cell, its value before and after, and the revision its editor opened on. */
export class CellEdit extends CellAt.extend<CellEdit>($I.id("CellEdit"))(
  {
    before: EditValue.pipe(S.annotateKey({ description: "The value the person saw when the editor opened" })),
    after: EditValue.pipe(S.annotateKey({ description: "The value the person confirmed" })),
    revision: Revision.pipe(S.annotateKey({ description: "The revision the save is sent at" }))
  },
  { description: "One edit of one cell, on the revision it was made on" }
) {}
export declare namespace CellEdit {
  export interface Encoded extends CellAt.Encoded {
    readonly before: EditValue.Encoded
    readonly after: EditValue.Encoded
    readonly revision: number
  }
}

/** An edit the source stored: the revision it was sent at (`revision`) and the revision its save wrote. */
export class SavedEdit extends CellEdit.extend<SavedEdit>($I.id("SavedEdit"))(
  { saved: Revision.pipe(S.annotateKey({ description: "The revision the save wrote" })) },
  { description: "An edit the source stored, and the revision its save wrote" }
) {}
export declare namespace SavedEdit {
  export interface Encoded extends CellEdit.Encoded {
    readonly saved: number
  }
}
```

`S.Class` with `.extend` because the three are one chain code narrows along (a cell, an edit of it, a saved one), the
form SF-9 keeps for an `.extend` chain. `before` is passed to `save` and kept in the log, where the undo writes it
back and the conflict says it; the Items write does not send it (section 4.5). An edit whose `after` equals its
`before` is never sent.

### 2.4 The cell's editing state

One machine per cell, in `primitives/CellEdit.state.ts`, shaped as `docs/ui.md` asks of a web state file (it exports
`State`, `Message`, `Intent`, `initial` and `update`); `packages/catalog/web/src/Items/ItemEditor.state.ts` is the
model. SF-6 would allow a `Data.TaggedEnum` for state held only in memory; a schema union is chosen, as Items' editor
chose, because `TestSchema` then draws arbitrary states and messages for the property tests.

```ts
// primitives/CellEdit.state.ts
/** Why a value was not saved, in words, naming the column. */
export class EditProblem extends S.Opaque<EditProblem, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The column the problem is in" })),
    words: S.NonEmptyString.pipe(S.annotateKey({ description: "What is wrong and what to type instead" }))
  }).pipe($I.annotate("EditProblem", { description: "Why a value was not saved, naming the column" }))
) {}
export declare namespace EditProblem {
  export interface Encoded {
    readonly property: string
    readonly words: string
  }
}

/** Why the source refused, when it carries no row: a conflict is its own case and never one of these. */
export const Refusal = LiteralKit(["Invalid", "NotAllowed", "Unavailable", "Gone"]).pipe(
  $I.annotate("Refusal", { description: "Why the source did not save an edit, the conflict aside" })
)
export type Refusal = typeof Refusal.Type

/** How the person left the editor: Enter, Tab, Shift+Tab, or by focus leaving the editor. */
export const Leave = LiteralKit(["Stay", "Next", "Previous", "Away"]).pipe(
  $I.annotate("Leave", { description: "How the person left a cell's editor" })
)
export type Leave = typeof Leave.Type

/** What a draft read as: a value of the column, or the problem. */
export const DraftReading = S.TaggedUnion({
  Read: { value: EditValue.pipe(S.annotateKey({ description: "The value the draft reads as" })) },
  Unread: { problem: EditProblem.pipe(S.annotateKey({ description: "Why the draft is not a value" })) }
}).pipe($I.annotate("DraftReading", { description: "What a typed or picked draft read as" }))

/** What the source answered to a save, as the cell needs it; the stored row itself goes to the rows. */
export const SaveAnswer = S.TaggedUnion({
  Saved: { saved: Revision.pipe(S.annotateKey({ description: "The revision the save wrote" })) },
  Refused: {
    refusal: Refusal.pipe(S.annotateKey({ description: "Which refusal" })),
    problem: EditProblem.pipe(S.annotateKey({ description: "The source's words" }))
  },
  ChangedMeanwhile: {
    stored: EditValue.pipe(S.annotateKey({ description: "This cell's value as stored now" })),
    revision: Revision.pipe(S.annotateKey({ description: "The stored record's revision" }))
  }
}).pipe($I.annotate("SaveAnswer", { description: "The source's answer to one save" }))

export const State = S.TaggedUnion({
  Reading: {},
  Editing: {
    draft: S.String.pipe(S.annotateKey({ description: "What is in the box, as typed" })),
    problem: S.Option(EditProblem).pipe(S.annotateKey({ description: "Why the last confirm was refused" })),
    before: EditValue.pipe(S.annotateKey({ description: "The value the editor opened on" })),
    revision: Revision.pipe(S.annotateKey({ description: "The revision the editor opened on" }))
  },
  Saving: {
    draft: S.String.pipe(S.annotateKey({ description: "What was typed, kept for a refusal" })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit on its way" }))
  },
  Refused: {
    draft: S.String.pipe(S.annotateKey({ description: "What was typed, still in the box" })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit the source refused" })),
    refusal: Refusal.pipe(S.annotateKey({ description: "Which refusal" })),
    problem: EditProblem.pipe(S.annotateKey({ description: "The source's words" }))
  },
  Conflicted: {
    draft: S.String.pipe(S.annotateKey({ description: "What the person typed" })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit that met a newer save; its after is theirs" })),
    stored: EditValue.pipe(S.annotateKey({ description: "This cell's value as stored now" })),
    revision: Revision.pipe(S.annotateKey({ description: "The stored record's revision" }))
  }
}).pipe($I.annotate("CellEditState", { description: "One cell's editing: reading, editing, saving or refused" }))

export const Message = S.TaggedUnion({
  Opened: {
    before: EditValue.pipe(S.annotateKey({ description: "The cell's value as the editor opens" })),
    text: S.String.pipe(S.annotateKey({ description: "That value written in the box" })),
    revision: Revision.pipe(S.annotateKey({ description: "The row's revision as the editor opens" }))
  },
  Typed: { text: S.String.pipe(S.annotateKey({ description: "What the box holds now" })) },
  Confirmed: {
    reading: DraftReading.pipe(S.annotateKey({ description: "What the draft or the pick read as" })),
    leave: Leave.pipe(S.annotateKey({ description: "How the person left" }))
  },
  Abandoned: {},
  Answered: { answer: SaveAnswer.pipe(S.annotateKey({ description: "The source's answer" })) },
  KeptMine: {},
  TookStored: {}
}).pipe($I.annotate("CellEditMessage", { description: "What happened to one cell's editor" }))

export const Intent = S.TaggedUnion({
  Save: { edit: CellEdit.pipe(S.annotateKey({ description: "The edit to send" })) },
  Move: { leave: Leave.pipe(S.annotateKey({ description: "Where focus goes" })) },
  Log: { saved: SavedEdit.pipe(S.annotateKey({ description: "The edit the source stored" })) }
}).pipe($I.annotate("CellEditIntent", { description: "Work the atoms run after an editor's step" }))
// Each union's namespace names each case and its Encoded, as section 2.2 shows for EditValue and as
// ItemEditor.state.ts writes State's; written out in the build.

/** One step: the next state and the work it asks for. Pure. */
export declare const update: (
  cell: CellAt
) => (state: State, message: Message) => readonly [State, ReadonlyArray<Intent>]
```

`Refusal` holds four words, not five: a `Refused` state that says ChangedMeanwhile cannot be written, because a
conflict is the `Conflicted` state. The draft's `changed` list is gone: the machine cannot work out what else the
other person changed (it holds only its own cell), and the words do not need it (section 5).

The atoms read the draft before they send `Confirmed` (a reader is a function, not data), so `update` reads only
schemas. Every state by every message; a dash is "no change, no intent", and a letter is a note below:

| State | Opened | Typed | Confirmed | Abandoned | Answered | KeptMine | TookStored |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Reading | Editing (a) | - | - | - | - | - | - |
| Editing | - | Editing (b) | (c) | Reading | - | - | - |
| Saving | - | - | - | - | (d) | - | - |
| Refused | - | (e) | (f) | Reading | - | - | - |
| Conflicted | - | - | - | Reading | - | Saving + Save (g) | Reading |

(a) The message's before, text and revision; no problem. (b) The new draft; the problem cleared. (d) Saved: Reading
and `Log`; Refused: Refused; ChangedMeanwhile: Conflicted with the edit, the stored value and its revision. (e) For
Invalid and Unavailable: Editing on the edit's before and revision with the new draft; for NotAllowed and Gone, a
dash. (f) For Invalid and Unavailable: as Confirmed in Editing, at the edit's revision; for NotAllowed and Gone, a
dash: typing cannot fix them, and nothing offers a retry.

(c) Confirmed in Editing: `Unread` stays in Editing with the problem and no Move (Tab with a wrong value does not leave
the cell); `Read` equal to `before` goes to Reading with `Move(leave)`; any other `Read` goes to Saving with
`Save { cell, before, after, revision: Editing.revision }` and `Move(leave)`, in the same step. Move is never yielded
by Answered: Tab moves focus when the person presses it, not when the server replies.

(g) KeptMine (the person chose "Save 12") sends
`CellEdit { before: Conflicted.stored, after: Conflicted.edit.after, revision: Conflicted.revision }`: the value they
chose to replace is the `before`, so the undo of that save puts the other person's 10 back, not the 8 they opened
on.

Opened outside Reading does nothing: a second Enter on a cell that is saving neither reopens it nor loses its save.
`Away` (focus left the editor) is a `Confirmed` only in Editing; in every other state it is a dash, so a blur that
follows Escape (Escape then the box unmounts) arrives in Reading and does nothing. The DataGrid needs a `cancelling`
flag for exactly that (`packages/foundation/ui-system/ui/src/components/data-grid/data-grid-cell-variants.tsx:279` to
`:286`, "Escape blurs too"); here the state carries it.

Invariants, held by property tests over arbitrary states and message sequences drawn with `TestSchema`:

1. Escape never yields a `Save`, whatever messages follow it, until the next `Opened`.
2. No `Save` has an `after` equal (by `S.toEquivalence(EditValue)`) to its `before`.
3. Every `Save` carries its editor's opened revision, or, after KeptMine, the stored revision the conflict showed.
4. No message but KeptMine leaves Conflicted with a `Save`.
5. Answered never yields `Move`.
6. Saving changes only on Answered.

One more, over the machine and the held source together (step 7): a change by someone else to the same property
between Opened and Confirmed always ends in Conflicted and never in a write, unless the other person wrote the very
value typed, in which case the source answers the row and writes nothing (section 4.1).

### 2.5 This visit's saved edits, and the undo chain

```ts
/** This visit's saved edits, newest first; the revision this visit last wrote to each row; the rows with a save out. */
export class EditLog extends S.Opaque<EditLog, { readonly brand: unique symbol }>()(
  S.Struct({
    edits: S.Array(SavedEdit).pipe(
      S.annotateKey({ description: "This visit's saved edits, newest first" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    wrote: S.HashMap(RowKey, Revision).pipe(
      S.annotateKey({ description: "The revision this visit's last save or undo wrote, by row" }),
      S.withConstructorDefault(Effect.succeed(HashMap.empty()))
    ),
    out: S.HashSet(RowKey).pipe(
      S.annotateKey({ description: "The rows with a save or undo of this visit on its way" }),
      S.withConstructorDefault(Effect.succeed(HashSet.empty()))
    )
  }).pipe($I.annotate("EditLog", { description: "This visit's saved edits, for undo" }))
) {}
```

(`S.HashMap` at `node_modules/effect/src/Schema.ts:15856`, `S.HashSet` at `:15946`.) It lives in one atom per table,
kept while the page is open and gone on leaving it
(`decisions/2026-12-04-a-saved-edit-is-undone-while-the-record-is-unchanged.md`); never in the address or in browser
storage.

The decision says an undo "is a new save of the old value, and is refused in words if someone changed the record
since", and that "an undo never writes over a change the person has not seen". The easy reading, an undo sent at
the revision its edit wrote, refuses a person's own second undo:

```text
  row SHH-9574 at r1
  A       Qty 8 → 12     sent at r1   wrote r2   log [A]
  B       UoM BX → EA    sent at r2   wrote r3   log [B, A]
  undo B  EA → BX        sent at r3   wrote r4   log [A]
  undo A  12 → 8         sent at r2?  stored is r4: refused, though nobody else touched the row
```

The opposite easy reading, an undo sent at the newest revision this visit wrote, accepts what it must refuse. Both
reviewers found the same hole, from two directions:

```text
  A       Qty 8 → 12     sent at r1   wrote r2
  other   (someone)      wrote r3: Qty 10
  C       Cost 4 → 5     opened at r3, sent at r3, wrote r4
  undo C                 sent at r4   wrote r5
  undo A  12 → 8         sent at r5, stored is r5: accepted, and Qty 10 becomes 8 unseen
```

The second reviewer's case is the same with a conflict: B opened at r2, met ChangedMeanwhile, and "Save mine" was
sent at r3.

The rule that holds is a chain. An entry may be undone only while every write to its row since it was this visit's,
each sent at the revision the one before it wrote:

- When this visit sends a save or an undo to a row at a revision that is not `wrote[row]` (someone else wrote in
  between: a new editor opened on the newer row, or a conflict's "Save mine"), every earlier entry of that row leaves
  the log, and the line says once: "Your earlier edits to Brass Pallet Wrap can no longer be undone: someone changed
  it since."
- An undo takes the newest entry, sends `before` back at `wrote[row]`, and is refused before sending when the row as
  the table holds it is at a newer revision than `wrote[row]`; the source refuses it too when its stored revision
  differs. A refused undo takes every entry of its row out of the log: that record will not be unchanged again.
- No undo is sent while any save or undo of this visit is out (`out` is not empty): "Wait: Brass Pallet Wrap is
  still saving." Without it, an undo of A while C is out on the same row writes after C lands, and the 15 just typed
  is gone without a word; and a click on the line's Undo while a cell is open first blurs the editor, which starts a
  save the undo would race.
- An entry whose `before` is `NotOwn` cannot be undone; its line says so at the save (question 18).
- An undo is not added to the list (there is no redo); it removes its entry.

Under this rule "undo at `wrote[row]`" is sound: an entry is still in the log only if the chain from its `saved` to
`wrote[row]` is this visit's own. Property tests over arbitrary sequences of this visit's edits, undos, conflicts
settled by "Save mine" and other people's writes to a few held rows: with no other writer, undoing every edit
restores every row exactly; with any other write to a row, no undo afterwards writes a value over it. Example tests:
A, B, undo B, undo A is accepted; A, other, C, undo C, undo A finds nothing to undo for A; A, other, B in conflict,
"Save mine", undo B, undo A finds nothing for A.

### 2.6 The refusals

Five refusals, made and read only in memory: a source decodes its own wire refusal (Items' `EditRejection`, a
schema, `packages/catalog/contract/src/Catalog.contract.ts:459`) into them. One carries the stored row, and a schema
class cannot be generic in the row, so the five are one `Data.TaggedEnum` generic in the row, the form SF-6 allows
for "an action's outcome" made and read only in memory:

```ts
// table/TableWrite.ts
import * as Data from "effect/Data"

/** Why a source did not save an edit. Nothing was written. */
export type SaveRefused<Row> = Data.TaggedEnum<{
  /** The source's own check refused the value: the column and the words. */
  Invalid: { readonly problem: EditProblem }
  /** Someone saved the record after the edit's revision, to another value: the record as it is now. */
  ChangedMeanwhile: { readonly stored: Row; readonly revision: Revision }
  /** The person may not change this record now. */
  NotAllowed: { readonly problem: EditProblem }
  /** The source did not answer. */
  Unavailable: { readonly problem: EditProblem }
  /** The record is not there any more (question 14). */
  Gone: { readonly row: RowKey }
}>
interface SaveRefusedDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: SaveRefused<this["A"]>
}
export const SaveRefused = Data.taggedEnum<SaveRefusedDefinition>()
```

(`Data.TaggedEnum.WithGenerics` at `node_modules/effect/src/Data.ts:223`, `Data.taggedEnum` at `:641`.) The other
form, a schema class per table declared beside its write service as `ItemsMetadataRefused` is beside `ItemsSource`
(`source/ItemsSource.service.ts:25`), is encodable but costs one class per table and a second type parameter on the
contract, for a value nothing stores or sends. The draft asked this as a question; it changes nothing a person sees,
so it is decided here under SF-6.

The four refusals besides Gone came from the task that started this report; no file of the packet names them. Gone
is mine: Items answers 404 `ItemNotFound` when an item was taken back with its import (`Catalog.contract.ts:409`),
and none of the four says that.

## 3. Which data types edit, and how a draft is read

### 3.1 The policy

The port says per data type which filters, metrics, groupings and orders apply, as tables keyed by tag
(`core/Ordering/Ordering.policy.ts:38`, `orderable`; `allowedMetrics`, `allowedGroupings`). Which types edit is one
more such table, in the same shape, PROVISIONAL in one place until question 8 is answered:

```ts
// table/Edit.policy.ts
export const EditorKind = LiteralKit(["Choice", "Whole", "Fraction", "Exact", "Text", "Day", "Words", "None"]).pipe(
  $I.annotate("EditorKind", { description: "Which editor a data type's value is changed with" })
)
export type EditorKind = typeof EditorKind.Type
export declare namespace EditorKind {
  export type Encoded = EditorKind
}

// PROVISIONAL (question 8): the types the Items table edits. Under "eleven", Byte, Short and Long are Whole,
// Float and Double Fraction, Array Words.
export const editorKind = {
  Boolean: "Choice",
  Byte: "None",
  Short: "None",
  Integer: "Whole",
  Long: "None",
  Float: "None",
  Double: "None",
  Decimal: "Exact",
  String: "Text",
  Date: "Day",
  Timestamp: "None",
  Array: "None",
  Struct: "None"
} as const satisfies { readonly [K in PropertyTypeKind]: EditorKind }
```

One rule reads the property, not the tag: `editorOf(definition): EditorKind` gives `Choice` for a `String` whose
definition lists `options` (a literal union: Category, UoM; `core/Property/Property.model.ts:348`). The matrix test
(`table/Edit.matrix.test.ts`) follows `table/Totals.matrix.test.ts`: thirteen rows, the first test that the rows are
exactly the policy's keys, then for each kind but `None` that writing a value of that type into the box and reading
it back gives the same value.

### 3.2 How a draft becomes a value: three levels, the most specific winning

`explorations/data-table/decisions/2026-12-04-three-levels-of-match.md` answers "three levels, the most specific
winning": the data type is the floor, then the named value type, then the property. A draft is read the same way,
and nothing is stacked. Each level gives one codec from the box's text to the value, built with `@inventory/form`'s
`fieldCodec(to)({ read, show })` (`packages/foundation/ui-system/form/src/Form.rules.ts:250`): `read` turns the text
into the value or refuses with a sentence, `show` writes the value as the box shows it, and the codec's round trip,
`read(show(v)) = v`, is the property test. One new import for the experiment (`rg "@inventory/form"` finds none).

- The floor, the data type. `operandOf` (`table/QueryEdit.rules.ts:1116`) already reads what a person types into a
  filter's box by the column's data type, through the port's `operandCodec` (`core/Property/Property.behavior.ts:190`):
  a decimal, a long and a day stay text, so "4.50" keeps its digits; "21.5" on a whole number fails. The floor's codec
  is that reading, then the case's own codec (`DecimalText` for a decimal), with `operandOf`'s refusal said in the
  floor's words: "<Column> is not a whole number. Write it as digits, for example 120." One difference: `operandOf`
  trims what is typed (`:1124`), which is right for an operand; for a stored text it is question 17.
- The named value type. A kit entry may give its own codec: Unit cost's reads with `readUnitCost` and says
  `costUnread`. Today a value type keeps only its decimals (`table/ValueType.ts:56`); it gains `reading`, optional.
- The property. A table may name a codec for one column. The Items table names one for each column it edits, built
  over the import's own readers, which the experiment may import (`readCount`, `readUnitCost`, `readDate` in
  `packages/catalog/domain/src/Review/CellReading.rules.ts:144`, `:109`, `:176`), with the sentences Items' form says
  today (`packages/catalog/web/src/Items/ItemEdit.form.ts:65` to `:95`). That form's own codecs (`NameField` at
  `:98`, `CostField` at `:122`, `QuantityField` at `:128`, held in the exported `ItemBoxes`, `:152`) cannot be
  imported: the package's `exports` have no `./*.form` entry (`packages/catalog/web/package.json:9` to `:21`), and the
  brief keeps the Items page untouched before the second goal (`explorations/data-table/BRIEF.md:182`). The Items
  goal names them directly.

The rule that binds Items' editor binds here: "a box is read as the import reads a file's cell, so an edit cannot
store what a file could not" (`ItemEdit.form.ts:5` to `:6`). It is why the property level matters and why the draft's
own regexes and its stacked "type, then value type, then field schema" pipeline are gone: they read -5 as a whole
number and then refused it as "cannot be below 0", where Items says `quantityUnread`, because `readCount` reads plain
digits only (`/^\d{1,12}$/`, `CellReading.rules.ts:116`). The draft's `Metadata.admits` is gone with them: it checked
the row's schema against the table's value, which for First received is a `Day` where the row holds an instant
(`table/Metadata.ts:85` to `:96`), so it would have refused every day.

The source still checks the whole row (section 4.1); the browser's reading only says it first, in Items' words.

Blank: an empty box on a column that may be empty reads `Blank`; on one that may not, it is refused (Qty on hand:
`quantityEmpty`, "Quantity on hand is empty. Write it as digits, for example 120, or 0 when there is none."). What
reads as blank is `decisions/2026-12-04-a-blank-is-missing-empty-text-or-an-empty-list.md`'s; the editor writes none
for it, never an empty text.

| Typed | Column | Level | Words |
| --- | --- | --- | --- |
| 21.5 | Qty on hand | property | Quantity on hand is not a whole number. Write it as digits, for example 120. |
| -5 | Qty on hand | property | the same: `readCount` reads no minus |
| 1,000 | Qty on hand | property | the same (question 16) |
| 12.12345 | Unit cost | property | `costUnread`: Unit cost is not an amount in dollars with up to 4 decimals. ... |
| 03/04/2026 | First received | property | First received is not a date. Write it as year, month and day: 2026-03-04. |
| (empty) | Name | property | Name is empty. Every item needs a name. |
| 121 characters | Name | property | Name is longer than 120 characters. Shorten it. |
| 4.5x | a Decimal column, no codec | floor | <Column> is not a number. Write it as digits, for example 12.50. |

### 3.3 The editors

The house already has one in-cell editor per kind: the DataGrid's `ShortTextCell` (`data-grid-cell-variants.tsx:111`),
`NumberCell` (`:244`), `SelectCell` (`:477`), `MultiSelectCell` (`:545`) and `DateCell` (`:755`), with a
`CellEditorPopover` and its outside-click dismissal (`getCellEditorDismiss`, `:1552`). CLAUDE.md says building a
second one "is a decision for Benjamin, with the reason the first does not fit", so question 5 asks. The design
holds under its recommended answer: carry them, as today's data-table compositions were carried
(`explorations/data-table/decisions/2026-12-04-todays-components-our-engine.md`), with what does not fit replaced:

- TanStack's `cell` (`cell.setValue`, `cell.table.stopEditing`) becomes the resolved column and the cell's atom.
- `NumberCell` reads with `Number(value)` (`:271`), which would read money through a float; the column's codec
  replaces it. Its `<input type="number">` (`:317`) is a raw input, which `bun run check` refuses in our code, and a
  number input drops "1,000" before any reader sees it; it becomes `InputGroupInput` with `inputMode`, so a wrong
  value is refused in words.
- `BooleanCell` (`:403`) is not carried: a click or Space toggles it in place (`:418`, `:426`), which the start
  decision rules out ("A single click and the arrow keys only move focus"). A yes or no is a `Choice` list offering
  the words its table declares (`decisions/2026-12-04-a-yes-no-column-offers-the-words-its-table-declares.md`).
- `MultiSelectCell` writes on every tick (`commitValues`, `:569`), one save per tick; under question 8's recommended
  answer no list column edits, so it is not carried yet.

Under the other answer (a second set from `Input`, `InputGroup`, the `Select` parts and `Calendar`), the parts are the
same as the experiment's filter inputs and only the dismissal and the blur handling are written again.

## 4. The contracts

### 4.1 The write side of the table's source

The read side is an interface whose implementation is provided under a service per table
(`table/TableSource.ts:41`; `ItemsSource extends Context.Service<ItemsSource, TableSource<ItemRow>>()`,
`source/ItemsSource.service.ts:22`). The write side has the same shape, a second service, never a further method on
the read side:

```ts
// table/TableWrite.ts
export interface TableWrite<Row> {
  /** The revision a row is at: what an editor opens on. */
  readonly revisionOf: (row: Row) => Revision
  /**
   * Saves one edit: the stored row at its new revision, or why not, writing nothing. At an older revision, an edit
   * whose after equals the stored value answers the stored row and writes nothing; any other is ChangedMeanwhile.
   */
  readonly save: (edit: CellEdit) => Effect.Effect<Row, SaveRefused<Row>>
}

// source/ItemsWrite.service.ts
export class ItemsWrite extends Context.Service<ItemsWrite, TableWrite<ItemRow>>()($I.id("ItemsWrite")) {}
```

The older-revision rule is Items' own: its edit endpoint is "Safe to send twice: the same edit again (a double
click, a retry) writes nothing and answers the item. An edit made on an older revision that says something else is
refused with 409" (`Catalog.contract.ts:515`). The table relies on it: when a save comes back Unavailable and the
person presses Enter again, the first request may have been written with its answer lost; the retry is at the
opened revision, and it must succeed rather than show the person their own value as someone else's.

The screen reads the service with `Effect.serviceOption(ItemsWrite)` (`node_modules/effect/src/Effect.ts:13375`):
`None` is a table that reads, and nothing in the types lets it call `save`. Holds under question 1's recommended
answer (the editor role decides, as Items decides today): the service is provided for an editor only. In the
experiment a harness switch, Editor or Viewer, stands for the role.

What `save` refuses, and what the cell does:

| Refusal | When | The cell |
| --- | --- | --- |
| Invalid | the source's own check refuses the value | Refused; typing fixes it, Enter sends again |
| ChangedMeanwhile | the stored revision is not the edit's, and the value differs | Conflicted (section 5) |
| NotAllowed | the person may not change this record now | Refused; no retry; the table stops offering edits |
| Unavailable | the source did not answer | Refused; Enter sends again, at the same revision |
| Gone | the record is not there any more | Refused; the row leaves when focus does |

### 4.2 The held rows and their one writer

Today the rows reach the table through the decided scratch query
(`explorations/data-table/decisions/2026-12-04-a-scratch-items-query-over-storeditem.md`): `sampleRows` collects
`ScratchItemsApi`'s pages (`DataTable.atoms.ts:44` to `:50`), `itemRows` derives Active and Discontinued once
(`:56` to `:61`), and `heldSource` builds `TableSource.held` over that fixed array (`:81` to `:91`;
`table/TableSource.ts:61` takes a `ReadonlyArray`). The query's handler reads `SampleItems`, a service holding the
samples' items as a plain record (`source/SampleItems.service.ts`, `source/ScratchItems.layer.ts:12` to `:29`). A
save has to land somewhere every one of those reads, and the draft's "the rows' atom reads a SubscriptionRef"
quietly made a second store beside the query, or replaced it. Question 3 asks; the design holds under its
recommended answer: the store the query already reads becomes the one store, and the write service is its only
writer.

```ts
// source/HeldItems.service.ts
/** The samples' items for the visit, by sample and in file order: what the query reads and the write changes. */
export class HeldItems extends Context.Service<
  HeldItems,
  SubscriptionRef.SubscriptionRef<Readonly<Record<ItemSample, ReadonlyArray<StoredItem>>>>
>()($I.id("HeldItems")) {}

export const heldItemsLayer = Layer.effect(HeldItems, Effect.flatMap(SampleItems, SubscriptionRef.make))
```

Three changes follow, each named so none is hidden:

1. The query's handler reads `SubscriptionRef.get(store)` for each page instead of the fixed record; the query, its
   rows and its paging stay as decided. `scratchItemsLayer` provides `HeldItems` beside the API
   (`Layer.provideMerge`, `node_modules/effect/src/Layer.ts:2510`), so the write service and the query share one
   store for the page's life.
2. `sampleRows` reads the query again on each change: a `runtime.atom` over a stream
   (`node_modules/effect/src/reactivity/Atom.ts:754` to `:771` takes a function returning a `Stream`),
   `Stream.unwrap(Effect.map(HeldItems, SubscriptionRef.changes)).pipe(Stream.mapEffect(...collect the pages...))`
   (`SubscriptionRef.changes` at `node_modules/effect/src/SubscriptionRef.ts:166` starts with the current value,
   `make` publishing it at `:116` to `:123`; `Stream.unwrap` at `node_modules/effect/src/Stream.ts:1769`,
   `Stream.mapEffect` at `:2215`). The atom is read-only. The draft's `Atom.subscriptionRef`
   (`node_modules/effect/src/reactivity/Atom.ts:1079`) "creates a writable atom ... writing atom updates back to the
   ref", so any `set` on it would have written the rows with no revision and no check: a second writer.
3. `itemRows` works out the derived values again after each change, and `heldSource` builds `TableSource.held` over
   the new array; the facets, the counts and the totals follow, as they already follow a new sample.

`save` is one `SubscriptionRef.modifyEffect` (`node_modules/effect/src/SubscriptionRef.ts:871`): it finds the item
(else Gone); writes the edit's `after` back to what the row holds (`ValueType.write` for a value type that reads);
compares revisions, answering the stored row with no write when the value already equals `after` and ChangedMeanwhile
otherwise; checks the candidate item whole with `S.decodeUnknownEffect(S.toType(StoredItem))`
(`node_modules/effect/src/Schema.ts:1535`, `:2598`), so `Count`'s own check refuses -5 whatever the browser said,
as Invalid naming the field; and stores it at `revision + 1`. A failed effect writes nothing (read, not run). The
store's only other writer is the harness's `meddle`: "Save as someone else" (one value, at the stored revision) and
"Remove", so a conflict, a refused undo and Gone can each be seen.

The row-level check of the draft (`RowRule`, `RowFinding.Breaks`) is left out: no edit in the experiment can reach
Items' one rule over two fields ("A discontinued item cannot be active"), because Active and Discontinued are derived
and do not edit, and the form package already has that rule's shape (`across`, `Form.rules.ts:240`; `itemAcross`,
`ItemEdit.form.ts:254`) for when they do. The one row-level thing this slice needs is UoM's notice (question 6), an
override of the Items table's UoM column, `notice: (row, after) => O.Option<string>`, as only an override reads the
row (`explorations/data-table/decisions/2026-12-04-only-an-override-reads-the-row.md`).

### 4.3 The keys

The plan reads a key into a `GridKey`, turns it into a `GridIntent` (`Focus`, `Open`, `Close`, `Resize`, `Reset`,
`Pass`), and "Pass leaves the key to the browser"; "Enter and Space are never taken by the grid" (from the plan).
Editing adds three intents, `Edit { cell }`, `Undo` and `Explain { column }`, and one key (`Undo`: Ctrl+Z or Cmd+Z
with no other modifier). `Explain` replaces `Pass` in one row of the plan's `gridIntent` and nowhere else.

While reading (focus on a cell, no editor open):

| Key | Body cell, column edits | Body cell, column does not edit | Anywhere else in the grid |
| --- | --- | --- | --- |
| Enter, F2 | `Edit`: the editor opens, value selected | editor: `Explain`; viewer: `Pass` | as the plan |
| double-click | `Edit` | editor: `Explain`; viewer: nothing | nothing new |
| Ctrl+Z, Cmd+Z | `Undo` the newest of this visit's edits | the same | the same |
| Escape, arrows, Home, End, Page keys | as the plan | as the plan | as the plan |
| "/", Ctrl+K, Ctrl+Shift+S, Ctrl+Shift+F | untouched | untouched | untouched |
| Delete, Backspace | nothing: a cell is not cleared by a key | nothing | the menus' own |

A viewer's Enter stays `Pass` and nothing is said: holds under question 12's recommended answer. An editor on a
row with a save out: `Edit` opens the editor once that save answers Saved, on the new revision, and not at all if it
is refused or meets a conflict (question 4).

While editing, by kind (holds under question 10's recommended answer: Tab saves and moves focus, editor closed):

| Key | Text, Whole, Exact, Day typed in its box | Choice (its list open) | Day's calendar (open) |
| --- | --- | --- | --- |
| Enter | reads and saves; focus on the cell (question 9) | picks the highlighted item, saves | picks the day, saves |
| Tab | reads, saves, focus to the cell on the right (question 11) | no pick, no save; focus right | as the box's |
| Shift+Tab | the same toward the left | the same toward the left | as the box's Shift+Tab |
| Escape | abandons; focus on the cell | closes the list and abandons | closes the calendar, back to the box |
| a click outside the editor | reads and saves (`Away`) | nothing picked: nothing to save | as the box's |
| arrows, Home, End, Ctrl+Z | the box's own (caret, text undo) | move in the list | move among days |
| typing | the box's own | filters the list | nothing |

A pick from a list or a calendar saves at once. That is not a free choice: the house-style decision takes Signalt's
interactions ("What Signalt does is taken",
`explorations/data-table/decisions/2026-12-04-house-style-signalts-interactions.md`), and Signalt's are "Enter or
blur commits text, Escape cancels, and Tab commits and moves right. A picker commits on selection and dismisses on
close" (`explorations/data-table/research/03-the-signalt-table.md:131`). Today's DataGrid does the same: a blur saves
(`NumberCell`, `data-grid-cell-variants.tsx:279` to `:286`), a pick saves and closes (`SelectCell`'s
`onValueChange`, `:484`; `DateCell`'s `onDateSelect`). The confirm decision says "Enter or Tab saves" and rejected
saving a row "when the person leaves it" because it "makes the moment of saving less plain"; a cell's blur is not a
row's leaving, so I read the two as agreeing. The draft's question on a click elsewhere is dropped for that reason.

`Away` counts only when focus leaves every element marked `[data-cell-editor]`: the box, and the editor's portaled
parts (the list, the calendar, the refusal and conflict popovers), each marked with the cell. The blur handler tests
the event's `relatedTarget` against them, so opening the list or the calendar, or pressing a conflict's button, is
not a leave. A pick in the calendar is a `Confirmed` carrying the picked day, never the half-typed box.

Each kind has a test that a key sequence ending in a `Save` exists and needs no mouse (Text: type, Enter; Choice:
Down, Enter; Day: type, Enter; and through the calendar, its button, arrows, Enter). Whether Tab with a list open
leaves the list as the table says, and the calendar's Escape, are the popover's own behaviour, not read here; step 9
sees them.

Three collisions found by reading:

- The grid's own handler needs no new test: the plan's critique already narrows it to "the focus target of a known
  cell or the handle inside it; otherwise it passes" (from the plan). An editor is neither, so Ctrl+Z inside a box is
  the box's text undo, never `Undo`.
- The menus' shortcuts skip a box through `getIsEditableTarget` (`primitives/MenuKeys.rules.ts:21`), which counts
  inputs, text areas, selects and editable content only (`:24` to `:28`). A list's items and a calendar's days are
  buttons, so Ctrl+Shift+S and Ctrl+Shift+F would open the menus from inside an editor. `getIsEditableTarget` also
  counts any target inside `[data-cell-editor]`. Tested.
- The search's keys are the shared ui package's: `typingIn` (`packages/foundation/ui-system/ui/src/TableSearch.
  runtime.ts:57`) holds "/" back only in an input, a text area or a select, and Ctrl+K takes the caret from any
  target (`:206` to `:208`). So Ctrl+K from any editor, and "/" from a list or the calendar, move focus to the search:
  a leave, which saves as a click on the search box would. The experiment does not change the shared package; this
  is listed as a difference in its NOTE.

### 4.4 The rules, as functions

```text
editorOf      (definition)                       -> EditorKind
readingOf     (column)                           -> S.Codec<EditValue, string>   the most specific of three levels
update        (cell)(state, message)             -> [State, Intent[]]            section 2.4
afterSent     (log, edit, answer)                -> [EditLog, Option<words>]      the chain rule; Log on Saved
undoOf        (log, rows)                        -> Result<CellEdit, UndoRefused> newest entry, at wrote[row]
editKeyOf     (event, target)                    -> Option<GridKey>               the plan's gridKeyOf, plus Undo
editIntent    (outline, focus, key, access)      -> GridIntent                    the plan's gridIntent, plus Edit,
                                                                                   Undo and Explain
holdInPlace   (rows, held)                       -> rows                          section 7
```

`UndoRefused` is `S.TaggedUnion({ Nothing: {}, StillSaving: { row }, ChangedSince: { row }, NotOwn: { edit } })`,
each said through the words table.

The draft credited a queue of saves to Items' editor. Items does not queue: `savesOut` counts the saves on their way
so that the row "would offer Edit on the revision the first save is about to move" no more
(`packages/catalog/web/src/Items/ItemEditor.atoms.ts:107` to `:117`), and the Edit button is disabled and reads
"Saving" while one is out (`ItemEditor.component.tsx:173` to `:199`); `newerOf` picks the newer of the opened base
and the last answer as the next editor's base (`ItemEditor.rules.ts:41`). This design does the same: while a row
has a save out, none of its cells opens until the save answers (question 4). There is no queue, and no rule picks
a revision at send time.

### 4.5 Items' save, field by field

| The contract | Items today | Fits? |
| --- | --- | --- |
| `CellEdit.row` | `params.id`, an `ItemId` (`Catalog.contract.ts:502` to `:505`) | yes |
| `CellEdit.property` | a field of `ItemEdit` (`Item.read.ts:32`) | the eight columns map one to one |
| `CellEdit.after` | that field's value inside a whole `ItemEdit` | no: Items sets every field at once |
| `CellEdit.before` | not sent; passed to `save` and kept in the log | not needed by Items |
| `CellEdit.revision` | `ItemEdit.revision` | yes |
| `save` succeeds | 200, the `StoredItem` at its new revision | yes; the table derives its row from it |
| older revision, same value | answers the item, writes nothing ("Safe to send twice") | yes: the held source too |
| `Invalid` | 400 from `ItemEdit`'s schema, naming the field | yes |
| `ChangedMeanwhile` | 409 `ItemChanged { item }` (`Catalog.contract.ts:435`) | yes |
| `NotAllowed` | 403 `Forbidden`; `NotSentElsewhere` when the member switched | yes, both |
| `Unavailable` | the request failed | yes |
| `Gone` | 404 `ItemNotFound` (`:409`) | only with the fifth case |

What does not fit, and what the Items goal does about each:

- The whole record. An `ItemEdit` is every value but the SKU, tags, dimensions and vendors (`Item.read.ts:25` to
  `:31`). The Items write builds it from the row as the table holds it, with the one field replaced, at the edit's
  revision. If someone changed another field meanwhile, the record says something else than what is stored and the
  server refuses it: the same conflict a one-field write would meet.
- Active and Discontinued. One stored field, `stocking`, from which the table derives two columns. Neither edits in
  this slice.

## 5. What the person sees

Every word is set once, in a `...Words` table in a `.data.ts` file (`primitives/EditWords.data.ts`), and every
sentence built from parts is a `...Sentence` rule in a `.rules.ts` file, as `docs/ui.md` asks. Colour is the
theme's tokens only.

- At rest. With nothing edited, the table is today's: no new line, no new mark, no new height. The status line under
  the toolbar is not drawn, and takes no height, until this visit's first save, undo or explanation.
- Starting. Row 12, Qty on hand reads "3,911 BX". Enter: the cell becomes a box holding "3911", selected, with "BX"
  in an addon at its end. Unit cost opens "26.99" with "$" at its start; a day opens "2024-06-19" with a calendar
  button; Category opens its list with the current one marked, in its owner's words. The column's chosen format does
  not reach the box: a day shown as "Tue, Apr 14, 2026" still opens as "2026-04-14".
- A wrong value. Typed "21.5", Enter: the box stays open with `aria-invalid`, and a small non-modal popover tied to
  it by `aria-describedby`, in `text-destructive`, says "Quantity on hand is not a whole number. Write it as digits,
  for example 120." Typing again clears it.
- Saving. The cell shows the value being saved as its cell draws it ("12 BX"), muted, with a `Spinner`,
  `aria-busy`. Focus is free.
- Saved. The cell shows the stored value; the status line says "Brass Pallet Wrap · Qty on hand: 8 to 12 · Undo",
  Undo a ghost button (question 15).
- Refused. Invalid and Unavailable keep the box open with the draft and the words; NotAllowed says "You can no
  longer change items." and the table stops offering edits; Gone says "This item is not there any more." and the row
  leaves when focus does.
- The conflict. Nothing is written; the row shows what is stored; the cell keeps the person's value, and its popover
  says "Someone saved this item meanwhile: Qty on hand is now 10." or, when this cell's value is unchanged, "Someone
  saved this item meanwhile; Qty on hand is still 8." Two outline buttons: "Take 10" and "Save 12". The decision's
  words are that the person chooses "to keep theirs or take the stored value"; "keep" is theirs, so the stored value
  is taken. Neither button is filled: which value is right has no default, and the import's rules say a question with
  two readings is never preselected. Escape takes the stored value, as Escape always abandons. "Save 12" saves at the
  stored revision and can meet a conflict again.
- Only the focused cell draws a refusal's or a conflict's popover. A refusal or conflict on a cell the person has
  left is listed in the status line, "Qty on hand of Brass Pallet Wrap was not saved: someone saved it meanwhile ·
  Show", and Show scrolls to it and focuses it. Several never stack over the table.
- Undo. Ctrl+Z or the line's Undo: "Brass Pallet Wrap · Qty on hand: 12 back to 8". Refused: "Not undone: someone
  changed Brass Pallet Wrap since." While a save is out: "Wait: Brass Pallet Wrap is still saving." From a value that
  was not its column's: the save's line reads "Brass Pallet Wrap · Qty on hand: set to 21 · The old value was not a
  whole number, so this cannot be undone." Nothing left: "Nothing to undo."
- A viewer. Nothing on screen suggests editing, and Enter does what it does today.
- An editor on a column that does not edit. Enter says why in the status line. "SKU is the item's identity: it does
  not change here." "Tags change only by an import." "Active is worked out from the item's stocking: change it in the
  item's form." These are new words, drawn from `ItemEdit`'s doc comment (`Item.read.ts:25` to `:28`); no screen says
  them today. The floor: "Added cannot be changed here."
- Surfaces. No filled button is added. The status line is a polite live region (`role="status"`).

## 6. Phones: the cards

Nothing edits in a card in this slice (question 19). The decided ways to start (Enter, F2, a double-click) are a
keyboard's and a mouse's, and the decision rejected the one gesture a phone has, a single tap, because it "would
open editors whenever a person selects text or clicks to focus a row". The cards
(`primitives/DataTableCards.component.tsx`) draw the saved values, and the status line's Undo works there. On Items
today a phone edits through the card's Edit button, which opens the form editor
(`packages/catalog/web/src/Items/ItemsPage.screen.tsx:258`); that stays (section 9).

## 7. Under a filter, a sort, groups, totals and the long list

Every count and total is read from what is stored, the moment a save answers: the count line, each facet's count,
the coverage line, each group's count and subtotals, the totals row. They all follow the rows read again from the
store (section 4.2). While a save is out they read the value before it, and the cell says it is saving.

What moves is the row. An edit can take its row out of the filter or the search, move it in the sort, or into
another group. Recommended (question 7): the row holds its place while focus is in it, with one muted line under it,
"No longer in this filter: it goes when you move on." (or "Now in components: it moves when you move on."), and takes
its stored place when focus leaves the row. One rule, `holdInPlace(rows, held)`, inserts the held row at its old
index; its property test: the held row appears exactly once, and the other rows are the query's, in its order.

Totals after a UoM edit may turn to "Mixed units"
(`decisions/2026-12-04-every-value-calculation-reads-mixed-units.md`); that is the totals telling the truth, and the
UoM editor's notice said so first.

The long list. A cell's editing state is an atom keyed by table, row and property, not the cell component's, so a
row the window drops while its save is out keeps its save, and the answer lands in the atom, the store and the list.
The plan's row window keeps the focused line drawn; it keeps every line with an open editor, a refusal or a conflict
too.

## 8. The steps

Each step is small, leaves the scratch suite green and the Derived tab reading as today's with nothing edited (the
handling build's bar), and is one commit. Slice 5's keyboard steps come first; this slice starts after them.

Steps 1 to 11 are built (the experiment's NOTE.md, "Editing a value in its cell", says how and where they differ).

1. The schemas: `table/Edit.ts` (`ColumnAccess`, `EditValue`, `RowKey`, `Revision`, `CellAt`, `CellEdit`,
   `SavedEdit`, `EditLog`, `EditProblem`), `table/TableWrite.ts` (`SaveRefused`, `TableWrite`), and `DecimalText`
   exported from `core/Value/Value.model.ts`. Tests: each generates only valid values and round-trips; a `SavedEdit`
   is a `CellEdit` is a `CellAt`; `EditValue.Decimal` refuses a JSON number.
2. The policy: `table/Edit.policy.ts` (`EditorKind`, `editorKind`, `editorOf`) with `table/Edit.matrix.test.ts`.
3. The readings: `table/EditReading.rules.ts` (`readingOf`), the floor over `operandOf`, `ValueType` gains `write`
   and an optional `reading`; the Items table's codecs over `readCount`, `readUnitCost` and `readDate` with Items'
   sentences. Tests: `read(show(v)) = v` for arbitrary values of each kind; "1.005" reads 1.005 exactly; the table in
   section 3.2, row by row, with Items' words.
4. The definition: `edit` on `Override`, `access` in the resolved column, the two `TableProblem`s; the Items table
   marks its eight columns (question 2). Tests: the Items and Every type tables have no problems; `edit` on a derived
   column is refused, naming it.
5. The store and the write: `source/HeldItems.service.ts`, the query's handler over it, `source/HeldItems.write.ts`
   (`save`, `meddle`), `source/ItemsWrite.service.ts`, and section 4.2's three changes to `DataTable.atoms.ts`.
   Tests: a save answers the row at revision + 1; at an older revision with another value, ChangedMeanwhile with the
   stored row and the store unchanged; at an older revision with the stored value, the stored row and nothing
   written; a removed row is Gone; -5 sent past the browser is Invalid naming Qty on hand; property: over any sequence
   of saves and meddles, each write raises the revision by exactly one and no write happens at an older revision.
6. The machine: `primitives/CellEdit.state.ts`, the transition table as example tests, section 2.4's six invariants
   as property tests.
7. The log and undo: `table/EditLog.rules.ts` (`afterSent`, `undoOf`), section 2.5's property tests and three example
   tests, and the meddle-between-Opened-and-Confirmed property over the machine and the held source.
8. The keys: `editKeyOf`, `editIntent` beside the plan's rules, `getIsEditableTarget` counting `[data-cell-editor]`.
   Tests: "/", Ctrl+K, Ctrl+Shift+S and F, Backspace and Delete never reach `Edit` or `Undo`; the menus' shortcuts do
   nothing from inside an editor; each kind's keyboard-only sequence ends in a `Save`.
9. The editors and the screen: the editors (question 5), `primitives/CellEdit.atoms.ts` (keyed atoms, the log, the
   status line, the open-after-save), the harness's Editor and Viewer switch, "Save as someone else" and "Remove".
   Seen in the headless browser at 1440 by 900 and 390 by 844, light and dark, each said in words: with nothing
   edited the Derived tab reads as before this slice; row 12, Enter on Qty on hand, typed 12, Enter, read "12 BX" and
   the line; typed 21.5, read the sentence; Category, Down, Enter, read the new category and the line; Ctrl+Z twice on
   one row; Viewer, Enter, nothing new on screen. The conflict, a refused undo and Gone are reported as "seen on a
   row edited by hand (Save as someone else)" or "(Remove)", since they are reached by changing a stored row through
   the harness.
10. Held in place: `table/HoldInPlace.rules.ts` with its property test, then on screen under a filter, a sort and a
    grouping.
11. The note: NOTE.md's section for the slice, its PROVISIONAL rules (the policy rows of question 8 and every
    recommended answer not yet given) in "Still provisional", the search-key difference of section 4.3, and the
    parity checklist's rows for editing.

## 9. What waits for the Items goal

- The real save path: an `ItemsWrite` over `catalogApi`'s `items.edit`, building the whole `ItemEdit` from the row,
  decoding `EditRejection` into `SaveRefused`, and keeping Items' optimistic write's invalidations of the import, the
  filters' values and the activity (`ItemEditor.atoms.ts:206`).
- Items' own field codecs (`ItemBoxes`, `ItemEdit.form.ts:152`), exported from its package, in place of the
  experiment's copies of their readers and sentences.
- Who may edit, from the session: `hasRole(actor.role, "editor")`, as `ItemsPage.screen.tsx:61` decides who may
  import and edit today; the service is provided only then (question 1).
- Items keeps its row's edit icon column (`ItemCellEdit`, `packages/catalog/web/src/Items/ItemCell.component.tsx:49`)
  and its form on every width until description and stocking edit in cells: the form also changes the description,
  which is no column, and the stocking, from which the table derives two columns that do not edit. Removing it would
  lose those edits (question 13).
- Active and Discontinued as fields of the view's row, editing `stocking`, with Items' rule over the two as a
  refusal (`across`).
- The activity record of an edit: the server's.
- What an edit does to an import: "A changed item can no longer be taken back with its import"
  (`Catalog.contract.ts:515`). One keystroke in a cell now has that effect, and an undo back to the old value does
  not give it back (the revision moved). Whether the first edit of an item that can still be taken back says so is a
  question for that goal.

## 10. Questions for Benjamin

Since answered, on 2026-12-04, each as the recommended option, in the root's `decisions/` unless a path is given;
the questions are kept below as they were put. Who edits (`the-editor-role-edits-a-cell`); which Items columns
(`eight-items-columns-edit-in-a-cell`); the held rows
([one store](../decisions/2026-12-04-one-store-written-only-by-the-write-service.md)); a row with a save out
(`a-row-with-a-save-out-opens-no-other-editor`); the editors
([the DataGrid's, carried over](../decisions/2026-12-04-the-editors-are-the-datagrids-carried-over.md)); a UoM edit
(`a-cell-edit-of-uom-says-what-the-quantities-will-read`); a row after an edit
(`an-edited-row-holds-its-place-while-focus-is-in-it`); which data types
(`five-data-types-edit-in-the-first-editing-slice`); focus after Enter
(`focus-stays-on-a-cell-after-enter-saves`); Tab at a row's end
(`tab-at-a-rows-last-cell-stays-then-leaves-the-grid`); Items' form
(`items-keeps-its-edit-icon-and-form-when-cells-edit`); a record that is gone
(`a-save-to-a-record-that-is-gone-says-so`); the line after a save
(`the-line-after-a-save-sits-under-the-toolbar-and-names-the-record`); a number box
(`a-number-box-reads-plain-digits-only`); trimming (`typed-text-is-trimmed-only-where-its-column-says`); a phone's
card (`nothing-edits-in-place-on-a-phones-card`). Two were read from decisions already answered and not asked: Tab
does not open the next editor (`editing-a-cell-starts-with-enter-f2-or-a-double-click`), and a viewer sees no sign
of editing (`the-editor-role-edits-a-cell`). The last, whether an edit is undone when its old value was not of its
column's type, is answered: it is not (`decisions/2026-12-05-an-edit-over-a-value-its-column-cannot-hold-is-not-undone.md`).

Most consequential first; four a round. Each answer is one named rule or one file, so a different answer is a small
change, said under each option.

1. Who may edit a cell? The slice decision says "What saving, undo and who may edit mean are asked of Benjamin
   before the slice is built"
   (`explorations/data-table/decisions/2026-12-04-the-table-edits-a-value-in-its-cell.md:27`); saving and undo were
   asked, who may edit was not.
   - The editor role, as Items decides today (recommended). `hasRole(actor.role, "editor")`
     (`ItemsPage.screen.tsx:61`); a viewer's table looks and acts as today's. Nobody gains a power over records they
     do not have today.
   - The editor role, and each table also names the columns a role may change. `access` becomes a role per column,
     and the policy gains a third problem; finer, more to declare.
   - Any member who can see the table; the source refuses with NotAllowed. Every viewer sees editors open and then
     refuse: effort for nothing, and an authority decided only on the server.
2. Which Items columns edit in a cell?
   - The eight that Items' form already edits and that are columns: Name, Category, UoM, Unit cost, Qty on hand,
     Reorder point, Lot tracked, First received (recommended). Nothing a person cannot already change in the form.
   - The same without UoM (see question 6). Seven; a unit changes only in the form, beside its quantities.
   - Only the numbers: Unit cost, Qty on hand, Reorder point. The stock-count case; Name and the codes stay in the
     form. Step 4 marks three columns, and the Choice and Day editors wait.
3. Where do the experiment's rows live once they can be written? The scratch-query decision has the screen derived
   from a scratch Alchemy query on the in-memory host, filled from the sample file.
   - The store the query already reads becomes a `SubscriptionRef`, the write service its only writer, and the query
     reads it again on each change (recommended). The decided query stays the one read path; nothing is superseded;
     three named changes in `DataTable.atoms.ts` (section 4.2). The write itself does not go through Alchemy.
   - A scratch Alchemy command on an aggregate of `ScratchItemsModel` (today `aggregates: []`,
     `source/ScratchItems.layer.ts:33`), its events feeding the query. It shows what move 4 of the alchemy-domain
     brief needs for a write, at the cost of an aggregate, a command and a projection the experiment does not have;
     section 4.1's service stays, implemented over the command.
   - A `SubscriptionRef` in the browser, filled once from the query, that replaces it as the rows' source. A new
     decision partly supersedes the scratch-query one; the query is read once and then not at all.
4. While a row has a save out, may another cell of that row be edited?
   - Not until the save answers: Enter on it opens the editor once the save answers Saved, on the new revision, and
     not at all if it is refused (recommended). As Items' `saveOutOf`; no queue and no revision picked at send time;
     with the held source a save answers at once, so Tab, Enter is never slowed.
   - Yes: saves queue in confirm order, each sent at the revision the one before it wrote when the chain from its
     opened revision is unbroken, else at its opened revision. Faster over a slow network; a refused first save must
     cancel the queued ones, or they write over what the person never saw saved.
5. The cell editors: carry the DataGrid's, or build a second set?
   - Carry the DataGrid's editor compositions, with TanStack's props, `Number(value)` and the raw input replaced, and
     `BooleanCell` left out (recommended). The same look and dismissal as the grid people already use; no second set.
   - Build editors from `Input`, `InputGroup`, the `Select` parts and `Calendar`, as the filter inputs are. No
     TanStack shape to replace, but a second in-cell editor set beside the DataGrid's, and its dismissal written again.
6. Changing UoM leaves Qty on hand and Reorder point as they are and changes what they mean (12 BX becomes 12 EA).
   How does a cell edit of UoM go?
   - It edits, and its list says what the quantities will read before the pick saves: "Qty on hand will read 12 EA
     and Reorder point 5 EA." (recommended). Nothing changes without a word; one override (section 4.2).
   - UoM does not edit in a cell; it changes in the item's form, beside its quantities. Question 2's second option.
   - It edits with nothing said, as the form allows today.
7. When an edit takes its row out of the filter or search, or to another place or group, what does the row do?
   - It holds its place while focus is in it, with a line saying it will move, and moves when focus leaves the row
     (recommended). The counts are the stored truth from the first moment.
   - It moves at once and focus follows it. Every number matches every row shown, but a row in a long sorted list
     jumps away from where the person was working.
   - It stays until the query changes. Fewest moves, but rows out of the filter pile up unseen by the counts.
8. Which data types edit in this slice?
   - The five the Items table edits: Boolean, Integer, Decimal, String (with and without options), Date
     (recommended). Each can be seen on screen; the policy names the rest PROVISIONAL `None`. Nothing a person can
     change today is lost.
   - Eleven, all but Timestamp and Struct, with a held write source for the Every type table so each can be seen.
     Six more `EditValue` cases, the Words editor, a second held source.
   - Twelve: Timestamp too, a day and a time read in the reader's zone. No installed part picks a time.
9. After Enter saves, where is focus?
   - On the same cell (recommended). The person watches it save and read the stored value; Enter in, Enter out.
   - On the cell below, as a spreadsheet does. Faster down a column, but the edited row may move away under a sort
     as focus leaves it; one row of section 4.3's table changes.
10. Does Tab also open the next cell's editor? The start decision answers "Enter, F2 or a double-click" and says the
    movement keys "only move focus".
    - No: Tab saves and moves focus; Enter opens (recommended). The start decision stands as answered.
    - Yes, as a spreadsheet: a new decision adds Tab as a fourth way to start.
11. At the last cell of a row, what does Tab do after saving?
    - Focus stays on that cell; a second Tab leaves the grid, the plan's one tab stop (recommended). The next line may
      be a group heading, the totals or a record far away under a sort.
    - Focus moves to the first cell of the next row.
12. Does a viewer see any sign of editing?
    - None: Enter stays as today and nothing is said (recommended). A viewer's table is today's.
    - Enter says once, in the status line: "You can read this table. An editor can change it."
13. Does Items keep its edit icon column and form editor on the desktop once cells edit?
    - Yes, on every width, until description and stocking edit in cells (recommended). Nothing that can be changed
      today is lost.
    - It goes on the desktop once stocking is a column; description then changes only on a phone or not at all.
14. A fifth refusal for a record that is not there any more?
    - Yes, Gone (recommended). Items answers 404 when an item's import was taken back; the cell can say so.
    - No: fold it into Unavailable ("Not saved"), with no word on why.
15. Where does the line after a save go, and what does it name?
    - Under the toolbar, one status line, with the record's name: "Brass Pallet Wrap · Qty on hand: 8 to 12 · Undo"
      (recommended). It covers no cell, stays until the next save, and takes no room until the first.
    - A toast, as Items' "Saved SHH-9574", with Undo as its action. It covers the table's corner and goes away, Undo
      with it.
    - Under the toolbar, in the decision's words exactly: "Qty on hand: 8 to 12 · Undo". Which of 155 rows is unsaid.
16. Does a number box read "1,000"? (An open question of the packet, which this editor meets first.)
    - No: refused with Items' sentence, "Write it as digits, for example 120" (recommended). As Items' form and the
      import's reader (`readCount` reads plain digits only); and a comma is a decimal mark in Spanish.
    - Yes, a comma between groups of three is a thousands separator, in English only.
17. Is what is typed in a text column trimmed? Benjamin's 2026-12-01 ruling is "Item edits trim the name"
    (`Item.read.ts:40`), and the blank decision declined to count text of only spaces as blank.
    - Only where the column's own codec trims, as Items' name does (recommended). Under question 8's recommended
      answer Name is the only free-text column that edits, so nothing else is reached in this slice.
    - Every text column, as the import trims every cell (`cellValue`,
      `packages/catalog/domain/src/Review/CellRules.rules.ts:317`). Spaces round a value are never stored.
18. May an edit be undone when its old value was not its column's own (21.5 in a whole-number column)?
    - No, and its line says so at the save (recommended). Nothing is written back that the column could not hold.
    - Yes: `EditValue` gains a case holding the old value as it was, and the undo writes it back as it was.
19. Does anything edit in a phone's card?
    - Nothing in this slice (recommended). A tap was rejected as a start, and a box under a phone's keyboard hides the
      row. Items keeps its card's Edit button and form.
    - Tapping a card's line opens its editor in a sheet over the card.

Nothing above is built. Every answer goes into its own decision file when Benjamin gives it.

## 11. What the review changed

Two reviewers read the first version against the source. What their reading changed, in short:

- A save is sent at its editor's opened revision, not the newest known; the draft's rule would have written over a
  change made while the editor was open, and the conflict could never have been seen.
- The undo became a chain that breaks at anyone else's write, after two counterexamples (section 2.5); no undo is
  sent while a save is out; "Save mine" sends the stored value as `before`.
- The held source follows Items' "Safe to send twice"; the rows' one store is the one the decided query reads, and
  the writable atom is gone; Gone can be reached by "Remove".
- A pick and a blur save, as the house-style decision takes from Signalt; the machine now says what every message
  does in every state; Move is yielded on confirm, not on the answer; only the focused cell draws a popover.
- The draft's own readers, `admits`, `EditorName`, `RowRule` and the refusal question are gone; the floor reuses
  `operandOf` and the Items columns use the import's readers and Items' words.
- Eleven questions are new (1 to 5, 10 to 13, 17, 18); the draft's question on a click elsewhere and its question on
  how a refusal is typed are settled in the design instead.
- Declined: ignoring Ctrl+K inside an editor. The key is the shared ui package's
  (`TableSearch.runtime.ts:206` to `:208`), and a move to the search is a leave like a click on it, which saves.
