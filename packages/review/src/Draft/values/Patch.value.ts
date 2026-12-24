/**
 * Describes the decision one press applies to one row.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CellText } from "./CellText.value.ts"
import { ColumnKey } from "./ColumnKey.value.ts"

/**
 * What one press can do to one row
 *
 * **Details**
 *
 * The six things one press can do to one row.
 *
 * @see {@link PatchKind.Encoded} for the input alternatives including `"Accept"` and `"Edit"`
 * @category models
 */
export const PatchKind = LiteralKit(["Accept", "Edit", "LeaveOut", "Keep", "PutBack", "Revert"]).pipe(
  $I.annotate("PatchKind", { description: "What one press can do to one row" })
)

export type PatchKind = typeof PatchKind.Type
export declare namespace PatchKind {
  /**
   * The encoded value of `PatchKind`, written out.
   *
   * @see {@link PatchKind} for the schema that distinguishes the cases including `"Accept"` and `"Edit"`
   * @category models
   */
  export type Encoded = "Accept" | "Edit" | "LeaveOut" | "Keep" | "PutBack" | "Revert"
}

const patchColumn = ColumnKey.pipe(S.annotateKey({ description: "The column of the fix or of the typed value" }))

/**
 * What one press did to one row
 *
 * **Details**
 *
 * What one press did to one row, read from the press and never from the row's later state: an `Accept` says whether
 * it also put an undone rule fix back in force (`lift`), because the rows a screen draws change with the decisions
 * and would answer that differently later. Branch with `Patch.match`.
 *
 * @see {@link Patch.Encoded} for the input alternatives including `Accept.Encoded` and `Edit.Encoded`
 * @category models
 */
export const Patch = PatchKind.toTaggedUnion("kind")({
  Accept: {
    column: patchColumn,
    lift: S.Boolean.pipe(S.annotateKey({ description: "True when it also puts an undone rule fix back in force" }))
  },
  Edit: { column: patchColumn, value: CellText.pipe(S.annotateKey({ description: "The value the person gave" })) },
  LeaveOut: {},
  Keep: {},
  PutBack: {},
  Revert: { column: patchColumn }
}).pipe(
  $I.annotate("Patch", { description: "What one press did to one row" }),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema),
    is: S.is(schema)
  }))
)

export type Patch = typeof Patch.Type
export declare namespace Patch {
  /**
   * The proposed fix taken, and whether an undone rule fix was put back in force with it.
   *
   * @category models
   */
  export type Accept = Extract<Patch, { readonly kind: "Accept" }>
  /**
   * A value the person gave.
   *
   * @category models
   */
  export type Edit = Extract<Patch, { readonly kind: "Edit" }>
  /**
   * The row left out.
   *
   * @category models
   */
  export type LeaveOut = Extract<Patch, { readonly kind: "LeaveOut" }>
  /**
   * The row kept over its copies.
   *
   * @category models
   */
  export type Keep = Extract<Patch, { readonly kind: "Keep" }>
  /**
   * The row put back.
   *
   * @category models
   */
  export type PutBack = Extract<Patch, { readonly kind: "PutBack" }>
  /**
   * One fix taken out of force.
   *
   * @category models
   */
  export type Revert = Extract<Patch, { readonly kind: "Revert" }>
  /**
   * The encoded form accepted by the `Patch` schema.
   *
   * @see {@link Patch} for the schema that distinguishes the cases including `Accept.Encoded` and `Edit.Encoded`
   * @category models
   */
  export type Encoded =
    | Accept.Encoded
    | Edit.Encoded
    | LeaveOut.Encoded
    | Keep.Encoded
    | PutBack.Encoded
    | Revert.Encoded
  /**
   * The serialized Accept case of Patch, available as `Encoded`.
   *
   * @category models
   */
  export namespace Accept {
    /**
     * The `Accept` case of `Patch` in its serialized form, with `column`, `lift`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Accept"
      readonly column: ColumnKey.Encoded
      readonly lift: boolean
    }
  }
  /**
   * The serialized Edit case of Patch, available as `Encoded`.
   *
   * @category models
   */
  export namespace Edit {
    /**
     * The `Edit` case of `Patch` in its serialized form, with `column`, `value`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Edit"
      readonly column: ColumnKey.Encoded
      readonly value: CellText.Encoded
    }
  }
  /**
   * The serialized LeaveOut case of Patch, available as `Encoded`.
   *
   * @category models
   */
  export namespace LeaveOut {
    /**
     * The `LeaveOut` case of `Patch` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "LeaveOut"
    }
  }
  /**
   * The serialized Keep case of Patch, available as `Encoded`.
   *
   * @category models
   */
  export namespace Keep {
    /**
     * The `Keep` case of `Patch` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Keep"
    }
  }
  /**
   * The serialized PutBack case of Patch, available as `Encoded`.
   *
   * @category models
   */
  export namespace PutBack {
    /**
     * The `PutBack` case of `Patch` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "PutBack"
    }
  }
  /**
   * The serialized Revert case of Patch, available as `Encoded`.
   *
   * @category models
   */
  export namespace Revert {
    /**
     * The `Revert` case of `Patch` in its serialized form, with `column`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Revert"
      readonly column: ColumnKey.Encoded
    }
  }
}
