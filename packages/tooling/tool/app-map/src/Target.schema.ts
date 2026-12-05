/**
 * Target policy and the two files that describe a capture. Only confirmed records confer ownership.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const path = text.check(S.isPattern(/^\/(?!\/)/))
const field = text.check(S.isPattern(/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/))
const positive = S.Int.check(S.isGreaterThan(0))
const hash = text.check(S.isPattern(/^[a-f0-9]{64}$/))
const address = S.TaggedUnion({
  Graphql: { field: field.pipe(S.annotateKey({ description: "Unaliased schema field name" })) },
  Http: {
    method: text.pipe(S.annotateKey({ description: "HTTP request method" })),
    route: path.pipe(S.annotateKey({ description: "Route template with named path parameters" }))
  }
})

const action = S.TaggedUnion({
  Create: {
    nameField: field.pipe(S.annotateKey({ description: "Argument path carrying the new record name" }))
  },
  Update: {
    idField: field.pipe(S.annotateKey({ description: "Argument path selecting the owned record IDs" }))
  },
  Delete: {
    idField: field.pipe(S.annotateKey({ description: "Argument path selecting the owned record IDs" }))
  },
  Child: {
    parentField: field.pipe(S.annotateKey({ description: "Argument path selecting the owned parent" }))
  },
  Call: {}
})

const bodyKey = text.check(S.isPattern(/^(?!__proto__$|constructor$|prototype$)[A-Za-z_][A-Za-z0-9_]*$/))
class HttpCleanup extends S.Opaque<HttpCleanup, { readonly brand: unique symbol }>()(
  S.Struct({
    operations: S.NonEmptyArray(text).pipe(
      S.annotateKey({ description: "Journal operations that identify this record type" })
    ),
    origin: text.pipe(S.annotateKey({ description: "Exact origin of the target API" })),
    route: path.pipe(S.annotateKey({ description: "Read and atomic DELETE route ending in /:id" })),
    id: field.pipe(S.annotateKey({ description: "Identifier field in the live read" })),
    name: field.pipe(S.annotateKey({ description: "Stored name field in the live read" })),
    version: field.pipe(S.annotateKey({ description: "Concurrency token field in the live read" })),
    // literal-case: JSON Schema type names, as the target's API documents its version value
    versionType: S.Literals(["integer", "string"]).pipe(
      S.annotateKey({ description: "Type of the server's version precondition" })
    ),
    versionKey: bodyKey.pipe(S.annotateKey({ description: "DELETE body key for the atomic version precondition" })),
    commandKey: S.optionalKey(bodyKey).pipe(
      S.annotateKey({ description: "DELETE body key carrying the attempt UUID" })
    ),
    lookup: S.optionalKey(
      S.Struct({
        route: path.pipe(S.annotateKey({ description: "Exact-name HTTP search for the original record type" })),
        queryKey: bodyKey.pipe(S.annotateKey({ description: "Query key for the complete journaled name" })),
        items: field.pipe(S.annotateKey({ description: "Array of matching records in the response" })),
        remaining: field.pipe(S.annotateKey({ description: "Number of additional records omitted by the search" })),
        createdVersion: field.pipe(
          S.annotateKey({ description: "Immutable version attributable to creation in each result" })
        )
      })
    ).pipe(S.annotateKey({ description: "Optional exhaustive search that establishes the creation version" })),
    requires: S.Array(
      S.Struct({
        field,
        value: S.Union([S.String, S.Null, S.Boolean, S.Tuple([])])
      })
    ).pipe(S.annotateKey({ description: "Exact required values in the live record before removal" }))
  }).pipe(
    $I.annotate("HttpCleanup", {
      description: "A version-conditional HTTP cleanup adapter for one record type of the target"
    })
  )
) {}
declare namespace HttpCleanup {
  export interface Encoded {
    readonly operations: readonly [string, ...ReadonlyArray<string>]
    readonly origin: string
    readonly route: string
    readonly id: string
    readonly name: string
    readonly version: string
    readonly versionType: "integer" | "string"
    readonly versionKey: string
    readonly commandKey?: string
    readonly lookup?: {
      readonly route: string
      readonly queryKey: string
      readonly items: string
      readonly remaining: string
      readonly createdVersion: string
    }
    readonly requires: ReadonlyArray<{
      readonly field: string
      readonly value: string | null | boolean | readonly []
    }>
  }
}

const entry = S.TaggedUnion({
  Pending: {
    requestId: text.pipe(S.annotateKey({ description: "Request correlation identifier" })),
    operation: text.pipe(S.annotateKey({ description: "Operation recorded in the journal" })),
    name: text.pipe(S.annotateKey({ description: "Exact generated name sent for a create" }), S.optionalKey),
    ids: text.pipe(
      S.annotateKey({ description: "Selected record identifier" }),
      S.Array,
      S.annotateKey({ description: "Existing records selected by the write" }),
      S.optionalKey
    )
  },
  Confirmed: {
    requestId: text.pipe(S.annotateKey({ description: "Request correlation identifier" })),
    operation: text.pipe(S.annotateKey({ description: "Operation recorded in the journal" })),
    id: text.pipe(S.annotateKey({ description: "Stable identifier within the target" })),
    version: text.pipe(S.annotateKey({ description: "Version returned by the server" }))
  },
  Removed: {
    requestId: text.pipe(S.annotateKey({ description: "Request correlation identifier" })),
    id: text.pipe(S.annotateKey({ description: "Stable identifier within the target" }))
  }
})

/**
 * The request authority, pace and capture settings of one target
 *
 * **Details**
 *
 * The target file also names the storage locations for captures and records.
 *
 * @category models
 */
export class Target extends S.Opaque<Target, { readonly brand: unique symbol }>()(
  S.Struct({
    id: text.pipe(S.annotateKey({ description: "Stable identifier within the target" })),
    hosts: S.NonEmptyArray(text).pipe(S.annotateKey({ description: "Hosts and ports the session may reach" })),
    apiHost: text.pipe(S.annotateKey({ description: "Host subject to the API request budget" })),
    graphqlPaths: S.Array(path).pipe(S.annotateKey({ description: "Paths mapped to the saved GraphQL schema" })),
    denyPaths: S.Array(path).pipe(S.annotateKey({ description: "Routes excluded for every request method" })),
    rules: S.Array(
      S.Struct({
        address: address.pipe(S.annotateKey({ description: "HTTP route or schema root field" })),
        action: action.pipe(S.annotateKey({ description: "Operation permitted by the target owner" })),
        idFields: S.Array(field).pipe(S.annotateKey({ description: "Argument paths that reference existing records" })),
        // Explicit leaf paths prevent unknown filters, links and selectors in REST and custom inputs.
        fields: S.Array(field).pipe(S.annotateKey({ description: "Permitted scalar argument paths" }))
      })
    ).pipe(S.annotateKey({ description: "Explicitly authorized operations" })),
    httpCleanup: HttpCleanup.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "Version-conditional HTTP cleanup adapters" })
    ),
    prefix: S.optionalKey(text.check(S.isPattern(/^[A-Za-z0-9]{7,}[-_:]$/))).pipe(
      S.annotateKey({ description: "Required start of each new record name" })
    ),
    pace: S.Struct({
      requestsPerMinute: positive.pipe(S.annotateKey({ description: "Maximum API requests released in one minute" })),
      actionIntervalMs: positive.pipe(
        S.annotateKey({ description: "Minimum interval between agent actions in milliseconds" })
      )
    }).pipe(S.annotateKey({ description: "Independent request and action limits" })),
    capture: S.Struct({
      recordHosts: text.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({ description: "Allowed hosts whose network traffic may be recorded after sign-in" })
      ),
      denyRoutes: S.Array(path).pipe(S.annotateKey({ description: "Routes that may never be recorded" })),
      denyDialogs: S.Array(text).pipe(S.annotateKey({ description: "Dialog selectors excluded from recording" })),
      maskFields: S.Array(text).pipe(S.annotateKey({ description: "Field selectors masked in captures" }))
    }).pipe(S.annotateKey({ description: "Images and fields excluded from recording" })),
    components: S.Array(
      S.Struct({
        pattern: text.pipe(S.annotateKey({ description: "Selector identifying a component" })),
        name: text.pipe(S.annotateKey({ description: "Name recorded for the component" }))
      })
    ).pipe(S.annotateKey({ description: "Target component identification rules" })),
    secrets: S.Array(text.check(S.isPattern(/^op:\/\/[^/\s]+\/[^/\s]+\/[^/\s]+$/))).pipe(
      S.annotateKey({ description: "Secret inventory supplied by the session owner" })
    ),
    folders: S.Struct({
      raw: text.pipe(S.annotateKey({ description: "Folder for raw capture files" })),
      records: S.optionalKey(text).pipe(S.annotateKey({ description: "Record journal location" })),
      lock: text.pipe(S.annotateKey({ description: "Exclusive session lock location" })),
      map: text.pipe(S.annotateKey({ description: "Folder for scrubbed mapping artifacts" }))
    }).pipe(S.annotateKey({ description: "Storage locations for this target" }))
  }).pipe($I.annotate("Target", { description: "The request authority, pace and capture settings of one target" }))
) {
  /** Constructors and guards for the address variants.
   * @category models
   */
  static readonly address = address
  /** Constructors and guards for the action variants.
   * @category models
   */
  static readonly action = action

  static readonly FromJson = S.fromJsonString(Target).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/**
 * References to files held outside the repository
 *
 * **Details**
 *
 * The manifest records the path and SHA-256 digest of each original capture file.
 *
 * @category models
 */
export class CaptureManifest extends S.Opaque<CaptureManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "Target identifier" })),
    files: S.Array(
      S.Struct({
        path: text.pipe(S.annotateKey({ description: "Location of the raw capture file" })),
        sha256: hash.pipe(S.annotateKey({ description: "SHA-256 digest" }))
      })
    ).pipe(S.annotateKey({ description: "Capture artifact references" }))
  }).pipe($I.annotate("CaptureManifest", { description: "References to files held outside the repository" }))
) {
  static readonly FromJson = S.fromJsonString(CaptureManifest).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/**
 * An HTTP archive as the browser writes it: the entries a capture merges, with every other log field kept as written.
 *
 * @category models
 */
export const NetworkArchive = S.Struct({
  log: S.StructWithRest(
    S.Struct({ entries: S.Array(S.JsonObject).pipe(S.annotateKey({ description: "Recorded requests" })) }),
    [S.Record(S.String, S.Json)]
  ).pipe(S.annotateKey({ description: "The archive's log, its other fields kept as written" }))
}).pipe(
  $I.annotate("NetworkArchive", { description: "An HTTP archive written by the browser" }),
  withStatics((archive) => ({
    FromJson: S.fromJsonString(archive).pipe(
      withStatics((codec) => ({
        decodeEffect: S.decodeEffect(codec),
        encodeEffect: S.encodeEffect(codec)
      }))
    )
  }))
)

/**
 * Pending writes and the record IDs and versions confirmed by the server
 *
 * **Details**
 *
 * The journal records intent before each write, and keeps entries in chronological order.
 *
 * @category models
 */
export class RecordList extends S.Opaque<RecordList, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "Target identifier" })),
    entries: S.Array(entry).pipe(S.annotateKey({ description: "Entries in capture order" }))
  }).pipe(
    $I.annotate("RecordList", { description: "Pending writes and the record IDs and versions confirmed by the server" })
  )
) {
  /** Constructors and guards for the entry variants.
   * @category models
   */
  static readonly entry = entry

  static readonly FromJson = S.fromJsonString(RecordList).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Target {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly hosts: readonly [string, ...ReadonlyArray<string>]
    readonly apiHost: string
    readonly graphqlPaths: ReadonlyArray<string>
    readonly denyPaths: ReadonlyArray<string>
    readonly rules: ReadonlyArray<{
      readonly address:
        | { readonly _tag: "Graphql"; readonly field: string }
        | { readonly _tag: "Http"; readonly method: string; readonly route: string }
      readonly action:
        | { readonly _tag: "Create"; readonly nameField: string }
        | { readonly _tag: "Update"; readonly idField: string }
        | { readonly _tag: "Delete"; readonly idField: string }
        | { readonly _tag: "Child"; readonly parentField: string }
        | { readonly _tag: "Call" }
      readonly idFields: ReadonlyArray<string>
      readonly fields: ReadonlyArray<string>
    }>
    readonly httpCleanup?: ReadonlyArray<{
      readonly operations: readonly [string, ...ReadonlyArray<string>]
      readonly origin: string
      readonly route: string
      readonly id: string
      readonly name: string
      readonly version: string
      readonly versionType: "integer" | "string"
      readonly versionKey: string
      readonly commandKey?: string
      readonly lookup?: {
        readonly route: string
        readonly queryKey: string
        readonly items: string
        readonly remaining: string
        readonly createdVersion: string
      }
      readonly requires: ReadonlyArray<{
        readonly field: string
        readonly value: string | null | boolean | readonly []
      }>
    }>
    readonly prefix?: string
    readonly pace: { readonly requestsPerMinute: number; readonly actionIntervalMs: number }
    readonly capture: {
      readonly recordHosts?: ReadonlyArray<string>
      readonly denyRoutes: ReadonlyArray<string>
      readonly denyDialogs: ReadonlyArray<string>
      readonly maskFields: ReadonlyArray<string>
    }
    readonly components: ReadonlyArray<{ readonly pattern: string; readonly name: string }>
    readonly secrets: ReadonlyArray<string>
    readonly folders: { readonly raw: string; readonly records?: string; readonly lock: string; readonly map: string }
  }
}
export declare namespace CaptureManifest {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly files: ReadonlyArray<{ readonly path: string; readonly sha256: string }>
  }
}
export declare namespace RecordList {
  /**
   * One entry of the journal, in capture order.
   *
   * @category models
   */
  export type Entry = RecordList["entries"][number]
  /**
   * Narrows an entry to a write whose outcome is not known yet.
   *
   * @category models
   */
  export type Pending = Extract<Entry, { readonly _tag: "Pending" }>
  /**
   * Narrows an entry to a record and version the server confirmed.
   *
   * @category models
   */
  export type Confirmed = Extract<Entry, { readonly _tag: "Confirmed" }>
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly entries: ReadonlyArray<
      | {
          readonly _tag: "Pending"
          readonly requestId: string
          readonly operation: string
          readonly name?: string
          readonly ids?: ReadonlyArray<string>
        }
      | {
          readonly _tag: "Confirmed"
          readonly requestId: string
          readonly operation: string
          readonly id: string
          readonly version: string
        }
      | { readonly _tag: "Removed"; readonly requestId: string; readonly id: string }
    >
  }
}
