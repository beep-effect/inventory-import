/**
 * Effect service for Microsoft Graph `v1.0` driver calls.
 *
 * **Details**
 *
 * The driver uses raw Graph REST requests through `effect/http`,
 * decodes every JSON payload with `effect/Schema`, and records only technical
 * counts/sizes in spans. It never logs tokens, mail bodies, file bytes, or
 * document content.
 *
 * Two lanes share the verbs. The delegated lane is read-only by scope. The
 * app-only lane adds mailbox writes (calendar events, categories, mail drafts
 * with attachments, and sending a draft); it never uses `/me` routes, and a
 * create or send that may or may not have reached Graph fails as
 * `"AmbiguousWrite"` instead of being replayed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, flow, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Base64 from "effect/encoding/Base64"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { LiteralKit } from "@beep/schema/LiteralKit"
import type { LocalDate } from "@beep/schema/LocalDate"
import { addDays } from "@beep/schema/LocalDate"
import { withStatics } from "@beep/schema/SchemaUtils"
import { URLStr } from "@beep/schema/URL"
import { getSomesStruct } from "@beep/utils/Option"

import type { M365AppOnlyConfigInput } from "./M365.config.ts"
import { M365ConfigInput, resolveM365Config } from "./M365.config.ts"
import { M365Error, M365ErrorReason } from "./M365.errors.ts"
import type { M365AuthShape, M365DelegatedAuthOptions } from "./M365Auth.service.ts"
import { M365Auth } from "./M365Auth.service.ts"
import {
  GraphAttachment,
  GraphBodyContentType,
  GraphCategoryColor,
  GraphCollection,
  GraphContact,
  GraphContactFolder,
  GraphContactProperty,
  GraphDrive,
  GraphDriveItem,
  GraphDriveItemVersion,
  GraphEvent,
  GraphEventShowAs,
  GraphListItem,
  GraphMailFolder,
  GraphMessage,
  GraphMessageAuthoredText,
  GraphOutlookCategory,
  GraphSite
} from "./M365Graph.schema.ts"
import { $I } from "./internal/identity.ts"

const PosInt = S.Int.check(S.isGreaterThan(0)).pipe(
  $I.annotate("PosInt", {
    description: "An integer greater than zero."
  })
)

const QueryValue = S.Union([S.Finite, S.String]).pipe(
  $I.annotate("QueryValue", {
    description: "Scalar Microsoft Graph query-parameter value."
  })
)

const QueryParam = S.Tuple([S.String, S.Option(QueryValue)]).pipe(
  $I.annotate("QueryParam", {
    description: "Microsoft Graph query-parameter key paired with its optional scalar value."
  })
)
type QueryParam = typeof QueryParam.Type

const NO_PARAMS: ReadonlyArray<QueryParam> = []

const encodeScopesCsv = (scopes: ReadonlyArray<string>): string => A.join(scopes, ",")

// Each comma-separated entry is trimmed by `S.Trim`; the entries left empty are dropped before the scopes decode.
const M365ScopesFromCsv = S.String.pipe(
  S.decodeTo(M365ConfigInput.fields.scopes, {
    decode: SchemaGetter.transformEffect((value) =>
      S.decodeEffect(S.Array(S.Trim))(Str.split(",")(value)).pipe(
        Effect.map(A.filter(Str.isNonEmpty)),
        Effect.flatMap(S.decodeUnknownEffect(M365ConfigInput.fields.scopes)),
        Effect.mapError((error) => error.issue)
      )
    ),
    encode: SchemaGetter.transform(encodeScopesCsv)
  }),
  $I.annotate("M365ScopesFromCsv", {
    description: "Comma-delimited M365 scope environment value decoded to non-empty scope entries."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

const RetryAfterSeconds = S.FiniteFromString.pipe(
  S.decodeTo(S.Natural),
  $I.annotate("RetryAfterSeconds", {
    description: "A `Retry-After` header given as a whole number of seconds; an HTTP-date form does not decode."
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const CategoryNameKey = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("CategoryNameKey", {
    description:
      "An Outlook master-category name without edge whitespace and in lower case, so two spellings of one name compare equal."
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const M365AuthShapeFromSelf = S.declare((u: unknown): u is M365AuthShape => P.isObject(u)).pipe(
  $I.annotate("M365AuthShapeFromSelf", {
    description:
      "In-process delegated Graph token-provider shape carried through the service runtime; never decoded from external input."
  })
)

const HttpClientFromSelf = S.declare((u: unknown): u is HttpClient.HttpClient => P.isObject(u)).pipe(
  $I.annotate("HttpClientFromSelf", {
    description: "In-process Effect HttpClient carried through the service runtime; never decoded from external input."
  })
)

const M365Lane = LiteralKit(["Delegated", "AppOnly"]).pipe(
  $I.annotate("M365Lane", {
    description: "Token lane a Microsoft 365 service instance runs on."
  })
)

class M365ServiceConfig extends S.Opaque<M365ServiceConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    graphBaseUrl: URLStr,
    lane: M365Lane,
    maxRetries: S.Natural
  }).pipe(
    $I.annotate("M365ServiceConfig", {
      description: "Lane-independent settings the Microsoft Graph request executor needs."
    })
  )
) {}

class M365Runtime extends S.Opaque<M365Runtime, { readonly brand: unique symbol }>()(
  S.Struct({
    auth: M365AuthShapeFromSelf,
    client: HttpClientFromSelf,
    config: M365ServiceConfig
  }).pipe(
    $I.annotate("M365Runtime", {
      description: "In-process Microsoft Graph service runtime: token provider, HTTP client, and resolved config."
    })
  )
) {}

const REQUEST_ACCEPT = "application/json"
const ALL_SITES_SEARCH = "*"
const GRAPH_DRIVE_ITEM_SELECT = "id,name,size,file,folder,@microsoft.graph.downloadUrl"
const DEFAULT_THROTTLE_RETRY_AFTER = Duration.seconds(1)
const ENCRYPTED_SKIP_REASON =
  "Graph v1.0 exposes protected/sensitivity-labeled files as encrypted bytes; v1 skips content by protected extension heuristic and never requests tenant-wide decrypt grants."
// The protected-file extensions, matched whatever their case.
const PROTECTED_EXTENSION =
  /\.(?:pfile|pdoc|pdocx|ppdf|pppt|ppptx|pxls|pxlsx|ptxt|pjpg|pjpeg|ppng|ptif|ptiff|pbmp|pgif)$/iu

// The text a Graph path segment never holds: a separator, a parent step, an escape, a query or a fragment.
const FORBIDDEN_SEGMENT_TEXT = ["/", "\\", "..", "%", "?", "#"] as const

const isGraphPathSegment = (value: string): boolean =>
  !Str.isEmpty(value) &&
  !A.some(FORBIDDEN_SEGMENT_TEXT, (text) => Str.includes(text)(value)) &&
  !/[\u0000-\u001f\u007f]/u.test(value)

/**
 * Microsoft Graph path identifier safe for URL path interpolation, excluding pre-encoded segments.
 *
 * **Details**
 *
 * A Microsoft Graph id that is safe to put in a URL path.
 *
 * Every id-bearing request field of the driver uses this schema. A host that
 * takes ids from an untrusted caller can use it for its own input schema, so a
 * bad id fails at that boundary instead of when the request is built.
 *
 * **Example** (Guard a Graph id)
 *
 * ```ts
 * import { GraphPathSegment } from "@beep/m365/M365"
 *
 * GraphPathSegment.is("message-id") // => true
 * GraphPathSegment.is("../messages") // => false
 * ```
 *
 * @see {@link GraphPathSegment.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GraphPathSegment = S.String.check(
  S.makeFilter(isGraphPathSegment, {
    title: "Graph path segment",
    description:
      "A Microsoft Graph path identifier: non-empty, with no URL delimiter, control character, '..' or percent-encoded input, so it cannot traverse or inject URL path segments."
  })
).pipe(
  $I.annotate("GraphPathSegment", {
    description: "Microsoft Graph path identifier safe for URL path interpolation, excluding pre-encoded segments."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema), is: S.is(schema) }))
)

export type GraphPathSegment = typeof GraphPathSegment.Type

export declare namespace GraphPathSegment {
  /**
   * {@link GraphPathSegment} as it is encoded.
   *
   * @see {@link GraphPathSegment} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * Decoded Microsoft Graph drive collection envelope.
 *
 * @see {@link M365DriveCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365DriveCollection = GraphCollection(GraphDrive).pipe(
  $I.annotate("M365DriveCollection", {
    description: "Decoded Microsoft Graph drive collection envelope."
  })
)

export type M365DriveCollection = typeof M365DriveCollection.Type

export declare namespace M365DriveCollection {
  /**
   * {@link M365DriveCollection} as it is encoded.
   *
   * @see {@link M365DriveCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphDrive.Encoded>
  }
}

/**
 * Decoded Microsoft Graph site collection envelope.
 *
 * @see {@link M365SiteCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365SiteCollection = GraphCollection(GraphSite).pipe(
  $I.annotate("M365SiteCollection", {
    description: "Decoded Microsoft Graph site collection envelope."
  })
)

export type M365SiteCollection = typeof M365SiteCollection.Type

export declare namespace M365SiteCollection {
  /**
   * {@link M365SiteCollection} as it is encoded.
   *
   * @see {@link M365SiteCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphSite.Encoded>
  }
}

/**
 * Decoded Microsoft Graph driveItem collection or delta envelope.
 *
 * @see {@link M365DriveItemCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365DriveItemCollection = GraphCollection(GraphDriveItem).pipe(
  $I.annotate("M365DriveItemCollection", {
    description: "Decoded Microsoft Graph driveItem collection or delta envelope."
  })
)

export type M365DriveItemCollection = typeof M365DriveItemCollection.Type

export declare namespace M365DriveItemCollection {
  /**
   * {@link M365DriveItemCollection} as it is encoded.
   *
   * @see {@link M365DriveItemCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphDriveItem.Encoded>
  }
}

/**
 * Decoded Microsoft Graph driveItem version collection envelope.
 *
 * @see {@link M365DriveItemVersionCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365DriveItemVersionCollection = GraphCollection(GraphDriveItemVersion).pipe(
  $I.annotate("M365DriveItemVersionCollection", {
    description: "Decoded Microsoft Graph driveItem version collection envelope."
  })
)

export type M365DriveItemVersionCollection = typeof M365DriveItemVersionCollection.Type

export declare namespace M365DriveItemVersionCollection {
  /**
   * {@link M365DriveItemVersionCollection} as it is encoded.
   *
   * @see {@link M365DriveItemVersionCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphDriveItemVersion.Encoded>
  }
}

/**
 * Decoded Microsoft Graph mail message collection envelope.
 *
 * @see {@link M365MessageCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365MessageCollection = GraphCollection(GraphMessage).pipe(
  $I.annotate("M365MessageCollection", {
    description: "Decoded Microsoft Graph mail message collection envelope."
  })
)

export type M365MessageCollection = typeof M365MessageCollection.Type

export declare namespace M365MessageCollection {
  /**
   * {@link M365MessageCollection} as it is encoded.
   *
   * @see {@link M365MessageCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphMessage.Encoded>
  }
}

/**
 * Decoded Microsoft Graph calendar event collection envelope.
 *
 * @see {@link M365EventCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365EventCollection = GraphCollection(GraphEvent).pipe(
  $I.annotate("M365EventCollection", {
    description: "Decoded Microsoft Graph calendar event collection envelope."
  })
)

export type M365EventCollection = typeof M365EventCollection.Type

export declare namespace M365EventCollection {
  /**
   * {@link M365EventCollection} as it is encoded.
   *
   * @see {@link M365EventCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphEvent.Encoded>
  }
}

/**
 * Request for listing drives visible to the signed-in user or a specific site.
 *
 * @see {@link M365ListDrivesRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListDrivesRequest extends S.Opaque<M365ListDrivesRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    siteId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Optional SharePoint composite site id; omitted to list the signed-in user's drives."
    })
  }).pipe(
    $I.annotate("M365ListDrivesRequest", {
      description: "Request for listing drives visible to the signed-in user or a specific site."
    })
  )
) {}

export declare namespace M365ListDrivesRequest {
  /**
   * {@link M365ListDrivesRequest} as it is encoded.
   *
   * @see {@link M365ListDrivesRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly siteId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for searching SharePoint sites.
 *
 * @see {@link M365ListSitesRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListSitesRequest extends S.Opaque<M365ListSitesRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    search: S.String.pipe(
      S.withConstructorDefault(Effect.succeed(ALL_SITES_SEARCH)),
      S.annotateKey({
        description: "Optional search text; defaults to `*` because Graph v1.0 site listing is search-based."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(ALL_SITES_SEARCH))
    )
  }).pipe(
    $I.annotate("M365ListSitesRequest", {
      description: "Request for searching SharePoint sites."
    })
  )
) {}

export declare namespace M365ListSitesRequest {
  /**
   * {@link M365ListSitesRequest} as it is encoded.
   *
   * @see {@link M365ListSitesRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly search?: string
  }
}

/**
 * Request for reading one SharePoint site by id.
 *
 * @see {@link M365GetSiteRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365GetSiteRequest extends S.Opaque<M365GetSiteRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    siteId: GraphPathSegment.annotateKey({ description: "SharePoint composite site id." })
  }).pipe(
    $I.annotate("M365GetSiteRequest", {
      description: "Request for reading one SharePoint site by id."
    })
  )
) {}

export declare namespace M365GetSiteRequest {
  /**
   * {@link M365GetSiteRequest} as it is encoded.
   *
   * @see {@link M365GetSiteRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly siteId: GraphPathSegment.Encoded
  }
}

/**
 * Request for drive item delta enumeration.
 *
 * @see {@link M365DeltaDriveItemsRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DeltaDriveItemsRequest extends S.Opaque<
  M365DeltaDriveItemsRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    deltaLink: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Optional Graph-provided delta continuation URL; must target the configured Graph v1.0 origin."
    }),
    driveId: GraphPathSegment.annotateKey({
      description: "Drive id whose root delta feed is read when deltaLink is absent."
    })
  }).pipe(
    $I.annotate("M365DeltaDriveItemsRequest", {
      description: "Request for drive item delta enumeration."
    })
  )
) {}

export declare namespace M365DeltaDriveItemsRequest {
  /**
   * {@link M365DeltaDriveItemsRequest} as it is encoded.
   *
   * @see {@link M365DeltaDriveItemsRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly deltaLink?: string
    readonly driveId: GraphPathSegment.Encoded
  }
}

/**
 * Request for downloading a drive item's content.
 *
 * @see {@link M365DownloadDriveItemContentRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DownloadDriveItemContentRequest extends S.Opaque<
  M365DownloadDriveItemContentRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    driveId: GraphPathSegment.annotateKey({ description: "Drive id containing the item." }),
    itemId: GraphPathSegment.annotateKey({ description: "Drive item id whose content should be downloaded." })
  }).pipe(
    $I.annotate("M365DownloadDriveItemContentRequest", {
      description: "Request for downloading a drive item's content."
    })
  )
) {}

export declare namespace M365DownloadDriveItemContentRequest {
  /**
   * {@link M365DownloadDriveItemContentRequest} as it is encoded.
   *
   * @see {@link M365DownloadDriveItemContentRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly driveId: GraphPathSegment.Encoded
    readonly itemId: GraphPathSegment.Encoded
  }
}

/**
 * Request for reading a SharePoint list item with expanded fields.
 *
 * @see {@link M365GetListItemRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365GetListItemRequest extends S.Opaque<M365GetListItemRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    itemId: GraphPathSegment.annotateKey({ description: "List item id." }),
    listId: GraphPathSegment.annotateKey({ description: "SharePoint list id." }),
    siteId: GraphPathSegment.annotateKey({ description: "SharePoint composite site id." })
  }).pipe(
    $I.annotate("M365GetListItemRequest", {
      description: "Request for reading a SharePoint list item with expanded fields."
    })
  )
) {}

export declare namespace M365GetListItemRequest {
  /**
   * {@link M365GetListItemRequest} as it is encoded.
   *
   * @see {@link M365GetListItemRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly itemId: GraphPathSegment.Encoded
    readonly listId: GraphPathSegment.Encoded
    readonly siteId: GraphPathSegment.Encoded
  }
}

/**
 * Request for listing a drive item's immutable versions.
 *
 * @see {@link M365ListDriveItemVersionsRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListDriveItemVersionsRequest extends S.Opaque<
  M365ListDriveItemVersionsRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    driveId: GraphPathSegment.annotateKey({ description: "Drive id containing the item." }),
    itemId: GraphPathSegment.annotateKey({ description: "Drive item id whose versions should be listed." })
  }).pipe(
    $I.annotate("M365ListDriveItemVersionsRequest", {
      description: "Request for listing a drive item's immutable versions."
    })
  )
) {}

export declare namespace M365ListDriveItemVersionsRequest {
  /**
   * {@link M365ListDriveItemVersionsRequest} as it is encoded.
   *
   * @see {@link M365ListDriveItemVersionsRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly driveId: GraphPathSegment.Encoded
    readonly itemId: GraphPathSegment.Encoded
  }
}

// The optional Graph `$top` page size a list request may carry.
const graphPageSize = S.OptionFromOptionalKey(PosInt)
  .pipe(S.withConstructorDefault(Effect.succeedNone))
  .annotateKey({ description: "Optional Graph `$top` page size." })

/**
 * Request for listing Outlook mail messages.
 *
 * @see {@link M365ListMessagesRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListMessagesRequest extends S.Opaque<M365ListMessagesRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    bodyContentType: S.OptionFromOptionalKey(GraphBodyContentType)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional body format to ask Graph for (`text` strips HTML)." }),
    filter: S.OptionFromOptionalKey(S.String)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional Graph OData `$filter` query value." }),
    nextLink: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description:
        "Optional `@odata.nextLink` of the previous page; must target the configured Graph origin. When present, filter, orderby, select and top are ignored."
    }),
    orderby: S.OptionFromOptionalKey(S.String)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional Graph OData `$orderby` query value." }),
    select: S.OptionFromOptionalKey(S.String)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional Graph OData `$select` projection." }),
    top: graphPageSize,
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Optional user id/mailbox; omitted to read the signed-in user's messages."
    })
  }).pipe(
    $I.annotate("M365ListMessagesRequest", {
      description: "Request for listing Outlook mail messages."
    })
  )
) {}

export declare namespace M365ListMessagesRequest {
  /**
   * {@link M365ListMessagesRequest} as it is encoded.
   *
   * @see {@link M365ListMessagesRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly bodyContentType?: GraphBodyContentType.Encoded
    readonly filter?: string
    readonly nextLink?: string
    readonly orderby?: string
    readonly select?: string
    readonly top?: number
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for reading one Outlook mail folder by id or well-known name.
 *
 * **Details**
 *
 * `folder` is a folder id or one of Graph's well-known folder names, such as
 * `inbox`, `sentitems`, `deleteditems` or `junkemail`. A well-known name
 * resolves to the mailbox's own folder whatever its display language.
 *
 * @see {@link M365GetMailFolderRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365GetMailFolderRequest extends S.Opaque<M365GetMailFolderRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: GraphPathSegment.annotateKey({ description: "Mail folder id or well-known folder name." }),
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Mailbox user id or address; required on the app-only lane."
    })
  }).pipe(
    $I.annotate("M365GetMailFolderRequest", {
      description: "Request for reading one Outlook mail folder by id or well-known name."
    })
  )
) {}

export declare namespace M365GetMailFolderRequest {
  /**
   * {@link M365GetMailFolderRequest} as it is encoded.
   *
   * @see {@link M365GetMailFolderRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly folder: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for reading one Outlook mail message.
 *
 * **Details**
 *
 * `select` is passed to `getMessage` as Graph's `$select`, so a caller that
 * needs a few fields does not download the body. `getMessageAuthoredText`
 * always uses its own projection and ignores it.
 *
 * **Example** (Read only the subject and the link)
 *
 * ```ts
 * import { M365GetMessageRequest } from "@beep/m365/M365"
 * import * as O from "effect/Option"
 *
 * const request = M365GetMessageRequest.make({ messageId: "message-id", select: O.some("subject,webLink") })
 * request.select // => O.some("subject,webLink")
 * ```
 *
 * @see {@link M365GetMessageRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365GetMessageRequest extends S.Opaque<M365GetMessageRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    bodyContentType: S.OptionFromOptionalKey(GraphBodyContentType)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional body format to ask Graph for (`text` strips HTML)." }),
    messageId: GraphPathSegment.annotateKey({ description: "Graph message id." }),
    select: S.OptionFromOptionalKey(S.String)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional Graph OData `$select` projection; `getMessageAuthoredText` ignores it." }),
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Optional user id/mailbox; omitted to read the signed-in user's message."
    })
  }).pipe(
    $I.annotate("M365GetMessageRequest", {
      description: "Request for reading one Outlook mail message."
    })
  )
) {}

export declare namespace M365GetMessageRequest {
  /**
   * {@link M365GetMessageRequest} as it is encoded.
   *
   * @see {@link M365GetMessageRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly bodyContentType?: GraphBodyContentType.Encoded
    readonly messageId: GraphPathSegment.Encoded
    readonly select?: string
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for listing Outlook calendar events.
 *
 * @see {@link M365ListEventsRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListEventsRequest extends S.Opaque<M365ListEventsRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    top: graphPageSize,
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Optional user id/mailbox; omitted to read the signed-in user's calendar events."
    })
  }).pipe(
    $I.annotate("M365ListEventsRequest", {
      description: "Request for listing Outlook calendar events."
    })
  )
) {}

export declare namespace M365ListEventsRequest {
  /**
   * {@link M365ListEventsRequest} as it is encoded.
   *
   * @see {@link M365ListEventsRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly top?: number
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for reading one Outlook calendar event.
 *
 * @see {@link M365GetEventRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365GetEventRequest extends S.Opaque<M365GetEventRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    eventId: GraphPathSegment.annotateKey({ description: "Graph event id." }),
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Optional user id/mailbox; omitted to read the signed-in user's calendar event."
    })
  }).pipe(
    $I.annotate("M365GetEventRequest", {
      description: "Request for reading one Outlook calendar event."
    })
  )
) {}

export declare namespace M365GetEventRequest {
  /**
   * {@link M365GetEventRequest} as it is encoded.
   *
   * @see {@link M365GetEventRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly eventId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Decoded Microsoft Graph Outlook master-category collection envelope.
 *
 * @see {@link M365OutlookCategoryCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365OutlookCategoryCollection = GraphCollection(GraphOutlookCategory).pipe(
  $I.annotate("M365OutlookCategoryCollection", {
    description: "Decoded Microsoft Graph Outlook master-category collection envelope."
  })
)

export type M365OutlookCategoryCollection = typeof M365OutlookCategoryCollection.Type

export declare namespace M365OutlookCategoryCollection {
  /**
   * {@link M365OutlookCategoryCollection} as it is encoded.
   *
   * @see {@link M365OutlookCategoryCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphOutlookCategory.Encoded>
  }
}

/**
 * Decoded Microsoft Graph message-attachment metadata collection envelope.
 *
 * @see {@link M365AttachmentCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365AttachmentCollection = GraphCollection(GraphAttachment).pipe(
  $I.annotate("M365AttachmentCollection", {
    description: "Decoded Microsoft Graph message-attachment metadata collection envelope."
  })
)

export type M365AttachmentCollection = typeof M365AttachmentCollection.Type

export declare namespace M365AttachmentCollection {
  /**
   * {@link M365AttachmentCollection} as it is encoded.
   *
   * @see {@link M365AttachmentCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphAttachment.Encoded>
  }
}

/**
 * Caller-supplied idempotency key stored on a created Outlook event.
 *
 * **Details**
 *
 * The key is written to the event twice: as Graph's `transactionId`, which
 * drops a retried create inside Graph's own short window, and as a
 * single-value extended property, which {@link M365FindEventsByIdempotencyKeyRequest}
 * can look up at any later time. The alphabet is restricted so the key can be
 * embedded in an OData filter without escaping.
 *
 * **Example** (Decode an idempotency key)
 *
 * ```ts
 * import { M365IdempotencyKey } from "@beep/m365/M365"
 *
 * M365IdempotencyKey.is("docket:3f9a1c2b7d") // => true
 * ```
 *
 * @see {@link M365IdempotencyKey.Encoded} for the encoded shape a caller supplies.
 * @see {@link M365IdempotencyKey.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365IdempotencyKey = S.String.check(
  S.isPattern(/^[A-Za-z0-9._:-]{8,128}$/, {
    description: "Idempotency keys are 8-128 characters of letters, digits, '.', '_', ':' or '-'."
  })
).pipe(
  $I.annotate("M365IdempotencyKey", {
    description: "Caller-supplied idempotency key stored on a created Outlook event."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type M365IdempotencyKey = typeof M365IdempotencyKey.Type

export declare namespace M365IdempotencyKey {
  /**
   * {@link M365IdempotencyKey} as it is encoded.
   *
   * @see {@link M365IdempotencyKey} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * Id of the single-value extended property that carries an event's
 * {@link M365IdempotencyKey}.
 *
 * @category constants
 */
export const M365_IDEMPOTENCY_KEY_PROPERTY_ID =
  "String {6f1d2c1e-8a4b-4d5e-9c3f-2b7a1e0d4c59} Name BeepIdempotencyKey" as const

/**
 * Body written to an Outlook event.
 *
 * **Example** (Make a text body)
 *
 * ```ts
 * import { M365EventBody } from "@beep/m365/M365"
 *
 * const body = M365EventBody.make({ content: "Review the source document.", contentType: "text" })
 * body.contentType // => "text"
 * ```
 *
 * @see {@link M365EventBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365EventBody extends S.Opaque<M365EventBody, { readonly brand: unique symbol }>()(
  S.Struct({
    content: S.String.annotateKey({ description: "Body content (never logged in spans)." }),
    contentType: GraphBodyContentType.annotateKey({ description: "Body content type." })
  }).pipe($I.annotate("M365EventBody", { description: "Body written to an Outlook event." }))
) {}

export declare namespace M365EventBody {
  /**
   * {@link M365EventBody} as it is encoded.
   *
   * @see {@link M365EventBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly content: string
    readonly contentType: GraphBodyContentType.Encoded
  }
}

/**
 * Wall-clock date-time and zone written to an Outlook event.
 *
 * **Example** (Make an event date-time)
 *
 * ```ts
 * import { M365EventDateTime } from "@beep/m365/M365"
 *
 * const start = M365EventDateTime.make({ dateTime: "2030-01-15T00:00:00", timeZone: "UTC" })
 * start.timeZone // => "UTC"
 * ```
 *
 * @see {@link M365EventDateTime.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365EventDateTime extends S.Opaque<M365EventDateTime, { readonly brand: unique symbol }>()(
  S.Struct({
    dateTime: S.NonEmptyString.annotateKey({ description: "ISO-8601 local date-time without offset." }),
    timeZone: S.NonEmptyString.annotateKey({ description: "IANA or Windows time-zone name." })
  }).pipe(
    $I.annotate("M365EventDateTime", { description: "Wall-clock date-time and zone written to an Outlook event." })
  )
) {}

export declare namespace M365EventDateTime {
  /**
   * {@link M365EventDateTime} as it is encoded.
   *
   * @see {@link M365EventDateTime} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dateTime: string
    readonly timeZone: string
  }
}

type M365AllDayWindow = { readonly end: M365EventDateTime; readonly start: M365EventDateTime }

/**
 * Start and end of an all-day event on one calendar date.
 *
 * **Details**
 *
 * Graph requires an all-day event to start and end at midnight in the same
 * time zone, with the end on the following day.
 *
 * @category constructors
 */
export const m365AllDayWindow: {
  /**
   * Data-last: the time zone first, for a pipe over the date.
   *
   * **Example** (All-day window in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { m365AllDayWindow } from "@beep/m365/M365"
   * import { LocalDate } from "@beep/schema/LocalDate"
   *
   * const window = pipe(LocalDate.make({ year: 2030, month: 1, day: 31 }), m365AllDayWindow("UTC"))
   * window.start.dateTime // => "2030-01-31T00:00:00"
   * ```
   */
  (timeZone: string): (date: LocalDate) => M365AllDayWindow
  /**
   * Data-first: the date and the time zone.
   *
   * **Example** (All-day window)
   *
   * ```ts
   * import { m365AllDayWindow } from "@beep/m365/M365"
   * import { LocalDate } from "@beep/schema/LocalDate"
   *
   * const window = m365AllDayWindow(LocalDate.make({ year: 2030, month: 1, day: 31 }), "UTC")
   * window.end.dateTime // => "2030-02-01T00:00:00"
   * ```
   */
  (date: LocalDate, timeZone: string): M365AllDayWindow
} = dual(2, (date: LocalDate, timeZone: string): M365AllDayWindow => ({
  end: M365EventDateTime.make({ dateTime: `${addDays(date, 1).toISOString()}T00:00:00`, timeZone }),
  start: M365EventDateTime.make({ dateTime: `${date.toISOString()}T00:00:00`, timeZone })
}))

// An event field that may be left out: `Option` inside, omitted again when encoded.
type EventOptional<Sch extends S.Top> = S.withConstructorDefault<S.OptionFromOptionalKey<Sch>>

const eventOpt: {
  (description: string): <Sch extends S.Top>(self: Sch) => EventOptional<Sch>
  <Sch extends S.Top>(self: Sch, description: string): EventOptional<Sch>
} = dual(2, <Sch extends S.Top>(self: Sch, description: string): EventOptional<Sch> =>
  S.OptionFromOptionalKey(self).pipe(S.withConstructorDefault(Effect.succeedNone), S.annotateKey({ description }))
)

/**
 * Fields of a new Outlook event.
 *
 * **Example** (Draft an all-day tentative event)
 *
 * ```ts
 * import { m365AllDayWindow, M365EventDraft } from "@beep/m365/M365"
 * import { LocalDate } from "@beep/schema/LocalDate"
 * import * as O from "effect/Option"
 *
 * const draft = M365EventDraft.make({
 *   ...m365AllDayWindow(LocalDate.make({ year: 2030, month: 1, day: 15 }), "UTC"),
 *   categories: ["Docket - unverified"],
 *   isAllDay: true,
 *   showAs: O.some("tentative"),
 *   subject: "Response due"
 * })
 * draft.isAllDay // => true
 * ```
 *
 * @see {@link M365EventDraft.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365EventDraft extends S.Opaque<M365EventDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: S.NonEmptyString.annotateKey({ description: "Event subject (never logged in spans)." }),
    start: M365EventDateTime.annotateKey({ description: "Event start." }),
    end: M365EventDateTime.annotateKey({ description: "Event end; the following midnight for an all-day event." }),
    isAllDay: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether the event spans whole days." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    categories: S.Array(S.NonEmptyString).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "Outlook category display names to apply." }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    body: eventOpt(M365EventBody, "Event body."),
    isReminderOn: eventOpt(S.Boolean, "Whether a reminder alert is set."),
    reminderMinutesBeforeStart: eventOpt(S.Natural, "Minutes before the start at which the reminder fires."),
    showAs: eventOpt(GraphEventShowAs, "Free/busy status to show.")
  }).pipe($I.annotate("M365EventDraft", { description: "Fields of a new Outlook event." }))
) {}

export declare namespace M365EventDraft {
  /**
   * {@link M365EventDraft} as it is encoded.
   *
   * @see {@link M365EventDraft} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly subject: string
    readonly start: M365EventDateTime.Encoded
    readonly end: M365EventDateTime.Encoded
    readonly isAllDay?: boolean
    readonly categories?: ReadonlyArray<string>
    readonly body?: M365EventBody.Encoded
    readonly isReminderOn?: boolean
    readonly reminderMinutesBeforeStart?: number
    readonly showAs?: GraphEventShowAs.Encoded
  }
}

/**
 * Fields to change on an existing Outlook event.
 *
 * **Details**
 *
 * Fields to change on an existing Outlook event; absent fields are left as they are.
 *
 * **Gotchas**
 *
 * `categories` replaces the event's whole category list. Read the event first
 * and keep every category the caller did not add.
 *
 * **Example** (Patch the subject)
 *
 * ```ts
 * import { M365EventPatch } from "@beep/m365/M365"
 * import * as O from "effect/Option"
 *
 * const patch = M365EventPatch.make({ subject: O.some("Response due (confirmed)") })
 * O.isSome(patch.subject) // => true
 * ```
 *
 * @see {@link M365EventPatch.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365EventPatch extends S.Opaque<M365EventPatch, { readonly brand: unique symbol }>()(
  S.Struct({
    body: eventOpt(M365EventBody, "Replacement event body."),
    categories: S.NonEmptyString.pipe(S.Array, eventOpt("Replacement for the whole category list.")),
    end: eventOpt(M365EventDateTime, "Replacement event end."),
    isAllDay: eventOpt(S.Boolean, "Whether the event spans whole days."),
    isReminderOn: eventOpt(S.Boolean, "Whether a reminder alert is set."),
    reminderMinutesBeforeStart: eventOpt(S.Natural, "Minutes before the start at which the reminder fires."),
    showAs: eventOpt(GraphEventShowAs, "Free/busy status to show."),
    start: eventOpt(M365EventDateTime, "Replacement event start."),
    subject: eventOpt(S.NonEmptyString, "Replacement event subject.")
  }).pipe($I.annotate("M365EventPatch", { description: "Fields to change on an existing Outlook event." }))
) {}

export declare namespace M365EventPatch {
  /**
   * {@link M365EventPatch} as it is encoded.
   *
   * @see {@link M365EventPatch} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly body?: M365EventBody.Encoded
    readonly categories?: ReadonlyArray<string>
    readonly end?: M365EventDateTime.Encoded
    readonly isAllDay?: boolean
    readonly isReminderOn?: boolean
    readonly reminderMinutesBeforeStart?: number
    readonly showAs?: GraphEventShowAs.Encoded
    readonly start?: M365EventDateTime.Encoded
    readonly subject?: string
  }
}

const mailboxUserId = (description: string) =>
  S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
    description
  })

/**
 * Request for creating an Outlook calendar event.
 *
 * **Details**
 *
 * The create is not replayed after an ambiguous failure. Supply an
 * `idempotencyKey`, and on an `"AmbiguousWrite"` error look the key up with
 * `findEventsByIdempotencyKey` before deciding to create again.
 *
 * @see {@link M365CreateEventRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365CreateEventRequest extends S.Opaque<M365CreateEventRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    event: M365EventDraft.annotateKey({ description: "Fields of the event to create." }),
    idempotencyKey: S.OptionFromOptionalKey(M365IdempotencyKey)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional key stored on the event for retry de-duplication and later lookup." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe($I.annotate("M365CreateEventRequest", { description: "Request for creating an Outlook calendar event." }))
) {}

export declare namespace M365CreateEventRequest {
  /**
   * {@link M365CreateEventRequest} as it is encoded.
   *
   * @see {@link M365CreateEventRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly event: M365EventDraft.Encoded
    readonly idempotencyKey?: M365IdempotencyKey.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for updating an Outlook calendar event.
 *
 * @see {@link M365UpdateEventRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365UpdateEventRequest extends S.Opaque<M365UpdateEventRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    eventId: GraphPathSegment.annotateKey({ description: "Graph event id." }),
    patch: M365EventPatch.annotateKey({ description: "Fields to change." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe($I.annotate("M365UpdateEventRequest", { description: "Request for updating an Outlook calendar event." }))
) {}

export declare namespace M365UpdateEventRequest {
  /**
   * {@link M365UpdateEventRequest} as it is encoded.
   *
   * @see {@link M365UpdateEventRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly eventId: GraphPathSegment.Encoded
    readonly patch: M365EventPatch.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for deleting an Outlook calendar event.
 *
 * **Details**
 *
 * Request for deleting an Outlook calendar event (Outlook moves it to Deleted Items).
 *
 * @see {@link M365DeleteEventRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DeleteEventRequest extends S.Opaque<M365DeleteEventRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    eventId: GraphPathSegment.annotateKey({ description: "Graph event id." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane."),
    changeKey: S.OptionFromOptionalKey(S.NonEmptyString)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional version from the last event read; sent as `If-Match`." })
  }).pipe($I.annotate("M365DeleteEventRequest", { description: "Request for deleting an Outlook calendar event." }))
) {}

export declare namespace M365DeleteEventRequest {
  /**
   * {@link M365DeleteEventRequest} as it is encoded.
   *
   * @see {@link M365DeleteEventRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly eventId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
    readonly changeKey?: string
  }
}

/**
 * Request for finding Outlook events by their stored idempotency key.
 *
 * @see {@link M365FindEventsByIdempotencyKeyRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365FindEventsByIdempotencyKeyRequest extends S.Opaque<
  M365FindEventsByIdempotencyKeyRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    idempotencyKey: M365IdempotencyKey.annotateKey({ description: "Key the events were created with." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365FindEventsByIdempotencyKeyRequest", {
      description: "Request for finding Outlook events by their stored idempotency key."
    })
  )
) {}

export declare namespace M365FindEventsByIdempotencyKeyRequest {
  /**
   * {@link M365FindEventsByIdempotencyKeyRequest} as it is encoded.
   *
   * @see {@link M365FindEventsByIdempotencyKeyRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly idempotencyKey: M365IdempotencyKey.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for listing a mailbox's Outlook master categories.
 *
 * @see {@link M365ListMasterCategoriesRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListMasterCategoriesRequest extends S.Opaque<
  M365ListMasterCategoriesRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365ListMasterCategoriesRequest", {
      description: "Request for listing a mailbox's Outlook master categories."
    })
  )
) {}

export declare namespace M365ListMasterCategoriesRequest {
  /**
   * {@link M365ListMasterCategoriesRequest} as it is encoded.
   *
   * @see {@link M365ListMasterCategoriesRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * A master category to create.
 *
 * **Details**
 *
 * A master category to create: its name and preset color.
 *
 * **Example** (Describe a category)
 *
 * ```ts
 * import { M365MasterCategoryDraft } from "@beep/m365/M365"
 *
 * const draft = M365MasterCategoryDraft.make({ color: "preset0", displayName: "Docket - unverified" })
 * draft.color // => "preset0"
 * ```
 *
 * @see {@link M365MasterCategoryDraft.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365MasterCategoryDraft extends S.Opaque<M365MasterCategoryDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    color: GraphCategoryColor.pipe(
      S.withConstructorDefault(Effect.succeed("none" as const)),
      S.annotateKey({ description: "Preset color; defaults to `none`." }),
      S.withDecodingDefaultTypeKey(Effect.succeed("none" as const))
    ),
    displayName: S.NonEmptyString.annotateKey({ description: "Category name; unique in the mailbox." })
  }).pipe($I.annotate("M365MasterCategoryDraft", { description: "A master category to create." }))
) {}

export declare namespace M365MasterCategoryDraft {
  /**
   * {@link M365MasterCategoryDraft} as it is encoded.
   *
   * @see {@link M365MasterCategoryDraft} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly color?: GraphCategoryColor.Encoded
    readonly displayName: string
  }
}

/**
 * Request for creating one Outlook master category.
 *
 * @see {@link M365CreateMasterCategoryRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365CreateMasterCategoryRequest extends S.Opaque<
  M365CreateMasterCategoryRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    category: M365MasterCategoryDraft.annotateKey({ description: "The category to create." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365CreateMasterCategoryRequest", {
      description: "Request for creating one Outlook master category."
    })
  )
) {}

export declare namespace M365CreateMasterCategoryRequest {
  /**
   * {@link M365CreateMasterCategoryRequest} as it is encoded.
   *
   * @see {@link M365CreateMasterCategoryRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly category: M365MasterCategoryDraft.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for ensuring a set of Outlook master categories exists.
 *
 * **Details**
 *
 * Request for making sure a set of master categories exists, creating only the missing ones. Existing categories are
 * never changed or removed.
 *
 * **Example** (Ensure master categories)
 *
 * ```ts
 * import { M365EnsureMasterCategoriesRequest, M365MasterCategoryDraft } from "@beep/m365/M365"
 * import * as O from "effect/Option"
 *
 * const request = M365EnsureMasterCategoriesRequest.make({
 *   categories: [M365MasterCategoryDraft.make({ displayName: "Docket - unverified" })],
 *   userId: O.some("mailbox-id")
 * })
 * request.categories.length // => 1
 * ```
 *
 * @see {@link M365EnsureMasterCategoriesRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365EnsureMasterCategoriesRequest extends S.Opaque<
  M365EnsureMasterCategoriesRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    categories: S.Array(M365MasterCategoryDraft).annotateKey({ description: "Categories that must exist." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365EnsureMasterCategoriesRequest", {
      description: "Request for ensuring a set of Outlook master categories exists."
    })
  )
) {}

export declare namespace M365EnsureMasterCategoriesRequest {
  /**
   * {@link M365EnsureMasterCategoriesRequest} as it is encoded.
   *
   * @see {@link M365EnsureMasterCategoriesRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly categories: ReadonlyArray<M365MasterCategoryDraft.Encoded>
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Result of ensuring a set of Outlook master categories exists.
 *
 * **Details**
 *
 * Result of {@link M365EnsureMasterCategoriesRequest}: which requested categories were already present and which were
 * created.
 *
 * **Example** (Make an ensure result)
 *
 * ```ts
 * import { M365EnsuredMasterCategories } from "@beep/m365/M365"
 *
 * const result = M365EnsuredMasterCategories.make({ created: [], existing: [] })
 * result.created.length // => 0
 * ```
 *
 * @see {@link M365EnsuredMasterCategories.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365EnsuredMasterCategories extends S.Opaque<
  M365EnsuredMasterCategories,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    created: S.Array(GraphOutlookCategory).annotateKey({ description: "Categories this call created." }),
    existing: S.Array(S.String).annotateKey({
      description: "Requested display names that were already present (or created concurrently)."
    })
  }).pipe(
    $I.annotate("M365EnsuredMasterCategories", {
      description: "Result of ensuring a set of Outlook master categories exists."
    })
  )
) {}

export declare namespace M365EnsuredMasterCategories {
  /**
   * {@link M365EnsuredMasterCategories} as it is encoded.
   *
   * @see {@link M365EnsuredMasterCategories} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly created: ReadonlyArray<GraphOutlookCategory.Encoded>
    readonly existing: ReadonlyArray<string>
  }
}

/**
 * Request for replacing the category list of one mail message.
 *
 * **Gotchas**
 *
 * `categories` replaces the whole list. Read the message first and keep every
 * category the caller did not add. Supplying the `changeKey` that read
 * returned makes the write conditional: Graph rejects it with HTTP 412 when
 * the message changed in between.
 *
 * **Example** (Update message categories)
 *
 * ```ts
 * import { M365UpdateMessageCategoriesRequest } from "@beep/m365/M365"
 * import * as O from "effect/Option"
 *
 * const request = M365UpdateMessageCategoriesRequest.make({
 *   categories: ["Docket - entered"],
 *   messageId: "message-id",
 *   userId: O.some("mailbox-id")
 * })
 * request.categories.length // => 1
 * ```
 *
 * @see {@link M365UpdateMessageCategoriesRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365UpdateMessageCategoriesRequest extends S.Opaque<
  M365UpdateMessageCategoriesRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    categories: S.Array(S.NonEmptyString).annotateKey({ description: "The complete new category list." }),
    changeKey: S.OptionFromOptionalKey(S.NonEmptyString)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Optional change key from the last read; sent as `If-Match`." }),
    messageId: GraphPathSegment.annotateKey({ description: "Graph message id." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365UpdateMessageCategoriesRequest", {
      description: "Request for replacing the category list of one mail message."
    })
  )
) {}

export declare namespace M365UpdateMessageCategoriesRequest {
  /**
   * {@link M365UpdateMessageCategoriesRequest} as it is encoded.
   *
   * @see {@link M365UpdateMessageCategoriesRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly categories: ReadonlyArray<string>
    readonly changeKey?: string
    readonly messageId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for listing a message's attachment metadata.
 *
 * **Details**
 *
 * Request for listing a message's attachment metadata (no bytes).
 *
 * @see {@link M365ListMessageAttachmentsRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListMessageAttachmentsRequest extends S.Opaque<
  M365ListMessageAttachmentsRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    messageId: GraphPathSegment.annotateKey({ description: "Graph message id." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365ListMessageAttachmentsRequest", {
      description: "Request for listing a message's attachment metadata."
    })
  )
) {}

export declare namespace M365ListMessageAttachmentsRequest {
  /**
   * {@link M365ListMessageAttachmentsRequest} as it is encoded.
   *
   * @see {@link M365ListMessageAttachmentsRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly messageId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for downloading the raw bytes of one file attachment.
 *
 * @see {@link M365DownloadMessageAttachmentRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DownloadMessageAttachmentRequest extends S.Opaque<
  M365DownloadMessageAttachmentRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    attachmentId: GraphPathSegment.annotateKey({ description: "Graph attachment id." }),
    messageId: GraphPathSegment.annotateKey({ description: "Graph message id." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365DownloadMessageAttachmentRequest", {
      description: "Request for downloading the raw bytes of one file attachment."
    })
  )
) {}

export declare namespace M365DownloadMessageAttachmentRequest {
  /**
   * {@link M365DownloadMessageAttachmentRequest} as it is encoded.
   *
   * @see {@link M365DownloadMessageAttachmentRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attachmentId: GraphPathSegment.Encoded
    readonly messageId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Raw bytes of a downloaded message attachment.
 *
 * **Example** (Construct attachment content)
 *
 * ```ts
 * import { M365AttachmentContent } from "@beep/m365/M365"
 *
 * const content = M365AttachmentContent.make({ bytes: new Uint8Array([1, 2, 3]) })
 * content.bytes.byteLength // => 3
 * ```
 *
 * @see {@link M365AttachmentContent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365AttachmentContent extends S.Opaque<M365AttachmentContent, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.Uint8Array.annotateKey({ description: "Attachment bytes (never logged)." })
  }).pipe($I.annotate("M365AttachmentContent", { description: "Raw bytes of a downloaded message attachment." }))
) {}

export declare namespace M365AttachmentContent {
  /**
   * {@link M365AttachmentContent} as it is encoded.
   *
   * @see {@link M365AttachmentContent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly bytes: Uint8Array
  }
}

/**
 * Largest attachment, in bytes, that `addMessageAttachment` sends in one
 * request (3 MiB). Larger content goes through an upload session.
 *
 * **Example** (Read the single-request limit)
 *
 * ```ts
 * import { M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES } from "@beep/m365/M365"
 *
 * M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES // => 3145728
 * ```
 *
 * @category constants
 */
export const M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES: number = 3 * 1024 * 1024

/**
 * Size, in bytes, of each upload-session chunk except the last (ten 320 KiB
 * blocks, the multiple Graph asks for).
 *
 * **Example** (Read the chunk size)
 *
 * ```ts
 * import { M365_ATTACHMENT_UPLOAD_CHUNK_BYTES } from "@beep/m365/M365"
 *
 * M365_ATTACHMENT_UPLOAD_CHUNK_BYTES // => 3276800
 * ```
 *
 * @category constants
 */
export const M365_ATTACHMENT_UPLOAD_CHUNK_BYTES: number = 10 * 320 * 1024

/**
 * Largest attachment, in bytes, that Graph accepts through an upload session
 * (150 MiB). `addMessageAttachment` rejects larger content before any HTTP
 * call.
 *
 * **Example** (Read the attachment limit)
 *
 * ```ts
 * import { M365_ATTACHMENT_MAX_BYTES } from "@beep/m365/M365"
 *
 * M365_ATTACHMENT_MAX_BYTES // => 157286400
 * ```
 *
 * @category constants
 */
export const M365_ATTACHMENT_MAX_BYTES: number = 150 * 1024 * 1024

/**
 * Recipient address of an outbound mail draft (never logged in spans).
 *
 * **Details**
 *
 * The check is deliberately shallow: no whitespace and exactly one `@` with
 * text on both sides. Exchange decides whether the address is deliverable.
 *
 * **Example** (Guard a recipient address)
 *
 * ```ts
 * import { M365MailAddress } from "@beep/m365/M365"
 *
 * M365MailAddress.is("counsel@example.test") // => true
 * M365MailAddress.is("counsel at example.test") // => false
 * ```
 *
 * @see {@link M365MailAddress.Encoded} for the encoded shape a caller supplies.
 * @see {@link M365MailAddress.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365MailAddress = S.String.check(
  S.isPattern(/^[^\s@]+@[^\s@]+$/, {
    description: "Mail addresses have no whitespace and exactly one '@' with text on both sides."
  })
).pipe(
  $I.annotate("M365MailAddress", {
    description: "Recipient address of an outbound mail draft (never logged in spans)."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type M365MailAddress = typeof M365MailAddress.Type

export declare namespace M365MailAddress {
  /**
   * {@link M365MailAddress} as it is encoded.
   *
   * @see {@link M365MailAddress} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * Body written to an outbound mail draft.
 *
 * **Example** (Make a text mail body)
 *
 * ```ts
 * import { M365MailBody } from "@beep/m365/M365"
 *
 * const body = M365MailBody.make({ content: "Please find the filing attached.", contentType: "text" })
 * body.contentType // => "text"
 * ```
 *
 * @see {@link M365MailBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365MailBody extends S.Opaque<M365MailBody, { readonly brand: unique symbol }>()(
  S.Struct({
    content: S.String.annotateKey({ description: "Body content (never logged in spans)." }),
    contentType: GraphBodyContentType.annotateKey({ description: "Body content type." })
  }).pipe($I.annotate("M365MailBody", { description: "Body written to an outbound mail draft." }))
) {}

export declare namespace M365MailBody {
  /**
   * {@link M365MailBody} as it is encoded.
   *
   * @see {@link M365MailBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly content: string
    readonly contentType: GraphBodyContentType.Encoded
  }
}

const mailRecipients = (description: string) =>
  S.Array(M365MailAddress).pipe(
    S.withConstructorDefault(Effect.succeed([])),
    S.annotateKey({ description }),
    S.withDecodingDefaultTypeKey(Effect.succeed([]))
  )

/**
 * Fields of a new mail draft.
 *
 * **Example** (Draft a message to one recipient)
 *
 * ```ts
 * import { M365MailBody, M365MailDraft } from "@beep/m365/M365"
 *
 * const draft = M365MailDraft.make({
 *   body: M365MailBody.make({ content: "Please find the filing attached.", contentType: "text" }),
 *   subject: "Filing receipt",
 *   toRecipients: ["counsel@example.test"]
 * })
 * draft.ccRecipients.length // => 0
 * ```
 *
 * @see {@link M365MailDraft.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365MailDraft extends S.Opaque<M365MailDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: S.NonEmptyString.annotateKey({ description: "Message subject (never logged in spans)." }),
    body: M365MailBody.annotateKey({ description: "Message body." }),
    toRecipients: mailRecipients("Primary recipient addresses."),
    ccRecipients: mailRecipients("Carbon-copy recipient addresses."),
    bccRecipients: mailRecipients("Blind-carbon-copy recipient addresses.")
  }).pipe($I.annotate("M365MailDraft", { description: "Fields of a new mail draft." }))
) {}

export declare namespace M365MailDraft {
  /**
   * {@link M365MailDraft} as it is encoded.
   *
   * @see {@link M365MailDraft} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly subject: string
    readonly body: M365MailBody.Encoded
    readonly toRecipients?: ReadonlyArray<M365MailAddress.Encoded>
    readonly ccRecipients?: ReadonlyArray<M365MailAddress.Encoded>
    readonly bccRecipients?: ReadonlyArray<M365MailAddress.Encoded>
  }
}

/**
 * Request for creating a mail draft.
 *
 * **Details**
 *
 * Request for creating a mail draft in the mailbox's Drafts folder. Nothing is sent.
 *
 * The create is not replayed after an ambiguous failure. On an
 * `"AmbiguousWrite"` error, list the Drafts folder before creating again.
 *
 * **Example** (Create draft request)
 *
 * ```ts
 * import { M365CreateDraftMessageRequest, M365MailBody, M365MailDraft } from "@beep/m365/M365"
 * import * as O from "effect/Option"
 *
 * const request = M365CreateDraftMessageRequest.make({
 *   draft: M365MailDraft.make({
 *     body: M365MailBody.make({ content: "Please find the filing attached.", contentType: "text" }),
 *     subject: "Filing receipt",
 *     toRecipients: ["counsel@example.test"]
 *   }),
 *   userId: O.some("mailbox-id")
 * })
 * request.draft.toRecipients.length // => 1
 * ```
 *
 * @see {@link M365CreateDraftMessageRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365CreateDraftMessageRequest extends S.Opaque<
  M365CreateDraftMessageRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    draft: M365MailDraft.annotateKey({ description: "Fields of the draft to create." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe($I.annotate("M365CreateDraftMessageRequest", { description: "Request for creating a mail draft." }))
) {}

export declare namespace M365CreateDraftMessageRequest {
  /**
   * {@link M365CreateDraftMessageRequest} as it is encoded.
   *
   * @see {@link M365CreateDraftMessageRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draft: M365MailDraft.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for attaching one file to a draft message.
 *
 * **Details**
 *
 * Content of at most {@link M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES} goes in
 * one request. Larger content uses an upload session whose chunks are
 * {@link M365_ATTACHMENT_UPLOAD_CHUNK_BYTES} long and are sent to the session
 * URL without the bearer token. Empty content and content above
 * {@link M365_ATTACHMENT_MAX_BYTES} fail with `"RequestEncoding"` before any
 * HTTP call.
 *
 * **Example** (Attach a small file)
 *
 * ```ts
 * import { M365AddMessageAttachmentRequest } from "@beep/m365/M365"
 * import * as O from "effect/Option"
 *
 * const request = M365AddMessageAttachmentRequest.make({
 *   content: new Uint8Array([37, 80, 68, 70]),
 *   contentType: "application/pdf",
 *   messageId: "message-id",
 *   name: "receipt.pdf",
 *   userId: O.some("mailbox-id")
 * })
 * request.content.byteLength // => 4
 * ```
 *
 * @see {@link M365AddMessageAttachmentRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365AddMessageAttachmentRequest extends S.Opaque<
  M365AddMessageAttachmentRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    content: S.Uint8Array.annotateKey({ description: "Attachment bytes (never logged)." }),
    contentType: S.NonEmptyString.annotateKey({ description: "Attachment MIME type." }),
    messageId: GraphPathSegment.annotateKey({ description: "Graph id of the draft message." }),
    name: S.NonEmptyString.annotateKey({ description: "Attachment file name (never logged in spans)." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe(
    $I.annotate("M365AddMessageAttachmentRequest", {
      description: "Request for attaching one file to a draft message."
    })
  )
) {}

export declare namespace M365AddMessageAttachmentRequest {
  /**
   * {@link M365AddMessageAttachmentRequest} as it is encoded.
   *
   * @see {@link M365AddMessageAttachmentRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly content: Uint8Array
    readonly contentType: string
    readonly messageId: GraphPathSegment.Encoded
    readonly name: string
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for sending an existing draft message.
 *
 * **Gotchas**
 *
 * A send is not idempotent and is replayed only after an explicit 429. After
 * a transport failure or a 503 it fails as `"AmbiguousWrite"`: read the
 * draft back before deciding anything, because a draft that has left the
 * Drafts folder was sent.
 *
 * @see {@link M365SendDraftMessageRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365SendDraftMessageRequest extends S.Opaque<
  M365SendDraftMessageRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    messageId: GraphPathSegment.annotateKey({ description: "Graph id of the draft message." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe($I.annotate("M365SendDraftMessageRequest", { description: "Request for sending an existing draft message." }))
) {}

export declare namespace M365SendDraftMessageRequest {
  /**
   * {@link M365SendDraftMessageRequest} as it is encoded.
   *
   * @see {@link M365SendDraftMessageRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly messageId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Request for deleting a draft message.
 *
 * **Details**
 *
 * Request for deleting a draft message (Outlook moves it to Deleted Items).
 *
 * @see {@link M365DeleteDraftMessageRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DeleteDraftMessageRequest extends S.Opaque<
  M365DeleteDraftMessageRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    messageId: GraphPathSegment.annotateKey({ description: "Graph id of the draft message." }),
    userId: mailboxUserId("Mailbox user id or address; required on the app-only lane.")
  }).pipe($I.annotate("M365DeleteDraftMessageRequest", { description: "Request for deleting a draft message." }))
) {}

export declare namespace M365DeleteDraftMessageRequest {
  /**
   * {@link M365DeleteDraftMessageRequest} as it is encoded.
   *
   * @see {@link M365DeleteDraftMessageRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly messageId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Successfully downloaded drive item content.
 *
 * @see {@link M365DownloadedContent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DownloadedContent extends S.Opaque<M365DownloadedContent, { readonly brand: unique symbol }>()(
  S.TaggedStruct("M365DownloadedContent", {
    bytes: S.Uint8Array.annotateKey({ description: "Downloaded file bytes." }),
    item: GraphDriveItem.annotateKey({ description: "Graph driveItem metadata for the downloaded content." })
  }).pipe(
    $I.annotate("M365DownloadedContent", {
      description: "Successfully downloaded drive item content."
    })
  )
) {}

export declare namespace M365DownloadedContent {
  /**
   * {@link M365DownloadedContent} as it is encoded.
   *
   * @see {@link M365DownloadedContent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "M365DownloadedContent"
    readonly bytes: Uint8Array
    readonly item: GraphDriveItem.Encoded
  }
}

/**
 * Drive item content skipped because it appears protected or encrypted.
 *
 * **Details**
 *
 * Graph `v1.0` does not expose a complete Purview/RMS decrypted-content signal.
 * v1 uses protected file extension heuristics (`.pfile`, `.ppdf`, `.pdocx`,
 * etc.) and intentionally avoids tenant-wide decrypt grants.
 *
 * @see {@link M365SkippedEncryptedItem.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365SkippedEncryptedItem extends S.Opaque<M365SkippedEncryptedItem, { readonly brand: unique symbol }>()(
  S.TaggedStruct("M365SkippedEncryptedItem", {
    item: GraphDriveItem.annotateKey({ description: "Graph driveItem metadata for the skipped item." }),
    reason: S.String.annotateKey({ description: "Sanitized skip reason; never file content." })
  }).pipe(
    $I.annotate("M365SkippedEncryptedItem", {
      description: "Drive item content skipped because it appears protected or encrypted."
    })
  )
) {}

export declare namespace M365SkippedEncryptedItem {
  /**
   * {@link M365SkippedEncryptedItem} as it is encoded.
   *
   * @see {@link M365SkippedEncryptedItem} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "M365SkippedEncryptedItem"
    readonly item: GraphDriveItem.Encoded
    readonly reason: string
  }
}

/**
 * Download result for a drive item, including protected/encrypted skips.
 *
 * @see {@link M365DriveItemDownload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365DriveItemDownload = S.Union([M365DownloadedContent, M365SkippedEncryptedItem]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("M365DriveItemDownload", {
    description: "Download result for a drive item, including protected/encrypted skips."
  })
)

export type M365DriveItemDownload = typeof M365DriveItemDownload.Type

export declare namespace M365DriveItemDownload {
  /**
   * {@link M365DriveItemDownload} as it is encoded.
   *
   * @see {@link M365DriveItemDownload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = M365DownloadedContent.Encoded | M365SkippedEncryptedItem.Encoded
}

/**
 * A contact create body; no mailbox contact update is provided.
 *
 * @see {@link M365ContactDraft.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ContactDraft extends S.Opaque<M365ContactDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    displayName: S.NonEmptyString,
    givenName: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    surname: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    companyName: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    emailAddresses: S.Array(S.Struct({ address: S.NonEmptyString, name: S.String })),
    businessPhones: S.Array(S.String),
    categories: S.Array(S.NonEmptyString),
    singleValueExtendedProperties: S.Array(GraphContactProperty)
  }).pipe(
    $I.annotate("M365ContactDraft", {
      description: "A contact create body; no mailbox contact update is provided."
    })
  )
) {}

export declare namespace M365ContactDraft {
  /**
   * {@link M365ContactDraft} as it is encoded.
   *
   * @see {@link M365ContactDraft} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly displayName: string
    readonly givenName?: string
    readonly surname?: string
    readonly companyName?: string
    readonly emailAddresses: ReadonlyArray<{ readonly address: string; readonly name: string }>
    readonly businessPhones: ReadonlyArray<string>
    readonly categories: ReadonlyArray<string>
    readonly singleValueExtendedProperties: ReadonlyArray<GraphContactProperty.Encoded>
  }
}

/**
 * Create a contact in the default or an explicit folder.
 *
 * @see {@link M365CreateContactRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365CreateContactRequest extends S.Opaque<M365CreateContactRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    contact: M365ContactDraft,
    folderId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)),
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("M365CreateContactRequest", {
      description: "Create a contact in the default or an explicit folder."
    })
  )
) {}

export declare namespace M365CreateContactRequest {
  /**
   * {@link M365CreateContactRequest} as it is encoded.
   *
   * @see {@link M365CreateContactRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly contact: M365ContactDraft.Encoded
    readonly folderId?: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * List a page of personal contacts with optional marker expansion.
 *
 * @see {@link M365ListContactsRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListContactsRequest extends S.Opaque<M365ListContactsRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    folderId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)),
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)),
    nextLink: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    expandMarker: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false)))
  }).pipe(
    $I.annotate("M365ListContactsRequest", {
      description: "List a page of personal contacts with optional marker expansion."
    })
  )
) {}

export declare namespace M365ListContactsRequest {
  /**
   * {@link M365ListContactsRequest} as it is encoded.
   *
   * @see {@link M365ListContactsRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly folderId?: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
    readonly nextLink?: string
    readonly expandMarker: boolean
  }
}

/**
 * Create a dedicated contact folder.
 *
 * @see {@link M365CreateContactFolderRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365CreateContactFolderRequest extends S.Opaque<
  M365CreateContactFolderRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    displayName: S.NonEmptyString,
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe($I.annotate("M365CreateContactFolderRequest", { description: "Create a dedicated contact folder." }))
) {}

export declare namespace M365CreateContactFolderRequest {
  /**
   * {@link M365CreateContactFolderRequest} as it is encoded.
   *
   * @see {@link M365CreateContactFolderRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly displayName: string
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * List root folders or one folder’s children, with pagination.
 *
 * @see {@link M365ListContactFoldersRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ListContactFoldersRequest extends S.Opaque<
  M365ListContactFoldersRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    parentFolderId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)),
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)),
    nextLink: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("M365ListContactFoldersRequest", {
      description: "List root folders or one folder’s children, with pagination."
    })
  )
) {}

export declare namespace M365ListContactFoldersRequest {
  /**
   * {@link M365ListContactFoldersRequest} as it is encoded.
   *
   * @see {@link M365ListContactFoldersRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly parentFolderId?: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
    readonly nextLink?: string
  }
}

/**
 * Delete a contact, optionally conditional on its change key.
 *
 * @see {@link M365DeleteContactRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DeleteContactRequest extends S.Opaque<M365DeleteContactRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    folderId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)),
    contactId: GraphPathSegment,
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone)),
    changeKey: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("M365DeleteContactRequest", {
      description: "Delete a contact, optionally conditional on its change key."
    })
  )
) {}

export declare namespace M365DeleteContactRequest {
  /**
   * {@link M365DeleteContactRequest} as it is encoded.
   *
   * @see {@link M365DeleteContactRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly folderId?: GraphPathSegment.Encoded
    readonly contactId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
    readonly changeKey?: string
  }
}

/**
 * Remove a journal-owned folder after the job proves it empty.
 *
 * @see {@link M365DeleteContactFolderRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365DeleteContactFolderRequest extends S.Opaque<
  M365DeleteContactFolderRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    folderId: GraphPathSegment,
    userId: S.OptionFromOptionalKey(GraphPathSegment).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("M365DeleteContactFolderRequest", {
      description: "Remove a journal-owned folder after the job proves it empty."
    })
  )
) {}

export declare namespace M365DeleteContactFolderRequest {
  /**
   * {@link M365DeleteContactFolderRequest} as it is encoded.
   *
   * @see {@link M365DeleteContactFolderRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly folderId: GraphPathSegment.Encoded
    readonly userId?: GraphPathSegment.Encoded
  }
}

/**
 * Paged GraphContact records.
 *
 * @see {@link M365ContactCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365ContactCollection = GraphCollection(GraphContact).pipe(
  $I.annotate("M365ContactCollection", { description: "Paged GraphContact records." })
)

export type M365ContactCollection = typeof M365ContactCollection.Type

export declare namespace M365ContactCollection {
  /**
   * {@link M365ContactCollection} as it is encoded.
   *
   * @see {@link M365ContactCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphContact.Encoded>
  }
}

/**
 * Paged GraphContactFolder records.
 *
 * @see {@link M365ContactFolderCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365ContactFolderCollection = GraphCollection(GraphContactFolder).pipe(
  $I.annotate("M365ContactFolderCollection", { description: "Paged GraphContactFolder records." })
)

export type M365ContactFolderCollection = typeof M365ContactFolderCollection.Type

export declare namespace M365ContactFolderCollection {
  /**
   * {@link M365ContactFolderCollection} as it is encoded.
   *
   * @see {@link M365ContactFolderCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly "@odata.context"?: string | null | undefined
    readonly "@odata.count"?: number | null | undefined
    readonly "@odata.deltaLink"?: string | null | undefined
    readonly "@odata.nextLink"?: string | null | undefined
    readonly value: ReadonlyArray<GraphContactFolder.Encoded>
  }
}

/**
 * Fixed extended-property identifier for contact seeding runs.
 *
 * @category constants
 */
export const M365_CONTACT_SEED_PROPERTY_ID = "String {5e778cb1-783b-4dd6-a042-b85a873a1f18} Name beepSeedRun"

/**
 * Public Microsoft 365 driver service shape.
 *
 * @category services
 */
export interface M365Shape {
  readonly createContact: (request: M365CreateContactRequest) => Effect.Effect<GraphContact, M365Error>
  readonly createContactFolder: (
    request: M365CreateContactFolderRequest
  ) => Effect.Effect<GraphContactFolder, M365Error>
  readonly listContacts: (request: M365ListContactsRequest) => Effect.Effect<M365ContactCollection, M365Error>
  readonly listContactFolders: (
    request: M365ListContactFoldersRequest
  ) => Effect.Effect<M365ContactFolderCollection, M365Error>
  readonly deleteContact: (request: M365DeleteContactRequest) => Effect.Effect<void, M365Error>
  readonly deleteContactFolder: (request: M365DeleteContactFolderRequest) => Effect.Effect<void, M365Error>

  readonly addMessageAttachment: (request: M365AddMessageAttachmentRequest) => Effect.Effect<GraphAttachment, M365Error>
  readonly createDraftMessage: (request: M365CreateDraftMessageRequest) => Effect.Effect<GraphMessage, M365Error>
  readonly createEvent: (request: M365CreateEventRequest) => Effect.Effect<GraphEvent, M365Error>
  readonly createMasterCategory: (
    request: M365CreateMasterCategoryRequest
  ) => Effect.Effect<GraphOutlookCategory, M365Error>
  readonly deleteDraftMessage: (request: M365DeleteDraftMessageRequest) => Effect.Effect<void, M365Error>
  readonly deleteEvent: (request: M365DeleteEventRequest) => Effect.Effect<void, M365Error>
  readonly deltaDriveItems: (request: M365DeltaDriveItemsRequest) => Effect.Effect<M365DriveItemCollection, M365Error>
  readonly downloadDriveItemContent: (
    request: M365DownloadDriveItemContentRequest
  ) => Effect.Effect<M365DriveItemDownload, M365Error>
  readonly downloadMessageAttachment: (
    request: M365DownloadMessageAttachmentRequest
  ) => Effect.Effect<M365AttachmentContent, M365Error>
  readonly ensureMasterCategories: (
    request: M365EnsureMasterCategoriesRequest
  ) => Effect.Effect<M365EnsuredMasterCategories, M365Error>
  readonly findEventsByIdempotencyKey: (
    request: M365FindEventsByIdempotencyKeyRequest
  ) => Effect.Effect<M365EventCollection, M365Error>
  readonly getEvent: (request: M365GetEventRequest) => Effect.Effect<GraphEvent, M365Error>
  readonly getListItem: (request: M365GetListItemRequest) => Effect.Effect<GraphListItem, M365Error>
  readonly getMailFolder: (request: M365GetMailFolderRequest) => Effect.Effect<GraphMailFolder, M365Error>
  readonly getMessage: (request: M365GetMessageRequest) => Effect.Effect<GraphMessage, M365Error>
  readonly getMessageAuthoredText: (
    request: M365GetMessageRequest
  ) => Effect.Effect<GraphMessageAuthoredText, M365Error>
  readonly getSite: (request: M365GetSiteRequest) => Effect.Effect<GraphSite, M365Error>
  readonly listDriveItemVersions: (
    request: M365ListDriveItemVersionsRequest
  ) => Effect.Effect<M365DriveItemVersionCollection, M365Error>
  readonly listDrives: (request: M365ListDrivesRequest) => Effect.Effect<M365DriveCollection, M365Error>
  readonly listEvents: (request: M365ListEventsRequest) => Effect.Effect<M365EventCollection, M365Error>
  readonly listMasterCategories: (
    request: M365ListMasterCategoriesRequest
  ) => Effect.Effect<M365OutlookCategoryCollection, M365Error>
  readonly listMessageAttachments: (
    request: M365ListMessageAttachmentsRequest
  ) => Effect.Effect<M365AttachmentCollection, M365Error>
  readonly listMessages: (request: M365ListMessagesRequest) => Effect.Effect<M365MessageCollection, M365Error>
  readonly listSites: (request: M365ListSitesRequest) => Effect.Effect<M365SiteCollection, M365Error>
  readonly sendDraftMessage: (request: M365SendDraftMessageRequest) => Effect.Effect<void, M365Error>
  readonly updateEvent: (request: M365UpdateEventRequest) => Effect.Effect<GraphEvent, M365Error>
  readonly updateMessageCategories: (
    request: M365UpdateMessageCategoriesRequest
  ) => Effect.Effect<GraphMessage, M365Error>
}

const decodeRequest = <A, RD>({
  rawRequest,
  resource,
  schema
}: {
  readonly rawRequest: unknown
  readonly resource: string
  readonly schema: S.Decoder<A, RD>
}): Effect.Effect<A, M365Error, RD> =>
  S.is(schema)(rawRequest)
    ? Effect.succeed(rawRequest)
    : S.decodeEffect(schema)(rawRequest).pipe(
        Effect.mapError((cause) => M365Error.fromReason("RequestEncoding", { cause, resource }))
      )

const queryString = (params: ReadonlyArray<QueryParam>): string => {
  const pairs = pipe(
    params,
    A.map(([key, value]) =>
      pipe(
        value,
        O.map((given) => `${key}=${encodeURIComponent(`${given}`)}`)
      )
    ),
    A.getSomes
  )

  return A.isReadonlyArrayEmpty(pairs) ? "" : `?${A.join(pairs, "&")}`
}

const graphUrl = ({
  config,
  params,
  path
}: {
  readonly config: M365ServiceConfig
  readonly params: ReadonlyArray<QueryParam>
  readonly path: string
}): string => `${config.graphBaseUrl}${path}${queryString(params)}`

type RequestHeaders = Readonly<Record<string, string>>

const NO_HEADERS: RequestHeaders = {}

const signedJsonGet = Effect.fnUntraced(function* ({
  auth,
  headers,
  url
}: {
  readonly auth: M365AuthShape
  readonly headers: RequestHeaders
  readonly url: string
}): Effect.fn.Return<HttpClientRequest.HttpClientRequest, M365Error> {
  const token = yield* auth.acquireToken
  return pipe(
    HttpClientRequest.get(url),
    HttpClientRequest.bearerToken(token),
    HttpClientRequest.accept(REQUEST_ACCEPT),
    HttpClientRequest.setHeaders(headers)
  )
})

const signedGetWithoutJsonAccept = Effect.fnUntraced(function* ({
  auth,
  url
}: {
  readonly auth: M365AuthShape
  readonly url: string
}): Effect.fn.Return<HttpClientRequest.HttpClientRequest, M365Error> {
  const token = yield* auth.acquireToken
  return pipe(HttpClientRequest.get(url), HttpClientRequest.bearerToken(token))
})

// literal-case: HTTP's own method names, sent as written
const M365WriteMethod = LiteralKit(["POST", "PATCH", "DELETE"]).pipe(
  $I.annotate("M365WriteMethod", {
    description: "HTTP methods the Microsoft 365 driver uses for mailbox writes."
  })
)
type M365WriteMethod = typeof M365WriteMethod.Type

class M365WriteCall extends S.Opaque<M365WriteCall, { readonly brand: unique symbol }>()(
  S.Struct({
    body: S.Option(S.Unknown),
    headers: S.Record(S.String, S.String),
    method: M365WriteMethod,
    resource: S.String,
    url: S.String
  }).pipe(
    $I.annotate("M365WriteCall", {
      description: "One encoded Microsoft Graph write: method, URL, extra headers and optional JSON body."
    })
  )
) {}

const signedWrite = Effect.fnUntraced(function* ({
  auth,
  call
}: {
  readonly auth: M365AuthShape
  readonly call: M365WriteCall
}): Effect.fn.Return<HttpClientRequest.HttpClientRequest, M365Error> {
  const token = yield* auth.acquireToken
  const request = pipe(
    HttpClientRequest.make(call.method)(call.url),
    HttpClientRequest.bearerToken(token),
    HttpClientRequest.accept(REQUEST_ACCEPT),
    HttpClientRequest.setHeaders(call.headers)
  )
  return yield* pipe(
    call.body,
    O.match({
      onNone: () => Effect.succeed(request),
      onSome: (body) =>
        HttpClientRequest.bodyJson(request, body).pipe(
          Effect.mapError((cause) =>
            M365Error.fromReason("RequestEncoding", { cause, resource: call.resource, url: call.url })
          )
        )
    })
  )
})

const AUTHORED_TEXT_SELECT = "id,internetMessageId,receivedDateTime,from,sender,uniqueBody"
const PREFER_TEXT_BODY = { Prefer: 'outlook.body-content-type="text"' }

const unsignedGet = (url: string): Effect.Effect<HttpClientRequest.HttpClientRequest, M365Error> =>
  Effect.succeed(HttpClientRequest.get(url))

const retryAfterSeconds = (response: HttpClientResponse.HttpClientResponse): O.Option<number> =>
  pipe(
    Headers.get(response.headers, "retry-after"),
    O.flatMap((value) => RetryAfterSeconds.decodeOption(value))
  )

const ensureSuccess = Effect.fnUntraced(function* ({
  resource,
  response,
  url
}: {
  readonly resource: string
  readonly response: HttpClientResponse.HttpClientResponse
  readonly url: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, M365Error> {
  if (response.status >= 200 && response.status < 300) {
    return response
  }

  if (response.status === 429 || response.status === 503) {
    return yield* M365Error.fromReason("Throttled", {
      resource,
      status: response.status,
      url,
      ...getSomesStruct({ retryAfterSeconds: retryAfterSeconds(response) })
    })
  }

  return yield* M365Error.fromReason("ResponseStatus", { resource, status: response.status, url })
})

const isThrottled = (error: M365Error): boolean => M365ErrorReason.is.Throttled(error.reason)

const isRejectedBeforeProcessing = (error: M365Error): boolean => isThrottled(error) && O.contains(error.status, 429)

type M365RetryAttempt = {
  readonly client: HttpClient.HttpClient
  readonly isRetryable: (error: M365Error) => boolean
  readonly makeRequest: Effect.Effect<HttpClientRequest.HttpClientRequest, M365Error>
  readonly remaining: number
  readonly resource: string
  readonly url: string
}

const executeWithRetry = Effect.fnUntraced(function* (
  attempt: M365RetryAttempt
): Effect.fn.Return<HttpClientResponse.HttpClientResponse, M365Error> {
  const request = yield* attempt.makeRequest
  const response = yield* attempt.client
    .execute(request)
    .pipe(
      Effect.mapError((cause) =>
        M365Error.fromReason("Transport", { cause, resource: attempt.resource, url: attempt.url })
      )
    )

  return yield* ensureSuccess({ resource: attempt.resource, response, url: attempt.url }).pipe(
    Effect.catchIf(
      (error) => attempt.isRetryable(error) && attempt.remaining > 0,
      (error) =>
        pipe(
          O.match(error.retryAfterSeconds, {
            onNone: () => DEFAULT_THROTTLE_RETRY_AFTER,
            onSome: Duration.seconds
          }),
          Effect.sleep,
          Effect.flatMap(() => executeWithRetry(Struct.assign(attempt, { remaining: attempt.remaining - 1 })))
        )
    )
  )
})

const decodeJsonResponse = Effect.fnUntraced(function* <A, RD>({
  resource,
  response,
  schema,
  url
}: {
  readonly resource: string
  readonly response: HttpClientResponse.HttpClientResponse
  readonly schema: S.Decoder<A, RD>
  readonly url: string
}): Effect.fn.Return<A, M365Error, RD> {
  const body = yield* response.json.pipe(
    Effect.mapError((cause) =>
      M365Error.fromReason("ResponseDecoding", { cause, resource, status: response.status, url })
    )
  )
  return yield* S.decodeEffect(schema)(body).pipe(
    Effect.mapError((cause) =>
      M365Error.fromReason("ResponseDecoding", { cause, resource, status: response.status, url })
    )
  )
})

const isAmbiguousCreateFailure = (error: M365Error): boolean =>
  M365ErrorReason.is.Transport(error.reason) || (isThrottled(error) && !isRejectedBeforeProcessing(error))

const executeWrite = Effect.fnUntraced(function* ({
  call,
  runtime
}: {
  readonly call: M365WriteCall
  readonly runtime: M365Runtime
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, M365Error> {
  const execute = (isRetryable: (error: M365Error) => boolean) =>
    executeWithRetry({
      client: runtime.client,
      isRetryable,
      makeRequest: signedWrite({ auth: runtime.auth, call }),
      remaining: runtime.config.maxRetries,
      resource: call.resource,
      url: call.url
    })

  const replayableFinalStateFailure = isThrottled

  return yield* M365WriteMethod.is.POST(call.method)
    ? execute(isRejectedBeforeProcessing).pipe(
        Effect.mapError((error) =>
          isAmbiguousCreateFailure(error)
            ? M365Error.fromReason("AmbiguousWrite", {
                cause: error,
                resource: call.resource,
                url: call.url,
                ...getSomesStruct({ status: error.status })
              })
            : error
        )
      )
    : execute(replayableFinalStateFailure)
})

const executeBodilessWrite = ({
  method,
  resource,
  runtime,
  url
}: {
  readonly method: M365WriteMethod
  readonly resource: string
  readonly runtime: M365Runtime
  readonly url: string
}): Effect.Effect<HttpClientResponse.HttpClientResponse, M365Error> =>
  executeWrite({
    call: M365WriteCall.make({ body: O.none(), headers: NO_HEADERS, method, resource, url }),
    runtime
  })

const executeJsonWrite = Effect.fnUntraced(function* <A, RD>({
  call,
  runtime,
  schema
}: {
  readonly call: M365WriteCall
  readonly runtime: M365Runtime
  readonly schema: S.Decoder<A, RD>
}): Effect.fn.Return<A, M365Error, RD> {
  const response = yield* executeWrite({ call, runtime })
  return yield* decodeJsonResponse({ resource: call.resource, response, schema, url: call.url })
})

const executeJson = Effect.fnUntraced(function* <A, RD>({
  headers,
  resource,
  runtime,
  schema,
  url
}: {
  readonly headers: RequestHeaders
  readonly resource: string
  readonly runtime: M365Runtime
  readonly schema: S.Decoder<A, RD>
  readonly url: string
}): Effect.fn.Return<A, M365Error, RD> {
  const response = yield* executeWithRetry({
    client: runtime.client,
    isRetryable: isThrottled,
    makeRequest: signedJsonGet({ auth: runtime.auth, headers, url }),
    remaining: runtime.config.maxRetries,
    resource,
    url
  })
  return yield* decodeJsonResponse({ resource, response, schema, url })
})

const executeBytes = Effect.fnUntraced(function* ({
  makeRequest,
  resource,
  runtime,
  url
}: {
  readonly makeRequest: Effect.Effect<HttpClientRequest.HttpClientRequest, M365Error>
  readonly resource: string
  readonly runtime: M365Runtime
  readonly url: string
}): Effect.fn.Return<Uint8Array, M365Error> {
  const response = yield* executeWithRetry({
    client: runtime.client,
    isRetryable: isThrottled,
    makeRequest,
    remaining: runtime.config.maxRetries,
    resource,
    url
  })
  const buffer = yield* response.arrayBuffer.pipe(
    Effect.mapError((cause) =>
      M365Error.fromReason("ResponseDecoding", { cause, resource, status: response.status, url })
    )
  )
  const bytes = new Uint8Array(buffer)
  return bytes
})

const protectedByExtension = (item: GraphDriveItem): boolean =>
  O.exists(item.name, (name) => PROTECTED_EXTENSION.test(name))

const driveItemDownloadUrl = ({
  item,
  resource,
  url
}: {
  readonly item: GraphDriveItem
  readonly resource: string
  readonly url: string
}): Effect.Effect<string, M365Error> =>
  pipe(
    item["@microsoft.graph.downloadUrl"],
    O.match({
      onNone: () =>
        M365Error.failEffectFromReason("ResponseDecoding", {
          itemId: item.id,
          resource,
          url
        }),
      onSome: Effect.succeed
    })
  )

type M365GraphLinkCheck = {
  readonly config: M365ServiceConfig
  readonly link: string
  readonly resource: string
}

const isTrustedGraphLink = ({ config, link, resource }: M365GraphLinkCheck): Effect.Effect<boolean, M365Error> =>
  Effect.try({
    try: () => {
      const base = new URL(config.graphBaseUrl)
      const candidate = new URL(link)
      const basePathWithBoundary = Str.endsWith("/")(base.pathname) ? base.pathname : `${base.pathname}/`

      return (
        candidate.origin === base.origin &&
        (candidate.pathname === base.pathname || Str.startsWith(basePathWithBoundary)(candidate.pathname))
      )
    },
    catch: (cause) => M365Error.fromReason("RequestEncoding", { cause, resource, url: link })
  })

const trustedGraphLink = (check: M365GraphLinkCheck): Effect.Effect<string, M365Error> =>
  pipe(
    isTrustedGraphLink(check),
    Effect.flatMap((isTrusted) =>
      isTrusted
        ? Effect.succeed(check.link)
        : M365Error.failEffectFromReason("RequestEncoding", { resource: check.resource, url: check.link })
    )
  )

const deltaUrl = ({
  config,
  request
}: {
  readonly config: M365ServiceConfig
  readonly request: M365DeltaDriveItemsRequest
}): Effect.Effect<string, M365Error> =>
  pipe(
    request.deltaLink,
    O.match({
      onNone: () =>
        Effect.succeed(graphUrl({ config, params: NO_PARAMS, path: `/drives/${request.driveId}/root/delta` })),
      onSome: (link) => trustedGraphLink({ config, link, resource: "driveItems" })
    })
  )

const signedInUserPath = ({
  config,
  path,
  resource
}: {
  readonly config: M365ServiceConfig
  readonly path: string
  readonly resource: string
}): Effect.Effect<string, M365Error> =>
  M365Lane.is.AppOnly(config.lane)
    ? M365Error.failEffectFromReason("RequestEncoding", { resource })
    : Effect.succeed(path)

type M365MailboxRoute = {
  readonly config: M365ServiceConfig
  readonly resource: string
  readonly suffix: string
  readonly userId: O.Option<string>
}

const mailboxPath = ({ config, resource, suffix, userId }: M365MailboxRoute): Effect.Effect<string, M365Error> =>
  pipe(
    userId,
    O.match({
      onNone: () => signedInUserPath({ config, path: `/me/${suffix}`, resource }),
      onSome: (id) => Effect.succeed(`/users/${id}/${suffix}`)
    })
  )

const mailboxUrl = (
  route: M365MailboxRoute & { readonly params: ReadonlyArray<QueryParam> }
): Effect.Effect<string, M365Error> =>
  pipe(
    mailboxPath(route),
    Effect.map((path) => graphUrl({ config: route.config, params: route.params, path }))
  )

const bodyContentTypeHeaders: (bodyContentType: O.Option<GraphBodyContentType>) => RequestHeaders = O.match({
  onNone: () => NO_HEADERS,
  onSome: (contentType) => ({ prefer: `outlook.body-content-type="${contentType}"` })
})

const encodeWriteBody = <Sch extends S.Top>({
  resource,
  schema
}: {
  readonly resource: string
  readonly schema: Sch
}): ((value: Sch["Type"]) => Effect.Effect<Sch["Encoded"], M365Error, Sch["EncodingServices"]>) => {
  const encode = S.encodeEffect(schema)

  return (value) =>
    encode(value).pipe(Effect.mapError((cause) => M365Error.fromReason("RequestEncoding", { cause, resource })))
}

const encodeEventDraft = encodeWriteBody({ resource: "events", schema: M365EventDraft })
const encodeEventPatch = encodeWriteBody({ resource: "events", schema: M365EventPatch })
const encodeMasterCategoryDraft = encodeWriteBody({ resource: "masterCategories", schema: M365MasterCategoryDraft })
const encodeContactDraft = encodeWriteBody({ resource: "contacts", schema: M365ContactDraft })

const idempotencyKeyFields = (key: O.Option<M365IdempotencyKey>) =>
  getSomesStruct({
    singleValueExtendedProperties: O.map(key, (value) => [{ id: M365_IDEMPOTENCY_KEY_PROPERTY_ID, value }]),
    transactionId: key
  })

const idempotencyKeyFilter = (key: M365IdempotencyKey): string =>
  `singleValueExtendedProperties/Any(ep: ep/id eq '${M365_IDEMPOTENCY_KEY_PROPERTY_ID}' and ep/value eq '${key}')`

const IDEMPOTENCY_KEY_EXPAND = `singleValueExtendedProperties($filter=id eq '${M365_IDEMPOTENCY_KEY_PROPERTY_ID}')`
const ATTACHMENT_METADATA_SELECT = "id,name,contentType,size,isInline,lastModifiedDateTime"
const CONFLICT_STATUS = 409

const changeKeyHeaders: (changeKey: O.Option<string>) => RequestHeaders = O.match({
  onNone: () => NO_HEADERS,
  onSome: (key) => ({ "if-match": `W/"${key}"` })
})

const graphRecipients = A.map((address: M365MailAddress) => ({ emailAddress: { address } }))

const draftMessageBody = (draft: M365MailDraft) => ({
  bccRecipients: graphRecipients(draft.bccRecipients),
  body: { content: draft.body.content, contentType: draft.body.contentType },
  ccRecipients: graphRecipients(draft.ccRecipients),
  subject: draft.subject,
  toRecipients: graphRecipients(draft.toRecipients)
})

const FILE_ATTACHMENT_ODATA_TYPE = "#microsoft.graph.fileAttachment"
const UPLOAD_CHUNK_CONTENT_TYPE = "application/octet-stream"
const UPLOAD_CHUNK_RESOURCE = "attachmentUploadChunks"

const GraphUploadUrl = S.String.check(
  S.makeFilter(Str.startsWith("https://"), {
    title: "Graph upload URL",
    description:
      "An https upload-session URL returned by Microsoft Graph. It carries its own short-lived token in the query string and receives the bytes unsigned, so any other scheme is refused."
  })
).pipe(
  $I.annotate("GraphUploadUrl", {
    description: "Pre-authenticated https upload-session URL returned by Microsoft Graph (never logged)."
  })
)

class GraphUploadSession extends S.Opaque<GraphUploadSession, { readonly brand: unique symbol }>()(
  S.Struct({
    uploadUrl: GraphUploadUrl
  }).pipe(
    $I.annotate("GraphUploadSession", {
      description: "Microsoft Graph attachment upload session (the pre-authenticated chunk URL only)."
    })
  )
) {}

class M365UploadChunk extends S.Opaque<M365UploadChunk, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.Uint8Array,
    start: S.Natural,
    total: S.Natural
  }).pipe(
    $I.annotate("M365UploadChunk", {
      description: "One byte range of an attachment upload session: its bytes, start offset and the total size."
    })
  )
) {}

const uploadChunks = (content: Uint8Array): ReadonlyArray<M365UploadChunk> =>
  A.makeBy(Math.ceil(content.byteLength / M365_ATTACHMENT_UPLOAD_CHUNK_BYTES), (index) => {
    const start = index * M365_ATTACHMENT_UPLOAD_CHUNK_BYTES
    return M365UploadChunk.make({
      bytes: content.subarray(start, start + M365_ATTACHMENT_UPLOAD_CHUNK_BYTES),
      start,
      total: content.byteLength
    })
  })

const unsignedChunkPut = ({
  chunk,
  uploadUrl
}: {
  readonly chunk: M365UploadChunk
  readonly uploadUrl: string
}): Effect.Effect<HttpClientRequest.HttpClientRequest, M365Error> =>
  Effect.succeed(
    pipe(
      HttpClientRequest.put(uploadUrl),
      HttpClientRequest.bodyUint8Array(chunk.bytes, UPLOAD_CHUNK_CONTENT_TYPE),
      HttpClientRequest.setHeader(
        "content-range",
        `bytes ${chunk.start}-${chunk.start + chunk.bytes.byteLength - 1}/${chunk.total}`
      )
    )
  )

// The id is the last path segment of the location, or the quoted key of an `('id')` segment.
const attachmentIdFromLocation = ({
  location,
  uploadUrl
}: {
  readonly location: string
  readonly uploadUrl: string
}): O.Option<string> =>
  pipe(
    O.liftThrowable(() => new URL(location, uploadUrl).pathname)(),
    O.flatMap(flow(Str.split("/"), A.last)),
    O.flatMap((segment) =>
      pipe(
        Str.match(/\('([^']+)'\)$/)(segment),
        O.flatMap(A.get(1)),
        O.orElseSome(() => segment)
      )
    ),
    O.flatMap(O.liftThrowable(decodeURIComponent)),
    O.filter(Str.isNonEmpty)
  )

const uploadAttachmentInChunks = Effect.fnUntraced(function* ({
  request,
  runtime,
  sessionUrl
}: {
  readonly request: M365AddMessageAttachmentRequest
  readonly runtime: M365Runtime
  readonly sessionUrl: string
}): Effect.fn.Return<GraphAttachment, M365Error> {
  const size = request.content.byteLength
  const session = yield* executeJsonWrite({
    call: M365WriteCall.make({
      body: O.some({
        AttachmentItem: { attachmentType: "file", contentType: request.contentType, name: request.name, size }
      }),
      headers: NO_HEADERS,
      method: "POST",
      resource: "attachments",
      url: sessionUrl
    }),
    runtime,
    schema: GraphUploadSession
  })
  const chunks = uploadChunks(request.content)
  const tokenFreeErrorUrl = sessionUrl
  const uploadUrlTracingDisabled = (): boolean => true
  const responses = yield* Effect.forEach(
    chunks,
    (chunk) =>
      executeWithRetry({
        client: runtime.client,
        isRetryable: isThrottled,
        makeRequest: unsignedChunkPut({ chunk, uploadUrl: session.uploadUrl }),
        remaining: runtime.config.maxRetries,
        resource: UPLOAD_CHUNK_RESOURCE,
        url: tokenFreeErrorUrl
      }),
    { concurrency: 1 }
  ).pipe(Effect.provideService(HttpClient.TracerDisabledWhen, uploadUrlTracingDisabled))
  const id = yield* pipe(
    A.last(responses),
    O.flatMap((response) => Headers.get(response.headers, "location")),
    O.flatMap((location) => attachmentIdFromLocation({ location, uploadUrl: session.uploadUrl })),
    O.match({
      onNone: () =>
        M365Error.failEffectFromReason("ResponseDecoding", { resource: UPLOAD_CHUNK_RESOURCE, url: sessionUrl }),
      onSome: Effect.succeed
    })
  )
  return GraphAttachment.make({
    "@odata.type": O.some(FILE_ATTACHMENT_ODATA_TYPE),
    contentType: O.some(request.contentType),
    id,
    name: O.some(request.name),
    size: O.some(size)
  })
})

const loadEnvConfig = Effect.fn("M365.loadEnvConfig")(function* (): Effect.fn.Return<
  M365ConfigInput,
  M365Error | Config.ConfigError
> {
  const tenantId = yield* Config.String("M365_TENANT_ID")
  const clientId = yield* Config.String("M365_CLIENT_ID")
  const authority = yield* Config.String("M365_AUTHORITY").pipe(Config.option)
  const graphBaseUrl = yield* Config.String("M365_GRAPH_BASE_URL").pipe(Config.option)
  const maxRetries = yield* Config.Int("M365_MAX_RETRIES").pipe(Config.option)
  const redirectUri = yield* Config.String("M365_REDIRECT_URI").pipe(Config.option)
  const scopesText = yield* Config.String("M365_SCOPES").pipe(Config.option)
  const tokenCachePath = yield* Config.String("M365_TOKEN_CACHE_PATH").pipe(Config.option)
  const scopes = yield* pipe(
    scopesText,
    O.match({
      onNone: () => Effect.succeed(O.none<M365ConfigInput["scopes"]>()),
      onSome: (value) =>
        M365ScopesFromCsv.decodeEffect(value).pipe(
          Effect.asSome,
          Effect.mapError((cause) => M365Error.fromReason("Config", { cause }))
        )
    })
  )

  return yield* M365ConfigInput.decodeUnknownEffect({
    clientId,
    tenantId,
    ...getSomesStruct({
      authority,
      graphBaseUrl,
      maxRetries,
      redirectUri,
      scopes,
      tokenCachePath
    })
  }).pipe(Effect.mapError((cause) => M365Error.fromReason("Config", { cause })))
})

type M365MailboxCall = {
  readonly runtime: M365Runtime
  readonly userId: O.Option<string>
}

const readMasterCategories = Effect.fnUntraced(function* ({
  runtime,
  userId
}: M365MailboxCall): Effect.fn.Return<M365OutlookCategoryCollection, M365Error> {
  const url = yield* mailboxUrl({
    config: runtime.config,
    params: NO_PARAMS,
    resource: "masterCategories",
    suffix: "outlook/masterCategories",
    userId
  })
  return yield* executeJson({
    headers: NO_HEADERS,
    resource: "masterCategories",
    runtime,
    schema: M365OutlookCategoryCollection,
    url
  })
})

const postMasterCategory = Effect.fnUntraced(function* ({
  category,
  runtime,
  userId
}: M365MailboxCall & { readonly category: M365MasterCategoryDraft }): Effect.fn.Return<
  GraphOutlookCategory,
  M365Error
> {
  const url = yield* mailboxUrl({
    config: runtime.config,
    params: NO_PARAMS,
    resource: "masterCategories",
    suffix: "outlook/masterCategories",
    userId
  })
  const body = yield* encodeMasterCategoryDraft(category)
  return yield* executeJsonWrite({
    call: M365WriteCall.make({
      body: O.some(body),
      headers: NO_HEADERS,
      method: "POST",
      resource: "masterCategories",
      url
    }),
    runtime,
    schema: GraphOutlookCategory
  })
})

const createMasterCategoryUnlessPresent = (
  call: M365MailboxCall & { readonly category: M365MasterCategoryDraft }
): Effect.Effect<O.Option<GraphOutlookCategory>, M365Error> =>
  postMasterCategory(call).pipe(
    Effect.asSome,
    Effect.catchIf(
      (error) => M365ErrorReason.is.ResponseStatus(error.reason) && O.contains(error.status, CONFLICT_STATUS),
      () => Effect.succeedNone
    )
  )

const ContactFromWire = S.Record(S.String, S.Unknown).pipe(
  S.decodeTo(S.toType(GraphContact), {
    decode: SchemaGetter.transformEffect((wire) =>
      GraphContact.decodeUnknownEffect(wire).pipe(
        Effect.mapBoth({
          onFailure: (error) => error.issue,
          onSuccess: (contact) => GraphContact.make(Struct.assign(contact, { rawJson: O.some(wire) }))
        })
      )
    ),
    encode: SchemaGetter.transformEffect((contact) =>
      O.match(contact.rawJson, {
        onSome: Effect.succeed,
        onNone: () => GraphContact.encodeEffect(contact).pipe(Effect.mapError((error) => error.issue))
      })
    )
  }),
  $I.annotate("ContactFromWire", {
    description:
      "Full-fidelity private contact export paired with the typed read model: the complete Graph wire object is kept for the private pre-seed backup."
  })
)
const ContactPageFromWire = GraphCollection(ContactFromWire)

const contactSuffix = (folderId: O.Option<string>): string =>
  O.match(folderId, {
    onNone: () => "contacts",
    onSome: (id) => `contactFolders/${id}/contacts`
  })

const contactPageUrl = Effect.fnUntraced(function* ({
  nextLink,
  params,
  runtime,
  suffix,
  userId
}: M365MailboxCall & {
  readonly nextLink: O.Option<string>
  readonly params: ReadonlyArray<QueryParam>
  readonly suffix: string
}): Effect.fn.Return<string, M365Error> {
  const base = yield* mailboxUrl({ config: runtime.config, params, resource: "contacts", suffix, userId })
  if (O.isNone(nextLink)) return base
  const link = yield* trustedGraphLink({ config: runtime.config, link: nextLink.value, resource: "contacts" })
  const staysInThisMailboxCollection = yield* Effect.try({
    try: () => {
      const candidate = new URL(link)
      const expected = new URL(base)
      return (
        decodeURIComponent(candidate.pathname) === decodeURIComponent(expected.pathname) &&
        Str.isEmpty(candidate.username) &&
        Str.isEmpty(candidate.password)
      )
    },
    catch: () => M365Error.fromReason("RequestEncoding", { resource: "contacts" })
  })
  return yield* staysInThisMailboxCollection
    ? Effect.succeed(link)
    : M365Error.failEffectFromReason("RequestEncoding", { resource: "contacts" })
})

// A contact create is never replayed: a decode failure after the write may hide a created contact.
const createContactResource = Effect.fnUntraced(function* <A, RD>({
  body,
  runtime,
  schema,
  url
}: {
  readonly body: unknown
  readonly runtime: M365Runtime
  readonly schema: S.Decoder<A, RD>
  readonly url: string
}): Effect.fn.Return<A, M365Error, RD> {
  const noReplay = M365Runtime.make({
    auth: runtime.auth,
    client: runtime.client,
    config: M365ServiceConfig.make({
      graphBaseUrl: runtime.config.graphBaseUrl,
      lane: runtime.config.lane,
      maxRetries: S.Natural.make(0)
    })
  })
  return yield* executeJsonWrite({
    call: M365WriteCall.make({ body: O.some(body), headers: NO_HEADERS, method: "POST", resource: "contacts", url }),
    runtime: noReplay,
    schema
  }).pipe(
    Effect.mapError((error) =>
      M365ErrorReason.is.ResponseDecoding(error.reason)
        ? M365Error.fromReason("AmbiguousWrite", { resource: "contacts" })
        : error
    )
  )
})

const makeM365 = Effect.fnUntraced(function* (
  config: M365ServiceConfig
): Effect.fn.Return<M365Shape, never, M365Auth | HttpClient.HttpClient> {
  const auth = yield* M365Auth
  const client = yield* HttpClient.HttpClient
  const runtime = M365Runtime.make({ auth, client, config })

  const createContact: M365Shape["createContact"] = Effect.fn("M365.createContact")(function* (
    rawRequest: M365CreateContactRequest
  ): Effect.fn.Return<GraphContact, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "contacts", schema: M365CreateContactRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "contacts",
      suffix: contactSuffix(request.folderId),
      userId: request.userId
    })
    const body = yield* encodeContactDraft(request.contact)
    return yield* createContactResource({ body, runtime, schema: ContactFromWire, url })
  })

  const createContactFolder: M365Shape["createContactFolder"] = Effect.fn("M365.createContactFolder")(function* (
    rawRequest: M365CreateContactFolderRequest
  ): Effect.fn.Return<GraphContactFolder, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "contactFolders",
      schema: M365CreateContactFolderRequest
    })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "contactFolders",
      suffix: "contactFolders",
      userId: request.userId
    })
    return yield* createContactResource({
      body: { displayName: request.displayName },
      runtime,
      schema: GraphContactFolder,
      url
    })
  })

  const listContacts: M365Shape["listContacts"] = Effect.fn("M365.listContacts")(function* (
    rawRequest: M365ListContactsRequest
  ): Effect.fn.Return<M365ContactCollection, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "contacts", schema: M365ListContactsRequest })
    const url = yield* contactPageUrl({
      nextLink: request.nextLink,
      params: [
        [
          "$expand",
          request.expandMarker
            ? O.some(`singleValueExtendedProperties($filter=id eq '${M365_CONTACT_SEED_PROPERTY_ID}')`)
            : O.none()
        ]
      ],
      runtime,
      suffix: contactSuffix(request.folderId),
      userId: request.userId
    })
    return yield* executeJson({ headers: NO_HEADERS, resource: "contacts", runtime, schema: ContactPageFromWire, url })
  })

  const listContactFolders: M365Shape["listContactFolders"] = Effect.fn("M365.listContactFolders")(function* (
    rawRequest: M365ListContactFoldersRequest
  ): Effect.fn.Return<M365ContactFolderCollection, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "contactFolders",
      schema: M365ListContactFoldersRequest
    })
    const suffix = O.match(request.parentFolderId, {
      onNone: () => "contactFolders",
      onSome: (id) => `contactFolders/${id}/childFolders`
    })
    const url = yield* contactPageUrl({
      nextLink: request.nextLink,
      params: NO_PARAMS,
      runtime,
      suffix,
      userId: request.userId
    })
    return yield* executeJson({
      headers: NO_HEADERS,
      resource: "contactFolders",
      runtime,
      schema: M365ContactFolderCollection,
      url
    })
  })

  const deleteContact: M365Shape["deleteContact"] = Effect.fn("M365.deleteContact")(function* (
    rawRequest: M365DeleteContactRequest
  ): Effect.fn.Return<void, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "contacts", schema: M365DeleteContactRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "contacts",
      suffix: `${contactSuffix(request.folderId)}/${request.contactId}`,
      userId: request.userId
    })
    yield* executeWrite({
      call: M365WriteCall.make({
        body: O.none(),
        headers: changeKeyHeaders(request.changeKey),
        method: "DELETE",
        resource: "contacts",
        url
      }),
      runtime
    })
  })

  const deleteContactFolder: M365Shape["deleteContactFolder"] = Effect.fn("M365.deleteContactFolder")(function* (
    rawRequest: M365DeleteContactFolderRequest
  ): Effect.fn.Return<void, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "contactFolders",
      schema: M365DeleteContactFolderRequest
    })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "contactFolders",
      suffix: `contactFolders/${request.folderId}`,
      userId: request.userId
    })
    yield* executeBodilessWrite({ method: "DELETE", resource: "contactFolders", runtime, url })
  })

  const addMessageAttachment: M365Shape["addMessageAttachment"] = Effect.fn("M365.addMessageAttachment")(function* (
    rawRequest: M365AddMessageAttachmentRequest
  ): Effect.fn.Return<GraphAttachment, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "attachments",
      schema: M365AddMessageAttachmentRequest
    })
    const size = request.content.byteLength
    const attachmentsSuffix = `messages/${request.messageId}/attachments`
    if (size === 0 || size > M365_ATTACHMENT_MAX_BYTES) {
      return yield* M365Error.failEffectFromReason("RequestEncoding", { resource: "attachments" })
    }
    if (size > M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES) {
      const sessionUrl = yield* mailboxUrl({
        config: runtime.config,
        params: NO_PARAMS,
        resource: "attachments",
        suffix: `${attachmentsSuffix}/createUploadSession`,
        userId: request.userId
      })
      return yield* uploadAttachmentInChunks({ request, runtime, sessionUrl })
    }
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "attachments",
      suffix: attachmentsSuffix,
      userId: request.userId
    })
    return yield* executeJsonWrite({
      call: M365WriteCall.make({
        body: O.some({
          "@odata.type": FILE_ATTACHMENT_ODATA_TYPE,
          contentBytes: Base64.encode(request.content),
          contentType: request.contentType,
          name: request.name
        }),
        headers: NO_HEADERS,
        method: "POST",
        resource: "attachments",
        url
      }),
      runtime,
      schema: GraphAttachment
    })
  })

  const createDraftMessage: M365Shape["createDraftMessage"] = Effect.fn("M365.createDraftMessage")(function* (
    rawRequest: M365CreateDraftMessageRequest
  ): Effect.fn.Return<GraphMessage, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "messages", schema: M365CreateDraftMessageRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "messages",
      suffix: "messages",
      userId: request.userId
    })
    return yield* executeJsonWrite({
      call: M365WriteCall.make({
        body: O.some(draftMessageBody(M365MailDraft.make(request.draft))),
        headers: NO_HEADERS,
        method: "POST",
        resource: "messages",
        url
      }),
      runtime,
      schema: GraphMessage
    })
  })

  const createEvent: M365Shape["createEvent"] = Effect.fn("M365.createEvent")(function* (
    rawRequest: M365CreateEventRequest
  ): Effect.fn.Return<GraphEvent, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "events", schema: M365CreateEventRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "events",
      suffix: "events",
      userId: request.userId
    })
    const event = yield* encodeEventDraft(M365EventDraft.make(request.event))
    return yield* executeJsonWrite({
      call: M365WriteCall.make({
        body: O.some({ ...event, ...idempotencyKeyFields(request.idempotencyKey) }),
        headers: NO_HEADERS,
        method: "POST",
        resource: "events",
        url
      }),
      runtime,
      schema: GraphEvent
    })
  })

  const createMasterCategory: M365Shape["createMasterCategory"] = Effect.fn("M365.createMasterCategory")(function* (
    rawRequest: M365CreateMasterCategoryRequest
  ): Effect.fn.Return<GraphOutlookCategory, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "masterCategories",
      schema: M365CreateMasterCategoryRequest
    })
    return yield* postMasterCategory({
      category: M365MasterCategoryDraft.make(request.category),
      runtime,
      userId: request.userId
    })
  })

  const deleteDraftMessage: M365Shape["deleteDraftMessage"] = Effect.fn("M365.deleteDraftMessage")(function* (
    rawRequest: M365DeleteDraftMessageRequest
  ): Effect.fn.Return<void, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "messages", schema: M365DeleteDraftMessageRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "messages",
      suffix: `messages/${request.messageId}`,
      userId: request.userId
    })
    yield* executeBodilessWrite({ method: "DELETE", resource: "messages", runtime, url })
  })

  const deleteEvent: M365Shape["deleteEvent"] = Effect.fn("M365.deleteEvent")(function* (
    rawRequest: M365DeleteEventRequest
  ): Effect.fn.Return<void, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "events", schema: M365DeleteEventRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "events",
      suffix: `events/${request.eventId}`,
      userId: request.userId
    })
    yield* executeWrite({
      call: M365WriteCall.make({
        body: O.none(),
        headers: changeKeyHeaders(request.changeKey),
        method: "DELETE",
        resource: "events",
        url
      }),
      runtime
    })
  })

  const deltaDriveItems: M365Shape["deltaDriveItems"] = Effect.fn("M365.deltaDriveItems")(function* (
    rawRequest: M365DeltaDriveItemsRequest
  ): Effect.fn.Return<M365DriveItemCollection, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "driveItems", schema: M365DeltaDriveItemsRequest })
    const url = yield* deltaUrl({ config: runtime.config, request })
    return yield* executeJson({
      headers: NO_HEADERS,
      resource: "driveItems",
      runtime,
      schema: M365DriveItemCollection,
      url
    })
  })

  const downloadDriveItemContent: M365Shape["downloadDriveItemContent"] = Effect.fn("M365.downloadDriveItemContent")(
    function* (rawRequest: M365DownloadDriveItemContentRequest): Effect.fn.Return<M365DriveItemDownload, M365Error> {
      const request = yield* decodeRequest({
        rawRequest,
        resource: "driveItems",
        schema: M365DownloadDriveItemContentRequest
      })
      const url = graphUrl({
        config: runtime.config,
        params: [["$select", O.some(GRAPH_DRIVE_ITEM_SELECT)]],
        path: `/drives/${request.driveId}/items/${request.itemId}`
      })
      const item = yield* executeJson({
        headers: NO_HEADERS,
        resource: "driveItems",
        runtime,
        schema: GraphDriveItem,
        url
      })

      if (protectedByExtension(item)) {
        return M365SkippedEncryptedItem.make({ item, reason: ENCRYPTED_SKIP_REASON })
      }

      const downloadUrl = yield* driveItemDownloadUrl({ item, resource: "driveItems", url })
      const bytes = yield* executeBytes({
        makeRequest: unsignedGet(downloadUrl),
        resource: "driveItemContent",
        runtime,
        url: downloadUrl
      })
      return M365DownloadedContent.make({ bytes, item })
    }
  )

  const downloadMessageAttachment: M365Shape["downloadMessageAttachment"] = Effect.fn("M365.downloadMessageAttachment")(
    function* (rawRequest: M365DownloadMessageAttachmentRequest): Effect.fn.Return<M365AttachmentContent, M365Error> {
      const request = yield* decodeRequest({
        rawRequest,
        resource: "attachments",
        schema: M365DownloadMessageAttachmentRequest
      })
      const url = yield* mailboxUrl({
        config: runtime.config,
        params: NO_PARAMS,
        resource: "attachments",
        suffix: `messages/${request.messageId}/attachments/${request.attachmentId}/$value`,
        userId: request.userId
      })
      const bytes = yield* executeBytes({
        makeRequest: signedGetWithoutJsonAccept({ auth: runtime.auth, url }),
        resource: "attachmentContent",
        runtime,
        url
      })
      return M365AttachmentContent.make({ bytes })
    }
  )

  const ensureMasterCategories: M365Shape["ensureMasterCategories"] = Effect.fn("M365.ensureMasterCategories")(
    function* (
      rawRequest: M365EnsureMasterCategoriesRequest
    ): Effect.fn.Return<M365EnsuredMasterCategories, M365Error> {
      const request = yield* decodeRequest({
        rawRequest,
        resource: "masterCategories",
        schema: M365EnsureMasterCategoriesRequest
      })
      const present = yield* readMasterCategories({ runtime, userId: request.userId })
      const presentNames = HashSet.fromIterable(
        A.map(present.value, (category) => CategoryNameKey.decodeOption(category.displayName))
      )
      const isPresent = (category: M365MasterCategoryDraft): boolean =>
        HashSet.has(presentNames, CategoryNameKey.decodeOption(category.displayName))
      const attempts = yield* Effect.forEach(
        A.filter(request.categories, P.not(isPresent)),
        (category) =>
          createMasterCategoryUnlessPresent({ category, runtime, userId: request.userId }).pipe(
            Effect.map((created) => ({ created, displayName: category.displayName }))
          ),
        { concurrency: 1 }
      )
      const created = A.getSomes(A.map(attempts, (attempt) => attempt.created))
      return M365EnsuredMasterCategories.make({
        created,
        existing: pipe(
          A.filter(request.categories, isPresent),
          A.appendAll(A.filter(attempts, (attempt) => O.isNone(attempt.created))),
          A.map((category) => category.displayName)
        )
      })
    }
  )

  const findEventsByIdempotencyKey: M365Shape["findEventsByIdempotencyKey"] = Effect.fn(
    "M365.findEventsByIdempotencyKey"
  )(function* (rawRequest: M365FindEventsByIdempotencyKeyRequest): Effect.fn.Return<M365EventCollection, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "events",
      schema: M365FindEventsByIdempotencyKeyRequest
    })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: [
        ["$expand", O.some(IDEMPOTENCY_KEY_EXPAND)],
        ["$filter", O.some(idempotencyKeyFilter(request.idempotencyKey))]
      ],
      resource: "events",
      suffix: "events",
      userId: request.userId
    })
    return yield* executeJson({
      headers: NO_HEADERS,
      resource: "events",
      runtime,
      schema: M365EventCollection,
      url
    })
  })

  const getEvent: M365Shape["getEvent"] = Effect.fn("M365.getEvent")(function* (
    rawRequest: M365GetEventRequest
  ): Effect.fn.Return<GraphEvent, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "events", schema: M365GetEventRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "events",
      suffix: `events/${request.eventId}`,
      userId: request.userId
    })
    return yield* executeJson({ headers: NO_HEADERS, resource: "events", runtime, schema: GraphEvent, url })
  })

  const getListItem: M365Shape["getListItem"] = Effect.fn("M365.getListItem")(function* (
    rawRequest: M365GetListItemRequest
  ): Effect.fn.Return<GraphListItem, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "listItems", schema: M365GetListItemRequest })
    const url = graphUrl({
      config: runtime.config,
      params: [["$expand", O.some("fields")]],
      path: `/sites/${request.siteId}/lists/${request.listId}/items/${request.itemId}`
    })
    return yield* executeJson({ headers: NO_HEADERS, resource: "listItems", runtime, schema: GraphListItem, url })
  })

  const getMailFolder: M365Shape["getMailFolder"] = Effect.fn("M365.getMailFolder")(function* (
    rawRequest: M365GetMailFolderRequest
  ): Effect.fn.Return<GraphMailFolder, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "mailFolders", schema: M365GetMailFolderRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "mailFolders",
      suffix: `mailFolders/${request.folder}`,
      userId: request.userId
    })
    return yield* executeJson({ headers: NO_HEADERS, resource: "mailFolders", runtime, schema: GraphMailFolder, url })
  })

  const getMessage: M365Shape["getMessage"] = Effect.fn("M365.getMessage")(function* (
    rawRequest: M365GetMessageRequest
  ): Effect.fn.Return<GraphMessage, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "messages", schema: M365GetMessageRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: [["$select", request.select]],
      resource: "messages",
      suffix: `messages/${request.messageId}`,
      userId: request.userId
    })
    return yield* executeJson({
      headers: bodyContentTypeHeaders(request.bodyContentType),
      resource: "messages",
      runtime,
      schema: GraphMessage,
      url
    })
  })

  const getMessageAuthoredText: M365Shape["getMessageAuthoredText"] = Effect.fn("M365.getMessageAuthoredText")(
    function* (rawRequest: M365GetMessageRequest): Effect.fn.Return<GraphMessageAuthoredText, M365Error> {
      const request = yield* decodeRequest({ rawRequest, resource: "messages", schema: M365GetMessageRequest })
      const url = yield* mailboxUrl({
        config: runtime.config,
        params: [["$select", O.some(AUTHORED_TEXT_SELECT)]],
        resource: "messages",
        suffix: `messages/${request.messageId}`,
        userId: request.userId
      })
      return yield* executeJson({
        headers: PREFER_TEXT_BODY,
        resource: "messages",
        runtime,
        schema: GraphMessageAuthoredText,
        url
      })
    }
  )

  const getSite: M365Shape["getSite"] = Effect.fn("M365.getSite")(function* (
    rawRequest: M365GetSiteRequest
  ): Effect.fn.Return<GraphSite, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "sites", schema: M365GetSiteRequest })
    const url = graphUrl({ config: runtime.config, params: NO_PARAMS, path: `/sites/${request.siteId}` })
    return yield* executeJson({ headers: NO_HEADERS, resource: "sites", runtime, schema: GraphSite, url })
  })

  const listDriveItemVersions: M365Shape["listDriveItemVersions"] = Effect.fn("M365.listDriveItemVersions")(function* (
    rawRequest: M365ListDriveItemVersionsRequest
  ): Effect.fn.Return<M365DriveItemVersionCollection, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "driveItemVersions",
      schema: M365ListDriveItemVersionsRequest
    })
    const url = graphUrl({
      config: runtime.config,
      params: NO_PARAMS,
      path: `/drives/${request.driveId}/items/${request.itemId}/versions`
    })
    return yield* executeJson({
      headers: NO_HEADERS,
      resource: "driveItemVersions",
      runtime,
      schema: M365DriveItemVersionCollection,
      url
    })
  })

  const listDrives: M365Shape["listDrives"] = Effect.fn("M365.listDrives")(function* (
    rawRequest: M365ListDrivesRequest
  ): Effect.fn.Return<M365DriveCollection, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "drives", schema: M365ListDrivesRequest })
    const path = yield* pipe(
      request.siteId,
      O.match({
        onNone: () => signedInUserPath({ config: runtime.config, path: "/me/drives", resource: "drives" }),
        onSome: (siteId) => Effect.succeed(`/sites/${siteId}/drives`)
      })
    )
    return yield* executeJson({
      headers: NO_HEADERS,
      resource: "drives",
      runtime,
      schema: M365DriveCollection,
      url: graphUrl({ config: runtime.config, params: NO_PARAMS, path })
    })
  })

  const listEvents: M365Shape["listEvents"] = Effect.fn("M365.listEvents")(function* (
    rawRequest: M365ListEventsRequest
  ): Effect.fn.Return<M365EventCollection, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "events", schema: M365ListEventsRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: [["$top", request.top]],
      resource: "events",
      suffix: "events",
      userId: request.userId
    })
    return yield* executeJson({
      headers: NO_HEADERS,
      resource: "events",
      runtime,
      schema: M365EventCollection,
      url
    })
  })

  const listMasterCategories: M365Shape["listMasterCategories"] = Effect.fn("M365.listMasterCategories")(function* (
    rawRequest: M365ListMasterCategoriesRequest
  ): Effect.fn.Return<M365OutlookCategoryCollection, M365Error> {
    const request = yield* decodeRequest({
      rawRequest,
      resource: "masterCategories",
      schema: M365ListMasterCategoriesRequest
    })
    return yield* readMasterCategories({ runtime, userId: request.userId })
  })

  const listMessageAttachments: M365Shape["listMessageAttachments"] = Effect.fn("M365.listMessageAttachments")(
    function* (rawRequest: M365ListMessageAttachmentsRequest): Effect.fn.Return<M365AttachmentCollection, M365Error> {
      const request = yield* decodeRequest({
        rawRequest,
        resource: "attachments",
        schema: M365ListMessageAttachmentsRequest
      })
      const url = yield* mailboxUrl({
        config: runtime.config,
        params: [["$select", O.some(ATTACHMENT_METADATA_SELECT)]],
        resource: "attachments",
        suffix: `messages/${request.messageId}/attachments`,
        userId: request.userId
      })
      return yield* executeJson({
        headers: NO_HEADERS,
        resource: "attachments",
        runtime,
        schema: M365AttachmentCollection,
        url
      })
    }
  )

  const listMessages: M365Shape["listMessages"] = Effect.fn("M365.listMessages")(function* (
    rawRequest: M365ListMessagesRequest
  ): Effect.fn.Return<M365MessageCollection, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "messages", schema: M365ListMessagesRequest })
    const url = yield* pipe(
      request.nextLink,
      O.match({
        onNone: () =>
          mailboxUrl({
            config: runtime.config,
            params: [
              ["$filter", request.filter],
              ["$orderby", request.orderby],
              ["$select", request.select],
              ["$top", request.top]
            ],
            resource: "messages",
            suffix: "messages",
            userId: request.userId
          }),
        onSome: (link) => trustedGraphLink({ config: runtime.config, link, resource: "messages" })
      })
    )
    return yield* executeJson({
      headers: bodyContentTypeHeaders(request.bodyContentType),
      resource: "messages",
      runtime,
      schema: M365MessageCollection,
      url
    })
  })

  const listSites: M365Shape["listSites"] = Effect.fn("M365.listSites")(function* (
    rawRequest: M365ListSitesRequest
  ): Effect.fn.Return<M365SiteCollection, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "sites", schema: M365ListSitesRequest })
    return yield* executeJson({
      headers: NO_HEADERS,
      resource: "sites",
      runtime,
      schema: M365SiteCollection,
      url: graphUrl({ config: runtime.config, params: [["search", O.some(request.search)]], path: "/sites" })
    })
  })

  const sendDraftMessage: M365Shape["sendDraftMessage"] = Effect.fn("M365.sendDraftMessage")(function* (
    rawRequest: M365SendDraftMessageRequest
  ): Effect.fn.Return<void, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "messages", schema: M365SendDraftMessageRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "messages",
      suffix: `messages/${request.messageId}/send`,
      userId: request.userId
    })
    yield* executeBodilessWrite({ method: "POST", resource: "messages", runtime, url })
  })

  const updateEvent: M365Shape["updateEvent"] = Effect.fn("M365.updateEvent")(function* (
    rawRequest: M365UpdateEventRequest
  ): Effect.fn.Return<GraphEvent, M365Error> {
    const request = yield* decodeRequest({ rawRequest, resource: "events", schema: M365UpdateEventRequest })
    const url = yield* mailboxUrl({
      config: runtime.config,
      params: NO_PARAMS,
      resource: "events",
      suffix: `events/${request.eventId}`,
      userId: request.userId
    })
    const body = yield* encodeEventPatch(M365EventPatch.make(request.patch))
    return yield* executeJsonWrite({
      call: M365WriteCall.make({ body: O.some(body), headers: NO_HEADERS, method: "PATCH", resource: "events", url }),
      runtime,
      schema: GraphEvent
    })
  })

  const updateMessageCategories: M365Shape["updateMessageCategories"] = Effect.fn("M365.updateMessageCategories")(
    function* (rawRequest: M365UpdateMessageCategoriesRequest): Effect.fn.Return<GraphMessage, M365Error> {
      const request = yield* decodeRequest({
        rawRequest,
        resource: "messages",
        schema: M365UpdateMessageCategoriesRequest
      })
      const url = yield* mailboxUrl({
        config: runtime.config,
        params: NO_PARAMS,
        resource: "messages",
        suffix: `messages/${request.messageId}`,
        userId: request.userId
      })
      return yield* executeJsonWrite({
        call: M365WriteCall.make({
          body: O.some({ categories: request.categories }),
          headers: changeKeyHeaders(request.changeKey),
          method: "PATCH",
          resource: "messages",
          url
        }),
        runtime,
        schema: GraphMessage
      })
    }
  )

  return M365.of({
    addMessageAttachment,
    createContact,
    createContactFolder,
    createDraftMessage,
    createEvent,
    createMasterCategory,
    deleteContact,
    deleteContactFolder,
    deleteDraftMessage,
    deleteEvent,
    deltaDriveItems,
    downloadDriveItemContent,
    downloadMessageAttachment,
    ensureMasterCategories,
    findEventsByIdempotencyKey,
    getEvent,
    getListItem,
    getMailFolder,
    getMessage,
    getMessageAuthoredText,
    getSite,
    listContactFolders,
    listContacts,
    listDriveItemVersions,
    listDrives,
    listEvents,
    listMasterCategories,
    listMessageAttachments,
    listMessages,
    listSites,
    sendDraftMessage,
    updateEvent,
    updateMessageCategories
  })
})

const makeDelegatedM365 = Effect.fnUntraced(function* (
  config: M365ConfigInput
): Effect.fn.Return<M365Shape, never, M365Auth | HttpClient.HttpClient> {
  const resolved = resolveM365Config(config)
  return yield* makeM365(
    M365ServiceConfig.make({
      graphBaseUrl: resolved.graphBaseUrl,
      lane: "Delegated",
      maxRetries: resolved.maxRetries
    })
  )
})

const makeAppOnlyM365 = Effect.fnUntraced(function* (
  config: M365AppOnlyConfigInput
): Effect.fn.Return<M365Shape, never, M365Auth | HttpClient.HttpClient> {
  return yield* makeM365(
    M365ServiceConfig.make({
      graphBaseUrl: URLStr.make(config.graphBaseUrl),
      lane: "AppOnly",
      maxRetries: config.maxRetries
    })
  )
})

/**
 * Microsoft Graph `v1.0` driver service (read verbs on both lanes; mailbox
 * writes on the app-only lane).
 *
 * @category services
 */
export class M365 extends Context.Service<M365, M365Shape>()($I.id("M365")) {
  /**
   * Construct an injected implementation while retaining older read/write test doubles.
   *
   * **Details**
   *
   * A contact verb the double leaves out fails with `"RequestEncoding"` when called; live layers supply every verb.
   *
   * @category constructors
   */
  static override of(
    this: void,
    self: Omit<
      M365Shape,
      | "createContact"
      | "createContactFolder"
      | "listContacts"
      | "listContactFolders"
      | "deleteContact"
      | "deleteContactFolder"
    > &
      Partial<
        Pick<
          M365Shape,
          | "createContact"
          | "createContactFolder"
          | "listContacts"
          | "listContactFolders"
          | "deleteContact"
          | "deleteContactFolder"
        >
      >
  ): M365Shape {
    const unavailable = M365Error.failEffectFromReasonThunk("RequestEncoding", { resource: "contacts" })
    const createContact: M365Shape["createContact"] = (request) =>
      pipe(O.fromUndefinedOr(self.createContact), O.match({ onNone: unavailable, onSome: (given) => given(request) }))
    const createContactFolder: M365Shape["createContactFolder"] = (request) =>
      pipe(
        O.fromUndefinedOr(self.createContactFolder),
        O.match({ onNone: unavailable, onSome: (given) => given(request) })
      )
    const listContacts: M365Shape["listContacts"] = (request) =>
      pipe(O.fromUndefinedOr(self.listContacts), O.match({ onNone: unavailable, onSome: (given) => given(request) }))
    const listContactFolders: M365Shape["listContactFolders"] = (request) =>
      pipe(
        O.fromUndefinedOr(self.listContactFolders),
        O.match({ onNone: unavailable, onSome: (given) => given(request) })
      )
    const deleteContact: M365Shape["deleteContact"] = (request) =>
      pipe(O.fromUndefinedOr(self.deleteContact), O.match({ onNone: unavailable, onSome: (given) => given(request) }))
    const deleteContactFolder: M365Shape["deleteContactFolder"] = (request) =>
      pipe(
        O.fromUndefinedOr(self.deleteContactFolder),
        O.match({ onNone: unavailable, onSome: (given) => given(request) })
      )
    const addMessageAttachment: M365Shape["addMessageAttachment"] = self.addMessageAttachment
    const createDraftMessage: M365Shape["createDraftMessage"] = self.createDraftMessage
    const createEvent: M365Shape["createEvent"] = self.createEvent
    const createMasterCategory: M365Shape["createMasterCategory"] = self.createMasterCategory
    const deleteDraftMessage: M365Shape["deleteDraftMessage"] = self.deleteDraftMessage
    const deleteEvent: M365Shape["deleteEvent"] = self.deleteEvent
    const deltaDriveItems: M365Shape["deltaDriveItems"] = self.deltaDriveItems
    const downloadDriveItemContent: M365Shape["downloadDriveItemContent"] = self.downloadDriveItemContent
    const downloadMessageAttachment: M365Shape["downloadMessageAttachment"] = self.downloadMessageAttachment
    const ensureMasterCategories: M365Shape["ensureMasterCategories"] = self.ensureMasterCategories
    const findEventsByIdempotencyKey: M365Shape["findEventsByIdempotencyKey"] = self.findEventsByIdempotencyKey
    const getEvent: M365Shape["getEvent"] = self.getEvent
    const getListItem: M365Shape["getListItem"] = self.getListItem
    const getMailFolder: M365Shape["getMailFolder"] = self.getMailFolder
    const getMessage: M365Shape["getMessage"] = self.getMessage
    const getMessageAuthoredText: M365Shape["getMessageAuthoredText"] = self.getMessageAuthoredText
    const getSite: M365Shape["getSite"] = self.getSite
    const listDriveItemVersions: M365Shape["listDriveItemVersions"] = self.listDriveItemVersions
    const listDrives: M365Shape["listDrives"] = self.listDrives
    const listEvents: M365Shape["listEvents"] = self.listEvents
    const listMasterCategories: M365Shape["listMasterCategories"] = self.listMasterCategories
    const listMessageAttachments: M365Shape["listMessageAttachments"] = self.listMessageAttachments
    const listMessages: M365Shape["listMessages"] = self.listMessages
    const listSites: M365Shape["listSites"] = self.listSites
    const sendDraftMessage: M365Shape["sendDraftMessage"] = self.sendDraftMessage
    const updateEvent: M365Shape["updateEvent"] = self.updateEvent
    const updateMessageCategories: M365Shape["updateMessageCategories"] = self.updateMessageCategories
    return {
      addMessageAttachment,
      createContact,
      createContactFolder,
      createDraftMessage,
      createEvent,
      createMasterCategory,
      deleteContact,
      deleteContactFolder,
      deleteDraftMessage,
      deleteEvent,
      deltaDriveItems,
      downloadDriveItemContent,
      downloadMessageAttachment,
      ensureMasterCategories,
      findEventsByIdempotencyKey,
      getEvent,
      getListItem,
      getMailFolder,
      getMessage,
      getMessageAuthoredText,
      getSite,
      listContactFolders,
      listContacts,
      listDriveItemVersions,
      listDrives,
      listEvents,
      listMasterCategories,
      listMessageAttachments,
      listMessages,
      listSites,
      sendDraftMessage,
      updateEvent,
      updateMessageCategories
    }
  }

  /**
   * Build a testable Microsoft Graph service layer from explicit configuration.
   *
   * **Details**
   *
   * The returned layer requires an injected {@link M365Auth} and
   * `HttpClient.HttpClient`, so unit tests can supply fixed tokens and a fake
   * HTTP transport.
   *
   * @category layers
   */
  static readonly makeLayer = (
    config: M365ConfigInput
  ): Layer.Layer<M365, M365Error, M365Auth | HttpClient.HttpClient> => Layer.effect(M365, makeDelegatedM365(config))

  /**
   * Build a testable app-only Microsoft Graph service layer.
   *
   * **Details**
   *
   * Requires an injected {@link M365Auth} and `HttpClient.HttpClient`. On this
   * lane every mailbox verb needs a `userId`: a request that would resolve to
   * a `/me` route fails with `"RequestEncoding"` before any HTTP call.
   *
   * @category layers
   */
  static readonly makeAppOnlyLayer = (
    config: M365AppOnlyConfigInput
  ): Layer.Layer<M365, never, M365Auth | HttpClient.HttpClient> => Layer.effect(M365, makeAppOnlyM365(config))

  /**
   * Build a live app-only Microsoft Graph service layer (client-credentials
   * token provider and `FetchHttpClient`).
   *
   * @category layers
   */
  static readonly makeAppOnlyLiveLayer = (config: M365AppOnlyConfigInput): Layer.Layer<M365, M365Error> =>
    M365.makeAppOnlyLayer(config).pipe(
      Layer.provide(M365Auth.makeAppOnlyLayer(config)),
      Layer.provide(FetchHttpClient.layer)
    )

  /**
   * Build a live Microsoft Graph service layer from explicit configuration.
   *
   * **Details**
   *
   * The options may be left out of the data-first form.
   *
   * @category layers
   */
  static readonly makeLiveLayer: {
    /**
     * Data-last: the auth options first, for a pipe over the configuration.
     *
     * **Example** (A live layer in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Layer from "effect/Layer"
     *
     * import { M365 } from "@beep/m365/M365"
     * import { M365ConfigInput } from "@beep/m365/M365Config"
     *
     * const live = pipe(M365ConfigInput.make({ tenantId: "common", clientId: "client-id" }), M365.makeLiveLayer({}))
     * Layer.isLayer(live) // => true
     * ```
     */
    (options: M365DelegatedAuthOptions): (self: M365ConfigInput) => Layer.Layer<M365, M365Error>
    /**
     * Data-first: the configuration and, when needed, the auth options.
     *
     * **Example** (A live layer)
     *
     * ```ts
     * import * as Layer from "effect/Layer"
     *
     * import { M365 } from "@beep/m365/M365"
     * import { M365ConfigInput } from "@beep/m365/M365Config"
     *
     * const live = M365.makeLiveLayer(M365ConfigInput.make({ tenantId: "common", clientId: "client-id" }))
     * Layer.isLayer(live) // => true
     * ```
     */
    (self: M365ConfigInput, options?: M365DelegatedAuthOptions): Layer.Layer<M365, M365Error>
  } = dual(
    (args) => M365ConfigInput.is(args[0]),
    (self: M365ConfigInput, options?: M365DelegatedAuthOptions): Layer.Layer<M365, M365Error> =>
      M365.makeLayer(self).pipe(Layer.provide(M365Auth.makeLayer(self, options)), Layer.provide(FetchHttpClient.layer))
  )

  /**
   * Live Microsoft Graph layer backed by ambient Effect Config values.
   *
   * **Details**
   *
   * Required: `M365_TENANT_ID`, `M365_CLIENT_ID`. Optional:
   * `M365_AUTHORITY`, `M365_GRAPH_BASE_URL`, `M365_MAX_RETRIES`,
   * `M365_REDIRECT_URI`, `M365_SCOPES`, and `M365_TOKEN_CACHE_PATH`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<M365, M365Error> = Layer.unwrap(
    loadEnvConfig().pipe(
      Effect.mapBoth({
        onFailure: (cause) => M365Error.fromReason("Config", { cause }),
        onSuccess: (config) => M365.makeLiveLayer(config)
      })
    )
  )
}
