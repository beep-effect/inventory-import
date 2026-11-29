/** The shipped primitive schemas and the field names that suggest richer schemas. @packageDocumentation */

import { SchemaIdiomTell, SchemaPrimitiveHead } from "./SchemaIdiomHints.schema.ts"

/**
 * The shipped schemas whose decoded value is a primitive `string`, `number`
 * or `Date`: a field whose schema starts from one of them "decodes to a
 * primitive".
 *
 * @category configuration
 */
export const SCHEMA_PRIMITIVE_HEADS: ReadonlyArray<SchemaPrimitiveHead> = [
  SchemaPrimitiveHead.make({ name: "String", decodes: "string", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "NonEmptyString", decodes: "string", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "Trim", decodes: "string", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "Trimmed", decodes: "string", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "Char", decodes: "string", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "Number", decodes: "number", wire: "number" }),
  SchemaPrimitiveHead.make({ name: "Finite", decodes: "number", wire: "number" }),
  SchemaPrimitiveHead.make({ name: "Int", decodes: "number", wire: "number" }),
  SchemaPrimitiveHead.make({ name: "Natural", decodes: "number", wire: "number" }),
  SchemaPrimitiveHead.make({ name: "NumberFromString", decodes: "number", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "FiniteFromString", decodes: "number", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "Date", decodes: "date", wire: "date" })
]

/**
 * The name-tell table, in match order: the first row whose name pattern and
 * decoded primitive fit a field is the hint for that field.
 *
 * **Details**
 *
 * `instant` precedes `duration` so `startedAtMs` reads as an instant, not a
 * duration. The `network-address` row reads `host`, `hostname`, `ip` and
 * `ipAddress` alone or as a suffix, and `Address` only after a network word
 * (`hostAddress`, `socketAddress`, `peerAddress`, `bindAddress`,
 * `listenAddress`, `remoteAddress`, `serverAddress`, `clientAddress`). A bare
 * `address`, or a postal, billing, wallet or email address, is never hinted.
 * Suggested names are `effect/Schema`
 * export names without the `S.` prefix; a test asserts each one exists in the generated index.
 *
 * @category configuration
 */
export const SCHEMA_IDIOM_TELLS: ReadonlyArray<SchemaIdiomTell> = [
  SchemaIdiomTell.make({
    kind: "instant",
    readsAs: "an instant",
    namePattern: /^(?:timestamp|until|since)(?:Ms|Millis)?$|[a-z0-9](?:At|Timestamp|Until|Since)(?:Ms|Millis)?$/,
    decodes: ["string", "number", "date"],
    shipped: ["DateTimeUtcFromString", "DateTimeUtcFromMillis", "DateTimeUtcFromDate"]
  }),
  SchemaIdiomTell.make({
    kind: "duration",
    readsAs: "a duration",
    namePattern:
      /^(?:ms|millis|seconds|secs|timeout|ttl|duration|interval|delay)$|[a-z0-9](?:Ms|Millis|Seconds|Secs|Timeout|Ttl|Duration|Interval|Delay)$/,
    decodes: ["number"],
    shipped: ["DurationFromMillis", "DurationFromNanos", "DurationFromString"]
  }),
  SchemaIdiomTell.make({
    kind: "byte-size",
    readsAs: "a byte size",
    namePattern: /^(?:bytes|byteSize)$|[a-z0-9](?:Bytes|ByteSize)$/,
    decodes: ["number"],
    shipped: ["ByteSizeFromNumber", "ByteSizeFromBigInt", "ByteSizeFromString"]
  }),
  SchemaIdiomTell.make({
    kind: "url",
    readsAs: "a URL",
    namePattern: /^(?:url|uri|href)$|[a-z0-9](?:Url|Uri|Href|URL|URI)$/,
    decodes: ["string"],
    shipped: ["URLFromString"]
  }),
  SchemaIdiomTell.make({
    kind: "network-address",
    readsAs: "a network address",
    namePattern:
      /^(?:host|hostname|ip|ipAddress)$|[a-z0-9](?:Host|Hostname|Ip|IpAddress|IPAddress)$|^(?:host|socket|peer|bind|listen|remote|server|client)Address$|[a-z0-9](?:Host|Socket|Peer|Bind|Listen|Remote|Server|Client)Address$/,
    decodes: ["string"],
    shipped: ["IpAddressFromString", "HostFromString", "HostPortFromString"]
  }),
  SchemaIdiomTell.make({
    kind: "port",
    readsAs: "a port",
    namePattern: /^port$|[a-z0-9]Port$/,
    decodes: ["number"],
    shipped: ["Port"]
  }),
  SchemaIdiomTell.make({
    kind: "version",
    readsAs: "a version",
    namePattern: /^version$|[a-z0-9]Version$/,
    decodes: ["string"],
    shipped: ["SemVerFromString"]
  })
]
