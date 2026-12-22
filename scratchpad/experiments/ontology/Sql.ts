/**
 * An ontology in a SQL database: a table per kind of thing, a column or a pair table per property, a view per computed
 * class, and every expression answered by a query.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { ViolationRule } from "./Evaluate.ts"
import { Violation } from "./Evaluate.ts"
import type { ClassExpression, ClassInput, NamedClass, NamedProperty, PropertyExpression } from "./Expression.ts"
import { Characteristic, domainOf, isDatatype, rangeOf, satisfies, termOf, toClass } from "./Expression.ts"
import type { Compiled, Table } from "./SqlCompile.ts"
import {
  DeclaredIn,
  Dialect,
  Query,
  Storage,
  ValueType,
  columnType,
  compile,
  keyType,
  quoted,
  render,
  statements
} from "./SqlCompile.ts"
import type { Store as OntologyStore } from "./Store.ts"
import { NotListable, StoreError, ofTerms } from "./Store.ts"
import type { Ontology, StoreKey, Terms } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"
import { JsonText } from "./internal/text.ts"

export { Dialect } from "./SqlCompile.ts"

/**
 * The ontology cannot be kept in this database.
 *
 * **Details**
 *
 * The client may use an unsupported dialect, or two terms may map to the same table.
 *
 * @see {@link NotCompilable.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class NotCompilable extends S.TaggedError<NotCompilable, { readonly brand: unique symbol }>(
  $I.id("NotCompilable")
)(
  "NotCompilable",
  {
    message: S.String.pipe(S.annotateKey({ description: "Why the ontology cannot be kept in this database" }))
  },
  { description: "The ontology cannot be kept in this database." }
) {}

export declare namespace NotCompilable {
  /**
   * A refusal to compile as it is encoded.
   *
   * @see {@link NotCompilable} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotCompilable"
    readonly message: string
  }
}

/**
 * How a SQL store is made.
 *
 * @see {@link StoreOptions.Encoded} for the `setup` field
 * @category models
 */
export class StoreOptions extends S.Opaque<StoreOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    setup: S.Boolean.pipe(
      S.annotateKey({ description: "Make missing tables, columns and views on first use" }),
      S.withConstructorDefault(Effect.succeed(true))
    )
  }).pipe($I.annotate("StoreOptions", { description: "How a SQL store is made." }))
) {}

export declare namespace StoreOptions {
  /**
   * A store's options as they are encoded.
   *
   * @see {@link StoreOptions} for the schema that checks the `setup` field
   * @category models
   */
  export interface Encoded {
    readonly setup: boolean
  }
}

/**
 * The statements that make an ontology's tables, indexes and views, for a migration file. Every one is safe to run
 * again.
 *
 * **Example:** The bank's schema for Postgres
 * ```typescript
 * OntologySql.ddl(BankOntology, "postgres");
 * // CREATE TABLE IF NOT EXISTS "account" ("id" TEXT NOT NULL, "_declared" INTEGER NOT NULL DEFAULT 0,
 * //   "held_by" TEXT, "balance" BIGINT, PRIMARY KEY ("id"))
 * // CREATE OR REPLACE VIEW "overdrawn" AS SELECT …
 * ```
 *
 * @category getters
 */
export const ddl: {
  (dialect: Dialect): (ontology: Terms) => ReadonlyArray<string>
  (ontology: Terms, dialect: Dialect): ReadonlyArray<string>
} = dual(2, (ontology: Terms, dialect: Dialect): ReadonlyArray<string> =>
  A.map(statements(compile(ontology, dialect)), (statement) => render(statement, dialect))
)

/**
 * The query that lists a class's individuals, as rows of one column, `id`. None when they cannot be listed, or SQL
 * cannot state the class.
 *
 * **Example:** The overdrawn accounts, as SQL
 * ```typescript
 * OntologySql.select(BankOntology, Overdrawn, "postgres");
 * ```
 *
 * @category getters
 */
export const select: {
  (expression: ClassInput<any>, dialect: Dialect): (ontology: Terms) => O.Option<string>
  (ontology: Terms, expression: ClassInput<any>, dialect: Dialect): O.Option<string>
} = dual(3, (ontology: Terms, expression: ClassInput<any>, dialect: Dialect): O.Option<string> =>
  compile(ontology, dialect)
    .members(toClass(expression))
    .pipe(
      O.filter((query) => A.isReadonlyArrayEmpty(query.problems)),
      O.map((query) => render(query.sql, dialect))
    )
)

/** What a column holds when it holds true. */
const truths: ReadonlyArray<unknown> = [true, 1, "1", "t", "true"]

/** A number as it comes back from a column: Postgres hands a BIGINT back as text. */
const numberOf = (value: unknown): unknown => (P.isString(value) || P.isBigInt(value) ? Number(value) : value)

/** A value as it comes back from a column, as the value that was stated. */
const decode: {
  (type: ValueType): (value: unknown) => unknown
  (value: unknown, type: ValueType): unknown
} = dual(2, (value: unknown, type: ValueType): unknown =>
  ValueType.match(type, {
    integer: () => numberOf(value),
    decimal: () => numberOf(value),
    boolean: () => A.contains(truths, value),
    json: () =>
      P.isString(value)
        ? S.decodeResult(JsonText)(value).pipe(
            Result.mapError(() => value),
            Result.merge
          )
        : value,
    string: () => value
  })
)

/** A row as a database hands it back. */
type Row = R.ReadonlyRecord<string, unknown>

/** The writes of a store. */
type Writes = Pick<OntologyStore, "assert" | "retract" | "declare" | "undeclare">

/**
 * What a store's writes are given: its statements' runner, and a value as a literal of a column type.
 *
 * @category models
 * @internal
 */
export interface Tools {
  readonly run: (text: string) => Effect.Effect<ReadonlyArray<Row>, StoreError>
  readonly literal: {
    (type: ValueType): (value: unknown) => Effect.Effect<string, StoreError>
    (value: unknown, type: ValueType): Effect.Effect<string, StoreError>
  }
}

/**
 * Another way to keep the facts the queries read: the statements that make it, and the writes into it. The tables the
 * queries name must then exist as relations of the same names and columns.
 *
 * @category models
 * @internal
 */
export interface Keeping {
  readonly setup: ReadonlyArray<string>
  readonly writes: (tools: Tools) => Writes
}

/**
 * The dialect a `SqlClient` speaks, where there is a compiler for it.
 *
 * @category getters
 * @internal
 */
export const dialectOf = (sql: SqlClient.SqlClient): O.Option<Dialect> =>
  sql.onDialectOrElse({
    pg: () => O.some(Dialect.Enum.postgres),
    mysql: () => O.some(Dialect.Enum.mysql),
    sqlite: () => O.some(Dialect.Enum.sqlite),
    orElse: () => O.none<Dialect>()
  })

/**
 * What `build` makes of the `SqlClient` in context and the dialect it speaks, or `NotCompilable` naming the ontology
 * when it speaks none there is a compiler for.
 *
 * @category combinators
 * @internal
 */
export const withDialect = <A, E, R>(input: {
  /** The ontology's name, for the refusal. */
  readonly name: string
  readonly build: (found: { readonly sql: SqlClient.SqlClient; readonly dialect: Dialect }) => Effect.Effect<A, E, R>
}): Effect.Effect<A, NotCompilable | E, R | SqlClient.SqlClient> =>
  SqlClient.SqlClient.pipe(
    Effect.flatMap((sql) =>
      O.match(dialectOf(sql), {
        onNone: (): Effect.Effect<A, NotCompilable | E, R> =>
          Effect.fail(
            NotCompilable.make({
              message: `The ontology ${input.name} has a compiler for Postgres, MySQL and SQLite, and the SqlClient speaks none of them.`
            })
          ),
        onSome: (dialect) => input.build({ sql, dialect })
      })
    )
  )

/**
 * What runs a store's statements: a `SqlClient`, or whatever else speaks the dialect the ontology was compiled for.
 *
 * @category models
 * @internal
 */
export interface Executor {
  readonly run: (text: string) => Effect.Effect<ReadonlyArray<Row>, StoreError>
  /** Run statements as one, where the engine can. */
  readonly transaction: <A>(effect: Effect.Effect<A, StoreError>) => Effect.Effect<A, StoreError>
  /** Run a store's setup statements together, where the engine changes its schema that way. */
  readonly setup: O.Option<(texts: ReadonlyArray<string>) => Effect.Effect<void, StoreError>>
}

const failed = (message: string) => (cause: unknown) => StoreError.make({ message, cause })
const refusedTransaction = failed("The database refused a transaction.")
const isStoreError = S.is(StoreError)

/**
 * The executor of a `SqlClient`. D1 has no transaction a client can hold open: its statements run one by one.
 *
 * @category constructors
 * @internal
 */
export const executorOf: {
  (dialect: Dialect): (sql: SqlClient.SqlClient) => Executor
  (sql: SqlClient.SqlClient, dialect: Dialect): Executor
} = dual(2, (sql: SqlClient.SqlClient, dialect: Dialect): Executor => ({
  run: (text) => sql.unsafe<Row>(render(text, dialect)).pipe(Effect.mapError(failed(`The database refused: ${text}`))),
  transaction: (effect) =>
    "~@effect/sql-d1/D1Client" in sql
      ? effect
      : sql
          .withTransaction(effect)
          .pipe(Effect.mapError((cause) => (isStoreError(cause) ? cause : refusedTransaction(cause)))),
  setup: O.none()
}))

/**
 * How a setup statement is written for the database at hand. Aurora DSQL speaks Postgres and makes an index only in
 * the background, which it has its own words for; it is known by its table of those jobs.
 *
 * @category getters
 * @internal
 */
export const setupFor: {
  (
    run: (text: string) => Effect.Effect<ReadonlyArray<Row>, StoreError>
  ): (dialect: Dialect) => Effect.Effect<(statement: string) => string, StoreError>
  (
    dialect: Dialect,
    run: (text: string) => Effect.Effect<ReadonlyArray<Row>, StoreError>
  ): Effect.Effect<(statement: string) => string, StoreError>
} = dual(2, (dialect: Dialect, run: (text: string) => Effect.Effect<ReadonlyArray<Row>, StoreError>) =>
  dialect !== "postgres"
    ? Effect.succeed((statement: string) => statement)
    : Effect.map(
        run(`SELECT 1 AS dsql FROM information_schema.tables WHERE table_schema = 'sys' AND table_name = 'jobs'`),
        (rows) => (statement: string) =>
          A.isReadonlyArrayEmpty(rows)
            ? statement
            : Str.replace(/^CREATE INDEX IF NOT EXISTS /, "CREATE INDEX ASYNC IF NOT EXISTS ")(statement)
      )
)

/**
 * What a store is made over: what runs its statements, whether it makes its tables on first use, and another way to
 * keep its facts, if there is one.
 *
 * @category models
 * @internal
 */
export interface Backing {
  readonly executor: Executor
  readonly setup: boolean
  readonly keeping: O.Option<Keeping>
}

/** One end of a property's pairs, as its column is named. */
// literal-case: the columns of a relation of pairs
const End = LiteralKit(["subject", "value"]).pipe($I.annotate("End", { description: "One end of a property's pairs." }))

type End = typeof End.Type

/** Two values of a property: its subject and its value. */
type Pair = readonly [subject: unknown, value: unknown]

/** The pairs of a functional property that share a subject: the subject, as text and as it is, and its values. */
interface Group {
  readonly text: string
  readonly key: unknown
  readonly rest: ReadonlyArray<unknown>
}

/** A value as the text it is grouped by. */
const keyText = (value: unknown): string =>
  S.encodeUnknownResult(JsonText)(value).pipe(
    Result.mapError(() => "undefined"),
    Result.merge
  )

/** Pairs grouped by their first value, in the order each first value is met. */
const grouped = (pairs: ReadonlyArray<Pair>): ReadonlyArray<Group> =>
  A.reduce(pairs, A.empty<Group>(), (groups, [key, other]) => {
    const text = keyText(key)
    return A.some(groups, (group) => group.text === text)
      ? A.map(groups, (group) => (group.text === text ? { ...group, rest: A.append(group.rest, other) } : group))
      : A.append(groups, { text, key, rest: [other] })
  })

/**
 * A store over compiled tables. On first use it makes the tables, the columns added since and the views: each statement
 * is safe to run again.
 *
 * @category constructors
 * @internal
 */
export const make: {
  (backing: Backing): (compiled: Compiled) => Effect.Effect<OntologyStore>
  (compiled: Compiled, backing: Backing): Effect.Effect<OntologyStore>
} = dual(
  2,
  Effect.fnUntraced(function* (compiled: Compiled, backing: Backing): Effect.fn.Return<OntologyStore> {
    const { dialect } = compiled
    const { executor } = backing
    const run = executor.run

    /** Run a query, unless SQL could not state part of it. */
    const ask = (query: Query): Effect.Effect<ReadonlyArray<Row>, StoreError> =>
      A.match(query.problems, {
        onEmpty: () => run(query.sql),
        onNonEmpty: (problems) =>
          Effect.fail(StoreError.make({ message: `SQL cannot state ${A.join(problems, ", ")}.` }))
      })

    /** Run setup statements together where the engine takes them so, else one by one. */
    const runAll = (batch: ReadonlyArray<string>): Effect.Effect<void, StoreError> =>
      O.match(executor.setup, {
        onNone: () => Effect.forEach(batch, (statement) => run(statement), { discard: true, concurrency: 1 }),
        onSome: (together) => together(batch)
      })

    /** The columns a table already has, where the database can say; None where every column is added if missing. */
    const presentIn = (table: Table): Effect.Effect<O.Option<HashSet.HashSet<string>>, StoreError> => {
      const named = `'${Str.replaceAll("'", "''")(table.name)}'`
      const namesOf = (rows: ReadonlyArray<Row>): O.Option<HashSet.HashSet<string>> =>
        O.some(HashSet.fromIterable(A.map(rows, (row) => String(row.name))))
      return Dialect.matchOrElse(
        dialect,
        {
          sqlite: () => Effect.map(run(`SELECT name FROM pragma_table_info(${named})`), namesOf),
          mysql: () =>
            Effect.map(
              run(
                `SELECT column_name AS name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${named}`
              ),
              namesOf
            )
        },
        () => Effect.succeed(O.none<HashSet.HashSet<string>>())
      )
    }

    /** Add the columns a table is missing. MySQL's indexes are made with the table, which such a column came after. */
    const addColumns = (table: Table): Effect.Effect<void, StoreError> =>
      Effect.flatMap(presentIn(table), (present) =>
        Effect.forEach(
          A.filter(
            table.columns,
            (column) => column.name !== "_declared" && !O.exists(present, (names) => HashSet.has(names, column.name))
          ),
          (column) => {
            const indexed = A.contains(table.indexed, column.name)
            const added = run(
              `ALTER TABLE ${quoted(table.name)} ADD COLUMN ${dialect === "postgres" ? "IF NOT EXISTS " : ""}${quoted(column.name)} ${(indexed ? keyType : columnType)(column.type, dialect)}`
            )
            return dialect === "mysql" && indexed
              ? Effect.andThen(
                  added,
                  run(
                    `CREATE INDEX ${quoted(`${table.name}_${column.name}`)} ON ${quoted(table.name)} (${quoted(column.name)})`
                  )
                )
              : added
          },
          { discard: true, concurrency: 1 }
        )
      )

    /** Spanner changes its schema as one operation: the tables, the columns added since, then the indexes and views. */
    const spannerSetup = Effect.suspend(() => {
      const all = statements(compiled)
      const isTable = (statement: string) => Str.startsWith("CREATE TABLE")(statement)
      return runAll([
        ...A.filter(all, isTable),
        ...A.flatMap(compiled.tables, (table) =>
          pipe(
            table.columns,
            A.filter((column) => column.name !== "_declared"),
            A.map(
              (column) =>
                `ALTER TABLE ${quoted(table.name)} ADD COLUMN IF NOT EXISTS ${quoted(column.name)} ${columnType(column.type, dialect)}`
            )
          )
        ),
        ...A.filter(all, (statement) => !isTable(statement))
      ])
    })

    const setup = yield* Effect.cached(
      !backing.setup
        ? Effect.void
        : O.match(backing.keeping, {
            onSome: (keeping) =>
              Effect.flatMap(setupFor(dialect, run), (written) => runAll(A.map(keeping.setup, written))),
            onNone: () =>
              dialect === "spanner"
                ? spannerSetup
                : Effect.flatMap(setupFor(dialect, run), (written) =>
                    Effect.andThen(
                      Effect.forEach(statements(compiled), (statement) => run(written(statement)), {
                        discard: true,
                        concurrency: 1
                      }),
                      Effect.forEach(compiled.tables, addColumns, { discard: true, concurrency: 1 })
                    )
                  )
          })
    )
    const ready = <A, E>(effect: Effect.Effect<A, E>) => Effect.andThen(setup, effect)

    const literal: Tools["literal"] = dual(2, (value: unknown, type: ValueType): Effect.Effect<string, StoreError> =>
      Effect.suspend(() => {
        const made = compiled.literal(value, type)
        return A.match(made.problems, {
          onEmpty: () => Effect.succeed(made.sql),
          onNonEmpty: (problems) =>
            Effect.fail(StoreError.make({ message: `SQL cannot keep ${A.join(problems, ", ")}.` }))
        })
      })
    )

    /** A subject's literal as its key column takes it, then a second literal, one after the other. */
    const keyedLiterals = (input: {
      readonly subject: unknown
      readonly key: ValueType
      readonly second: Effect.Effect<string, StoreError>
    }) => Effect.all([literal(input.subject, input.key), input.second], { concurrency: 1 })

    /** Spanner says before the table what a taken key does: INSERT OR UPDATE. */
    const upsertInto = dialect === "spanner" ? "INSERT OR UPDATE INTO" : "INSERT INTO"
    /** Spanner says before the table what a taken key does: INSERT OR IGNORE. */
    const insertNewInto = dialect === "spanner" ? "INSERT OR IGNORE INTO" : "INSERT INTO"
    /** The value a column of a row whose key is taken is updated to. MySQL has no ON CONFLICT. */
    const incoming = (column: string): string => (dialect === "mysql" ? `VALUES(${column})` : `excluded.${column}`)
    /** A row whose id is taken is updated as `set` says. */
    const orUpdate = (set: string): string =>
      dialect === "spanner"
        ? ""
        : dialect === "mysql"
          ? `ON DUPLICATE KEY UPDATE ${set}`
          : `ON CONFLICT ("id") DO UPDATE SET ${set}`
    /** A row whose key is taken is left as it is. */
    const orNothing: {
      (column: string): (key: string) => string
      (key: string, column: string): string
    } = dual(2, (key: string, column: string): string =>
      dialect === "spanner"
        ? ""
        : dialect === "mysql"
          ? `ON DUPLICATE KEY UPDATE ${column} = ${column}`
          : `ON CONFLICT (${key}) DO NOTHING`
    )

    /**
     * State a pair. A functional property kept as pairs has one value: the new one replaces the rest. It is written
     * first, so where the two statements are not one, a value is never missing.
     */
    const assert: Writes["assert"] = dual(
      3,
      (property: NamedProperty<string, any, any>, subject: unknown, value: unknown): Effect.Effect<void, StoreError> =>
        Storage.match(compiled.storageOf(property), {
          Column: (storage) => {
            const column = quoted(storage.column.name)
            return Effect.flatMap(
              keyedLiterals({ subject, key: storage.id, second: literal(value, storage.column.type) }),
              ([id, v]) =>
                Effect.asVoid(
                  run(
                    `${upsertInto} ${quoted(storage.table)} ("id", ${column}) VALUES (${id}, ${v}) ${orUpdate(`${column} = ${incoming(column)}`)}`
                  )
                )
            )
          },
          Pairs: ({ table: pairs }) => {
            const table = quoted(pairs.table)
            return Effect.flatMap(
              keyedLiterals({ subject, key: pairs.subject, second: literal(value, pairs.value) }),
              ([s, v]) => {
                const insert = run(
                  `${insertNewInto} ${table} (subject, value) VALUES (${s}, ${v}) ${orNothing("subject, value", "subject")}`
                )
                return Effect.asVoid(
                  A.contains(property.characteristics, Characteristic.Enum.Functional)
                    ? executor.transaction(
                        Effect.andThen(insert, run(`DELETE FROM ${table} WHERE subject = ${s} AND value <> ${v}`))
                      )
                    : insert
                )
              }
            )
          }
        })
    )

    const retract: Writes["retract"] = dual(
      3,
      (
        property: NamedProperty<string, any, any>,
        subject: unknown,
        value: O.Option<unknown>
      ): Effect.Effect<void, StoreError> => {
        const only =
          (column: string) =>
          (type: ValueType): Effect.Effect<string, StoreError> =>
            O.match(value, {
              onNone: () => Effect.succeed(""),
              onSome: (one) => Effect.map(literal(one, type), (v) => ` AND ${column} = ${v}`)
            })
        return Storage.match(compiled.storageOf(property), {
          Column: (storage) => {
            const column = quoted(storage.column.name)
            return Effect.flatMap(
              keyedLiterals({ subject, key: storage.id, second: only(column)(storage.column.type) }),
              ([id, and]) =>
                Effect.asVoid(run(`UPDATE ${quoted(storage.table)} SET ${column} = NULL WHERE "id" = ${id}${and}`))
            )
          },
          Pairs: ({ table: pairs }) =>
            Effect.flatMap(
              keyedLiterals({ subject, key: pairs.subject, second: only("value")(pairs.value) }),
              ([s, and]) => Effect.asVoid(run(`DELETE FROM ${quoted(pairs.table)} WHERE subject = ${s}${and}`))
            )
        })
      }
    )

    const declare = (said: boolean): Writes["declare"] =>
      dual(2, (cls: NamedClass<string, any>, individual: unknown): Effect.Effect<void, StoreError> =>
        O.match(compiled.declaredIn(cls), {
          onNone: () =>
            Effect.fail(
              StoreError.make({
                message: `${cls.name} is computed from an expression: nothing can be said to be of it.`
              })
            ),
          onSome: (where) =>
            Effect.flatMap(literal(individual, where.id), (id) => {
              const table = quoted(where.table)
              return Effect.asVoid(
                run(
                  DeclaredIn.match(where, {
                    Kind: () =>
                      said
                        ? `${upsertInto} ${table} ("id", "_declared") VALUES (${id}, 1) ${orUpdate(`"_declared" = 1`)}`
                        : `UPDATE ${table} SET "_declared" = 0 WHERE "id" = ${id}`,
                    Declared: () =>
                      said
                        ? `${insertNewInto} ${table} ("id") VALUES (${id}) ${orNothing(`"id"`, `"id"`)}`
                        : `DELETE FROM ${table} WHERE "id" = ${id}`
                  })
                )
              )
            })
        })
      )

    const members = (expression: ClassExpression): Effect.Effect<ReadonlyArray<unknown>, StoreError | NotListable> =>
      O.match(compiled.members(expression), {
        onNone: () => Effect.fail(NotListable.make({})),
        onSome: (query) => {
          const type = compiled.typeOf(expression)
          return Effect.map(
            ask(query),
            A.map((row) => decode(row.id, type))
          )
        }
      })

    /** The values at the other end of a property's pairs from a given value at one end. */
    const pairsWhere: {
      (given: End, is: unknown): (property: PropertyExpression) => Effect.Effect<ReadonlyArray<unknown>, StoreError>
      (property: PropertyExpression, given: End, is: unknown): Effect.Effect<ReadonlyArray<unknown>, StoreError>
    } = dual(3, (property: PropertyExpression, given: End, is: unknown) => {
      const types: R.ReadonlyRecord<End, ValueType> = {
        subject: compiled.typeOf(domainOf(property)),
        value: compiled.typeOf(rangeOf(property))
      }
      const other = End.match(given, { subject: () => End.Enum.value, value: () => End.Enum.subject })
      const pairs = compiled.pairs(property)
      return Effect.flatMap(literal(is, types[given]), (literalOf) =>
        Effect.map(
          ask(
            Query.make({
              sql: `SELECT DISTINCT q.${other} AS found FROM (${pairs.sql}) q WHERE q.${given} = ${literalOf}`,
              problems: pairs.problems
            })
          ),
          A.map((row) => decode(row.found, types[other]))
        )
      )
    })

    const classViolations = (cls: NamedClass): Effect.Effect<ReadonlyArray<Violation>, StoreError> =>
      O.match(compiled.members(cls), {
        onNone: () => Effect.succeed([]),
        onSome: (listed) => {
          const type = compiled.typeOf(cls)
          const where =
            (negation: string) =>
            (expression: ClassExpression): Effect.Effect<ReadonlyArray<unknown>, StoreError> => {
              const condition = compiled.condition(expression, "v.id")
              return Effect.map(
                ask(
                  Query.make({
                    sql: `SELECT v.id AS id FROM (${listed.sql}) v WHERE ${negation}(${condition.sql})`,
                    problems: [...listed.problems, ...condition.problems]
                  })
                ),
                A.map((row) => decode(row.id, type))
              )
            }
          return Effect.map(
            Effect.all(
              [
                Effect.forEach(
                  cls.subClassOf,
                  (required) =>
                    required.pipe(
                      where("NOT "),
                      Effect.map(
                        A.map((individual) =>
                          Violation.make({ term: cls.name, rule: "SubClassOf", individual, detail: [required] })
                        )
                      )
                    ),
                  { concurrency: 1 }
                ),
                Effect.forEach(
                  cls.disjointWith,
                  (other) =>
                    other.pipe(
                      where(""),
                      Effect.map(
                        A.map((individual) =>
                          Violation.make({ term: cls.name, rule: "DisjointClasses", individual, detail: [other] })
                        )
                      )
                    ),
                  { concurrency: 1 }
                )
              ],
              { concurrency: 1 }
            ),
            ([subclass, disjoint]) => [...A.flatten(subclass), ...A.flatten(disjoint)]
          )
        }
      })

    /** A property's broken rules. A range check SQL cannot state is made here, on every pair. */
    const propertyViolations = (property: NamedProperty): Effect.Effect<ReadonlyArray<Violation>, StoreError> => {
      const pairs = compiled.pairs(property)
      const subjectType = compiled.typeOf(property.domain)
      const valueType = compiled.typeOf(property.range)
      const rowsOf = (rest: string): Effect.Effect<ReadonlyArray<Pair>, StoreError> =>
        Effect.map(
          ask(
            Query.make({
              sql: `SELECT v.subject AS subject, v.value AS value FROM (${pairs.sql}) v ${rest}`,
              problems: pairs.problems
            })
          ),
          A.map((row): Pair => [decode(row.subject, subjectType), decode(row.value, valueType)])
        )
      const said = (rule: ViolationRule) => (individual: unknown) => (detail: ReadonlyArray<unknown>) =>
        Violation.make({ term: property.name, rule, individual, detail })
      const range = property.range
      const outOfRange: Effect.Effect<ReadonlyArray<Pair>, StoreError> = isDatatype(range)
        ? A.match(compiled.condition(range, "v.value").problems, {
            onEmpty: () => rowsOf(`WHERE NOT (${compiled.condition(range, "v.value").sql})`),
            onNonEmpty: () =>
              Effect.map(
                rowsOf(""),
                A.filter(([, value]) => !satisfies(range.schema, value))
              )
          })
        : Effect.succeed([])
      const many = (key: End): Effect.Effect<ReadonlyArray<Pair>, StoreError> => {
        const other = End.match(key, { subject: () => End.Enum.value, value: () => End.Enum.subject })
        return rowsOf(
          `WHERE v.${key} IN (SELECT w.${key} FROM (${pairs.sql}) w GROUP BY w.${key} HAVING COUNT(DISTINCT w.${other}) > 1)`
        )
      }
      return Effect.map(
        Effect.all(
          [
            Effect.map(
              outOfRange,
              A.map(([subject, value]) => said("Range")(subject)([value]))
            ),
            Effect.forEach(
              property.characteristics,
              (characteristic) =>
                Characteristic.match(characteristic, {
                  Functional: () =>
                    Effect.map(many(End.Enum.subject), (rows) =>
                      A.map(grouped(rows), (group) => said("Functional")(group.key)(group.rest))
                    ),
                  InverseFunctional: () =>
                    Effect.map(many(End.Enum.value), (rows) =>
                      A.map(grouped(A.map(rows, ([subject, value]): Pair => [value, subject])), (group) =>
                        said("InverseFunctional")(group.key)(group.rest)
                      )
                    ),
                  Irreflexive: () =>
                    Effect.map(
                      rowsOf("WHERE v.subject = v.value"),
                      A.map(([subject, value]) => said("Irreflexive")(subject)([value]))
                    ),
                  Asymmetric: () =>
                    Effect.map(
                      rowsOf(
                        `WHERE EXISTS (SELECT 1 FROM (${pairs.sql}) w WHERE w.subject = v.value AND w.value = v.subject)`
                      ),
                      A.map(([subject, value]) => said("Asymmetric")(subject)([value]))
                    ),
                  Transitive: () => Effect.succeed(A.empty<Violation>()),
                  Symmetric: () => Effect.succeed(A.empty<Violation>())
                }),
              { concurrency: 1 }
            )
          ],
          { concurrency: 1 }
        ),
        ([ranged, characterised]) => [...ranged, ...A.flatten(characterised)]
      )
    }

    const violations = Effect.map(
      Effect.all(
        [
          Effect.forEach(R.values(compiled.ontology.classes), classViolations, { concurrency: 1 }),
          Effect.forEach(R.values(compiled.ontology.properties), propertyViolations, { concurrency: 1 })
        ],
        { concurrency: 1 }
      ),
      ([ofClasses, ofProperties]) => [...A.flatten(ofClasses), ...A.flatten(ofProperties)]
    )

    const writes: Writes = O.match(backing.keeping, {
      onNone: () => ({ assert, retract, declare: declare(true), undeclare: declare(false) }),
      onSome: (keeping) => keeping.writes({ run, literal })
    })
    const store: OntologyStore = {
      assert: dual(3, (property: NamedProperty<string, any, any>, subject: unknown, value: unknown) =>
        ready(writes.assert(property, subject, value))
      ),
      retract: dual(3, (property: NamedProperty<string, any, any>, subject: unknown, value: O.Option<unknown>) =>
        ready(writes.retract(property, subject, value))
      ),
      declare: dual(2, (cls: NamedClass<string, any>, individual: unknown) => ready(writes.declare(cls, individual))),
      undeclare: dual(2, (cls: NamedClass<string, any>, individual: unknown) =>
        ready(writes.undeclare(cls, individual))
      ),
      members: (expression) => expression.pipe(members, ready),
      has: dual(2, (expression: ClassExpression, individual: unknown) =>
        isDatatype(expression)
          ? Effect.sync(() => satisfies(expression.schema, individual))
          : ask(compiled.has(expression, individual)).pipe(
              Effect.map((rows) => O.exists(A.head(rows), (row) => Number(row.ok) === 1)),
              ready
            )
      ),
      values: dual(2, (property: PropertyExpression, subject: unknown) =>
        property.pipe(pairsWhere(End.Enum.subject, subject), ready)
      ),
      subjects: dual(2, (property: PropertyExpression, value: unknown) =>
        property.pipe(pairsWhere(End.Enum.value, value), ready)
      ),
      violations: ready(violations)
    }
    return ofTerms(store)
  })
)

/**
 * A store that keeps an ontology's facts in the SQL database of the `SqlClient` it is given, and answers every
 * expression with a query. It speaks Postgres and SQLite, so it runs on any database either reaches: Neon, PlanetScale
 * Postgres, RDS, Cloud SQL, D1, Turso, a Durable Object.
 *
 * On first use it makes the tables and views that are missing and adds the columns of properties added since. It never
 * drops or changes a column. Pass `StoreOptions.make({ setup: false })` to manage the schema with migrations made from
 * `OntologySql.ddl`.
 *
 * A schema check with no SQL form (a `Schema.filter` over a function, a pattern) fails the read with a `StoreError`
 * that names it. Nothing is answered approximately.
 *
 * **Example:** The bank's facts in Postgres
 * ```typescript
 * const BankStore = OntologySql.Store(BankOntology, OntologySql.StoreOptions.make({})).pipe(
 *   Layer.provide(SQL.PostgresLayer({ url: hyperdrive.connectionString })),
 * );
 * ```
 *
 * @category layers
 */
export const Store: {
  (
    options: StoreOptions
  ): <Name extends string>(
    ontology: Ontology<Name, any>
  ) => Layer.Layer<StoreKey<Name>, NotCompilable, SqlClient.SqlClient>
  <Name extends string>(
    ontology: Ontology<Name, any>,
    options: StoreOptions
  ): Layer.Layer<StoreKey<Name>, NotCompilable, SqlClient.SqlClient>
} = dual(
  2,
  <Name extends string>(
    ontology: Ontology<Name, any>,
    options: StoreOptions
  ): Layer.Layer<StoreKey<Name>, NotCompilable, SqlClient.SqlClient> =>
    Layer.effect(
      ontology.Store,
      withDialect({
        name: termOf(ontology).name,
        build: ({ sql, dialect }) => {
          const compiled = compile(ontology, dialect)
          return A.match(compiled.problems, {
            onNonEmpty: (problems) =>
              Effect.fail(
                NotCompilable.make({
                  message: `The ontology ${termOf(ontology).name} cannot be laid out in tables: ${A.join(problems, "; ")}.`
                })
              ),
            onEmpty: () =>
              make(compiled, {
                executor: executorOf(sql, dialect),
                setup: options.setup,
                keeping: O.none()
              })
          })
        }
      })
    )
)
