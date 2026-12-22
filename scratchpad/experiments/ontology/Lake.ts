/**
 * An ontology in a lake: one table that is only ever appended to, a row per statement, and everything else a view over
 * it. It is the layout for Apache Iceberg and any other store written by a stream, where a row, once written, is not
 * changed. The views are the tables `Sql` keeps, under the same names and columns, and its view per computed class. A
 * property added later is a new view: the table never changes shape. What a reader must not break: every name reaches a
 * statement through `quoted` and every text through `text`, so no term or value is written into SQL unescaped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"

import type * as Aggregate from "@alchemy.run/domain/Aggregate"
import type * as Event from "@alchemy.run/domain/Event"
import * as DomainProjection from "@alchemy.run/domain/Projection"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { NamedClass, NamedProperty } from "./Expression.ts"
import { termOf } from "./Expression.ts"
import type { Entry, Handled, Sourcing } from "./Facts.ts"
import { statedBy, subjectOf } from "./Facts.ts"
import type { Executor } from "./Sql.ts"
import { NotCompilable, dialectOf, executorOf, make, setupFor, withDialect } from "./Sql.ts"
import type { Compiled, Table } from "./SqlCompile.ts"
import {
  Dialect,
  Storage,
  ValueType,
  columnType,
  compile,
  keyType,
  quoted,
  render,
  renderIn,
  sqlName,
  typeOfSchema
} from "./SqlCompile.ts"
import type { Store as OntologyStore } from "./Store.ts"
import { StoreError } from "./Store.ts"
import type { Ontology, StoreKey, Terms } from "./Vocabulary.ts"
import { OntologyDefect } from "./internal/defect.ts"
import { $I } from "./internal/identity.ts"
import { JsonText } from "./internal/text.ts"

/**
 * What a row of the lake says.
 *
 * **Details**
 *
 * `assert` gives a property a value; `retract` takes a value back, or every value when it names none.
 * `declare` and `undeclare` say an individual is, or is no longer, of a named class. `event` is an event of
 * the model as it was recorded.
 *
 * @see {@link Op.Encoded} for the `"assert" | "retract" | "declare" | "undeclare" | "event"` input
 * @category schemas
 */
// literal-case: the statements a row of the lake's table records, as its `op` column holds them
export const Op = LiteralKit(["assert", "retract", "declare", "undeclare", "event"]).pipe(
  $I.annotate("Op", { description: "What a row of the lake says." })
)

/**
 * What one row of the lake says.
 *
 * @category models
 */
export type Op = typeof Op.Type

export declare namespace Op {
  /**
   * A row's statement as it is encoded.
   *
   * @see {@link Op} for the schema that distinguishes the cases including `"assert"` and `"retract"`
   * @category models
   */
  export type Encoded = "assert" | "retract" | "declare" | "undeclare" | "event"
}

/**
 * One statement about one individual, as a row of the lake's table.
 *
 * **Details**
 *
 * The value is in the one column of its type; the others are null. An event's `term` is its tag, and `text`
 * its fields as JSON.
 *
 * @see {@link Row.Encoded} for fields such as `term` and `subject`
 * @category models
 */
export class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(
  S.Struct({
    term: S.String.pipe(S.annotateKey({ description: "The property, or the class, the row is about" })),
    subject: S.String.pipe(S.annotateKey({ description: "The individual, as text" })),
    op: Op.pipe(S.annotateKey({ description: "What the row says" })),
    text: S.NullOr(S.String).pipe(S.annotateKey({ description: "A text value, or any other value as JSON" })),
    integer: S.NullOr(S.Int).pipe(S.annotateKey({ description: "An integer value" })),
    decimal: S.NullOr(S.Finite).pipe(S.annotateKey({ description: "A decimal value" })),
    boolean: S.NullOr(S.Boolean).pipe(S.annotateKey({ description: "A boolean value" })),
    seq: S.Int.pipe(
      S.annotateKey({
        description:
          "The row's place among the rows of its term and subject: a later row has a greater one, the same row written twice the same one"
      })
    ),
    at: S.Int.pipe(S.annotateKey({ description: "When it was said, in milliseconds since the epoch" }))
  }).pipe($I.annotate("Row", { description: "One statement about one individual, as a row of the lake's table." }))
) {}

export declare namespace Row {
  /**
   * A row as it is encoded.
   *
   * @see {@link Row} for the schema that checks fields such as `term` and `subject`
   * @category models
   */
  export interface Encoded {
    readonly term: string
    readonly subject: string
    readonly op: Op.Encoded
    readonly text: string | null
    readonly integer: number | null
    readonly decimal: number | null
    readonly boolean: boolean | null
    readonly seq: number
    readonly at: number
  }
}

/**
 * The column of a row a value is kept in.
 *
 * @see {@link ValueColumn.Encoded} for the `"text" | "integer" | "decimal" | "boolean"` input
 * @category schemas
 */
// literal-case: the value columns of the lake's table, as a row names them
export const ValueColumn = LiteralKit(["text", "integer", "decimal", "boolean"]).pipe(
  $I.annotate("ValueColumn", { description: "The column of a row a value is kept in." })
)

/**
 * One column of a row a value is kept in.
 *
 * @category models
 */
export type ValueColumn = typeof ValueColumn.Type

export declare namespace ValueColumn {
  /**
   * A value column as it is encoded.
   *
   * @see {@link ValueColumn} for the schema that distinguishes the cases including `"text"` and `"integer"`
   * @category models
   */
  export type Encoded = "text" | "integer" | "decimal" | "boolean"
}

/**
 * An event class a lake can keep: its schema needs no services to encode or decode its events.
 *
 * @category models
 */
export type KeptEvent = Event.Any & S.ConstraintCodec<unknown, unknown, never, never>

/**
 * An aggregate whose events a lake can keep.
 *
 * @category models
 */
export type KeptAggregate = Aggregate.Any & { readonly definition: { readonly events: ReadonlyArray<KeptEvent> } }

/**
 * A projection whose events a lake keeps as they were recorded, from `Lake.Events`.
 *
 * @category models
 */
export interface Recording {
  readonly events: ReadonlyArray<KeptEvent>
}

/**
 * A projection whose events a lake keeps as they were recorded.
 *
 * @see {@link Recorded.Encoded} for the `Recording` input
 * @category schemas
 */
export const Recorded = S.declare(
  (input: unknown): input is Recording => P.hasProperty(input, "events") && A.isArray(input.events)
).pipe($I.annotate("Recorded", { description: "A projection whose events a lake keeps as they were recorded." }))

/**
 * A projection whose events a lake keeps.
 *
 * @category models
 */
export type Recorded = typeof Recorded.Type

export declare namespace Recorded {
  /**
   * The original {@link Recording} passes through unchanged.
   *
   * @see {@link Recorded} for the schema that checks the `Recording` input
   * @category models
   */
  export type Encoded = Recording
}

/**
 * The table of statements a lake reads and writes.
 *
 * **Details**
 *
 * Setup creates the lake’s own table. A table supplied by another catalog or schema must already exist. Use
 * the qualified SQL name that the engine expects.
 *
 * @see {@link Relation.Encoded} for the cases tagged `Own` and `Given`
 * @category schemas
 */
export const Relation = S.TaggedUnion({
  Own: {},
  Given: {
    sql: S.String.pipe(S.annotateKey({ description: "The table, as the engine's SQL writes it" }))
  }
}).pipe($I.annotate("Relation", { description: "The table of statements a lake reads and writes." }))

/**
 * The table of statements a lake reads and writes.
 *
 * @category models
 */
export type Relation = typeof Relation.Type

export declare namespace Relation {
  /**
   * A table of statements as it is encoded.
   *
   * @see {@link Relation} for the schema that checks the cases tagged `Own` and `Given`
   * @category models
   */
  export type Encoded = { readonly _tag: "Own" } | { readonly _tag: "Given"; readonly sql: string }
}

/**
 * How a lake is laid out, and how its store is made.
 *
 * @see {@link Options.Encoded} for fields such as `table` and `from`
 * @category models
 */
export class Options extends S.Opaque<Options, { readonly brand: unique symbol }>()(
  S.Struct({
    table: S.String.pipe(
      S.annotateKey({ description: "The name of the table of statements" }),
      S.withConstructorDefault(Effect.succeed("facts"))
    ),
    from: Relation.pipe(
      S.annotateKey({ description: "Whether the table of statements is the lake's own, or one the engine names" }),
      S.withConstructorDefault(Effect.succeed(Relation.cases.Own.make({})))
    ),
    events: S.Array(Recorded).pipe(
      S.annotateKey({ description: "The projections whose events are each a view of their own, from `Lake.Events`" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    setup: S.Boolean.pipe(
      S.annotateKey({ description: "Make the table if it is missing, and the views again, on first use" }),
      S.withConstructorDefault(Effect.succeed(true))
    ),
    schema: S.Option(S.String).pipe(
      S.annotateKey({ description: "The BigQuery dataset the table and views are in, as `project.dataset`" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("LakeOptions", { description: "How a lake is laid out, and how its store is made." }))
) {}

export declare namespace Options {
  /**
   * A lake's options as they are encoded.
   *
   * @see {@link Options} for the schema that checks fields such as `table` and `from`
   * @category models
   */
  export interface Encoded {
    readonly table: string
    readonly from: Relation.Encoded
    readonly events: ReadonlyArray<Recording>
    readonly setup: boolean
    readonly schema: O.Option<string>
  }
}

/** A text, as a SQL literal: a single quote inside it is doubled. */
const text = (value: string): string => `'${Str.replaceAll("'", "''")(value)}'`

/** A value as JSON text, or `null` when it has none. */
const jsonText = (value: unknown): string =>
  S.encodeUnknownResult(JsonText)(value).pipe(
    Result.mapError(() => "null"),
    Result.merge
  )

/** An individual as the text a row names it by. */
const asText = (individual: unknown): string =>
  P.isString(individual)
    ? individual
    : P.isNumber(individual) || P.isBigInt(individual)
      ? String(individual)
      : jsonText(individual)

/** The column a value of a type is kept in. */
const columnOf = (type: ValueType): ValueColumn =>
  ValueType.match(type, {
    integer: () => ValueColumn.Enum.integer,
    decimal: () => ValueColumn.Enum.decimal,
    boolean: () => ValueColumn.Enum.boolean,
    string: () => ValueColumn.Enum.text,
    json: () => ValueColumn.Enum.text
  })

/** The value columns of a row. */
interface Cells {
  readonly text: string | null
  readonly integer: number | null
  readonly decimal: number | null
  readonly boolean: boolean | null
}

const noValue: Cells = { text: null, integer: null, decimal: null, boolean: null }

/** A number its column can hold, or NULL: a number it cannot hold is written as NULL, not refused. */
const heldBy =
  (fits: (value: number) => boolean) =>
  (value: number): number | null =>
    fits(value) ? value : null

/** A value, or none, as the cells of a row. */
const cellsOf: {
  (type: ValueType): (value: O.Option<unknown>) => Cells
  (value: O.Option<unknown>, type: ValueType): Cells
} = dual(2, (value: O.Option<unknown>, type: ValueType): Cells =>
  O.match(value, {
    onNone: () => noValue,
    onSome: (given) =>
      ValueType.match(type, {
        integer: () => ({ ...noValue, integer: heldBy(S.is(S.Int))(Number(given)) }),
        decimal: () => ({ ...noValue, decimal: heldBy(S.is(S.Finite))(Number(given)) }),
        boolean: () => ({ ...noValue, boolean: Boolean(given) }),
        string: () => ({ ...noValue, text: P.isString(given) ? given : jsonText(given) }),
        json: () => ({ ...noValue, text: jsonText(given) })
      })
  })
)

/**
 * Where a row falls among the others.
 *
 * @category models
 */
export interface Order {
  readonly seq: number
  readonly at: number
}

/** What makes one row. */
interface Said {
  readonly term: string
  readonly individual: unknown
  readonly op: Op
  readonly order: Order
  readonly cells: Cells
}

const rowOf = ({ term, individual, op, order, cells }: Said): Row =>
  Row.make({ term, subject: asText(individual), op, ...cells, seq: order.seq, at: order.at })

/**
 * An ontology laid out for a lake: the rows its statements are written as, and the statements that make its table and
 * views.
 *
 * @category models
 */
export interface Layout {
  readonly table: string
  /** What makes the layout unusable. */
  readonly problems: ReadonlyArray<string>
  /** The row that gives a property a value, or with no value takes its values back. */
  readonly stated: {
    (subject: unknown, value: O.Option<unknown>, order: Order): (property: NamedProperty<string, any, any>) => Row
    (property: NamedProperty<string, any, any>, subject: unknown, value: O.Option<unknown>, order: Order): Row
  }
  /** The row that takes one value of a property back, or every value when it names none. */
  readonly retracted: {
    (subject: unknown, value: O.Option<unknown>, order: Order): (property: NamedProperty<string, any, any>) => Row
    (property: NamedProperty<string, any, any>, subject: unknown, value: O.Option<unknown>, order: Order): Row
  }
  /** The row that says an individual is, or is no longer, of a named class. */
  readonly declared: {
    (individual: unknown, said: boolean, order: Order): (cls: NamedClass<string, any>) => Row
    (cls: NamedClass<string, any>, individual: unknown, said: boolean, order: Order): Row
  }
  /** The statement that makes the table, and the one that indexes it. */
  readonly createTable: ReadonlyArray<string>
  /** The statements that make the views again, in the order to run them. */
  readonly createViews: ReadonlyArray<string>
  /** Each view's name and the query it is, in the order to make them. */
  readonly views: ReadonlyArray<{ readonly name: string; readonly select: string }>
  /** The table of statements, as the engine's SQL names it. */
  readonly facts: string
}

/** A lake's views read views, which pass the joins Spanner allows one query. */
const spannerRefusal = "a lake's views, which Spanner cannot answer: keep it in tables, with SpannerStore"

/** What a value is cast to, where MySQL and Spanner name it apart from a column's type. */
const castsOf = (dialect: Dialect): R.ReadonlyRecord<ValueType, string> =>
  Dialect.matchOrElse(
    dialect,
    {
      mysql: () => ({ integer: "SIGNED", decimal: "DOUBLE", boolean: "SIGNED", string: "CHAR", json: "CHAR" }),
      spanner: () => ({ integer: "INT64", decimal: "FLOAT64", boolean: "BOOL", string: "STRING", json: "STRING" })
    },
    () => ({
      integer: columnType("integer", dialect),
      decimal: columnType("decimal", dialect),
      boolean: columnType("boolean", dialect),
      string: columnType("string", dialect),
      json: columnType("string", dialect)
    })
  )

/** An event's fields and their schemas, but its tag. */
const fieldsOf = (event: Event.Any): ReadonlyArray<readonly [string, S.Top]> =>
  P.hasProperty(event, "fields") && P.isObject(event.fields)
    ? A.filterMap(R.toEntries(event.fields), ([name, schema]): Result.Result<readonly [string, S.Top], void> =>
        name !== "_tag" && S.isSchema(schema) ? Result.succeed([name, schema]) : Result.failVoid
      )
    : []

/** A property's column of a kind's row, as the lake's view of the kind reads it. */
interface Held {
  readonly property: NamedProperty
  readonly column: string
  readonly type: ValueType
}

/** A property kept as pairs, as the lake's view of its pairs reads it. */
interface Paired {
  readonly property: NamedProperty
  readonly subject: ValueType
  readonly value: ValueType
}

/** A class with a table of its own, as the lake's view of it reads it. */
interface Kept {
  readonly name: string
  readonly id: ValueType
}

const layoutOf: {
  (options: Options): (compiled: Compiled) => Layout
  (compiled: Compiled, options: Options): Layout
} = dual(2, (compiled: Compiled, options: Options): Layout => {
  const { ontology, dialect } = compiled
  const { table } = options
  const facts = Relation.match(options.from, { Own: () => quoted(table), Given: ({ sql }) => sql })
  const spanner = dialect === "spanner"
  const types: R.ReadonlyRecord<ValueColumn, string> = {
    integer: columnType("integer", dialect),
    decimal: columnType("decimal", dialect),
    boolean: columnType("boolean", dialect),
    text: columnType("string", dialect)
  }
  const casts = castsOf(dialect)

  /** A row's subject, as the kind's id. */
  const subject: {
    (id: ValueType): (alias: string) => string
    (alias: string, id: ValueType): string
  } = dual(2, (alias: string, id: ValueType): string =>
    id === "integer" || id === "decimal" ? `CAST(${alias}."subject" AS ${casts[id]})` : `${alias}."subject"`
  )
  /** A row's value, as the property's range. */
  const value: {
    (type: ValueType): (alias: string) => string
    (alias: string, type: ValueType): string
  } = dual(2, (alias: string, type: ValueType): string => `${alias}.${quoted(columnOf(type))}`)

  /** A property's pairs as they stand: each value given and not since taken back, nor, if functional, replaced. */
  const current: {
    (id: ValueType, type: ValueType): (property: NamedProperty<string, any, any>) => string
    (property: NamedProperty<string, any, any>, id: ValueType, type: ValueType): string
  } = dual(3, (property: NamedProperty<string, any, any>, id: ValueType, type: ValueType): string => {
    const term = text(property.name)
    const column = quoted(columnOf(type))
    const replaced = A.contains(property.characteristics, "Functional") ? ` OR b."op" = 'assert'` : ""
    return (
      `SELECT DISTINCT ${subject("a", id)} AS subject, ${value("a", type)} AS value FROM ${facts} a ` +
      `WHERE a."term" = ${term} AND a."op" = 'assert' AND NOT EXISTS (` +
      `SELECT 1 FROM ${facts} b WHERE b."term" = ${term} AND b."subject" = a."subject" AND b."seq" > a."seq" ` +
      `AND ((b."op" = 'retract' AND (b.${column} IS NULL OR b.${column} = a.${column}))${replaced}))`
    )
  })

  /** The individuals said to be of a class, and not since said not to be. */
  const said: {
    (id: ValueType): (cls: string) => string
    (cls: string, id: ValueType): string
  } = dual(2, (cls: string, id: ValueType): string => {
    const term = text(cls)
    return (
      `SELECT DISTINCT ${subject("a", id)} AS id FROM ${facts} a ` +
      `WHERE a."term" = ${term} AND a."op" = 'declare' AND NOT EXISTS (` +
      `SELECT 1 FROM ${facts} b WHERE b."term" = ${term} AND b."subject" = a."subject" ` +
      `AND b."seq" > a."seq" AND b."op" = 'undeclare')`
    )
  })

  const storages = R.collect(ontology.properties, (_key, property) => ({
    property,
    storage: compiled.storageOf(property)
  }))
  /** The properties kept as columns of a table, in the order of the ontology. */
  const columnsIn = (name: string): ReadonlyArray<Held> =>
    A.filterMap(storages, ({ property, storage }) =>
      Storage.match(storage, {
        Column: (held): Result.Result<Held, void> =>
          held.table === name
            ? Result.succeed({ property, column: held.column.name, type: held.column.type })
            : Result.failVoid,
        Pairs: (): Result.Result<Held, void> => Result.failVoid
      })
    )
  /** The property kept in a table of pairs. */
  const pairsIn = (name: string): O.Option<Paired> =>
    A.last(
      A.filterMap(storages, ({ property, storage }) =>
        Storage.match(storage, {
          Column: (): Result.Result<Paired, void> => Result.failVoid,
          Pairs: ({ table: pairs }): Result.Result<Paired, void> =>
            pairs.table === name
              ? Result.succeed({ property, subject: pairs.subject, value: pairs.value })
              : Result.failVoid
        })
      )
    )
  /** The class whose individuals a table holds. */
  const classIn = (name: string): O.Option<Kept> =>
    A.last(
      A.filterMap(R.values(ontology.classes), (cls) =>
        compiled.declaredIn(cls).pipe(
          O.filter((where) => where.table === name),
          O.match({
            onNone: (): Result.Result<Kept, void> => Result.failVoid,
            onSome: (where): Result.Result<Kept, void> => Result.succeed({ name: cls.name, id: where.id })
          })
        )
      )
    )

  /** A table of the SQL layout, as a view over the lake. A view's column needs a type, which a bare NULL lacks. */
  const viewOf = (laid: Table): string =>
    O.match(pairsIn(laid.name), {
      onSome: (pairs) => current(pairs.property, pairs.subject, pairs.value),
      onNone: () => {
        const cls = classIn(laid.name)
        const id = A.headNonEmpty(laid.key).type
        if (!A.some(laid.columns, (column) => column.name === "_declared")) {
          return O.match(cls, {
            onNone: () =>
              spanner
                ? `SELECT n.id AS id FROM (SELECT CAST(NULL AS ${casts[id]}) AS id) n WHERE 1 = 0`
                : `SELECT CAST(NULL AS ${casts[id]}) AS id WHERE 1 = 0`,
            onSome: (kept) => said(kept.name, id)
          })
        }
        const columns = columnsIn(laid.name)
        const terms = [
          ...A.map(columns, ({ property }) => property.name),
          ...cls.pipe(
            A.fromOption,
            A.map((kept) => kept.name)
          )
        ]
        const declared = O.match(cls, {
          onNone: () => ({ selected: [`0 AS "_declared"`], joins: A.empty<string>() }),
          onSome: (kept) => ({
            selected: [`CASE WHEN d.id IS NULL THEN 0 ELSE 1 END AS "_declared"`],
            joins: [`LEFT JOIN (${said(kept.name, id)}) d ON d.id = s.id`]
          })
        })
        const selected = [
          `s.id AS "id"`,
          ...declared.selected,
          ...A.map(columns, ({ column }, index) => `c${index}.value AS ${quoted(column)}`)
        ]
        const joins = [
          ...declared.joins,
          ...A.map(
            columns,
            ({ property, type }, index) =>
              `LEFT JOIN (${current(property, id, type)}) c${index} ON c${index}.subject = s.id`
          )
        ]
        const termList = A.join(A.map(terms, text), ", ")
        return (
          `SELECT ${A.join(selected, ", ")} FROM (SELECT DISTINCT ${subject("a", id)} AS id FROM ${facts} a ` +
          `WHERE a."term" IN (${Str.isNonEmpty(termList) ? termList : "NULL"})) s ${A.join(joins, " ")}`
        )
      }
    })

  /**
   * One field of an event's JSON, as a column of its type. Spanner reads a path only of a JSON value, which the text is
   * parsed to. Redshift reads a field that is not there as an empty text, which is no number, and casts no text to a
   * boolean.
   */
  const field: {
    (type: ValueType): (name: string) => string
    (name: string, type: ValueType): string
  } = dual(2, (name: string, type: ValueType): string => {
    const key = Str.replaceAll("'", "''")(name)
    const json = `a."text"`
    const cast = (scalar: string) =>
      type === "string" || type === "json" ? scalar : `CAST(${scalar} AS ${types[columnOf(type)]})`
    return Dialect.match(dialect, {
      mysql: () => {
        const found = `JSON_EXTRACT(${json}, '$."${Str.replaceAll('"', '\\"')(key)}"')`
        return type === "json"
          ? `CAST(${found} AS CHAR)`
          : type === "boolean"
            ? `CASE JSON_UNQUOTE(${found}) WHEN 'true' THEN TRUE WHEN 'false' THEN FALSE END`
            : type === "string"
              ? `JSON_UNQUOTE(${found})`
              : `CAST(JSON_UNQUOTE(${found}) AS ${casts[type]})`
      },
      sqlite: () => `json_extract(${json}, '$.${key}')`,
      postgres: () =>
        type === "json"
          ? `CAST(CAST(${json} AS json) -> '${key}' AS TEXT)`
          : cast(`CAST(${json} AS json) ->> '${key}'`),
      trino: () =>
        type === "json"
          ? `json_format(json_extract(${json}, '$.${key}'))`
          : cast(`json_extract_scalar(${json}, '$.${key}')`),
      clickhouse: () =>
        type === "json"
          ? `JSONExtractRaw(${json}, '${key}')`
          : `JSONExtract(${json}, '${key}', 'Nullable(${types[columnOf(type)]})')`,
      bigquery: () => (type === "json" ? `JSON_QUERY(${json}, '$.${key}')` : cast(`JSON_VALUE(${json}, '$.${key}')`)),
      spanner: () =>
        type === "json"
          ? `TO_JSON_STRING(JSON_QUERY(PARSE_JSON(${json}), '$.${key}'))`
          : cast(`JSON_VALUE(PARSE_JSON(${json}), '$.${key}')`),
      snowflake: () =>
        type === "json"
          ? `TO_JSON(GET(PARSE_JSON(${json}), '${key}'))`
          : `CAST(GET(PARSE_JSON(${json}), '${key}') AS ${types[columnOf(type)]})`,
      redshift: () =>
        type === "json" || type === "string"
          ? `json_extract_path_text(${json}, '${key}')`
          : type === "boolean"
            ? `CASE json_extract_path_text(${json}, '${key}') WHEN 'true' THEN TRUE WHEN 'false' THEN FALSE END`
            : cast(`NULLIF(json_extract_path_text(${json}, '${key}'), '')`)
    })
  })

  const given = A.flatMap(options.events, (projection) => projection.events)
  /** Each kind of event once, in the order it was first named, as it was last named. */
  const recorded = A.flatMap(A.dedupe(A.map(given, (event) => event.tag)), (tag) =>
    A.fromOption(A.findLast(given, (event) => event.tag === tag))
  )
  const eventViews = A.map(recorded, (event) => {
    const fields = fieldsOf(event)
    return {
      problems: A.filterMap(fields, ([name]) =>
        A.contains(["subject", "seq", "at"], name)
          ? Result.succeed(`the event ${event.tag} has a field ${name}, which its view's own column is`)
          : Result.failVoid
      ),
      view: {
        name: sqlName(event.tag),
        select:
          `SELECT DISTINCT a."subject" AS "subject", a."seq" AS "seq", a."at" AS "at"` +
          A.join(
            A.map(fields, ([name, schema]) => `, ${field(name, typeOfSchema(schema))} AS ${quoted(sqlName(name))}`),
            ""
          ) +
          ` FROM ${facts} a WHERE a."term" = ${text(event.tag)} AND a."op" = 'event'`
      }
    }
  })
  const taken = [...compiled.tables, ...compiled.views]

  const problems = [
    ...compiled.problems,
    ...(spanner ? [spannerRefusal] : []),
    ...A.filterMap(taken, (laid) =>
      laid.name === table
        ? Result.succeed(`a term and the table of statements would both be ${table}`)
        : Result.failVoid
    ),
    ...A.flatMap(eventViews, (made) => made.problems),
    ...A.filterMap(eventViews, ({ view }) =>
      A.some(taken, (laid) => laid.name === view.name)
        ? Result.succeed(`a term and an event would both be the view ${view.name}`)
        : Result.failVoid
    )
  ]

  const views = [
    ...A.map(compiled.tables, (laid) => ({ name: laid.name, select: viewOf(laid) })),
    ...A.map(compiled.views, (view) => ({ name: view.name, select: view.select })),
    ...A.map(eventViews, ({ view }) => view)
  ]
  const cascade = dialect === "postgres" ? " CASCADE" : ""

  const typeOfValue = (property: NamedProperty<string, any, any>): ValueType =>
    Storage.match(compiled.storageOf(property), {
      Column: (held) => held.column.type,
      Pairs: (pairs) => pairs.table.value
    })

  /** Every table of Spanner has a key, and a row of the lake has none of its own; ClickHouse holds no null unasked. */
  const createTable = Relation.guards.Given(options.from)
    ? []
    : Dialect.matchOrElse(
        dialect,
        {
          postgres: () => [
            `CREATE TABLE IF NOT EXISTS ${facts} ("term" TEXT NOT NULL, "subject" TEXT NOT NULL, "op" TEXT NOT NULL, ` +
              `"text" TEXT, "integer" ${types.integer}, "decimal" ${types.decimal}, "boolean" ${types.boolean}, ` +
              `"seq" ${types.integer} NOT NULL, "at" ${types.integer} NOT NULL)`,
            `CREATE INDEX IF NOT EXISTS ${quoted(`${table}_term_subject`)} ON ${facts} ("term", "subject", "seq")`
          ],
          sqlite: () => [
            `CREATE TABLE IF NOT EXISTS ${facts} ("term" TEXT NOT NULL, "subject" TEXT NOT NULL, "op" TEXT NOT NULL, ` +
              `"text" TEXT, "integer" ${types.integer}, "decimal" ${types.decimal}, "boolean" ${types.boolean}, ` +
              `"seq" ${types.integer} NOT NULL, "at" ${types.integer} NOT NULL)`,
            `CREATE INDEX IF NOT EXISTS ${quoted(`${table}_term_subject`)} ON ${facts} ("term", "subject", "seq")`
          ],
          spanner: () => [
            `CREATE TABLE IF NOT EXISTS ${facts} ("id" STRING(36) DEFAULT (GENERATE_UUID()), ` +
              `"term" ${types.text} NOT NULL, "subject" ${types.text} NOT NULL, "op" ${types.text} NOT NULL, ` +
              `"text" ${types.text}, "integer" ${types.integer}, "decimal" ${types.decimal}, "boolean" ${types.boolean}, ` +
              `"seq" ${types.integer} NOT NULL, "at" ${types.integer} NOT NULL) PRIMARY KEY ("id")`
          ],
          mysql: () => [
            `CREATE TABLE IF NOT EXISTS ${facts} ("term" ${keyType("string", dialect)} NOT NULL, ` +
              `"subject" ${keyType("string", dialect)} NOT NULL, "op" ${keyType("string", dialect)} NOT NULL, ` +
              `"text" ${types.text}, "integer" ${types.integer}, "decimal" ${types.decimal}, "boolean" ${types.boolean}, ` +
              `"seq" ${types.integer} NOT NULL, "at" ${types.integer} NOT NULL, ` +
              `INDEX ${quoted(`${table}_term_subject`)} ("term", "subject", "seq"))`
          ],
          clickhouse: () => [
            `CREATE TABLE IF NOT EXISTS ${facts} ("term" ${types.text}, "subject" ${types.text}, "op" ${types.text}, ` +
              `"text" Nullable(${types.text}), "integer" Nullable(${types.integer}), "decimal" Nullable(${types.decimal}), ` +
              `"boolean" Nullable(${types.boolean}), "seq" ${types.integer}, "at" ${types.integer}) ` +
              `ENGINE = MergeTree ORDER BY ("term", "subject", "seq")`
          ]
        },
        () => [
          `CREATE TABLE IF NOT EXISTS ${facts} ("term" ${types.text}, "subject" ${types.text}, "op" ${types.text}, ` +
            `"text" ${types.text}, "integer" ${types.integer}, "decimal" ${types.decimal}, "boolean" ${types.boolean}, ` +
            `"seq" ${types.integer}, "at" ${types.integer})`
        ]
      )

  /** A view may read another: every one goes before any is made again. A view of Spanner says whose rights it reads with. */
  const createViews =
    dialect === "postgres" || dialect === "sqlite"
      ? [
          ...A.map(A.reverse(views), (view) => `DROP VIEW IF EXISTS ${quoted(view.name)}${cascade}`),
          ...A.map(views, (view) => `CREATE VIEW ${quoted(view.name)} AS ${view.select}`)
        ]
      : A.map(
          views,
          (view) =>
            `CREATE OR REPLACE VIEW ${quoted(view.name)}${spanner ? " SQL SECURITY INVOKER" : ""} AS ${view.select}`
        )

  return {
    table,
    problems,
    stated: dual(
      4,
      (property: NamedProperty<string, any, any>, individual: unknown, given: O.Option<unknown>, order: Order): Row =>
        rowOf({
          term: property.name,
          individual,
          op: O.isNone(given) ? Op.Enum.retract : Op.Enum.assert,
          order,
          cells: cellsOf(given, typeOfValue(property))
        })
    ),
    retracted: dual(
      4,
      (property: NamedProperty<string, any, any>, individual: unknown, given: O.Option<unknown>, order: Order): Row =>
        rowOf({
          term: property.name,
          individual,
          op: Op.Enum.retract,
          order,
          cells: cellsOf(given, typeOfValue(property))
        })
    ),
    declared: dual(4, (cls: NamedClass<string, any>, individual: unknown, isSaid: boolean, order: Order): Row =>
      rowOf({
        term: cls.name,
        individual,
        op: isSaid ? Op.Enum.declare : Op.Enum.undeclare,
        order,
        cells: noValue
      })
    ),
    createTable,
    views,
    createViews,
    facts
  }
})

/**
 * An ontology's layout in a lake, for the engine that will read it.
 *
 * **Example:** The rows and the views of the bank
 * ```typescript
 * const lake = Lake.layout(BankOntology, "postgres", Lake.Options.make({}));
 * lake.stated(Balance, accountId, Option.some(-20), { seq: 7, at: Date.now() });
 * // { term: "Balance", subject: "a-1", op: "assert", integer: -20, seq: 7, … }
 * ```
 *
 * @category getters
 */
export const layout: {
  (dialect: Dialect, options: Options): (ontology: Terms) => Layout
  (ontology: Terms, dialect: Dialect, options: Options): Layout
} = dual(3, (ontology: Terms, dialect: Dialect, options: Options): Layout =>
  layoutOf(compile(ontology, dialect), options)
)

/**
 * The statements that make an ontology's table of statements and the views over it, for a migration file. Every one is
 * safe to run again.
 *
 * @category getters
 */
export const ddl: {
  (dialect: Dialect, options: Options): (ontology: Terms) => ReadonlyArray<string>
  (ontology: Terms, dialect: Dialect, options: Options): ReadonlyArray<string>
} = dual(3, (ontology: Terms, dialect: Dialect, options: Options): ReadonlyArray<string> => {
  const made = layout(ontology, dialect, options)
  return A.map([...made.createTable, ...made.createViews], (statement) => renderIn(statement, dialect, options.schema))
})

/**
 * The rows could not be written to the lake.
 *
 * @see {@link WriteError.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class WriteError extends S.TaggedError<WriteError, { readonly brand: unique symbol }>($I.id("WriteError"))(
  "LakeWriteError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Which rows were refused, and where" })),
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "What the writer failed with" }))
  },
  { description: "The rows could not be written to the lake." }
) {}

export declare namespace WriteError {
  /**
   * A refused write as it is encoded.
   *
   * @see {@link WriteError} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LakeWriteError"
    readonly message: string
    readonly cause: unknown
  }
}

/**
 * What a lake's rows are written by.
 *
 * @category models
 */
export interface WriterShape {
  readonly write: (rows: ReadonlyArray<Row>) => Effect.Effect<void, WriteError, RuntimeContext>
}

/**
 * Where a lake's rows are written: a stream into an Iceberg table, or a table of a database. It may be given the same
 * row more than once.
 *
 * @category services
 */
export class Writer extends Context.Service<Writer, WriterShape>()(
  "@inventory/scratchpad/experiments/ontology/Lake/Writer"
) {}

/** A lake's own write it refuses is a defect, so the batch is retried. */
const ownWriteRefused = (cause: unknown) =>
  Effect.die(OntologyDefect.make({ message: "A projection's own lake refused a write.", cause: O.some(cause) }))

/**
 * One event of a projection's batch, as a lake's handler reads it.
 *
 * @category models
 */
export interface LakeEntry extends Entry {
  readonly envelope: { readonly at: DateTime.Utc }
  readonly position: number
}

/**
 * How a `Facts.Projection` writes to a lake: the lake's layout, and how the projection runs.
 *
 * @category models
 */
export interface ProjectionOptions {
  readonly lake: Options
  /** How many inputs of one key are written at once, and how long to wait for them. */
  readonly projection: DomainProjection.Options
}

/**
 * The Layer of a `Facts.Projection` that writes to a lake: each event becomes a row per property it states. It needs a
 * `Lake.Writer`. The rows are the same for every engine: only the views differ.
 *
 * **Example:** An account's events, as rows of the lake
 * ```typescript
 * export const AccountHistoryLive = Lake.toLayer(AccountHistory, BankOntology, {
 *   lake: Lake.Options.make({}),
 *   projection: {},
 * });
 * ```
 *
 * @category layers
 */
export const toLayer: {
  (
    ontology: Terms,
    options: ProjectionOptions
  ): <I>(projection: Handled<I, LakeEntry> & Sourcing) => Layer.Layer<I, never, Writer>
  <I>(
    projection: Handled<I, LakeEntry> & Sourcing,
    ontology: Terms,
    options: ProjectionOptions
  ): Layer.Layer<I, never, Writer>
} = dual(
  3,
  <I>(
    projection: Handled<I, LakeEntry> & Sourcing,
    ontology: Terms,
    options: ProjectionOptions
  ): Layer.Layer<I, never, Writer> =>
    projection.toLayer(
      Effect.gen(function* () {
        const writer = yield* Writer
        const lake = layout(ontology, "postgres", options.lake)
        const stated = statedBy(projection.sources())
        return Effect.fnUntraced(function* (
          batch: ReadonlyArray<LakeEntry>
        ): Effect.fn.Return<void, never, RuntimeContext> {
          const rows = A.flatMap(batch, (entry) => {
            const order: Order = { seq: entry.position, at: DateTime.toEpochMillis(entry.envelope.at) }
            return A.map(stated(entry), ({ property, value }) =>
              lake.stated(property, subjectOf(entry.key), value, order)
            )
          })
          if (A.isReadonlyArrayNonEmpty(rows)) yield* writer.write(rows).pipe(Effect.catch(ownWriteRefused))
        })
      }),
      options.projection
    )
)

/**
 * A projection that keeps a model's events in a lake as they were recorded.
 *
 * @category models
 */
export type EventsProjection<
  Name extends string = string,
  S extends KeptAggregate = KeptAggregate
> = DomainProjection.ProjectionClass<Name, readonly [S], S, ReadonlyArray<Event.Any>, readonly []> & Recording

/**
 * What a `Lake.Events` projection keeps.
 *
 * @category models
 */
export interface EventsOf<S extends KeptAggregate> {
  /** The aggregate whose events are kept. */
  readonly from: S
  /** The kinds of event to keep; None keeps every event of the aggregate. */
  readonly events: O.Option<ReadonlyArray<KeptEvent>>
}

/**
 * A projection that keeps an aggregate's events in the lake as they were recorded, beside the facts they state: each
 * event is a row, and each kind of event a view with a column per field. List it in the model's `projections`, provide
 * its Layer with `Lake.eventsToLayer`, and name it in the lake's `events` so its views are made.
 *
 * **Example:** Every event of an account, for whoever analyses them
 * ```typescript
 * export class AccountEvents extends Lake.Events("AccountEvents", { from: Account, events: Option.none() }) {}
 * ```
 *
 * @category constructors
 */
export const Events: {
  <S extends KeptAggregate>(given: EventsOf<S>): <const Name extends string>(name: Name) => EventsProjection<Name, S>
  <const Name extends string, S extends KeptAggregate>(name: Name, given: EventsOf<S>): EventsProjection<Name, S>
} = dual(
  2,
  <const Name extends string, S extends KeptAggregate>(name: Name, given: EventsOf<S>): EventsProjection<Name, S> => {
    const events = given.events.pipe(
      O.orElseSome(() => given.from.definition.events),
      A.fromOption,
      A.flatten
    )
    const projection = DomainProjection.make<Name, readonly [S], S, ReadonlyArray<Event.Any>>(name, () => ({
      from: [given.from],
      key: given.from,
      on: [...events]
    }))
    return Object.assign(projection, { events })
  }
)

/**
 * One event of a `Lake.Events` projection's batch, as its handler reads it.
 *
 * @category models
 */
export interface EventEntry {
  readonly key: unknown
  readonly event: { readonly _tag: string }
  readonly envelope: { readonly at: DateTime.Utc }
  readonly position: number
}

/**
 * The Layer of a `Lake.Events` projection: each event becomes a row of the lake's table. It needs a `Lake.Writer`. An
 * event the model recorded is one its own schema encodes, and the lake is this projection's own: a write it refuses is
 * a defect, and is retried.
 *
 * @category layers
 */
export const eventsToLayer: {
  (
    options: DomainProjection.Options
  ): <I>(projection: Handled<I, EventEntry> & Recording) => Layer.Layer<I, never, Writer>
  <I>(projection: Handled<I, EventEntry> & Recording, options: DomainProjection.Options): Layer.Layer<I, never, Writer>
} = dual(
  2,
  <I>(
    projection: Handled<I, EventEntry> & Recording,
    options: DomainProjection.Options
  ): Layer.Layer<I, never, Writer> =>
    projection.toLayer(
      Effect.gen(function* () {
        const writer = yield* Writer
        /** An entry as a row, when its event is one the projection keeps. */
        const rowsOf = (entry: EventEntry) =>
          O.match(
            A.findLast(projection.events, (event) => S.is(event)(entry.event)),
            {
              onNone: () => Effect.succeed(A.empty<Row>()),
              onSome: (event) =>
                S.encodeUnknownEffect(S.toCodecJson(event))(entry.event).pipe(
                  Effect.flatMap((encoded) =>
                    S.encodeUnknownEffect(JsonText)(P.isObject(encoded) ? R.remove(encoded, "_tag") : {})
                  ),
                  Effect.map((fields) => [
                    Row.make({
                      term: event.tag,
                      subject: asText(subjectOf(entry.key)),
                      op: Op.Enum.event,
                      ...noValue,
                      text: fields,
                      seq: entry.position,
                      at: DateTime.toEpochMillis(entry.envelope.at)
                    })
                  ])
                )
            }
          )
        return Effect.fnUntraced(function* (
          batch: ReadonlyArray<EventEntry>
        ): Effect.fn.Return<void, unknown, RuntimeContext> {
          const each = yield* Effect.forEach(batch, rowsOf, { concurrency: 1 })
          const rows = A.flatten(each)
          if (A.isReadonlyArrayNonEmpty(rows)) yield* writer.write(rows)
        }, Effect.catch(ownWriteRefused))
      }),
      options
    )
)

/** Where a row is appended, and what its `seq` is. */
interface Into {
  readonly facts: string
  readonly dialect: Dialect
  readonly seq: string
  /** What the `SELECT` of the row reads from, when its `seq` is computed from the rows there are. */
  readonly from: string
}

/** A number as SQL: one that is not finite is NULL. */
const numberText = (n: number | null): string =>
  O.fromNullOr(n).pipe(O.filter(Number.isFinite), O.match({ onNone: () => "NULL", onSome: (finite) => `${finite}` }))

const insert: {
  (into: Into): (row: Row) => string
  (row: Row, into: Into): string
} = dual(2, (row: Row, { facts, dialect, seq, from }: Into): string => {
  const boolean = O.match(O.fromNullOr(row.boolean), {
    onNone: () => "NULL",
    onSome: (flag) => (dialect === "sqlite" ? (flag ? "1" : "0") : flag ? "TRUE" : "FALSE")
  })
  return (
    `INSERT INTO ${facts} ("term", "subject", "op", "text", "integer", "decimal", "boolean", "seq", "at") ` +
    `SELECT ${text(row.term)}, ${text(row.subject)}, ${text(row.op)}, ${O.match(O.fromNullOr(row.text), { onNone: () => "NULL", onSome: text })}, ` +
    `${numberText(row.integer)}, ${numberText(row.decimal)}, ${boolean}, ${seq}, ${numberText(row.at)}${from}`
  )
})

/**
 * A `Lake.Writer` that appends to the table of a SQL database: the lake's layout where there is no lake, as in a test.
 * It makes the table if it is missing. Its shape does not depend on the ontology.
 *
 * @category layers
 */
export const SqlWriter = (options: Options): Layer.Layer<Writer, NotCompilable, SqlClient.SqlClient> =>
  Layer.effect(
    Writer,
    SqlClient.SqlClient.pipe(
      Effect.flatMap((sql) =>
        O.match(dialectOf(sql), {
          onNone: () =>
            Effect.fail(
              NotCompilable.make({
                message: "A lake's table is made for Postgres, MySQL and SQLite, and the SqlClient speaks none of them."
              })
            ),
          onSome: (dialect) => {
            const { table } = options
            const refused = (cause: unknown) =>
              WriteError.make({ message: `The database refused a row of ${table}.`, cause })
            const { createTable, facts } = layoutOf(
              compile({ name: table, namespace: "", classes: {}, properties: {} }, dialect),
              options
            )
            const into: Into = {
              facts,
              dialect,
              seq: "",
              from: ""
            }
            return Effect.map(
              setupFor(dialect, executorOf(sql, dialect).run).pipe(
                Effect.flatMap((written) =>
                  Effect.forEach(createTable, (statement) => sql.unsafe(render(written(statement), dialect)), {
                    discard: true,
                    concurrency: 1
                  })
                ),
                Effect.mapError(refused),
                Effect.cached
              ),
              (setup) => {
                const write: WriterShape["write"] = (rows) =>
                  Effect.andThen(
                    setup,
                    Effect.forEach(
                      rows,
                      (row) =>
                        sql
                          .unsafe(render(insert(row, { ...into, seq: `${row.seq}` }), dialect))
                          .pipe(Effect.mapError(refused)),
                      { discard: true, concurrency: 1 }
                    )
                  )
                return Writer.of({ write })
              }
            )
          }
        })
      )
    )
  )

/** NUL, which no table's name holds: it fences the mark below. */
const nul = String.fromCharCode(0)
/** Where a table's name goes in a statement written before the name is known. */
const unnamed = `"${nul}lake${nul}"`
/** The mark, as any dialect's rendering leaves it. */
const marked = new RegExp(`["\`]${nul}lake${nul}["\`]`, "g")

/** A row written here follows every row there is. */
const next = `COALESCE(MAX("seq"), 0) + 1`

/**
 * What a lake's store is made over: the dialect its statements are written in, what runs them, and the lake's options.
 *
 * @category models
 */
interface Over {
  readonly dialect: Dialect
  readonly executor: Executor
  readonly options: Options
}

/** A lake's store over whatever runs its dialect's statements. */
const over: {
  (using: Over): <Name extends string>(ontology: Ontology<Name, any>) => Effect.Effect<OntologyStore, NotCompilable>
  <Name extends string>(ontology: Ontology<Name, any>, using: Over): Effect.Effect<OntologyStore, NotCompilable>
} = dual(
  2,
  <Name extends string>(
    ontology: Ontology<Name, any>,
    { dialect, executor, options }: Over
  ): Effect.Effect<OntologyStore, NotCompilable> => {
    const compiled = compile(ontology, dialect)
    const lake = layoutOf(compiled, options)
    return A.match(lake.problems, {
      onNonEmpty: (problems) =>
        Effect.fail(
          NotCompilable.make({
            message: `The ontology ${termOf(ontology).name} cannot be laid out in a lake: ${A.join(problems, "; ")}.`
          })
        ),
      onEmpty: () =>
        make(compiled, {
          executor,
          setup: options.setup,
          keeping: O.some({
            setup: [...lake.createTable, ...lake.createViews],
            writes: ({ run }) => {
              const into: Into = { facts: lake.facts, dialect, seq: next, from: ` FROM ${lake.facts}` }
              const append = (row: Row) => Effect.asVoid(run(insert(row, into)))
              const now = Effect.map(DateTime.now, (at): Order => ({ seq: 0, at: DateTime.toEpochMillis(at) }))
              return {
                assert: dual(3, (property: NamedProperty<string, any, any>, subject: unknown, value: unknown) =>
                  P.isUndefined(value)
                    ? Effect.fail(StoreError.make({ message: `${property.name} cannot be given no value.` }))
                    : Effect.flatMap(now, (at) => append(lake.stated(property, subject, O.some(value), at)))
                ),
                retract: dual(
                  3,
                  (property: NamedProperty<string, any, any>, subject: unknown, value: O.Option<unknown>) =>
                    Effect.flatMap(now, (at) => append(lake.retracted(property, subject, value, at)))
                ),
                declare: dual(2, (cls: NamedClass<string, any>, individual: unknown) =>
                  O.isNone(compiled.declaredIn(cls))
                    ? Effect.fail(
                        StoreError.make({
                          message: `${cls.name} is computed from an expression: nothing can be said to be of it.`
                        })
                      )
                    : Effect.flatMap(now, (at) => append(lake.declared(cls, individual, true, at)))
                ),
                undeclare: dual(2, (cls: NamedClass<string, any>, individual: unknown) =>
                  Effect.flatMap(now, (at) => append(lake.declared(cls, individual, false, at)))
                )
              }
            }
          })
        })
    })
  }
)

/**
 * An ontology's store over a lake's layout in a SQL database: every write appends a row, and every read is a query
 * over the views. Its reads are how an engine that speaks Postgres, MySQL or SQLite reads a lake; its writes are for
 * one writer at a time, as in a test.
 *
 * **Example:** The bank's statements, kept as they were made
 * ```typescript
 * const BankStore = Lake.Store(BankOntology, Lake.Options.make({})).pipe(Layer.provide(Sqlite));
 * ```
 *
 * @category layers
 */
export const Store: {
  (
    options: Options
  ): <Name extends string>(
    ontology: Ontology<Name, any>
  ) => Layer.Layer<StoreKey<Name>, NotCompilable, SqlClient.SqlClient>
  <Name extends string>(
    ontology: Ontology<Name, any>,
    options: Options
  ): Layer.Layer<StoreKey<Name>, NotCompilable, SqlClient.SqlClient>
} = dual(
  2,
  <Name extends string>(
    ontology: Ontology<Name, any>,
    options: Options
  ): Layer.Layer<StoreKey<Name>, NotCompilable, SqlClient.SqlClient> =>
    Layer.effect(
      ontology.Store,
      withDialect({
        name: termOf(ontology).name,
        build: ({ sql, dialect }) => over(ontology, { dialect, executor: executorOf(sql, dialect), options })
      })
    )
)

/**
 * What a lake's engine is.
 *
 * @category models
 */
export interface EngineShape {
  /** The SQL the engine speaks. */
  readonly dialect: Dialect
  /** The lake's table as the engine names it, when the engine was told which it is. It is read on first use. */
  readonly table?: Effect.Effect<string>
  /**
   * Where the engine keeps the table and views, when a statement must say so: a BigQuery dataset, as
   * `project.dataset`. It is read on the store's first statement.
   */
  readonly schema?: Effect.Effect<string>
  /** Make the lake's table and views, given every statement at once, when the engine changes its schema that way. */
  readonly setup?: (statements: ReadonlyArray<string>) => Effect.Effect<void, StoreError>
  /** Run one statement and give back its rows, each by column name. */
  readonly query: (sql: string) => Effect.Effect<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError>
}

/**
 * The engine that reads a lake: Athena, Trino, or anything else that runs the dialect it names over the lake's table.
 *
 * @category services
 */
export class Engine extends Context.Service<Engine, EngineShape>()(
  "@inventory/scratchpad/experiments/ontology/Lake/Engine"
) {}

/**
 * An ontology's store over a lake, read by the lake's own engine: every read is a query the engine runs over the
 * views. Its writes append a row through the engine, one writer at a time: a lake is written by its projections
 * (`Lake.toLayer`), and these are for a test or a correction made by hand. An engine that reads a lake has no
 * transactions: a lake's writes need none. When the engine names the table only on first use, the statements are
 * written with a mark where the table's name goes.
 *
 * @category layers
 */
export const EngineStore: {
  (
    options: Options
  ): <Name extends string>(ontology: Ontology<Name, any>) => Layer.Layer<StoreKey<Name>, NotCompilable, Engine>
  <Name extends string>(
    ontology: Ontology<Name, any>,
    options: Options
  ): Layer.Layer<StoreKey<Name>, NotCompilable, Engine>
} = dual(
  2,
  <Name extends string>(
    ontology: Ontology<Name, any>,
    options: Options
  ): Layer.Layer<StoreKey<Name>, NotCompilable, Engine> =>
    Layer.effect(
      ontology.Store,
      Effect.gen(function* () {
        const engine = yield* Engine
        const schema = yield* Effect.cached(
          O.fromUndefinedOr(engine.schema).pipe(
            O.match({
              onNone: () => Effect.succeed(O.none<string>()),
              onSome: Effect.asSome
            })
          )
        )
        const written = (statement: string) =>
          Effect.map(schema, (within) => renderIn(statement, engine.dialect, within))
        const together = O.fromUndefinedOr(engine.setup)
        const direct: Executor = {
          run: (statement) => Effect.flatMap(written(statement), engine.query),
          transaction: (effect) => effect,
          setup: O.map(
            together,
            (all) => (statements: ReadonlyArray<string>) =>
              Effect.flatMap(Effect.forEach(statements, written, { concurrency: 1 }), all)
          )
        }
        const byMark = (named: Effect.Effect<string>): Executor => ({
          run: (statement) =>
            Effect.flatMap(Effect.all([named, written(statement)], { concurrency: 1 }), ([name, made]) =>
              engine.query(Str.replaceAll(marked, name)(made))
            ),
          transaction: (effect) => effect,
          setup: O.map(
            together,
            (all) => (statements: ReadonlyArray<string>) =>
              Effect.flatMap(
                Effect.all([named, Effect.forEach(statements, written, { concurrency: 1 })], { concurrency: 1 }),
                ([name, made]) => all(A.map(made, (statement) => Str.replaceAll(marked, name)(statement)))
              )
          )
        })
        const withFrom = (sql: string): Options =>
          Options.make({
            table: options.table,
            from: Relation.cases.Given.make({ sql }),
            events: options.events,
            setup: options.setup,
            schema: options.schema
          })
        return yield* Relation.match(options.from, {
          Given: () => over(ontology, { dialect: engine.dialect, executor: direct, options }),
          Own: () =>
            O.match(O.fromUndefinedOr(engine.table), {
              onNone: () => over(ontology, { dialect: engine.dialect, executor: direct, options }),
              onSome: (table) =>
                table.pipe(
                  Effect.cached,
                  Effect.flatMap((named) =>
                    over(ontology, { dialect: engine.dialect, executor: byMark(named), options: withFrom(unnamed) })
                  )
                )
            })
        })
      })
    )
)
