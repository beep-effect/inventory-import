/**
 * Editing a value in its cell, as data: whether a column edits, the value an edit carries, the cell it is made in, the
 * edit itself on the revision its editor opened on, the edit a source stored, why a value was not saved, and this
 * visit's saved edits kept for undo.
 *
 * **Details**
 *
 * Decision the-table-edits-a-value-in-its-cell.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyApiName } from "./Identifier.ts"
import type { BooleanValue, DateValue, IntegerValue, StringValue } from "./Value.ts"
import { DecimalText } from "./Value.ts"
import { sharedCodec } from "./ValueBehavior.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// A column that edits
// -----------------------------------------------------------------------------

/**
 * Whether a column's value may be changed in its cell.
 *
 * **Details**
 *
 * It reads, or it edits. Who may edit is given to the table by its screen; this says only which columns an editor may change.
 *
 * @see {@link ColumnAccess.Encoded} for the input alternatives `"Reads"` and `"Edits"`
 * @category models
 */
export const ColumnAccess = LiteralKit(["Reads", "Edits"]).pipe(
  $I.annotate("ColumnAccess", { description: "Whether a column's value may be changed in its cell." })
)

export type ColumnAccess = typeof ColumnAccess.Type

export declare namespace ColumnAccess {
  /**
   * `ColumnAccess` on the wire.
   *
   * @see {@link ColumnAccess} for the schema that distinguishes the cases `"Reads"` and `"Edits"`
   * @category models
   */
  export type Encoded = "Reads" | "Edits"
}

// -----------------------------------------------------------------------------
// The value an edit carries
// -----------------------------------------------------------------------------

/**
 * A cell's value before or after an edit, by its data type.
 *
 * **Details**
 *
 * A cell's value before or after an edit: one case for each data type that edits, blank, or a value that is not its column's own (21.5 in a whole-number column). {@link DecimalText} reads a decimal only from its digits, never from a number. A value not its column's own keeps the words its cell said, so the line after a save can name it; it is never written back.
 *
 * @see {@link EditValue.Encoded} for the input alternatives including `Blank.Encoded` and `NotOwn.Encoded`
 * @category models
 */
export const EditValue = S.TaggedUnion({
  Blank: {},
  NotOwn: {
    shown: S.String.pipe(
      S.annotateKey({ description: "The value as its cell said it, kept to be named; never written back." })
    )
  },
  Boolean: { value: sharedCodec.Boolean.pipe(S.annotateKey({ description: "Yes or no." })) },
  Integer: { value: sharedCodec.Integer.pipe(S.annotateKey({ description: "A safe whole number." })) },
  Decimal: { value: DecimalText.pipe(S.annotateKey({ description: "An exact decimal, read from its digits." })) },
  String: { value: sharedCodec.String.pipe(S.annotateKey({ description: "The text." })) },
  Date: { value: sharedCodec.Date.pipe(S.annotateKey({ description: "A day, as written." })) }
}).pipe($I.annotate("EditValue", { description: "A cell's value before or after an edit, by its data type." }))

export type EditValue = typeof EditValue.Type

export declare namespace EditValue {
  /**
   * No value.
   *
   * @category models
   */
  export type Blank = Extract<EditValue, { readonly _tag: "Blank" }>
  /**
   * Encoded forms of {@link Blank}.
   *
   * @category models
   */
  export namespace Blank {
    /**
     * `EditValue.Blank` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Blank"
    }
  }
  /**
   * A value that is not its column's own.
   *
   * @category models
   */
  export type NotOwn = Extract<EditValue, { readonly _tag: "NotOwn" }>
  /**
   * Encoded forms of {@link NotOwn}.
   *
   * @category models
   */
  export namespace NotOwn {
    /**
     * `EditValue.NotOwn` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOwn"
      readonly shown: string
    }
  }
  /**
   * A yes or no.
   *
   * @category models
   */
  export type Boolean = Extract<EditValue, { readonly _tag: "Boolean" }>
  /**
   * Encoded forms of {@link Boolean}.
   *
   * @category models
   */
  export namespace Boolean {
    /**
     * `EditValue.Boolean` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Boolean"
      readonly value: BooleanValue.Encoded
    }
  }
  /**
   * A whole number.
   *
   * @category models
   */
  export type Integer = Extract<EditValue, { readonly _tag: "Integer" }>
  /**
   * Encoded forms of {@link Integer}.
   *
   * @category models
   */
  export namespace Integer {
    /**
     * `EditValue.Integer` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Integer"
      readonly value: IntegerValue.Encoded
    }
  }
  /**
   * An exact decimal.
   *
   * @category models
   */
  export type Decimal = Extract<EditValue, { readonly _tag: "Decimal" }>
  /**
   * Encoded forms of {@link Decimal}.
   *
   * @category models
   */
  export namespace Decimal {
    /**
     * `EditValue.Decimal` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Decimal"
      readonly value: DecimalText.Encoded
    }
  }
  /**
   * A text.
   *
   * @category models
   */
  export type String = Extract<EditValue, { readonly _tag: "String" }>
  /**
   * Encoded forms of {@link String}.
   *
   * @category models
   */
  export namespace String {
    /**
     * `EditValue.String` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "String"
      readonly value: StringValue.Encoded
    }
  }
  /**
   * A day.
   *
   * @category models
   */
  export type Date = Extract<EditValue, { readonly _tag: "Date" }>
  /**
   * Encoded forms of {@link Date}.
   *
   * @category models
   */
  export namespace Date {
    /**
     * `EditValue.Date` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Date"
      readonly value: DateValue.Encoded
    }
  }
  /**
   * `EditValue` on the wire.
   *
   * @see {@link EditValue} for the schema that distinguishes the cases including `Blank.Encoded` and `NotOwn.Encoded`
   * @category models
   */
  export type Encoded =
    | Blank.Encoded
    | NotOwn.Encoded
    | Boolean.Encoded
    | Integer.Encoded
    | Decimal.Encoded
    | String.Encoded
    | Date.Encoded
}

// -----------------------------------------------------------------------------
// The cell, the edit, the saved edit
// -----------------------------------------------------------------------------

/**
 * A record's primary key, written as text.
 *
 * **Details**
 *
 * An id as it is, a whole-number key as its digits.
 *
 * @see {@link RecordKey.Encoded} for the record key supplied as a string
 * @category models
 */
export const RecordKey = S.NonEmptyString.pipe(
  S.brand("RecordKey"),
  $I.annotate("RecordKey", { description: "A record's primary key, written as text." })
)

export type RecordKey = typeof RecordKey.Type

export declare namespace RecordKey {
  /**
   * `RecordKey` on the wire.
   *
   * @see {@link RecordKey} for the schema that checks the record key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Which version of a record: 1 as created, one more after each save.
 *
 * @see {@link Revision.Encoded} for the revision supplied as a number
 * @category models
 */
export const Revision = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("Revision", { description: "Which version of a record: 1 as created, one more after each save." })
)

export type Revision = typeof Revision.Type

export declare namespace Revision {
  /**
   * `Revision` on the wire.
   *
   * @see {@link Revision} for the schema that checks the revision supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * One cell: a row by its key, and a property.
 *
 * **Details**
 *
 * The {@link RecordKey} identifies the row and the {@link PropertyApiName} identifies the column.
 *
 * @see {@link CellAt.Encoded} for the `row` and `property` fields
 * @category models
 */
export class CellAt extends S.Class<CellAt, { readonly brand: unique symbol }>($I.id("CellAt"))(
  {
    row: RecordKey.pipe(S.annotateKey({ description: "The row's primary key." })),
    property: PropertyApiName.pipe(S.annotateKey({ description: "The property the column shows." }))
  },
  { description: "One cell: a row by its key, and a property." }
) {
  /** Whether two cells are the same row's same property. */
  static readonly equivalence = S.toEquivalence(this)
  /** Whether a value is a cell. */
  static readonly is = S.is(this)
}

export declare namespace CellAt {
  /**
   * `CellAt` on the wire.
   *
   * @see {@link CellAt} for the schema that checks the `row` and `property` fields
   * @category models
   */
  export interface Encoded {
    readonly row: RecordKey.Encoded
    readonly property: PropertyApiName.Encoded
  }
}

/**
 * A requested change to the cell identified by {@link CellAt}. The two {@link EditValue} fields record what the
 * editor displayed and what the person confirmed. The save uses the {@link Revision} the editor opened on.
 *
 * @see {@link CellEdit.Encoded} for fields such as `before` and `after`
 * @category models
 */
export class CellEdit extends CellAt.extend<CellEdit>($I.id("CellEdit"))(
  {
    before: EditValue.pipe(S.annotateKey({ description: "The value the person saw when the editor opened." })),
    after: EditValue.pipe(S.annotateKey({ description: "The value the person confirmed." })),
    revision: Revision.pipe(S.annotateKey({ description: "The revision the save is sent at." }))
  },
  { description: "One edit of one cell, on the revision it was made on." }
) {}

export declare namespace CellEdit {
  /**
   * `CellEdit` on the wire.
   *
   * @see {@link CellEdit} for the schema that checks fields such as `before` and `after`
   * @category models
   */
  export interface Encoded extends CellAt.Encoded {
    readonly before: EditValue.Encoded
    readonly after: EditValue.Encoded
    readonly revision: Revision.Encoded
  }
}

/**
 * A {@link CellEdit} the source stored, with the {@link Revision} it was sent at (`revision`) and the revision its save wrote (`saved`).
 *
 * @see {@link SavedEdit.Encoded} for the `saved` field
 * @category models
 */
export class SavedEdit extends CellEdit.extend<SavedEdit>($I.id("SavedEdit"))(
  { saved: Revision.pipe(S.annotateKey({ description: "The revision the save wrote." })) },
  { description: "An edit the source stored, and the revision its save wrote." }
) {}

export declare namespace SavedEdit {
  /**
   * `SavedEdit` on the wire.
   *
   * @see {@link SavedEdit} for the schema that checks the `saved` field
   * @category models
   */
  export interface Encoded extends CellEdit.Encoded {
    readonly saved: Revision.Encoded
  }
}

// -----------------------------------------------------------------------------
// Why a value was not saved
// -----------------------------------------------------------------------------

/**
 * Why a value was not saved, naming the column.
 *
 * **Details**
 *
 * The {@link PropertyApiName} identifies the column whose value the source refused to save.
 *
 * @see {@link EditProblem.Encoded} for the `property` and `words` fields
 * @category models
 */
export class EditProblem extends S.Opaque<EditProblem, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The column the problem is in." })),
    words: S.NonEmptyString.pipe(S.annotateKey({ description: "What is wrong and what to type instead." }))
  }).pipe($I.annotate("EditProblem", { description: "Why a value was not saved, naming the column." }))
) {}

export declare namespace EditProblem {
  /**
   * `EditProblem` on the wire.
   *
   * @see {@link EditProblem} for the schema that checks the `property` and `words` fields
   * @category models
   */
  export interface Encoded {
    readonly property: PropertyApiName.Encoded
    readonly words: string
  }
}

// -----------------------------------------------------------------------------
// This visit's saved edits
// -----------------------------------------------------------------------------

/**
 * This visit's saved edits, for undo.
 *
 * **Details**
 *
 * This visit's {@link SavedEdit} entries, newest first, the {@link Revision} last written to each row, and the rows with a save or an undo of this visit on its way. Held in memory for the page's life, never in the address or in browser storage.
 *
 * @see {@link EditLog.Encoded} for fields such as `edits` and `wrote`
 * @category models
 */
export class EditLog extends S.Opaque<EditLog, { readonly brand: unique symbol }>()(
  S.Struct({
    edits: S.Array(SavedEdit).pipe(
      S.annotateKey({ description: "This visit's saved edits, newest first." }),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<SavedEdit>>([]))
    ),
    wrote: S.HashMap(RecordKey, Revision).pipe(
      S.annotateKey({ description: "The revision this visit's last save or undo wrote, by row." }),
      S.withConstructorDefault(Effect.sync(() => HashMap.empty<RecordKey, Revision>()))
    ),
    out: S.HashSet(RecordKey).pipe(
      S.annotateKey({ description: "The rows with a save or undo of this visit on its way." }),
      S.withConstructorDefault(Effect.sync(() => HashSet.empty<RecordKey>()))
    )
  }).pipe($I.annotate("EditLog", { description: "This visit's saved edits, for undo." }))
) {}

export declare namespace EditLog {
  /**
   * `EditLog` on the wire.
   *
   * @see {@link EditLog} for the schema that checks fields such as `edits` and `wrote`
   * @category models
   */
  export interface Encoded {
    readonly edits: ReadonlyArray<SavedEdit.Encoded>
    readonly wrote: HashMap.HashMap<RecordKey.Encoded, Revision.Encoded>
    readonly out: HashSet.HashSet<RecordKey.Encoded>
  }
}

/**
 * A save or an undo this visit sent.
 *
 * **Details**
 *
 * What this visit sent to the source: a save of a {@link CellEdit}, or an undo of its newest {@link SavedEdit}.
 *
 * @see {@link SentEdit.Encoded} for the input alternatives `Save.Encoded` and `Undo.Encoded`
 * @category models
 */
export const SentEdit = S.TaggedUnion({
  Save: { edit: CellEdit.pipe(S.annotateKey({ description: "The edit sent." })) },
  Undo: { edit: CellEdit.pipe(S.annotateKey({ description: "The newest saved edit's values swapped, sent back." })) }
}).pipe($I.annotate("SentEdit", { description: "A save or an undo this visit sent." }))

export type SentEdit = typeof SentEdit.Type

export declare namespace SentEdit {
  /**
   * A save of an edit.
   *
   * @category models
   */
  export type Save = Extract<SentEdit, { readonly _tag: "Save" }>
  /**
   * Encoded forms of {@link Save}.
   *
   * @category models
   */
  export namespace Save {
    /**
     * `SentEdit.Save` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Save"
      readonly edit: CellEdit.Encoded
    }
  }
  /**
   * An undo.
   *
   * @category models
   */
  export type Undo = Extract<SentEdit, { readonly _tag: "Undo" }>
  /**
   * Encoded forms of {@link Undo}.
   *
   * @category models
   */
  export namespace Undo {
    /**
     * `SentEdit.Undo` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Undo"
      readonly edit: CellEdit.Encoded
    }
  }
  /**
   * `SentEdit` on the wire.
   *
   * @see {@link SentEdit} for the schema that distinguishes the cases `Save.Encoded` and `Undo.Encoded`
   * @category models
   */
  export type Encoded = Save.Encoded | Undo.Encoded
}

/**
 * What the line says of the log after an answer.
 *
 * **Details**
 *
 * Read this note alongside the {@link EditLog} to see which edits can still be undone.
 *
 * The row's earlier edits can no longer be undone (someone wrote in between), a {@link SavedEdit} cannot be undone (the value it replaced was not one its column can hold), or an undo was refused.
 *
 * @see {@link LogNote.Encoded} for the input alternatives including `EarlierDropped.Encoded` and `CannotUndo.Encoded`
 * @category models
 */
export const LogNote = S.TaggedUnion({
  EarlierDropped: { row: RecordKey.pipe(S.annotateKey({ description: "The row whose earlier edits left the log." })) },
  CannotUndo: { edit: SavedEdit.pipe(S.annotateKey({ description: "The saved edit whose old value is not held." })) },
  NotUndone: { row: RecordKey.pipe(S.annotateKey({ description: "The row whose undo the source refused." })) }
}).pipe($I.annotate("LogNote", { description: "What the line says of the log after an answer." }))

export type LogNote = typeof LogNote.Type

export declare namespace LogNote {
  /**
   * A row's earlier edits left the log.
   *
   * @category models
   */
  export type EarlierDropped = Extract<LogNote, { readonly _tag: "EarlierDropped" }>
  /**
   * Encoded forms of {@link EarlierDropped}.
   *
   * @category models
   */
  export namespace EarlierDropped {
    /**
     * `LogNote.EarlierDropped` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "EarlierDropped"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * A saved edit cannot be undone.
   *
   * @category models
   */
  export type CannotUndo = Extract<LogNote, { readonly _tag: "CannotUndo" }>
  /**
   * Encoded forms of {@link CannotUndo}.
   *
   * @category models
   */
  export namespace CannotUndo {
    /**
     * `LogNote.CannotUndo` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CannotUndo"
      readonly edit: SavedEdit.Encoded
    }
  }
  /**
   * An undo was refused by the source.
   *
   * @category models
   */
  export type NotUndone = Extract<LogNote, { readonly _tag: "NotUndone" }>
  /**
   * Encoded forms of {@link NotUndone}.
   *
   * @category models
   */
  export namespace NotUndone {
    /**
     * `LogNote.NotUndone` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotUndone"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * `LogNote` on the wire.
   *
   * @see {@link LogNote} for the schema that distinguishes the cases including `EarlierDropped.Encoded` and `CannotUndo.Encoded`
   * @category models
   */
  export type Encoded = EarlierDropped.Encoded | CannotUndo.Encoded | NotUndone.Encoded
}

/**
 * Why no undo is sent.
 *
 * **Details**
 *
 * The {@link EditLog} has nothing left to undo, a save or undo is pending, or another change removed or replaced the row.
 *
 * @see {@link UndoRefused.Encoded} for the input alternatives including `Nothing.Encoded` and `StillSaving.Encoded`
 * @category models
 */
export const UndoRefused = S.TaggedUnion({
  Nothing: {},
  StillSaving: { row: RecordKey.pipe(S.annotateKey({ description: "A row with a save on its way." })) },
  ChangedSince: { row: RecordKey.pipe(S.annotateKey({ description: "The row someone changed since." })) }
}).pipe($I.annotate("UndoRefused", { description: "Why no undo is sent." }))

export type UndoRefused = typeof UndoRefused.Type

export declare namespace UndoRefused {
  /**
   * Nothing is left to undo.
   *
   * @category models
   */
  export type Nothing = Extract<UndoRefused, { readonly _tag: "Nothing" }>
  /**
   * Encoded forms of {@link Nothing}.
   *
   * @category models
   */
  export namespace Nothing {
    /**
     * `UndoRefused.Nothing` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Nothing"
    }
  }
  /**
   * A save of this visit is on its way.
   *
   * @category models
   */
  export type StillSaving = Extract<UndoRefused, { readonly _tag: "StillSaving" }>
  /**
   * Encoded forms of {@link StillSaving}.
   *
   * @category models
   */
  export namespace StillSaving {
    /**
     * `UndoRefused.StillSaving` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "StillSaving"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * The row changed since this visit wrote it.
   *
   * @category models
   */
  export type ChangedSince = Extract<UndoRefused, { readonly _tag: "ChangedSince" }>
  /**
   * Encoded forms of {@link ChangedSince}.
   *
   * @category models
   */
  export namespace ChangedSince {
    /**
     * `UndoRefused.ChangedSince` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ChangedSince"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * `UndoRefused` on the wire.
   *
   * @see {@link UndoRefused} for the schema that distinguishes the cases including `Nothing.Encoded` and `StillSaving.Encoded`
   * @category models
   */
  export type Encoded = Nothing.Encoded | StillSaving.Encoded | ChangedSince.Encoded
}
