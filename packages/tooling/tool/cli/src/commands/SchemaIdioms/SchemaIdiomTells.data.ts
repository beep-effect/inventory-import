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
  SchemaPrimitiveHead.make({ name: "Date", decodes: "date", wire: "date" }),
  SchemaPrimitiveHead.make({ name: "DateFromString", decodes: "date", wire: "string" }),
  SchemaPrimitiveHead.make({ name: "DateFromMillis", decodes: "date", wire: "number" })
]

/**
 * The name-tell table, in match order: the first row whose name pattern and
 * decoded primitive fit a field is the hint for that field.
 *
 * **Details**
 *
 * `Instant` precedes `Duration` so `startedAtMs` reads as an instant, not a
 * duration. The `NetworkAddress` row reads `host`, `hostname`, `ip` and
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
    kind: "CalendarDay",
    readsAs: "a calendar day",
    namePattern: /^(?:utcDay|epochDay|calendarDay|civilDay)$/i,
    decodes: ["number", "string", "date"],
    shipped: ["DateTimeUtc"]
  }),
  SchemaIdiomTell.make({
    kind: "Instant",
    readsAs: "an instant",
    namePattern:
      /^(?:timestamp|until|since|lastModified)(?:Ms|Millis)?$|[a-z0-9](?:At|Timestamp|Until|Since)(?:Ms|Millis)?$/,
    decodes: ["string", "number", "date"],
    shipped: ["DateTimeUtcFromString", "DateTimeUtcFromMillis", "DateTimeUtcFromDate", "DateTimeUtcFromHttpDate"]
  }),
  SchemaIdiomTell.make({
    kind: "Duration",
    readsAs: "a duration",
    namePattern:
      /^(?:ms|millis|seconds|secs|timeout|ttl|duration|interval|delay)$|[a-z0-9](?:Ms|Millis|Seconds|Secs|Timeout|Ttl|Duration|Interval|Delay)$/,
    decodes: ["number", "string"],
    shipped: ["DurationFromMillis", "DurationFromNanos", "DurationFromString", "DurationFromIsoString"]
  }),
  SchemaIdiomTell.make({
    kind: "ByteSize",
    readsAs: "a byte size",
    namePattern: /^(?:bytes|byteSize)$|[a-z0-9](?:Bytes|ByteSize)$/,
    decodes: ["number"],
    shipped: ["ByteSizeFromNumber", "ByteSizeFromBigInt", "ByteSizeFromString"]
  }),
  SchemaIdiomTell.make({
    kind: "Url",
    readsAs: "a URL",
    namePattern: /^(?:url|uri|href)$|[a-z0-9](?:Url|Uri|Href|URL|URI)$/,
    decodes: ["string"],
    shipped: ["URLFromString"]
  }),
  SchemaIdiomTell.make({
    kind: "NetworkAddress",
    readsAs: "a network address",
    namePattern:
      /^(?:host|hostname|ip|ipAddress)$|[a-z0-9](?:Host|Hostname|Ip|IpAddress|IPAddress)$|^(?:host|socket|peer|bind|listen|remote|server|client)Address$|[a-z0-9](?:Host|Socket|Peer|Bind|Listen|Remote|Server|Client)Address$/,
    decodes: ["string"],
    shipped: ["IpAddressFromString", "HostFromString", "HostPortFromString"]
  }),
  SchemaIdiomTell.make({
    kind: "Port",
    readsAs: "a port",
    namePattern: /^port$|[a-z0-9]Port$/,
    decodes: ["number"],
    shipped: ["Port"]
  }),
  SchemaIdiomTell.make({
    kind: "Version",
    readsAs: "a version",
    namePattern: /^version$|[a-z0-9]Version$/,
    decodes: ["string"],
    shipped: ["SemVerFromString"]
  })
]
