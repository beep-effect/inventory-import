/**
 * What a stage's authentication store hands from D1 to PostgreSQL, and what a readback of either store holds.
 *
 * **Details**
 *
 * The tables are listed in an order their PostgreSQL foreign keys accept, so one transaction can write them in turn.
 * A readback holds, for each table, its row count, its stable identifiers (the row's id and the ids it points at) and
 * two digests: one of those identifiers and one of every shared column's value. It never holds an email, a name, a
 * token, a password hash or a key: the digests are one-way and the identifiers are generated ids.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../../src/internal/identity.ts"

// literal-case: the stored SQL table names, as both stores spell them
const tableNames = [
  "user",
  "organization",
  "member",
  "account",
  "session",
  "verification",
  "invitation",
  "team",
  "teamMember",
  "organizationRole",
  "apikey",
  "jwks",
  "oauthClient",
  "oauthResource",
  "oauthClientResource",
  "oauthRefreshToken",
  "oauthAccessToken",
  "oauthConsent",
  "oauthClientAssertion",
  "deviceCode",
  "subscription",
  "rateLimit",
  "operatorActivity"
] as const

type TableName = (typeof tableNames)[number]

/**
 * The columns that identify a row and the rows it points at: never a value a person typed, a token or a key. The
 * readback prints these and compares them across the two stores.
 */
const identity: R.ReadonlyRecord<TableName, ReadonlyArray<string>> = {
  user: ["id"],
  organization: ["id"],
  member: ["id", "organizationId", "userId"],
  account: ["id", "userId", "providerId"],
  session: ["id", "userId", "activeOrganizationId"],
  verification: ["id"],
  invitation: ["id", "organizationId", "inviterId"],
  team: ["id", "organizationId"],
  teamMember: ["id", "teamId", "userId"],
  organizationRole: ["id", "organizationId"],
  apikey: ["id", "referenceId", "configId"],
  jwks: ["id"],
  oauthClient: ["id", "clientId", "userId", "referenceId"],
  oauthResource: ["id", "identifier"],
  oauthClientResource: ["id", "clientId", "resourceId"],
  oauthRefreshToken: ["id", "clientId", "sessionId", "userId"],
  oauthAccessToken: ["id", "clientId", "sessionId", "userId", "refreshId"],
  oauthConsent: ["id", "clientId", "userId"],
  oauthClientAssertion: ["id"],
  deviceCode: ["id", "userId", "clientId"],
  subscription: ["id", "referenceId"],
  rateLimit: ["id"],
  operatorActivity: ["id", "operatorId", "memberId"]
}

/**
 * D1 columns kept out of copy and readback on purpose, with the reason — even when PostgreSQL declares a nullable
 * column for schema parity. Any other D1 column without a PostgreSQL one refuses the copy, so no stored value is
 * dropped without a word.
 */
const keptInD1: Partial<R.ReadonlyRecord<TableName, R.ReadonlyRecord<string, string>>> = R.singleton("member", {
  removedAt: "membership reads stay on D1, the roster's one authority"
})

/**
 * Tables whose values change on every request while a stage serves traffic. Their identifiers and counts are compared;
 * their values are not.
 */
const transient: ReadonlyArray<TableName> = ["rateLimit"]

/**
 * A Better Auth table that both authentication stores hold
 *
 * **Details**
 *
 * The Better Auth tables both stores hold, parents before the tables that point at them.
 *
 * @see {@link AuthStoreTable.Encoded} for the table names shared by the two authentication stores
 * @category models
 */
export const AuthStoreTable = LiteralKit(tableNames).pipe(
  $I.annotate("AuthStoreTable", { description: "A Better Auth table that both authentication stores hold" }),
  withStatics((schema) => ({
    /** Every table, in the order a copy writes them. */
    inCopyOrder: schema.literals,
    /** Each table's identifying columns. */
    identity,
    /** Each table's D1 columns kept out of PostgreSQL on purpose, with the reason. */
    keptInD1,
    /** The tables whose values are not compared. */
    transient
  }))
)

export type AuthStoreTable = typeof AuthStoreTable.Type

export declare namespace AuthStoreTable {
  /**
   * A table name as stored.
   *
   * @see {@link AuthStoreTable} for the schema that checks the table names shared by the two authentication stores
   * @category models
   */
  export type Encoded = AuthStoreTable
}

/**
 * The PostgreSQL type of one authentication column
 *
 * **Details**
 *
 * A PostgreSQL column's kind, as `information_schema.columns.udt_name` spells it: the kinds the auth tables use.
 *
 * @see {@link PostgresKind.Encoded} for the six PostgreSQL column type names used for authentication
 * @category models
 */
// literal-case: PostgreSQL's own type names
export const PostgresKind = LiteralKit(["text", "bool", "int4", "int8", "jsonb", "timestamp"]).pipe(
  $I.annotate("PostgresKind", { description: "The PostgreSQL type of one authentication column" })
)

export type PostgresKind = typeof PostgresKind.Type

export declare namespace PostgresKind {
  /**
   * The type name as PostgreSQL reports it.
   *
   * @see {@link PostgresKind} for the schema that checks the six PostgreSQL column type names used for authentication
   * @category models
   */
  export type Encoded = PostgresKind
}

/**
 * One column of a PostgreSQL authentication table
 *
 * @see {@link PostgresColumn.Encoded} for the `name`, `kind` and `required` fields
 * @category models
 */
export class PostgresColumn extends S.Opaque<PostgresColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isPattern(/^[A-Za-z_][A-Za-z0-9_]*$/)).pipe(
      S.annotateKey({ description: "The column's name, a plain identifier, so it can be quoted into SQL" })
    ),
    kind: PostgresKind.pipe(S.annotateKey({ description: "The column's PostgreSQL type" })),
    required: S.Boolean.pipe(S.annotateKey({ description: "Whether a row must give it: not null and no default" }))
  }).pipe($I.annotate("PostgresColumn", { description: "One column of a PostgreSQL authentication table" }))
) {}

export declare namespace PostgresColumn {
  /**
   * The column as read from PostgreSQL's catalogue.
   *
   * @see {@link PostgresColumn} for the schema that checks the `name`, `kind` and `required` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly kind: PostgresKind.Encoded
    readonly required: boolean
  }
}

/**
 * What one store holds of one authentication table
 *
 * **Details**
 *
 * For each {@link AuthStoreTable}, the readback contains only counts, digests and identifiers.
 *
 * @see {@link TableReadback.Encoded} for fields such as `table` and `count`
 * @category models
 */
export class TableReadback extends S.Opaque<TableReadback, { readonly brand: unique symbol }>()(
  S.Struct({
    table: AuthStoreTable.pipe(S.annotateKey({ description: "The table read" })),
    count: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description: "How many rows it holds" })),
    identities: S.NonEmptyString.pipe(
      S.annotateKey({ description: "SHA-256 of the sorted identifiers of every row, in hexadecimal" })
    ),
    content: S.NonEmptyString.pipe(
      S.annotateKey({ description: "SHA-256 of every shared column's normalised value, rows sorted, in hexadecimal" })
    ),
    ids: S.Array(S.String.annotateKey({ description: "One row's identifiers, space separated" })).pipe(
      S.annotateKey({ description: "Every row's identifiers, sorted" })
    )
  }).pipe($I.annotate("TableReadback", { description: "What one store holds of one authentication table" }))
) {}

export declare namespace TableReadback {
  /**
   * The readback of one table.
   *
   * @see {@link TableReadback} for the schema that checks fields such as `table` and `count`
   * @category models
   */
  export interface Encoded {
    readonly table: AuthStoreTable.Encoded
    readonly count: number
    readonly identities: string
    readonly content: string
    readonly ids: ReadonlyArray<string>
  }
}
