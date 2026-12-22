/**
 * An ontology as SQL: its kinds of thing as tables, its properties as columns and pair tables, and its expressions as
 * queries over them. The queries give the answers `Ontology.evaluate` gives over the same facts, with two limits. A
 * property defined through itself by way of another (an inverse of an inverse, a chain that leads back) contributes
 * its stated pairs only where it is met again. And a schema check SQL has no words for is reported, never guessed at.
 * What a reader must not break: every name reaches a statement through `quoted` and every value through a literal of
 * its column's type, so no term or value is ever written into SQL unescaped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { XsdDatatype } from "./Datatype.ts"
import { FacetName, dataRangeOf } from "./Datatype.ts"
import { kindsOf } from "./Evaluate.ts"
import type {
  AllValuesFrom,
  Cardinality,
  ClassExpression,
  HasSelf,
  HasValue,
  NamedClass,
  NamedProperty,
  PropertyExpression,
  SomeValuesFrom
} from "./Expression.ts"
import { domainOf, isDatatype, isNamedClass, isNamedProperty, rangeOf } from "./Expression.ts"
import type { Terms } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"
import { JsonText } from "./internal/text.ts"

/**
 * A SQL dialect an ontology compiles to.
 *
 * **Details**
 *
 * `postgres`, `mysql` and `sqlite` keep tables that are updated in place. The rest read a table that is
 * only appended to: `trino` is what Athena, Trino and Presto speak, and `clickhouse`, `bigquery`,
 * `redshift` and `snowflake` are those warehouses' own. `spanner` is Cloud Spanner's GoogleSQL.
 *
 * @see {@link Dialect.Encoded} for the `"postgres" | "mysql" | "sqlite" | "trino" | "clickhouse" | "bigquery" | "redshift" | "snowflake" | "spanner"` input
 * @category schemas
 */
// literal-case: each dialect's name as a SqlClient and an engine's settings write it
export const Dialect = LiteralKit([
  "postgres",
  "mysql",
  "sqlite",
  "trino",
  "clickhouse",
  "bigquery",
  "redshift",
  "snowflake",
  "spanner"
]).pipe($I.annotate("Dialect", { description: "A SQL dialect an ontology compiles to." }))

/**
 * One SQL dialect.
 *
 * @category models
 */
export type Dialect = typeof Dialect.Type

export declare namespace Dialect {
  /**
   * A dialect as it is encoded.
   *
   * @see {@link Dialect} for the schema that distinguishes the cases including `"postgres"` and `"mysql"`
   * @category models
   */
  export type Encoded =
    | "postgres"
    | "mysql"
    | "sqlite"
    | "trino"
    | "clickhouse"
    | "bigquery"
    | "redshift"
    | "snowflake"
    | "spanner"
}

/**
 * How a value is kept in a column.
 *
 * **Details**
 *
 * `json` is any other value, as JSON text.
 *
 * @see {@link ValueType.Encoded} for the `"integer" | "decimal" | "string" | "boolean" | "json"` input
 * @category schemas
 */
// literal-case: the kinds of column a value is kept in, as a lake's table names its columns
export const ValueType = LiteralKit(["integer", "decimal", "string", "boolean", "json"]).pipe(
  $I.annotate("ValueType", { description: "How a value is kept in a column." })
)

/**
 * How one value is kept in a column.
 *
 * @category models
 */
export type ValueType = typeof ValueType.Type

export declare namespace ValueType {
  /**
   * A value type as it is encoded.
   *
   * @see {@link ValueType} for the schema that distinguishes the cases including `"integer"` and `"decimal"`
   * @category models
   */
  export type Encoded = "integer" | "decimal" | "string" | "boolean" | "json"
}

/**
 * One column of a table.
 *
 * @see {@link Column.Encoded} for the `name` and `type` fields
 * @category models
 */
export class Column extends S.Opaque<Column, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The column's SQL name" })),
    type: ValueType.pipe(S.annotateKey({ description: "How its values are kept" }))
  }).pipe($I.annotate("Column", { description: "One column of a table." }))
) {}

export declare namespace Column {
  /**
   * A column as it is encoded.
   *
   * @see {@link Column} for the schema that checks the `name` and `type` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly type: ValueType.Encoded
  }
}

/**
 * One table of an ontology's layout.
 *
 * @see {@link Table.Encoded} for fields such as `name` and `key`
 * @category models
 */
export class Table extends S.Opaque<Table, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The table's SQL name" })),
    key: S.NonEmptyArray(Column).pipe(S.annotateKey({ description: "The columns that make its primary key" })),
    columns: S.Array(Column).pipe(
      S.annotateKey({ description: "Its other columns: every one may be null, but `_declared`" })
    ),
    indexed: S.Array(S.String).pipe(
      S.annotateKey({ description: "The columns worth an index: the ones a query looks rows up by" })
    )
  }).pipe($I.annotate("Table", { description: "One table of an ontology's layout." }))
) {}

export declare namespace Table {
  /**
   * A table as it is encoded.
   *
   * @see {@link Table} for the schema that checks fields such as `name` and `key`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly key: readonly [Column.Encoded, ...ReadonlyArray<Column.Encoded>]
    readonly columns: ReadonlyArray<Column.Encoded>
    readonly indexed: ReadonlyArray<string>
  }
}

/**
 * Where a property with several values is kept: a row per pair.
 *
 * @see {@link PairTable.Encoded} for fields such as `table` and `subject`
 * @category models
 */
export class PairTable extends S.Opaque<PairTable, { readonly brand: unique symbol }>()(
  S.Struct({
    table: S.String.pipe(S.annotateKey({ description: "The table's SQL name" })),
    subject: ValueType.pipe(S.annotateKey({ description: "How a pair's subject is kept" })),
    value: ValueType.pipe(S.annotateKey({ description: "How a pair's value is kept" }))
  }).pipe($I.annotate("PairTable", { description: "Where a property with several values is kept: a row per pair." }))
) {}

export declare namespace PairTable {
  /**
   * A pair table as it is encoded.
   *
   * @see {@link PairTable} for the schema that checks fields such as `table` and `subject`
   * @category models
   */
  export interface Encoded {
    readonly table: string
    readonly subject: ValueType.Encoded
    readonly value: ValueType.Encoded
  }
}

/**
 * A query, and what in it SQL could not state.
 *
 * **Details**
 *
 * A query with problems must not be run.
 *
 * @see {@link Query.Encoded} for the `sql` and `problems` fields
 * @category models
 */
export class Query extends S.Opaque<Query, { readonly brand: unique symbol }>()(
  S.Struct({
    sql: S.String.pipe(S.annotateKey({ description: "The statement" })),
    problems: S.Array(S.String).pipe(S.annotateKey({ description: "What in it SQL could not state" }))
  }).pipe($I.annotate("Query", { description: "A query, and what in it SQL could not state." }))
) {}

export declare namespace Query {
  /**
   * A query as it is encoded.
   *
   * @see {@link Query} for the schema that checks the `sql` and `problems` fields
   * @category models
   */
  export interface Encoded {
    readonly sql: string
    readonly problems: ReadonlyArray<string>
  }
}

/**
 * A view of a class that is computed from an expression.
 *
 * @see {@link View.Encoded} for fields such as `name` and `term`
 * @category models
 */
export class View extends S.Opaque<View, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The view's SQL name" })),
    term: S.String.pipe(S.annotateKey({ description: "The class it lists" })),
    select: S.String.pipe(S.annotateKey({ description: "A `SELECT` of one column, `id`" }))
  }).pipe($I.annotate("View", { description: "A view of a class that is computed from an expression." }))
) {}

export declare namespace View {
  /**
   * A view as it is encoded.
   *
   * @see {@link View} for the schema that checks fields such as `name` and `term`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly term: string
    readonly select: string
  }
}

/**
 * A computed class that has no view, and why.
 *
 * @see {@link Unviewable.Encoded} for the `term` and `reason` fields
 * @category models
 */
export class Unviewable extends S.Opaque<Unviewable, { readonly brand: unique symbol }>()(
  S.Struct({
    term: S.String.pipe(S.annotateKey({ description: "The class" })),
    reason: S.String.pipe(S.annotateKey({ description: "What SQL could not state of it" }))
  }).pipe($I.annotate("Unviewable", { description: "A computed class that has no view, and why." }))
) {}

export declare namespace Unviewable {
  /**
   * A class without a view as it is encoded.
   *
   * @see {@link Unviewable} for the schema that checks the `term` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly term: string
    readonly reason: string
  }
}

/**
 * How a named property is kept.
 *
 * **Details**
 *
 * A property can occupy a column in its domain’s row or a separate table of pairs.
 *
 * @see {@link Storage.Encoded} for the cases tagged `Column` and `Pairs`
 * @category schemas
 */
export const Storage = S.TaggedUnion({
  Column: {
    table: S.String.pipe(S.annotateKey({ description: "The kind's table" })),
    column: Column.pipe(S.annotateKey({ description: "The property's column on the kind's row" })),
    id: ValueType.pipe(S.annotateKey({ description: "How the kind's ids are kept" }))
  },
  Pairs: {
    table: PairTable.pipe(S.annotateKey({ description: "The property's table of pairs" }))
  }
}).pipe($I.annotate("Storage", { description: "How a named property is kept." }))

/**
 * How one named property is kept.
 *
 * @category models
 */
export type Storage = typeof Storage.Type

export declare namespace Storage {
  /**
   * A storage as it is encoded.
   *
   * @see {@link Storage} for the schema that checks the cases tagged `Column` and `Pairs`
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Column"
        readonly table: string
        readonly column: Column.Encoded
        readonly id: ValueType.Encoded
      }
    | { readonly _tag: "Pairs"; readonly table: PairTable.Encoded }
}

/**
 * Where the individuals said to be of a named class are kept.
 *
 * **Details**
 *
 * Declarations can share the kind’s table or use a table of their own.
 *
 * @see {@link DeclaredIn.Encoded} for the cases tagged `Kind` and `Declared`
 * @category schemas
 */
export const DeclaredIn = S.TaggedUnion({
  Kind: {
    table: S.String.pipe(S.annotateKey({ description: "The kind's table" })),
    id: ValueType.pipe(S.annotateKey({ description: "How the ids are kept" }))
  },
  Declared: {
    table: S.String.pipe(S.annotateKey({ description: "The class's own table" })),
    id: ValueType.pipe(S.annotateKey({ description: "How the ids are kept" }))
  }
}).pipe($I.annotate("DeclaredIn", { description: "Where the individuals said to be of a named class are kept." }))

/**
 * Where one class's declared individuals are kept.
 *
 * @category models
 */
export type DeclaredIn = typeof DeclaredIn.Type

export declare namespace DeclaredIn {
  /**
   * A place as it is encoded.
   *
   * @see {@link DeclaredIn} for the schema that checks the cases tagged `Kind` and `Declared`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Kind"; readonly table: string; readonly id: ValueType.Encoded }
    | { readonly _tag: "Declared"; readonly table: string; readonly id: ValueType.Encoded }
}

/**
 * An ontology compiled for one dialect.
 *
 * @category models
 */
export interface Compiled {
  readonly ontology: Terms
  readonly dialect: Dialect
  readonly tables: ReadonlyArray<Table>
  readonly views: ReadonlyArray<View>
  /** The classes that have no view, and why. */
  readonly withoutView: ReadonlyArray<Unviewable>
  /** What makes the layout unusable: two terms that would share a table's name. */
  readonly problems: ReadonlyArray<string>
  /** How a named property is kept. */
  readonly storageOf: (property: NamedProperty<string, any, any>) => Storage
  /** How the individuals said to be of a named class are kept. None for a computed class. */
  readonly declaredIn: (cls: NamedClass<string, any>) => O.Option<DeclaredIn>
  /** A value as a literal of a column type. */
  readonly literal: {
    (type: ValueType): (value: unknown) => Query
    (value: unknown, type: ValueType): Query
  }
  /** The individuals of a class, as rows of one column, `id`. None when they cannot be listed. */
  readonly members: (expression: ClassExpression) => O.Option<Query>
  /** Whether an individual is of a class, as one row of one column, `ok` (1 or 0). */
  readonly has: {
    (individual: unknown): (expression: ClassExpression) => Query
    (expression: ClassExpression, individual: unknown): Query
  }
  /** A property's pairs, as rows of `subject` and `value`. */
  readonly pairs: (property: PropertyExpression) => Query
  /** A condition on a SQL expression that holds when it is of the class. */
  readonly condition: {
    (of: string): (expression: ClassExpression) => Query
    (expression: ClassExpression, of: string): Query
  }
  /** How the individuals of a class, a property's subjects and its values are kept. */
  readonly typeOf: (expression: ClassExpression) => ValueType
}

/**
 * A term's name as a SQL name, words joined by underscores in lowercase.
 *
 * **Details**
 *
 * For example, `HeldBy` becomes `held_by`.
 *
 * @see {@link SqlName.Encoded} for the original term name before conversion
 * @category schemas
 */
export const SqlName = S.String.pipe(
  S.decodeTo(
    S.String,
    SchemaTransformation.transform({
      decode: (name: string) => Str.replace(/[^A-Za-z0-9]+/g, "_")(Str.replace(/([a-z0-9])([A-Z])/g, "$1_$2")(name)),
      encode: identity
    })
  ),
  S.decodeTo(S.String, SchemaTransformation.toLowerCase()),
  $I.annotate("SqlName", { description: "A term's name as a SQL name, words joined by underscores in lowercase." })
)

/**
 * A SQL name made from a term's name.
 *
 * @category models
 */
export type SqlName = typeof SqlName.Type

export declare namespace SqlName {
  /**
   * A term's name, as it is encoded.
   *
   * @see {@link SqlName} for how to convert the term name into a lowercase SQL name with underscores
   * @category models
   */
  export type Encoded = string
}

/**
 * A term's name as a SQL name: `HeldBy` is `held_by`.
 *
 * @category converting
 */
export const sqlName = (name: string): string =>
  S.decodeResult(SqlName)(name).pipe(
    Result.mapError(() => name),
    Result.merge
  )

/**
 * A SQL name, quoted: a double quote inside it is doubled.
 *
 * @category converting
 */
export const quoted = (name: string): string => `"${Str.replaceAll('"', '""')(name)}"`

/**
 * The SQL type of a column of each value type, per dialect. MySQL compares text without regard to case unless told to
 * compare its bytes, and Redshift's TEXT is 256 characters, so the longest text it keeps is asked for.
 */
const columnTypes: R.ReadonlyRecord<Dialect, R.ReadonlyRecord<ValueType, string>> = {
  postgres: { integer: "BIGINT", decimal: "DOUBLE PRECISION", boolean: "BOOLEAN", string: "TEXT", json: "TEXT" },
  mysql: {
    integer: "BIGINT",
    decimal: "DOUBLE",
    boolean: "BOOLEAN",
    string: "LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin",
    json: "LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin"
  },
  sqlite: { integer: "INTEGER", decimal: "REAL", boolean: "INTEGER", string: "TEXT", json: "TEXT" },
  trino: { integer: "BIGINT", decimal: "DOUBLE", boolean: "BOOLEAN", string: "VARCHAR", json: "VARCHAR" },
  clickhouse: { integer: "Int64", decimal: "Float64", boolean: "Bool", string: "String", json: "String" },
  bigquery: { integer: "INT64", decimal: "FLOAT64", boolean: "BOOL", string: "STRING", json: "STRING" },
  redshift: {
    integer: "BIGINT",
    decimal: "DOUBLE PRECISION",
    boolean: "BOOLEAN",
    string: "VARCHAR(65535)",
    json: "VARCHAR(65535)"
  },
  snowflake: { integer: "BIGINT", decimal: "DOUBLE", boolean: "BOOLEAN", string: "VARCHAR", json: "VARCHAR" },
  spanner: { integer: "INT64", decimal: "FLOAT64", boolean: "BOOL", string: "STRING(MAX)", json: "STRING(MAX)" }
}

/** The SQL type of a column of a key or an index, which MySQL makes only of a text with a longest length. */
const keyTypes: R.ReadonlyRecord<Dialect, R.ReadonlyRecord<ValueType, string>> = {
  ...columnTypes,
  mysql: {
    ...columnTypes.mysql,
    string: "VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin",
    json: "VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin"
  }
}

/**
 * The SQL type of a column, per dialect.
 *
 * @category getters
 */
export const columnType: {
  (dialect: Dialect): (type: ValueType) => string
  (type: ValueType, dialect: Dialect): string
} = dual(2, (type: ValueType, dialect: Dialect): string => columnTypes[dialect][type])

/**
 * The SQL type of a column of a key or an index, per dialect.
 *
 * @category getters
 */
export const keyType: {
  (dialect: Dialect): (type: ValueType) => string
  (type: ValueType, dialect: Dialect): string
} = dual(2, (type: ValueType, dialect: Dialect): string => keyTypes[dialect][type])

/** A text literal, a quoted name, or a run of anything else, in the order a statement holds them. */
const tokens = /'(?:[^']|'')*'?|"(?:[^"]|"")*"?|[^'"]+/g

/** BigQuery has no bare UNION: the kind that drops repeats is named. */
const bareUnion = /\bUNION\b(?!\s+(?:ALL|DISTINCT)\b)/g

/** Where a statement names a table or a view, which a BigQuery view names with its dataset. */
const namedRelation = /\b(FROM|JOIN|INTO|VIEW(?: IF EXISTS)?|TABLE(?: IF (?:NOT )?EXISTS)?) (`[^`]+`)(?!\.)/g

/**
 * A statement as a dialect writes it, with the BigQuery dataset every table and view it names is in. The compiler
 * quotes every name with double quotes; BigQuery, Spanner and MySQL read those as text, and quote names with
 * backticks. BigQuery and Spanner speak GoogleSQL, which escapes a text with a backslash and takes no doubled quote or
 * bare line break; MySQL reads a backslash in a text as an escape. No name of Spanner starts with an underscore, so
 * the store's own column ends with it there.
 *
 * @category converting
 */
export const renderIn: {
  (dialect: Dialect, dataset: O.Option<string>): (sql: string) => string
  (sql: string, dialect: Dialect, dataset: O.Option<string>): string
} = dual(3, (sql: string, dialect: Dialect, dataset: O.Option<string>): string => {
  if (!A.contains(["bigquery", "spanner", "mysql"], dialect)) return sql
  const google = dialect !== "mysql"
  const within = O.map(dataset, (name) => `\`${Str.replaceAll("`", "")(name)}\`.`)
  const code = (run: string): string => {
    const united = google ? Str.replaceAll(bareUnion, "UNION DISTINCT")(run) : run
    return O.match(within, {
      onNone: () => united,
      onSome: (prefix) => Str.replaceAll(namedRelation, `$1 ${Str.replaceAll("$", "$$")(prefix)}$2`)(united)
    })
  }
  const text = (token: string): string => {
    const inner = Str.replace(/^'((?:[^']|'')*)'?$/, "$1")(token)
    return google
      ? `'${Str.replaceAll(
          "\r",
          "\\r"
        )(
          Str.replaceAll(
            "\n",
            "\\n"
          )(Str.replaceAll("'", "\\'")(Str.replaceAll("\\", "\\\\")(Str.replaceAll("''", "'")(inner))))
        )}'`
      : `'${Str.replaceAll("\\", "\\\\")(inner)}'`
  }
  const name = (token: string): string => {
    const inner = Str.replaceAll('""', '"')(Str.replace(/^"((?:[^"]|"")*)"?$/, "$1")(token))
    return `\`${dialect === "spanner" && Str.startsWith("_")(inner) ? `${Str.slice(1)(inner)}_` : inner}\``
  }
  const rendered = A.reduce(
    Str.match(tokens)(sql).pipe(A.fromOption, A.flatten),
    { done: "", run: "" },
    ({ done, run }, token) =>
      Str.startsWith("'")(token)
        ? { done: `${done}${code(run)}${text(token)}`, run: "" }
        : { done, run: `${run}${Str.startsWith('"')(token) ? name(token) : token}` }
  )
  return `${rendered.done}${code(rendered.run)}`
})

/**
 * A statement as a dialect writes it.
 *
 * @category converting
 */
export const render: {
  (dialect: Dialect): (sql: string) => string
  (sql: string, dialect: Dialect): string
} = dual(2, (sql: string, dialect: Dialect): string => renderIn(sql, dialect, O.none()))

const never = "1 = 0"
const always = "1 = 1"

/** How a value of each datatype is kept. */
const valueTypes: R.ReadonlyRecord<XsdDatatype, ValueType> = {
  "xsd:integer": "integer",
  "xsd:decimal": "decimal",
  "xsd:string": "string",
  "xsd:boolean": "boolean",
  "rdfs:Literal": "json"
}

/**
 * How a schema's values are kept in a column.
 *
 * @category getters
 */
export const typeOfSchema = (schema: S.Top): ValueType => valueTypes[dataRangeOf(schema).datatype]

/** The dialects that follow a property to a fixpoint (`WITH RECURSIVE`). */
const recursive: ReadonlyArray<Dialect> = ["postgres", "sqlite", "mysql"]

/** A dialect's name, as its engine is called. */
const nameOf: R.ReadonlyRecord<Dialect, string> = {
  postgres: "Postgres",
  mysql: "MySQL",
  sqlite: "SQLite",
  trino: "Trino",
  clickhouse: "ClickHouse",
  bigquery: "BigQuery",
  redshift: "Redshift",
  snowflake: "Snowflake",
  spanner: "Spanner"
}

/** Where a kind of thing is kept: a row per individual, a column per functional property kept on the row. */
interface KindTable {
  readonly cls: string
  readonly table: string
  readonly id: ValueType
  readonly columns: ReadonlyArray<{ readonly property: NamedProperty; readonly column: Column }>
}

/** Where the individuals said to be of a class with no table of its own are kept. */
interface DeclaredTable {
  readonly cls: string
  readonly table: string
  readonly id: ValueType
}

/** What one statement is built with: the aliases given so far, what SQL could not state in it, and the terms it is in the middle of. */
interface Scope {
  readonly next: MutableRef.MutableRef<number>
  readonly problems: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly busy: MutableRef.MutableRef<HashSet.HashSet<string>>
}

/** A table's name, and the term that takes it. */
interface Take {
  readonly name: string
  readonly term: string
}

/** A restriction: a class expression over a property. */
type Restriction = SomeValuesFrom | AllValuesFrom | HasValue | HasSelf | Cardinality

/**
 * Compile an ontology for a dialect: where its facts are kept, and how each of its expressions is asked of them.
 *
 * @category constructors
 */
export const compile: {
  (dialect: Dialect): (ontology: Terms) => Compiled
  (ontology: Terms, dialect: Dialect): Compiled
} = dual(2, (ontology: Terms, dialect: Dialect): Compiled => {
  const classes = R.values(ontology.classes)
  const properties = R.values(ontology.properties)
  const classOf = (name: string): O.Option<NamedClass> => R.get(ontology.classes, name)
  const namesClass =
    (name: string) =>
    (expression: ClassExpression): boolean =>
      isNamedClass(expression) && expression.name === name
  const namesProperty =
    (name: string) =>
    (expression: PropertyExpression): boolean =>
      isNamedProperty(expression) && expression.name === name
  const isComputed = (cls: NamedClass): boolean => A.isReadonlyArrayNonEmpty(cls.equivalentTo)
  const definitionsOf = (name: string): ReadonlyArray<ClassExpression> =>
    A.flatMap(A.fromOption(classOf(name)), (cls) => cls.equivalentTo)
  const subclassesOf = (name: string): ReadonlyArray<NamedClass> =>
    A.filter(
      classes,
      (other) =>
        other.name !== name &&
        (A.some(other.subClassOf, namesClass(name)) || A.some(other.equivalentTo, namesClass(name)))
    )

  const typeOf = (expression: ClassExpression): ValueType =>
    isDatatype(expression)
      ? typeOfSchema(expression.schema)
      : (isNamedClass(expression)
          ? classOf(expression.name).pipe(O.orElseSome(() => expression))
          : A.head(kindsOf(ontology, expression))
        ).pipe(
          O.flatMap((kind) => kind.id),
          O.orElse(() => A.findFirst(kindsOf(ontology, expression), (kind) => kind.id)),
          O.match({
            onNone: () => ValueType.Enum.string,
            onSome: (id) => {
              const type = typeOfSchema(id)
              return type === "json" ? ValueType.Enum.string : type
            }
          })
        )

  /** The class a functional property is kept on as a column: its domain, when that is a class with a table of its own. */
  const columnHolder = (property: NamedProperty): O.Option<NamedClass> =>
    A.contains(property.characteristics, "Functional") && isNamedClass(property.domain)
      ? O.filter(classOf(property.domain.name), (domain) => !isComputed(domain))
      : O.none()

  /** The kinds, in the order their tables are made, and every table name each term takes, in the order it takes it. */
  const laidOut = A.reduce(
    properties,
    {
      kinds: A.filter(classes, (cls) => O.isSome(cls.id)),
      takes: A.map(
        A.filter(classes, (cls) => O.isSome(cls.id)),
        (cls): Take => ({ name: sqlName(cls.name), term: cls.name })
      )
    },
    ({ kinds, takes }, property) =>
      property.pipe(
        columnHolder,
        O.match({
          onNone: () => ({ kinds, takes: A.append(takes, { name: sqlName(property.name), term: property.name }) }),
          onSome: (domain) =>
            A.some(kinds, (kind) => kind.name === domain.name)
              ? { kinds, takes }
              : {
                  kinds: A.append(kinds, domain),
                  takes: A.append(takes, { name: sqlName(domain.name), term: domain.name })
                }
        })
      )
  )
  const kindTables = A.map(laidOut.kinds, (cls): KindTable => ({
    cls: cls.name,
    table: sqlName(cls.name),
    id: typeOf(cls),
    columns: A.filterMap(properties, (property) =>
      property.pipe(
        columnHolder,
        O.match({
          onNone: () => Result.failVoid,
          onSome: (domain) => {
            const column = sqlName(property.name)
            return domain.name === cls.name
              ? Result.succeed({
                  property,
                  column: Column.make({
                    name: column === "id" || column === "_declared" ? `${column}_` : column,
                    type: typeOf(property.range)
                  })
                })
              : Result.failVoid
          }
        })
      )
    )
  }))
  const kindOf = (name: string): O.Option<KindTable> => A.findFirst(kindTables, (kind) => kind.cls === name)
  const columnOf = (name: string): O.Option<{ readonly kind: KindTable; readonly column: Column }> =>
    A.findFirst(kindTables, (kind) =>
      O.map(
        A.findFirst(kind.columns, ({ property }) => property.name === name),
        ({ column }) => ({ kind, column })
      )
    )
  const pairTables = A.filterMap(properties, (property) =>
    property.pipe(columnHolder, O.isSome)
      ? Result.failVoid
      : Result.succeed({
          property: property.name,
          table: PairTable.make({
            table: sqlName(property.name),
            subject: typeOf(property.domain),
            value: typeOf(property.range)
          })
        })
  )
  const pairsOf = (name: string): O.Option<PairTable> =>
    O.map(
      A.findFirst(pairTables, ({ property }) => property === name),
      ({ table }) => table
    )
  const declaredTables = A.map(
    A.filter(classes, (cls) => O.isNone(kindOf(cls.name)) && !isComputed(cls)),
    (cls): DeclaredTable => ({ cls: cls.name, table: sqlName(cls.name), id: typeOf(cls) })
  )
  const declaredOf = (name: string): O.Option<DeclaredTable> =>
    A.findFirst(declaredTables, (table) => table.cls === name)

  const tables = [
    ...A.map(kindTables, (kind) =>
      Table.make({
        name: kind.table,
        key: [Column.make({ name: "id", type: kind.id })],
        columns: [Column.make({ name: "_declared", type: "integer" }), ...A.map(kind.columns, ({ column }) => column)],
        indexed: A.map(
          A.filter(kind.columns, ({ property }) => !property.pipe(rangeOf, isDatatype)),
          ({ column }) => column.name
        )
      })
    ),
    ...A.map(pairTables, ({ table }) =>
      Table.make({
        name: table.table,
        key: [Column.make({ name: "subject", type: table.subject }), Column.make({ name: "value", type: table.value })],
        columns: [],
        indexed: ["value"]
      })
    ),
    ...A.map(declaredTables, (table) =>
      Table.make({ name: table.table, key: [Column.make({ name: "id", type: table.id })], columns: [], indexed: [] })
    )
  ]

  /**
   * Spanner reads a view's columns only by the name of what they are of, so there every column is written with its
   * table's alias. The other engines get the statements they always did.
   */
  const strict = dialect === "spanner"
  /** A column of the relation aliased `of`. */
  const col: {
    (name: string): (of: string) => string
    (of: string, name: string): string
  } = dual(2, (of: string, name: string): string => (strict ? `${of}.${name}` : name))
  /** A table, aliased where its columns are named by the alias. */
  const from: {
    (of: string): (table: string) => string
    (table: string, of: string): string
  } = dual(2, (table: string, of: string): string => (strict ? `${table} ${of}` : table))
  /** No pairs: a relation with no rows. */
  const noPairs = strict
    ? `SELECT n.subject AS subject, n.value AS value FROM (SELECT CAST(NULL AS STRING) AS subject, CAST(NULL AS STRING) AS value) n WHERE ${never}`
    : `SELECT NULL AS subject, NULL AS value WHERE ${never}`
  /** No individuals: a relation with no rows. */
  const nothing = strict
    ? `SELECT n.id AS id FROM (SELECT CAST(NULL AS STRING) AS id) n WHERE ${never}`
    : `SELECT NULL AS id WHERE ${never}`
  /** MySQL's LENGTH counts bytes. */
  const lengthOf = dialect === "mysql" ? "CHAR_LENGTH" : "LENGTH"

  /** A named property's stated pairs. */
  const stated = (property: NamedProperty): string =>
    O.match(pairsOf(property.name), {
      onSome: (pairs) => `SELECT ${col("t", "subject")}, ${col("t", "value")} FROM ${from(quoted(pairs.table), "t")}`,
      onNone: () =>
        O.match(columnOf(property.name), {
          onNone: () => noPairs,
          onSome: ({ kind, column }) => {
            const name = col("t", quoted(column.name))
            return `SELECT ${col("t", `"id"`)} AS subject, ${name} AS value FROM ${from(quoted(kind.table), "t")} WHERE ${name} IS NOT NULL`
          }
        })
    })

  /** Whether a property's pairs are exactly a column of its kind's row: it is kept there, and no axiom adds a pair to it. */
  const onOwnRow: {
    (kind: O.Option<KindTable>): (property: NamedProperty) => boolean
    (property: NamedProperty, kind: O.Option<KindTable>): boolean
  } = dual(
    2,
    (property: NamedProperty, kind: O.Option<KindTable>): boolean =>
      O.exists(kind, (own) => A.some(own.columns, (held) => held.property.name === property.name)) &&
      A.isReadonlyArrayEmpty(property.superPropertyOf) &&
      A.isReadonlyArrayEmpty(property.inverseOf) &&
      !A.contains(property.characteristics, "Symmetric") &&
      !A.contains(property.characteristics, "Transitive") &&
      !A.some(
        properties,
        (other) =>
          other.name !== property.name &&
          (A.some(other.subPropertyOf, namesProperty(property.name)) ||
            A.some(other.inverseOf, namesProperty(property.name)))
      )
  )

  /** What makes a row of a kind's table one of the kind: it was said to be, or it has a value. */
  const present: {
    (row: string): (kind: KindTable) => string
    (kind: KindTable, row: string): string
  } = dual(2, (kind: KindTable, row: string): string =>
    A.join(
      [
        `${row}"_declared" = 1`,
        ...A.map(
          A.filter(kind.columns, ({ property }) => onOwnRow(property, O.some(kind))),
          ({ column }) => `${row}${quoted(column.name)} IS NOT NULL`
        )
      ],
      " OR "
    )
  )

  /** The statements of one query, sharing its aliases, what SQL could not state in it, and the terms it is in. */
  const statementsIn = (scope: Scope) => {
    const alias = (prefix: string): string => `${prefix}${MutableRef.getAndIncrement(scope.next)}`
    const cannot = (what: string): void => {
      MutableRef.update(scope.problems, A.append(what))
    }
    const isBusy = (name: string): boolean => scope.busy.pipe(MutableRef.get, HashSet.has(name))
    /** What `make` gives, with the named term counted as in the middle of being defined. */
    const inside: {
      <A>(make: () => A): (name: string) => A
      <A>(name: string, make: () => A): A
    } = dual(2, <A>(name: string, make: () => A): A => {
      const before = MutableRef.get(scope.busy)
      MutableRef.set(scope.busy, HashSet.add(before, name))
      const made = make()
      MutableRef.set(scope.busy, before)
      return made
    })
    /** What `make` gives, with no term counted as in the middle of being defined. */
    const fresh = <A>(make: () => A): A => {
      const before = MutableRef.get(scope.busy)
      MutableRef.set(scope.busy, HashSet.empty())
      const made = make()
      MutableRef.set(scope.busy, before)
      return made
    }

    const text = (value: string): string => {
      if (Str.includes("\u0000")(value)) cannot("a string with a NUL character")
      return `'${Str.replaceAll("'", "''")(value)}'`
    }
    const json = (value: unknown): string =>
      O.match(S.encodeUnknownOption(JsonText)(value), { onNone: () => text("null"), onSome: text })
    const literalOf: {
      (type: ValueType): (value: unknown) => string
      (value: unknown, type: ValueType): string
    } = dual(2, (value: unknown, type: ValueType): string =>
      type === "json"
        ? json(value)
        : Match.value(value).pipe(
            Match.when(P.isBoolean, (flag) => (dialect === "sqlite" ? (flag ? "1" : "0") : flag ? "TRUE" : "FALSE")),
            Match.when(P.isNumber, (n) => {
              if (Number.isFinite(n)) return `${n}`
              cannot(`the number ${n}`)
              return "NULL"
            }),
            Match.when(P.isBigInt, (n) => `${n}`),
            Match.when(P.isString, text),
            Match.orElse(json)
          )
    )

    const swapped = (pairs: string): string => {
      const s = alias("s")
      return `SELECT ${col(s, "value")} AS subject, ${col(s, "subject")} AS value FROM (${pairs}) ${s}`
    }
    const union = (selects: ReadonlyArray<string>): string =>
      A.join(
        A.map(selects, (select) => {
          const u = alias("u")
          return `SELECT ${col(u, "subject")}, ${col(u, "value")} FROM (${select}) ${u}`
        }),
        " UNION "
      )

    /** A named property's pairs: the stated ones, and what its axioms add. */
    const extension = (name: string): string =>
      O.match(R.get(ontology.properties, name), {
        onNone: () => noPairs,
        onSome: (property) =>
          isBusy(name)
            ? stated(property)
            : inside(name, () => {
                const own = stated(property)
                const added = [
                  ...A.map(property.superPropertyOf, pairsOf),
                  ...A.flatMap(
                    A.filter(properties, (other) => other.name !== name),
                    (other: NamedProperty) => [
                      ...(A.some(other.subPropertyOf, namesProperty(name)) ? [extension(other.name)] : []),
                      ...(A.some(other.inverseOf, namesProperty(name)) ? [swapped(extension(other.name))] : [])
                    ]
                  ),
                  ...A.map(property.inverseOf, (other) => other.pipe(pairsOf, swapped))
                ]
                const united = A.isReadonlyArrayEmpty(added) ? own : union([own, ...added])
                const symmetric = A.contains(property.characteristics, "Symmetric")
                  ? union([united, swapped(united)])
                  : united
                if (!A.contains(property.characteristics, "Transitive")) return symmetric
                if (!A.contains(recursive, dialect)) {
                  cannot(`the transitive property ${property.name}, which ${nameOf[dialect]} cannot close`)
                  return symmetric
                }
                const closure = alias("c")
                const step = alias("t")
                return (
                  `WITH RECURSIVE ${closure}(subject, value) AS (` +
                  `SELECT subject, value FROM (${symmetric}) ${alias("u")} ` +
                  `UNION SELECT ${closure}.subject, ${step}.value FROM ${closure} ` +
                  `JOIN (${symmetric}) ${step} ON ${closure}.value = ${step}.subject` +
                  `) SELECT subject, value FROM ${closure}`
                )
              })
      })

    const pairsOf = (expression: PropertyExpression): string =>
      Match.valueTags(expression, {
        Property: (property) => extension(property.name),
        InverseOf: ({ property }) => property.pipe(pairsOf, swapped),
        PropertyChain: ({ properties: parts }) => {
          const mapped = A.map(parts, pairsOf)
          return A.reduce(A.tailNonEmpty(mapped), A.headNonEmpty(mapped), (left, right) => {
            const a = alias("a")
            const b = alias("b")
            return `SELECT ${a}.subject AS subject, ${b}.value AS value FROM (${left}) ${a} JOIN (${right}) ${b} ON ${a}.value = ${b}.subject`
          })
        }
      })

    const dataCondition: {
      (of: string): (schema: S.Top) => string
      (schema: S.Top, of: string): string
    } = dual(2, (schema: S.Top, of: string): string => {
      const range = dataRangeOf(schema)
      const type = typeOfSchema(schema)
      return O.match(range.oneOf, {
        onSome: (values) =>
          `${of} IN (${A.join(
            A.map(values, (one) => literalOf(one, type)),
            ", "
          )})`,
        onNone: () => {
          if (type === "json") {
            cannot("a schema that is not a number, a string or a boolean")
            return never
          }
          A.forEach(range.unstated, (check) => cannot(`the check "${check}"`))
          const conditions = A.map(range.facets, ({ facet, value }) => {
            const v = literalOf(value, P.isNumber(value) ? "decimal" : "string")
            return FacetName.match(facet, {
              minInclusive: () => `${of} >= ${v}`,
              minExclusive: () => `${of} > ${v}`,
              maxInclusive: () => `${of} <= ${v}`,
              maxExclusive: () => `${of} < ${v}`,
              minLength: () => `${lengthOf}(${of}) >= ${v}`,
              maxLength: () => `${lengthOf}(${of}) <= ${v}`,
              pattern: () => {
                cannot(`the pattern ${value}`)
                return never
              }
            })
          })
          return A.match(conditions, {
            onEmpty: () => always,
            onNonEmpty: (stated) => `(${A.join(stated, " AND ")})`
          })
        }
      })
    })

    const exists: {
      (condition: (row: string) => string): (property: PropertyExpression) => string
      (property: PropertyExpression, condition: (row: string) => string): string
    } = dual(2, (property: PropertyExpression, condition: (row: string) => string): string => {
      const row = alias("p")
      return `EXISTS (SELECT 1 FROM (${fresh(() => pairsOf(property))}) ${row} WHERE ${condition(row)})`
    })

    /** Whether the SQL expression `of` is of a named class. */
    const memberOf: {
      (of: string): (name: string) => string
      (name: string, of: string): string
    } = dual(2, (name: string, of: string): string =>
      isBusy(name)
        ? never
        : inside(name, () => {
            const kind = kindOf(name)
            const parts = [
              ...kind.pipe(
                O.map((own) => {
                  const row = alias("k")
                  return `EXISTS (SELECT 1 FROM ${quoted(own.table)} ${row} WHERE ${row}."id" = ${of} AND (${present(own, `${row}.`)}))`
                }),
                A.fromOption
              ),
              ...declaredOf(name).pipe(
                O.map((said) => {
                  const row = alias("d")
                  return `EXISTS (SELECT 1 FROM ${quoted(said.table)} ${row} WHERE ${row}."id" = ${of})`
                }),
                A.fromOption
              ),
              ...A.map(definitionsOf(name), (definition) => conditionOf(definition, of)),
              ...A.map(subclassesOf(name), (other) => memberOf(other.name, of)),
              ...A.flatMap(properties, (property) => [
                ...(namesClass(name)(property.domain) && !onOwnRow(property, kind)
                  ? [exists(property, (row) => `${row}.subject = ${of}`)]
                  : []),
                ...(namesClass(name)(property.range) ? [exists(property, (row) => `${row}.value = ${of}`)] : [])
              ])
            ]
            return A.match(
              A.filter(parts, (part) => part !== never),
              {
                onEmpty: () => never,
                onNonEmpty: (real) => `(${A.join(real, " OR ")})`
              }
            )
          })
    )

    const cardinality: {
      (comparison: string): (expression: Cardinality, of: string) => string
      (expression: Cardinality, of: string, comparison: string): string
    } = dual(3, (expression: Cardinality, of: string, comparison: string): string => {
      const row = alias("p")
      const within = O.match(expression.filler, {
        onNone: () => "",
        onSome: (filler) => ` AND ${conditionOf(filler, `${row}.value`)}`
      })
      return `COALESCE((SELECT COUNT(DISTINCT ${row}.value) FROM (${fresh(() => pairsOf(expression.property))}) ${row} WHERE ${row}.subject = ${of}${within}), 0) ${comparison} ${expression.cardinality}`
    })

    const conditionOf: {
      (of: string): (expression: ClassExpression) => string
      (expression: ClassExpression, of: string): string
    } = dual(2, (expression: ClassExpression, of: string): string =>
      Match.valueTags(expression, {
        Class: (cls) => memberOf(cls.name, of),
        Datatype: ({ schema }) => dataCondition(schema, of),
        IntersectionOf: ({ operands }) =>
          A.match(operands, {
            onEmpty: () => always,
            onNonEmpty: (all) =>
              `(${A.join(
                A.map(all, (operand) => conditionOf(operand, of)),
                " AND "
              )})`
          }),
        UnionOf: ({ operands }) =>
          A.match(operands, {
            onEmpty: () => never,
            onNonEmpty: (any) =>
              `(${A.join(
                A.map(any, (operand) => conditionOf(operand, of)),
                " OR "
              )})`
          }),
        ComplementOf: ({ operand }) => `NOT (${conditionOf(operand, of)})`,
        OneOf: (oneOf) => {
          const type = typeOf(oneOf)
          return A.match(oneOf.individuals, {
            onEmpty: () => never,
            onNonEmpty: (individuals) =>
              `${of} IN (${A.join(
                A.map(individuals, (one) => literalOf(one, type)),
                ", "
              )})`
          })
        },
        SomeValuesFrom: ({ filler, property }) =>
          exists(property, (row) => `${row}.subject = ${of} AND ${conditionOf(filler, `${row}.value`)}`),
        AllValuesFrom: ({ filler, property }) =>
          `NOT ${exists(property, (row) => `${row}.subject = ${of} AND NOT (${conditionOf(filler, `${row}.value`)})`)}`,
        HasValue: ({ property, value }) => {
          const literal = literalOf(value, property.pipe(rangeOf, typeOf))
          return exists(property, (row) => `${row}.subject = ${of} AND ${row}.value = ${literal}`)
        },
        HasSelf: ({ property }) => exists(property, (row) => `${row}.subject = ${of} AND ${row}.value = ${of}`),
        MinCardinality: (restriction) => cardinality(restriction, of, ">="),
        MaxCardinality: (restriction) => cardinality(restriction, of, "<="),
        ExactCardinality: (restriction) => cardinality(restriction, of, "=")
      })
    )

    const unionOfIds = (selects: ReadonlyArray<string>): string =>
      A.match(selects, {
        onEmpty: () => nothing,
        onNonEmpty: (all) =>
          A.join(
            A.map(all, (select) => {
              const l = alias("l")
              return `SELECT ${col(l, "id")} FROM (${select}) ${l}`
            }),
            " UNION "
          )
      })

    /** The individuals of a named class, as rows of `id`. */
    const listNamed = (name: string): string =>
      isBusy(name)
        ? nothing
        : inside(name, () => {
            const kind = kindOf(name)
            return unionOfIds([
              ...kind.pipe(
                O.map(
                  (own) =>
                    `SELECT ${col("t", `"id"`)} AS id FROM ${from(quoted(own.table), "t")} WHERE ${present(own, strict ? "t." : "")}`
                ),
                A.fromOption
              ),
              ...declaredOf(name).pipe(
                O.map((said) => `SELECT ${col("t", `"id"`)} AS id FROM ${from(quoted(said.table), "t")}`),
                A.fromOption
              ),
              ...A.flatMap(definitionsOf(name), (definition) => definition.pipe(listOf, A.fromOption)),
              ...A.map(subclassesOf(name), (other) => listNamed(other.name)),
              ...A.flatMap(properties, (property) => {
                const domain = namesClass(name)(property.domain) && !onOwnRow(property, kind)
                const range = namesClass(name)(property.range)
                if (!domain && !range) return []
                const pairs = fresh(() => extension(property.name))
                const idsOf = (column: string): string => {
                  const p = alias("p")
                  return `SELECT ${col(p, column)} AS id FROM (${pairs}) ${p}`
                }
                return [...(domain ? [idsOf("subject")] : []), ...(range ? [idsOf("value")] : [])]
              })
            ])
          })

    const filtered: {
      (expression: ClassExpression): (listed: string) => string
      (listed: string, expression: ClassExpression): string
    } = dual(2, (listed: string, expression: ClassExpression): string => {
      const row = alias("m")
      return `SELECT ${row}.id AS id FROM (${listed}) ${row} WHERE ${conditionOf(expression, `${row}.id`)}`
    })

    const subjectsHolding = (expression: Restriction): string => {
      const row = alias("p")
      const subjects = `SELECT DISTINCT ${row}.subject AS id FROM (${fresh(() => pairsOf(expression.property))}) ${row}`
      return filtered(subjects, expression)
    }

    const ofDomain = (expression: Restriction): O.Option<string> =>
      expression.property.pipe(
        domainOf,
        listOf,
        O.map((domain) => filtered(domain, expression))
      )

    /** The individuals of a class, as rows of `id`. None when they cannot be listed. */
    const listOf = (expression: ClassExpression): O.Option<string> =>
      Match.valueTags(expression, {
        Class: (cls) => O.some(listNamed(cls.name)),
        Datatype: () => O.none(),
        ComplementOf: () => O.none(),
        OneOf: (oneOf) => {
          const type = typeOf(oneOf)
          return O.some(
            A.match(oneOf.individuals, {
              onEmpty: () => nothing,
              onNonEmpty: (individuals) =>
                A.join(
                  A.map(individuals, (one) => `SELECT ${literalOf(one, type)} AS id`),
                  " UNION "
                )
            })
          )
        },
        IntersectionOf: ({ operands }) =>
          O.map(
            A.findFirst(operands, (operand) =>
              operand.pipe(
                listOf,
                O.map((listed) => ({ operand, listed }))
              )
            ),
            ({ operand, listed }) => {
              const row = alias("m")
              return A.match(
                A.map(
                  A.filter(operands, (other) => other !== operand),
                  (other) => conditionOf(other, `${row}.id`)
                ),
                {
                  onEmpty: () => listed,
                  onNonEmpty: (conditions) =>
                    `SELECT ${row}.id AS id FROM (${listed}) ${row} WHERE ${A.join(conditions, " AND ")}`
                }
              )
            }
          ),
        UnionOf: ({ operands }) =>
          O.map(
            A.reduce(operands, O.some<ReadonlyArray<string>>([]), (parts, operand) =>
              O.flatMap(parts, (listed) =>
                operand.pipe(
                  listOf,
                  O.map((one) => A.append(listed, one))
                )
              )
            ),
            unionOfIds
          ),
        SomeValuesFrom: (restriction) => restriction.pipe(subjectsHolding, O.some),
        HasValue: (restriction) => restriction.pipe(subjectsHolding, O.some),
        HasSelf: (restriction) => restriction.pipe(subjectsHolding, O.some),
        AllValuesFrom: ofDomain,
        MaxCardinality: ofDomain,
        MinCardinality: (restriction) =>
          restriction.cardinality === 0 ? ofDomain(restriction) : restriction.pipe(subjectsHolding, O.some),
        ExactCardinality: (restriction) =>
          restriction.cardinality === 0 ? ofDomain(restriction) : restriction.pipe(subjectsHolding, O.some)
      })

    return { literalOf, pairsOf, conditionOf, listOf, listNamed }
  }

  /** Build one query's statement, and what SQL could not state in it. */
  const inScope = <A>(
    statement: (built: ReturnType<typeof statementsIn>) => A
  ): { readonly made: A; readonly problems: ReadonlyArray<string> } => {
    const scope: Scope = {
      next: MutableRef.make(0),
      problems: MutableRef.make<ReadonlyArray<string>>([]),
      busy: MutableRef.make(HashSet.empty<string>())
    }
    const made = statement(statementsIn(scope))
    return { made, problems: scope.problems.pipe(MutableRef.get, A.dedupe) }
  }
  const query = (statement: (built: ReturnType<typeof statementsIn>) => string): Query => {
    const { made, problems } = inScope(statement)
    return Query.make({ sql: made, problems })
  }

  const [viewed, unviewed] = A.partition(
    A.map(A.filter(classes, isComputed), (cls) => ({ cls, listed: query((built) => built.listNamed(cls.name)) })),
    (entry) => (A.isReadonlyArrayEmpty(entry.listed.problems) ? Result.succeed(entry) : Result.fail(entry))
  )
  const views = A.map(viewed, ({ cls, listed }) =>
    View.make({ name: sqlName(cls.name), term: cls.name, select: listed.sql })
  )
  const withoutView = A.map(unviewed, ({ cls, listed }) =>
    Unviewable.make({ term: cls.name, reason: `SQL cannot state ${A.join(listed.problems, ", ")}` })
  )

  /** Two terms that would share a table's name, each told against the one that took the name last. */
  const problems = A.reduce(
    [
      ...laidOut.takes,
      ...A.map(declaredTables, (table): Take => ({ name: table.table, term: table.cls })),
      ...A.map(views, (view): Take => ({ name: view.name, term: view.term }))
    ],
    { holders: R.empty<string, string>(), found: A.empty<string>() },
    ({ holders, found }, { name, term }) => ({
      holders: R.set(holders, name, term),
      found: R.get(holders, name).pipe(
        O.filter((holder) => holder !== term),
        O.match({
          onNone: () => found,
          onSome: (holder) => A.append(found, `${holder} and ${term} would both be the table ${name}`)
        })
      )
    })
  ).found

  return {
    ontology,
    dialect,
    tables,
    views,
    withoutView,
    problems,
    typeOf,
    storageOf: (property) =>
      O.match(pairsOf(property.name), {
        onSome: (table) => Storage.cases.Pairs.make({ table }),
        onNone: () =>
          O.match(columnOf(property.name), {
            onSome: ({ kind, column }) => Storage.cases.Column.make({ table: kind.table, column, id: kind.id }),
            onNone: () =>
              Storage.cases.Pairs.make({
                table: PairTable.make({ table: sqlName(property.name), subject: "string", value: "string" })
              })
          })
      }),
    declaredIn: (cls) =>
      kindOf(cls.name).pipe(
        O.map((kind) => DeclaredIn.cases.Kind.make({ table: kind.table, id: kind.id })),
        O.orElse(() =>
          declaredOf(cls.name).pipe(O.map((said) => DeclaredIn.cases.Declared.make({ table: said.table, id: said.id })))
        )
      ),
    literal: dual(2, (value: unknown, type: ValueType): Query => query((built) => built.literalOf(value, type))),
    members: (expression) => {
      const { made, problems: unstated } = inScope((built) => built.listOf(expression))
      return O.map(made, (sql) => Query.make({ sql, problems: unstated }))
    },
    has: dual(2, (expression: ClassExpression, individual: unknown): Query =>
      query((built) => {
        const of = built.literalOf(individual, typeOf(expression))
        return `SELECT CASE WHEN ${built.conditionOf(expression, of)} THEN 1 ELSE 0 END AS ok`
      })
    ),
    pairs: (property) => query((built) => built.pairsOf(property)),
    condition: dual(2, (expression: ClassExpression, of: string): Query =>
      query((built) => built.conditionOf(expression, of))
    )
  }
})

/**
 * The statements that make an ontology's tables, indexes and views in an empty database, in the order to run them.
 * Spanner names a table's key after its columns, not among them, and says whose rights a view reads with; MySQL has
 * no `CREATE INDEX IF NOT EXISTS`, so its indexes are made with the table.
 *
 * @category getters
 */
export const statements = (compiled: Compiled): ReadonlyArray<string> => {
  const { dialect } = compiled
  const keyOf = (table: Table): string =>
    A.join(
      A.map(table.key, (column) => quoted(column.name)),
      ", "
    )
  const columnsOf = (table: Table): ReadonlyArray<string> => [
    ...A.map(table.key, (column) => `${quoted(column.name)} ${keyType(column.type, dialect)} NOT NULL`),
    ...A.map(table.columns, (column) =>
      column.name === "_declared"
        ? dialect === "spanner"
          ? `"_declared" INT64 NOT NULL DEFAULT (0)`
          : `"_declared" INTEGER NOT NULL DEFAULT 0`
        : `${quoted(column.name)} ${(A.contains(table.indexed, column.name) ? keyType : columnType)(column.type, dialect)}`
    ),
    ...(dialect === "spanner" ? [] : [`PRIMARY KEY (${keyOf(table)})`]),
    ...(dialect === "mysql"
      ? A.map(table.indexed, (column) => `INDEX ${quoted(`${table.name}_${column}`)} (${quoted(column)})`)
      : [])
  ]
  return [
    ...A.flatMap(compiled.tables, (table) => [
      `CREATE TABLE IF NOT EXISTS ${quoted(table.name)} (${A.join(columnsOf(table), ", ")})${dialect === "spanner" ? ` PRIMARY KEY (${keyOf(table)})` : ""}`,
      ...A.map(
        dialect === "mysql" ? [] : table.indexed,
        (column) =>
          `CREATE INDEX IF NOT EXISTS ${quoted(`${table.name}_${column}`)} ON ${quoted(table.name)} (${quoted(column)})`
      )
    ]),
    ...A.flatMap(compiled.views, (view) =>
      Dialect.matchOrElse(
        dialect,
        {
          spanner: () => [`CREATE OR REPLACE VIEW ${quoted(view.name)} SQL SECURITY INVOKER AS ${view.select}`],
          sqlite: () => [
            `DROP VIEW IF EXISTS ${quoted(view.name)}`,
            `CREATE VIEW ${quoted(view.name)} AS ${view.select}`
          ]
        },
        () => [`CREATE OR REPLACE VIEW ${quoted(view.name)} AS ${view.select}`]
      )
    )
  ]
}
