// The Records table's questions, answered in SQL: one page of an organization's records, searched, sorted and
// filtered, and what the table's filters can offer. The one rule not to break: nothing from the request is ever SQL
// text. A column id becomes a column only through the fixed tables below, every value is a bound parameter, and the
// organization's condition and the search are AND-ed outside the filters' group, so an "or" between filters can never
// reach another organization or bring back a record the search left out. What a search word matches is decided in
// `src/domain/RecordSearch.ts`; this file only turns that decision into SQL over the `recordSearch` index.
import { D1Client } from "@effect/sql-d1"
import { Array as Arr, Context, DateTime, Effect, Layer, Option, Schema, String as Str } from "effect"
import { SecureRandom } from "effect/crypto"
import { SqlClient, SqlSchema, type Statement } from "effect/sql"
import { type Member, MemberId, OrganizationId } from "../domain/Identity.ts"
import { RecordEdit, type StoredRecord } from "../domain/Record.ts"
import {
  type FilterOperator,
  type RecordFacets,
  type RecordFilter,
  type RecordFilterColumn,
  recordFilterVariants,
  type RecordPage,
  type RecordQuery,
  type RecordSort,
  type RecordSortColumn
} from "../domain/RecordQuery.ts"
import { phrase, plan, searchWords, type WordMatch, wordsToCheck } from "../domain/RecordSearch.ts"
import { recordColumns, RecordRow } from "./Imports.ts"
import { batchOn, NoRows, statement } from "./Sql.ts"

// The stored column behind each id the table may send. Typed as a field of a stored record, so a column that does not
// exist is a type error here rather than a query that fails, or matches nothing, at run time.
const filterColumns: { readonly [K in RecordFilterColumn]: keyof StoredRecord } = {
  name: "name",
  code: "code",
  note: "note",
  unit: "unit",
  quantity: "quantity",
  price: "priceCents"
}

// `text` columns sort ignoring case, so "anchor" sits with "Anchor" and not after every capital letter.
const sortColumns: {
  readonly [K in RecordSortColumn]: { readonly column: keyof StoredRecord; readonly text: boolean }
} = {
  name: { column: "name", text: true },
  code: { column: "code", text: true },
  quantity: { column: "quantity", text: false },
  unit: { column: "unit", text: true },
  price: { column: "priceCents", text: false },
  date: { column: "date", text: false },
  createdAt: { column: "createdAt", text: false }
}

// With no order chosen the page is by code, as the full list is.
const byCode: ReadonlyArray<RecordSort> = [{ id: "code", desc: false }]
// What narrows the records: the search and the filters' group, either of which may be absent.
type Narrowed = {
  readonly search: Option.Option<Statement.Fragment>
  readonly filters: Option.Option<Statement.Fragment>
}

/**
 * Dollars as typed into a price filter ("12.50", "12", ".5", "$4") to whole cents, from the digits and never through
 * a float. None when the text is not an amount in whole cents, which drops the filter.
 */
const centsOf = (text: string): Option.Option<number> => {
  const cleaned = Str.replace(/^\$/, "")(Str.trim(text))
  // At most 13 whole digits, so the cents stay an exact integer in a JavaScript number.
  const parts = /^(\d{0,13})(?:\.(\d{0,2}))?$/.exec(cleaned)
  if (parts === null) return Option.none()
  const whole = parts[1] ?? ""
  const fraction = parts[2] ?? ""
  if (whole === "" && fraction === "") return Option.none()
  return Option.some(Number(whole === "" ? "0" : whole) * 100 + Number(Str.slice(0, 2)(`${fraction}00`)))
}

/** A quantity as typed into a filter ("12", "2.5", ".5"), or none, which drops the filter. */
const quantityOf = (text: string): Option.Option<number> => {
  const cleaned = Str.trim(text)
  return /^(?:\d{1,12}(?:\.\d*)?|\.\d+)$/.test(cleaned) ? Option.some(Number(cleaned)) : Option.none()
}

// "Contains" as a LIKE pattern: the value's own %, _ and \ are escaped, so "50%" finds the text "50%" and not "50"
// followed by anything. SQLite's LIKE ignores case for ASCII letters only, so "bolt" finds "Bolt" but "é" does not
// find "É".
const containsPattern = (text: string): string => `%${Str.replace(/[\\%_]/g, "\\$&")(text)}%`

const StringList = Schema.fromJsonString(Schema.Array(Schema.String)).annotate({
  description: "A list of values bound as one JSON parameter and read with json_each"
})
const PageCount = Schema.Array(Schema.Struct({ n: Schema.Int })).annotate({
  description: "COUNT(*) of the filtered records"
})
const Counts = Schema.Array(Schema.Struct({ value: Schema.String, n: Schema.Int })).annotate({
  description: "Each value in use and how many records have it"
})
const Totals = Schema.Array(
  Schema.Struct({
    total: Schema.Int,
    quantityMin: Schema.NullOr(Schema.Finite),
    quantityMax: Schema.NullOr(Schema.Finite),
    priceMin: Schema.NullOr(Schema.Int),
    priceMax: Schema.NullOr(Schema.Int)
  })
).annotate({ description: "How many records there are, and the lowest and highest quantity and price (cents)" })
const PageRequest = Schema.Struct({ org: OrganizationId, perPage: Schema.Int, offset: Schema.Int }).annotate({
  description: "Which organization's records, and which slice of them"
})
const AsTypedRequest = Schema.Struct({ org: OrganizationId, phrases: StringList }).annotate({
  description: "The search words long enough to be read as typos, each as one FTS5 string, as one JSON list"
})
const AsTyped = Schema.Struct({ phrase: Schema.String, found: Schema.BooleanFromBit }).annotate({
  description: "Whether the organization's records hold this search word as typed"
})

/**
 * What an edit did: changed the record (`Edited`), found it already as asked (`Same`: the same edit sent again, which
 * writes nothing), found someone else's change in between (`Changed`, with the record as it is now), or found none.
 */
export type EditOutcome =
  | { readonly _tag: "Edited"; readonly record: StoredRecord }
  | { readonly _tag: "Same"; readonly record: StoredRecord }
  | { readonly _tag: "Changed"; readonly record: StoredRecord }
  | { readonly _tag: "Missing" }

// The values an edit compares with what is stored.
const EditRequest = Schema.Struct({
  org: OrganizationId,
  actor: MemberId,
  name: Schema.String,
  id: Schema.String,
  activity: Schema.String,
  at: Schema.String,
  edit: RecordEdit
}).annotate({ description: "One edit of one record, by whom, with the revision it was made on" })

/**
 * Reads of the records for the Records table, a page at a time, sorted and filtered by the database, so a list
 * of 50,000 records is never sent to the browser to be sorted there; and the one change a person makes to a record
 * by hand. Every method takes the organization explicitly. A filter the table holds half-typed (an operator that does
 * not suit its column, a value of the wrong shape) is left out, never an error.
 */
export class Records extends Context.Service<
  Records,
  {
    /**
     * One page of the organization's records that hold every search word and pass the filters, and how many pages
     * and records they make in all. With a search and no order chosen, the records with the most words in their name
     * come first, then in their code, then by code.
     */
    page(organizationId: OrganizationId, query: RecordQuery): Effect.Effect<RecordPage>
    /** Each unit in use with its count, and the lowest and highest quantity and price, over every record. */
    facets(organizationId: OrganizationId): Effect.Effect<RecordFacets>
    /**
     * Changes one record to the values given, if it is still at the revision the person saw, with the audit line, in
     * one batch. The revision goes up, so the import that created the record can no longer take it back. Sending the
     * same edit again writes nothing.
     */
    edit(actor: Member, id: string, edit: RecordEdit): Effect.Effect<EditOutcome>
  }
>()("outside-grade/server/Records") {
  static readonly layer = Layer.effect(
    Records,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const d1 = yield* D1Client.D1Client
      const batch = batchOn(d1)
      const random = yield* SecureRandom.SecureRandom

      // The organization's condition first, then the search, then the filters' group in parentheses after AND,
      // whatever joins the filters.
      const scoped = (org: string, narrowed: Narrowed) =>
        sql.and([
          sql`organizationId = ${org}`,
          ...Option.toArray(narrowed.search),
          ...Option.match(narrowed.filters, { onNone: () => [], onSome: (group) => [sql`(${group})`] })
        ])
      const pageRows = (narrowed: Narrowed, order: Statement.Fragment) =>
        statement({
          Request: PageRequest,
          Result: Schema.Array(RecordRow),
          execute: (r) => sql`SELECT ${recordColumns(sql)}
            FROM record WHERE ${scoped(r.org, narrowed)} ORDER BY ${order} LIMIT ${r.perPage} OFFSET ${r.offset}`
        })
      const pageCount = (narrowed: Narrowed) =>
        statement({
          Request: OrganizationId,
          Result: PageCount,
          execute: (org) => sql`SELECT COUNT(*) AS n FROM record WHERE ${scoped(org, narrowed)}`
        })

      // Which of the words long enough to be typos the organization's records hold as typed, read from the index.
      // MATCH takes each word as one FTS5 string from the JSON list, so a word is never query syntax.
      const asTyped = SqlSchema.findAll({
        Request: AsTypedRequest,
        Result: AsTyped,
        execute: (r) => sql`SELECT value AS phrase, EXISTS (SELECT 1 FROM recordSearch
            WHERE recordSearch MATCH value AND organizationId = ${r.org}) AS found
          FROM json_each(${r.phrases})`
      })

      // A word compared as text: one of its LIKE patterns in one of the columns. The patterns travel as one JSON
      // value, so a word with forty near spellings is still one of D1's hundred bound parameters.
      const anyLike = Effect.fn("Records.anyLike")(function* (
        patterns: ReadonlyArray<string>,
        columns: ReadonlyArray<"name" | "code" | "note">
      ) {
        const json = yield* Schema.encodeEffect(StringList)(patterns).pipe(Effect.orDie)
        const tests = Arr.map(columns, (column) => sql`${sql(column)} LIKE value ESCAPE '\\'`)
        return sql`EXISTS (SELECT 1 FROM json_each(${json}) WHERE ${sql.or(tests)})`
      })
      // Records whose index row holds an FTS5 query, in this organization. The subquery is read once, not per record.
      const inIndex = (org: string, query: string) =>
        sql`rowid IN (SELECT rowid FROM recordSearch WHERE recordSearch MATCH ${query} AND organizationId = ${org})`
      const everywhere = ["name", "code", "note"] as const

      // Every word must be found (word order does not matter); the indexed ones are one MATCH of all of them.
      const searchCondition = Effect.fn("Records.searchCondition")(function* (
        org: string,
        words: ReadonlyArray<WordMatch>
      ) {
        const indexed = Arr.flatMap(words, (word) => (word._tag === "Indexed" ? [word.phrase] : []))
        const texts = yield* Effect.forEach(words, (word) =>
          word._tag === "Indexed" ? Effect.succeedNone : Effect.asSome(anyLike(word.patterns, everywhere))
        )
        const all = [
          ...(Arr.isReadonlyArrayNonEmpty(indexed) ? [inIndex(org, Arr.join(indexed, " AND "))] : []),
          ...Arr.getSomes(texts)
        ]
        return Arr.isReadonlyArrayNonEmpty(all) ? Option.some(sql.and(all)) : Option.none<Statement.Fragment>()
      })

      // How many of the words one column holds, for the order of a search: 1 for each word found in it.
      const hitsIn = Effect.fn("Records.hitsIn")(function* (
        org: string,
        words: ReadonlyArray<WordMatch>,
        column: "name" | "code"
      ) {
        const hits = yield* Effect.forEach(words, (word) =>
          word._tag === "Indexed"
            ? Effect.succeed(inIndex(org, `${column} : ${word.phrase}`))
            : anyLike(word.patterns, [column])
        )
        return sql.join(" + ", true, "0")(hits)
      })
      const unitCounts = statement({
        Request: OrganizationId,
        Result: Counts,
        execute: (org) => sql`SELECT unit AS value, COUNT(*) AS n FROM record WHERE organizationId = ${org}
          GROUP BY unit ORDER BY unit`
      })
      const totals = statement({
        Request: OrganizationId,
        Result: Totals,
        execute: (org) => sql`SELECT COUNT(*) AS total, MIN(quantity) AS quantityMin, MAX(quantity) AS quantityMax,
            MIN(priceCents) AS priceMin, MAX(priceCents) AS priceMax
          FROM record WHERE organizationId = ${org}`
      })

      const emptyCondition = (column: Statement.Identifier, operator: FilterOperator) =>
        operator === "isEmpty"
          ? Option.some(sql`(${column} IS NULL OR ${column} = '')`)
          : Option.some(sql`(${column} IS NOT NULL AND ${column} <> '')`)

      // Name, code and note. "Is not" and "does not contain" include a record with no note: it does not contain the
      // text either.
      const textCondition = (
        column: Statement.Identifier,
        operator: FilterOperator,
        value: RecordFilter["value"]
      ): Option.Option<Statement.Fragment> => {
        if (operator === "isEmpty" || operator === "isNotEmpty") return emptyCondition(column, operator)
        if (typeof value !== "string" || value === "") return Option.none()
        switch (operator) {
          case "iLike":
            return Option.some(sql`(${column} LIKE ${containsPattern(value)} ESCAPE '\\')`)
          case "notILike":
            return Option.some(sql`(${column} IS NULL OR ${column} NOT LIKE ${containsPattern(value)} ESCAPE '\\')`)
          case "eq":
            return Option.some(sql`(${column} = ${value})`)
          case "ne":
            return Option.some(sql`(${column} IS NOT ${value})`)
          default:
            return Option.none()
        }
      }

      // Unit. A list is one JSON parameter read with json_each, so fifty units are one bound value of
      // D1's hundred, however many filters there are.
      const selectCondition = Effect.fn("Records.selectCondition")(function* (
        column: Statement.Identifier,
        operator: FilterOperator,
        value: RecordFilter["value"]
      ) {
        if (operator === "isEmpty" || operator === "isNotEmpty") return emptyCondition(column, operator)
        if (operator === "eq" || operator === "ne") {
          if (typeof value !== "string" || value === "") return Option.none()
          return Option.some(operator === "eq" ? sql`(${column} = ${value})` : sql`(${column} <> ${value})`)
        }
        if (operator !== "inArray" && operator !== "notInArray") return Option.none()
        if (typeof value === "string" || !Arr.isReadonlyArrayNonEmpty(value)) return Option.none()
        const json = yield* Schema.encodeEffect(StringList)(value).pipe(Effect.orDie)
        return Option.some(
          operator === "inArray"
            ? sql`(${column} IN (SELECT value FROM json_each(${json})))`
            : sql`(${column} NOT IN (SELECT value FROM json_each(${json})))`
        )
      })

      // A number: the quantity as typed, the price in whole cents read from the dollars typed. "Is not" includes a
      // record with no price, as it does for text.
      const numberCondition = (
        column: Statement.Identifier,
        operator: FilterOperator,
        value: RecordFilter["value"],
        read: (text: string) => Option.Option<number>
      ): Option.Option<Statement.Fragment> => {
        if (operator === "isEmpty") return Option.some(sql`(${column} IS NULL)`)
        if (operator === "isNotEmpty") return Option.some(sql`(${column} IS NOT NULL)`)
        if (operator === "isBetween") {
          if (typeof value === "string" || value.length !== 2) return Option.none()
          const [low = "", high = ""] = value
          // An empty end is open. Both empty is no range at all, and an end that is not an amount spoils the range.
          const end = (text: string) =>
            Str.trim(text) === "" ? Option.some(Option.none<number>()) : Option.map(read(text), Option.some)
          return Option.flatMap(Option.all([end(low), end(high)]), ([from, to]) => {
            const clauses = [
              ...Option.match(from, { onNone: () => [], onSome: (cents) => [sql`${column} >= ${cents}`] }),
              ...Option.match(to, { onNone: () => [], onSome: (cents) => [sql`${column} <= ${cents}`] })
            ]
            return Arr.isReadonlyArrayNonEmpty(clauses) ? Option.some(sql`(${sql.and(clauses)})`) : Option.none()
          })
        }
        if (typeof value !== "string") return Option.none()
        return Option.flatMap(read(value), (cents) => {
          switch (operator) {
            case "eq":
              return Option.some(sql`(${column} = ${cents})`)
            case "ne":
              return Option.some(sql`(${column} IS NOT ${cents})`)
            case "lt":
              return Option.some(sql`(${column} < ${cents})`)
            case "lte":
              return Option.some(sql`(${column} <= ${cents})`)
            case "gt":
              return Option.some(sql`(${column} > ${cents})`)
            case "gte":
              return Option.some(sql`(${column} >= ${cents})`)
            default:
              return Option.none()
          }
        })
      }

      // A filter is read by its column's variant, never by the variant the request claims for it.
      const condition = Effect.fn("Records.condition")(function* (filter: RecordFilter) {
        const column = sql(filterColumns[filter.id])
        switch (recordFilterVariants[filter.id]) {
          case "text":
            return textCondition(column, filter.operator, filter.value)
          case "select":
            return yield* selectCondition(column, filter.operator, filter.value)
          case "number":
            return numberCondition(column, filter.operator, filter.value, filter.id === "price" ? centsOf : quantityOf)
        }
      })

      const orderBy = (entry: RecordSort) => {
        const { column, text } = sortColumns[entry.id]
        const collate = sql.literal(text ? " COLLATE NOCASE" : "")
        const direction = sql.literal(entry.desc ? "DESC" : "ASC")
        // A record with no price has nothing to be ordered by, so it goes after the priced ones whichever way the
        // prices run. Left to SQLite, a missing price counts as the lowest and would lead a low-to-high list.
        return entry.id === "price"
          ? sql`(${sql(column)} IS NULL) ASC, ${sql(column)} ${direction}`
          : sql`${sql(column)}${collate} ${direction}`
      }

      // How each search word is compared: a word long enough to be a typo is first looked up as typed, and read
      // with one letter different only when no record of the organization holds it.
      const searchPlan = Effect.fn("Records.searchPlan")(function* (organizationId: OrganizationId, search: string) {
        const words = searchWords(search)
        const checks = wordsToCheck(words)
        if (!Arr.isReadonlyArrayNonEmpty(checks)) return plan({ words, found: [] })
        const answers = yield* asTyped({ org: organizationId, phrases: Arr.map(checks, phrase) })
        const found = Arr.filter(checks, (word) =>
          Arr.some(answers, (answer) => answer.found && answer.phrase === phrase(word))
        )
        // The count only: a word a person typed is theirs, and stays out of the logs.
        const close = checks.length - found.length
        if (close > 0)
          yield* Effect.logDebug(`Search: ${close} of ${checks.length} words read with one letter different`)
        return plan({ words, found })
      })

      const page = Effect.fn("Records.page")(function* (organizationId: OrganizationId, query: RecordQuery) {
        const read = yield* Effect.forEach(query.filters, condition)
        const conditions = Arr.getSomes(read)
        const filters = Arr.isReadonlyArrayNonEmpty(conditions)
          ? Option.some(query.joinOperator === "and" ? sql.and(conditions) : sql.or(conditions))
          : Option.none<Statement.Fragment>()
        const words = yield* searchPlan(organizationId, query.search)
        const search = yield* searchCondition(organizationId, words)
        const narrowed: Narrowed = { search, filters }
        // A person's chosen order wins. With none, a search puts its best matches first; otherwise by code.
        const ranked =
          Arr.isReadonlyArrayNonEmpty(query.sorting) || Option.isNone(search)
            ? []
            : [
                sql`${yield* hitsIn(organizationId, words, "name")} DESC`,
                sql`${yield* hitsIn(organizationId, words, "code")} DESC`
              ]
        const sorting = Arr.isReadonlyArrayNonEmpty(query.sorting) ? query.sorting : byCode
        // The id last, so records that tie on every chosen column keep one order and no page repeats or skips one. It
        // runs the way the last column does, so code Z to A is the index `record_org_code` read backwards, not a sort.
        const tieBreak = Arr.last(sorting).pipe(Option.exists((entry) => entry.desc)) ? sql`id DESC` : sql`id ASC`
        const order = sql.csv([...ranked, ...Arr.map(sorting, orderBy), tieBreak])
        const offset = (query.page - 1) * query.perPage
        // One batch, so the page and the count describe the same moment.
        const [data, count] = yield* batch([
          pageRows(narrowed, order)({ org: organizationId, perPage: query.perPage, offset }),
          pageCount(narrowed)(organizationId)
        ])
        const total = Option.match(Arr.head(count), { onNone: () => 0, onSome: (row) => row.n })
        return { data, total, pageCount: Math.ceil(total / query.perPage) }
      }, Effect.orDie)

      const facets = Effect.fn("Records.facets")(function* (organizationId: OrganizationId) {
        const [unit, summaries] = yield* batch([unitCounts(organizationId), totals(organizationId)])
        // An aggregate without GROUP BY always answers one row; the fallback is for the type, not a real case.
        const summary = Option.getOrElse(Arr.head(summaries), () => ({
          total: 0,
          quantityMin: null,
          quantityMax: null,
          priceMin: null,
          priceMax: null
        }))
        return {
          total: summary.total,
          unit: Arr.map(unit, (row) => ({ value: row.value, count: row.n })),
          quantity: { min: summary.quantityMin, max: summary.quantityMax },
          price: { min: summary.priceMin, max: summary.priceMax }
        }
      }, Effect.orDie)

      const findRecord = SqlSchema.findOneOption({
        Request: Schema.Struct({ org: OrganizationId, id: Schema.String }),
        Result: RecordRow,
        execute: ({ org, id }) =>
          sql`SELECT ${recordColumns(sql)} FROM record WHERE organizationId = ${org} AND id = ${id}`
      })
      // True while the record is at the revision the edit was made on and holds something other than the edit says.
      const editable = (r: typeof EditRequest.Encoded) => sql`EXISTS (SELECT 1 FROM record
        WHERE organizationId = ${r.org} AND id = ${r.id} AND revision = ${r.edit.revision}
          AND (name IS NOT ${r.edit.name} OR quantity IS NOT ${r.edit.quantity} OR unit IS NOT ${r.edit.unit}
            OR priceCents IS NOT ${r.edit.priceCents} OR date IS NOT ${r.edit.date} OR note IS NOT ${r.edit.note}))`
      // The audit line first, while the condition can still be true, then the change under the same condition.
      const editedLine = statement({
        Request: EditRequest,
        Result: NoRows,
        execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
          SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Edited a record', code || ' ' || ${r.edit.name},
            ${r.at}
          FROM record WHERE organizationId = ${r.org} AND id = ${r.id} AND ${editable(r)}`
      })
      const editRecord = statement({
        Request: EditRequest,
        Result: Schema.Array(RecordRow),
        execute: (r) => sql`UPDATE record SET name = ${r.edit.name}, quantity = ${r.edit.quantity},
            unit = ${r.edit.unit}, priceCents = ${r.edit.priceCents}, date = ${r.edit.date}, note = ${r.edit.note},
            revision = revision + 1, updatedById = ${r.actor}, updatedBy = ${r.name}, updatedAt = ${r.at}
          WHERE organizationId = ${r.org} AND id = ${r.id} AND ${editable(r)}
          RETURNING ${recordColumns(sql)}`
      })
      const same = (record: StoredRecord, edit: RecordEdit): boolean =>
        record.name === edit.name &&
        record.quantity === edit.quantity &&
        record.unit === edit.unit &&
        record.priceCents === edit.priceCents &&
        record.date === edit.date &&
        record.note === edit.note

      const edit = Effect.fn("Records.edit")(function* (actor: Member, id: string, change: RecordEdit) {
        const at = yield* DateTime.now.pipe(Effect.map(DateTime.formatIso))
        const activity = yield* random.uuidV4()
        const request = { org: actor.organizationId, actor: actor.id, name: actor.name, id, activity, at, edit: change }
        const [, edited] = yield* batch([editedLine(request), editRecord(request)])
        const written = Arr.head(edited)
        if (Option.isSome(written)) return { _tag: "Edited" as const, record: written.value }
        // Nothing was written: the record is gone, already says what the edit says, or was changed by someone else.
        const now = yield* findRecord({ org: actor.organizationId, id })
        if (Option.isNone(now)) return { _tag: "Missing" as const }
        return same(now.value, change)
          ? { _tag: "Same" as const, record: now.value }
          : { _tag: "Changed" as const, record: now.value }
      }, Effect.orDie)

      return Records.of({ page, facets, edit })
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
}
