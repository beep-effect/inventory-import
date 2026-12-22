/**
 * Schemas for the pinned Intuit QuickBooks Online upstream catalog, curated corrections, generated operation inventory and coverage/drift checks.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withJsonText } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

const emptyStringsEffect = Effect.succeed<ReadonlyArray<string>>([])

/**
 * Regional, subscription plan and company configuration prerequisites for a QuickBooks Online operation
 *
 * @see {@link OperationPrerequisites.Encoded} for fields such as `regions` and `plans`
 * @category models
 */
export class OperationPrerequisites extends S.Opaque<OperationPrerequisites, { readonly brand: unique symbol }>()(
  S.Struct({
    regions: S.Array(S.String.pipe(S.annotateKey({ description: "Required locale or region" }))).pipe(
      S.annotateKey({ description: "Regions or locales where the operation is available (empty means all locales)" }),
      S.withConstructorDefault(emptyStringsEffect),
      S.withDecodingDefaultTypeKey(emptyStringsEffect)
    ),
    plans: S.Array(S.String.pipe(S.annotateKey({ description: "Required QuickBooks Online plan SKU" }))).pipe(
      S.annotateKey({ description: "Subscription tiers required (empty means all plans)" }),
      S.withConstructorDefault(emptyStringsEffect),
      S.withDecodingDefaultTypeKey(emptyStringsEffect)
    ),
    features: S.Array(S.String.pipe(S.annotateKey({ description: "Required company configuration flag" }))).pipe(
      S.annotateKey({ description: "Company preferences or features that must be enabled" }),
      S.withConstructorDefault(emptyStringsEffect),
      S.withDecodingDefaultTypeKey(emptyStringsEffect)
    ),
    notes: S.String.pipe(
      S.annotateKey({ description: "Additional prerequisite notes recorded from Intuit documentation" }),
      S.withConstructorDefault(Effect.succeed("")),
      S.withDecodingDefaultTypeKey(Effect.succeed(""))
    )
  }).pipe(
    $I.annotate("OperationPrerequisites", {
      description:
        "Regional, subscription plan and company configuration prerequisites for a QuickBooks Online operation"
    })
  )
) {
  static readonly none: OperationPrerequisites = OperationPrerequisites.make({})
}

export declare namespace OperationPrerequisites {
  /**
   * Encoded operation prerequisites.
   *
   * @see {@link OperationPrerequisites} for the schema that checks fields such as `regions` and `plans`
   * @category models
   */
  export interface Encoded {
    readonly regions?: ReadonlyArray<string>
    readonly plans?: ReadonlyArray<string>
    readonly features?: ReadonlyArray<string>
    readonly notes?: string
  }
}

/**
 * Logical grouping of a QuickBooks Online Accounting API operation
 *
 * @see {@link InventoryOperationGroup.Encoded} for the input alternatives including `"Entity"` and `"Report"`
 * @category models
 */
export const InventoryOperationGroup = LiteralKit([
  "Entity",
  "Report",
  "Batch",
  "ChangeDataCapture",
  "Query",
  "Attachment",
  "System"
]).pipe(
  $I.annotate("InventoryOperationGroup", {
    description: "Logical grouping of a QuickBooks Online Accounting API operation"
  })
)

export type InventoryOperationGroup = typeof InventoryOperationGroup.Type

export declare namespace InventoryOperationGroup {
  /**
   * Encoded operation group literal.
   *
   * @see {@link InventoryOperationGroup} for the schema that distinguishes the cases including `"Entity"` and `"Report"`
   * @category models
   */
  export type Encoded = "Entity" | "Report" | "Batch" | "ChangeDataCapture" | "Query" | "Attachment" | "System"
}

/**
 * HTTP method recorded on an inventoried QuickBooks Online operation
 *
 * @see {@link InventoryHttpMethod.Encoded} for the input alternatives `"GET"` and `"POST"`
 * @category models
 */
// literal-case: HTTP methods defined by RFC 9110 and Intuit REST API
export const InventoryHttpMethod = LiteralKit(["GET", "POST"]).pipe(
  $I.annotate("InventoryHttpMethod", {
    description: "HTTP method recorded on an inventoried QuickBooks Online operation"
  })
)

export type InventoryHttpMethod = typeof InventoryHttpMethod.Type

export declare namespace InventoryHttpMethod {
  /**
   * Encoded HTTP method literal.
   *
   * @see {@link InventoryHttpMethod} for the schema that distinguishes the cases `"GET"` and `"POST"`
   * @category models
   */
  export type Encoded = "GET" | "POST"
}

/**
 * Request body encoding recorded on an inventoried operation
 *
 * @see {@link InventoryRequestEncoding.Encoded} for the input alternatives including `"None"` and `"Json"`
 * @category models
 */
export const InventoryRequestEncoding = LiteralKit(["None", "Json", "Text", "Multipart", "OctetStream"]).pipe(
  $I.annotate("InventoryRequestEncoding", {
    description: "Request body encoding recorded on an inventoried operation"
  })
)

export type InventoryRequestEncoding = typeof InventoryRequestEncoding.Type

export declare namespace InventoryRequestEncoding {
  /**
   * Encoded request encoding literal.
   *
   * @see {@link InventoryRequestEncoding} for the schema that distinguishes the cases including `"None"` and `"Json"`
   * @category models
   */
  export type Encoded = "None" | "Json" | "Text" | "Multipart" | "OctetStream"
}

/**
 * Response envelope encoding recorded on an inventoried operation
 *
 * @see {@link InventoryResponseEncoding.Encoded} for the input alternatives including `"JsonEntity"` and `"JsonQuery"`
 * @category models
 */
export const InventoryResponseEncoding = LiteralKit([
  "JsonEntity",
  "JsonQuery",
  "JsonReport",
  "JsonBatch",
  "JsonCdc",
  "JsonUpload",
  "JsonRaw",
  "PdfStream",
  "PlainText",
  "XmlEntitlements"
]).pipe(
  $I.annotate("InventoryResponseEncoding", {
    description: "Response envelope encoding recorded on an inventoried operation"
  })
)

export type InventoryResponseEncoding = typeof InventoryResponseEncoding.Type

export declare namespace InventoryResponseEncoding {
  /**
   * Encoded response encoding literal.
   *
   * @see {@link InventoryResponseEncoding} for the schema that distinguishes the cases including `"JsonEntity"` and `"JsonQuery"`
   * @category models
   */
  export type Encoded =
    | "JsonEntity"
    | "JsonQuery"
    | "JsonReport"
    | "JsonBatch"
    | "JsonCdc"
    | "JsonUpload"
    | "JsonRaw"
    | "PdfStream"
    | "PlainText"
    | "XmlEntitlements"
}

const sharedOperationWireFields = {
  operationId: S.NonEmptyString.pipe(S.annotateKey({ description: "Unique camelCase operation identifier" })),
  resource: S.NonEmptyString.pipe(
    S.annotateKey({ description: "Intuit resource name such as Invoice or BalanceSheet" })
  ),
  action: S.NonEmptyString.pipe(
    S.annotateKey({ description: "Canonical action name such as Create, Void or QueryReport" })
  ),
  group: InventoryOperationGroup.pipe(S.annotateKey({ description: "High-level operation category" })),
  title: S.NonEmptyString.pipe(S.annotateKey({ description: "Intuit documentation title for this operation" })),
  method: InventoryHttpMethod.pipe(S.annotateKey({ description: "HTTP method" })),
  path: S.NonEmptyString.pipe(S.annotateKey({ description: "Parameterized Intuit path template" })),
  staticQuery: S.Record(S.String, S.String).pipe(
    S.annotateKey({ description: "Fixed query parameters such as operation=delete" })
  ),
  sourceUrl: S.NonEmptyString.pipe(S.annotateKey({ description: "Official Intuit reference URL" })),
  requestEncoding: InventoryRequestEncoding.pipe(S.annotateKey({ description: "Request wire encoding" })),
  responseEncoding: InventoryResponseEncoding.pipe(S.annotateKey({ description: "Response wire encoding" })),
  envelopeKey: S.String.pipe(S.annotateKey({ description: "Intuit JSON envelope property name" })),
  supportsRequestId: S.Boolean.pipe(S.annotateKey({ description: "Whether Intuit documents requestid idempotency" })),
  requestIdMaxLength: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
    S.annotateKey({ description: "Maximum requestid length (50, 36 for batch, or 0)" })
  ),
  supportsPagination: S.Boolean.pipe(S.annotateKey({ description: "Whether query pagination applies" })),
  queryEntityName: S.String.pipe(S.annotateKey({ description: "Entity name used in SELECT * FROM <Entity> queries" })),
  prerequisites: OperationPrerequisites.pipe(
    S.annotateKey({ description: "Regional, subscription plan and company feature prerequisites" })
  )
}

/**
 * One canonical QuickBooks Online Accounting API operation in the pinned inventory
 *
 * @see {@link InventoryOperation.Encoded} for fields such as `operationId` and `resource`
 * @category models
 */
export class InventoryOperation extends S.Opaque<InventoryOperation, { readonly brand: unique symbol }>()(
  S.Struct({
    ...sharedOperationWireFields,
    reviewDate: S.NonEmptyString.pipe(
      S.annotateKey({ description: "ISO date when this entry was pinned and reviewed" })
    ),
    minorVersion: S.Int.check(S.isGreaterThanOrEqualTo(75)).pipe(
      S.annotateKey({ description: "Pinned Accounting API minor version" })
    ),
    allowEmptyEnvelope: S.Boolean.pipe(
      S.annotateKey({ description: "Whether delete responses may return only time without an entity key" })
    ),
    publicExport: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Exported symbol name in @beep/quickbooks-online/Operations" })
    ),
    streamExport: S.String.pipe(
      S.annotateKey({ description: "Optional lazy Stream export name for paginated query operations" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    contractTest: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Wire contract test identifier covering this operation" })
    )
  }).pipe(
    $I.annotate("InventoryOperation", {
      description: "One canonical QuickBooks Online Accounting API operation in the pinned inventory"
    })
  )
) {
  static readonly compositeKeyOf = (op: InventoryOperation): string =>
    `${op.resource}::${op.action}::${op.method}::${op.path}`
}

export declare namespace InventoryOperation {
  /**
   * Encoded inventoried operation entry.
   *
   * @see {@link InventoryOperation} for the schema that checks fields such as `operationId` and `resource`
   * @category models
   */
  export interface Encoded {
    readonly operationId: string
    readonly resource: string
    readonly action: string
    readonly group: InventoryOperationGroup.Encoded
    readonly title: string
    readonly method: InventoryHttpMethod.Encoded
    readonly path: string
    readonly staticQuery: { readonly [x: string]: string }
    readonly sourceUrl: string
    readonly reviewDate: string
    readonly minorVersion: number
    readonly requestEncoding: InventoryRequestEncoding.Encoded
    readonly responseEncoding: InventoryResponseEncoding.Encoded
    readonly envelopeKey: string
    readonly supportsRequestId: boolean
    readonly requestIdMaxLength: number
    readonly allowEmptyEnvelope: boolean
    readonly supportsPagination: boolean
    readonly queryEntityName: string
    readonly prerequisites: OperationPrerequisites.Encoded
    readonly publicExport: string
    readonly streamExport?: string
    readonly contractTest: string
  }
}

/**
 * Complete generated QuickBooks Online Accounting API operation inventory
 *
 * @see {@link OperationInventory.Encoded} for fields such as `minorVersion` and `reviewDate`
 * @category models
 */
export class OperationInventory extends S.Opaque<OperationInventory, { readonly brand: unique symbol }>()(
  S.Struct({
    minorVersion: S.Int.check(S.isGreaterThanOrEqualTo(75)).pipe(
      S.annotateKey({ description: "Pinned Intuit Accounting API minor version" })
    ),
    reviewDate: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Date the inventory was reviewed against Intuit docs" })
    ),
    resourceCount: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "Number of distinct Accounting API resources covered" })
    ),
    operationCount: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "Total number of canonical operations in the inventory" })
    ),
    operations: S.Array(InventoryOperation.pipe(S.annotateKey({ description: "One canonical operation entry" }))).pipe(
      S.annotateKey({ description: "Deterministically ordered list of all inventoried operations" })
    )
  }).pipe(
    $I.annotate("OperationInventory", {
      description: "Complete generated QuickBooks Online Accounting API operation inventory"
    }),
    withJsonText
  )
) {}

export declare namespace OperationInventory {
  /**
   * Encoded complete operation inventory.
   *
   * @see {@link OperationInventory} for the schema that checks fields such as `minorVersion` and `reviewDate`
   * @category models
   */
  export interface Encoded {
    readonly minorVersion: number
    readonly reviewDate: string
    readonly resourceCount: number
    readonly operationCount: number
    readonly operations: ReadonlyArray<InventoryOperation.Encoded>
  }
}

/**
 * Extra curated operation specification declared in a `CurationsFile`
 *
 * @see {@link CuratedExtraOperation.Encoded} for fields such as `operationId` and `resource`
 * @see {@link CurationsFile} for the file containing the extra operations
 * @category models
 */
export class CuratedExtraOperation extends S.Opaque<CuratedExtraOperation, { readonly brand: unique symbol }>()(
  S.Struct(sharedOperationWireFields).pipe(
    $I.annotate("CuratedExtraOperation", {
      description: "Extra curated operation specification declared in a `CurationsFile`"
    })
  )
) {}

export declare namespace CuratedExtraOperation {
  /**
   * Encoded curated extra operation.
   *
   * @see {@link CuratedExtraOperation} for the schema that checks fields such as `operationId` and `resource`
   * @category models
   */
  export interface Encoded {
    readonly operationId: string
    readonly resource: string
    readonly action: string
    readonly group: InventoryOperationGroup.Encoded
    readonly title: string
    readonly method: InventoryHttpMethod.Encoded
    readonly path: string
    readonly staticQuery: { readonly [x: string]: string }
    readonly sourceUrl: string
    readonly requestEncoding: InventoryRequestEncoding.Encoded
    readonly responseEncoding: InventoryResponseEncoding.Encoded
    readonly envelopeKey: string
    readonly supportsRequestId: boolean
    readonly requestIdMaxLength: number
    readonly supportsPagination: boolean
    readonly queryEntityName: string
    readonly prerequisites: OperationPrerequisites.Encoded
  }
}

/**
 * Documented curated corrections and prerequisites layered over Intuit's upstream reference JSON
 *
 * @see {@link CurationsFile.Encoded} for fields such as `minorVersion` and `reviewDate`
 * @category models
 */
export class CurationsFile extends S.Opaque<CurationsFile, { readonly brand: unique symbol }>()(
  S.Struct({
    minorVersion: S.Int.check(S.isGreaterThanOrEqualTo(75)).pipe(
      S.annotateKey({ description: "Pinned minor version" })
    ),
    reviewDate: S.NonEmptyString.pipe(S.annotateKey({ description: "Review date" })),
    baseDocUrl: S.NonEmptyString.pipe(S.annotateKey({ description: "Base Intuit entity documentation URL" })),
    reportDocUrl: S.NonEmptyString.pipe(S.annotateKey({ description: "Base Intuit report documentation URL" })),
    envelopeKeyOverrides: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Overrides mapping Intuit resource names to actual wire JSON envelope keys" })
    ),
    queryEntityOverrides: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Overrides mapping Intuit resource names to query SELECT entity names" })
    ),
    optionalDeleteEnvelopeEntities: S.Array(
      S.String.pipe(S.annotateKey({ description: "Resource name whose delete response may omit its entity key" }))
    ).pipe(S.annotateKey({ description: "Resources allowing empty delete response envelopes" })),
    queryResponseReadEntities: S.Array(
      S.String.pipe(S.annotateKey({ description: "Resource name whose read response may wrap in QueryResponse" }))
    ).pipe(S.annotateKey({ description: "Resources whose read endpoint may return QueryResponse" })),
    prerequisitesByResource: S.Record(S.String, OperationPrerequisites).pipe(
      S.annotateKey({ description: "Regional, subscription plan and feature prerequisites indexed by resource" })
    ),
    extraOperations: S.Array(
      CuratedExtraOperation.pipe(S.annotateKey({ description: "One extra curated operation" }))
    ).pipe(
      S.annotateKey({
        description: "Additional documented operations not listed under a single entity in EntityJsonObject"
      })
    )
  }).pipe(
    $I.annotate("CurationsFile", {
      description: "Documented curated corrections and prerequisites layered over Intuit's upstream reference JSON"
    }),
    withJsonText
  )
) {}

export declare namespace CurationsFile {
  /**
   * Encoded curations file.
   *
   * @see {@link CurationsFile} for the schema that checks fields such as `minorVersion` and `reviewDate`
   * @category models
   */
  export interface Encoded {
    readonly minorVersion: number
    readonly reviewDate: string
    readonly baseDocUrl: string
    readonly reportDocUrl: string
    readonly envelopeKeyOverrides: { readonly [x: string]: string }
    readonly queryEntityOverrides: { readonly [x: string]: string }
    readonly optionalDeleteEnvelopeEntities: ReadonlyArray<string>
    readonly queryResponseReadEntities: ReadonlyArray<string>
    readonly prerequisitesByResource: { readonly [x: string]: OperationPrerequisites.Encoded }
    readonly extraOperations: ReadonlyArray<CuratedExtraOperation.Encoded>
  }
}

/**
 * Finding emitted by QuickBooks Online coverage or drift checks
 *
 * @see {@link QuickBooksCheckFinding.Encoded} for the `code` and `message` fields
 * @category models
 */
export class QuickBooksCheckFinding extends S.Opaque<QuickBooksCheckFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.NonEmptyString.pipe(S.annotateKey({ description: "Machine-readable finding code" })),
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "Human-readable diagnostic sentence" }))
  }).pipe(
    $I.annotate("QuickBooksCheckFinding", {
      description: "Finding emitted by QuickBooks Online coverage or drift checks"
    })
  )
) {}

export declare namespace QuickBooksCheckFinding {
  /**
   * Encoded check finding.
   *
   * @see {@link QuickBooksCheckFinding} for the schema that checks the `code` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly code: string
    readonly message: string
  }
}
