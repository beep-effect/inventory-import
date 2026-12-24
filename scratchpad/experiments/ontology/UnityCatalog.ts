/**
 * An ontology in Unity Catalog: the lake's table is registered there, and what the ontology's words mean is kept with
 * it. A table Unity Catalog already holds as wanted is left as it is.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { termOf } from "./Expression.ts"
import { describe } from "./Manchester.ts"
import type { Terms } from "./Vocabulary.ts"
import { OntologyDefect } from "./internal/defect.ts"
import { answerOf } from "./internal/http.ts"
import { $I } from "./internal/identity.ts"
import { CatalogName } from "./internal/text.ts"

/**
 * Unity Catalog could not be reached, or refused a call.
 *
 * @see {@link UnityCatalogError.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class UnityCatalogError extends S.TaggedError<UnityCatalogError, { readonly brand: unique symbol }>(
  $I.id("UnityCatalogError")
)(
  "UnityCatalogError",
  {
    message: S.String.pipe(S.annotateKey({ description: "What Unity Catalog was asked, and how it refused" })),
    code: S.String.pipe(
      S.annotateKey({ description: "Unity Catalog's error code, where it gave one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    cause: S.Defect().pipe(S.annotateKey({ description: "What the call failed with, or Unity Catalog's answer" }))
  },
  { description: "Unity Catalog could not be reached, or refused a call." }
) {}

export declare namespace UnityCatalogError {
  /**
   * An error as it is encoded.
   *
   * @see {@link UnityCatalogError} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnityCatalogError"
    readonly message: string
    readonly code?: string
    readonly cause: unknown
  }
}

/**
 * A Unity Catalog server, and where and how an ontology's lake is registered in it.
 *
 * @see {@link UnityCatalogTarget.Encoded} for fields such as `url` and `token`
 * @category models
 */
export class UnityCatalogTarget extends S.Opaque<UnityCatalogTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The server's address, such as `https://unity.internal`" })),
    token: S.Redacted(S.String).pipe(
      S.annotateKey({ description: "A token of whoever registers the table, where the server asks for one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    catalog: S.String.pipe(S.annotateKey({ description: "The catalog the schema is made in. It must exist" })),
    schema: S.String.pipe(
      S.annotateKey({ description: "The schema's name, where it is not the ontology's name in lowercase" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    table: S.String.pipe(
      S.annotateKey({ description: "The table's name" }),
      S.withConstructorDefault(Effect.succeed("facts"))
    ),
    storageLocation: S.String.pipe(
      S.annotateKey({ description: "Where the lake's table keeps its files, such as `s3://bank-lake/bank/facts`" })
    ),
    format: S.String.pipe(
      S.annotateKey({ description: "The format of the table's data files. An Iceberg table's are Parquet" }),
      S.withConstructorDefault(Effect.succeed("PARQUET"))
    ),
    description: S.String.pipe(S.annotateKey({ description: "What the ontology covers" }))
  }).pipe(
    $I.annotate("UnityCatalogTarget", {
      description: "A Unity Catalog server, and where and how an ontology's lake is registered in it."
    })
  )
) {}

export declare namespace UnityCatalogTarget {
  /**
   * A target as it is encoded.
   *
   * @see {@link UnityCatalogTarget} for the schema that checks fields such as `url` and `token`
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly token?: Redacted.Redacted<string>
    readonly catalog: string
    readonly schema?: string
    readonly table: string
    readonly storageLocation: string
    readonly format: string
    readonly description: string
  }
}

/**
 * The lake's table as a publish left it registered, and whether it changed anything.
 *
 * @see {@link UnityCatalogTable.Encoded} for fields such as `catalog` and `schema`
 * @category models
 */
export class UnityCatalogTable extends S.Opaque<UnityCatalogTable, { readonly brand: unique symbol }>()(
  S.Struct({
    catalog: S.String.pipe(S.annotateKey({ description: "The catalog the schema is in" })),
    schema: S.String.pipe(S.annotateKey({ description: "The schema the table is in" })),
    table: S.String.pipe(S.annotateKey({ description: "The table's name" })),
    fullName: S.String.pipe(S.annotateKey({ description: "The table's name, as `catalog.schema.table`" })),
    changed: S.Boolean.pipe(S.annotateKey({ description: "Whether the table was registered, or registered again" }))
  }).pipe(
    $I.annotate("UnityCatalogTable", {
      description: "The lake's table as a publish left it registered, and whether it changed anything."
    })
  )
) {}

export declare namespace UnityCatalogTable {
  /**
   * A table as it is encoded.
   *
   * @see {@link UnityCatalogTable} for the schema that checks fields such as `catalog` and `schema`
   * @category models
   */
  export interface Encoded {
    readonly catalog: string
    readonly schema: string
    readonly table: string
    readonly fullName: string
    readonly changed: boolean
  }
}

/** The error codes Unity Catalog answers with when the schema it was asked for is not there. */
// literal-case: Unity Catalog's own error codes, as its API answers them
const SchemaMissing = LiteralKit(["SCHEMA_NOT_FOUND", "NOT_FOUND"]).pipe(
  $I.annotate("SchemaMissing", { description: "The codes of a schema that is not there." })
)

/** The error codes Unity Catalog answers with when the table it was asked for is not there. */
// literal-case: Unity Catalog's own error codes, as its API answers them
const TableMissing = LiteralKit(["TABLE_NOT_FOUND", "NOT_FOUND"]).pipe(
  $I.annotate("TableMissing", { description: "The codes of a table that is not there." })
)

/** A table's properties, by name. */
const Properties = S.Record(S.String, S.String).pipe(
  $I.annotate("UnityProperties", { description: "A table's properties, by name." })
)

/** Whether two tables' properties say the same of the same keys. */
const sameProperties = S.toEquivalence(Properties)

/** A location without the `/` it may end in. */
const withoutSlash = Str.replace(/\/+$/, "")

/** A column's type, as Unity Catalog keeps it as JSON text. */
class ColumnType extends S.Opaque<ColumnType, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    type: S.String,
    nullable: S.Boolean,
    metadata: S.Record(S.String, S.Unknown)
  }).pipe($I.annotate("UnityColumnType", { description: "A column's type, as Unity Catalog keeps it." }))
) {}

/** A column of a table, as Unity Catalog describes a column. */
class UnityColumn extends S.Opaque<UnityColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    type_text: S.String,
    type_json: S.fromJsonString(ColumnType),
    type_name: S.String,
    position: S.Int,
    nullable: S.Boolean,
    comment: S.String
  }).pipe($I.annotate("UnityColumn", { description: "A column of a table, as Unity Catalog describes a column." }))
) {}

/** Each column of a lake's table: its name, type, type name, whether it may be null, and what it holds. */
const columnTable: ReadonlyArray<readonly [string, string, string, boolean, string]> = [
  ["term", "string", "STRING", false, "The property, or the class, the row is about."],
  ["subject", "string", "STRING", false, "The individual, as text."],
  ["op", "string", "STRING", false, "assert, retract, declare, undeclare, or event."],
  ["text", "string", "STRING", true, "The value, when it is a text; an event's fields, as JSON."],
  ["integer", "long", "LONG", true, "The value, when it is an integer."],
  ["decimal", "double", "DOUBLE", true, "The value, when it is a decimal number."],
  ["boolean", "boolean", "BOOLEAN", true, "The value, when it is a boolean."],
  ["seq", "long", "LONG", false, "The row's place among the rows of its term and subject."],
  ["at", "long", "LONG", false, "When it was said, in milliseconds since the epoch."]
]

/** The columns of a lake's table, as Unity Catalog describes a column. */
const columns = A.map(columnTable, ([name, type, typeName, nullable, comment], position) =>
  UnityColumn.make({
    name,
    type_text: type === "long" ? "bigint" : type,
    type_json: ColumnType.make({ name, type, nullable, metadata: {} }),
    type_name: typeName,
    position,
    nullable,
    comment
  })
)

/** The lake's table as it is registered: an external table over the lake's files. */
class TableRequest extends S.Opaque<TableRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    catalog_name: S.String,
    schema_name: S.String,
    // literal-case: Unity Catalog's own table type, as its API answers it
    table_type: S.tag("EXTERNAL"),
    data_source_format: S.String,
    storage_location: S.String,
    comment: S.String,
    properties: Properties,
    columns: S.Array(UnityColumn)
  }).pipe($I.annotate("UnityTableRequest", { description: "The lake's table as it is registered." }))
) {}

/** What Unity Catalog says of a schema it holds. */
class RegisteredSchema extends S.Opaque<RegisteredSchema, { readonly brand: unique symbol }>()(
  S.Struct({ comment: S.OptionFromOptionalNullOr(S.String) }).pipe(
    $I.annotate("UnityRegisteredSchema", { description: "What Unity Catalog says of a schema it holds." })
  )
) {
  /** The schema as the JSON text Unity Catalog sends. */
  static readonly FromJson = S.fromJsonString(RegisteredSchema)
}

/** What Unity Catalog says of a table it holds. */
class RegisteredTable extends S.Opaque<RegisteredTable, { readonly brand: unique symbol }>()(
  S.Struct({
    comment: S.OptionFromOptionalNullOr(S.String),
    properties: S.OptionFromOptionalNullOr(Properties),
    storage_location: S.OptionFromOptionalNullOr(S.String),
    data_source_format: S.OptionFromOptionalNullOr(S.String)
  }).pipe($I.annotate("UnityRegisteredTable", { description: "What Unity Catalog says of a table it holds." }))
) {
  /** The table as the JSON text Unity Catalog sends. */
  static readonly FromJson = S.fromJsonString(RegisteredTable)

  /** Whether the table is registered as the request asks: its comment, format, files and properties. */
  static readonly matches: {
    (wanted: TableRequest): (self: RegisteredTable) => boolean
    (self: RegisteredTable, wanted: TableRequest): boolean
  } = dual(
    2,
    (self: RegisteredTable, wanted: TableRequest): boolean =>
      O.contains(self.comment, wanted.comment) &&
      O.contains(self.data_source_format, wanted.data_source_format) &&
      self.storage_location.pipe(O.map(withoutSlash), O.contains(withoutSlash(wanted.storage_location))) &&
      O.exists(self.properties, (properties) => sameProperties(properties, wanted.properties))
  )
}

/** Unity Catalog's refusal of a call. */
class Refusal extends S.Opaque<Refusal, { readonly brand: unique symbol }>()(
  S.Struct({
    error_code: S.OptionFromOptionalKey(S.String),
    message: S.OptionFromOptionalKey(S.String)
  }).pipe($I.annotate("UnityRefusal", { description: "Unity Catalog's refusal of a call." }))
) {
  /** The refusal as the JSON text Unity Catalog sends. */
  static readonly FromJson = S.fromJsonString(Refusal)
}

/** A call whose answer is `None` where Unity Catalog says, by one of these codes, that what it was asked for is not there. */
const absentWhen =
  (missing: (code: string) => boolean) =>
  <A>(call: Effect.Effect<A, UnityCatalogError>): Effect.Effect<O.Option<A>, UnityCatalogError> =>
    call.pipe(
      Effect.asSome,
      Effect.catchIf(
        (error: UnityCatalogError) => O.exists(error.code, missing),
        () => Effect.succeedNone
      )
    )

/**
 * Register an ontology's lake in Unity Catalog: a schema named after the ontology, and in it the lake's table, with a
 * comment on each column. Each class and property is a property of the table, `term.<name>`, holding its definition
 * as `Ontology.describe` writes it, so whoever finds the table in the catalog reads what its rows mean.
 *
 * Unity Catalog has no glossary: the definitions are kept on the table they describe. Running it again brings the
 * catalog up to date: a term taken out of the ontology is taken off the table. Unity Catalog changes nothing of a
 * table: it is registered again, and its files are not touched.
 *
 * It speaks Unity Catalog's REST API: the open-source server, or a Databricks workspace.
 *
 * **Example:** Register the bank's lake
 * ```typescript
 * yield* OntologyUnityCatalog.publish(
 *   BankOntology,
 *   OntologyUnityCatalog.UnityCatalogTarget.make({
 *     url: "https://unity.internal",
 *     token: Option.some(Redacted.make(token)),
 *     catalog: "unity",
 *     storageLocation: "s3://bank-lake/bank/facts",
 *     description: "What the bank's words mean.",
 *   }),
 * );
 * ```
 *
 * @category constructors
 */
export const publish: {
  (
    target: UnityCatalogTarget
  ): (ontology: Terms) => Effect.Effect<UnityCatalogTable, UnityCatalogError, HttpClient.HttpClient>
  (
    ontology: Terms,
    target: UnityCatalogTarget
  ): Effect.Effect<UnityCatalogTable, UnityCatalogError, HttpClient.HttpClient>
} = dual(
  2,
  Effect.fn("UnityCatalog.publish")(function* (
    ontology: Terms,
    target: UnityCatalogTarget
  ): Effect.fn.Return<UnityCatalogTable, UnityCatalogError, HttpClient.HttpClient> {
    const client = yield* HttpClient.HttpClient
    const { name, namespace, classes, properties } = termOf(ontology)
    const base = `${withoutSlash(target.url)}/api/2.1/unity-catalog`
    const schema = yield* O.match(target.schema, {
      onNone: () =>
        S.decodeEffect(CatalogName)(name).pipe(
          Effect.catch((cause) =>
            Effect.die(
              OntologyDefect.make({
                message: `The ontology ${name} has no name Unity Catalog takes.`,
                cause: O.some(cause)
              })
            )
          )
        ),
      onSome: Effect.succeed
    })

    const call: {
      (what: string): (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<string, UnityCatalogError>
      (request: HttpClientRequest.HttpClientRequest, what: string): Effect.Effect<string, UnityCatalogError>
    } = dual(
      2,
      Effect.fn("UnityCatalog.call")(function* (
        request: HttpClientRequest.HttpClientRequest,
        what: string
      ): Effect.fn.Return<string, UnityCatalogError> {
        const refused = (cause: unknown) =>
          UnityCatalogError.make({ message: `Unity Catalog refused to ${what}.`, cause })
        const response = yield* answerOf({ client, request, token: target.token, refused })
        const text = response.text
        if (response.status >= 200 && response.status < 300) return text
        const refusal = S.decodeOption(Refusal.FromJson)(text)
        const code = refusal.pipe(O.flatMap((answer) => answer.error_code))
        return yield* refusal.pipe(
          O.flatMap((answer) => answer.message),
          O.match({
            onNone: () =>
              UnityCatalogError.make({
                message: `Unity Catalog refused to ${what}: status ${response.status}`,
                code,
                cause: text
              }),
            onSome: (message) =>
              UnityCatalogError.make({ message: `Unity Catalog refused to ${what}: ${message}`, code, cause: text })
          })
        )
      })
    )

    const schemaPath = `${base}/schemas/${target.catalog}.${schema}`
    const found = yield* call(HttpClientRequest.get(schemaPath), `read the schema ${schema}`).pipe(
      absentWhen(S.is(SchemaMissing))
    )
    yield* O.match(found, {
      onNone: () =>
        call(
          HttpClientRequest.post(`${base}/schemas`).pipe(
            HttpClientRequest.bodyJsonUnsafe({
              name: schema,
              catalog_name: target.catalog,
              comment: target.description,
              properties: { ontology: name, "ontology.namespace": namespace }
            })
          ),
          `make the schema ${schema}`
        ),
      onSome: (text) =>
        S.decodeOption(RegisteredSchema.FromJson)(text).pipe(
          O.exists((registered) => O.contains(registered.comment, target.description))
        )
          ? Effect.void
          : call(
              HttpClientRequest.patch(schemaPath).pipe(
                HttpClientRequest.bodyJsonUnsafe({ comment: target.description })
              ),
              `describe the schema ${schema}`
            )
    })

    const wanted = TableRequest.make({
      name: target.table,
      catalog_name: target.catalog,
      schema_name: schema,
      data_source_format: target.format,
      storage_location: target.storageLocation,
      comment: target.description,
      properties: R.fromEntries(
        A.appendAll(
          [
            ["ontology", name],
            ["ontology.namespace", namespace]
          ],
          A.map(A.appendAll(R.values(classes), R.values(properties)), (term): readonly [string, string] => [
            `term.${term.name}`,
            A.join([...A.fromOption(term.annotations.description), describe(term)], "\n\n")
          ])
        )
      ),
      columns
    })
    const fullName = `${target.catalog}.${schema}.${target.table}`
    const tablePath = `${base}/tables/${fullName}`
    const registered = yield* call(HttpClientRequest.get(tablePath), `read the table ${fullName}`).pipe(
      absentWhen(S.is(TableMissing))
    )
    const same = registered.pipe(
      O.flatMap(S.decodeOption(RegisteredTable.FromJson)),
      O.exists(RegisteredTable.matches(wanted))
    )
    if (!same) {
      if (O.isSome(registered)) {
        yield* call(HttpClientRequest.delete(tablePath), `register the table ${fullName} again`).pipe(
          absentWhen(S.is(TableMissing))
        )
      }
      yield* HttpClientRequest.schemaBodyJson(TableRequest)(HttpClientRequest.post(`${base}/tables`), wanted).pipe(
        Effect.mapError((cause) =>
          UnityCatalogError.make({ message: `Unity Catalog could not be sent the table ${fullName}.`, cause })
        ),
        Effect.flatMap(call(`register the table ${fullName}`))
      )
    }
    return UnityCatalogTable.make({ catalog: target.catalog, schema, table: target.table, fullName, changed: !same })
  })
)
