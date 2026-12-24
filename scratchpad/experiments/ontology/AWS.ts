/**
 * An ontology on AWS: its lake's rows are written straight into an Iceberg table of an S3 table bucket, Athena or
 * Redshift answers what the lake holds, Neptune keeps its facts as a property graph, and its definitions are
 * published to the Glue Data Catalog's and DataZone's business glossaries. What a reader must not break: the lake's
 * table has one column per field of `Lake.Row`, and the IAM statements Athena is bound with name exactly the table
 * bucket, the namespace link and the views' database.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import * as AWSBindings from "@alchemy.run/aws/AWSBindings"
import { AthenaQueryFailed, Query } from "@alchemy.run/aws/Athena/Query"
import type { WorkGroup } from "@alchemy.run/aws/Athena/WorkGroup"
import { WorkGroup as AthenaWorkGroup } from "@alchemy.run/aws/Athena/WorkGroup"
import { Glossary as ZoneGlossary } from "@alchemy.run/aws/DataZone/Glossary"
import { GlossaryTerm as ZoneGlossaryTerm } from "@alchemy.run/aws/DataZone/GlossaryTerm"
import type { Database } from "@alchemy.run/aws/Glue/Database"
import { Database as GlueDatabase } from "@alchemy.run/aws/Glue/Database"
import { Glossary as GlueGlossary } from "@alchemy.run/aws/Glue/Glossary"
import { GlossaryTerm } from "@alchemy.run/aws/Glue/GlossaryTerm"
import type { DBCluster } from "@alchemy.run/aws/Neptune/DBCluster"
import type { ExecuteOpenCypherQueryOptions } from "@alchemy.run/aws/Neptune/ExecuteOpenCypherQuery"
import { ExecuteOpenCypherQuery } from "@alchemy.run/aws/Neptune/ExecuteOpenCypherQuery"
import { ExecuteQuery } from "@alchemy.run/aws/NeptuneGraph/ExecuteQuery"
import type { Graph } from "@alchemy.run/aws/NeptuneGraph/Graph"
import type { Providers } from "@alchemy.run/aws/Providers"
import type { Cluster } from "@alchemy.run/aws/Redshift/Cluster"
import type { StatementsOptions } from "@alchemy.run/aws/RedshiftData/Statements"
import { Statements } from "@alchemy.run/aws/RedshiftData/Statements"
import type { Workgroup } from "@alchemy.run/aws/RedshiftServerless/Workgroup"
import type { Bucket } from "@alchemy.run/aws/S3/Bucket"
import { Bucket as S3Bucket } from "@alchemy.run/aws/S3/Bucket"
import { CatalogIntegration } from "@alchemy.run/aws/S3Tables/CatalogIntegration"
import { Namespace } from "@alchemy.run/aws/S3Tables/Namespace"
import { PutRows } from "@alchemy.run/aws/S3Tables/PutRows"
import type { IcebergSchemaField, Table } from "@alchemy.run/aws/S3Tables/Table"
import { Table as S3Table } from "@alchemy.run/aws/S3Tables/Table"
import { TableBucket } from "@alchemy.run/aws/S3Tables/TableBucket"
import type { Input } from "alchemy/Input"
import * as Output from "alchemy/Output"
import type { Provider } from "alchemy/Provider"

import { getSomesStruct } from "@beep/utils/Option"

import type { NamedClass, NamedProperty } from "./Expression.ts"
import { termOf } from "./Expression.ts"
import * as Lake from "./Lake.ts"
import { describe } from "./Manchester.ts"
import * as PropertyGraph from "./PropertyGraph.ts"
import { StoreError } from "./Store.ts"
import type { Terms } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"
import { JsonText, glossaryDescription, namespaceOf } from "./internal/text.ts"

/** What Neptune answers an openCypher query with: its rows, none when it leaves them out. */
class NeptuneResults extends S.Opaque<NeptuneResults, { readonly brand: unique symbol }>()(
  S.Struct({
    results: S.Array(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({ description: "The query's rows, each by column name" }),
      S.withDecodingDefaultKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("NeptuneResults", { description: "What Neptune answers an openCypher query with." }))
) {}

/** A Neptune openCypher result document, as the JSON text its endpoint answers with. */
const NeptuneResultsText = S.fromJsonString(NeptuneResults).pipe(
  $I.annotate("NeptuneResultsText", { description: "A Neptune openCypher result document, as JSON text." })
)

/** The words a refusal adds after "refused": the service's reason in brackets, when it gave one. */
const detail = (reason: O.Option<string>): string =>
  reason.pipe(O.filter(Str.isNonEmpty), O.match({ onNone: () => "", onSome: (said) => ` (${said})` }))

/**
 * A `PropertyGraph.Database` on a Neptune Analytics graph: the store's openCypher runs through the graph's
 * `ExecuteQuery`.
 *
 * **Example:** Keep the bank's facts in Neptune
 * ```typescript
 * const graph = yield* AWS.NeptuneGraph.Graph("Bank", { provisionedMemory: 16 });
 *
 * export const BankStore = PropertyGraph.Store(BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Neptune(graph)),
 *   Layer.provide(AWS.NeptuneGraph.ExecuteQueryHttp),
 * );
 * ```
 *
 * @category layers
 */
export const Neptune = <E = never, R = never>(
  graph: Graph | Effect.Effect<Graph, E, R>
): Layer.Layer<PropertyGraph.Database, E, ExecuteQuery | R> =>
  Layer.effect(
    PropertyGraph.Database,
    Effect.gen(function* () {
      const executeQuery = yield* ExecuteQuery(Effect.isEffect(graph) ? yield* graph : graph)
      const query: PropertyGraph.DatabaseShape["query"] = Effect.fn("query")(function ({ statement, parameters }) {
        return executeQuery({
          queryString: statement,
          language: "OPEN_CYPHER",
          ...(R.isEmptyReadonlyRecord(parameters) ? {} : { parameters })
        }).pipe(
          Effect.flatMap((response) => response.payload.pipe(Stream.decodeText, Stream.mkString)),
          Effect.mapError((cause) => StoreError.make({ message: `Neptune refused: ${statement}`, cause })),
          Effect.flatMap((text) =>
            S.decodeEffect(NeptuneResultsText)(text).pipe(
              Effect.mapBoth({
                onSuccess: ({ results }) => results,
                onFailure: (cause) =>
                  StoreError.make({ message: `Neptune answered ${statement} with what is not JSON.`, cause })
              })
            )
          )
        )
      })
      return PropertyGraph.Database.of({ query })
    })
  )

/**
 * A `PropertyGraph.Database` on a Neptune database cluster: the store's openCypher runs over the cluster's HTTPS
 * endpoint, which is reached only from inside the cluster's VPC, so the options name the subnets and security groups
 * the host Function joins.
 *
 * **Example:** Keep the bank's facts in a Neptune cluster
 * ```typescript
 * const cluster = yield* AWS.Neptune.DBCluster("Bank", {
 *   dbSubnetGroupName: subnets.dbSubnetGroupName,
 *   vpcSecurityGroupIds,
 *   enableIAMDatabaseAuthentication: true,
 *   serverlessV2ScalingConfiguration: { minCapacity: 1, maxCapacity: 2.5 },
 * });
 * yield* AWS.Neptune.DBInstance("BankWriter", {
 *   dbClusterIdentifier: cluster.dbClusterIdentifier,
 *   dbInstanceClass: "db.serverless",
 * });
 *
 * export const BankStore = PropertyGraph.Store(BankOntology).pipe(
 *   Layer.provide(OntologyAWS.NeptuneCluster(cluster, { subnetIds, securityGroupIds })),
 *   Layer.provide(AWS.Neptune.ExecuteOpenCypherQueryHttp),
 * );
 * ```
 *
 * @category layers
 */
export const NeptuneCluster: {
  (
    options: ExecuteOpenCypherQueryOptions
  ): <E = never, R = never>(
    cluster: DBCluster | Effect.Effect<DBCluster, E, R>
  ) => Layer.Layer<PropertyGraph.Database, E, ExecuteOpenCypherQuery | R>
  <E = never, R = never>(
    cluster: DBCluster | Effect.Effect<DBCluster, E, R>,
    options: ExecuteOpenCypherQueryOptions
  ): Layer.Layer<PropertyGraph.Database, E, ExecuteOpenCypherQuery | R>
} = dual(
  2,
  <E = never, R = never>(
    cluster: DBCluster | Effect.Effect<DBCluster, E, R>,
    options: ExecuteOpenCypherQueryOptions
  ): Layer.Layer<PropertyGraph.Database, E, ExecuteOpenCypherQuery | R> =>
    Layer.effect(
      PropertyGraph.Database,
      Effect.gen(function* () {
        const execute = yield* ExecuteOpenCypherQuery(Effect.isEffect(cluster) ? yield* cluster : cluster, options)
        const query: PropertyGraph.DatabaseShape["query"] = Effect.fn("query")(function ({ statement, parameters }) {
          return execute({
            openCypherQuery: statement,
            ...(R.isEmptyReadonlyRecord(parameters) ? {} : { parameters })
          }).pipe(
            Effect.flatMap(S.decodeUnknownEffect(NeptuneResults)),
            Effect.mapBoth({
              onFailure: (cause) => StoreError.make({ message: `Neptune refused: ${statement}`, cause }),
              onSuccess: ({ results }) => results
            })
          )
        })
        return PropertyGraph.Database.of({ query })
      })
    )
)

/**
 * The columns of a lake's table, as an S3 table's schema: one per field of `Lake.Row`.
 *
 * **Example:** The table of statements
 * ```typescript
 * export const Facts = AWS.S3Tables.Table("Facts", {
 *   tableBucket: bucket.tableBucketArn,
 *   namespace: "bank",
 *   name: "facts",
 *   schema: { fields: OntologyAWS.columns },
 * });
 * ```
 *
 * @category constants
 */
export const columns: Array<IcebergSchemaField> = [
  { name: "term", type: "string", required: true },
  { name: "subject", type: "string", required: true },
  { name: "op", type: "string", required: true },
  { name: "text", type: "string" },
  { name: "integer", type: "long" },
  { name: "decimal", type: "double" },
  { name: "boolean", type: "boolean" },
  { name: "seq", type: "long", required: true },
  { name: "at", type: "long", required: true }
]

/**
 * A `Lake.Writer` that puts the lake's rows into an S3 table, one row to a line of JSON. S3 Tables checks each row
 * against the table's columns and commits them as Iceberg data, usually within a minute.
 *
 * A projection delivers a row at least once, and the lake's views read a row written twice as one.
 *
 * **Example:** The Layer that writes an account's statements
 * ```typescript
 * export const AccountHistoryLive = Lake.toLayer(AccountHistory, BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Writer(Facts)),
 *   Layer.provide(AWS.S3Tables.PutRowsHttp),
 * );
 * ```
 *
 * @category layers
 */
export const Writer = <E = never, R = never>(
  table: Table | Effect.Effect<Table, E, R>
): Layer.Layer<Lake.Writer, E, PutRows | R> =>
  Layer.effect(
    Lake.Writer,
    Effect.gen(function* () {
      const putRows = yield* PutRows(Effect.isEffect(table) ? yield* table : table)
      const encoder = new TextEncoder()
      const write: Lake.WriterShape["write"] = Effect.fn("Lake.Writer.write")(function (rows) {
        return Effect.forEach(rows, (row) => S.encodeUnknownEffect(JsonText)(row), { concurrency: 1 }).pipe(
          Effect.flatMap((lines) => putRows({ payloadFormat: "JSON", payload: encoder.encode(A.join(lines, "\n")) })),
          Effect.asVoid,
          Effect.mapError((cause) => Lake.WriteError.make({ message: `S3 Tables refused the rows.`, cause }))
        )
      })
      return Lake.Writer.of({ write })
    })
  )

/**
 * How an ontology is published to a business glossary.
 *
 * **Details**
 *
 * A setting left out is the resource's own default.
 *
 * @see {@link GlossaryOptions.Encoded} for the `description` field
 * @category models
 */
export class GlossaryOptions extends S.Opaque<GlossaryOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    description: glossaryDescription()
  }).pipe($I.annotate("AwsGlossaryOptions", { description: "How an ontology is published to a business glossary." }))
) {}

export declare namespace GlossaryOptions {
  /**
   * A glossary's options as they are encoded.
   *
   * @see {@link GlossaryOptions} for the schema that checks the `description` field
   * @category models
   */
  export interface Encoded {
    readonly description?: string
  }
}

/** Each class and property of an ontology published as a term, one after another. */
const eachTerm = <E, R>(input: {
  readonly ontology: Terms
  readonly publish: (term: NamedClass | NamedProperty) => Effect.Effect<unknown, E, R>
}): Effect.Effect<void, E, R> => {
  const { classes, properties } = termOf(input.ontology)
  return Effect.forEach(A.appendAll(R.values(classes), R.values(properties)), input.publish, {
    discard: true,
    concurrency: 1
  })
}

/**
 * What a catalog's glossary term says of an ontology's term: its name, its own `description` as the short
 * description, and its definition as `Ontology.describe` writes it as the long one. Glue and DataZone keep 1,024
 * characters of a short description and 4,096 of a long one.
 */
const entryOf = <Text>({
  term,
  encode
}: {
  readonly term: NamedClass | NamedProperty
  readonly encode: (text: string) => Text
}) => ({
  name: encode(term.name),
  longDescription: term.pipe(describe, Str.slice(0, 4096), encode),
  ...getSomesStruct({ shortDescription: term.annotations.description.pipe(O.map(Str.slice(0, 1024)), O.map(encode)) })
})

/**
 * An ontology as a business glossary of the Glue Data Catalog: one glossary named after the ontology, and a term for
 * each of its classes and properties, so whoever searches the catalog reads what the code means.
 *
 * Declare it in a stack. A term added to the ontology is a term added on the next deploy, and one taken out is
 * deleted.
 *
 * **Example:** Publish the bank's definitions
 * ```typescript
 * const glossary = yield* OntologyAWS.Glossary(
 *   BankOntology,
 *   OntologyAWS.GlossaryOptions.make({ description: O.some("What the bank's words mean.") }),
 * );
 * ```
 *
 * @category constructors
 */
export const Glossary: {
  (options: GlossaryOptions): (ontology: Terms) => Effect.Effect<GlueGlossary, never, Providers>
  (ontology: Terms, options: GlossaryOptions): Effect.Effect<GlueGlossary, never, Providers>
} = dual(
  2,
  Effect.fn("OntologyAWS.Glossary")(function* (
    ontology: Terms,
    options: GlossaryOptions
  ): Effect.fn.Return<GlueGlossary, never, Providers> {
    const { name } = termOf(ontology)
    const glossary = yield* GlueGlossary(`${name}Glossary`, {
      name,
      ...getSomesStruct({ description: options.description })
    })
    yield* eachTerm({
      ontology,
      publish: (term) =>
        GlossaryTerm(`${name}-${term.name}`, {
          glossary: glossary.glossaryId,
          ...entryOf({ term, encode: identity<string> })
        })
    })
    return glossary
  })
)

/**
 * The DataZone domain and project a glossary is published in.
 *
 * @category models
 */
export interface DataZoneProject {
  /** The domain the glossary is in. */
  readonly domainId: Input<string>
  /** The project of the domain that owns the glossary. */
  readonly projectId: Input<string>
}

/**
 * Publish an ontology to an Amazon DataZone business glossary, where a domain's people search for data: a glossary
 * named after the ontology in a project of the domain, and in it a term for each class and property, written as
 * `Glossary` writes them.
 *
 * Declare it in a stack. A term added to the ontology is added to the glossary on the next deploy, and one taken out
 * is deleted.
 *
 * **Example:** Publish the bank's definitions to a domain
 * ```typescript
 * const domain = yield* AWS.DataZone.Domain("Governance", {});
 * const project = yield* AWS.DataZone.Project("Bank", { domainId: domain.domainId });
 *
 * const glossary = yield* OntologyAWS.DataZoneGlossary(
 *   BankOntology,
 *   { domainId: domain.domainId, projectId: project.projectId },
 *   OntologyAWS.GlossaryOptions.make({ description: O.some("What the bank's words mean.") }),
 * );
 * ```
 *
 * @category constructors
 */
export const DataZoneGlossary: {
  (
    project: DataZoneProject,
    options: GlossaryOptions
  ): (ontology: Terms) => Effect.Effect<ZoneGlossary, never, Provider<ZoneGlossary> | Provider<ZoneGlossaryTerm>>
  (
    ontology: Terms,
    project: DataZoneProject,
    options: GlossaryOptions
  ): Effect.Effect<ZoneGlossary, never, Provider<ZoneGlossary> | Provider<ZoneGlossaryTerm>>
} = dual(
  3,
  Effect.fn("OntologyAWS.DataZoneGlossary")(function* (
    ontology: Terms,
    project: DataZoneProject,
    options: GlossaryOptions
  ): Effect.fn.Return<ZoneGlossary, never, Provider<ZoneGlossary> | Provider<ZoneGlossaryTerm>> {
    const { name } = termOf(ontology)
    const glossary = yield* ZoneGlossary(`${name}DataZoneGlossary`, {
      domainId: project.domainId,
      projectId: project.projectId,
      name: Redacted.make(name),
      ...getSomesStruct({ description: O.map(options.description, Redacted.make<string>) })
    })
    yield* eachTerm({
      ontology,
      publish: (term) =>
        ZoneGlossaryTerm(`${name}-DataZone-${term.name}`, {
          domainId: project.domainId,
          glossaryId: glossary.glossaryId,
          ...entryOf({ term, encode: Redacted.make<string> })
        })
    })
    return glossary
  })
)

/**
 * The resources of an ontology's lake on AWS.
 *
 * @category models
 */
export interface DataLake {
  /** The S3 table bucket the lake's table is in. */
  readonly bucket: TableBucket
  /** The table bucket's namespace named after the ontology. */
  readonly namespace: Namespace
  /** The S3 table the lake's rows are in. */
  readonly table: Table
  /** A resource link to the table's namespace: the name Athena reads and writes the table by. */
  readonly link: Database
  /** The Glue database the lake's views are made in. */
  readonly views: Database
  /** The Bucket the workgroup writes results to. */
  readonly results: Bucket
  /** The workgroup the queries run in. */
  readonly workGroup: WorkGroup
}

/**
 * An ontology's data lake on AWS, declared whole: an S3 table bucket with the table the lake's rows are written to,
 * the account's catalog integration and the Glue databases Athena reads it through, and an Athena workgroup with the
 * Bucket its results go to.
 *
 * The table's columns are the lake's own, so there is nothing to choose: the namespace is named after the ontology,
 * in lowercase since Athena sees only lowercase names through the catalog, and the table is `facts`. Athena makes no
 * view over the table buckets' catalog, so a Glue resource link names the namespace in the default one; the link's
 * catalog is `<account>:s3tablescatalog/<bucket>`, read from the bucket's ARN.
 *
 * Declare it in a stack, or in the Function that writes or reads the lake.
 *
 * **Example:** The bank's lake
 * ```typescript
 * const lake = yield* OntologyAWS.DataLake(BankOntology);
 *
 * // rows in
 * export const AccountHistoryLive = Lake.toLayer(AccountHistory, BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Writer(lake.table)),
 *   Layer.provide(AWS.S3Tables.PutRowsHttp),
 * );
 *
 * // answers out
 * export const BankLake = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Athena(lake)),
 *   Layer.provide(AWS.Athena.QueryHttp),
 * );
 * ```
 *
 * @category constructors
 */
export const DataLake = Effect.fn("OntologyAWS.DataLake")(function* (
  ontology: Terms
): Effect.fn.Return<DataLake, never, Providers> {
  const { name } = termOf(ontology)
  const namespaceName = yield* namespaceOf(name)
  yield* CatalogIntegration(`${name}Catalog`)
  const bucket = yield* TableBucket(`${name}Lake`, {})
  const namespace = yield* Namespace(`${name}Namespace`, {
    tableBucket: bucket.tableBucketArn,
    namespace: namespaceName
  })
  const table = yield* S3Table(`${name}Facts`, {
    tableBucket: bucket.tableBucketArn,
    namespace: namespace.namespace,
    name: "facts",
    schema: { fields: columns }
  })
  const link = yield* GlueDatabase(`${name}Link`, {
    targetDatabase: {
      catalogId: bucket.tableBucketArn.pipe(
        Output.map((arn) => `${Str.split(":")(arn)[4]}:s3tablescatalog/${Str.split("/")(arn)[1]}`)
      ),
      databaseName: namespace.namespace
    }
  })
  const views = yield* GlueDatabase(`${name}Views`, {})
  const results = yield* S3Bucket(`${name}Results`, { forceDestroy: true })
  const workGroup = yield* AthenaWorkGroup(`${name}Queries`, {
    outputLocation: Output.interpolate`s3://${results.bucketName}/`,
    enforceWorkGroupConfiguration: true
  })
  return { bucket, namespace, table, link, views, results, workGroup }
})

/**
 * A `Lake.Engine` on Athena: the lake's views are views of a Glue database, and each read of the store is a query
 * Athena runs in the lake's workgroup. A SELECT's first row repeats its column names, and is dropped.
 *
 * Building it binds the host to three IAM statements: Athena reads and writes the table as whoever asks, so the host
 * may read and write the table bucket's data; the catalog names the table's bucket, namespace and table, so the host
 * may read them there and through the link; and the lake's views are tables of the views' database, so the host may
 * make, change and drop them.
 *
 * Athena has no recursion, so an ontology with a transitive property is refused when its store is built.
 *
 * **Example:** Ask Athena what the lake holds
 * ```typescript
 * const lake = yield* OntologyAWS.DataLake(BankOntology);
 *
 * export const BankLake = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Athena(lake)),
 *   Layer.provide(AWS.Athena.QueryHttp),
 * );
 * ```
 *
 * @category layers
 */
export const Athena = (
  lake: Pick<DataLake, "workGroup" | "results" | "table" | "link" | "views">
): Layer.Layer<Lake.Engine, never, Query> =>
  Layer.effect(
    Lake.Engine,
    Effect.gen(function* () {
      const { table, link, views } = lake
      const runQuery = yield* Query(lake.workGroup, lake.results)
      const database = yield* views.databaseName
      const linkName = yield* link.databaseName
      const tableName = yield* table.name
      if (P.isUndefined(globalThis.__ALCHEMY_RUNTIME__)) {
        const bind = yield* AWSBindings.Bind
        const glue = views.databaseArn.pipe(Output.map((arn) => A.headNonEmpty(Str.split(":database/")(arn))))
        yield* bind`Ontology.Athena(${table}, ${link}, ${views})`({
          policyStatements: [
            {
              Effect: "Allow",
              Action: [
                "s3tables:GetTableBucket",
                "s3tables:GetNamespace",
                "s3tables:GetTable",
                "s3tables:GetTableData",
                "s3tables:GetTableMetadataLocation",
                "s3tables:PutTableData",
                "s3tables:UpdateTableMetadataLocation"
              ],
              Resource: [table.tableBucketArn, Output.interpolate`${table.tableBucketArn}/*`]
            },
            {
              Effect: "Allow",
              Action: ["glue:GetCatalog", "glue:GetDatabase", "glue:GetTable", "glue:UpdateTable"],
              Resource: [
                link.databaseArn,
                Output.interpolate`${glue}:table/${link.databaseName}/*`,
                Output.interpolate`${glue}:catalog/s3tablescatalog`,
                Output.interpolate`${glue}:catalog/s3tablescatalog/*`,
                Output.interpolate`${glue}:database/s3tablescatalog/*`,
                Output.interpolate`${glue}:table/s3tablescatalog/*`
              ]
            },
            {
              Effect: "Allow",
              Action: ["glue:CreateTable", "glue:UpdateTable", "glue:DeleteTable"],
              Resource: [
                Output.interpolate`${glue}:catalog`,
                views.databaseArn,
                Output.interpolate`${glue}:table/${views.databaseName}/*`
              ]
            }
          ]
        })
      }
      const dialect: Lake.EngineShape["dialect"] = "trino"
      const tableAt: Lake.EngineShape["table"] = Effect.all([linkName, tableName], { concurrency: 1 }).pipe(
        Effect.map(([schema, name]) => `"${schema}"."${name}"`)
      )
      const query: Lake.EngineShape["query"] = Effect.fn(function* (
        sql: string
      ): Effect.fn.Return<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError> {
        const refused = (cause: unknown) =>
          StoreError.make({
            message: `Athena refused${detail(cause instanceof AthenaQueryFailed ? O.fromUndefinedOr(cause.reason) : O.none())}: ${sql}`,
            cause
          })
        const result = yield* runQuery({
          QueryString: sql,
          QueryExecutionContext: { Database: yield* database }
        }).pipe(Effect.mapError(refused))
        // Athena’s provider already removed the SELECT header. A data row may itself match the column names.
        return yield* result.rows.pipe(
          Stream.map((row) => R.fromEntries(A.zip(result.columns, row))),
          Stream.runCollect,
          Effect.mapError(refused)
        )
      })
      return Lake.Engine.of({ dialect, table: tableAt, query })
    })
  )

/** What one field of a Redshift record holds: its one value, or `null` for a NULL or a value of no other kind. */
const cellOf = Match.type<unknown>().pipe(
  Match.when({ booleanValue: P.isBoolean }, (field) => field.booleanValue),
  Match.when({ longValue: P.isNumber }, (field) => field.longValue),
  Match.when({ doubleValue: P.isNumber }, (field) => field.doubleValue),
  Match.when({ stringValue: P.isString }, (field) => field.stringValue),
  Match.orElse(() => null)
)

/** A page of a Redshift result: its columns, its records, and what names the page after it. */
class ResultPage extends S.Opaque<ResultPage, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: S.Array(
      S.Struct({
        name: S.String.pipe(
          S.annotateKey({ description: "The column's name, empty when Redshift gives none" }),
          S.withDecodingDefaultKey(Effect.succeed(""))
        )
      })
    ).pipe(
      S.annotateKey({ description: "The page's columns, in the order of each record's fields" }),
      S.withDecodingDefaultKey(Effect.succeed([]))
    ),
    records: S.Unknown.pipe(
      S.Array,
      S.Array,
      S.annotateKey({ description: "The page's records, each its fields in the columns' order" })
    ),
    next: S.String.pipe(
      S.annotateKey({ description: "What names the page after this one, when there is one" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    S.encodeKeys({ columns: "ColumnMetadata", records: "Records", next: "NextToken" }),
    $I.annotate("RedshiftResultPage", { description: "A page of a Redshift result." })
  )
) {
  /** The page's records, each by its columns' names, and the page after it, as `Stream.paginate` steps. */
  static readonly step = (
    page: ResultPage
  ): readonly [ReadonlyArray<R.ReadonlyRecord<string, unknown>>, O.Option<O.Option<string>>] => {
    const names = A.map(page.columns, (column) => column.name)
    return [
      A.map(page.records, (record) => R.fromEntries(A.zip(names, A.map(record, cellOf)))),
      O.map(page.next, O.some)
    ]
  }
}

/**
 * A `Lake.Engine` on Redshift, over the Redshift Data API, for a Serverless workgroup or a provisioned cluster: every
 * statement is a row of one table, and the tables and class views are views Redshift answers over it. The options
 * name the database the table and views are in: `dev`, or the cluster's own database, when they name none. A
 * statement is asked after every 300 milliseconds, at most 400 times, until it settles.
 *
 * Redshift takes a recursive query only at the top of a statement, so an ontology with a transitive property is
 * refused when its store is built. Redshift also refuses a subquery that reads its outer row through a union, which is
 * what a restriction over a property derived from a chain compiles to: that read fails with Redshift's own error.
 *
 * **Example:** Keep the bank's facts in Redshift
 * ```typescript
 * const namespace = yield* AWS.RedshiftServerless.Namespace("BankNamespace", {
 *   dbName: "dev",
 *   manageAdminPassword: true,
 * });
 * const workgroup = yield* AWS.RedshiftServerless.Workgroup("BankWorkgroup", {
 *   namespaceName: namespace.namespaceName,
 *   baseCapacity: 8,
 * });
 *
 * export const BankStore = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Redshift(workgroup, {})),
 *   Layer.provide(AWS.RedshiftData.StatementsHttp),
 * );
 * ```
 *
 * **Example:** Keep them in a provisioned cluster
 * ```typescript
 * const cluster = yield* AWS.Redshift.Cluster("BankCluster", { manageMasterPassword: true });
 *
 * export const BankStore = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Redshift(cluster, {})),
 *   Layer.provide(AWS.RedshiftData.StatementsHttp),
 * );
 * ```
 *
 * @category layers
 */
export const Redshift: {
  (options: StatementsOptions): (workgroup: Workgroup | Cluster) => Layer.Layer<Lake.Engine, never, Statements>
  (workgroup: Workgroup | Cluster, options: StatementsOptions): Layer.Layer<Lake.Engine, never, Statements>
} = dual(2, (workgroup: Workgroup | Cluster, options: StatementsOptions): Layer.Layer<Lake.Engine, never, Statements> =>
  Layer.effect(
    Lake.Engine,
    Effect.gen(function* () {
      const statements = yield* Statements(workgroup, options)
      const dialect: Lake.EngineShape["dialect"] = "redshift"
      const query: Lake.EngineShape["query"] = Effect.fn(function* (
        sql: string
      ): Effect.fn.Return<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError> {
        const refused = (cause: unknown) => StoreError.make({ message: `Redshift refused: ${sql}`, cause })
        const id = yield* statements.execute({ Sql: sql }).pipe(
          Effect.flatMap(({ Id }) => Effect.fromNullishOr(Id)),
          Effect.mapError(refused)
        )
        const done = yield* statements.describe(id).pipe(
          Effect.mapError(refused),
          Effect.repeat({
            schedule: Schedule.spaced("300 millis"),
            until: (described) =>
              described.Status === "FINISHED" || described.Status === "FAILED" || described.Status === "ABORTED",
            times: 400
          })
        )
        if (done.Status !== "FINISHED") {
          return yield* StoreError.make({
            message: `Redshift refused${detail(O.fromUndefinedOr(done.Error).pipe(O.orElse(() => O.fromUndefinedOr(done.Status))))}: ${sql}`,
            cause: done
          })
        }
        if (done.HasResultSet !== true) return []
        return yield* Stream.paginate(O.none<string>(), (token) =>
          O.match(token, {
            onNone: () => statements.getResult(id),
            onSome: (next) => statements.getResult(id, next)
          }).pipe(
            Effect.flatMap(S.decodeUnknownEffect(ResultPage)),
            Effect.mapBoth({ onSuccess: ResultPage.step, onFailure: refused })
          )
        ).pipe(Stream.runCollect)
      })
      return Lake.Engine.of({ dialect, query })
    })
  )
)
