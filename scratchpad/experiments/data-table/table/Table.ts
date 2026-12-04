/**
 * The table: a metadata value, a kit, and the columns a screen names, each resolved once. Only the fields a table
 * names are columns; a run-time table shows every property of its object type, on the same path.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"
import * as O from "effect/Option"

import type { ObjectType } from "../core/ObjectType/ObjectType.model.ts"
import type { Kit } from "./Kit.ts"
import type { ColumnName, DynamicRow, Present } from "./Metadata.ts"
import { Metadata } from "./Metadata.ts"
import type { Override, ResolvedColumn } from "./Resolve.ts"
import { resolve, resolveReader } from "./Resolve.ts"

type Repeated<Names extends ReadonlyArray<string>, Seen extends string = never> = Names extends readonly [
  infer Head extends string,
  ...infer Rest extends ReadonlyArray<string>
]
  ? (Head extends Seen ? Head : never) | Repeated<Rest, Seen | Head>
  : never

/**
 * The names, each one that appears twice replaced by a sentence the checker prints: "sku is named twice".
 *
 * @category type-level
 * @since 0.0.0
 */
export type Once<Names extends ReadonlyArray<string>> = {
  readonly [I in keyof Names]: Names[I] extends Repeated<Names> ? `${Names[I]} is named twice` : Names[I]
}

/**
 * A table: the metadata, the kit, and its columns resolved in the order named. A plain value.
 *
 * @category models
 * @since 0.0.0
 */
export interface Table<Row, Names extends ReadonlyArray<ColumnName<Row>>> {
  readonly metadata: Metadata<Row>
  readonly kit: Kit
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  /** Refines one named column on this screen; its cell receives `Row[K]` with absence removed. */
  readonly column: <K extends Names[number]>(name: K, override: Override<Present<Row[K]>>) => Table<Row, Names>
}

/**
 * A table before its columns are named.
 *
 * @category models
 * @since 0.0.0
 */
export interface TableSource<Row> {
  /** Names the columns, in order: at least one, each once, each a name the row has. */
  readonly columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
    ...names: Once<Names>
  ) => Table<Row, Names>
}

const makeTable = <Row, Names extends ReadonlyArray<ColumnName<Row>>>(
  metadata: Metadata<Row>,
  kit: Kit,
  columns: ReadonlyArray<ResolvedColumn<Row>>
): Table<Row, Names> => ({
  metadata,
  kit,
  columns,
  column: (name, override) =>
    makeTable(
      metadata,
      kit,
      A.map(columns, (column) => (column.property.name === name ? resolve(kit, metadata, name, override) : column))
    )
})

const resolveNamed = <Row>(
  metadata: Metadata<Row>,
  kit: Kit,
  names: ReadonlyArray<string>
): Array<ResolvedColumn<Row>> =>
  A.flatMap(names, (name) =>
    O.toArray(
      O.map(
        A.findFirst(metadata.ordered, (reader) => reader.name === name),
        (reader) => resolveReader(kit, reader, {})
      )
    )
  )

/**
 * Makes tables: `of` for a known row's metadata, `fromMetadata` for an object type known only at run time.
 *
 * @category constructors
 * @since 0.0.0
 */
export const Table = {
  /** The one path, for a known row's metadata and a run-time one alike. */
  of: <Row>(metadata: Metadata<Row>, kit: Kit): TableSource<Row> => ({
    columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
      ...names: Once<Names>
    ): Table<Row, Names> => {
      const listed: ReadonlyArray<string> = names
      return makeTable<Row, Names>(metadata, kit, resolveNamed(metadata, kit, listed))
    }
  }),

  /** A table whose columns are known only at run time: every property of the object type, in its record's order. */
  fromMetadata: (objectType: ObjectType, kit: Kit): Table<DynamicRow, ReadonlyArray<string>> => {
    const metadata = Metadata.fromObjectType(objectType)
    return makeTable(
      metadata,
      kit,
      resolveNamed(
        metadata,
        kit,
        A.map(metadata.ordered, (reader) => reader.name)
      )
    )
  }
}
