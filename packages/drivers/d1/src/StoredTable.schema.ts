/**
 * What a stored table is, as data a table's declaration and a database can both be read into and compared: its
 * columns, primary key, foreign keys, indexes, unique constraints, checks and whether it has a rowid. A Drizzle table
 * is read into it by `declaredShape` (`@beep/d1/DrizzleShape`), a table of a test database by `D1Test.storedShape`
 * (`@beep/d1/D1Test`), so a host's test proves its table files declare what its migrations build.
 *
 * **Details**
 *
 * The rules not to break: every name is the stored name, as written, and every piece of SQL text (a default, a check,
 * an index expression) decodes to one written form (`SqlText`), and every word SQLite reads without regard to case to
 * upper case (`SqlWord`), so the same table read from either side decodes to the same value. Both readers build the
 * shape and decode it. A unique constraint has no name here, because SQLite keeps none for it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"
import { sqlText } from "./internal/sqlText.ts"

/**
 * A word SQLite reads without regard to case, upper-cased
 *
 * **Details**
 *
 * A name SQLite reads without regard to case (a declared type, a collation, a foreign key's action), upper-cased as
 * it is decoded, so `text` and `TEXT` are one type.
 *
 * @see {@link SqlWord.Encoded} for the sql word supplied as a string
 * @category models
 */
export const SqlWord = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("SqlWord", { description: "A word SQLite reads without regard to case, upper-cased" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type SqlWord = typeof SqlWord.Type

export declare namespace SqlWord {
  /**
   * A case-insensitive word before the stored-table normalizer folds its case.
   *
   * @see {@link SqlWord} for the schema that converts a SQL word to uppercase
   * @category models
   */
  export type Encoded = string
}

/**
 * A piece of SQL in one written form
 *
 * **Details**
 *
 * A piece of SQL (a default, a check's condition, an index expression) in one written form as it is decoded: comments
 * out, quoted text preserved, spacing made one form, string literals kept exactly. The same SQL written by drizzle and
 * stored by SQLite decodes to the same text.
 *
 * @see {@link SqlText.Encoded} for the sql text supplied as a string
 * @category models
 */
export const SqlText = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform(sqlText([])),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("SqlText", { description: "A piece of SQL in one written form" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type SqlText = typeof SqlText.Type

export declare namespace SqlText {
  /**
   * The SQL expression before comments and spacing are normalized.
   *
   * @see {@link SqlText} for the schema that normalizes the spelling of SQL text
   * @category models
   */
  export type Encoded = string
}

/**
 * One column of a stored table
 *
 * **Details**
 *
 * One column: its stored name, its declared type upper-cased (SQLite reads a type without regard to case), whether it
 * refuses NULL, its default as SQL text, and its place in the primary key (0: not in it).
 *
 * {@link SqlWord} normalizes the declared type and {@link SqlText} normalizes the default expression.
 *
 * @see {@link StoredColumn.Encoded} for fields such as `name` and `type`
 * @category models
 */
export class StoredColumn extends S.Opaque<StoredColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The column's stored name" })),
    type: SqlWord.pipe(S.annotateKey({ description: "The declared type, upper-cased: TEXT, INTEGER, DATE, BIGINT" })),
    notNull: S.Boolean.pipe(S.annotateKey({ description: "Whether the column refuses NULL" })),
    defaultValue: SqlText.pipe(
      S.annotateKey({ description: "The default as SQL text, in its written form. None: no default" }),
      S.OptionFromNullOr
    ),
    primaryKey: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The column's place in the primary key, from 1. 0: not in the primary key" })
    )
  }).pipe($I.annotate("StoredColumn", { description: "One column of a stored table" }))
) {}

export declare namespace StoredColumn {
  /**
   * The stored column's type, nullability, default and primary-key position.
   *
   * @see {@link StoredColumn} for the schema that checks fields such as `name` and `type`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly type: string
    readonly notNull: boolean
    readonly defaultValue: string | null
    readonly primaryKey: number
  }
}

/**
 * One foreign key of a stored table
 *
 * **Details**
 *
 * One foreign key: the columns that point, the table and columns they point at, in order, and what a delete or an
 * update of the parent does.
 *
 * @see {@link StoredForeignKey.Encoded} for fields such as `columns` and `foreignTable`
 * @category models
 */
export class StoredForeignKey extends S.Opaque<StoredForeignKey, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: S.NonEmptyArray(S.String.pipe(S.annotateKey({ description: "One column that points" }))).pipe(
      S.annotateKey({ description: "The columns that point, in order" })
    ),
    foreignTable: S.String.pipe(S.annotateKey({ description: "The table pointed at" })),
    foreignColumns: S.NonEmptyArray(S.String.pipe(S.annotateKey({ description: "One column pointed at" }))).pipe(
      S.annotateKey({ description: "The columns pointed at, in the same order" })
    ),
    onDelete: SqlWord.pipe(
      S.annotateKey({ description: "What deleting the parent row does: NO ACTION unless one is named" }),
      S.withDecodingDefaultKey(Effect.succeed("NO ACTION"))
    ),
    onUpdate: SqlWord.pipe(
      S.annotateKey({ description: "What changing the parent row's key does: NO ACTION unless one is named" }),
      S.withDecodingDefaultKey(Effect.succeed("NO ACTION"))
    )
  }).pipe($I.annotate("StoredForeignKey", { description: "One foreign key of a stored table" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace StoredForeignKey {
  /**
   * The referencing columns, target and actions of a stored foreign key.
   *
   * @see {@link StoredForeignKey} for the schema that checks fields such as `columns` and `foreignTable`
   * @category models
   */
  export interface Encoded {
    readonly columns: readonly [string, ...ReadonlyArray<string>]
    readonly foreignTable: string
    readonly foreignColumns: readonly [string, ...ReadonlyArray<string>]
    readonly onDelete?: string
    readonly onUpdate?: string
  }
}

/**
 * One part of an index: a column or an expression
 *
 * **Details**
 *
 * One part of an index: a column, with its collation, or an expression, each ascending or descending. A reader builds
 * a part with its case's `make` (a column's collation is `BINARY` unless one is given), and the decode upper-cases the
 * collation and writes the expression in its one form.
 *
 * {@link SqlWord} normalizes the collation and {@link SqlText} normalizes the expression.
 *
 * @see {@link IndexPart.Encoded} for the input alternatives `Column.Encoded` and `Expression.Encoded`
 * @category models
 */
export const IndexPart = S.TaggedUnion({
  Column: {
    name: S.String.pipe(S.annotateKey({ description: "The column's stored name" })),
    collation: SqlWord.pipe(
      S.annotateKey({ description: "The collation, upper-cased: BINARY unless one is named" }),
      S.withConstructorDefault(Effect.succeed("BINARY"))
    ),
    descending: S.Boolean.pipe(S.annotateKey({ description: "Whether the index holds it in descending order" }))
  },
  Expression: {
    sql: SqlText.pipe(S.annotateKey({ description: "The expression, in its written form" })),
    descending: S.Boolean.pipe(S.annotateKey({ description: "Whether the index holds it in descending order" }))
  }
}).pipe(
  $I.annotate("IndexPart", { description: "One part of an index: a column or an expression" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type IndexPart = typeof IndexPart.Type

export declare namespace IndexPart {
  /**
   * An index part that names a stored column.
   *
   * @category models
   */
  export type Column = Extract<IndexPart, { readonly _tag: "Column" }>
  /**
   * The wire representation of an index's column part.
   *
   * @category models
   */
  export namespace Column {
    /**
     * The indexed column, its collation and whether it sorts descending.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Column"
      readonly name: string
      readonly collation: string
      readonly descending: boolean
    }
  }
  /**
   * An index part evaluated from an SQL expression.
   *
   * @category models
   */
  export type Expression = Extract<IndexPart, { readonly _tag: "Expression" }>
  /**
   * The wire representation of an index's expression part.
   *
   * @category models
   */
  export namespace Expression {
    /**
     * The indexed SQL expression and whether it sorts descending.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Expression"
      readonly sql: string
      readonly descending: boolean
    }
  }
  /**
   * An index part, either a column with collation or an SQL expression.
   *
   * @see {@link IndexPart} for the schema that distinguishes the cases `Column.Encoded` and `Expression.Encoded`
   * @category models
   */
  export type Encoded = Column.Encoded | Expression.Encoded
}

/**
 * One index made by CREATE INDEX
 *
 * **Details**
 *
 * One index made by `CREATE INDEX`: its name, whether it is unique, its parts in order, and its `WHERE` as SQL text
 * when it is partial. An index SQLite makes for a primary key or a unique constraint is not one of these.
 *
 * Each {@link IndexPart} describes a key component. The optional WHERE clause uses {@link SqlText}.
 *
 * @see {@link StoredIndex.Encoded} for fields such as `name` and `unique`
 * @category models
 */
export class StoredIndex extends S.Opaque<StoredIndex, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The index's stored name" })),
    unique: S.Boolean.pipe(S.annotateKey({ description: "Whether the index refuses two equal keys" })),
    parts: S.NonEmptyArray(IndexPart.pipe(S.annotateKey({ description: "One part of the key" }))).pipe(
      S.annotateKey({ description: "The parts of the key, in order" })
    ),
    where: SqlText.pipe(
      S.annotateKey({ description: "A partial index's condition, in its written form. None: every row" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("StoredIndex", { description: "One index made by CREATE INDEX" }))
) {}

export declare namespace StoredIndex {
  /**
   * A stored index's name, uniqueness and ordered parts.
   *
   * @see {@link StoredIndex} for the schema that checks fields such as `name` and `unique`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly unique: boolean
    readonly parts: readonly [IndexPart.Encoded, ...ReadonlyArray<IndexPart.Encoded>]
    readonly where?: string
  }
}

/**
 * One UNIQUE constraint of a stored table
 *
 * **Details**
 *
 * One `UNIQUE` constraint of the table, a column's or the table's: its columns in order. SQLite keeps no name for it.
 *
 * @see {@link StoredUnique.Encoded} for the `columns` field
 * @category models
 */
export class StoredUnique extends S.Opaque<StoredUnique, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: S.NonEmptyArray(S.String.pipe(S.annotateKey({ description: "One column of the constraint" }))).pipe(
      S.annotateKey({ description: "The columns that are unique together, in order" })
    )
  }).pipe($I.annotate("StoredUnique", { description: "One UNIQUE constraint of a stored table" }))
) {}

export declare namespace StoredUnique {
  /**
   * The stored parts of a unique constraint.
   *
   * @see {@link StoredUnique} for the schema that checks the `columns` field
   * @category models
   */
  export interface Encoded {
    readonly columns: readonly [string, ...ReadonlyArray<string>]
  }
}

/**
 * One CHECK of a stored table
 *
 * **Details**
 *
 * One `CHECK` of the table, a column's or the table's: its name when it has one, and its condition in its written
 * form.
 *
 * @see {@link StoredCheck.Encoded} for the `name` and `sql` fields
 * @category models
 */
export class StoredCheck extends S.Opaque<StoredCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(
      S.annotateKey({ description: "The check's name. None: an unnamed check" }),
      S.OptionFromOptionalKey
    ),
    sql: SqlText.pipe(S.annotateKey({ description: "The condition, in its written form" }))
  }).pipe($I.annotate("StoredCheck", { description: "One CHECK of a stored table" }))
) {}

export declare namespace StoredCheck {
  /**
   * A stored check's name and SQL predicate.
   *
   * @see {@link StoredCheck} for the schema that checks the `name` and `sql` fields
   * @category models
   */
  export interface Encoded {
    readonly name?: string
    readonly sql: string
  }
}

/**
 * A stored table: columns, keys, indexes and checks
 *
 * **Details**
 *
 * A stored table as a whole: its columns in their order, and its foreign keys, indexes, unique constraints and checks
 * each in one fixed order, so two shapes of the same table are equal.
 *
 * @see {@link StoredTable.Encoded} for fields such as `table` and `columns`
 * @category models
 */
export class StoredTable extends S.Opaque<StoredTable, { readonly brand: unique symbol }>()(
  S.Struct({
    table: S.String.pipe(S.annotateKey({ description: "The table's stored name" })),
    columns: S.Array(StoredColumn).pipe(S.annotateKey({ description: "The columns, in their stored order" })),
    foreignKeys: S.Array(StoredForeignKey).pipe(S.annotateKey({ description: "The foreign keys, in a fixed order" })),
    indexes: S.Array(StoredIndex).pipe(S.annotateKey({ description: "The indexes made by CREATE INDEX, by name" })),
    uniques: S.Array(StoredUnique).pipe(S.annotateKey({ description: "The UNIQUE constraints, in a fixed order" })),
    checks: S.Array(StoredCheck).pipe(S.annotateKey({ description: "The checks, in a fixed order" })),
    withoutRowid: S.Boolean.pipe(S.annotateKey({ description: "Whether the table is WITHOUT ROWID" }))
  }).pipe($I.annotate("StoredTable", { description: "A stored table: columns, keys, indexes and checks" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace StoredTable {
  /**
   * The stored table's columns, keys, indexes and constraints.
   *
   * @see {@link StoredTable} for the schema that checks fields such as `table` and `columns`
   * @category models
   */
  export interface Encoded {
    readonly table: string
    readonly columns: ReadonlyArray<StoredColumn.Encoded>
    readonly foreignKeys: ReadonlyArray<StoredForeignKey.Encoded>
    readonly indexes: ReadonlyArray<StoredIndex.Encoded>
    readonly uniques: ReadonlyArray<StoredUnique.Encoded>
    readonly checks: ReadonlyArray<StoredCheck.Encoded>
    readonly withoutRowid: boolean
  }
}
