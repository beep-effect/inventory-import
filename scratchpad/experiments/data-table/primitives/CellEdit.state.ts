/**
 * One cell's editing, as a machine: reading, editing a draft, saving, refused, or met by someone else's save. The atoms
 * read the draft before they send a confirm (a reader is a function, not data), so a step reads only schemas, and the
 * work a step asks for (send a save, move focus, log a saved edit) comes back beside the next state.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { CellAt, CellEdit, EditProblem, EditValue, Revision, SavedEdit } from "@beep/table-schema/Edit"

import { $I } from "../internal/identity.ts"

// A problem as a field, keeping its brand: an annotated key of an opaque schema is typed as its struct.
const problemKey = (description: string) => S.Opaque<EditProblem>()(EditProblem.annotateKey({ description }))

// -----------------------------------------------------------------------------
// The words a step carries
// -----------------------------------------------------------------------------

/**
 * Why the source refused a save, when it carries no row: a conflict is its own case and never one of these.
 *
 * @category models
 */
export const Refusal = LiteralKit(["Invalid", "NotAllowed", "Unavailable", "Gone"]).pipe(
  $I.annotate("CellEditRefusal", { description: "Why the source did not save an edit, the conflict aside." })
)

/**
 * Runtime type of {@link Refusal}.
 *
 * @category models
 */
export type Refusal = typeof Refusal.Type

/**
 * Companion namespace for {@link Refusal}.
 *
 * @category type-level
 */
export declare namespace Refusal {
  /**
   * Encoded form of {@link Refusal}.
   *
   * @category type-level
   */
  export type Encoded = "Invalid" | "NotAllowed" | "Unavailable" | "Gone"
}

/**
 * How the person left the editor: Enter (`Stay`), Tab (`Next`), Shift+Tab (`Previous`), or by focus leaving the
 * editor (`Away`).
 *
 * @category models
 */
export const Leave = LiteralKit(["Stay", "Next", "Previous", "Away"]).pipe(
  $I.annotate("Leave", { description: "How the person left a cell's editor." })
)

/**
 * Runtime type of {@link Leave}.
 *
 * @category models
 */
export type Leave = typeof Leave.Type

/**
 * Companion namespace for {@link Leave}.
 *
 * @category type-level
 */
export declare namespace Leave {
  /**
   * Encoded form of {@link Leave}.
   *
   * @category type-level
   */
  export type Encoded = "Stay" | "Next" | "Previous" | "Away"
}

/**
 * What a typed or picked draft read as: a value of the column, or the problem.
 *
 * @category models
 */
export const DraftReading = S.TaggedUnion({
  Read: { value: EditValue.pipe(S.annotateKey({ description: "The value the draft reads as." })) },
  Unread: { problem: problemKey("Why the draft is not a value.") }
}).pipe($I.annotate("DraftReading", { description: "What a typed or picked draft read as." }))

/**
 * Runtime type of {@link DraftReading}.
 *
 * @category models
 */
export type DraftReading = typeof DraftReading.Type

/**
 * Companion namespace for {@link DraftReading}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace DraftReading {
  /**
   * The draft read as a value.
   *
   * @category type-level
   */
  export type Read = Extract<DraftReading, { readonly _tag: "Read" }>
  /**
   * Encoded forms of {@link Read}.
   *
   * @category type-level
   */
  export namespace Read {
    /**
     * Encoded form of {@link Read}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly value: EditValue.Encoded
    }
  }
  /**
   * The draft is not a value.
   *
   * @category type-level
   */
  export type Unread = Extract<DraftReading, { readonly _tag: "Unread" }>
  /**
   * Encoded forms of {@link Unread}.
   *
   * @category type-level
   */
  export namespace Unread {
    /**
     * Encoded form of {@link Unread}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly problem: EditProblem.Encoded
    }
  }
  /**
   * Encoded form of {@link DraftReading}.
   *
   * @category type-level
   */
  export type Encoded = Read.Encoded | Unread.Encoded
}

/**
 * What the source answered to a save, as the cell needs it; the stored row itself goes to the rows.
 *
 * @category models
 */
export const SaveAnswer = S.TaggedUnion({
  Saved: { saved: Revision.pipe(S.annotateKey({ description: "The revision the save wrote." })) },
  Refused: {
    refusal: Refusal.pipe(S.annotateKey({ description: "Which refusal." })),
    problem: problemKey("The source's words.")
  },
  ChangedMeanwhile: {
    stored: EditValue.pipe(S.annotateKey({ description: "This cell's value as stored now." })),
    revision: Revision.pipe(S.annotateKey({ description: "The stored record's revision." }))
  }
}).pipe($I.annotate("SaveAnswer", { description: "The source's answer to one save." }))

/**
 * Runtime type of {@link SaveAnswer}.
 *
 * @category models
 */
export type SaveAnswer = typeof SaveAnswer.Type

/**
 * Companion namespace for {@link SaveAnswer}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace SaveAnswer {
  /**
   * The save was stored.
   *
   * @category type-level
   */
  export type Saved = Extract<SaveAnswer, { readonly _tag: "Saved" }>
  /**
   * Encoded forms of {@link Saved}.
   *
   * @category type-level
   */
  export namespace Saved {
    /**
     * Encoded form of {@link Saved}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Saved"
      readonly saved: Revision.Encoded
    }
  }
  /**
   * The source refused, carrying no row.
   *
   * @category type-level
   */
  export type Refused = Extract<SaveAnswer, { readonly _tag: "Refused" }>
  /**
   * Encoded forms of {@link Refused}.
   *
   * @category type-level
   */
  export namespace Refused {
    /**
     * Encoded form of {@link Refused}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly refusal: Refusal.Encoded
      readonly problem: EditProblem.Encoded
    }
  }
  /**
   * Someone saved the record meanwhile.
   *
   * @category type-level
   */
  export type ChangedMeanwhile = Extract<SaveAnswer, { readonly _tag: "ChangedMeanwhile" }>
  /**
   * Encoded forms of {@link ChangedMeanwhile}.
   *
   * @category type-level
   */
  export namespace ChangedMeanwhile {
    /**
     * Encoded form of {@link ChangedMeanwhile}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ChangedMeanwhile"
      readonly stored: EditValue.Encoded
      readonly revision: Revision.Encoded
    }
  }
  /**
   * Encoded form of {@link SaveAnswer}.
   *
   * @category type-level
   */
  export type Encoded = Saved.Encoded | Refused.Encoded | ChangedMeanwhile.Encoded
}

// -----------------------------------------------------------------------------
// The machine
// -----------------------------------------------------------------------------

/**
 * One cell's editing: reading, editing a draft, saving, refused with the draft kept, or met by a newer save.
 *
 * @category models
 */
export const State = S.TaggedUnion({
  Reading: {},
  Editing: {
    draft: S.String.pipe(S.annotateKey({ description: "What is in the box, as typed." })),
    problem: S.Option(EditProblem).pipe(S.annotateKey({ description: "Why the last confirm was refused." })),
    before: EditValue.pipe(S.annotateKey({ description: "The value the editor opened on." })),
    revision: Revision.pipe(S.annotateKey({ description: "The revision the editor opened on." }))
  },
  Saving: {
    draft: S.String.pipe(S.annotateKey({ description: "What was typed, kept for a refusal." })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit on its way." }))
  },
  Refused: {
    draft: S.String.pipe(S.annotateKey({ description: "What was typed, still in the box." })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit the source refused." })),
    refusal: Refusal.pipe(S.annotateKey({ description: "Which refusal." })),
    problem: problemKey("The source's words.")
  },
  Conflicted: {
    draft: S.String.pipe(S.annotateKey({ description: "What the person typed." })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit that met a newer save; its after is theirs." })),
    stored: EditValue.pipe(S.annotateKey({ description: "This cell's value as stored now." })),
    revision: Revision.pipe(S.annotateKey({ description: "The stored record's revision." }))
  }
}).pipe($I.annotate("CellEditState", { description: "One cell's editing: reading, editing, saving or refused." }))

/**
 * Runtime type of {@link State}.
 *
 * @category models
 */
export type State = typeof State.Type

/**
 * Companion namespace for {@link State}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace State {
  /**
   * No editor is open.
   *
   * @category type-level
   */
  export type Reading = Extract<State, { readonly _tag: "Reading" }>
  /**
   * Encoded forms of {@link Reading}.
   *
   * @category type-level
   */
  export namespace Reading {
    /**
     * Encoded form of {@link Reading}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Reading"
    }
  }
  /**
   * The editor is open on a draft.
   *
   * @category type-level
   */
  export type Editing = Extract<State, { readonly _tag: "Editing" }>
  /**
   * Encoded forms of {@link Editing}.
   *
   * @category type-level
   */
  export namespace Editing {
    /**
     * Encoded form of {@link Editing}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Editing"
      readonly draft: string
      readonly problem: O.Option<EditProblem.Encoded>
      readonly before: EditValue.Encoded
      readonly revision: Revision.Encoded
    }
  }
  /**
   * A save is on its way.
   *
   * @category type-level
   */
  export type Saving = Extract<State, { readonly _tag: "Saving" }>
  /**
   * Encoded forms of {@link Saving}.
   *
   * @category type-level
   */
  export namespace Saving {
    /**
     * Encoded form of {@link Saving}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Saving"
      readonly draft: string
      readonly edit: CellEdit.Encoded
    }
  }
  /**
   * The source refused the save.
   *
   * @category type-level
   */
  export type Refused = Extract<State, { readonly _tag: "Refused" }>
  /**
   * Encoded forms of {@link Refused}.
   *
   * @category type-level
   */
  export namespace Refused {
    /**
     * Encoded form of {@link Refused}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly draft: string
      readonly edit: CellEdit.Encoded
      readonly refusal: Refusal.Encoded
      readonly problem: EditProblem.Encoded
    }
  }
  /**
   * The save met someone else's newer save.
   *
   * @category type-level
   */
  export type Conflicted = Extract<State, { readonly _tag: "Conflicted" }>
  /**
   * Encoded forms of {@link Conflicted}.
   *
   * @category type-level
   */
  export namespace Conflicted {
    /**
     * Encoded form of {@link Conflicted}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Conflicted"
      readonly draft: string
      readonly edit: CellEdit.Encoded
      readonly stored: EditValue.Encoded
      readonly revision: Revision.Encoded
    }
  }
  /**
   * Encoded form of {@link State}.
   *
   * @category type-level
   */
  export type Encoded = Reading.Encoded | Editing.Encoded | Saving.Encoded | Refused.Encoded | Conflicted.Encoded
}

/**
 * What happened to one cell's editor: it opened, the box changed, the person confirmed (the draft already read) or
 * abandoned, the source answered, or the person settled a conflict by keeping their value or taking the stored one.
 *
 * @category models
 */
export const Message = S.TaggedUnion({
  Opened: {
    before: EditValue.pipe(S.annotateKey({ description: "The cell's value as the editor opens." })),
    text: S.String.pipe(S.annotateKey({ description: "That value written in the box." })),
    revision: Revision.pipe(S.annotateKey({ description: "The row's revision as the editor opens." }))
  },
  Typed: { text: S.String.pipe(S.annotateKey({ description: "What the box holds now." })) },
  Confirmed: {
    reading: DraftReading.pipe(S.annotateKey({ description: "What the draft or the pick read as." })),
    leave: Leave.pipe(S.annotateKey({ description: "How the person left." }))
  },
  Abandoned: {},
  Answered: { answer: SaveAnswer.pipe(S.annotateKey({ description: "The source's answer." })) },
  KeptMine: {},
  TookStored: {}
}).pipe($I.annotate("CellEditMessage", { description: "What happened to one cell's editor." }))

/**
 * Runtime type of {@link Message}.
 *
 * @category models
 */
export type Message = typeof Message.Type

/**
 * Companion namespace for {@link Message}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace Message {
  /**
   * The editor opened.
   *
   * @category type-level
   */
  export type Opened = Extract<Message, { readonly _tag: "Opened" }>
  /**
   * Encoded forms of {@link Opened}.
   *
   * @category type-level
   */
  export namespace Opened {
    /**
     * Encoded form of {@link Opened}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Opened"
      readonly before: EditValue.Encoded
      readonly text: string
      readonly revision: Revision.Encoded
    }
  }
  /**
   * The box changed.
   *
   * @category type-level
   */
  export type Typed = Extract<Message, { readonly _tag: "Typed" }>
  /**
   * Encoded forms of {@link Typed}.
   *
   * @category type-level
   */
  export namespace Typed {
    /**
     * Encoded form of {@link Typed}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Typed"
      readonly text: string
    }
  }
  /**
   * The person confirmed.
   *
   * @category type-level
   */
  export type Confirmed = Extract<Message, { readonly _tag: "Confirmed" }>
  /**
   * Encoded forms of {@link Confirmed}.
   *
   * @category type-level
   */
  export namespace Confirmed {
    /**
     * Encoded form of {@link Confirmed}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Confirmed"
      readonly reading: DraftReading.Encoded
      readonly leave: Leave.Encoded
    }
  }
  /**
   * The person abandoned the editor (Escape).
   *
   * @category type-level
   */
  export type Abandoned = Extract<Message, { readonly _tag: "Abandoned" }>
  /**
   * Encoded forms of {@link Abandoned}.
   *
   * @category type-level
   */
  export namespace Abandoned {
    /**
     * Encoded form of {@link Abandoned}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Abandoned"
    }
  }
  /**
   * The source answered a save.
   *
   * @category type-level
   */
  export type Answered = Extract<Message, { readonly _tag: "Answered" }>
  /**
   * Encoded forms of {@link Answered}.
   *
   * @category type-level
   */
  export namespace Answered {
    /**
     * Encoded form of {@link Answered}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Answered"
      readonly answer: SaveAnswer.Encoded
    }
  }
  /**
   * The person chose their own value over the stored one.
   *
   * @category type-level
   */
  export type KeptMine = Extract<Message, { readonly _tag: "KeptMine" }>
  /**
   * Encoded forms of {@link KeptMine}.
   *
   * @category type-level
   */
  export namespace KeptMine {
    /**
     * Encoded form of {@link KeptMine}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "KeptMine"
    }
  }
  /**
   * The person took the stored value.
   *
   * @category type-level
   */
  export type TookStored = Extract<Message, { readonly _tag: "TookStored" }>
  /**
   * Encoded forms of {@link TookStored}.
   *
   * @category type-level
   */
  export namespace TookStored {
    /**
     * Encoded form of {@link TookStored}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "TookStored"
    }
  }
  /**
   * Encoded form of {@link Message}.
   *
   * @category type-level
   */
  export type Encoded =
    | Opened.Encoded
    | Typed.Encoded
    | Confirmed.Encoded
    | Abandoned.Encoded
    | Answered.Encoded
    | KeptMine.Encoded
    | TookStored.Encoded
}

/**
 * Work the atoms run after an editor's step: send a save, move focus as the person left, log a stored edit.
 *
 * @category models
 */
export const Intent = S.TaggedUnion({
  Save: { edit: CellEdit.pipe(S.annotateKey({ description: "The edit to send." })) },
  Move: { leave: Leave.pipe(S.annotateKey({ description: "Where focus goes." })) },
  Log: { saved: SavedEdit.pipe(S.annotateKey({ description: "The edit the source stored." })) }
}).pipe($I.annotate("CellEditIntent", { description: "Work the atoms run after an editor's step." }))

/**
 * Runtime type of {@link Intent}.
 *
 * @category models
 */
export type Intent = typeof Intent.Type

/**
 * Companion namespace for {@link Intent}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace Intent {
  /**
   * Send a save.
   *
   * @category type-level
   */
  export type Save = Extract<Intent, { readonly _tag: "Save" }>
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
   * Move focus.
   *
   * @category type-level
   */
  export type Move = Extract<Intent, { readonly _tag: "Move" }>
  /**
   * Encoded forms of {@link Move}.
   *
   * @category type-level
   */
  export namespace Move {
    /**
     * Encoded form of {@link Move}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Move"
      readonly leave: Leave.Encoded
    }
  }
  /**
   * Log a stored edit.
   *
   * @category type-level
   */
  export type Log = Extract<Intent, { readonly _tag: "Log" }>
  /**
   * Encoded forms of {@link Log}.
   *
   * @category type-level
   */
  export namespace Log {
    /**
     * Encoded form of {@link Log}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Log"
      readonly saved: SavedEdit.Encoded
    }
  }
  /**
   * Encoded form of {@link Intent}.
   *
   * @category type-level
   */
  export type Encoded = Save.Encoded | Move.Encoded | Log.Encoded
}

/**
 * A cell starts reading.
 *
 * @category constructors
 */
export const initial: State = State.cases.Reading.make({})

/**
 * One step's result: the next state and the work it asks for.
 *
 * @category models
 */
export interface Step {
  readonly state: State
  readonly intents: ReadonlyArray<Intent>
}

const sameValue = S.toEquivalence(EditValue)

const unchanged = (state: State): Step => ({ state, intents: [] })

const reading: Step = { state: initial, intents: [] }

// A refusal that typing again can fix and Enter can send again.
const retries = (refusal: Refusal): boolean => Refusal.is.Invalid(refusal) || Refusal.is.Unavailable(refusal)

// Confirmed in Editing: a draft that does not read stays open with its problem and does not move; the opened value
// closes the editor with nothing sent; any other value is sent at the opened revision, and focus moves as the person
// left, in the same step.
const confirmIn: {
  (editing: State.Editing, reading_: DraftReading, leave: Leave): (cell: CellAt) => Step
  (cell: CellAt, editing: State.Editing, reading_: DraftReading, leave: Leave): Step
} = dual(4, (cell: CellAt, editing: State.Editing, reading_: DraftReading, leave: Leave): Step =>
  DraftReading.match(reading_, {
    Unread: ({ problem }) => ({ state: { ...editing, problem: O.some(problem) }, intents: [] }),
    Read: ({ value }) => {
      if (sameValue(value, editing.before)) return { state: initial, intents: [Intent.cases.Move.make({ leave })] }
      const edit = CellEdit.make({
        row: cell.row,
        property: cell.property,
        before: editing.before,
        after: value,
        revision: editing.revision
      })
      return {
        state: State.cases.Saving.make({ draft: editing.draft, edit }),
        intents: [Intent.cases.Save.make({ edit }), Intent.cases.Move.make({ leave })]
      }
    }
  })
)

// The editor a refused save reopens on: the edit's before and revision, the problem cleared.
const reopened: {
  (draft: string): (refused: State.Refused) => State.Editing
  (refused: State.Refused, draft: string): State.Editing
} = dual(2, (refused: State.Refused, draft: string): State.Editing =>
  State.cases.Editing.make({ draft, problem: O.none(), before: refused.edit.before, revision: refused.edit.revision })
)

const stepOf: {
  (state: State, message: Message): (cell: CellAt) => Step
  (cell: CellAt, state: State, message: Message): Step
} = dual(3, (cell: CellAt, state: State, message: Message): Step =>
  State.match(state, {
    Reading: () =>
      Message.guards.Opened(message)
        ? {
            state: State.cases.Editing.make({
              draft: message.text,
              problem: O.none(),
              before: message.before,
              revision: message.revision
            }),
            intents: []
          }
        : unchanged(state),
    Editing: (editing) =>
      Message.match(message, {
        Opened: () => unchanged(state),
        Typed: ({ text }) => ({ state: { ...editing, draft: text, problem: O.none() }, intents: [] }),
        Confirmed: ({ reading: read, leave }) => confirmIn(cell, editing, read, leave),
        Abandoned: () => reading,
        Answered: () => unchanged(state),
        KeptMine: () => unchanged(state),
        TookStored: () => unchanged(state)
      }),
    Saving: (saving) =>
      Message.guards.Answered(message)
        ? SaveAnswer.match(message.answer, {
            Saved: ({ saved }) => ({
              state: initial,
              intents: [Intent.cases.Log.make({ saved: SavedEdit.make(Struct.assign(saving.edit, { saved })) })]
            }),
            Refused: ({ refusal, problem }) => ({
              state: State.cases.Refused.make({ draft: saving.draft, edit: saving.edit, refusal, problem }),
              intents: []
            }),
            // Someone else wrote the very value sent: nothing is left to choose, and this save wrote nothing.
            ChangedMeanwhile: ({ stored, revision }) =>
              sameValue(stored, saving.edit.after)
                ? reading
                : {
                    state: State.cases.Conflicted.make({ draft: saving.draft, edit: saving.edit, stored, revision }),
                    intents: []
                  }
          })
        : unchanged(state),
    Refused: (refused) =>
      Message.match(message, {
        Opened: () => unchanged(state),
        Typed: ({ text }) =>
          retries(refused.refusal) ? { state: reopened(refused, text), intents: [] } : unchanged(state),
        Confirmed: ({ reading: read, leave }) =>
          retries(refused.refusal) && !Leave.is.Away(leave)
            ? confirmIn(cell, reopened(refused, refused.draft), read, leave)
            : unchanged(state),
        Abandoned: () => reading,
        Answered: () => unchanged(state),
        KeptMine: () => unchanged(state),
        TookStored: () => unchanged(state)
      }),
    Conflicted: (conflicted) =>
      Message.match(message, {
        Opened: () => unchanged(state),
        Typed: () => unchanged(state),
        Confirmed: () => unchanged(state),
        Abandoned: () => reading,
        Answered: () => unchanged(state),
        // The value they chose to replace is the before, so the undo of this save puts the other person's back. When
        // the stored value is already theirs, nothing is left to send.
        KeptMine: () => {
          if (sameValue(conflicted.stored, conflicted.edit.after)) return reading
          const edit = CellEdit.make({
            row: cell.row,
            property: cell.property,
            before: conflicted.stored,
            after: conflicted.edit.after,
            revision: conflicted.revision
          })
          return {
            state: State.cases.Saving.make({ draft: conflicted.draft, edit }),
            intents: [Intent.cases.Save.make({ edit })]
          }
        },
        TookStored: () => reading
      })
  })
)

/**
 * One step of a cell's editing: the next state and the work it asks for. Pure.
 *
 * **Details**
 *
 * - Reading: only Opened acts, opening on the cell's value, its text and the row's revision. A second Enter on a cell
 *   that is saving neither reopens it nor loses its save.
 * - Editing: Typed changes the draft and clears the problem. Confirmed with a draft that does not read stays open
 *   with the problem and does not move (Tab with a wrong value does not leave the cell); with the opened value it
 *   closes and moves; with any other value it sends a save at the opened revision and moves, in the same step.
 *   Abandoned closes.
 * - Saving: only Answered acts. Saved logs the stored edit; a refusal keeps the draft; ChangedMeanwhile keeps the
 *   person's value beside the stored one, unless the stored one is the very value sent. No answer moves focus: Tab
 *   moves focus when the person presses it, not when the source replies.
 * - Refused: for Invalid and Unavailable, typing reopens the editor on the edit's before and revision, and a confirm
 *   (by a key, never by focus leaving) acts as in Editing; for NotAllowed and Gone, typing and confirming do nothing.
 *   Abandoned closes.
 * - Conflicted: KeptMine sends the person's value with the stored value as its before, at the stored revision (and
 *   closes with nothing sent when the stored value is already theirs); TookStored and Abandoned close.
 *
 * Focus leaving the editor (`Away`) confirms only in Editing, so a blur that follows Escape arrives in Reading and does
 * nothing.
 *
 * @category rules
 */
export const update: {
  (cell: CellAt, message: Message): (state: State) => Step
  (state: State, cell: CellAt, message: Message): Step
} = dual(3, (state: State, cell: CellAt, message: Message): Step => stepOf(cell, state, message))
