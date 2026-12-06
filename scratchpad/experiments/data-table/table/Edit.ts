/**
 * Editing a value in its cell, as data: whether a column edits, the value an edit carries, the cell it is made in, the
 * edit itself on the revision its editor opened on, the edit a source stored, why a value was not saved, and this
 * visit's saved edits kept for undo.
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

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { sharedCodec } from "../core/Value/Value.behavior.ts"
import type { BooleanValue, DateValue, IntegerValue, StringValue } from "../core/Value/Value.model.ts"
import { DecimalText } from "../core/Value/Value.model.ts"
import { $I } from "../internal/identity.ts"

// -----------------------------------------------------------------------------
// A column that edits
// -----------------------------------------------------------------------------

/**
 * Whether a column's value may be changed in its cell: it reads, or it edits. Who may edit is given to the table by
 * its screen; this says only which columns an editor may change.
 *
 * @category models
 */
export const ColumnAccess = LiteralKit(["Reads", "Edits"]).pipe(
  $I.annotate("ColumnAccess", { description: "Whether a column's value may be changed in its cell." })
)

/**
 * Runtime type of {@link ColumnAccess}.
 *
 * @category models
 */
export type ColumnAccess = typeof ColumnAccess.Type

/**
 * Companion namespace for {@link ColumnAccess}.
 *
 * @category type-level
 */
export declare namespace ColumnAccess {
  /**
   * Encoded form of {@link ColumnAccess}.
   *
   * @category type-level
   */
  export type Encoded = "Reads" | "Edits"
}

// -----------------------------------------------------------------------------
// The value an edit carries
// -----------------------------------------------------------------------------

/**
 * A cell's value before or after an edit: one case for each data type that edits, blank, or a value that is not its
 * column's own (21.5 in a whole-number column). A decimal is read only from its digits, never from a number. A value
 * not its column's own keeps the words its cell said, so the line after a save can name it; it is never written back.
 *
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

/**
 * Runtime type of {@link EditValue}.
 *
 * @category models
 */
export type EditValue = typeof EditValue.Type

/**
 * Companion namespace for {@link EditValue}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace EditValue {
  /**
   * No value.
   *
   * @category type-level
   */
  export type Blank = Extract<EditValue, { readonly _tag: "Blank" }>
  /**
   * Encoded forms of {@link Blank}.
   *
   * @category type-level
   */
  export namespace Blank {
    /**
     * Encoded form of {@link Blank}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Blank"
    }
  }
  /**
   * A value that is not its column's own.
   *
   * @category type-level
   */
  export type NotOwn = Extract<EditValue, { readonly _tag: "NotOwn" }>
  /**
   * Encoded forms of {@link NotOwn}.
   *
   * @category type-level
   */
  export namespace NotOwn {
    /**
     * Encoded form of {@link NotOwn}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "NotOwn"
      readonly shown: string
    }
  }
  /**
   * A yes or no.
   *
   * @category type-level
   */
  export type Boolean = Extract<EditValue, { readonly _tag: "Boolean" }>
  /**
   * Encoded forms of {@link Boolean}.
   *
   * @category type-level
   */
  export namespace Boolean {
    /**
     * Encoded form of {@link Boolean}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Boolean"
      readonly value: BooleanValue.Encoded
    }
  }
  /**
   * A whole number.
   *
   * @category type-level
   */
  export type Integer = Extract<EditValue, { readonly _tag: "Integer" }>
  /**
   * Encoded forms of {@link Integer}.
   *
   * @category type-level
   */
  export namespace Integer {
    /**
     * Encoded form of {@link Integer}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Integer"
      readonly value: IntegerValue.Encoded
    }
  }
  /**
   * An exact decimal.
   *
   * @category type-level
   */
  export type Decimal = Extract<EditValue, { readonly _tag: "Decimal" }>
  /**
   * Encoded forms of {@link Decimal}.
   *
   * @category type-level
   */
  export namespace Decimal {
    /**
     * Encoded form of {@link Decimal}: its digits as text.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Decimal"
      readonly value: DecimalText.Encoded
    }
  }
  /**
   * A text.
   *
   * @category type-level
   */
  export type String = Extract<EditValue, { readonly _tag: "String" }>
  /**
   * Encoded forms of {@link String}.
   *
   * @category type-level
   */
  export namespace String {
    /**
     * Encoded form of {@link String}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "String"
      readonly value: StringValue.Encoded
    }
  }
  /**
   * A day.
   *
   * @category type-level
   */
  export type Date = Extract<EditValue, { readonly _tag: "Date" }>
  /**
   * Encoded forms of {@link Date}.
   *
   * @category type-level
   */
  export namespace Date {
    /**
     * Encoded form of {@link Date}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Date"
      readonly value: DateValue.Encoded
    }
  }
  /**
   * Encoded form of {@link EditValue}.
   *
   * @category type-level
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
 * A record's primary key, written as text: an id as it is, a whole-number key as its digits.
 *
 * @category identifiers
 */
export const RecordKey = S.NonEmptyString.pipe(
  S.brand("RecordKey"),
  $I.annotate("RecordKey", { description: "A record's primary key, written as text." })
)

/**
 * Runtime type of {@link RecordKey}.
 *
 * @category identifiers
 */
export type RecordKey = typeof RecordKey.Type

/**
 * Companion namespace for {@link RecordKey}.
 *
 * @category type-level
 */
export declare namespace RecordKey {
  /**
   * Encoded form of {@link RecordKey}.
   *
   * @category type-level
   */
  export type Encoded = string
}

/**
 * Which version of a record: 1 as created, one more after each save.
 *
 * @category identifiers
 */
export const Revision = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("Revision", { description: "Which version of a record: 1 as created, one more after each save." })
)

/**
 * Runtime type of {@link Revision}.
 *
 * @category identifiers
 */
export type Revision = typeof Revision.Type

/**
 * Companion namespace for {@link Revision}.
 *
 * @category type-level
 */
export declare namespace Revision {
  /**
   * Encoded form of {@link Revision}.
   *
   * @category type-level
   */
  export type Encoded = number
}

/**
 * One cell: a row by its key, and a property.
 *
 * @category models
 */
export class CellAt extends S.Class<CellAt, { readonly brand: unique symbol }>($I.id("CellAt"))(
  {
    row: RecordKey.pipe(S.annotateKey({ description: "The row's primary key." })),
    property: PropertyApiName.pipe(S.annotateKey({ description: "The property the column shows." }))
  },
  { description: "One cell: a row by its key, and a property." }
) {}

/**
 * Companion namespace for {@link CellAt}.
 *
 * @category type-level
 */
export declare namespace CellAt {
  /**
   * Encoded form of {@link CellAt}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly row: RecordKey.Encoded
    readonly property: PropertyApiName.Encoded
  }
}

/**
 * One edit asked for: the cell, its value before and after, and the revision its editor opened on, which is the
 * revision the save is sent at.
 *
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

/**
 * Companion namespace for {@link CellEdit}.
 *
 * @category type-level
 */
export declare namespace CellEdit {
  /**
   * Encoded form of {@link CellEdit}.
   *
   * @category type-level
   */
  export interface Encoded extends CellAt.Encoded {
    readonly before: EditValue.Encoded
    readonly after: EditValue.Encoded
    readonly revision: Revision.Encoded
  }
}

/**
 * An edit the source stored: the revision it was sent at (`revision`) and the revision its save wrote (`saved`).
 *
 * @category models
 */
export class SavedEdit extends CellEdit.extend<SavedEdit>($I.id("SavedEdit"))(
  { saved: Revision.pipe(S.annotateKey({ description: "The revision the save wrote." })) },
  { description: "An edit the source stored, and the revision its save wrote." }
) {}

/**
 * Companion namespace for {@link SavedEdit}.
 *
 * @category type-level
 */
export declare namespace SavedEdit {
  /**
   * Encoded form of {@link SavedEdit}.
   *
   * @category type-level
   */
  export interface Encoded extends CellEdit.Encoded {
    readonly saved: Revision.Encoded
  }
}

// -----------------------------------------------------------------------------
// Why a value was not saved
// -----------------------------------------------------------------------------

/**
 * Why a value was not saved, in words, naming the column.
 *
 * @category models
 */
export class EditProblem extends S.Opaque<EditProblem, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The column the problem is in." })),
    words: S.NonEmptyString.pipe(S.annotateKey({ description: "What is wrong and what to type instead." }))
  }).pipe($I.annotate("EditProblem", { description: "Why a value was not saved, naming the column." }))
) {}

/**
 * Companion namespace for {@link EditProblem}.
 *
 * @category type-level
 */
export declare namespace EditProblem {
  /**
   * Encoded form of {@link EditProblem}.
   *
   * @category type-level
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
 * This visit's saved edits, newest first; the revision this visit last wrote to each row; and the rows with a save or
 * an undo of this visit on its way. Held in memory for the page's life, never in the address or in browser storage.
 *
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

/**
 * Companion namespace for {@link EditLog}.
 *
 * @category type-level
 */
export declare namespace EditLog {
  /**
   * Encoded form of {@link EditLog}: held in memory only, so its maps stay Effect's own.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly edits: ReadonlyArray<SavedEdit.Encoded>
    readonly wrote: HashMap.HashMap<RecordKey.Encoded, Revision.Encoded>
    readonly out: HashSet.HashSet<RecordKey.Encoded>
  }
}

/**
 * What this visit sent to the source: a save of an edit, or an undo of its newest saved edit.
 *
 * @category models
 */
export const SentEdit = S.TaggedUnion({
  Save: { edit: CellEdit.pipe(S.annotateKey({ description: "The edit sent." })) },
  Undo: { edit: CellEdit.pipe(S.annotateKey({ description: "The newest saved edit's values swapped, sent back." })) }
}).pipe($I.annotate("SentEdit", { description: "A save or an undo this visit sent." }))

/**
 * Runtime type of {@link SentEdit}.
 *
 * @category models
 */
export type SentEdit = typeof SentEdit.Type

/**
 * Companion namespace for {@link SentEdit}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace SentEdit {
  /**
   * A save of an edit.
   *
   * @category type-level
   */
  export type Save = Extract<SentEdit, { readonly _tag: "Save" }>
  /**
   * Encoded forms of {@link Save}.
   *
   * @category type-level
   */
  export namespace Save {
    /**
     * Encoded form of {@link Save}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Save"
      readonly edit: CellEdit.Encoded
    }
  }
  /**
   * An undo.
   *
   * @category type-level
   */
  export type Undo = Extract<SentEdit, { readonly _tag: "Undo" }>
  /**
   * Encoded forms of {@link Undo}.
   *
   * @category type-level
   */
  export namespace Undo {
    /**
     * Encoded form of {@link Undo}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Undo"
      readonly edit: CellEdit.Encoded
    }
  }
  /**
   * Encoded form of {@link SentEdit}.
   *
   * @category type-level
   */
  export type Encoded = Save.Encoded | Undo.Encoded
}

/**
 * What the line says of the log after an answer: the row's earlier edits can no longer be undone (someone wrote in
 * between), a saved edit cannot be undone (the value it replaced was not one its column can hold), or an undo was
 * refused.
 *
 * @category models
 */
export const LogNote = S.TaggedUnion({
  EarlierDropped: { row: RecordKey.pipe(S.annotateKey({ description: "The row whose earlier edits left the log." })) },
  CannotUndo: { edit: SavedEdit.pipe(S.annotateKey({ description: "The saved edit whose old value is not held." })) },
  NotUndone: { row: RecordKey.pipe(S.annotateKey({ description: "The row whose undo the source refused." })) }
}).pipe($I.annotate("LogNote", { description: "What the line says of the log after an answer." }))

/**
 * Runtime type of {@link LogNote}.
 *
 * @category models
 */
export type LogNote = typeof LogNote.Type

/**
 * Companion namespace for {@link LogNote}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace LogNote {
  /**
   * A row's earlier edits left the log.
   *
   * @category type-level
   */
  export type EarlierDropped = Extract<LogNote, { readonly _tag: "EarlierDropped" }>
  /**
   * Encoded forms of {@link EarlierDropped}.
   *
   * @category type-level
   */
  export namespace EarlierDropped {
    /**
     * Encoded form of {@link EarlierDropped}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "EarlierDropped"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * A saved edit cannot be undone.
   *
   * @category type-level
   */
  export type CannotUndo = Extract<LogNote, { readonly _tag: "CannotUndo" }>
  /**
   * Encoded forms of {@link CannotUndo}.
   *
   * @category type-level
   */
  export namespace CannotUndo {
    /**
     * Encoded form of {@link CannotUndo}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "CannotUndo"
      readonly edit: SavedEdit.Encoded
    }
  }
  /**
   * An undo was refused by the source.
   *
   * @category type-level
   */
  export type NotUndone = Extract<LogNote, { readonly _tag: "NotUndone" }>
  /**
   * Encoded forms of {@link NotUndone}.
   *
   * @category type-level
   */
  export namespace NotUndone {
    /**
     * Encoded form of {@link NotUndone}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "NotUndone"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * Encoded form of {@link LogNote}.
   *
   * @category type-level
   */
  export type Encoded = EarlierDropped.Encoded | CannotUndo.Encoded | NotUndone.Encoded
}

/**
 * Why no undo is sent: nothing is left to undo, a save or undo of this visit is still on its way, or the row was
 * changed since this visit last wrote it (or is gone).
 *
 * @category models
 */
export const UndoRefused = S.TaggedUnion({
  Nothing: {},
  StillSaving: { row: RecordKey.pipe(S.annotateKey({ description: "A row with a save on its way." })) },
  ChangedSince: { row: RecordKey.pipe(S.annotateKey({ description: "The row someone changed since." })) }
}).pipe($I.annotate("UndoRefused", { description: "Why no undo is sent." }))

/**
 * Runtime type of {@link UndoRefused}.
 *
 * @category models
 */
export type UndoRefused = typeof UndoRefused.Type

/**
 * Companion namespace for {@link UndoRefused}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace UndoRefused {
  /**
   * Nothing is left to undo.
   *
   * @category type-level
   */
  export type Nothing = Extract<UndoRefused, { readonly _tag: "Nothing" }>
  /**
   * Encoded forms of {@link Nothing}.
   *
   * @category type-level
   */
  export namespace Nothing {
    /**
     * Encoded form of {@link Nothing}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Nothing"
    }
  }
  /**
   * A save of this visit is on its way.
   *
   * @category type-level
   */
  export type StillSaving = Extract<UndoRefused, { readonly _tag: "StillSaving" }>
  /**
   * Encoded forms of {@link StillSaving}.
   *
   * @category type-level
   */
  export namespace StillSaving {
    /**
     * Encoded form of {@link StillSaving}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "StillSaving"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * The row changed since this visit wrote it.
   *
   * @category type-level
   */
  export type ChangedSince = Extract<UndoRefused, { readonly _tag: "ChangedSince" }>
  /**
   * Encoded forms of {@link ChangedSince}.
   *
   * @category type-level
   */
  export namespace ChangedSince {
    /**
     * Encoded form of {@link ChangedSince}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ChangedSince"
      readonly row: RecordKey.Encoded
    }
  }
  /**
   * Encoded form of {@link UndoRefused}.
   *
   * @category type-level
   */
  export type Encoded = Nothing.Encoded | StillSaving.Encoded | ChangedSince.Encoded
}
