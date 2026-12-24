/**
 * Target policy and the two files that describe a capture. Only confirmed records confer ownership.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const path = text.check(S.isPattern(/^\/(?!\/)/))
const field = text.check(S.isPattern(/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/))
const positive = S.Int.check(S.isGreaterThan(0))
const hash = text.check(S.isPattern(/^[a-f0-9]{64}$/))
const attribute = text.check(S.isPattern(/^[a-z][a-z0-9-]*$/))
const requestHeader = text.check(
  S.isPattern(
    /^(?!.*(?:forward|override|original|rewrite|method|real-ip|host|proxy|upgrade|transfer|trailer|keep-alive|connection|expect|cookie))(?!(?:te|via)$)[a-z0-9]+(?:-[a-z0-9]+)*$/
  )
)
const address = S.TaggedUnion({
  Graphql: { field: field.pipe(S.annotateKey({ description: "Unaliased schema field name" })) },
  Http: {
    method: text.pipe(S.annotateKey({ description: "HTTP request method" })),
    route: path.pipe(S.annotateKey({ description: "Route template with named path parameters" })),
    // A call on another of the target's hosts, such as a token refresh on the sign-in host.
    host: S.optionalKey(text).pipe(
      S.annotateKey({ description: "Host and port the route is on, one of the target's hosts; absent is the API host" })
    )
  }
})

/**
 * What a listed call does on the server: reads, signs in, or writes
 *
 * **Details**
 *
 * Before recording, a browser sends a `Read` call, and a `SignIn` call only while the person signs in; every `Write`
 * call, like every create, update, delete and child, is held until the recording browser may write.
 *
 * @see {@link CallEffect.Encoded} for the accepted call effect values
 * @category models
 */
export const CallEffect = LiteralKit(["Read", "SignIn", "Write"]).pipe(
  $I.annotate("CallEffect", { description: "What a listed call does on the server: reads, signs in, or writes" })
)
export type CallEffect = typeof CallEffect.Type
export declare namespace CallEffect {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CallEffect} for the schema that checks the accepted call effect values
   * @category models
   */
  export type Encoded = CallEffect
}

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
  Call: {
    effect: CallEffect.pipe(
      S.annotateKey({ description: "What the call does: Read and SignIn may be sent before recording, Write may not" })
    )
  }
})

const bodyKey = text.check(S.isPattern(/^(?!__proto__$|constructor$|prototype$)[A-Za-z_][A-Za-z0-9_]*$/))
class HttpRecordReply extends S.Opaque<HttpRecordReply, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Int.check(S.isBetween({ minimum: 200, maximum: 299 })).pipe(
      S.annotateKey({ description: "Exact status that confirms a complete write" })
    ),
    id: field.pipe(S.annotateKey({ description: "Path to the returned record identifier" })),
    version: field.pipe(
      S.annotateKey({ description: "Path to the returned string or integer record version" }),
      S.optionalKey
    )
  }).pipe($I.annotate("HttpRecordReply", { description: "Single-record confirmation returned by a REST write" }))
) {}
declare namespace HttpRecordReply {
  export interface Encoded {
    readonly status: number
    readonly id: string
    readonly version?: string
  }
}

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
 * @see {@link Target.Encoded} for fields such as `id` and `hosts`
 * @category models
 */
export class Target extends S.Opaque<Target, { readonly brand: unique symbol }>()(
  S.Struct({
    id: text.pipe(S.annotateKey({ description: "Stable identifier within the target" })),
    hosts: S.NonEmptyArray(text).pipe(S.annotateKey({ description: "Hosts and ports the session may reach" })),
    apiHost: text.pipe(S.annotateKey({ description: "Host subject to the API request budget" })),
    // A host that also serves the page's scripts and styles would spend the budget on assets without this.
    apiPaths: path.pipe(
      S.NonEmptyArray,
      S.optionalKey,
      S.annotateKey({ description: "Path prefixes on the API host that count against the budget; absent counts all" })
    ),
    graphqlPaths: S.Array(path).pipe(S.annotateKey({ description: "Paths mapped to the saved GraphQL schema" })),
    denyPaths: S.Array(path).pipe(S.annotateKey({ description: "Routes excluded for every request method" })),
    rules: S.Array(
      S.Struct({
        address: address.pipe(S.annotateKey({ description: "HTTP route or schema root field" })),
        action: action.pipe(S.annotateKey({ description: "Operation permitted by the target owner" })),
        idFields: S.Array(field).pipe(S.annotateKey({ description: "Argument paths that reference existing records" })),
        // Explicit leaf paths prevent unknown filters, links and selectors in REST and custom inputs.
        fields: S.Array(field).pipe(S.annotateKey({ description: "Permitted scalar argument paths" })),
        // A client that always sends an empty list or map beside its call: listing the path alone would also pass a
        // list of strings there, since a scalar item takes its array's path.
        emptyFields: field.pipe(
          S.Array,
          S.optionalKey,
          S.annotateKey({ description: "Listed argument paths whose value must be an empty array or an empty object" })
        ),
        // A route that carries reads and commands alike, told apart by one field: listing that field alone would pass
        // any value there, so a command whose other fields happen to be listed would pass as a read.
        discriminator: S.Struct({
          path: field.pipe(S.annotateKey({ description: "Argument path whose value names the operation" })),
          values: S.NonEmptyArray(text).pipe(
            S.annotateKey({ description: "Operation names the rule allows at that path" })
          )
        }).pipe(
          S.optionalKey,
          S.annotateKey({ description: "The one argument that names the operation, and the names the rule allows" })
        ),
        httpRecordReply: HttpRecordReply.pipe(
          S.annotateKey({ description: "Explicit confirmation mapping for a single REST business write" }),
          S.optionalKey
        )
      }).pipe(
        S.check(
          S.makeFilter(
            (rule: { readonly fields: ReadonlyArray<string>; readonly emptyFields?: ReadonlyArray<string> }) =>
              A.every(rule.emptyFields ?? [], (path) => A.contains(rule.fields, path)),
            {
              title: "Empty fields listed",
              description: "Each of a rule's empty-only paths must also be one of its fields."
            }
          ),
          S.makeFilter(
            (rule: { readonly fields: ReadonlyArray<string>; readonly discriminator?: { readonly path: string } }) =>
              rule.discriminator === undefined || A.contains(rule.fields, rule.discriminator.path),
            {
              title: "Discriminator listed",
              description: "A rule's discriminator path must also be one of its fields."
            }
          )
        )
      )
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
      session: S.optionalKey(
        S.Struct({
          startUrl: text.pipe(S.annotateKey({ description: "Allowed entry URL for the sign-in browser" })),
          landingUrl: text.pipe(S.annotateKey({ description: "Allowed landing URL checked again after restart" })),
          signedInSelector: text.pipe(
            S.annotateKey({ description: "Visible element identifying the signed-in landing surface" })
          ),
          landingSurface: text.pipe(
            S.annotateKey({ description: "Fixed non-sensitive label written to the verification receipt" })
          ),
          schemaFile: S.optionalKey(text).pipe(
            S.annotateKey({ description: "Previously saved GraphQL SDL or introspection result" })
          ),
          // Sign-in often crosses hosts by redirect. Those hops, the host's reads and its SignIn rules pass only until the
          // landing check succeeds; any other method is held.
          signInHosts: text.pipe(
            S.Array,
            S.optionalKey,
            S.annotateKey({
              description:
                "Hosts and ports the person's sign-in may reach by redirect and read, and post to only under the target's SignIn rules, only before the landing check succeeds; never recorded"
            })
          ),
          // An outside identity provider (a person's own Google account, say) runs its own sign-in pages on its own
          // hosts. They are not the target's: any request passes there while the person signs in, and none after.
          identityHosts: text.pipe(
            S.Array,
            S.optionalKey,
            S.annotateKey({
              description:
                "Hosts and ports of an outside identity provider, sent any request only while the person signs in and refused after the landing check; never the target's hosts and never recorded"
            })
          )
        })
      ).pipe(S.annotateKey({ description: "Browser entry and signed-in landing check" })),
      recordHosts: text.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({ description: "Allowed hosts whose network traffic may be recorded after sign-in" })
      ),
      // The app's own headers. Names that route, forward, override a method or frame a request stay refused.
      requestHeaders: requestHeader.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({ description: "Lowercase request headers the target's client sends beyond the standard set" })
      ),
      // A socket the app retries on its own, such as a dev server's hot reload: still refused and logged, never counted.
      ignoredSockets: path.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({
          description:
            "WebSocket paths on the target's hosts that are refused and logged without counting toward the session's stop"
        })
      ),
      // An outside host the target's own pages keep calling (an error tracker, analytics): still refused and logged,
      // never counted toward the stop, whatever the method.
      quietHosts: text.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({
          description:
            "Outside hosts and ports whose requests are refused and logged without counting toward the session's stop; never one of the target's own, record, sign-in or identity hosts"
        })
      ),
      // A live read over a socket: the read is named in the address's `read` parameter, and the socket carries only
      // the server's replies to it. Each frame the page sends must be one of the listed reads; nothing is written.
      readSockets: S.Struct({
        path: path.pipe(S.annotateKey({ description: "The WebSocket path on the target's hosts" })),
        reads: S.Array(text).pipe(
          S.annotateKey({
            description: "The live read tags a socket at this path may open, as the address's read parameter names them"
          })
        )
      }).pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({
          description:
            "WebSocket paths on the target's hosts that capture carries as live reads, each with the read tags it may open"
        })
      ),
      denyRoutes: S.Array(path).pipe(S.annotateKey({ description: "Routes that may never be recorded" })),
      denyDialogs: S.Array(text).pipe(S.annotateKey({ description: "Dialog selectors excluded from recording" })),
      maskFields: S.Array(text).pipe(S.annotateKey({ description: "Field selectors masked in captures" }))
    }).pipe(S.annotateKey({ description: "Images and fields excluded from recording" })),
    components: S.Array(
      S.Struct({
        pattern: text.pipe(S.annotateKey({ description: "Selector identifying a component" })),
        name: text.pipe(S.annotateKey({ description: "Name recorded for the component" })),
        nameFrom: attribute.pipe(
          S.annotateKey({
            description: "Attribute whose value names each component the rule finds; absent, the rule's name is used"
          }),
          S.OptionFromOptionalKey
        ),
        // One entry per value set of these attributes: the variants a target's components declare in their markup.
        variants: S.Array(attribute).pipe(
          S.annotateKey({ description: "Attributes whose values tell one variant of the component from another" }),
          S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<string>>([]))
        )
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
  }).pipe(
    S.check(
      S.makeFilter(
        (target: {
          readonly hosts: ReadonlyArray<string>
          readonly rules: ReadonlyArray<{
            readonly address: { readonly _tag: string; readonly host?: string }
            readonly action: { readonly _tag: string; readonly effect?: string }
          }>
          readonly capture: {
            readonly session?: { readonly signInHosts?: ReadonlyArray<string> }
            readonly recordHosts?: ReadonlyArray<string>
          }
        }) =>
          A.every(
            target.rules,
            ({ address, action }) =>
              address.host === undefined ||
              A.contains(target.hosts, address.host) ||
              (action.effect === CallEffect.Enum.SignIn &&
                A.contains(target.capture.session?.signInHosts ?? [], address.host))
          ),
        {
          title: "Rule hosts",
          description: "A rule's host must be one of the target's hosts, or a sign-in host for a sign-in call."
        }
      ),
      S.makeFilter(
        (target: {
          readonly capture: {
            readonly session?: { readonly signInHosts?: ReadonlyArray<string> }
            readonly recordHosts?: ReadonlyArray<string>
          }
        }) =>
          !A.some(target.capture.session?.signInHosts ?? [], (host) =>
            A.contains(target.capture.recordHosts ?? [], host)
          ),
        {
          title: "Sign-in hosts unrecorded",
          description: "A sign-in host may not also be a record host."
        }
      ),
      S.makeFilter(
        (target: {
          readonly hosts: ReadonlyArray<string>
          readonly capture: {
            readonly session?: {
              readonly signInHosts?: ReadonlyArray<string>
              readonly identityHosts?: ReadonlyArray<string>
            }
            readonly recordHosts?: ReadonlyArray<string>
            readonly quietHosts?: ReadonlyArray<string>
          }
        }) => {
          const { session, recordHosts = [], quietHosts = [] } = target.capture
          const identityHosts = session?.identityHosts ?? []
          const ownHosts = [...target.hosts, ...recordHosts, ...(session?.signInHosts ?? [])]
          return (
            !A.some([...identityHosts, ...quietHosts], (host) => A.contains(ownHosts, host)) &&
            !A.some(quietHosts, (host) => A.contains(identityHosts, host))
          )
        },
        {
          title: "Identity and quiet hosts outside the target",
          description:
            "An identity host or a quiet host may not be one of the target's hosts, a record host or a sign-in host, and a quiet host may not be an identity host."
        }
      )
    ),
    $I.annotate("Target", { description: "The request authority, pace and capture settings of one target" })
  )
) {
  /** Constructors and guards for the address variants.
   * @category models
   */
  static readonly address = address
  /** Constructors and guards for the action variants.
   * @category models
   */
  static readonly action = action

  static readonly decodeEffect = S.decodeEffect(Target)

  static readonly decodeResult = S.decodeResult(Target)

  static readonly encodeResult = S.encodeResult(Target)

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
 * @see {@link CaptureManifest.Encoded} for the `target` and `files` fields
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
 * An HTTP archive written by the browser
 *
 * **Details**
 *
 * A capture merges its entries and keeps every other log field as written.
 *
 * @see {@link NetworkArchive.Encoded} for the `log` field
 * @category models
 */
export class NetworkArchive extends S.Opaque<NetworkArchive, { readonly brand: unique symbol }>()(
  S.Struct({
    log: S.StructWithRest(
      S.Struct({ entries: S.Array(S.JsonObject).pipe(S.annotateKey({ description: "Recorded requests" })) }),
      [S.Record(S.String, S.Json)]
    ).pipe(S.annotateKey({ description: "The archive's log, its other fields kept as written" }))
  }).pipe($I.annotate("NetworkArchive", { description: "An HTTP archive written by the browser" }))
) {
  static readonly FromJson = S.fromJsonString(NetworkArchive).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeUnknownEffect: S.encodeUnknownEffect(codec)
    }))
  )
}

export declare namespace NetworkArchive {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link NetworkArchive} for the schema that checks input fields such as `log` and `entries`
   * @category models
   */
  export interface Encoded {
    readonly log: { readonly entries: ReadonlyArray<S.JsonObject>; readonly [key: string]: S.Json }
  }
}

/**
 * Pending writes and the record IDs and versions confirmed by the server
 *
 * **Details**
 *
 * The journal records intent before each write, and keeps entries in chronological order.
 *
 * @see {@link RecordList.Encoded} for the `target` and `entries` fields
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
   * @see {@link Target} for the schema that checks the cases tagged `Graphql` and `Http` among others
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly hosts: readonly [string, ...ReadonlyArray<string>]
    readonly apiHost: string
    readonly apiPaths?: readonly [string, ...ReadonlyArray<string>]
    readonly graphqlPaths: ReadonlyArray<string>
    readonly denyPaths: ReadonlyArray<string>
    readonly rules: ReadonlyArray<{
      readonly address:
        | { readonly _tag: "Graphql"; readonly field: string }
        | { readonly _tag: "Http"; readonly method: string; readonly route: string; readonly host?: string }
      readonly action:
        | { readonly _tag: "Create"; readonly nameField: string }
        | { readonly _tag: "Update"; readonly idField: string }
        | { readonly _tag: "Delete"; readonly idField: string }
        | { readonly _tag: "Child"; readonly parentField: string }
        | { readonly _tag: "Call"; readonly effect: "Read" | "SignIn" | "Write" }
      readonly idFields: ReadonlyArray<string>
      readonly fields: ReadonlyArray<string>
      readonly emptyFields?: ReadonlyArray<string>
      readonly discriminator?: { readonly path: string; readonly values: readonly [string, ...ReadonlyArray<string>] }
      readonly httpRecordReply?: { readonly status: number; readonly id: string; readonly version?: string }
    }>
    readonly httpCleanup?: ReadonlyArray<HttpCleanup.Encoded>
    readonly prefix?: string
    readonly pace: { readonly requestsPerMinute: number; readonly actionIntervalMs: number }
    readonly capture: {
      readonly session?: {
        readonly startUrl: string
        readonly landingUrl: string
        readonly signedInSelector: string
        readonly landingSurface: string
        readonly schemaFile?: string
        readonly signInHosts?: ReadonlyArray<string>
        readonly identityHosts?: ReadonlyArray<string>
      }
      readonly recordHosts?: ReadonlyArray<string>
      readonly requestHeaders?: ReadonlyArray<string>
      readonly ignoredSockets?: ReadonlyArray<string>
      readonly quietHosts?: ReadonlyArray<string>
      readonly readSockets?: ReadonlyArray<{ readonly path: string; readonly reads: ReadonlyArray<string> }>
      readonly denyRoutes: ReadonlyArray<string>
      readonly denyDialogs: ReadonlyArray<string>
      readonly maskFields: ReadonlyArray<string>
    }
    readonly components: ReadonlyArray<{
      readonly pattern: string
      readonly name: string
      readonly nameFrom?: string
      readonly variants?: ReadonlyArray<string>
    }>
    readonly secrets: ReadonlyArray<string>
    readonly folders: { readonly raw: string; readonly records?: string; readonly lock: string; readonly map: string }
  }
}
export declare namespace CaptureManifest {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CaptureManifest} for the schema that checks input fields such as `target` and `files`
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
   * @see {@link RecordList} for the schema that checks the `target` and `entries` fields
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
