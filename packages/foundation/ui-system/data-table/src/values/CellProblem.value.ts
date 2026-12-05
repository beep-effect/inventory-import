/**
 * Why a named cell could not be drawn.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { CellName } from "@beep/table-schema/TableDefinition"
import { UntypedField } from "@beep/table-schema/UntypedField.schema"

import { $I } from "../internal/identity.ts"

/**
 * What a kit could not take of the cells it was given. Every kit is tested to have none.
 *
 * @category models
 */
export const CellProblem = S.TaggedUnion({
  /**
   * A cell whose value schema, or a field it reads, the adapter cannot give a property type: it is not registered.
   * Give the cell a schema a column can hold.
   */
  CellShapeRefused: {
    cell: CellName.pipe(S.annotateKey({ description: "The name the cell was given" })),
    fields: UntypedField.pipe(
      S.NonEmptyArray,
      S.annotateKey({ description: "What the adapter refused, each path starting at the cell's name" })
    )
  },
  /** A second cell under a name already taken: the first stays. Rename one of the two. */
  CellNamedTwice: {
    cell: CellName.pipe(S.annotateKey({ description: "The name two cells were given" }))
  },
  /** A cell under a name that is not a cell's name (PascalCase): it is not registered. Rename it. */
  NotACellName: {
    name: S.String.pipe(S.annotateKey({ description: "The name as given" }))
  }
}).pipe($I.annotate("CellProblem", { description: "A cell a kit did not take." }))

/**
 * Runtime type of {@link CellProblem}.
 *
 * @category models
 */
export type CellProblem = typeof CellProblem.Type

/**
 * Each case of {@link CellProblem}, and its encoded value written out.
 *
 * @category type-level
 */
export declare namespace CellProblem {
  /** A cell whose schema the adapter refused. */
  export type CellShapeRefused = Extract<CellProblem, { readonly _tag: "CellShapeRefused" }>
  export namespace CellShapeRefused {
    export interface Encoded {
      readonly _tag: "CellShapeRefused"
      readonly cell: CellName.Encoded
      readonly fields: readonly [UntypedField.Encoded, ...ReadonlyArray<UntypedField.Encoded>]
    }
  }
  /** A second cell of a name already taken. */
  export type CellNamedTwice = Extract<CellProblem, { readonly _tag: "CellNamedTwice" }>
  export namespace CellNamedTwice {
    export interface Encoded {
      readonly _tag: "CellNamedTwice"
      readonly cell: CellName.Encoded
    }
  }
  /** A cell under a name that is not a cell's name. */
  export type NotACellName = Extract<CellProblem, { readonly _tag: "NotACellName" }>
  export namespace NotACellName {
    export interface Encoded {
      readonly _tag: "NotACellName"
      readonly name: string
    }
  }
  export type Encoded = CellShapeRefused.Encoded | CellNamedTwice.Encoded | NotACellName.Encoded
}
