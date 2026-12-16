/**
 * Schema models for the Microsoft Graph `v1.0` resources decoded by the
 * driver. Each model decodes a least-privilege subset of the upstream Graph
 * resource (excess properties are ignored). Optional Graph fields decode to
 * `Option` so consumers branch idiomatically; `id` stays required.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

// A Graph property that may be absent or null on the wire: `Option` inside, omitted again when encoded.
type GraphOptional<Sch extends S.Top> = S.withConstructorDefault<S.OptionFromOptionalNullOr<Sch>>

const opt: {
  (description: string): <Sch extends S.Top>(self: Sch) => GraphOptional<Sch>
  <Sch extends S.Top>(self: Sch, description: string): GraphOptional<Sch>
} = dual(2, <Sch extends S.Top>(self: Sch, description: string): GraphOptional<Sch> =>
  S.OptionFromOptionalNullOr(self, { onNoneEncoding: "omit" }).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description })
  )
)

const GraphNonNegativeInt = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("GraphNonNegativeInt", {
    description: "Microsoft Graph count or byte-size integer, preserving public number form."
  })
)

/**
 * A Graph identity actor (user/application/device).
 *
 * **Details**
 *
 * A Graph `identity` (user/application/device actor with optional id, name, email).
 *
 * @see {@link GraphUserIdentity.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphUserIdentity extends S.Opaque<GraphUserIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    id: opt(S.String, "Actor id."),
    displayName: opt(S.String, "Actor display name."),
    email: opt(S.String, "Actor email address.")
  }).pipe($I.annotate("GraphUserIdentity", { description: "A Graph identity actor (user/application/device)." }))
) {}

export declare namespace GraphUserIdentity {
  /**
   * {@link GraphUserIdentity} as it is encoded.
   *
   * @see {@link GraphUserIdentity} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id?: string | null | undefined
    readonly displayName?: string | null | undefined
    readonly email?: string | null | undefined
  }
}

/**
 * A Graph identitySet of actor facets.
 *
 * **Details**
 *
 * A Graph `identitySet` (the actor facets attached to created/modified events).
 *
 * @see {@link GraphIdentitySet.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphIdentitySet extends S.Opaque<GraphIdentitySet, { readonly brand: unique symbol }>()(
  S.Struct({
    application: opt(GraphUserIdentity, "Application actor, if any."),
    device: opt(GraphUserIdentity, "Device actor, if any."),
    user: opt(GraphUserIdentity, "User actor, if any.")
  }).pipe($I.annotate("GraphIdentitySet", { description: "A Graph identitySet of actor facets." }))
) {}

export declare namespace GraphIdentitySet {
  /**
   * {@link GraphIdentitySet} as it is encoded.
   *
   * @see {@link GraphIdentitySet} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly application?: GraphUserIdentity.Encoded | null | undefined
    readonly device?: GraphUserIdentity.Encoded | null | undefined
    readonly user?: GraphUserIdentity.Encoded | null | undefined
  }
}

/**
 * A Graph itemReference parent locator.
 *
 * **Details**
 *
 * A Graph `itemReference` (parent locator for a driveItem/listItem).
 *
 * @see {@link GraphItemReference.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphItemReference extends S.Opaque<GraphItemReference, { readonly brand: unique symbol }>()(
  S.Struct({
    driveId: opt(S.String, "Owning drive id."),
    driveType: opt(S.String, "Owning drive type."),
    id: opt(S.String, "Parent item id."),
    name: opt(S.String, "Parent item name."),
    path: opt(S.String, "Parent path relative to the drive root."),
    siteId: opt(S.String, "Owning SharePoint site id.")
  }).pipe($I.annotate("GraphItemReference", { description: "A Graph itemReference parent locator." }))
) {}

export declare namespace GraphItemReference {
  /**
   * {@link GraphItemReference} as it is encoded.
   *
   * @see {@link GraphItemReference} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly driveId?: string | null | undefined
    readonly driveType?: string | null | undefined
    readonly id?: string | null | undefined
    readonly name?: string | null | undefined
    readonly path?: string | null | undefined
    readonly siteId?: string | null | undefined
  }
}

/**
 * Graph file content hashes.
 *
 * @see {@link GraphFileHashes.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphFileHashes extends S.Opaque<GraphFileHashes, { readonly brand: unique symbol }>()(
  S.Struct({
    quickXorHash: opt(S.String, "SharePoint/OneDrive QuickXorHash."),
    sha1Hash: opt(S.String, "SHA-1 content hash."),
    sha256Hash: opt(S.String, "SHA-256 content hash.")
  }).pipe($I.annotate("GraphFileHashes", { description: "Graph file content hashes." }))
) {}

export declare namespace GraphFileHashes {
  /**
   * {@link GraphFileHashes} as it is encoded.
   *
   * @see {@link GraphFileHashes} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly quickXorHash?: string | null | undefined
    readonly sha1Hash?: string | null | undefined
    readonly sha256Hash?: string | null | undefined
  }
}

/**
 * The Graph file facet of a driveItem.
 *
 * @see {@link GraphFile.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphFile extends S.Opaque<GraphFile, { readonly brand: unique symbol }>()(
  S.Struct({
    mimeType: opt(S.String, "Resolved content MIME type."),
    hashes: opt(GraphFileHashes, "Content hashes, if computed.")
  }).pipe($I.annotate("GraphFile", { description: "The Graph file facet of a driveItem." }))
) {}

export declare namespace GraphFile {
  /**
   * {@link GraphFile} as it is encoded.
   *
   * @see {@link GraphFile} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mimeType?: string | null | undefined
    readonly hashes?: GraphFileHashes.Encoded | null | undefined
  }
}

/**
 * The Graph folder facet of a driveItem.
 *
 * @see {@link GraphFolder.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphFolder extends S.Opaque<GraphFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    childCount: opt(GraphNonNegativeInt, "Number of immediate children.")
  }).pipe($I.annotate("GraphFolder", { description: "The Graph folder facet of a driveItem." }))
) {}

export declare namespace GraphFolder {
  /**
   * {@link GraphFolder} as it is encoded.
   *
   * @see {@link GraphFolder} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly childCount?: number | null | undefined
  }
}

/**
 * The Graph deleted facet on delta tombstones.
 *
 * @see {@link GraphDeleted.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphDeleted extends S.Opaque<GraphDeleted, { readonly brand: unique symbol }>()(
  S.Struct({
    state: opt(S.String, "Deletion state reported by a delta query.")
  }).pipe($I.annotate("GraphDeleted", { description: "The Graph deleted facet on delta tombstones." }))
) {}

export declare namespace GraphDeleted {
  /**
   * {@link GraphDeleted} as it is encoded.
   *
   * @see {@link GraphDeleted} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly state?: string | null | undefined
  }
}

/**
 * A drive storage quota summary.
 *
 * @see {@link GraphQuota.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphQuota extends S.Opaque<GraphQuota, { readonly brand: unique symbol }>()(
  S.Struct({
    deleted: opt(S.Natural, "Bytes consumed by recycled items."),
    remaining: opt(S.Natural, "Remaining bytes."),
    state: opt(S.String, "Quota state (normal/nearing/critical/exceeded)."),
    total: opt(S.Natural, "Total bytes."),
    used: opt(S.Natural, "Used bytes.")
  }).pipe($I.annotate("GraphQuota", { description: "A drive storage quota summary." }))
) {}

export declare namespace GraphQuota {
  /**
   * {@link GraphQuota} as it is encoded.
   *
   * @see {@link GraphQuota} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly deleted?: number | null | undefined
    readonly remaining?: number | null | undefined
    readonly state?: string | null | undefined
    readonly total?: number | null | undefined
    readonly used?: number | null | undefined
  }
}

/**
 * A Graph siteCollection descriptor.
 *
 * @see {@link GraphSiteCollection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphSiteCollection extends S.Opaque<GraphSiteCollection, { readonly brand: unique symbol }>()(
  S.Struct({
    hostname: opt(S.String, "Site collection hostname.")
  }).pipe($I.annotate("GraphSiteCollection", { description: "A Graph siteCollection descriptor." }))
) {}

export declare namespace GraphSiteCollection {
  /**
   * {@link GraphSiteCollection} as it is encoded.
   *
   * @see {@link GraphSiteCollection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly hostname?: string | null | undefined
  }
}

/**
 * A plain-text Graph uniqueBody.
 *
 * **Details**
 *
 * The plain-text attorney-authored portion of a message (Graph `uniqueBody`).
 *
 * `contentType` is the literal `text`: a response carrying an HTML
 * `uniqueBody` fails to decode, so a caller can never fall back to stripping
 * markup or to the full `body`.
 *
 * @see {@link GraphUniqueTextBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphUniqueTextBody extends S.Opaque<GraphUniqueTextBody, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Microsoft Graph's own body content type, read as written
    contentType: S.tag("text").annotateKey({ description: "Must be plain text; HTML is refused." }),
    content: S.String.annotateKey({ description: "Text the sender wrote, without the quoted thread." })
  }).pipe($I.annotate("GraphUniqueTextBody", { description: "A plain-text Graph uniqueBody." }))
) {}

export declare namespace GraphUniqueTextBody {
  /**
   * {@link GraphUniqueTextBody} as it is encoded.
   *
   * @see {@link GraphUniqueTextBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly contentType: "text"
    readonly content: string
  }
}

/**
 * A Graph recipient whose address is required.
 *
 * **Details**
 *
 * A required Graph address wrapper (`{ emailAddress: { address } }`).
 *
 * @see {@link GraphRequiredAddress.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphRequiredAddress extends S.Opaque<GraphRequiredAddress, { readonly brand: unique symbol }>()(
  S.Struct({
    emailAddress: S.Struct({ address: S.NonEmptyString }).annotateKey({ description: "The address." })
  }).pipe($I.annotate("GraphRequiredAddress", { description: "A Graph recipient whose address is required." }))
) {}

export declare namespace GraphRequiredAddress {
  /**
   * {@link GraphRequiredAddress} as it is encoded.
   *
   * @see {@link GraphRequiredAddress} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly emailAddress: { readonly address: string }
  }
}

/**
 * Sender addresses, identity, and plain-text uniqueBody of one message.
 *
 * **Details**
 *
 * The fields of a message needed to verify who wrote what: sender addresses, the plain-text `uniqueBody`, and the
 * message identity.
 *
 * @see {@link GraphMessageAuthoredText.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphMessageAuthoredText extends S.Opaque<GraphMessageAuthoredText, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.annotateKey({ description: "Graph message id." }),
    internetMessageId: S.NonEmptyString.annotateKey({ description: "RFC 5322 Message-ID." }),
    receivedDateTime: S.NonEmptyString.annotateKey({ description: "Receipt time." }),
    from: GraphRequiredAddress.annotateKey({ description: "Graph `from`." }),
    sender: GraphRequiredAddress.annotateKey({ description: "Graph `sender`." }),
    uniqueBody: GraphUniqueTextBody.annotateKey({ description: "Plain-text unique body." })
  }).pipe(
    $I.annotate("GraphMessageAuthoredText", {
      description: "Sender addresses, identity, and plain-text uniqueBody of one message."
    })
  )
) {}

export declare namespace GraphMessageAuthoredText {
  /**
   * {@link GraphMessageAuthoredText} as it is encoded.
   *
   * @see {@link GraphMessageAuthoredText} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly internetMessageId: string
    readonly receivedDateTime: string
    readonly from: GraphRequiredAddress.Encoded
    readonly sender: GraphRequiredAddress.Encoded
    readonly uniqueBody: GraphUniqueTextBody.Encoded
  }
}

/**
 * A Graph emailAddress.
 *
 * **Details**
 *
 * A Graph `emailAddress` (name + address pair).
 *
 * @see {@link GraphEmailAddress.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphEmailAddress extends S.Opaque<GraphEmailAddress, { readonly brand: unique symbol }>()(
  S.Struct({
    address: opt(S.String, "Email address."),
    name: opt(S.String, "Display name.")
  }).pipe($I.annotate("GraphEmailAddress", { description: "A Graph emailAddress." }))
) {}

export declare namespace GraphEmailAddress {
  /**
   * {@link GraphEmailAddress} as it is encoded.
   *
   * @see {@link GraphEmailAddress} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly address?: string | null | undefined
    readonly name?: string | null | undefined
  }
}

/**
 * A Graph mail recipient wrapper.
 *
 * @see {@link GraphRecipient.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphRecipient extends S.Opaque<GraphRecipient, { readonly brand: unique symbol }>()(
  S.Struct({
    emailAddress: opt(GraphEmailAddress, "The recipient's email address.")
  }).pipe($I.annotate("GraphRecipient", { description: "A Graph mail recipient wrapper." }))
) {}

export declare namespace GraphRecipient {
  /**
   * {@link GraphRecipient} as it is encoded.
   *
   * @see {@link GraphRecipient} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly emailAddress?: GraphEmailAddress.Encoded | null | undefined
  }
}

/**
 * A Graph itemBody.
 *
 * **Details**
 *
 * A Graph `itemBody` (mail/event body content + type). Spans never log content.
 *
 * @see {@link GraphItemBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphItemBody extends S.Opaque<GraphItemBody, { readonly brand: unique symbol }>()(
  S.Struct({
    content: opt(S.String, "Body content (never logged in spans)."),
    contentType: opt(S.String, "Body content type (text/html).")
  }).pipe($I.annotate("GraphItemBody", { description: "A Graph itemBody." }))
) {}

export declare namespace GraphItemBody {
  /**
   * {@link GraphItemBody} as it is encoded.
   *
   * @see {@link GraphItemBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly content?: string | null | undefined
    readonly contentType?: string | null | undefined
  }
}

/**
 * A Graph dateTimeTimeZone pair.
 *
 * @see {@link GraphDateTimeTimeZone.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphDateTimeTimeZone extends S.Opaque<GraphDateTimeTimeZone, { readonly brand: unique symbol }>()(
  S.Struct({
    dateTime: opt(S.String, "ISO-8601 local date-time."),
    timeZone: opt(S.String, "IANA/Windows time-zone identifier.")
  }).pipe($I.annotate("GraphDateTimeTimeZone", { description: "A Graph dateTimeTimeZone pair." }))
) {}

export declare namespace GraphDateTimeTimeZone {
  /**
   * {@link GraphDateTimeTimeZone} as it is encoded.
   *
   * @see {@link GraphDateTimeTimeZone} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dateTime?: string | null | undefined
    readonly timeZone?: string | null | undefined
  }
}

/**
 * A Graph event location.
 *
 * @see {@link GraphLocation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphLocation extends S.Opaque<GraphLocation, { readonly brand: unique symbol }>()(
  S.Struct({
    displayName: opt(S.String, "Location display name."),
    locationType: opt(S.String, "Location type.")
  }).pipe($I.annotate("GraphLocation", { description: "A Graph event location." }))
) {}

export declare namespace GraphLocation {
  /**
   * {@link GraphLocation} as it is encoded.
   *
   * @see {@link GraphLocation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly displayName?: string | null | undefined
    readonly locationType?: string | null | undefined
  }
}

/**
 * A Graph listItem contentTypeInfo.
 *
 * @see {@link GraphContentTypeInfo.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphContentTypeInfo extends S.Opaque<GraphContentTypeInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    id: opt(S.String, "Content type id."),
    name: opt(S.String, "Content type name.")
  }).pipe($I.annotate("GraphContentTypeInfo", { description: "A Graph listItem contentTypeInfo." }))
) {}

export declare namespace GraphContentTypeInfo {
  /**
   * {@link GraphContentTypeInfo} as it is encoded.
   *
   * @see {@link GraphContentTypeInfo} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id?: string | null | undefined
    readonly name?: string | null | undefined
  }
}

/**
 * Generic Microsoft Graph OData collection envelope: a `value` page with its `@odata.*` annotations.
 *
 * **Details**
 *
 * Covers both standard list responses (`@odata.nextLink`) and delta responses
 * (`@odata.deltaLink`); continuation links decode to `Option`.
 *
 * @category converting
 */
export const GraphCollection = <Item extends S.Top>(item: Item) =>
  S.Struct({
    "@odata.context": opt(S.String, "OData metadata context URL."),
    "@odata.count": opt(GraphNonNegativeInt, "Total count when `$count` was requested."),
    "@odata.deltaLink": opt(S.String, "Delta continuation link (end of a delta page)."),
    "@odata.nextLink": opt(S.String, "Pagination continuation link."),
    value: S.Array(item).annotateKey({ description: "The page of decoded resources." })
  })

/**
 * A OneDrive/SharePoint drive (document library).
 *
 * **Example** (Make drive with id)
 *
 * ```ts
 * import { GraphDrive } from "@beep/m365/M365Graph"
 *
 * const drive = GraphDrive.make({ id: "b!abc" })
 * drive.id // => "b!abc"
 * ```
 *
 * @see {@link GraphDrive.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphDrive extends S.Opaque<GraphDrive, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Drive id." }),
    createdDateTime: opt(S.String, "Creation timestamp."),
    description: opt(S.String, "Drive description."),
    driveType: opt(S.String, "Drive type (personal/business/documentLibrary)."),
    lastModifiedDateTime: opt(S.String, "Last-modified timestamp."),
    name: opt(S.String, "Drive name."),
    quota: opt(GraphQuota, "Storage quota summary."),
    webUrl: opt(S.String, "Browser URL for the drive.")
  }).pipe($I.annotate("GraphDrive", { description: "A OneDrive/SharePoint drive (document library)." }))
) {}

export declare namespace GraphDrive {
  /**
   * {@link GraphDrive} as it is encoded.
   *
   * @see {@link GraphDrive} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly createdDateTime?: string | null | undefined
    readonly description?: string | null | undefined
    readonly driveType?: string | null | undefined
    readonly lastModifiedDateTime?: string | null | undefined
    readonly name?: string | null | undefined
    readonly quota?: GraphQuota.Encoded | null | undefined
    readonly webUrl?: string | null | undefined
  }
}

/**
 * A SharePoint site.
 *
 * **Example** (Make site with id)
 *
 * ```ts
 * import { GraphSite } from "@beep/m365/M365Graph"
 *
 * const site = GraphSite.make({ id: "contoso,abc,def" })
 * site.id // => "contoso,abc,def"
 * ```
 *
 * @see {@link GraphSite.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphSite extends S.Opaque<GraphSite, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Composite site id." }),
    createdDateTime: opt(S.String, "Creation timestamp."),
    description: opt(S.String, "Site description."),
    displayName: opt(S.String, "Site display name."),
    lastModifiedDateTime: opt(S.String, "Last-modified timestamp."),
    name: opt(S.String, "Site name."),
    siteCollection: opt(GraphSiteCollection, "Owning site collection."),
    webUrl: opt(S.String, "Browser URL for the site.")
  }).pipe($I.annotate("GraphSite", { description: "A SharePoint site." }))
) {}

export declare namespace GraphSite {
  /**
   * {@link GraphSite} as it is encoded.
   *
   * @see {@link GraphSite} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly createdDateTime?: string | null | undefined
    readonly description?: string | null | undefined
    readonly displayName?: string | null | undefined
    readonly lastModifiedDateTime?: string | null | undefined
    readonly name?: string | null | undefined
    readonly siteCollection?: GraphSiteCollection.Encoded | null | undefined
    readonly webUrl?: string | null | undefined
  }
}

/**
 * A OneDrive/SharePoint driveItem (file or folder).
 *
 * **Details**
 *
 * A OneDrive/SharePoint `driveItem` (file or folder). Carries provenance anchors (`id`, `eTag`/`cTag`), the optional
 * preauthenticated download URL, and the delta `deleted` facet.
 *
 * **Example** (Make drive item with id)
 *
 * ```ts
 * import { GraphDriveItem } from "@beep/m365/M365Graph"
 *
 * const item = GraphDriveItem.make({ id: "01ABC" })
 * item.id // => "01ABC"
 * ```
 *
 * @see {@link GraphDriveItem.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphDriveItem extends S.Opaque<GraphDriveItem, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "DriveItem id." }),
    "@microsoft.graph.downloadUrl": opt(S.String, "Short-lived preauthenticated content download URL."),
    cTag: opt(S.String, "Content tag (changes on content edits)."),
    createdBy: opt(GraphIdentitySet, "Creating actor set."),
    createdDateTime: opt(S.String, "Creation timestamp."),
    deleted: opt(GraphDeleted, "Deletion facet on delta tombstones."),
    eTag: opt(S.String, "Entity tag (changes on any edit)."),
    file: opt(GraphFile, "File facet when the item is a file."),
    folder: opt(GraphFolder, "Folder facet when the item is a folder."),
    lastModifiedBy: opt(GraphIdentitySet, "Last-modifying actor set."),
    lastModifiedDateTime: opt(S.String, "Last-modified timestamp."),
    name: opt(S.String, "Item name."),
    parentReference: opt(GraphItemReference, "Parent locator."),
    size: opt(GraphNonNegativeInt, "Item size in bytes."),
    webUrl: opt(S.String, "Browser URL for the item.")
  }).pipe($I.annotate("GraphDriveItem", { description: "A OneDrive/SharePoint driveItem (file or folder)." }))
) {}

export declare namespace GraphDriveItem {
  /**
   * {@link GraphDriveItem} as it is encoded.
   *
   * @see {@link GraphDriveItem} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly "@microsoft.graph.downloadUrl"?: string | null | undefined
    readonly cTag?: string | null | undefined
    readonly createdBy?: GraphIdentitySet.Encoded | null | undefined
    readonly createdDateTime?: string | null | undefined
    readonly deleted?: GraphDeleted.Encoded | null | undefined
    readonly eTag?: string | null | undefined
    readonly file?: GraphFile.Encoded | null | undefined
    readonly folder?: GraphFolder.Encoded | null | undefined
    readonly lastModifiedBy?: GraphIdentitySet.Encoded | null | undefined
    readonly lastModifiedDateTime?: string | null | undefined
    readonly name?: string | null | undefined
    readonly parentReference?: GraphItemReference.Encoded | null | undefined
    readonly size?: number | null | undefined
    readonly webUrl?: string | null | undefined
  }
}

/**
 * A driveItem version.
 *
 * **Details**
 *
 * A `driveItem` version (immutable provenance anchor across edits).
 *
 * **Example** (Make version with id)
 *
 * ```ts
 * import { GraphDriveItemVersion } from "@beep/m365/M365Graph"
 *
 * const version = GraphDriveItemVersion.make({ id: "1.0" })
 * version.id // => "1.0"
 * ```
 *
 * @see {@link GraphDriveItemVersion.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphDriveItemVersion extends S.Opaque<GraphDriveItemVersion, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Version id." }),
    "@microsoft.graph.downloadUrl": opt(S.String, "Short-lived preauthenticated version download URL."),
    lastModifiedBy: opt(GraphIdentitySet, "Last-modifying actor set."),
    lastModifiedDateTime: opt(S.String, "Version timestamp."),
    size: opt(GraphNonNegativeInt, "Version size in bytes.")
  }).pipe($I.annotate("GraphDriveItemVersion", { description: "A driveItem version." }))
) {}

export declare namespace GraphDriveItemVersion {
  /**
   * {@link GraphDriveItemVersion} as it is encoded.
   *
   * @see {@link GraphDriveItemVersion} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly "@microsoft.graph.downloadUrl"?: string | null | undefined
    readonly lastModifiedBy?: GraphIdentitySet.Encoded | null | undefined
    readonly lastModifiedDateTime?: string | null | undefined
    readonly size?: number | null | undefined
  }
}

/**
 * A SharePoint listItem with open custom-column fields.
 *
 * **Details**
 *
 * A SharePoint `listItem` with its open custom-column `fields` (matter/client/ application-number metadata rides here
 * as `driveItem`'s superclass).
 *
 * **Example** (Make list item with id)
 *
 * ```ts
 * import { GraphListItem } from "@beep/m365/M365Graph"
 *
 * const listItem = GraphListItem.make({ id: "7" })
 * listItem.id // => "7"
 * ```
 *
 * @see {@link GraphListItem.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphListItem extends S.Opaque<GraphListItem, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "ListItem id." }),
    contentType: opt(GraphContentTypeInfo, "Content type reference."),
    createdDateTime: opt(S.String, "Creation timestamp."),
    eTag: opt(S.String, "Entity tag."),
    fields: opt(S.Record(S.String, S.Unknown), "Open custom-column values (matter/client/app metadata)."),
    lastModifiedDateTime: opt(S.String, "Last-modified timestamp."),
    parentReference: opt(GraphItemReference, "Parent locator."),
    webUrl: opt(S.String, "Browser URL for the item.")
  }).pipe($I.annotate("GraphListItem", { description: "A SharePoint listItem with open custom-column fields." }))
) {}

export declare namespace GraphListItem {
  /**
   * {@link GraphListItem} as it is encoded.
   *
   * @see {@link GraphListItem} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly contentType?: GraphContentTypeInfo.Encoded | null | undefined
    readonly createdDateTime?: string | null | undefined
    readonly eTag?: string | null | undefined
    readonly fields?: { readonly [x: string]: unknown } | null | undefined
    readonly lastModifiedDateTime?: string | null | undefined
    readonly parentReference?: GraphItemReference.Encoded | null | undefined
    readonly webUrl?: string | null | undefined
  }
}

/**
 * A Graph single-value extended property.
 *
 * **Details**
 *
 * A Graph single-value extended property (`id` names the property, `value` is its string form).
 *
 * **Example** (Make extended property)
 *
 * ```ts
 * import { GraphExtendedProperty } from "@beep/m365/M365Graph"
 *
 * const property = GraphExtendedProperty.make({ id: "String {guid} Name Key", value: "abc" })
 * property.value // => "abc"
 * ```
 *
 * @see {@link GraphExtendedProperty.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphExtendedProperty extends S.Opaque<GraphExtendedProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Property id (`<type> {<guid>} Name <name>`)." }),
    value: S.String.annotateKey({ description: "Property value in string form." })
  }).pipe($I.annotate("GraphExtendedProperty", { description: "A Graph single-value extended property." }))
) {}

export declare namespace GraphExtendedProperty {
  /**
   * {@link GraphExtendedProperty} as it is encoded.
   *
   * @see {@link GraphExtendedProperty} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly value: string
  }
}

/**
 * Graph item body content type.
 *
 * **Details**
 *
 * Body content types Graph accepts and returns for message and event bodies.
 *
 * **Example** (Guard a content type)
 *
 * ```ts
 * import { GraphBodyContentType } from "@beep/m365/M365Graph"
 *
 * GraphBodyContentType.is.text("text") // => true
 * ```
 *
 * @see {@link GraphBodyContentType.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Microsoft Graph's own body content types, read and sent as written
export const GraphBodyContentType = LiteralKit(["text", "html"]).pipe(
  $I.annotate("GraphBodyContentType", { description: "Graph item body content type." })
)

export type GraphBodyContentType = typeof GraphBodyContentType.Type

export declare namespace GraphBodyContentType {
  /**
   * {@link GraphBodyContentType} as it is encoded.
   *
   * @see {@link GraphBodyContentType} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "text" | "html"
}

/**
 * Outlook event free/busy status.
 *
 * **Example** (Guard a show-as value)
 *
 * ```ts
 * import { GraphEventShowAs } from "@beep/m365/M365Graph"
 *
 * GraphEventShowAs.is.tentative("tentative") // => true
 * ```
 *
 * @see {@link GraphEventShowAs.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Microsoft Graph's own free/busy values, read and sent as written
export const GraphEventShowAs = LiteralKit(["free", "tentative", "busy", "oof", "workingElsewhere", "unknown"]).pipe(
  $I.annotate("GraphEventShowAs", { description: "Outlook event free/busy status." })
)

export type GraphEventShowAs = typeof GraphEventShowAs.Type

export declare namespace GraphEventShowAs {
  /**
   * {@link GraphEventShowAs} as it is encoded.
   *
   * @see {@link GraphEventShowAs} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "free" | "tentative" | "busy" | "oof" | "workingElsewhere" | "unknown"
}

/**
 * Outlook master-category preset color.
 *
 * **Example** (Guard a category color)
 *
 * ```ts
 * import { GraphCategoryColor } from "@beep/m365/M365Graph"
 *
 * GraphCategoryColor.is.preset0("preset0") // => true
 * ```
 *
 * @see {@link GraphCategoryColor.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Microsoft Graph's own preset colour names, read and sent as written
export const GraphCategoryColor = LiteralKit([
  "none",
  "preset0",
  "preset1",
  "preset2",
  "preset3",
  "preset4",
  "preset5",
  "preset6",
  "preset7",
  "preset8",
  "preset9",
  "preset10",
  "preset11",
  "preset12",
  "preset13",
  "preset14",
  "preset15",
  "preset16",
  "preset17",
  "preset18",
  "preset19",
  "preset20",
  "preset21",
  "preset22",
  "preset23",
  "preset24"
]).pipe($I.annotate("GraphCategoryColor", { description: "Outlook master-category preset color." }))

export type GraphCategoryColor = typeof GraphCategoryColor.Type

export declare namespace GraphCategoryColor {
  /**
   * {@link GraphCategoryColor} as it is encoded.
   *
   * @see {@link GraphCategoryColor} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "none"
    | "preset0"
    | "preset1"
    | "preset2"
    | "preset3"
    | "preset4"
    | "preset5"
    | "preset6"
    | "preset7"
    | "preset8"
    | "preset9"
    | "preset10"
    | "preset11"
    | "preset12"
    | "preset13"
    | "preset14"
    | "preset15"
    | "preset16"
    | "preset17"
    | "preset18"
    | "preset19"
    | "preset20"
    | "preset21"
    | "preset22"
    | "preset23"
    | "preset24"
}

/**
 * An Outlook master category.
 *
 * **Details**
 *
 * An Outlook master category (an entry of the mailbox's category list).
 *
 * @see {@link GraphOutlookCategory.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphOutlookCategory extends S.Opaque<GraphOutlookCategory, { readonly brand: unique symbol }>()(
  S.Struct({
    displayName: S.String.annotateKey({ description: "Category name; unique in the mailbox, case-insensitive." }),
    color: opt(S.String, "Preset color constant (`none`, `preset0`..`preset24`)."),
    id: opt(S.String, "Category id.")
  }).pipe($I.annotate("GraphOutlookCategory", { description: "An Outlook master category." }))
) {}

export declare namespace GraphOutlookCategory {
  /**
   * {@link GraphOutlookCategory} as it is encoded.
   *
   * @see {@link GraphOutlookCategory} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly displayName: string
    readonly color?: string | null | undefined
    readonly id?: string | null | undefined
  }
}

/**
 * Metadata of a message attachment.
 *
 * **Details**
 *
 * Metadata of a message attachment (never its bytes).
 *
 * **Example** (Make attachment metadata)
 *
 * ```ts
 * import { GraphAttachment } from "@beep/m365/M365Graph"
 *
 * const attachment = GraphAttachment.make({ id: "AAMk" })
 * attachment.id // => "AAMk"
 * ```
 *
 * @see {@link GraphAttachment.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphAttachment extends S.Opaque<GraphAttachment, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Attachment id." }),
    "@odata.type": opt(S.String, "Attachment kind (`#microsoft.graph.fileAttachment`, item or reference)."),
    contentType: opt(S.String, "Attachment MIME type."),
    isInline: opt(S.Boolean, "Whether the attachment is rendered inline in the body."),
    lastModifiedDateTime: opt(S.String, "Last-modified timestamp."),
    name: opt(S.String, "Attachment file name (never logged)."),
    size: opt(GraphNonNegativeInt, "Attachment size in bytes.")
  }).pipe($I.annotate("GraphAttachment", { description: "Metadata of a message attachment." }))
) {}

export declare namespace GraphAttachment {
  /**
   * {@link GraphAttachment} as it is encoded.
   *
   * @see {@link GraphAttachment} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly "@odata.type"?: string | null | undefined
    readonly contentType?: string | null | undefined
    readonly isInline?: boolean | null | undefined
    readonly lastModifiedDateTime?: string | null | undefined
    readonly name?: string | null | undefined
    readonly size?: number | null | undefined
  }
}

/**
 * An Outlook mail folder (read subset).
 *
 * **Example** (Make mail folder with id)
 *
 * ```ts
 * import { GraphMailFolder } from "@beep/m365/M365Graph"
 *
 * const folder = GraphMailFolder.make({ id: "AAMk" })
 * folder.id // => "AAMk"
 * ```
 *
 * @see {@link GraphMailFolder.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphMailFolder extends S.Opaque<GraphMailFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Mail folder id." }),
    childFolderCount: opt(GraphNonNegativeInt, "Number of immediate child folders."),
    displayName: opt(S.String, "Folder display name."),
    parentFolderId: opt(S.String, "Id of the parent mail folder."),
    totalItemCount: opt(GraphNonNegativeInt, "Number of items in the folder."),
    unreadItemCount: opt(GraphNonNegativeInt, "Number of unread items in the folder.")
  }).pipe($I.annotate("GraphMailFolder", { description: "An Outlook mail folder (read subset)." }))
) {}

export declare namespace GraphMailFolder {
  /**
   * {@link GraphMailFolder} as it is encoded.
   *
   * @see {@link GraphMailFolder} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly childFolderCount?: number | null | undefined
    readonly displayName?: string | null | undefined
    readonly parentFolderId?: string | null | undefined
    readonly totalItemCount?: number | null | undefined
    readonly unreadItemCount?: number | null | undefined
  }
}

/**
 * An Outlook mail message (read subset).
 *
 * **Details**
 *
 * An Outlook mail message (read subset). Body/preview are decoded but spans never record their content.
 *
 * **Example** (Make message with id)
 *
 * ```ts
 * import { GraphMessage } from "@beep/m365/M365Graph"
 *
 * const message = GraphMessage.make({ id: "AAMk" })
 * message.id // => "AAMk"
 * ```
 *
 * @see {@link GraphMessage.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphMessage extends S.Opaque<GraphMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Message id." }),
    bccRecipients: GraphRecipient.pipe(
      S.Array,
      opt("Blind-carbon-copy recipients (present on drafts and sent items).")
    ),
    body: opt(GraphItemBody, "Message body (never logged)."),
    bodyPreview: opt(S.String, "Truncated body preview (never logged)."),
    categories: S.String.pipe(S.Array, opt("Outlook category display names applied to the message.")),
    ccRecipients: GraphRecipient.pipe(S.Array, opt("Carbon-copy recipients.")),
    changeKey: opt(S.String, "Version tag; changes on every edit (optimistic concurrency)."),
    conversationId: opt(S.String, "Owning conversation id."),
    from: opt(GraphRecipient, "Originating sender."),
    hasAttachments: opt(S.Boolean, "Whether the message has attachments."),
    importance: opt(S.String, "Importance (low/normal/high)."),
    internetMessageId: opt(S.String, "RFC 2822 internet message id."),
    isDraft: opt(S.Boolean, "Whether the message is a draft."),
    isRead: opt(S.Boolean, "Whether the message has been read."),
    parentFolderId: opt(S.String, "Id of the mail folder holding the message."),
    receivedDateTime: opt(S.String, "Receipt timestamp."),
    sender: opt(GraphRecipient, "Actual sending mailbox."),
    sentDateTime: opt(S.String, "Sent timestamp."),
    subject: opt(S.String, "Message subject."),
    toRecipients: GraphRecipient.pipe(S.Array, opt("Primary recipients.")),
    webLink: opt(S.String, "Browser URL for the message.")
  }).pipe($I.annotate("GraphMessage", { description: "An Outlook mail message (read subset)." }))
) {}

export declare namespace GraphMessage {
  /**
   * {@link GraphMessage} as it is encoded.
   *
   * @see {@link GraphMessage} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly bccRecipients?: ReadonlyArray<GraphRecipient.Encoded> | null | undefined
    readonly body?: GraphItemBody.Encoded | null | undefined
    readonly bodyPreview?: string | null | undefined
    readonly categories?: ReadonlyArray<string> | null | undefined
    readonly ccRecipients?: ReadonlyArray<GraphRecipient.Encoded> | null | undefined
    readonly changeKey?: string | null | undefined
    readonly conversationId?: string | null | undefined
    readonly from?: GraphRecipient.Encoded | null | undefined
    readonly hasAttachments?: boolean | null | undefined
    readonly importance?: string | null | undefined
    readonly internetMessageId?: string | null | undefined
    readonly isDraft?: boolean | null | undefined
    readonly isRead?: boolean | null | undefined
    readonly parentFolderId?: string | null | undefined
    readonly receivedDateTime?: string | null | undefined
    readonly sender?: GraphRecipient.Encoded | null | undefined
    readonly sentDateTime?: string | null | undefined
    readonly subject?: string | null | undefined
    readonly toRecipients?: ReadonlyArray<GraphRecipient.Encoded> | null | undefined
    readonly webLink?: string | null | undefined
  }
}

/**
 * One attendee of an Outlook calendar event (read subset).
 *
 * **Details**
 *
 * A host reads this to tell a meeting from an appointment: Graph mails every
 * attendee when a meeting changes. The driver never writes attendees.
 *
 * **Example** (Make an attendee)
 *
 * ```ts
 * import { GraphEmailAddress, GraphEventAttendee } from "@beep/m365/M365Graph"
 * import * as O from "effect/Option"
 *
 * const attendee = GraphEventAttendee.make({
 *   emailAddress: GraphEmailAddress.makeOption({ address: O.some("guest@example.test") }),
 *   type: O.some("required")
 * })
 * O.isSome(attendee.type) // => true
 * ```
 *
 * @see {@link GraphEventAttendee.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphEventAttendee extends S.Opaque<GraphEventAttendee, { readonly brand: unique symbol }>()(
  S.Struct({
    emailAddress: opt(GraphEmailAddress, "The attendee's email address (never logged)."),
    type: opt(S.String, "Attendee type (required/optional/resource).")
  }).pipe(
    $I.annotate("GraphEventAttendee", { description: "One attendee of an Outlook calendar event (read subset)." })
  )
) {}

export declare namespace GraphEventAttendee {
  /**
   * {@link GraphEventAttendee} as it is encoded.
   *
   * @see {@link GraphEventAttendee} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly emailAddress?: GraphEmailAddress.Encoded | null | undefined
    readonly type?: string | null | undefined
  }
}

/**
 * An Outlook calendar event (read subset).
 *
 * **Example** (Make event with id)
 *
 * ```ts
 * import { GraphEvent } from "@beep/m365/M365Graph"
 *
 * const event = GraphEvent.make({ id: "AAMk" })
 * event.id // => "AAMk"
 * ```
 *
 * @see {@link GraphEvent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphEvent extends S.Opaque<GraphEvent, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Event id." }),
    attendees: GraphEventAttendee.pipe(S.Array, opt("Attendees; Graph mails each of them when a meeting changes.")),
    body: opt(GraphItemBody, "Event body (never logged)."),
    bodyPreview: opt(S.String, "Truncated body preview (never logged)."),
    categories: S.String.pipe(S.Array, opt("Outlook category display names applied to the event.")),
    changeKey: opt(S.String, "Version tag; changes on every edit (optimistic concurrency)."),
    end: opt(GraphDateTimeTimeZone, "End date-time."),
    iCalUId: opt(S.String, "Calendar-wide unique id shared by all instances of the event."),
    importance: opt(S.String, "Importance (low/normal/high)."),
    isAllDay: opt(S.Boolean, "Whether the event spans the whole day."),
    isCancelled: opt(S.Boolean, "Whether the event is cancelled."),
    isOnlineMeeting: opt(S.Boolean, "Whether an online meeting is attached."),
    isReminderOn: opt(S.Boolean, "Whether a reminder alert is set."),
    location: opt(GraphLocation, "Event location."),
    organizer: opt(GraphRecipient, "Organizing mailbox."),
    reminderMinutesBeforeStart: opt(GraphNonNegativeInt, "Minutes before the start at which the reminder fires."),
    seriesMasterId: opt(S.String, "Series master id for recurring events."),
    showAs: opt(S.String, "Free/busy status."),
    singleValueExtendedProperties: GraphExtendedProperty.pipe(
      S.Array,
      opt("Single-value extended properties, present only when expanded.")
    ),
    start: opt(GraphDateTimeTimeZone, "Start date-time."),
    subject: opt(S.String, "Event subject."),
    transactionId: opt(S.String, "Client-supplied id Graph uses to drop a retried create."),
    type: opt(S.String, "Event type (singleInstance/occurrence/exception/seriesMaster)."),
    webLink: opt(S.String, "Browser URL for the event.")
  }).pipe($I.annotate("GraphEvent", { description: "An Outlook calendar event (read subset)." }))
) {
  /**
   * Encodes an event back to the Graph wire form.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace GraphEvent {
  /**
   * {@link GraphEvent} as it is encoded.
   *
   * @see {@link GraphEvent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly attendees?: ReadonlyArray<GraphEventAttendee.Encoded> | null | undefined
    readonly body?: GraphItemBody.Encoded | null | undefined
    readonly bodyPreview?: string | null | undefined
    readonly categories?: ReadonlyArray<string> | null | undefined
    readonly changeKey?: string | null | undefined
    readonly end?: GraphDateTimeTimeZone.Encoded | null | undefined
    readonly iCalUId?: string | null | undefined
    readonly importance?: string | null | undefined
    readonly isAllDay?: boolean | null | undefined
    readonly isCancelled?: boolean | null | undefined
    readonly isOnlineMeeting?: boolean | null | undefined
    readonly isReminderOn?: boolean | null | undefined
    readonly location?: GraphLocation.Encoded | null | undefined
    readonly organizer?: GraphRecipient.Encoded | null | undefined
    readonly reminderMinutesBeforeStart?: number | null | undefined
    readonly seriesMasterId?: string | null | undefined
    readonly showAs?: string | null | undefined
    readonly singleValueExtendedProperties?: ReadonlyArray<GraphExtendedProperty.Encoded> | null | undefined
    readonly start?: GraphDateTimeTimeZone.Encoded | null | undefined
    readonly subject?: string | null | undefined
    readonly transactionId?: string | null | undefined
    readonly type?: string | null | undefined
    readonly webLink?: string | null | undefined
  }
}

/**
 * An Outlook application marker.
 *
 * **Details**
 *
 * A single-value Outlook extended property.
 *
 * @see {@link GraphContactProperty.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphContactProperty extends S.Opaque<GraphContactProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The extended property's id." })),
    value: S.String.pipe(S.annotateKey({ description: "The marker's value." }))
  }).pipe($I.annotate("GraphContactProperty", { description: "An Outlook application marker." }))
) {}

export declare namespace GraphContactProperty {
  /**
   * {@link GraphContactProperty} as it is encoded.
   *
   * @see {@link GraphContactProperty} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly value: string
  }
}

/**
 * A personal mailbox contact with null-safe optional Graph fields.
 *
 * @see {@link GraphContact.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphContact extends S.Opaque<GraphContact, { readonly brand: unique symbol }>()(
  S.Struct({
    rawJson: opt(S.Record(S.String, S.Unknown), "Full Graph contact JSON for private export; never logged."),
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "Contact id." })),
    displayName: opt(S.String, "Contact display name."),
    givenName: opt(S.String, "Given name."),
    surname: opt(S.String, "Surname."),
    companyName: opt(S.String, "Company name."),
    emailAddresses: GraphEmailAddress.pipe(S.Array, opt("Email addresses.")),
    businessPhones: S.String.pipe(S.Array, opt("Business phones.")),
    homePhones: S.String.pipe(S.Array, opt("Home phones.")),
    mobilePhone: opt(S.String, "Mobile phone."),
    categories: S.String.pipe(S.Array, opt("Rollback category and existing categories.")),
    parentFolderId: opt(S.String, "Parent folder id."),
    createdDateTime: opt(S.String, "Creation time."),
    lastModifiedDateTime: opt(S.String, "Last modification time."),
    changeKey: opt(S.String, "Optimistic concurrency version."),
    singleValueExtendedProperties: GraphContactProperty.pipe(S.Array, opt("Expanded application markers."))
  }).pipe(
    $I.annotate("GraphContact", { description: "A personal mailbox contact with null-safe optional Graph fields." })
  )
) {
  /**
   * Decodes a Graph contact as Graph sends it.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  /**
   * Encodes a contact back to the Graph wire form.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace GraphContact {
  /**
   * {@link GraphContact} as it is encoded.
   *
   * @see {@link GraphContact} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly rawJson?: { readonly [x: string]: unknown } | null | undefined
    readonly id: string
    readonly displayName?: string | null | undefined
    readonly givenName?: string | null | undefined
    readonly surname?: string | null | undefined
    readonly companyName?: string | null | undefined
    readonly emailAddresses?: ReadonlyArray<GraphEmailAddress.Encoded> | null | undefined
    readonly businessPhones?: ReadonlyArray<string> | null | undefined
    readonly homePhones?: ReadonlyArray<string> | null | undefined
    readonly mobilePhone?: string | null | undefined
    readonly categories?: ReadonlyArray<string> | null | undefined
    readonly parentFolderId?: string | null | undefined
    readonly createdDateTime?: string | null | undefined
    readonly lastModifiedDateTime?: string | null | undefined
    readonly changeKey?: string | null | undefined
    readonly singleValueExtendedProperties?: ReadonlyArray<GraphContactProperty.Encoded> | null | undefined
  }
}

/**
 * A personal contact folder, including nested folders.
 *
 * @see {@link GraphContactFolder.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GraphContactFolder extends S.Opaque<GraphContactFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "Folder id." })),
    displayName: opt(S.String, "Folder name."),
    parentFolderId: opt(S.String, "Parent folder id.")
  }).pipe($I.annotate("GraphContactFolder", { description: "A personal contact folder, including nested folders." }))
) {}

export declare namespace GraphContactFolder {
  /**
   * {@link GraphContactFolder} as it is encoded.
   *
   * @see {@link GraphContactFolder} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly displayName?: string | null | undefined
    readonly parentFolderId?: string | null | undefined
  }
}
