/**
 * The check helper: a table's named checks, derived from the schema of each column where the rule is finite (TB-8),
 * with the type guard every typed column carries (TB-9), named `<table>_<column>_<rule>` (TB-10). Small and ours, beside
 * the tables, after beep-effect's `@beep/effect-drizzle`, and kept thin.
 *
 * **Details**
 *
 * - `ruleOf` reads a column's schema, on its encoded side, into a `ColumnRule`: a `LiteralKit` (any `S.Literals`) is a
 *   list of literals, `isInt` an integer, a bound of `isGreaterThan`, `isLessThan` or `isBetween` a range, a length
 *   filter a length, a NULL member (an `Option` stored as NULL) the NULL branch. A rule it cannot read (a pattern, a
 *   rule across columns) is left out, so the derived check is never stricter than the schema; that rule is written by
 *   hand, with a property test as its twin.
 * - `holds` writes a rule as SQL, the column through Drizzle (so its name is quoted as SQLite quotes it) and every
 *   literal as SQL text, quoted with `'` doubled, never a bound value: drizzle-kit writes a check's SQL into the
 *   migration as it is.
 * - `checkName` writes the name D1 gives back when the check refuses a write, so the driver dies with
 *   `D1CheckRefused` naming it (`@beep/d1/D1Check` reads it); `misnamedChecks` lists a table's checks that do not
 *   read back as its own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"
import type { AnySQLiteColumn, CheckBuilder, SQLiteTable } from "drizzle-orm/sqlite-core"
import { SQLiteDialect, check, getTableConfig } from "drizzle-orm/sqlite-core"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Affinity, CheckLiteral, StoredType } from "./CheckRule.schema.ts"
import { Bound, ColumnRule, ValueRule } from "./CheckRule.schema.ts"
import type { CheckName } from "./D1Check.schema.ts"
import { checkNameOf } from "./D1Check.schema.ts"
import { mentionsColumn } from "./internal/sqlText.ts"

// ---------------------------------------------------------------------------------------------------------------------
// The name
// ---------------------------------------------------------------------------------------------------------------------

/** The lower-case letters a part of a check's name may hold, for the type that checks one. */
// literal-case: letters allowed in a SQL constraint name.
const Lower = LiteralKit([
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
  "m",
  "n",
  "o",
  "p",
  "q",
  "r",
  "s",
  "t",
  "u",
  "v",
  "w",
  "x",
  "y",
  "z"
])
type Lower = typeof Lower.Type
type Letter = Lower | Uppercase<Lower>
/** The digits a part of a check's name may hold after its first letter. */
// literal-case: digits allowed in a SQL constraint name.
const Digit = LiteralKit(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"])
type Digit = typeof Digit.Type
type LettersAndDigits<T extends string> = T extends ""
  ? true
  : T extends `${Letter | Digit}${infer Rest}`
    ? LettersAndDigits<Rest>
    : false

/**
 * `T` when it is one part of a check's name as `CheckName` reads it (a letter, then letters and digits), written out;
 * otherwise `never`, so a name of another form, or a `string` not known as it is written, does not compile.
 *
 * @category models
 */
export type CheckSegment<T extends string> = string extends T
  ? never
  : T extends `${Letter}${infer Rest}`
    ? LettersAndDigits<Rest> extends true
      ? T
      : never
    : never

/**
 * `N` when it is a check's whole name as `CheckName` reads it, three parts joined by `_`, each a `CheckSegment`,
 * written out; otherwise `never`. So a name of another form (a hyphen, four parts, an empty part) or one held in a
 * `string` does not compile where a check is built, as it does not in `checkName`.
 *
 * @category models
 */
export type WrittenCheckName<N extends string> = string extends N
  ? never
  : N extends `${infer T}_${infer C}_${infer R}`
    ? [T] extends [CheckSegment<T>]
      ? [C] extends [CheckSegment<C>]
        ? [R] extends [CheckSegment<R>]
          ? N
          : never
        : never
      : never
    : never

/**
 * The name of a check, `<table>_<column>_<rule>` (TB-10), in the form `CheckName` reads back from D1's message, so a
 * write the check refuses dies as `D1CheckRefused` with these three parts. Each part is written out and checked by
 * the type: `item-x` or a part held in a `string` does not compile.
 *
 * **Example** (The unit of an item must be a known one)
 *
 * ```ts
 * import { checkName } from "@beep/d1/DrizzleCheck"
 *
 * checkName({ table: "item", column: "uom", rule: "known" }) // "item_uom_known"
 * ```
 *
 * @category constructors
 */
export const checkName = <const T extends string, const C extends string, const R extends string>(parts: {
  readonly table: T & CheckSegment<T>
  readonly column: C & CheckSegment<C>
  readonly rule: R & CheckSegment<R>
}): `${T}_${C}_${R}` & CheckName.Encoded => `${parts.table}_${parts.column}_${parts.rule}` as const

/**
 * The names of the checks on `table` that the driver would not read back as its own: a name that is not a
 * `CheckName`, one whose table is another table, or a duplicate, or one whose column is absent from the table or predicate. A table's test asserts
 * this is empty.
 *
 * @category getters
 */
export const misnamedChecks = (table: SQLiteTable): ReadonlyArray<string> => {
  const { name, columns, checks } = getTableConfig(table)
  const columnNames = HashSet.fromIterable(A.map(columns, (column) => column.name))
  const seen = MutableHashSet.empty<string>()
  const dialect = new SQLiteDialect()
  return A.map(
    A.filter(checks, (built) => {
      const repeated = MutableHashSet.has(seen, built.name)
      MutableHashSet.add(seen, built.name)
      return (
        repeated ||
        !O.exists(
          checkNameOf(built.name),
          (parts) =>
            parts.table === name &&
            HashSet.has(columnNames, parts.column) &&
            mentionsColumn(dialect.sqlToQuery(built.value, "indexes").sql, parts.column)
        )
      )
    }),
    (built) => built.name
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// The rule, read from a schema
// ---------------------------------------------------------------------------------------------------------------------

/** A rule with nothing in it yet: its types only. */
const typed = (types: A.NonEmptyReadonlyArray<StoredType>): ValueRule =>
  ValueRule.make({
    types,
    oneOf: O.none(),
    minimum: O.none(),
    maximum: O.none(),
    minLength: O.none(),
    maxLength: O.none()
  })

/** 2^63: SQLite's integers are 64-bit, so a whole number this far from 0 or further is stored as a real on every column. */
const int64Edge = 2 ** 63

/**
 * What `typeof()` answers for a literal as SQLite stores it: a boolean is stored as 1 or 0, and a number is an integer
 * only when it is whole and within SQLite's 64-bit integers (above -2^63, below 2^63). A whole number beyond them, such
 * as 1e21, stays a real on an INTEGER or NUMERIC column, and a guard of `'integer'` would refuse it where its schema
 * takes it.
 */
const typeOfLiteral = (literal: CheckLiteral): StoredType =>
  P.isString(literal)
    ? "text"
    : P.isNumber(literal) && !(Number.isInteger(literal) && Math.abs(literal) < int64Edge)
      ? "real"
      : "integer"

/**
 * The rules that hold exactly these literals: one for each stored type, its guard and the literals of that type. Kept
 * apart because SQLite compares a column with a literal in the column's affinity: on a TEXT column the text `'1'`
 * equals the literal `1`, so one guard over both types and one list would take a `'1'` the schema refuses.
 */
const literals = (values: A.NonEmptyReadonlyArray<CheckLiteral>): ReadonlyArray<ValueRule> => {
  const list = A.dedupe(values)
  return A.flatMap(A.dedupe(A.map(list, typeOfLiteral)), (type) =>
    A.match(
      A.filter(list, (literal) => typeOfLiteral(literal) === type),
      {
        onEmpty: (): ReadonlyArray<ValueRule> => [],
        onNonEmpty: (group) => [ValueRule.make({ ...typed([type]), oneOf: O.some(group) })]
      }
    )
  )
}

/** A rule that holds exactly these literals, and never NULL. */
const listed = (values: A.NonEmptyReadonlyArray<CheckLiteral>): O.Option<ColumnRule> =>
  O.some(ColumnRule.make({ nullable: false, values: literals(values) }))

/** The tighter of two lower ends: the higher, and at the same value the one that leaves the value out. */
const higher = (bounds: { readonly kept: O.Option<Bound>; readonly next: Bound }): O.Option<Bound> =>
  O.some(
    O.match(bounds.kept, {
      onNone: () => bounds.next,
      onSome: (kept) =>
        kept.value === bounds.next.value
          ? Bound.make({ value: kept.value, exclusive: kept.exclusive || bounds.next.exclusive })
          : kept.value > bounds.next.value
            ? kept
            : bounds.next
    })
  )

/** The tighter of two upper ends: the lower, and at the same value the one that leaves the value out. */
const lower = (bounds: { readonly kept: O.Option<Bound>; readonly next: Bound }): O.Option<Bound> =>
  O.some(
    O.match(bounds.kept, {
      onNone: () => bounds.next,
      onSome: (kept) =>
        kept.value === bounds.next.value
          ? Bound.make({ value: kept.value, exclusive: kept.exclusive || bounds.next.exclusive })
          : kept.value < bounds.next.value
            ? kept
            : bounds.next
    })
  )

/** Where a filter's payload is read: the payload, and the key of the number wanted. */
interface PayloadKey {
  readonly payload: unknown
  readonly key: string
}

/** A number the filter's payload holds under `key`, if it holds one. */
const numberAt = (found: PayloadKey): O.Option<number> =>
  P.hasProperty(found.payload, found.key) ? O.filter(O.some(found.payload[found.key]), P.isNumber) : O.none()

/** Whether the filter's payload sets `key` to true (`isBetween`'s exclusive ends). */
const flagAt = (found: PayloadKey): boolean =>
  P.hasProperty(found.payload, found.key) && found.payload[found.key] === true

/** The end of a range the payload holds under `key`, the value itself left out or not. */
const boundAt = (found: PayloadKey & { readonly exclusive: boolean }): O.Option<Bound> =>
  O.map(numberAt(found), (value) => Bound.make({ value, exclusive: found.exclusive }))

/** Each filter of a node's checks, a group's filters in order. */
const filtersOf = (checks: ReadonlyArray<SchemaAST.Check<never>>): ReadonlyArray<SchemaAST.Filter<never>> =>
  A.flatMap(checks, (one) => ("checks" in one ? filtersOf(one.checks) : [one]))

/** The rule with a lower end, the tighter of it and the one it had. */
const withMinimum = (step: { readonly rule: ValueRule; readonly bound: O.Option<Bound> }): ValueRule =>
  O.match(step.bound, {
    onNone: () => step.rule,
    onSome: (next) => ValueRule.make({ ...step.rule, minimum: higher({ kept: step.rule.minimum, next }) })
  })

/** The rule with an upper end, the tighter of it and the one it had. */
const withMaximum = (step: { readonly rule: ValueRule; readonly bound: O.Option<Bound> }): ValueRule =>
  O.match(step.bound, {
    onNone: () => step.rule,
    onSome: (next) => ValueRule.make({ ...step.rule, maximum: lower({ kept: step.rule.maximum, next }) })
  })

/** The more of two fewest lengths: a text must have both. */
const fewest = (lengths: { readonly kept: O.Option<number>; readonly next: O.Option<number> }): O.Option<number> =>
  O.match(lengths.next, {
    onNone: () => lengths.kept,
    onSome: (next) => O.some(O.match(lengths.kept, { onNone: () => next, onSome: (kept) => Math.max(kept, next) }))
  })

/** The less of two most lengths: a text must keep within both. */
const most = (lengths: { readonly kept: O.Option<number>; readonly next: O.Option<number> }): O.Option<number> =>
  O.match(lengths.next, {
    onNone: () => lengths.kept,
    onSome: (next) => O.some(O.match(lengths.kept, { onNone: () => next, onSome: (kept) => Math.min(kept, next) }))
  })

/** The rule with a length's ends, each the tighter of it and the one it had. */
const withLength = (step: {
  readonly rule: ValueRule
  readonly minimum: O.Option<number>
  readonly maximum: O.Option<number>
}): ValueRule =>
  ValueRule.make({
    ...step.rule,
    minLength: fewest({ kept: step.rule.minLength, next: step.minimum }),
    maxLength: most({ kept: step.rule.maxLength, next: step.maximum })
  })

/** What one known filter does to a rule, given the filter's payload. */
type Tighten = (step: { readonly rule: ValueRule; readonly payload: unknown }) => ValueRule

/**
 * What each filter the reader knows does to a rule, by the `id` of its `representation` (Effect's own record of what
 * the filter checks), reading its `payload`.
 */
const known = HashMap.fromIterable<string, Tighten>([
  ["effect/schema/isInt", ({ rule }) => ValueRule.make({ ...rule, types: ["integer"] })],
  [
    "effect/schema/isGreaterThan",
    ({ rule, payload }) => withMinimum({ rule, bound: boundAt({ payload, key: "exclusiveMinimum", exclusive: true }) })
  ],
  [
    "effect/schema/isGreaterThanOrEqualTo",
    ({ rule, payload }) => withMinimum({ rule, bound: boundAt({ payload, key: "minimum", exclusive: false }) })
  ],
  [
    "effect/schema/isLessThan",
    ({ rule, payload }) => withMaximum({ rule, bound: boundAt({ payload, key: "exclusiveMaximum", exclusive: true }) })
  ],
  [
    "effect/schema/isLessThanOrEqualTo",
    ({ rule, payload }) => withMaximum({ rule, bound: boundAt({ payload, key: "maximum", exclusive: false }) })
  ],
  [
    "effect/schema/isBetween",
    ({ rule, payload }) =>
      withMaximum({
        rule: withMinimum({
          rule,
          bound: boundAt({ payload, key: "minimum", exclusive: flagAt({ payload, key: "exclusiveMinimum" }) })
        }),
        bound: boundAt({ payload, key: "maximum", exclusive: flagAt({ payload, key: "exclusiveMaximum" }) })
      })
  ],
  [
    "effect/schema/isMinLength",
    ({ rule, payload }) => withLength({ rule, minimum: numberAt({ payload, key: "minLength" }), maximum: O.none() })
  ],
  [
    "effect/schema/isMaxLength",
    ({ rule, payload }) => withLength({ rule, minimum: O.none(), maximum: numberAt({ payload, key: "maxLength" }) })
  ],
  [
    "effect/schema/isBetweenLength",
    ({ rule, payload }) =>
      withLength({
        rule,
        minimum: numberAt({ payload, key: "minimum" }),
        maximum: numberAt({ payload, key: "maximum" })
      })
  ]
])

/**
 * A rule tightened by one filter of its schema. A filter the reader does not know (a pattern, `isFinite`,
 * `isMultipleOf`, a count of code points) leaves the rule as it was: the check says less, never more.
 */
const tightened = (step: { readonly rule: ValueRule; readonly filter: SchemaAST.Filter<never> }): ValueRule =>
  O.match(O.fromNullishOr(step.filter.annotations?.representation), {
    onNone: () => step.rule,
    onSome: ({ id, payload }) =>
      O.match(HashMap.get(known, id), {
        onNone: () => step.rule,
        onSome: (tighten) => tighten({ rule: step.rule, payload })
      })
  })

/** The rule a node's filters make of `start`. */
const withFilters = (node: { readonly start: ValueRule; readonly ast: SchemaAST.AST }): ValueRule =>
  O.match(O.fromNullishOr(node.ast.checks), {
    onNone: () => node.start,
    onSome: (checks) => A.reduce(filtersOf(checks), node.start, (rule, filter) => tightened({ rule, filter }))
  })

/** Whether a rule is a list of literals and nothing more, so it can be one list with another. */
const onlyLiterals = (rule: ValueRule): boolean =>
  O.isSome(rule.oneOf) &&
  O.isNone(rule.minimum) &&
  O.isNone(rule.maximum) &&
  O.isNone(rule.minLength) &&
  O.isNone(rule.maxLength)

/** The members of a union, read: NULL if any member is NULL, the lists of literals made one, the rest as they are. */
const joined = (members: ReadonlyArray<ColumnRule>): ColumnRule => {
  const values = A.flatMap(members, (member) => member.values)
  const lists = A.flatMap(values, (rule): ReadonlyArray<CheckLiteral> =>
    onlyLiterals(rule) ? rule.oneOf.pipe(O.toArray, A.flatten) : []
  )
  return ColumnRule.make({
    nullable: A.some(members, (member) => member.nullable),
    values: A.appendAll(
      A.isReadonlyArrayNonEmpty(lists) ? literals(lists) : [],
      A.filter(values, (rule) => !onlyLiterals(rule))
    )
  })
}

/** How deep a suspended schema is followed before the reader gives up. */
const deepest = 16

/** A rule that holds one kind of value. */
const one = (rule: ValueRule): O.Option<ColumnRule> => O.some(ColumnRule.make({ nullable: false, values: [rule] }))

/** The rule an encoded node holds, if the reader knows the node. */
const read = (node: { readonly ast: SchemaAST.AST; readonly depth: number }): O.Option<ColumnRule> => {
  const { ast } = node
  return SchemaAST.isNull(ast)
    ? O.some(ColumnRule.make({ nullable: true, values: [] }))
    : SchemaAST.isString(ast)
      ? one(withFilters({ start: typed(["text"]), ast }))
      : SchemaAST.isTemplateLiteral(ast)
        ? one(typed(["text"]))
        : SchemaAST.isNumber(ast)
          ? one(withFilters({ start: typed(["integer", "real"]), ast }))
          : SchemaAST.isBoolean(ast)
            ? listed([false, true])
            : SchemaAST.isLiteral(ast)
              ? P.isBigInt(ast.literal)
                ? O.none()
                : listed([ast.literal])
              : SchemaAST.isEnum(ast)
                ? A.match(
                    A.map(ast.enums, ([, value]) => value),
                    {
                      onEmpty: () => O.none(),
                      onNonEmpty: listed
                    }
                  )
                : SchemaAST.isUnion(ast)
                  ? O.map(O.all(A.map(ast.types, (member) => read({ ast: member, depth: node.depth }))), joined)
                  : SchemaAST.isSuspend(ast) && node.depth < deepest
                    ? read({ ast: ast.thunk(), depth: node.depth + 1 })
                    : O.none()
}

/**
 * The rule a column's schema holds on its encoded side, the side SQLite stores: the type guard of its type, and the
 * literals, range and length its filters fix, with the NULL branch where its encoded side takes `null`. `None` when the
 * schema's encoded side is not one the reader knows (an object, a declaration, a `bigint`), or a union with such a
 * member: leaving a member out would make the check stricter than the schema.
 *
 * **Example** (A count that is never negative)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { ruleOf } from "@beep/d1/DrizzleCheck"
 *
 * const rule = ruleOf(S.Int.check(S.isGreaterThanOrEqualTo(0)))
 * O.map(rule, (value) => value.nullable) // => O.some(false)
 * ```
 *
 * @category converting
 */
export const ruleOf = (schema: S.Top): O.Option<ColumnRule> => read({ ast: SchemaAST.toEncoded(schema.ast), depth: 0 })

// ---------------------------------------------------------------------------------------------------------------------
// The rule, written as SQL
// ---------------------------------------------------------------------------------------------------------------------

/** Text as an SQL string literal: in single quotes, each `'` in it doubled. */
const quoted = (text: string): string => `'${Str.replaceAll("'", "''")(text)}'`

/**
 * A number as SQL text. A whole number SQLite stores as an integer is written with every digit, since SQLite reads
 * those digits as that exact integer: JavaScript writes 2^62 as 4611686018427388000, which SQLite reads as an integer
 * 96 above it, and a check would refuse 2^62 where its schema takes it. Any other number is written as JavaScript
 * writes it, which SQLite reads as a real, the same real.
 */
const numberText = (value: number): string =>
  Number.isInteger(value) && Math.abs(value) < int64Edge ? BigInt(value).toString() : `${value}`

/** A literal as SQL text: a quoted string, a number by `numberText`, a boolean as 1 or 0. */
const literalText = (literal: CheckLiteral): string =>
  P.isString(literal) ? quoted(literal) : P.isBoolean(literal) ? (literal ? "1" : "0") : numberText(literal)

/** How parts are joined: by `AND` or `OR`, and whether each part goes in parentheses when there are several. */
interface Joining {
  readonly each: ReadonlyArray<SQL>
  readonly word: "AND" | "OR"
  readonly wrapped: boolean
}

/** Parts joined by a word; no part is `1` for `AND` (all of nothing holds) and `0` for `OR`. */
const joinedBy = (parts: Joining): SQL =>
  A.match(parts.each, {
    onEmpty: () => sql.raw(parts.word === "AND" ? "1" : "0"),
    onNonEmpty: (each) =>
      each.length === 1
        ? each[0]
        : sql.join(parts.wrapped ? A.map(each, (part) => sql`(${part})`) : [...each], sql.raw(` ${parts.word} `))
  })

/** One end of a range as one comparison. */
const endOf = (end: { readonly column: AnySQLiteColumn; readonly bound: Bound; readonly above: boolean }): SQL =>
  sql`${end.column} ${sql.raw(end.above ? (end.bound.exclusive ? ">" : ">=") : end.bound.exclusive ? "<" : "<=")} ${sql.raw(numberText(end.bound.value))}`

/** A range's ends as comparisons, the lower first. */
const rangeParts = (ends: {
  readonly column: AnySQLiteColumn
  readonly minimum: O.Option<Bound>
  readonly maximum: O.Option<Bound>
}): ReadonlyArray<SQL> =>
  A.appendAll(
    O.toArray(O.map(ends.minimum, (bound) => endOf({ column: ends.column, bound, above: true }))),
    O.toArray(O.map(ends.maximum, (bound) => endOf({ column: ends.column, bound, above: false })))
  )

/** A length's ends as comparisons, the fewest first; a fewest of 0 says nothing. */
const lengthParts = (ends: {
  readonly column: AnySQLiteColumn
  readonly minLength: O.Option<number>
  readonly maxLength: O.Option<number>
}): ReadonlyArray<SQL> =>
  A.appendAll(
    O.toArray(
      O.flatMap(
        O.filter(ends.minLength, (fewest) => fewest > 0),
        (fewest) =>
          O.some(
            fewest === 1
              ? sql`${ends.column} <> ''`
              : sql`length(CAST(${ends.column} AS BLOB)) >= ${sql.raw(`${fewest}`)}`
          )
      )
    ),
    O.toArray(O.map(ends.maxLength, (most) => sql`length(${ends.column}) <= ${sql.raw(`${most}`)}`))
  )

/** SQLite's rules for a column's affinity, in their order: the first whose words the declared type holds wins. */
const affinityRules: ReadonlyArray<readonly [RegExp, Affinity]> = [
  [/INT/i, "integer"],
  [/CHAR|CLOB|TEXT/i, "text"],
  [/^\s*$|BLOB/i, "blob"],
  [/REAL|FLOA|DOUB/i, "real"]
]

/**
 * A column's affinity, read from its declared SQL type by SQLite's own rules, in their order: `INT` is INTEGER;
 * `CHAR`, `CLOB` or `TEXT` is TEXT; `BLOB` or no type is BLOB; `REAL`, `FLOA` or `DOUB` is REAL; any other (`date`,
 * `numeric`) is NUMERIC.
 *
 * @category getters
 */
export const affinityOf = (column: AnySQLiteColumn): Affinity => {
  const declared = column.getSQLType()
  return O.match(
    A.findFirst(affinityRules, ([words]) => words.test(declared)),
    { onNone: (): Affinity => "numeric", onSome: ([, affinity]) => affinity }
  )
}

/**
 * The types an integer is stored as, on a column that does not store a whole real as an integer: a REAL column makes
 * it a real, and a BLOB column keeps it as bound, which D1 does as a real.
 */
const integerStoredAs = HashMap.fromIterable<Affinity, A.NonEmptyReadonlyArray<StoredType>>([
  ["real", ["real"]],
  ["blob", ["integer", "real"]]
])

/** What a guard is on a column: the types `typeof()` answers once the column has stored the value, and whether a real must be whole. */
interface Stored {
  readonly types: A.NonEmptyReadonlyArray<StoredType>
  readonly whole: boolean
}

/**
 * The types a schema's types are stored as on a column. D1 binds every JavaScript number as a real; an INTEGER or
 * NUMERIC column stores a whole real as an integer, but a REAL column keeps it a real, and a BLOB column keeps it as
 * bound. So there an integer is a real (or either) that is whole. Every other pair is left as the schema says: where
 * the column's affinity turns a value into another type (a number on a TEXT column, a text of digits on an INTEGER
 * one), the stored value does not read back as its schema's value, and the guard refusing it is right.
 */
const storedOn = (guard: {
  readonly column: AnySQLiteColumn
  readonly types: A.NonEmptyReadonlyArray<StoredType>
}): Stored => {
  const types = A.dedupe(guard.types)
  return O.match(
    O.filter(HashMap.get(integerStoredAs, affinityOf(guard.column)), () => A.contains(types, "integer")),
    {
      onNone: (): Stored => ({ types, whole: false }),
      onSome: (asReal): Stored => ({
        types: A.dedupe(
          A.flatMap(types, (type): A.NonEmptyReadonlyArray<StoredType> => (type === "integer" ? asReal : [type]))
        ),
        whole: !A.contains(types, "real")
      })
    }
  )
}

/** The guard's parts: `typeof()`, and that a real is whole where an integer is stored as one, unless a list holds it. */
const guardParts = (guard: {
  readonly column: AnySQLiteColumn
  readonly types: A.NonEmptyReadonlyArray<StoredType>
  readonly listed: boolean
}): ReadonlyArray<SQL> => {
  const { types, whole } = storedOn(guard)
  return [
    types.length === 1
      ? sql`typeof(${guard.column}) = ${sql.raw(quoted(types[0]))}`
      : sql`typeof(${guard.column}) IN (${sql.raw(A.join(A.map(types, quoted), ", "))})`,
    ...(whole && !guard.listed ? [sql`${guard.column} = CAST(${guard.column} AS INTEGER)`] : [])
  ]
}

/**
 * The type guard: `typeof(column)` is one of `types`, as the column stores them. SQLite does not type a column, so
 * this is what holds a text out of a number column, or a real out of an integer one (TB-9). On a REAL column an
 * integer is stored as a real, so there it is `typeof(column) = 'real' AND column = CAST(column AS INTEGER)` (on a
 * BLOB column, `IN ('integer', 'real')` and whole). A TEXT column stores a bound number as text before its check reads
 * it; there the guard holds NULL out, and on a column of another type (`date`) a number too.
 *
 * @category constructors
 */
export const typeGuard = (guard: {
  readonly column: AnySQLiteColumn
  readonly types: A.NonEmptyReadonlyArray<StoredType>
}): SQL => joinedBy({ each: guardParts({ ...guard, listed: false }), word: "AND", wrapped: false })

/**
 * The column holds one of `literals` (a `LiteralKit`'s `.literals`): `column IN (…)`, each literal written as SQL text,
 * a string quoted with each `'` doubled.
 *
 * @category constructors
 */
export const literalsIn = (list: {
  readonly column: AnySQLiteColumn
  readonly literals: A.NonEmptyReadonlyArray<CheckLiteral>
}): SQL => sql`${list.column} IN (${sql.raw(A.join(A.map(A.dedupe(list.literals), literalText), ", "))})`

/**
 * The column's number lies in a range: `column >= minimum` (or `>`, an exclusive end) and `column <= maximum` (or
 * `<`). With neither end, it holds anything (`1`).
 *
 * @category constructors
 */
export const range = (ends: {
  readonly column: AnySQLiteColumn
  readonly minimum: O.Option<Bound>
  readonly maximum: O.Option<Bound>
}): SQL => joinedBy({ each: rangeParts(ends), word: "AND", wrapped: false })

/**
 * The column's text has a length in a range, counted as the schema counts it (UTF-16 code units), never stricter:
 * SQLite counts a text's characters only up to its first NUL and has no count of code units. So the fewest is held by
 * the text's UTF-8 bytes, `length(CAST(column AS BLOB)) >= n` (a text has at least as many bytes as code units; at
 * least one is `column <> ''`, which is exact), and the most by its characters, `length(column) <= n` (never more than
 * its code units). Both are exact for ASCII text with no NUL; beyond it the check says less. With neither end, it
 * holds anything (`1`).
 *
 * @category constructors
 */
export const lengthWithin = (ends: {
  readonly column: AnySQLiteColumn
  readonly minLength: O.Option<number>
  readonly maxLength: O.Option<number>
}): SQL => joinedBy({ each: lengthParts(ends), word: "AND", wrapped: false })

/** One kind of value as SQL comparisons: its type guard, then its literals, its range and its length. */
const valueHolds = (value: { readonly column: AnySQLiteColumn; readonly rule: ValueRule }): ReadonlyArray<SQL> => {
  const { column, rule } = value
  return [
    ...guardParts({ column, types: rule.types, listed: O.isSome(rule.oneOf) }),
    ...O.toArray(O.map(rule.oneOf, (list) => literalsIn({ column, literals: list }))),
    ...rangeParts({ column, minimum: rule.minimum, maximum: rule.maximum }),
    ...lengthParts({ column, minLength: rule.minLength, maxLength: rule.maxLength })
  ]
}

/**
 * A column's rule as the SQL of its check: `column IS NULL` when it takes NULL, or any one of its kinds of value, each
 * its type guard and its bounds. A rule that takes nothing is `0`.
 *
 * **Example** (A count that may be missing)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { SQLiteDialect, integer, sqliteTable } from "drizzle-orm/sqlite-core"
 * import { holds, ruleOf } from "@beep/d1/DrizzleCheck"
 *
 * const t = sqliteTable("items", { count: integer("count") })
 * const rule = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.OptionFromNullOr, ruleOf, O.getOrThrow)
 * const condition = new SQLiteDialect().sqlToQuery(holds({ column: t.count, rule })).sql
 * Str.includes("IS NULL")(condition) // => true
 * ```
 *
 * @category converting
 */
export const holds = (written: { readonly column: AnySQLiteColumn; readonly rule: ColumnRule }): SQL => {
  const { column, rule } = written
  return joinedBy({
    each: A.appendAll(
      rule.nullable ? [sql`${column} IS NULL`] : [],
      A.map(rule.values, (value) => {
        const parts = valueHolds({ column, rule: value })
        const all = joinedBy({ each: parts, word: "AND", wrapped: false })
        return parts.length > 1 && (rule.nullable || rule.values.length > 1) ? sql`(${all})` : all
      })
    ),
    word: "OR",
    wrapped: false
  })
}

/**
 * The SQL of the check a column's schema derives (`ruleOf`, then `holds`); `None` when the schema's encoded side is
 * not one the reader knows.
 *
 * @category converting
 */
export const derived = (column: { readonly column: AnySQLiteColumn; readonly schema: S.Top }): O.Option<SQL> =>
  O.map(ruleOf(column.schema), (rule) => holds({ column: column.column, rule }))

/**
 * Several rules that must all hold, each in parentheses: a derived rule and a hand-written one folded into a column's
 * one named check.
 *
 * @category combinators
 */
export const allOf = (rules: A.NonEmptyReadonlyArray<SQL>): SQL => joinedBy({ each: rules, word: "AND", wrapped: true })

/**
 * The named check a column's schema derives, ready for a table's list: one check, or none when the schema's encoded
 * side is not one the reader knows (so the table's test, and later the checks law, finds the column unchecked). The
 * name is checked by the type as `checkName` checks it (`WrittenCheckName`): a name D1 would give back in a form the
 * driver cannot read does not compile.
 *
 * **Example** (The unit of an item, from its `LiteralKit`)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as S from "effect/Schema"
 * import { getTableConfig, sqliteTable, text } from "drizzle-orm/sqlite-core"
 * import { checkName, derivedCheck } from "@beep/d1/DrizzleCheck"
 *
 * const Uom = S.Literals(["each", "box"])
 * const item = sqliteTable("item", { uom: text("uom").notNull() }, (t) => [
 *   ...derivedCheck({ name: checkName({ table: "item", column: "uom", rule: "known" }), column: t.uom, schema: Uom })
 * ])
 * A.map(getTableConfig(item).checks, (check) => check.name) // => ["item_uom_known"]
 * ```
 *
 * @category constructors
 */
export const derivedCheck = <const N extends string>(named: {
  readonly name: N & WrittenCheckName<N>
  readonly column: AnySQLiteColumn
  readonly schema: S.Top
}): ReadonlyArray<CheckBuilder> =>
  O.toArray(O.map(derived({ column: named.column, schema: named.schema }), (value) => check(named.name, value)))
