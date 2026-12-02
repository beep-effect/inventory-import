/**
 * `Patch`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"
import { CellText } from "./CellText.value.ts"
import { ColumnKey } from "./ColumnKey.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** The six things one press can do to one row. */
export const PatchKind = LiteralKit(["accept", "edit", "leaveOut", "keep", "putBack", "revert"]).pipe(
  $I.annoteSchema("PatchKind", { description: "What one press can do to one row" })
)

/** The decoded value of `PatchKind`. */
export type PatchKind = typeof PatchKind.Type
/** The encoded value of `PatchKind`, written out. */
export declare namespace PatchKind {
  export type Encoded = "accept" | "edit" | "leaveOut" | "keep" | "putBack" | "revert"
}

const patchColumn = ColumnKey.pipe(S.annotateKey({ description: "The column of the fix or of the typed value" }))

/**
 * What one press did to one row, read from the press and never from the row's later state: an `accept` says whether
 * it also put an undone rule fix back in force (`lift`), because the rows a screen draws change with the decisions
 * and would answer that differently later. Branch with `Patch.match`.
 */
export const Patch = PatchKind.toTaggedUnion("kind")({
  accept: {
    column: patchColumn,
    lift: S.Boolean.pipe(S.annotateKey({ description: "True when it also puts an undone rule fix back in force" }))
  },
  edit: { column: patchColumn, value: CellText.pipe(S.annotateKey({ description: "The value the person gave" })) },
  leaveOut: {},
  keep: {},
  putBack: {},
  revert: { column: patchColumn }
}).pipe($I.annoteSchema("Patch", { description: "What one press did to one row" }))

/** The decoded value of `Patch`. */
export type Patch = typeof Patch.Type
/** Each case of `Patch`, and `Patch` as it is encoded. */
export declare namespace Patch {
  /** The proposed fix taken, and whether an undone rule fix was put back in force with it. */
  export type Accept = Extract<Patch, { readonly kind: "accept" }>
  /** A value the person gave. */
  export type Edit = Extract<Patch, { readonly kind: "edit" }>
  /** The row left out. */
  export type LeaveOut = Extract<Patch, { readonly kind: "leaveOut" }>
  /** The row kept over its copies. */
  export type Keep = Extract<Patch, { readonly kind: "keep" }>
  /** The row put back. */
  export type PutBack = Extract<Patch, { readonly kind: "putBack" }>
  /** One fix taken out of force. */
  export type Revert = Extract<Patch, { readonly kind: "revert" }>
  export type Encoded =
    | Accept.Encoded
    | Edit.Encoded
    | LeaveOut.Encoded
    | Keep.Encoded
    | PutBack.Encoded
    | Revert.Encoded
  export namespace Accept {
    export interface Encoded {
      readonly kind: "accept"
      readonly column: ColumnKey.Encoded
      readonly lift: boolean
    }
  }
  export namespace Edit {
    export interface Encoded {
      readonly kind: "edit"
      readonly column: ColumnKey.Encoded
      readonly value: CellText.Encoded
    }
  }
  export namespace LeaveOut {
    export interface Encoded {
      readonly kind: "leaveOut"
    }
  }
  export namespace Keep {
    export interface Encoded {
      readonly kind: "keep"
    }
  }
  export namespace PutBack {
    export interface Encoded {
      readonly kind: "putBack"
    }
  }
  export namespace Revert {
    export interface Encoded {
      readonly kind: "revert"
      readonly column: ColumnKey.Encoded
    }
  }
}
