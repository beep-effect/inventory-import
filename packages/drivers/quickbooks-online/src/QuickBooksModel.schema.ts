/**
 * Shared QuickBooks Online Accounting API v3 data models, envelopes, query pages, reports, batch, CDC, attachments and entitlements.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { MinorVersion, SyncRevision } from "./QuickBooksConfig.config.ts"
import { QuickBooksFault } from "./QuickBooksError.errors.ts"
import { $I } from "./internal/identity.ts"

const responseMetadataFields = {
  time: S.String.pipe(
    S.annotateKey({ description: "Intuit response timestamp string when supplied" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  ),
  intuitTid: S.String.pipe(
    S.annotateKey({ description: "Intuit transaction identifier from the intuit_tid response header" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  )
}

/**
 * Open JSON object record for QuickBooks Online entity payloads and report structures
 *
 * @see {@link QuickBooksJsonRecord.Encoded} for a string-keyed record of unknown values
 * @category models
 */
export const QuickBooksJsonRecord = S.Record(S.String, S.Unknown).pipe(
  $I.annotate("QuickBooksJsonRecord", {
    description: "Open JSON object record for QuickBooks Online entity payloads and report structures"
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    is: S.is(schema)
  }))
)

export type QuickBooksJsonRecord = typeof QuickBooksJsonRecord.Type

export declare namespace QuickBooksJsonRecord {
  /**
   * Encoded open JSON object record.
   *
   * @see {@link QuickBooksJsonRecord} for the schema that checks a string-keyed record of unknown values
   * @category models
   */
  export type Encoded = { readonly [x: string]: unknown }
}

/**
 * Per-call QuickBooks Online request options including idempotency requestid and minor version override
 *
 * @see {@link QuickBooksRequestOptions.Encoded} for fields such as `requestId` and `minorVersion`
 * @category models
 */
export class QuickBooksRequestOptions extends S.Opaque<QuickBooksRequestOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    requestId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Caller-supplied idempotency key sent as the requestid query parameter" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    minorVersion: MinorVersion.pipe(
      S.annotateKey({ description: "Optional per-call minorversion override" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    extraQuery: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Additional query parameters appended to the request URL" }),
      S.withConstructorDefault(Effect.succeed<R.ReadonlyRecord<string, string>>(R.empty<string, string>())),
      S.withDecodingDefaultTypeKey(Effect.succeed<R.ReadonlyRecord<string, string>>(R.empty<string, string>()))
    )
  }).pipe(
    $I.annotate("QuickBooksRequestOptions", {
      description:
        "Per-call QuickBooks Online request options including idempotency requestid and minor version override"
    })
  )
) {
  static readonly empty: QuickBooksRequestOptions = QuickBooksRequestOptions.make({})
}

export declare namespace QuickBooksRequestOptions {
  /**
   * Encoded per-call request options.
   *
   * @see {@link QuickBooksRequestOptions} for the schema that checks fields such as `requestId` and `minorVersion`
   * @category models
   */
  export interface Encoded {
    readonly requestId?: string
    readonly minorVersion?: MinorVersion.Encoded
    readonly extraQuery?: { readonly [x: string]: string }
  }
}

/**
 * Standard Intuit entity reference pointing to another record by value and optional display name
 *
 * @see {@link QuickBooksRef.Encoded} for fields such as `value` and `name`
 * @category models
 */
export class QuickBooksRef extends S.Opaque<QuickBooksRef, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.NonEmptyString.pipe(S.annotateKey({ description: "Referenced QuickBooks entity identifier" })),
    name: S.String.pipe(
      S.annotateKey({ description: "Optional display name of the referenced entity" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    type: S.String.pipe(
      S.annotateKey({ description: "Optional entity type discriminator such as Invoice or Customer" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("QuickBooksRef", {
      description: "Standard Intuit entity reference pointing to another record by value and optional display name"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksRef {
  /**
   * Encoded Intuit entity reference.
   *
   * @see {@link QuickBooksRef} for the schema that checks fields such as `value` and `name`
   * @category models
   */
  export interface Encoded {
    readonly value: string
    readonly name?: string
    readonly type?: string
  }
}

/**
 * Audit timestamps attached by QuickBooks Online to entities
 *
 * @see {@link QuickBooksMetaData.Encoded} for the `CreateTime` and `LastUpdatedTime` fields
 * @category models
 */
export class QuickBooksMetaData extends S.Opaque<QuickBooksMetaData, { readonly brand: unique symbol }>()(
  S.Struct({
    CreateTime: S.String.pipe(
      S.annotateKey({ description: "ISO-8601 timestamp when the entity was created in QuickBooks Online" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    LastUpdatedTime: S.String.pipe(
      S.annotateKey({ description: "ISO-8601 timestamp when the entity was last updated in QuickBooks Online" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("QuickBooksMetaData", { description: "Audit timestamps attached by QuickBooks Online to entities" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksMetaData {
  /**
   * Encoded Intuit metadata timestamps.
   *
   * @see {@link QuickBooksMetaData} for the schema that checks the `CreateTime` and `LastUpdatedTime` fields
   * @category models
   */
  export interface Encoded {
    readonly CreateTime?: string
    readonly LastUpdatedTime?: string
  }
}

/**
 * Unwrapped QuickBooks Online entity response with Intuit server timestamp and transaction identifier
 *
 * @see {@link QuickBooksEntityEnvelope.Encoded} for fields such as `envelopeKey` and `entity`
 * @category models
 */
export class QuickBooksEntityEnvelope extends S.Opaque<QuickBooksEntityEnvelope, { readonly brand: unique symbol }>()(
  S.Struct({
    envelopeKey: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Intuit JSON envelope property name such as CompanyInfo or Invoice" })
    ),
    entity: QuickBooksJsonRecord.pipe(S.annotateKey({ description: "Decoded entity JSON payload returned by Intuit" })),
    ...responseMetadataFields
  }).pipe(
    $I.annotate("QuickBooksEntityEnvelope", {
      description: "Unwrapped QuickBooks Online entity response with Intuit server timestamp and transaction identifier"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksEntityEnvelope {
  /**
   * Encoded unwrapped entity envelope.
   *
   * @see {@link QuickBooksEntityEnvelope} for the schema that checks fields such as `envelopeKey` and `entity`
   * @category models
   */
  export interface Encoded {
    readonly envelopeKey: string
    readonly entity: QuickBooksJsonRecord.Encoded
    readonly time?: string
    readonly intuitTid?: string
  }
}

/**
 * Decoded QuickBooks Online CompanyInfo record returned by read, query and update operations
 *
 * @see {@link QuickBooksCompanyInfo.Encoded} for fields such as `Id` and `SyncToken`
 * @category models
 */
export class QuickBooksCompanyInfo extends S.Opaque<QuickBooksCompanyInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    Id: S.NonEmptyString.pipe(S.annotateKey({ description: "CompanyInfo identifier" })),
    SyncToken: SyncRevision.pipe(S.annotateKey({ description: "Optimistic locking revision token" })),
    CompanyName: S.String.pipe(S.annotateKey({ description: "Company display name" })),
    LegalName: S.String.pipe(
      S.annotateKey({ description: "Legal company name when configured" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    Country: S.String.pipe(
      S.annotateKey({ description: "Company country code such as US or GB" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    FiscalYearStartMonth: S.String.pipe(
      S.annotateKey({ description: "Fiscal year start month name" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    DefaultTimeZone: S.String.pipe(
      S.annotateKey({ description: "Company default time zone added in minor version 75" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    domain: S.String.pipe(
      S.annotateKey({ description: "Intuit domain marker such as QBO" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    MetaData: QuickBooksMetaData.pipe(
      S.annotateKey({ description: "Audit timestamps for CompanyInfo" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    raw: QuickBooksJsonRecord.pipe(
      S.annotateKey({ description: "Complete raw CompanyInfo fields preserved for full updates" }),
      S.withConstructorDefault(Effect.succeed<QuickBooksJsonRecord>(R.empty<string, unknown>())),
      S.withDecodingDefaultTypeKey(Effect.succeed<QuickBooksJsonRecord>(R.empty<string, unknown>()))
    )
  }).pipe(
    $I.annotate("QuickBooksCompanyInfo", {
      description: "Decoded QuickBooks Online CompanyInfo record returned by read, query and update operations"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksCompanyInfo {
  /**
   * Encoded CompanyInfo record.
   *
   * @see {@link QuickBooksCompanyInfo} for the schema that checks fields such as `Id` and `SyncToken`
   * @category models
   */
  export interface Encoded {
    readonly Id: string
    readonly SyncToken: string
    readonly CompanyName: string
    readonly LegalName?: string
    readonly Country?: string
    readonly FiscalYearStartMonth?: string
    readonly DefaultTimeZone?: string
    readonly domain?: string
    readonly MetaData?: QuickBooksMetaData.Encoded
    readonly raw?: QuickBooksJsonRecord.Encoded
  }
}

const emptyRecordsEffect = Effect.succeed<ReadonlyArray<QuickBooksJsonRecord>>([])

/**
 * One decoded page from QuickBooks Online's QueryResponse envelope
 *
 * @see {@link QuickBooksQueryPage.Encoded} for fields such as `entityName` and `items`
 * @category models
 */
export class QuickBooksQueryPage extends S.Opaque<QuickBooksQueryPage, { readonly brand: unique symbol }>()(
  S.Struct({
    entityName: S.String.pipe(
      S.annotateKey({ description: "Entity key returned inside QueryResponse, empty on count or empty queries" }),
      S.withConstructorDefault(Effect.succeed("")),
      S.withDecodingDefaultTypeKey(Effect.succeed(""))
    ),
    items: S.Array(
      QuickBooksJsonRecord.pipe(S.annotateKey({ description: "One entity record returned in the query page" }))
    ).pipe(
      S.annotateKey({ description: "Entity records returned on this page" }),
      S.withConstructorDefault(emptyRecordsEffect),
      S.withDecodingDefaultTypeKey(emptyRecordsEffect)
    ),
    startPosition: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "1-based starting index of this page when reported" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    maxResults: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Count of items returned on this page when reported" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    totalCount: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Total matching record count when returned by COUNT(*) or entity queries" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ...responseMetadataFields
  }).pipe(
    $I.annotate("QuickBooksQueryPage", {
      description: "One decoded page from QuickBooks Online's QueryResponse envelope"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksQueryPage {
  /**
   * Encoded QueryResponse page.
   *
   * @see {@link QuickBooksQueryPage} for the schema that checks fields such as `entityName` and `items`
   * @category models
   */
  export interface Encoded {
    readonly entityName?: string
    readonly items?: ReadonlyArray<QuickBooksJsonRecord.Encoded>
    readonly startPosition?: number
    readonly maxResults?: number
    readonly totalCount?: number
    readonly time?: string
    readonly intuitTid?: string
  }
}

/**
 * Decoded QuickBooks Online financial report response containing Header, Columns and Rows
 *
 * @see {@link QuickBooksReportResponse.Encoded} for fields such as `reportName` and `header`
 * @category models
 */
export class QuickBooksReportResponse extends S.Opaque<QuickBooksReportResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    reportName: S.String.pipe(
      S.annotateKey({ description: "ReportName reported in Header when available" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    header: QuickBooksJsonRecord.pipe(S.annotateKey({ description: "Decoded report Header object" })),
    columns: QuickBooksJsonRecord.pipe(
      S.annotateKey({ description: "Decoded report Columns object" }),
      S.withConstructorDefault(Effect.succeed<QuickBooksJsonRecord>(R.empty<string, unknown>())),
      S.withDecodingDefaultTypeKey(Effect.succeed<QuickBooksJsonRecord>(R.empty<string, unknown>()))
    ),
    rows: QuickBooksJsonRecord.pipe(
      S.annotateKey({ description: "Decoded report Rows hierarchy" }),
      S.withConstructorDefault(Effect.succeed<QuickBooksJsonRecord>(R.empty<string, unknown>())),
      S.withDecodingDefaultTypeKey(Effect.succeed<QuickBooksJsonRecord>(R.empty<string, unknown>()))
    ),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier from the intuit_tid response header" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("QuickBooksReportResponse", {
      description: "Decoded QuickBooks Online financial report response containing Header, Columns and Rows"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksReportResponse {
  /**
   * Encoded financial report response.
   *
   * @see {@link QuickBooksReportResponse} for the schema that checks fields such as `reportName` and `header`
   * @category models
   */
  export interface Encoded {
    readonly reportName?: string
    readonly header: QuickBooksJsonRecord.Encoded
    readonly columns?: QuickBooksJsonRecord.Encoded
    readonly rows?: QuickBooksJsonRecord.Encoded
    readonly intuitTid?: string
  }
}

/**
 * One item in a QuickBooks Online Batch request payload
 *
 * @see {@link QuickBooksBatchItemRequest.Encoded} for the `bId` and `payload` fields
 * @category models
 */
export class QuickBooksBatchItemRequest extends S.Opaque<
  QuickBooksBatchItemRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    bId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Caller batch item correlation identifier (max 10 chars when requestid is set)" })
    ),
    payload: QuickBooksJsonRecord.pipe(
      S.annotateKey({ description: "Batch item fields such as operation + entity payload, Query or optionsData" })
    )
  }).pipe(
    $I.annotate("QuickBooksBatchItemRequest", {
      description: "One item in a QuickBooks Online Batch request payload"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksBatchItemRequest {
  /**
   * Encoded batch item request.
   *
   * @see {@link QuickBooksBatchItemRequest} for the schema that checks the `bId` and `payload` fields
   * @category models
   */
  export interface Encoded {
    readonly bId: string
    readonly payload: QuickBooksJsonRecord.Encoded
  }
}

/**
 * Discriminator for one batch item outcome
 *
 * @see {@link BatchItemOutcomeKind.Encoded} for the input alternatives `"Succeeded"` and `"Failed"`
 * @category models
 */
export const BatchItemOutcomeKind = LiteralKit(["Succeeded", "Failed"]).pipe(
  $I.annotate("BatchItemOutcomeKind", { description: "Discriminator for one batch item outcome" })
)

export type BatchItemOutcomeKind = typeof BatchItemOutcomeKind.Type

export declare namespace BatchItemOutcomeKind {
  /**
   * Encoded batch item outcome kind.
   *
   * @see {@link BatchItemOutcomeKind} for the schema that distinguishes the cases `"Succeeded"` and `"Failed"`
   * @category models
   */
  export type Encoded = "Succeeded" | "Failed"
}

/**
 * Successful batch item response payload keyed by its batch identifier
 *
 * @see {@link BatchItemSucceeded.Encoded} for fields such as `kind` and `bId`
 * @category models
 */
export class BatchItemSucceeded extends S.Opaque<BatchItemSucceeded, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Succeeded"),
    bId: S.String.pipe(S.annotateKey({ description: "Batch item correlation identifier" })),
    payload: QuickBooksJsonRecord.pipe(S.annotateKey({ description: "Entity or QueryResponse payload for this item" }))
  }).pipe(
    $I.annotate("BatchItemSucceeded", {
      description: "Successful batch item response payload keyed by its batch identifier"
    })
  )
) {}

export declare namespace BatchItemSucceeded {
  /**
   * Encoded succeeded batch item.
   *
   * @see {@link BatchItemSucceeded} for the schema that checks fields such as `kind` and `bId`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Succeeded"
    readonly bId: string
    readonly payload: QuickBooksJsonRecord.Encoded
  }
}

/**
 * Failed batch item carrying the per-item Intuit Fault without discarding sibling successes
 *
 * @see {@link BatchItemFailed.Encoded} for fields such as `kind` and `bId`
 * @category models
 */
export class BatchItemFailed extends S.Opaque<BatchItemFailed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Failed"),
    bId: S.String.pipe(S.annotateKey({ description: "Batch item correlation identifier" })),
    fault: QuickBooksFault.pipe(S.annotateKey({ description: "Structured Intuit Fault for this failed batch item" }))
  }).pipe(
    $I.annotate("BatchItemFailed", {
      description: "Failed batch item carrying the per-item Intuit Fault without discarding sibling successes"
    })
  )
) {}

export declare namespace BatchItemFailed {
  /**
   * Encoded failed batch item.
   *
   * @see {@link BatchItemFailed} for the schema that checks fields such as `kind` and `bId`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Failed"
    readonly bId: string
    readonly fault: QuickBooksFault.Encoded
  }
}

/**
 * Tagged union of a batch item outcome preserving partial batch failures alongside successes
 *
 * @see {@link QuickBooksBatchItemOutcome.Encoded} for the input alternatives `BatchItemSucceeded.Encoded` and `BatchItemFailed.Encoded`
 * @category models
 */
export const QuickBooksBatchItemOutcome = BatchItemOutcomeKind.mapMembers(() =>
  Tuple.make(BatchItemSucceeded, BatchItemFailed)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("QuickBooksBatchItemOutcome", {
    description: "Tagged union of a batch item outcome preserving partial batch failures alongside successes"
  })
)

export type QuickBooksBatchItemOutcome = typeof QuickBooksBatchItemOutcome.Type

export declare namespace QuickBooksBatchItemOutcome {
  /**
   * Encoded batch item outcome union.
   *
   * @see {@link QuickBooksBatchItemOutcome} for the schema that distinguishes the cases `BatchItemSucceeded.Encoded` and `BatchItemFailed.Encoded`
   * @category models
   */
  export type Encoded = BatchItemSucceeded.Encoded | BatchItemFailed.Encoded
}

/**
 * Decoded QuickBooks Online Batch response preserving per-item successes and partial failures
 *
 * @see {@link QuickBooksBatchResponse.Encoded} for fields such as `items` and `time`
 * @category models
 */
export class QuickBooksBatchResponse extends S.Opaque<QuickBooksBatchResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Array(QuickBooksBatchItemOutcome.pipe(S.annotateKey({ description: "One batch item outcome" }))).pipe(
      S.annotateKey({ description: "Ordered outcomes matching BatchItemResponse entries" })
    ),
    ...responseMetadataFields
  }).pipe(
    $I.annotate("QuickBooksBatchResponse", {
      description: "Decoded QuickBooks Online Batch response preserving per-item successes and partial failures"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksBatchResponse {
  /**
   * Encoded Batch response.
   *
   * @see {@link QuickBooksBatchResponse} for the schema that checks fields such as `items` and `time`
   * @category models
   */
  export interface Encoded {
    readonly items: ReadonlyArray<QuickBooksBatchItemOutcome.Encoded>
    readonly time?: string
    readonly intuitTid?: string
  }
}

/**
 * Decoded Change Data Capture response grouping changed entities returned by Intuit
 *
 * @see {@link QuickBooksCdcResponse.Encoded} for fields such as `queryResponses` and `time`
 * @category models
 */
export class QuickBooksCdcResponse extends S.Opaque<QuickBooksCdcResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    queryResponses: S.Array(
      QuickBooksJsonRecord.pipe(S.annotateKey({ description: "One QueryResponse block inside CDCResponse" }))
    ).pipe(S.annotateKey({ description: "All QueryResponse buckets returned by Change Data Capture" })),
    ...responseMetadataFields
  }).pipe(
    $I.annotate("QuickBooksCdcResponse", {
      description: "Decoded Change Data Capture response grouping changed entities returned by Intuit"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksCdcResponse {
  /**
   * Encoded Change Data Capture response.
   *
   * @see {@link QuickBooksCdcResponse} for the schema that checks fields such as `queryResponses` and `time`
   * @category models
   */
  export interface Encoded {
    readonly queryResponses: ReadonlyArray<QuickBooksJsonRecord.Encoded>
    readonly time?: string
    readonly intuitTid?: string
  }
}

/**
 * One binary file part with optional Attachable metadata for multipart attachment upload
 *
 * @see {@link QuickBooksAttachableUploadPart.Encoded} for fields such as `fileName` and `contentType`
 * @category models
 */
export class QuickBooksAttachableUploadPart extends S.Opaque<
  QuickBooksAttachableUploadPart,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileName: S.NonEmptyString.pipe(S.annotateKey({ description: "Original file name sent in the multipart form" })),
    contentType: S.NonEmptyString.pipe(S.annotateKey({ description: "MIME content type of the uploaded file" })),
    bytes: S.Uint8Array.pipe(S.annotateKey({ description: "Raw binary bytes of the uploaded attachment" })),
    metadata: QuickBooksJsonRecord.pipe(
      S.annotateKey({ description: "Optional Attachable metadata JSON part linked to this file" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("QuickBooksAttachableUploadPart", {
      description: "One binary file part with optional Attachable metadata for multipart attachment upload"
    })
  )
) {}

export declare namespace QuickBooksAttachableUploadPart {
  /**
   * Encoded multipart upload part.
   *
   * @see {@link QuickBooksAttachableUploadPart} for the schema that checks fields such as `fileName` and `contentType`
   * @category models
   */
  export interface Encoded {
    readonly fileName: string
    readonly contentType: string
    readonly bytes: Uint8Array
    readonly metadata?: QuickBooksJsonRecord.Encoded
  }
}

/**
 * Discriminator for one uploaded attachment outcome
 *
 * @see {@link UploadOutcomeKind.Encoded} for the input alternatives `"Uploaded"` and `"Failed"`
 * @category models
 */
export const UploadOutcomeKind = LiteralKit(["Uploaded", "Failed"]).pipe(
  $I.annotate("UploadOutcomeKind", { description: "Discriminator for one uploaded attachment outcome" })
)

export type UploadOutcomeKind = typeof UploadOutcomeKind.Type

export declare namespace UploadOutcomeKind {
  /**
   * Encoded upload outcome discriminator.
   *
   * @see {@link UploadOutcomeKind} for the schema that distinguishes the cases `"Uploaded"` and `"Failed"`
   * @category models
   */
  export type Encoded = "Uploaded" | "Failed"
}

/**
 * Successfully uploaded Attachable entry returned inside AttachableResponse
 *
 * @see {@link UploadItemSucceeded.Encoded} for the `kind` and `attachable` fields
 * @category models
 */
export class UploadItemSucceeded extends S.Opaque<UploadItemSucceeded, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Uploaded"),
    attachable: QuickBooksJsonRecord.pipe(S.annotateKey({ description: "Created Attachable record" }))
  }).pipe(
    $I.annotate("UploadItemSucceeded", {
      description: "Successfully uploaded Attachable entry returned inside AttachableResponse"
    })
  )
) {}

export declare namespace UploadItemSucceeded {
  /**
   * Encoded uploaded attachable item.
   *
   * @see {@link UploadItemSucceeded} for the schema that checks the `kind` and `attachable` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Uploaded"
    readonly attachable: QuickBooksJsonRecord.Encoded
  }
}

/**
 * Failed attachment upload entry carrying its Intuit Fault
 *
 * @see {@link UploadItemFailed.Encoded} for the `kind` and `fault` fields
 * @category models
 */
export class UploadItemFailed extends S.Opaque<UploadItemFailed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Failed"),
    fault: QuickBooksFault.pipe(S.annotateKey({ description: "Structured Intuit Fault for this failed upload part" }))
  }).pipe(
    $I.annotate("UploadItemFailed", {
      description: "Failed attachment upload entry carrying its Intuit Fault"
    })
  )
) {}

export declare namespace UploadItemFailed {
  /**
   * Encoded failed upload item.
   *
   * @see {@link UploadItemFailed} for the schema that checks the `kind` and `fault` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Failed"
    readonly fault: QuickBooksFault.Encoded
  }
}

/**
 * Tagged union for one multipart attachment upload outcome
 *
 * @see {@link QuickBooksUploadItemOutcome.Encoded} for the input alternatives `UploadItemSucceeded.Encoded` and `UploadItemFailed.Encoded`
 * @category models
 */
export const QuickBooksUploadItemOutcome = UploadOutcomeKind.mapMembers(() =>
  Tuple.make(UploadItemSucceeded, UploadItemFailed)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("QuickBooksUploadItemOutcome", {
    description: "Tagged union for one multipart attachment upload outcome"
  })
)

export type QuickBooksUploadItemOutcome = typeof QuickBooksUploadItemOutcome.Type

export declare namespace QuickBooksUploadItemOutcome {
  /**
   * Encoded upload item outcome union.
   *
   * @see {@link QuickBooksUploadItemOutcome} for the schema that distinguishes the cases `UploadItemSucceeded.Encoded` and `UploadItemFailed.Encoded`
   * @category models
   */
  export type Encoded = UploadItemSucceeded.Encoded | UploadItemFailed.Encoded
}

/**
 * Decoded response from POST /v3/company/{realmId}/upload
 *
 * @see {@link QuickBooksAttachableUploadResponse.Encoded} for fields such as `items` and `time`
 * @category models
 */
export class QuickBooksAttachableUploadResponse extends S.Opaque<
  QuickBooksAttachableUploadResponse,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    items: S.Array(QuickBooksUploadItemOutcome.pipe(S.annotateKey({ description: "One uploaded file outcome" }))).pipe(
      S.annotateKey({ description: "Ordered AttachableResponse entries" })
    ),
    ...responseMetadataFields
  }).pipe(
    $I.annotate("QuickBooksAttachableUploadResponse", {
      description: "Decoded response from POST /v3/company/{realmId}/upload"
    })
  )
) {}

export declare namespace QuickBooksAttachableUploadResponse {
  /**
   * Encoded multipart upload response.
   *
   * @see {@link QuickBooksAttachableUploadResponse} for the schema that checks fields such as `items` and `time`
   * @category models
   */
  export interface Encoded {
    readonly items: ReadonlyArray<QuickBooksUploadItemOutcome.Encoded>
    readonly time?: string
    readonly intuitTid?: string
  }
}

/**
 * One feature entitlement flag returned by the QuickBooks Online Entitlements endpoint
 *
 * @see {@link QuickBooksEntitlementEntry.Encoded} for fields such as `id` and `name`
 * @category models
 */
export class QuickBooksEntitlementEntry extends S.Opaque<
  QuickBooksEntitlementEntry,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "Intuit entitlement identifier" })),
    name: S.String.pipe(S.annotateKey({ description: "Entitlement feature display name" })),
    term: S.String.pipe(S.annotateKey({ description: "Entitlement status term such as On or Off" }))
  }).pipe(
    $I.annotate("QuickBooksEntitlementEntry", {
      description: "One feature entitlement flag returned by the QuickBooks Online Entitlements endpoint"
    })
  )
) {}

export declare namespace QuickBooksEntitlementEntry {
  /**
   * Encoded entitlement entry.
   *
   * @see {@link QuickBooksEntitlementEntry} for the schema that checks fields such as `id` and `name`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly name: string
    readonly term: string
  }
}

/**
 * One subscription threshold entry returned by the QuickBooks Online Entitlements endpoint
 *
 * @see {@link QuickBooksEntitlementThreshold.Encoded} for fields such as `name` and `limit`
 * @category models
 */
export class QuickBooksEntitlementThreshold extends S.Opaque<
  QuickBooksEntitlementThreshold,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "Threshold key such as ACCOUNTS or USERS" })),
    limit: S.Int.pipe(S.annotateKey({ description: "Configured subscription cap" })),
    enforced: S.Boolean.pipe(S.annotateKey({ description: "Whether Intuit enforces this threshold" })),
    currentCount: S.Int.pipe(S.annotateKey({ description: "Current usage count in the company" })),
    aboveThreshold: S.Boolean.pipe(S.annotateKey({ description: "Whether currentCount exceeds limit" }))
  }).pipe(
    $I.annotate("QuickBooksEntitlementThreshold", {
      description: "One subscription threshold entry returned by the QuickBooks Online Entitlements endpoint"
    })
  )
) {}

export declare namespace QuickBooksEntitlementThreshold {
  /**
   * Encoded entitlement threshold.
   *
   * @see {@link QuickBooksEntitlementThreshold} for the schema that checks fields such as `name` and `limit`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly limit: number
    readonly enforced: boolean
    readonly currentCount: number
    readonly aboveThreshold: boolean
  }
}

const emptyEntitlementsEffect = Effect.succeed<ReadonlyArray<QuickBooksEntitlementEntry>>([])
const emptyThresholdsEffect = Effect.succeed<ReadonlyArray<QuickBooksEntitlementThreshold>>([])

/**
 * Decoded response from GET /entitlements/v3/{realmId}
 *
 * @see {@link QuickBooksEntitlementsResponse.Encoded} for fields such as `qboCompany` and `planName`
 * @category models
 */
export class QuickBooksEntitlementsResponse extends S.Opaque<
  QuickBooksEntitlementsResponse,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    qboCompany: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the realm is a QuickBooks Online company" }),
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true))
    ),
    planName: S.String.pipe(
      S.annotateKey({ description: "Subscription SKU plan name" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    maxUsers: S.Int.pipe(
      S.annotateKey({ description: "Maximum seats included in the plan" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    currentUsers: S.Int.pipe(
      S.annotateKey({ description: "Current active users on the company" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    daysRemainingTrial: S.Int.pipe(
      S.annotateKey({ description: "Remaining trial days" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    entitlements: S.Array(
      QuickBooksEntitlementEntry.pipe(S.annotateKey({ description: "One feature entitlement" }))
    ).pipe(
      S.annotateKey({ description: "Feature entitlement flags enabled on the company" }),
      S.withConstructorDefault(emptyEntitlementsEffect),
      S.withDecodingDefaultTypeKey(emptyEntitlementsEffect)
    ),
    thresholds: S.Array(
      QuickBooksEntitlementThreshold.pipe(S.annotateKey({ description: "One subscription threshold" }))
    ).pipe(
      S.annotateKey({ description: "Subscription usage thresholds" }),
      S.withConstructorDefault(emptyThresholdsEffect),
      S.withDecodingDefaultTypeKey(emptyThresholdsEffect)
    ),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier from the intuit_tid response header" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("QuickBooksEntitlementsResponse", {
      description: "Decoded response from GET /entitlements/v3/{realmId}"
    })
  )
) {}

export declare namespace QuickBooksEntitlementsResponse {
  /**
   * Encoded entitlements response.
   *
   * @see {@link QuickBooksEntitlementsResponse} for the schema that checks fields such as `qboCompany` and `planName`
   * @category models
   */
  export interface Encoded {
    readonly qboCompany?: boolean
    readonly planName?: string
    readonly maxUsers?: number
    readonly currentUsers?: number
    readonly daysRemainingTrial?: number
    readonly entitlements?: ReadonlyArray<QuickBooksEntitlementEntry.Encoded>
    readonly thresholds?: ReadonlyArray<QuickBooksEntitlementThreshold.Encoded>
    readonly intuitTid?: string
  }
}

/**
 * Temporary signed download URL returned by GET /v3/company/{realmId}/download/{attachableId}
 *
 * @see {@link QuickBooksDownloadLink.Encoded} for the `url` and `intuitTid` fields
 * @category models
 */
export class QuickBooksDownloadLink extends S.Opaque<QuickBooksDownloadLink, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.NonEmptyString.pipe(S.annotateKey({ description: "Temporary signed download URL returned by Intuit" })),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier from the intuit_tid response header" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("QuickBooksDownloadLink", {
      description: "Temporary signed download URL returned by GET /v3/company/{realmId}/download/{attachableId}"
    })
  )
) {}

export declare namespace QuickBooksDownloadLink {
  /**
   * Encoded temporary download link response.
   *
   * @see {@link QuickBooksDownloadLink} for the schema that checks the `url` and `intuitTid` fields
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly intuitTid?: string
  }
}
