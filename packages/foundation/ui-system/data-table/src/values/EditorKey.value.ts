/**
 * The keys of editing a value in its cell, as data: the keys the grid reads while reading (its own, F2 and undo), who
 * is looking and which columns edit, what a key does with editing in play, and the keys an open editor reads.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { GridCell, GridIntent, GridKey } from "./GridState.value.ts"
import { Leave } from "./Leave.value.ts"

/**
 * A key the grid reads while no editor is open.
 *
 * **Details**
 *
 * A key the grid reads while no editor is open: one of the grid's own (`Grid`), F2, or undo (Ctrl+Z or Cmd+Z).
 *
 * @see {@link EditKey.Encoded} for the input alternatives including `Grid.Encoded` and `F2.Encoded`
 * @see {@link EditorKey} for the keys handled inside the editor
 * @category models
 */
export const EditKey = S.TaggedUnion({
  Grid: { key: GridKey.pipe(S.annotateKey({ description: "One of the grid's own keys." })) },
  F2: {},
  Undo: {}
}).pipe($I.annotate("EditKey", { description: "A key the grid reads while no editor is open." }))

export type EditKey = typeof EditKey.Type

export declare namespace EditKey {
  /**
   * One of the grid's own keys.
   *
   * @category models
   */
  export type Grid = Extract<EditKey, { readonly _tag: "Grid" }>
  /**
   * Encoded forms of {@link Grid}.
   *
   * @category models
   */
  export namespace Grid {
    /**
     * Encoded form of {@link Grid}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Grid"
      readonly key: GridKey.Encoded
    }
  }
  /**
   * F2.
   *
   * @category models
   */
  export type F2 = Extract<EditKey, { readonly _tag: "F2" }>
  /**
   * Encoded forms of {@link F2}.
   *
   * @category models
   */
  export namespace F2 {
    /**
     * Encoded form of {@link F2}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "F2"
    }
  }
  /**
   * Ctrl+Z or Cmd+Z.
   *
   * @category models
   */
  export type Undo = Extract<EditKey, { readonly _tag: "Undo" }>
  /**
   * Encoded forms of {@link Undo}.
   *
   * @category models
   */
  export namespace Undo {
    /**
     * Encoded form of {@link Undo}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Undo"
    }
  }
  /**
   * Encoded form of {@link EditKey}.
   *
   * @see {@link EditKey} for the schema that distinguishes the cases including `Grid.Encoded` and `F2.Encoded`
   * @category models
   */
  export type Encoded = Grid.Encoded | F2.Encoded | Undo.Encoded
}

/**
 * Who is looking at the table, and which columns edit.
 *
 * **Details**
 *
 * Who is looking at the table: a viewer, given no write service, or an editor, with the ids of the columns that
 * edit.
 *
 * @see {@link EditAccess.Encoded} for the input alternatives `Viewer.Encoded` and `Editor.Encoded`
 * @category models
 */
export const EditAccess = S.TaggedUnion({
  Viewer: {},
  Editor: {
    edits: S.Array(S.String.annotateKey({ description: "A column's id." })).pipe(
      S.annotateKey({ description: "The columns whose values change in their cells." })
    )
  }
}).pipe($I.annotate("EditAccess", { description: "Who is looking at the table, and which columns edit." }))

export type EditAccess = typeof EditAccess.Type

export declare namespace EditAccess {
  /**
   * A person who reads.
   *
   * @category models
   */
  export type Viewer = Extract<EditAccess, { readonly _tag: "Viewer" }>
  /**
   * Encoded forms of {@link Viewer}.
   *
   * @category models
   */
  export namespace Viewer {
    /**
     * Encoded form of {@link Viewer}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Viewer"
    }
  }
  /**
   * A person who edits.
   *
   * @category models
   */
  export type Editor = Extract<EditAccess, { readonly _tag: "Editor" }>
  /**
   * Encoded forms of {@link Editor}.
   *
   * @category models
   */
  export namespace Editor {
    /**
     * Encoded form of {@link Editor}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Editor"
      readonly edits: ReadonlyArray<string>
    }
  }
  /**
   * Encoded form of {@link EditAccess}.
   *
   * @see {@link EditAccess} for the schema that distinguishes the cases `Viewer.Encoded` and `Editor.Encoded`
   * @category models
   */
  export type Encoded = Viewer.Encoded | Editor.Encoded
}

/**
 * What a key does with editing in play.
 *
 * **Details**
 *
 * What a key does with editing in play: what the grid does with it (`Grid`), open the cell's editor (`Edit`), undo
 * this visit's newest saved edit (`Undo`), or say why the column does not edit (`Explain`).
 *
 * @see {@link EditIntent.Encoded} for the input alternatives including `Grid.Encoded` and `Edit.Encoded`
 * @see {@link EditKey} for the keystrokes that produce an intent
 * @category models
 */
export const EditIntent = S.TaggedUnion({
  Grid: { intent: GridIntent.pipe(S.annotateKey({ description: "What the grid does with the key." })) },
  // The cell whose editor opens.
  Edit: { cell: GridCell },
  Undo: {},
  Explain: { column: S.String.pipe(S.annotateKey({ description: "The column that does not edit." })) }
}).pipe($I.annotate("EditIntent", { description: "What a key does with editing in play." }))

export type EditIntent = typeof EditIntent.Type

export declare namespace EditIntent {
  /**
   * What the grid does with the key.
   *
   * @category models
   */
  export type Grid = Extract<EditIntent, { readonly _tag: "Grid" }>
  /**
   * Encoded forms of {@link Grid}.
   *
   * @category models
   */
  export namespace Grid {
    /**
     * Encoded form of {@link Grid}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Grid"
      readonly intent: GridIntent.Encoded
    }
  }
  /**
   * The cell's editor opens.
   *
   * @category models
   */
  export type Edit = Extract<EditIntent, { readonly _tag: "Edit" }>
  /**
   * Encoded forms of {@link Edit}.
   *
   * @category models
   */
  export namespace Edit {
    /**
     * Encoded form of {@link Edit}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Edit"
      readonly cell: GridCell.Encoded
    }
  }
  /**
   * This visit's newest saved edit is undone.
   *
   * @category models
   */
  export type Undo = Extract<EditIntent, { readonly _tag: "Undo" }>
  /**
   * Encoded forms of {@link Undo}.
   *
   * @category models
   */
  export namespace Undo {
    /**
     * Encoded form of {@link Undo}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Undo"
    }
  }
  /**
   * The line says why the column does not edit.
   *
   * @category models
   */
  export type Explain = Extract<EditIntent, { readonly _tag: "Explain" }>
  /**
   * Encoded forms of {@link Explain}.
   *
   * @category models
   */
  export namespace Explain {
    /**
     * Encoded form of {@link Explain}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Explain"
      readonly column: string
    }
  }
  /**
   * Encoded form of {@link EditIntent}.
   *
   * @see {@link EditIntent} for the schema that distinguishes the cases including `Grid.Encoded` and `Edit.Encoded`
   * @category models
   */
  export type Encoded = Grid.Encoded | Edit.Encoded | Undo.Encoded | Explain.Encoded
}

/**
 * A key an open editor reads.
 *
 * **Details**
 *
 * A key an open editor reads: confirm the draft or the highlighted pick and leave as said (`Confirm`), leave without
 * a pick, keeping the value (`Keep`: Tab with a list open), or abandon (`Abandon`: Escape).
 *
 * @see {@link EditorKey.Encoded} for the input alternatives including `Confirm.Encoded` and `Keep.Encoded`
 * @see {@link EditKey} for the keys handled by the grid before editing
 * @category models
 */
export const EditorKey = S.TaggedUnion({
  Confirm: { leave: Leave.pipe(S.annotateKey({ description: "How the person leaves." })) },
  Keep: { leave: Leave.pipe(S.annotateKey({ description: "How the person leaves." })) },
  Abandon: {}
}).pipe($I.annotate("EditorKey", { description: "A key an open editor reads." }))

export type EditorKey = typeof EditorKey.Type

export declare namespace EditorKey {
  /**
   * Confirm and leave.
   *
   * @category models
   */
  export type Confirm = Extract<EditorKey, { readonly _tag: "Confirm" }>
  /**
   * Encoded forms of {@link Confirm}.
   *
   * @category models
   */
  export namespace Confirm {
    /**
     * Encoded form of {@link Confirm}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Confirm"
      readonly leave: Leave.Encoded
    }
  }
  /**
   * Leave without a pick.
   *
   * @category models
   */
  export type Keep = Extract<EditorKey, { readonly _tag: "Keep" }>
  /**
   * Encoded forms of {@link Keep}.
   *
   * @category models
   */
  export namespace Keep {
    /**
     * Encoded form of {@link Keep}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Keep"
      readonly leave: Leave.Encoded
    }
  }
  /**
   * Abandon.
   *
   * @category models
   */
  export type Abandon = Extract<EditorKey, { readonly _tag: "Abandon" }>
  /**
   * Encoded forms of {@link Abandon}.
   *
   * @category models
   */
  export namespace Abandon {
    /**
     * Encoded form of {@link Abandon}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Abandon"
    }
  }
  /**
   * Encoded form of {@link EditorKey}.
   *
   * @see {@link EditorKey} for the schema that distinguishes the cases including `Confirm.Encoded` and `Keep.Encoded`
   * @category models
   */
  export type Encoded = Confirm.Encoded | Keep.Encoded | Abandon.Encoded
}
