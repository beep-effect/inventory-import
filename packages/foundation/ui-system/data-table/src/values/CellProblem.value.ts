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
 * A cell a kit did not take.
 *
 * **Details**
 *
 * What a kit could not take of the cells it was given. Every kit is tested to have none.
 *
 * @see {@link CellProblem.Encoded} for the input alternatives including `CellShapeRefused.Encoded` and `CellNamedTwice.Encoded`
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

export type CellProblem = typeof CellProblem.Type

export declare namespace CellProblem {
  /**
   * A cell whose schema the adapter refused.
   *
   * @category models
   */
  export type CellShapeRefused = Extract<CellProblem, { readonly _tag: "CellShapeRefused" }>
  /**
   * The forms of a `CellShapeRefused` problem outside the program.
   *
   * @category models
   */
  export namespace CellShapeRefused {
    /**
     * `CellShapeRefused` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CellShapeRefused"
      readonly cell: CellName.Encoded
      readonly fields: readonly [UntypedField.Encoded, ...ReadonlyArray<UntypedField.Encoded>]
    }
  }
  /**
   * A second cell of a name already taken.
   *
   * @category models
   */
  export type CellNamedTwice = Extract<CellProblem, { readonly _tag: "CellNamedTwice" }>
  /**
   * The forms of a `CellNamedTwice` problem outside the program.
   *
   * @category models
   */
  export namespace CellNamedTwice {
    /**
     * `CellNamedTwice` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CellNamedTwice"
      readonly cell: CellName.Encoded
    }
  }
  /**
   * A cell under a name that is not a cell's name.
   *
   * @category models
   */
  export type NotACellName = Extract<CellProblem, { readonly _tag: "NotACellName" }>
  /**
   * The forms of a `NotACellName` problem outside the program.
   *
   * @category models
   */
  export namespace NotACellName {
    /**
     * `NotACellName` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotACellName"
      readonly name: string
    }
  }
  /**
   * `CellProblem` on the wire.
   *
   * @see {@link CellProblem} for the schema that distinguishes the cases including `CellShapeRefused.Encoded` and `CellNamedTwice.Encoded`
   * @category models
   */
  export type Encoded = CellShapeRefused.Encoded | CellNamedTwice.Encoded | NotACellName.Encoded
}
