/**
 * A cell registered under a name: the schema of the value it draws, its guard, the cell, its words, and the other
 * fields of the row it reads beside its value, if any. A kit holds named cells (`Kit.withCells`), and a definition
 * names one where a column is drawn by more than its type's cell: "Code", "CommaList", "AddedBy".
 *
 * Decision a-named-cell-declares-the-fields-it-reads: a cell that reads more than its value says which fields, so the
 * check can refuse a column whose row lacks one.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"

import * as React from "react"

import { CellName } from "@beep/table-schema/TableDefinition"
import { UntypedField } from "@beep/table-schema/UntypedField.schema"

import { $I } from "../internal/identity.ts"
import type { CellProps, Component } from "./Kit.ts"
import type { PropertyDescription } from "./Metadata.ts"

/**
 * What a named cell that reads other fields receives: its value, its property, and those fields of the row, typed by
 * what it declared. Never the whole row.
 *
 * @category models
 */
export interface CellReadingProps<A, Fields> extends CellProps<A> {
  readonly fields: Fields
}

class NoCellFields extends S.Opaque<NoCellFields, { readonly brand: unique symbol }>()(
  S.Struct({}).pipe($I.annotate("NoCellFields", { description: "A cell that depends only on its own value." }))
) {}

const noFields = NoCellFields.ast

/**
 * A cell registered under a name. Made only by {@link NamedCell.of} and {@link NamedCell.reading}, so its value's type
 * is checked against its cell where it is written, and afterwards held behind its schema's guard: the kit keeps many
 * in one map with no cast. Covariant in `A`, so a kit's names can say which present values each cell draws.
 *
 * @category models
 */
export class NamedCell<A> {
  #namedCell() {
    // Its presence identifies instances in the static guard.
  }
  /** The schema of the value the cell draws, on its decoded side: the kit classifies it to the property type it fits. */
  readonly schema: S.Codec<A, unknown>
  /** The schema's own guard, built once: a value that is no `A` never reaches the cell. */
  readonly isValue: (input: unknown) => input is A
  /** The schema of the other fields the cell reads. Empty for a cell of its value alone. */
  readonly reads: SchemaAST.Objects
  /**
   * The cell drawn for a value and its row: `None` when the value is no `A` or the row lacks a field the cell reads,
   * so the column says a mismatch rather than guessing.
   */
  readonly element: {
    (property: PropertyDescription, row: unknown): (value: unknown) => O.Option<React.ReactElement>
    (value: unknown, property: PropertyDescription, row: unknown): O.Option<React.ReactElement>
  }
  /** The words a value reads in, where the cell says it in words: `None` for a value that is no `A`. */
  readonly words: O.Option<(value: unknown) => O.Option<string>>
  private constructor(
    schema: S.Codec<A, unknown>,
    isValue: (input: unknown) => input is A,
    reads: SchemaAST.Objects,
    element: (value: unknown, property: PropertyDescription, row: unknown) => O.Option<React.ReactElement>,
    words: O.Option<(value: A) => string>
  ) {
    this.schema = schema
    this.isValue = isValue
    this.reads = reads
    this.element = dual(3, element)
    this.words = O.map(
      words,
      (say) =>
        (value: unknown): O.Option<string> =>
          isValue(value) ? O.some(say(value)) : O.none()
    )
  }

  /** Whether a value is a `NamedCell` made here. */
  static readonly is = (input: unknown): input is NamedCell<unknown> => P.isReadonlyObject(input) && #namedCell in input

  /**
   * A cell of its value alone: `NamedCell.of(S.String, Cell.Code)`. The cell receives the schema's decoded type.
   *
   * @example NamedCell.of(S.Array(S.String), CommaList) // a list of texts in one comma line
   */
  static readonly of: {
    <A>(cell: Component<CellProps<A>>, words?: (value: A) => string): (schema: S.Codec<A, unknown>) => NamedCell<A>
    <A>(
      schema: S.Codec<A, unknown>,
      cell: Component<CellProps<NoInfer<A>>>,
      words?: (value: NoInfer<A>) => string
    ): NamedCell<A>
  } = dual(
    (args) => S.isSchema(args[0]),
    <A>(
      schema: S.Codec<A, unknown>,
      cell: Component<CellProps<NoInfer<A>>>,
      words?: (value: NoInfer<A>) => string
    ): NamedCell<A> => {
      const isValue: (input: unknown) => input is A = S.is(schema)
      return new NamedCell(
        schema,
        isValue,
        noFields,
        (value, property) => (isValue(value) ? O.some(React.createElement(cell, { value, property })) : O.none()),
        O.fromUndefinedOr(words)
      )
    }
  )

  /**
   * A cell that reads other fields of its row beside its value: `NamedCell.reading({ createdBy: S.String },
   * S.DateTimeUtc, AddedBy)`. The cell receives the declared fields alone, decoded from the row; a row that lacks one,
   * or holds it as another type, draws a mismatch, and the definition's check refuses such a column beforehand.
   */
  static readonly reading: {
    <const Fields extends S.Struct.Fields, A>(
      schema: S.Codec<A, unknown>,
      cell: Component<CellReadingProps<NoInfer<A>, S.Struct.Type<Fields>>>,
      words?: (value: NoInfer<A>) => string
    ): (fields: Fields) => NamedCell<A>
    <const Fields extends S.Struct.Fields, A>(
      fields: Fields,
      schema: S.Codec<A, unknown>,
      cell: Component<CellReadingProps<NoInfer<A>, S.Struct.Type<NoInfer<Fields>>>>,
      words?: (value: NoInfer<A>) => string
    ): NamedCell<A>
  } = dual(
    (args) => !S.isSchema(args[0]),
    <const Fields extends S.Struct.Fields, A>(
      fields: Fields,
      schema: S.Codec<A, unknown>,
      cell: Component<CellReadingProps<NoInfer<A>, S.Struct.Type<NoInfer<Fields>>>>,
      words?: (value: NoInfer<A>) => string
    ): NamedCell<A> => {
      const isValue: (input: unknown) => input is A = S.is(schema)
      const projected = S.toType(S.Struct(fields))
      const readFields = S.decodeUnknownOption(projected)
      return new NamedCell(
        schema,
        isValue,
        projected.ast,
        (value, property, row) =>
          isValue(value)
            ? O.map(readFields(row), (read) => React.createElement(cell, { value, property, fields: read }))
            : O.none(),
        O.fromUndefinedOr(words)
      )
    }
  )
}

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
