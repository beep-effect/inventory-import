/**
 * The Box API's records as box-node-sdk declares them that the driver's own modules read, and every record those
 * refer to, each an Effect schema with its encoded type written out.
 *
 * **Details**
 *
 * Generated from the installed box-node-sdk by the package's `generate` command, with the 2 other
 * models modules: run the command again rather than editing this module.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * The Box API's AppItemEventSourceTypeField values, as box-node-sdk declares them.
 *
 * @see {@link AppItemEventSourceTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const AppItemEventSourceTypeField = S.Literal("app_item").pipe(
  $I.annotate("AppItemEventSourceTypeField", {
    description: "The Box API's AppItemEventSourceTypeField values, as box-node-sdk declares them."
  })
)

export type AppItemEventSourceTypeField = typeof AppItemEventSourceTypeField.Type

export declare namespace AppItemEventSourceTypeField {
  /**
   * Encoded representation of {@link AppItemEventSourceTypeField}.
   *
   * @see {@link AppItemEventSourceTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "app_item"
}

/**
 * The box-node-sdk operations the driver wraps, each as its manager and method.
 *
 * @see {@link BoxMethodName.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const BoxMethodName = LiteralKit([
  "avatars.createUserAvatar",
  "avatars.deleteUserAvatar",
  "avatars.getUserAvatar",
  "chunkedUploads.createFileUploadSession",
  "chunkedUploads.createFileUploadSessionCommit",
  "chunkedUploads.createFileUploadSessionCommitByUrl",
  "chunkedUploads.createFileUploadSessionForExistingFile",
  "chunkedUploads.createFileUploadSessionPlan",
  "chunkedUploads.createFileUploadSessionPlanByUrl",
  "chunkedUploads.deleteFileUploadSessionById",
  "chunkedUploads.deleteFileUploadSessionByUrl",
  "chunkedUploads.getCachedUploadPart",
  "chunkedUploads.getFileUploadSessionById",
  "chunkedUploads.getFileUploadSessionByUrl",
  "chunkedUploads.getFileUploadSessionParts",
  "chunkedUploads.getFileUploadSessionPartsByUrl",
  "chunkedUploads.reducer",
  "chunkedUploads.reducerForFileVersion",
  "chunkedUploads.uploadBigFile",
  "chunkedUploads.uploadBigFileVersion",
  "chunkedUploads.uploadFilePart",
  "chunkedUploads.uploadFilePartByUrl",
  "downloads.downloadFile",
  "downloads.getDownloadFileUrl",
  "events.getEventStream",
  "events.getEvents",
  "events.getEventsWithLongPolling",
  "files.copyFile",
  "files.deleteFileById",
  "files.getFileById",
  "files.getFileThumbnailById",
  "files.getFileThumbnailUrl",
  "files.updateFileById",
  "folderMetadata.getFolderMetadata",
  "folderMetadata.getFolderMetadataById",
  "folders.copyFolder",
  "folders.createFolder",
  "folders.deleteFolderById",
  "folders.getFolderById",
  "folders.getFolderItems",
  "folders.updateFolderById",
  "listCollaborations.getCollaborations",
  "listCollaborations.getFileCollaborations",
  "listCollaborations.getFolderCollaborations",
  "listCollaborations.getGroupCollaborations",
  "metadataCascadePolicies.getMetadataCascadePolicies",
  "metadataCascadePolicies.getMetadataCascadePolicyById",
  "metadataTemplates.getEnterpriseMetadataTemplates",
  "metadataTemplates.getGlobalMetadataTemplates",
  "metadataTemplates.getMetadataTemplate",
  "metadataTemplates.getMetadataTemplateById",
  "metadataTemplates.getMetadataTemplatesByInstanceId",
  "retentionPolicies.getRetentionPolicies",
  "retentionPolicies.getRetentionPolicyById",
  "retentionPolicyAssignments.getFilesUnderRetentionPolicyAssignment",
  "retentionPolicyAssignments.getRetentionPolicyAssignmentById",
  "retentionPolicyAssignments.getRetentionPolicyAssignments",
  "signRequests.cancelSignRequest",
  "signRequests.createSignRequest",
  "signRequests.getSignRequestById",
  "signRequests.getSignRequests",
  "signRequests.resendSignRequest",
  "signTemplates.getSignTemplateById",
  "signTemplates.getSignTemplates",
  "uploads.preflightFileUploadCheck",
  "uploads.uploadFile",
  "uploads.uploadFileVersion",
  "uploads.uploadWithPreflightCheck",
  "userCollaborations.createCollaboration",
  "userCollaborations.deleteCollaborationById",
  "userCollaborations.getCollaborationById",
  "userCollaborations.updateCollaborationById",
  "users.createUser",
  "users.deleteUserById",
  "users.getUserById",
  "users.getUserMe",
  "users.getUsers",
  "users.updateUserById",
  "webhooks.createWebhook",
  "webhooks.deleteWebhookById",
  "webhooks.getWebhookById",
  "webhooks.getWebhooks",
  "webhooks.updateWebhookById",
  "webhooks.validateMessage",
  "zipDownloads.createZipDownload",
  "zipDownloads.downloadZip",
  "zipDownloads.getZipDownloadContent",
  "zipDownloads.getZipDownloadStatus"
]).pipe(
  $I.annotate("BoxMethodName", {
    description: "The box-node-sdk operations the driver wraps, each as its manager and method."
  })
)

export type BoxMethodName = typeof BoxMethodName.Type

export declare namespace BoxMethodName {
  /**
   * Encoded representation of {@link BoxMethodName}.
   *
   * @see {@link BoxMethodName} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof BoxMethodName.literals)[number]
}

/**
 * A date as box-node-sdk holds it: its wrapper of a JavaScript date, or the date's text.
 *
 * @see {@link BoxSdkDate.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BoxSdkDate = S.Union([S.String, S.Struct({ value: S.Date })]).pipe(
  $I.annotate("BoxSdkDate", {
    description: "A date as box-node-sdk holds it: its wrapper of a JavaScript date, or the date's text."
  })
)

export type BoxSdkDate = typeof BoxSdkDate.Type

export declare namespace BoxSdkDate {
  /**
   * Encoded representation of {@link BoxSdkDate}.
   *
   * @see {@link BoxSdkDate} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string | { readonly value: Date }
}

/**
 * A date and time as box-node-sdk holds it: its wrapper of a JavaScript date, or the text.
 *
 * @see {@link BoxSdkDateTime.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BoxSdkDateTime = S.Union([S.String, S.Struct({ value: S.Date })]).pipe(
  $I.annotate("BoxSdkDateTime", {
    description: "A date and time as box-node-sdk holds it: its wrapper of a JavaScript date, or the text."
  })
)

export type BoxSdkDateTime = typeof BoxSdkDateTime.Type

export declare namespace BoxSdkDateTime {
  /**
   * Encoded representation of {@link BoxSdkDateTime}.
   *
   * @see {@link BoxSdkDateTime} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string | { readonly value: Date }
}

/**
 * A JSON value box-node-sdk keeps as it was sent.
 *
 * @see {@link BoxSerializedData.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BoxSerializedData = S.Unknown.pipe(
  $I.annotate("BoxSerializedData", { description: "A JSON value box-node-sdk keeps as it was sent." })
)

export type BoxSerializedData = typeof BoxSerializedData.Type

export declare namespace BoxSerializedData {
  /**
   * Encoded representation of {@link BoxSerializedData}.
   *
   * @see {@link BoxSerializedData} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = unknown
}

/**
 * The Box API's CancelSignRequestHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CancelSignRequestHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CancelSignRequestHeaders extends S.Opaque<CancelSignRequestHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    extraHeaders: S.Record(S.String, S.String.pipe(S.UndefinedOr)).pipe(
      S.annotateKey({ description: "Extra headers that will be included in the HTTP request." }),
      S.optional
    )
  }).pipe(
    $I.annotate("CancelSignRequestHeaders", {
      description: "The Box API's CancelSignRequestHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CancelSignRequestHeaders {
  /**
   * Encoded representation of {@link CancelSignRequestHeaders}.
   *
   * @see {@link CancelSignRequestHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly extraHeaders?: { readonly [x: string]: string | undefined } | undefined
  }
}

/**
 * The fields Collaborations writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsFields extends S.Opaque<CollaborationsFields, { readonly brand: unique symbol }>()(
  S.Struct({
    limit: S.Finite.pipe(S.optional)
  }).pipe(
    $I.annotate("CollaborationsFields", {
      description: "The fields Collaborations writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsFields {
  /**
   * Encoded representation of {@link CollaborationsFields}.
   *
   * @see {@link CollaborationsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly limit?: number | undefined
  }
}

/**
 * The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsOffsetPaginatedFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsOffsetPaginatedFields extends S.Opaque<
  CollaborationsOffsetPaginatedFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    offset: S.Finite.pipe(S.optional)
  }).pipe(
    $I.annotate("CollaborationsOffsetPaginatedFields", {
      description:
        "The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsOffsetPaginatedFields {
  /**
   * Encoded representation of {@link CollaborationsOffsetPaginatedFields}.
   *
   * @see {@link CollaborationsOffsetPaginatedFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly offset?: number | undefined
  }
}

/**
 * The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsOffsetPaginatedFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsOffsetPaginatedFields2 extends S.Opaque<
  CollaborationsOffsetPaginatedFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    totalCount: S.Finite.pipe(S.optional)
  }).pipe(
    $I.annotate("CollaborationsOffsetPaginatedFields2", {
      description:
        "The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsOffsetPaginatedFields2 {
  /**
   * Encoded representation of {@link CollaborationsOffsetPaginatedFields2}.
   *
   * @see {@link CollaborationsOffsetPaginatedFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly totalCount?: number | undefined
  }
}

/**
 * The Box API's CollectionCollectionTypeField values, as box-node-sdk declares them.
 *
 * @see {@link CollectionCollectionTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CollectionCollectionTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("favorites"),
  S.String
]).pipe(
  $I.annotate("CollectionCollectionTypeField", {
    description: "The Box API's CollectionCollectionTypeField values, as box-node-sdk declares them."
  })
)

export type CollectionCollectionTypeField = typeof CollectionCollectionTypeField.Type

export declare namespace CollectionCollectionTypeField {
  /**
   * Encoded representation of {@link CollectionCollectionTypeField}.
   *
   * @see {@link CollectionCollectionTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "favorites" | string
}

/**
 * The Box API's CollectionNameField values, as box-node-sdk declares them.
 *
 * @see {@link CollectionNameField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CollectionNameField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("Favorites"),
  S.String
]).pipe(
  $I.annotate("CollectionNameField", {
    description: "The Box API's CollectionNameField values, as box-node-sdk declares them."
  })
)

export type CollectionNameField = typeof CollectionNameField.Type

export declare namespace CollectionNameField {
  /**
   * Encoded representation of {@link CollectionNameField}.
   *
   * @see {@link CollectionNameField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Favorites" | string
}

/**
 * The Box API's CollectionTypeField values, as box-node-sdk declares them.
 *
 * @see {@link CollectionTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CollectionTypeField = S.Literal("collection").pipe(
  $I.annotate("CollectionTypeField", {
    description: "The Box API's CollectionTypeField values, as box-node-sdk declares them."
  })
)

export type CollectionTypeField = typeof CollectionTypeField.Type

export declare namespace CollectionTypeField {
  /**
   * Encoded representation of {@link CollectionTypeField}.
   *
   * @see {@link CollectionTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "collection"
}

/**
 * The Box API's CopyFileQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link CopyFileQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFileQueryParams extends S.Opaque<CopyFileQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    fields: S.String.pipe(
      S.Array,
      S.annotateKey({
        description:
          "A comma-separated list of attributes to include in the response. This can be used to request fields that are not normally returned in a standard response. Be aware that specifying this parameter will have the effect that none of the standard fields are returned in the response unless explicitly specified, instead only fields for the mini representation are returned, additional to the fields requested."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CopyFileQueryParams", {
      description: "The Box API's CopyFileQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFileQueryParams {
  /**
   * Encoded representation of {@link CopyFileQueryParams}.
   *
   * @see {@link CopyFileQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fields?: ReadonlyArray<string> | undefined
  }
}

/**
 * The fields CopyFileRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CopyFileRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFileRequestBodyFields extends S.Opaque<CopyFileRequestBodyFields, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("CopyFileRequestBodyFields", {
      description: "The fields CopyFileRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CopyFileRequestBodyFields {
  /**
   * Encoded representation of {@link CopyFileRequestBodyFields}.
   *
   * @see {@link CopyFileRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly version?: string | undefined
  }
}

/**
 * The Box API's CopyFileRequestBodyParentField record, as box-node-sdk declares it.
 *
 * @see {@link CopyFileRequestBodyParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFileRequestBodyParentField extends S.Opaque<
  CopyFileRequestBodyParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The ID of folder to copy the file to." }))
  }).pipe(
    $I.annotate("CopyFileRequestBodyParentField", {
      description: "The Box API's CopyFileRequestBodyParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFileRequestBodyParentField {
  /**
   * Encoded representation of {@link CopyFileRequestBodyParentField}.
   *
   * @see {@link CopyFileRequestBodyParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
  }
}

/**
 * The fields CreateCollaborationRequestBodyAccessibleByField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateCollaborationRequestBodyAccessibleByFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationRequestBodyAccessibleByFieldFields extends S.Opaque<
  CreateCollaborationRequestBodyAccessibleByFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    login: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("CreateCollaborationRequestBodyAccessibleByFieldFields", {
      description:
        "The fields CreateCollaborationRequestBodyAccessibleByField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateCollaborationRequestBodyAccessibleByFieldFields {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyAccessibleByFieldFields}.
   *
   * @see {@link CreateCollaborationRequestBodyAccessibleByFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly login?: string | undefined
  }
}

/**
 * The fields CreateFileUploadSessionCommitByUrlHeadersInput writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateFileUploadSessionCommitByUrlHeadersInputFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitByUrlHeadersInputFields extends S.Opaque<
  CreateFileUploadSessionCommitByUrlHeadersInputFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ifMatch: S.String.pipe(
      S.annotateKey({
        description:
          "Ensures this item hasn't recently changed before making changes. Pass in the item's last observed `etag` value into this header and the endpoint will fail with a `412 Precondition Failed` if it has changed since."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitByUrlHeadersInputFields", {
      description:
        "The fields CreateFileUploadSessionCommitByUrlHeadersInput writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitByUrlHeadersInputFields {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitByUrlHeadersInputFields}.
   *
   * @see {@link CreateFileUploadSessionCommitByUrlHeadersInputFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ifMatch?: string | undefined
  }
}

/**
 * The fields CreateFileUploadSessionCommitByUrlHeadersInput writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateFileUploadSessionCommitByUrlHeadersInputFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitByUrlHeadersInputFields3 extends S.Opaque<
  CreateFileUploadSessionCommitByUrlHeadersInputFields3,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    digest: S.String
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitByUrlHeadersInputFields3", {
      description:
        "The fields CreateFileUploadSessionCommitByUrlHeadersInput writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitByUrlHeadersInputFields3 {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitByUrlHeadersInputFields3}.
   *
   * @see {@link CreateFileUploadSessionCommitByUrlHeadersInputFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly digest: string
  }
}

/**
 * The Box API's CreateFileUploadSessionCommitByUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionCommitByUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitByUrlOptionalsInput extends S.Opaque<
  CreateFileUploadSessionCommitByUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitByUrlOptionalsInput", {
      description: "The Box API's CreateFileUploadSessionCommitByUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitByUrlOptionalsInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitByUrlOptionalsInput}.
   *
   * @see {@link CreateFileUploadSessionCommitByUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The fields CreateFolderRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateFolderRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFolderRequestBodyFields extends S.Opaque<
  CreateFolderRequestBodyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    name: S.String
  }).pipe(
    $I.annotate("CreateFolderRequestBodyFields", {
      description:
        "The fields CreateFolderRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateFolderRequestBodyFields {
  /**
   * Encoded representation of {@link CreateFolderRequestBodyFields}.
   *
   * @see {@link CreateFolderRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
  }
}

/**
 * The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateUserRequestBodyFields5.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserRequestBodyFields5 extends S.Opaque<
  CreateUserRequestBodyFields5,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    spaceAmount: S.Finite.pipe(S.optional)
  }).pipe(
    $I.annotate("CreateUserRequestBodyFields5", {
      description: "The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateUserRequestBodyFields5 {
  /**
   * Encoded representation of {@link CreateUserRequestBodyFields5}.
   *
   * @see {@link CreateUserRequestBodyFields5} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly spaceAmount?: number | undefined
  }
}

/**
 * The fields DownloadFileHeaders writes as other Box models do, declared once and spread into each.
 *
 * @see {@link DownloadFileHeadersFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadFileHeadersFields extends S.Opaque<DownloadFileHeadersFields, { readonly brand: unique symbol }>()(
  S.Struct({
    boxapi: S.String.pipe(
      S.annotateKey({
        description:
          "The URL, and optional password, for the shared link of this item. This header can be used to access items that have not been explicitly shared with a user. Use the format `shared_link=[link]` or if a password is required then use `shared_link=[link]&shared_link_password=[password]`. This header can be used on the file or folder shared, as well as on any files or folders nested within the item."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("DownloadFileHeadersFields", {
      description: "The fields DownloadFileHeaders writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace DownloadFileHeadersFields {
  /**
   * Encoded representation of {@link DownloadFileHeadersFields}.
   *
   * @see {@link DownloadFileHeadersFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly boxapi?: string | undefined
  }
}

/**
 * The fields DownloadFileQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link DownloadFileQueryParamsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadFileQueryParamsFields extends S.Opaque<
  DownloadFileQueryParamsFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    accessToken: S.RedactedFromValue(S.String).pipe(S.optional)
  }).pipe(
    $I.annotate("DownloadFileQueryParamsFields", {
      description:
        "The fields DownloadFileQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace DownloadFileQueryParamsFields {
  /**
   * Encoded representation of {@link DownloadFileQueryParamsFields}.
   *
   * @see {@link DownloadFileQueryParamsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly accessToken?: string | undefined
  }
}

/**
 * The values a literal list of box-node-sdk's EventEventTypeField takes, declared once.
 *
 * @see {@link EventEventTypeFieldValues.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const EventEventTypeFieldValues = LiteralKit([
  "ACCESS_GRANTED",
  "ACCESS_REVOKED",
  "ADD_DEVICE_ASSOCIATION",
  "ADD_LOGIN_ACTIVITY_DEVICE",
  "ADMIN_LOGIN",
  "ADVANCED_FOLDER_SETTINGS_UPDATE",
  "AI_SECURITY_DETECTION",
  "ANNOTATIONV2_CREATE",
  "ANNOTATIONV2_DELETE",
  "ANNOTATIONV2_EDIT",
  "APPLICATION_CREATED",
  "APPLICATION_PUBLIC_KEY_ADDED",
  "APPLICATION_PUBLIC_KEY_DELETED",
  "BOX_AI_USER_FAILED_REQUEST",
  "BOX_AI_USER_REQUEST",
  "CHANGE_ADMIN_ROLE",
  "CHANGE_FOLDER_PERMISSION",
  "COLLABORATION_ACCEPT",
  "COLLABORATION_EXPIRATION",
  "COLLABORATION_INVITE",
  "COLLABORATION_REMOVE",
  "COLLABORATION_ROLE_CHANGE",
  "COLLAB_ADD_COLLABORATOR",
  "COLLAB_INVITE_COLLABORATOR",
  "COLLAB_REMOVE_COLLABORATOR",
  "COLLAB_ROLE_CHANGE",
  "COLLECTION_CREATE",
  "COLLECTION_DELETE",
  "COLLECTION_ITEM_CREATE",
  "COLLECTION_ITEM_DELETE",
  "COLLECTION_ITEM_UPDATE",
  "COLLECTION_UPDATE",
  "COMMENT_CREATE",
  "COMMENT_DELETE",
  "COMMENT_EDIT",
  "CONTENT_ACCESS",
  "CONTENT_RECOVERY_REPORT_CREATE",
  "CONTENT_RECOVERY_REPORT_DELETE",
  "CONTENT_RECOVERY_REPORT_INITIATE",
  "CONTENT_WORKFLOW_ABNORMAL_DOWNLOAD_ACTIVITY",
  "CONTENT_WORKFLOW_AUTOMATION_ADD",
  "CONTENT_WORKFLOW_AUTOMATION_DELETE",
  "CONTENT_WORKFLOW_POLICY_ADD",
  "CONTENT_WORKFLOW_SHARING_POLICY_VIOLATION",
  "CONTENT_WORKFLOW_UPLOAD_POLICY_VIOLATION",
  "COPY",
  "DATA_RETENTION_CREATE_RETENTION",
  "DATA_RETENTION_REMOVE_RETENTION",
  "DELETE",
  "DELETE_USER",
  "DEVICE_TRUST_CHECK_FAILED",
  "DISABLE_MULTI_FACTOR_AUTH",
  "DOWNLOAD",
  "EDIT",
  "EDIT_USER",
  "EDR_CROWDSTRIKE_ACCESS_ALLOWED_NO_CROWDSTRIKE_DEVICE",
  "EDR_CROWDSTRIKE_ACCESS_REVOKED",
  "EDR_CROWDSTRIKE_BOX_TOOLS_OUTDATED",
  "EDR_CROWDSTRIKE_DEVICE_DETECTED",
  "EDR_CROWDSTRIKE_DRIVE_OUTDATED",
  "EDR_CROWDSTRIKE_NO_BOX_TOOLS",
  "EMAIL_ALIAS_CONFIRM",
  "EMAIL_ALIAS_PRIMARY",
  "EMAIL_ALIAS_REMOVE",
  "EMAIL_UPLOAD_DISABLED",
  "EMAIL_UPLOAD_ENABLED",
  "ENABLE_MULTI_FACTOR_AUTH",
  "ENABLE_TWO_FACTOR_AUTH",
  "ENTERPRISE_APP_AUTHORIZATION_UPDATE",
  "EXTERNAL_COLLAB_SECURITY_SETTINGS",
  "FAILED_LOGIN",
  "FAVORITE",
  "FILE_MARKED_MALICIOUS",
  "FILE_REQUEST_CREATE",
  "FILE_REQUEST_DELETE",
  "FILE_REQUEST_UPDATE",
  "FILE_VERSION_RESTORE",
  "FILE_WATERMARKED_DOWNLOAD",
  "GROUP_ADD_ITEM",
  "GROUP_ADD_USER",
  "GROUP_ADMIN_CREATED",
  "GROUP_ADMIN_DELETED",
  "GROUP_ADMIN_PERMISSIONS_UPDATED",
  "GROUP_CREATION",
  "GROUP_DELETION",
  "GROUP_EDITED",
  "GROUP_REMOVE_ITEM",
  "GROUP_REMOVE_USER",
  "ILLEGAL_ITEM_OWNERSHIP_TRANSFER_BY_USER",
  "ITEM_ASSOCIATION_CREATED",
  "ITEM_ASSOCIATION_DELETED",
  "ITEM_ASSOCIATION_UPDATED",
  "ITEM_COPY",
  "ITEM_CREATE",
  "ITEM_DOWNLOAD",
  "ITEM_EMAIL_SEND",
  "ITEM_MAKE_CURRENT_VERSION",
  "ITEM_MODIFY",
  "ITEM_MOVE",
  "ITEM_OPEN",
  "ITEM_PREVIEW",
  "ITEM_RENAME",
  "ITEM_SHARED",
  "ITEM_SHARED_CREATE",
  "ITEM_SHARED_UNSHARE",
  "ITEM_SHARED_UPDATE",
  "ITEM_SYNC",
  "ITEM_TRASH",
  "ITEM_UNDELETE_VIA_TRASH",
  "ITEM_UNSYNC",
  "ITEM_UPLOAD",
  "LEGAL_HOLD_ASSIGNMENT_CREATE",
  "LEGAL_HOLD_ASSIGNMENT_DELETE",
  "LEGAL_HOLD_POLICY_CREATE",
  "LEGAL_HOLD_POLICY_DELETE",
  "LEGAL_HOLD_POLICY_UPDATE",
  "LOCK",
  "LOCK_CREATE",
  "LOCK_DESTROY",
  "LOGIN",
  "MASTER_INVITE_ACCEPT",
  "MASTER_INVITE_REJECT",
  "METADATA_CASCADE_POLICY_APPLY",
  "METADATA_CASCADE_POLICY_CREATE",
  "METADATA_INSTANCE_COPY",
  "METADATA_INSTANCE_CREATE",
  "METADATA_INSTANCE_DELETE",
  "METADATA_INSTANCE_UPDATE",
  "METADATA_TEMPLATE_CREATE",
  "METADATA_TEMPLATE_DELETE",
  "METADATA_TEMPLATE_UPDATE",
  "MOVE",
  "NEW_USER",
  "OAUTH2_ACCESS_TOKEN_REVOKE",
  "OAUTH2_REFRESH_TOKEN_REVOKE",
  "PREVIEW",
  "REMOVE_DEVICE_ASSOCIATION",
  "REMOVE_LOGIN_ACTIVITY_DEVICE",
  "RENAME",
  "RETENTION_POLICY_ASSIGNMENT_ADD",
  "SHARE",
  "SHARED_LINK_ONE_TIME_PASSCODE_ACCESS",
  "SHARED_LINK_ONE_TIME_PASSCODE_CHALLENGE",
  "SHARED_LINK_REDIRECT_OUT_OF_SHARED_CONTEXT",
  "SHARED_LINK_SEND",
  "SHARE_EXPIRATION",
  "SHIELD_ACCESS_POLICY_CREATED",
  "SHIELD_ACCESS_POLICY_DELETED",
  "SHIELD_ACCESS_POLICY_UPDATED",
  "SHIELD_ALERT",
  "SHIELD_DOWNLOAD_BLOCKED",
  "SHIELD_EXTERNAL_COLLAB_ACCESS_BLOCKED",
  "SHIELD_EXTERNAL_COLLAB_ACCESS_BLOCKED_MISSING_JUSTIFICATION",
  "SHIELD_EXTERNAL_COLLAB_ACCESS_JUSTIFIED",
  "SHIELD_EXTERNAL_COLLAB_INVITE_BLOCKED",
  "SHIELD_EXTERNAL_COLLAB_INVITE_BLOCKED_MISSING_JUSTIFICATION",
  "SHIELD_EXTERNAL_COLLAB_INVITE_JUSTIFIED",
  "SHIELD_INFORMATION_BARRIER_COLLAB_BLOCKED",
  "SHIELD_INFORMATION_BARRIER_DISABLED",
  "SHIELD_INFORMATION_BARRIER_ENABLED",
  "SHIELD_INFORMATION_BARRIER_GROUP_ADD_USER_BLOCKED",
  "SHIELD_INFORMATION_BARRIER_ITEM_COPY_BLOCKED",
  "SHIELD_INFORMATION_BARRIER_ITEM_MOVE_BLOCKED",
  "SHIELD_INFORMATION_BARRIER_ITEM_OWNER_TRANSFER_BLOCKED",
  "SHIELD_INFORMATION_BARRIER_PENDING",
  "SHIELD_INFORMATION_BARRIER_SHARED_ITEM_ACCESS_BLOCKED",
  "SHIELD_JUSTIFICATION_APPROVAL",
  "SHIELD_PREVIEW_BLOCKED",
  "SHIELD_SHARED_LINK_ACCESS_BLOCKED",
  "SHIELD_SHARED_LINK_STATUS_RESTRICTED_ON_CREATE",
  "SHIELD_SHARED_LINK_STATUS_RESTRICTED_ON_UPDATE",
  "SIGN_DOCUMENT_ASSIGNED",
  "SIGN_DOCUMENT_CANCELLED",
  "SIGN_DOCUMENT_COMPLETED",
  "SIGN_DOCUMENT_CONVERTED",
  "SIGN_DOCUMENT_CREATED",
  "SIGN_DOCUMENT_DECLINED",
  "SIGN_DOCUMENT_EXPIRED",
  "SIGN_DOCUMENT_SIGNED",
  "SIGN_DOCUMENT_VIEWED_BY_SIGNED",
  "SIGN_DOCUMENT_VIEWED_BY_SIGNER",
  "SIGNER_DOWNLOADED",
  "SIGNER_FORWARDED",
  "STORAGE_EXPIRATION",
  "TAG_ITEM_CREATE",
  "TASK_ASSIGNMENT_CREATE",
  "TASK_ASSIGNMENT_DELETE",
  "TASK_ASSIGNMENT_UPDATE",
  "TASK_CREATE",
  "TASK_UPDATE",
  "TERMS_OF_SERVICE_ACCEPT",
  "TERMS_OF_SERVICE_REJECT",
  "UNDELETE",
  "UNFAVORITE",
  "UNLOCK",
  "UNSHARE",
  "UPDATE_COLLABORATION_EXPIRATION",
  "UPDATE_SHARE_EXPIRATION",
  "UPLOAD",
  "USER_AUTHENTICATE_OAUTH2_ACCESS_TOKEN_CREATE",
  "WATERMARK_LABEL_CREATE",
  "WATERMARK_LABEL_DELETE",
  "WORKFLOW_AUTOMATION_CREATE",
  "WORKFLOW_AUTOMATION_DELETE",
  "WORKFLOW_AUTOMATION_UPDATE"
]).pipe(
  $I.annotate("EventEventTypeFieldValues", {
    description: "The values a literal list of box-node-sdk's EventEventTypeField takes, declared once."
  })
)

export type EventEventTypeFieldValues = typeof EventEventTypeFieldValues.Type

export declare namespace EventEventTypeFieldValues {
  /**
   * Encoded representation of {@link EventEventTypeFieldValues}.
   *
   * @see {@link EventEventTypeFieldValues} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof EventEventTypeFieldValues.literals)[number]
}

/**
 * The fields Event writes as other Box models do, declared once and spread into each.
 *
 * @see {@link EventFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventFields3 extends S.Opaque<EventFields3, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("EventFields3", {
      description: "The fields Event writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace EventFields3 {
  /**
   * Encoded representation of {@link EventFields3}.
   *
   * @see {@link EventFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type?: string | undefined
  }
}

/**
 * The Box API's EventSourceClassificationField record, as box-node-sdk declares it.
 *
 * @see {@link EventSourceClassificationField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventSourceClassificationField extends S.Opaque<
  EventSourceClassificationField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The classification's name." }), S.optional)
  }).pipe(
    $I.annotate("EventSourceClassificationField", {
      description: "The Box API's EventSourceClassificationField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace EventSourceClassificationField {
  /**
   * Encoded representation of {@link EventSourceClassificationField}.
   *
   * @see {@link EventSourceClassificationField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name?: string | undefined
  }
}

/**
 * The Box API's EventSourceItemTypeField values, as box-node-sdk declares them.
 *
 * @see {@link EventSourceItemTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const EventSourceItemTypeField = LiteralKit(["file", "folder"]).pipe(
  $I.annotate("EventSourceItemTypeField", {
    description: "The Box API's EventSourceItemTypeField values, as box-node-sdk declares them."
  })
)

export type EventSourceItemTypeField = typeof EventSourceItemTypeField.Type

export declare namespace EventSourceItemTypeField {
  /**
   * Encoded representation of {@link EventSourceItemTypeField}.
   *
   * @see {@link EventSourceItemTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof EventSourceItemTypeField.literals)[number]
}

/**
 * The fields FileBase writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileBaseFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileBaseFields extends S.Opaque<FileBaseFields, { readonly brand: unique symbol }>()(
  S.Struct({
    etag: S.String.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("FileBaseFields", {
      description: "The fields FileBase writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileBaseFields {
  /**
   * Encoded representation of {@link FileBaseFields}.
   *
   * @see {@link FileBaseFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly etag?: string | null | undefined
  }
}

/**
 * The Box API's FileBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link FileBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileBaseTypeField = S.Literal("file").pipe(
  $I.annotate("FileBaseTypeField", {
    description: "The Box API's FileBaseTypeField values, as box-node-sdk declares them."
  })
)

export type FileBaseTypeField = typeof FileBaseTypeField.Type

export declare namespace FileBaseTypeField {
  /**
   * Encoded representation of {@link FileBaseTypeField}.
   *
   * @see {@link FileBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "file"
}

/**
 * The fields File writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFields4.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFields4 extends S.Opaque<FileFields4, { readonly brand: unique symbol }>()(
  S.Struct({
    description: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("FileFields4", {
      description: "The fields File writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFields4 {
  /**
   * Encoded representation of {@link FileFields4}.
   *
   * @see {@link FileFields4} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly description?: string | undefined
  }
}

/**
 * The fields File writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFields5.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFields5 extends S.Opaque<FileFields5, { readonly brand: unique symbol }>()(
  S.Struct({
    size: S.Finite.pipe(S.optional)
  }).pipe(
    $I.annotate("FileFields5", {
      description: "The fields File writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFields5 {
  /**
   * Encoded representation of {@link FileFields5}.
   *
   * @see {@link FileFields5} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly size?: number | undefined
  }
}

/**
 * The Box API's FileFullAllowedInviteeRolesField values, as box-node-sdk declares them.
 *
 * @see {@link FileFullAllowedInviteeRolesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileFullAllowedInviteeRolesField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["editor", "viewer", "previewer", "uploader", "previewer uploader", "viewer uploader", "co-owner"]),
  S.String
]).pipe(
  $I.annotate("FileFullAllowedInviteeRolesField", {
    description: "The Box API's FileFullAllowedInviteeRolesField values, as box-node-sdk declares them."
  })
)

export type FileFullAllowedInviteeRolesField = typeof FileFullAllowedInviteeRolesField.Type

export declare namespace FileFullAllowedInviteeRolesField {
  /**
   * Encoded representation of {@link FileFullAllowedInviteeRolesField}.
   *
   * @see {@link FileFullAllowedInviteeRolesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "editor"
    | "viewer"
    | "previewer"
    | "uploader"
    | "previewer uploader"
    | "viewer uploader"
    | "co-owner"
    | string
}

/**
 * The Box API's FileFullAllowedSharedLinkAccessLevelsField values, as box-node-sdk declares them.
 *
 * @see {@link FileFullAllowedSharedLinkAccessLevelsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileFullAllowedSharedLinkAccessLevelsField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("FileFullAllowedSharedLinkAccessLevelsField", {
    description: "The Box API's FileFullAllowedSharedLinkAccessLevelsField values, as box-node-sdk declares them."
  })
)

export type FileFullAllowedSharedLinkAccessLevelsField = typeof FileFullAllowedSharedLinkAccessLevelsField.Type

export declare namespace FileFullAllowedSharedLinkAccessLevelsField {
  /**
   * Encoded representation of {@link FileFullAllowedSharedLinkAccessLevelsField}.
   *
   * @see {@link FileFullAllowedSharedLinkAccessLevelsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's FileFullExpiringEmbedLinkTokenTypeField values, as box-node-sdk declares them.
 *
 * @see {@link FileFullExpiringEmbedLinkTokenTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileFullExpiringEmbedLinkTokenTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("bearer"),
  S.String
]).pipe(
  $I.annotate("FileFullExpiringEmbedLinkTokenTypeField", {
    description: "The Box API's FileFullExpiringEmbedLinkTokenTypeField values, as box-node-sdk declares them."
  })
)

export type FileFullExpiringEmbedLinkTokenTypeField = typeof FileFullExpiringEmbedLinkTokenTypeField.Type

export declare namespace FileFullExpiringEmbedLinkTokenTypeField {
  /**
   * Encoded representation of {@link FileFullExpiringEmbedLinkTokenTypeField}.
   *
   * @see {@link FileFullExpiringEmbedLinkTokenTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "bearer" | string
}

/**
 * The fields FileFull writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFullFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullFields2 extends S.Opaque<FileFullFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    tags: S.String.pipe(S.Array, S.optional)
  }).pipe(
    $I.annotate("FileFullFields2", {
      description: "The fields FileFull writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFullFields2 {
  /**
   * Encoded representation of {@link FileFullFields2}.
   *
   * @see {@link FileFullFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly tags?: ReadonlyArray<string> | undefined
  }
}

/**
 * The Box API's FileFullLockAppTypeField values, as box-node-sdk declares them.
 *
 * @see {@link FileFullLockAppTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileFullLockAppTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["gsuite", "office_wopi", "office_wopiplus", "other"]),
  S.String
]).pipe(
  $I.annotate("FileFullLockAppTypeField", {
    description: "The Box API's FileFullLockAppTypeField values, as box-node-sdk declares them."
  })
)

export type FileFullLockAppTypeField = typeof FileFullLockAppTypeField.Type

export declare namespace FileFullLockAppTypeField {
  /**
   * Encoded representation of {@link FileFullLockAppTypeField}.
   *
   * @see {@link FileFullLockAppTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "gsuite" | "office_wopi" | "office_wopiplus" | "other" | string
}

/**
 * The fields FileFullLockField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFullLockFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullLockFieldFields extends S.Opaque<FileFullLockFieldFields, { readonly brand: unique symbol }>()(
  S.Struct({
    isDownloadPrevented: S.Boolean.pipe(S.optional)
  }).pipe(
    $I.annotate("FileFullLockFieldFields", {
      description: "The fields FileFullLockField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFullLockFieldFields {
  /**
   * Encoded representation of {@link FileFullLockFieldFields}.
   *
   * @see {@link FileFullLockFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly isDownloadPrevented?: boolean | undefined
  }
}

/**
 * The Box API's FileFullLockTypeField values, as box-node-sdk declares them.
 *
 * @see {@link FileFullLockTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileFullLockTypeField = S.Literal("lock").pipe(
  $I.annotate("FileFullLockTypeField", {
    description: "The Box API's FileFullLockTypeField values, as box-node-sdk declares them."
  })
)

export type FileFullLockTypeField = typeof FileFullLockTypeField.Type

export declare namespace FileFullLockTypeField {
  /**
   * Encoded representation of {@link FileFullLockTypeField}.
   *
   * @see {@link FileFullLockTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "lock"
}

/**
 * The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFullPermissionsFieldFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullPermissionsFieldFields2 extends S.Opaque<
  FileFullPermissionsFieldFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canApplyWatermark: S.Boolean.pipe(S.optional)
  }).pipe(
    $I.annotate("FileFullPermissionsFieldFields2", {
      description:
        "The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFullPermissionsFieldFields2 {
  /**
   * Encoded representation of {@link FileFullPermissionsFieldFields2}.
   *
   * @see {@link FileFullPermissionsFieldFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly canApplyWatermark?: boolean | undefined
  }
}

/**
 * The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFullPermissionsFieldFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullPermissionsFieldFields3 extends S.Opaque<
  FileFullPermissionsFieldFields3,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canPreview: S.Boolean
  }).pipe(
    $I.annotate("FileFullPermissionsFieldFields3", {
      description:
        "The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFullPermissionsFieldFields3 {
  /**
   * Encoded representation of {@link FileFullPermissionsFieldFields3}.
   *
   * @see {@link FileFullPermissionsFieldFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly canPreview: boolean
  }
}

/**
 * The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFullPermissionsFieldFields4.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullPermissionsFieldFields4 extends S.Opaque<
  FileFullPermissionsFieldFields4,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canUpload: S.Boolean
  }).pipe(
    $I.annotate("FileFullPermissionsFieldFields4", {
      description:
        "The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFullPermissionsFieldFields4 {
  /**
   * Encoded representation of {@link FileFullPermissionsFieldFields4}.
   *
   * @see {@link FileFullPermissionsFieldFields4} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly canUpload: boolean
  }
}

/**
 * The Box API's FileFullRepresentationsEntriesContentField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullRepresentationsEntriesContentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullRepresentationsEntriesContentField extends S.Opaque<
  FileFullRepresentationsEntriesContentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    urlTemplate: S.String.pipe(
      S.annotateKey({
        description:
          "The download URL that can be used to fetch the representation. Make sure to make an authenticated API call to this endpoint. This URL is a template and will require the `{+asset_path}` to be replaced by a path. In general, for unpaged representations it can be replaced by an empty string. For paged representations, replace the `{+asset_path}` with the page to request plus the extension for the file, for example `1.pdf`. When requesting the download URL the following additional query params can be passed along. * `set_content_disposition_type` - Sets the `Content-Disposition` header in the API response with the specified disposition type of either `inline` or `attachment`. If not supplied, the `Content-Disposition` header is not included in the response. * `set_content_disposition_filename` - Allows the application to define the representation's file name used in the `Content-Disposition` header. If not defined, the filename is derived from the source file name in Box combined with the extension of the representation."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullRepresentationsEntriesContentField", {
      description: "The Box API's FileFullRepresentationsEntriesContentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullRepresentationsEntriesContentField {
  /**
   * Encoded representation of {@link FileFullRepresentationsEntriesContentField}.
   *
   * @see {@link FileFullRepresentationsEntriesContentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly urlTemplate?: string | undefined
  }
}

/**
 * The Box API's FileFullRepresentationsEntriesInfoField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullRepresentationsEntriesInfoField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullRepresentationsEntriesInfoField extends S.Opaque<
  FileFullRepresentationsEntriesInfoField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    url: S.String.pipe(
      S.annotateKey({
        description:
          "The API URL that can be used to get more info on this file representation. Make sure to make an authenticated API call to this endpoint."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullRepresentationsEntriesInfoField", {
      description: "The Box API's FileFullRepresentationsEntriesInfoField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullRepresentationsEntriesInfoField {
  /**
   * Encoded representation of {@link FileFullRepresentationsEntriesInfoField}.
   *
   * @see {@link FileFullRepresentationsEntriesInfoField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url?: string | undefined
  }
}

/**
 * The Box API's FileFullRepresentationsEntriesPropertiesField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullRepresentationsEntriesPropertiesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullRepresentationsEntriesPropertiesField extends S.Opaque<
  FileFullRepresentationsEntriesPropertiesField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    dimensions: S.String.pipe(
      S.annotateKey({ description: "The width by height size of this representation in pixels." }),
      S.optional
    ),
    paged: S.String.pipe(
      S.annotateKey({ description: "Indicates if the representation is build up out of multiple pages." }),
      S.optional
    ),
    thumb: S.String.pipe(
      S.annotateKey({ description: "Indicates if the representation can be used as a thumbnail of the file." }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullRepresentationsEntriesPropertiesField", {
      description: "The Box API's FileFullRepresentationsEntriesPropertiesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullRepresentationsEntriesPropertiesField {
  /**
   * Encoded representation of {@link FileFullRepresentationsEntriesPropertiesField}.
   *
   * @see {@link FileFullRepresentationsEntriesPropertiesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dimensions?: string | undefined
    readonly paged?: string | undefined
    readonly thumb?: string | undefined
  }
}

/**
 * The Box API's FileFullRepresentationsEntriesStatusStateField values, as box-node-sdk declares them.
 *
 * @see {@link FileFullRepresentationsEntriesStatusStateField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileFullRepresentationsEntriesStatusStateField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["success", "viewable", "pending", "none"]),
  S.String
]).pipe(
  $I.annotate("FileFullRepresentationsEntriesStatusStateField", {
    description: "The Box API's FileFullRepresentationsEntriesStatusStateField values, as box-node-sdk declares them."
  })
)

export type FileFullRepresentationsEntriesStatusStateField = typeof FileFullRepresentationsEntriesStatusStateField.Type

export declare namespace FileFullRepresentationsEntriesStatusStateField {
  /**
   * Encoded representation of {@link FileFullRepresentationsEntriesStatusStateField}.
   *
   * @see {@link FileFullRepresentationsEntriesStatusStateField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "success" | "viewable" | "pending" | "none" | string
}

/**
 * The Box API's FileFullSharedLinkPermissionOptionsField values, as box-node-sdk declares them.
 *
 * @see {@link FileFullSharedLinkPermissionOptionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileFullSharedLinkPermissionOptionsField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["can_preview", "can_download", "can_edit"]),
  S.String
]).pipe(
  $I.annotate("FileFullSharedLinkPermissionOptionsField", {
    description: "The Box API's FileFullSharedLinkPermissionOptionsField values, as box-node-sdk declares them."
  })
)

export type FileFullSharedLinkPermissionOptionsField = typeof FileFullSharedLinkPermissionOptionsField.Type

export declare namespace FileFullSharedLinkPermissionOptionsField {
  /**
   * Encoded representation of {@link FileFullSharedLinkPermissionOptionsField}.
   *
   * @see {@link FileFullSharedLinkPermissionOptionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "can_preview" | "can_download" | "can_edit" | string
}

/**
 * The Box API's FileFullWatermarkInfoField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullWatermarkInfoField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullWatermarkInfoField extends S.Opaque<
  FileFullWatermarkInfoField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    isWatermarked: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if this item has a watermark applied." }),
      S.optional
    ),
    isWatermarkInherited: S.Boolean.pipe(
      S.annotateKey({
        description: "Specifies if the watermark is inherited from any parent folder in the hierarchy."
      }),
      S.optional
    ),
    isWatermarkedByAccessPolicy: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the watermark is enforced by an access policy." }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullWatermarkInfoField", {
      description: "The Box API's FileFullWatermarkInfoField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullWatermarkInfoField {
  /**
   * Encoded representation of {@link FileFullWatermarkInfoField}.
   *
   * @see {@link FileFullWatermarkInfoField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly isWatermarked?: boolean | undefined
    readonly isWatermarkInherited?: boolean | undefined
    readonly isWatermarkedByAccessPolicy?: boolean | undefined
  }
}

/**
 * The Box API's FileItemStatusField values, as box-node-sdk declares them.
 *
 * @see {@link FileItemStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileItemStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["active", "trashed", "deleted"]),
  S.String
]).pipe(
  $I.annotate("FileItemStatusField", {
    description: "The Box API's FileItemStatusField values, as box-node-sdk declares them."
  })
)

export type FileItemStatusField = typeof FileItemStatusField.Type

export declare namespace FileItemStatusField {
  /**
   * Encoded representation of {@link FileItemStatusField}.
   *
   * @see {@link FileItemStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "active" | "trashed" | "deleted" | string
}

/**
 * The Box API's FileSharedLinkAccessField values, as box-node-sdk declares them.
 *
 * @see {@link FileSharedLinkAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileSharedLinkAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("FileSharedLinkAccessField", {
    description: "The Box API's FileSharedLinkAccessField values, as box-node-sdk declares them."
  })
)

export type FileSharedLinkAccessField = typeof FileSharedLinkAccessField.Type

export declare namespace FileSharedLinkAccessField {
  /**
   * Encoded representation of {@link FileSharedLinkAccessField}.
   *
   * @see {@link FileSharedLinkAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's FileSharedLinkEffectiveAccessField values, as box-node-sdk declares them.
 *
 * @see {@link FileSharedLinkEffectiveAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileSharedLinkEffectiveAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("FileSharedLinkEffectiveAccessField", {
    description: "The Box API's FileSharedLinkEffectiveAccessField values, as box-node-sdk declares them."
  })
)

export type FileSharedLinkEffectiveAccessField = typeof FileSharedLinkEffectiveAccessField.Type

export declare namespace FileSharedLinkEffectiveAccessField {
  /**
   * Encoded representation of {@link FileSharedLinkEffectiveAccessField}.
   *
   * @see {@link FileSharedLinkEffectiveAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's FileSharedLinkEffectivePermissionField values, as box-node-sdk declares them.
 *
 * @see {@link FileSharedLinkEffectivePermissionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileSharedLinkEffectivePermissionField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["can_edit", "can_download", "can_preview", "no_access"]),
  S.String
]).pipe(
  $I.annotate("FileSharedLinkEffectivePermissionField", {
    description: "The Box API's FileSharedLinkEffectivePermissionField values, as box-node-sdk declares them."
  })
)

export type FileSharedLinkEffectivePermissionField = typeof FileSharedLinkEffectivePermissionField.Type

export declare namespace FileSharedLinkEffectivePermissionField {
  /**
   * Encoded representation of {@link FileSharedLinkEffectivePermissionField}.
   *
   * @see {@link FileSharedLinkEffectivePermissionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "can_edit" | "can_download" | "can_preview" | "no_access" | string
}

/**
 * The fields FileSharedLinkField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileSharedLinkFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileSharedLinkFieldFields extends S.Opaque<FileSharedLinkFieldFields, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(
      S.annotateKey({
        description:
          "The URL that can be used to access the item on Box. This URL will display the item in Box's preview UI where the file can be downloaded if allowed. This URL will continue to work even when a custom `vanity_url` has been set for this shared link."
      })
    ),
    downloadUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "A URL that can be used to download the file. This URL can be used in a browser to download the file. This URL includes the file extension so that the file will be saved with the right file type. This property will be `null` for folders."
      }),
      S.optional
    ),
    vanityUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          'The "Custom URL" that can also be used to preview the item on Box. Custom URLs can only be created or modified in the Box Web application.'
      }),
      S.optional
    ),
    vanityName: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "The custom name of a shared link, as used in the `vanity_url` field." }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileSharedLinkFieldFields", {
      description: "The fields FileSharedLinkField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileSharedLinkFieldFields {
  /**
   * Encoded representation of {@link FileSharedLinkFieldFields}.
   *
   * @see {@link FileSharedLinkFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly downloadUrl?: string | null | undefined
    readonly vanityUrl?: string | null | undefined
    readonly vanityName?: string | null | undefined
  }
}

/**
 * The fields FileSharedLinkField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileSharedLinkFieldFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileSharedLinkFieldFields3 extends S.Opaque<
  FileSharedLinkFieldFields3,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    downloadCount: S.Finite.pipe(S.annotateKey({ description: "The number of times this item has been downloaded." })),
    previewCount: S.Finite.pipe(S.annotateKey({ description: "The number of times this item has been previewed." }))
  }).pipe(
    $I.annotate("FileSharedLinkFieldFields3", {
      description: "The fields FileSharedLinkField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileSharedLinkFieldFields3 {
  /**
   * Encoded representation of {@link FileSharedLinkFieldFields3}.
   *
   * @see {@link FileSharedLinkFieldFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly downloadCount: number
    readonly previewCount: number
  }
}

/**
 * The fields FileSharedLinkPermissionsField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileSharedLinkPermissionsFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileSharedLinkPermissionsFieldFields extends S.Opaque<
  FileSharedLinkPermissionsFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canDownload: S.Boolean
  }).pipe(
    $I.annotate("FileSharedLinkPermissionsFieldFields", {
      description:
        "The fields FileSharedLinkPermissionsField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileSharedLinkPermissionsFieldFields {
  /**
   * Encoded representation of {@link FileSharedLinkPermissionsFieldFields}.
   *
   * @see {@link FileSharedLinkPermissionsFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly canDownload: boolean
  }
}

/**
 * The Box API's FileVersionBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link FileVersionBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FileVersionBaseTypeField = S.Literal("file_version").pipe(
  $I.annotate("FileVersionBaseTypeField", {
    description: "The Box API's FileVersionBaseTypeField values, as box-node-sdk declares them."
  })
)

export type FileVersionBaseTypeField = typeof FileVersionBaseTypeField.Type

export declare namespace FileVersionBaseTypeField {
  /**
   * Encoded representation of {@link FileVersionBaseTypeField}.
   *
   * @see {@link FileVersionBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "file_version"
}

/**
 * The Box API's FolderBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link FolderBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderBaseTypeField = S.Literal("folder").pipe(
  $I.annotate("FolderBaseTypeField", {
    description: "The Box API's FolderBaseTypeField values, as box-node-sdk declares them."
  })
)

export type FolderBaseTypeField = typeof FolderBaseTypeField.Type

export declare namespace FolderBaseTypeField {
  /**
   * Encoded representation of {@link FolderBaseTypeField}.
   *
   * @see {@link FolderBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "folder"
}

/**
 * The Box API's FolderFolderUploadEmailAccessField values, as box-node-sdk declares them.
 *
 * @see {@link FolderFolderUploadEmailAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderFolderUploadEmailAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("FolderFolderUploadEmailAccessField", {
    description: "The Box API's FolderFolderUploadEmailAccessField values, as box-node-sdk declares them."
  })
)

export type FolderFolderUploadEmailAccessField = typeof FolderFolderUploadEmailAccessField.Type

export declare namespace FolderFolderUploadEmailAccessField {
  /**
   * Encoded representation of {@link FolderFolderUploadEmailAccessField}.
   *
   * @see {@link FolderFolderUploadEmailAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "collaborators" | string
}

/**
 * The Box API's FolderItemStatusField values, as box-node-sdk declares them.
 *
 * @see {@link FolderItemStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderItemStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["active", "trashed", "deleted"]),
  S.String
]).pipe(
  $I.annotate("FolderItemStatusField", {
    description: "The Box API's FolderItemStatusField values, as box-node-sdk declares them."
  })
)

export type FolderItemStatusField = typeof FolderItemStatusField.Type

export declare namespace FolderItemStatusField {
  /**
   * Encoded representation of {@link FolderItemStatusField}.
   *
   * @see {@link FolderItemStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "active" | "trashed" | "deleted" | string
}

/**
 * The Box API's FolderSharedLinkAccessField values, as box-node-sdk declares them.
 *
 * @see {@link FolderSharedLinkAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderSharedLinkAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("FolderSharedLinkAccessField", {
    description: "The Box API's FolderSharedLinkAccessField values, as box-node-sdk declares them."
  })
)

export type FolderSharedLinkAccessField = typeof FolderSharedLinkAccessField.Type

export declare namespace FolderSharedLinkAccessField {
  /**
   * Encoded representation of {@link FolderSharedLinkAccessField}.
   *
   * @see {@link FolderSharedLinkAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's FolderSharedLinkEffectiveAccessField values, as box-node-sdk declares them.
 *
 * @see {@link FolderSharedLinkEffectiveAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderSharedLinkEffectiveAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("FolderSharedLinkEffectiveAccessField", {
    description: "The Box API's FolderSharedLinkEffectiveAccessField values, as box-node-sdk declares them."
  })
)

export type FolderSharedLinkEffectiveAccessField = typeof FolderSharedLinkEffectiveAccessField.Type

export declare namespace FolderSharedLinkEffectiveAccessField {
  /**
   * Encoded representation of {@link FolderSharedLinkEffectiveAccessField}.
   *
   * @see {@link FolderSharedLinkEffectiveAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's FolderSharedLinkEffectivePermissionField values, as box-node-sdk declares them.
 *
 * @see {@link FolderSharedLinkEffectivePermissionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderSharedLinkEffectivePermissionField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["can_edit", "can_download", "can_preview", "no_access"]),
  S.String
]).pipe(
  $I.annotate("FolderSharedLinkEffectivePermissionField", {
    description: "The Box API's FolderSharedLinkEffectivePermissionField values, as box-node-sdk declares them."
  })
)

export type FolderSharedLinkEffectivePermissionField = typeof FolderSharedLinkEffectivePermissionField.Type

export declare namespace FolderSharedLinkEffectivePermissionField {
  /**
   * Encoded representation of {@link FolderSharedLinkEffectivePermissionField}.
   *
   * @see {@link FolderSharedLinkEffectivePermissionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "can_edit" | "can_download" | "can_preview" | "no_access" | string
}

/**
 * The Box API's GenericSource values, as box-node-sdk declares them.
 *
 * @see {@link GenericSource.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GenericSource = S.Record(S.String, S.Unknown).pipe(
  $I.annotate("GenericSource", { description: "The Box API's GenericSource values, as box-node-sdk declares them." })
)

export type GenericSource = typeof GenericSource.Type

export declare namespace GenericSource {
  /**
   * Encoded representation of {@link GenericSource}.
   *
   * @see {@link GenericSource} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = { readonly [x: string]: unknown }
}

/**
 * The Box API's GetEventStreamQueryParamsStreamTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GetEventStreamQueryParamsStreamTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetEventStreamQueryParamsStreamTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["all", "changes", "sync", "admin_logs", "admin_logs_streaming"]),
  S.String
]).pipe(
  $I.annotate("GetEventStreamQueryParamsStreamTypeField", {
    description: "The Box API's GetEventStreamQueryParamsStreamTypeField values, as box-node-sdk declares them."
  })
)

export type GetEventStreamQueryParamsStreamTypeField = typeof GetEventStreamQueryParamsStreamTypeField.Type

export declare namespace GetEventStreamQueryParamsStreamTypeField {
  /**
   * Encoded representation of {@link GetEventStreamQueryParamsStreamTypeField}.
   *
   * @see {@link GetEventStreamQueryParamsStreamTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "all" | "changes" | "sync" | "admin_logs" | "admin_logs_streaming" | string
}

/**
 * The values a literal list of box-node-sdk's GetEventsQueryParamsEventTypeField takes, declared once.
 *
 * @see {@link GetEventsQueryParamsEventTypeFieldValues.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetEventsQueryParamsEventTypeFieldValues = LiteralKit([
  "ACCESS_GRANTED",
  "ACCESS_REVOKED",
  "ADD_DEVICE_ASSOCIATION",
  "ADD_LOGIN_ACTIVITY_DEVICE",
  "ADMIN_LOGIN",
  "ADVANCED_FOLDER_SETTINGS_UPDATE",
  "APPLICATION_CREATED",
  "APPLICATION_PUBLIC_KEY_ADDED",
  "APPLICATION_PUBLIC_KEY_DELETED",
  "CHANGE_ADMIN_ROLE",
  "CHANGE_FOLDER_PERMISSION",
  "COLLABORATION_ACCEPT",
  "COLLABORATION_EXPIRATION",
  "COLLABORATION_INVITE",
  "COLLABORATION_REMOVE",
  "COLLABORATION_ROLE_CHANGE",
  "COMMENT_CREATE",
  "COMMENT_DELETE",
  "COMMENT_EDIT",
  "CONTENT_WORKFLOW_ABNORMAL_DOWNLOAD_ACTIVITY",
  "CONTENT_WORKFLOW_AUTOMATION_ADD",
  "CONTENT_WORKFLOW_AUTOMATION_DELETE",
  "CONTENT_WORKFLOW_POLICY_ADD",
  "CONTENT_WORKFLOW_SHARING_POLICY_VIOLATION",
  "CONTENT_WORKFLOW_UPLOAD_POLICY_VIOLATION",
  "COPY",
  "DATA_RETENTION_CREATE_RETENTION",
  "DATA_RETENTION_REMOVE_RETENTION",
  "DELETE",
  "DELETE_USER",
  "DEVICE_TRUST_CHECK_FAILED",
  "DOWNLOAD",
  "EDIT",
  "EDIT_USER",
  "EMAIL_ALIAS_CONFIRM",
  "EMAIL_ALIAS_PRIMARY",
  "EMAIL_ALIAS_REMOVE",
  "EMAIL_UPLOAD_DISABLED",
  "EMAIL_UPLOAD_ENABLED",
  "ENTERPRISE_APP_AUTHORIZATION_UPDATE",
  "EXTERNAL_COLLAB_SECURITY_SETTINGS",
  "FAILED_LOGIN",
  "FAVORITE",
  "FILE_MARKED_MALICIOUS",
  "FILE_REQUEST_CREATE",
  "FILE_REQUEST_DELETE",
  "FILE_REQUEST_UPDATE",
  "FILE_VERSION_RESTORE",
  "FILE_WATERMARKED_DOWNLOAD",
  "GROUP_ADD_ITEM",
  "GROUP_ADD_USER",
  "GROUP_CREATION",
  "GROUP_DELETION",
  "GROUP_EDITED",
  "GROUP_REMOVE_ITEM",
  "GROUP_REMOVE_USER",
  "ILLEGAL_ITEM_OWNERSHIP_TRANSFER_BY_USER",
  "ITEM_EMAIL_SEND",
  "ITEM_MODIFY",
  "ITEM_OPEN",
  "ITEM_SHARED_UPDATE",
  "ITEM_SYNC",
  "ITEM_UNSYNC",
  "LEGAL_HOLD_ASSIGNMENT_CREATE",
  "LEGAL_HOLD_ASSIGNMENT_DELETE",
  "LEGAL_HOLD_POLICY_CREATE",
  "LEGAL_HOLD_POLICY_DELETE",
  "LEGAL_HOLD_POLICY_UPDATE",
  "LOCK",
  "LOGIN",
  "METADATA_CASCADE_POLICY_APPLY",
  "METADATA_CASCADE_POLICY_CREATE",
  "METADATA_INSTANCE_COPY",
  "METADATA_INSTANCE_CREATE",
  "METADATA_INSTANCE_DELETE",
  "METADATA_INSTANCE_UPDATE",
  "METADATA_TEMPLATE_CREATE",
  "METADATA_TEMPLATE_DELETE",
  "METADATA_TEMPLATE_UPDATE",
  "MOVE",
  "NEW_USER",
  "OAUTH2_ACCESS_TOKEN_REVOKE",
  "OAUTH2_REFRESH_TOKEN_REVOKE",
  "PREVIEW",
  "REMOVE_DEVICE_ASSOCIATION",
  "REMOVE_LOGIN_ACTIVITY_DEVICE",
  "RENAME",
  "RETENTION_POLICY_ASSIGNMENT_ADD",
  "SHARE",
  "SHARED_LINK_ONE_TIME_PASSCODE_ACCESS",
  "SHARED_LINK_ONE_TIME_PASSCODE_CHALLENGE",
  "SHARED_LINK_SEND",
  "SHARE_EXPIRATION",
  "SHIELD_ALERT",
  "SHIELD_DOWNLOAD_BLOCKED",
  "SHIELD_EXTERNAL_COLLAB_ACCESS_BLOCKED",
  "SHIELD_EXTERNAL_COLLAB_ACCESS_BLOCKED_MISSING_JUSTIFICATION",
  "SHIELD_EXTERNAL_COLLAB_ACCESS_JUSTIFIED",
  "SHIELD_EXTERNAL_COLLAB_INVITE_BLOCKED",
  "SHIELD_EXTERNAL_COLLAB_INVITE_BLOCKED_MISSING_JUSTIFICATION",
  "SHIELD_EXTERNAL_COLLAB_INVITE_JUSTIFIED",
  "SHIELD_JUSTIFICATION_APPROVAL",
  "SHIELD_PREVIEW_BLOCKED",
  "SHIELD_SHARED_LINK_ACCESS_BLOCKED",
  "SHIELD_SHARED_LINK_STATUS_RESTRICTED_ON_CREATE",
  "SHIELD_SHARED_LINK_STATUS_RESTRICTED_ON_UPDATE",
  "SIGN_DOCUMENT_ASSIGNED",
  "SIGN_DOCUMENT_CANCELLED",
  "SIGN_DOCUMENT_COMPLETED",
  "SIGN_DOCUMENT_CONVERTED",
  "SIGN_DOCUMENT_CREATED",
  "SIGN_DOCUMENT_DECLINED",
  "SIGN_DOCUMENT_EXPIRED",
  "SIGN_DOCUMENT_SIGNED",
  "SIGN_DOCUMENT_VIEWED_BY_SIGNED",
  "SIGNER_DOWNLOADED",
  "SIGNER_FORWARDED",
  "STORAGE_EXPIRATION",
  "TASK_ASSIGNMENT_CREATE",
  "TASK_ASSIGNMENT_DELETE",
  "TASK_ASSIGNMENT_UPDATE",
  "TASK_CREATE",
  "TASK_UPDATE",
  "TERMS_OF_SERVICE_ACCEPT",
  "TERMS_OF_SERVICE_REJECT",
  "UNDELETE",
  "UNFAVORITE",
  "UNLOCK",
  "UNSHARE",
  "UPDATE_COLLABORATION_EXPIRATION",
  "UPDATE_SHARE_EXPIRATION",
  "UPLOAD",
  "USER_AUTHENTICATE_OAUTH2_ACCESS_TOKEN_CREATE",
  "WATERMARK_LABEL_CREATE",
  "WATERMARK_LABEL_DELETE",
  "WORKFLOW_AUTOMATION_CREATE",
  "WORKFLOW_AUTOMATION_DELETE",
  "WORKFLOW_AUTOMATION_UPDATE"
]).pipe(
  $I.annotate("GetEventsQueryParamsEventTypeFieldValues", {
    description: "The values a literal list of box-node-sdk's GetEventsQueryParamsEventTypeField takes, declared once."
  })
)

export type GetEventsQueryParamsEventTypeFieldValues = typeof GetEventsQueryParamsEventTypeFieldValues.Type

export declare namespace GetEventsQueryParamsEventTypeFieldValues {
  /**
   * Encoded representation of {@link GetEventsQueryParamsEventTypeFieldValues}.
   *
   * @see {@link GetEventsQueryParamsEventTypeFieldValues} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof GetEventsQueryParamsEventTypeFieldValues.literals)[number]
}

/**
 * The Box API's GetFileThumbnailByIdExtension values, as box-node-sdk declares them.
 *
 * @see {@link GetFileThumbnailByIdExtension.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetFileThumbnailByIdExtension = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["png", "jpg"]),
  S.String
]).pipe(
  $I.annotate("GetFileThumbnailByIdExtension", {
    description: "The Box API's GetFileThumbnailByIdExtension values, as box-node-sdk declares them."
  })
)

export type GetFileThumbnailByIdExtension = typeof GetFileThumbnailByIdExtension.Type

export declare namespace GetFileThumbnailByIdExtension {
  /**
   * Encoded representation of {@link GetFileThumbnailByIdExtension}.
   *
   * @see {@link GetFileThumbnailByIdExtension} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "png" | "jpg" | string
}

/**
 * The Box API's GetFileThumbnailByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFileThumbnailByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileThumbnailByIdQueryParams extends S.Opaque<
  GetFileThumbnailByIdQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    minHeight: S.Finite.pipe(S.annotateKey({ description: "The minimum height of the thumbnail." }), S.optional),
    minWidth: S.Finite.pipe(S.annotateKey({ description: "The minimum width of the thumbnail." }), S.optional),
    maxHeight: S.Finite.pipe(S.annotateKey({ description: "The maximum height of the thumbnail." }), S.optional),
    maxWidth: S.Finite.pipe(S.annotateKey({ description: "The maximum width of the thumbnail." }), S.optional)
  }).pipe(
    $I.annotate("GetFileThumbnailByIdQueryParams", {
      description: "The Box API's GetFileThumbnailByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileThumbnailByIdQueryParams {
  /**
   * Encoded representation of {@link GetFileThumbnailByIdQueryParams}.
   *
   * @see {@link GetFileThumbnailByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly minHeight?: number | undefined
    readonly minWidth?: number | undefined
    readonly maxHeight?: number | undefined
    readonly maxWidth?: number | undefined
  }
}

/**
 * The Box API's GroupBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GroupBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GroupBaseTypeField = S.Literal("group").pipe(
  $I.annotate("GroupBaseTypeField", {
    description: "The Box API's GroupBaseTypeField values, as box-node-sdk declares them."
  })
)

export type GroupBaseTypeField = typeof GroupBaseTypeField.Type

export declare namespace GroupBaseTypeField {
  /**
   * Encoded representation of {@link GroupBaseTypeField}.
   *
   * @see {@link GroupBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "group"
}

/**
 * The Box API's GroupMiniGroupTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GroupMiniGroupTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GroupMiniGroupTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["managed_group", "all_users_group"]),
  S.String
]).pipe(
  $I.annotate("GroupMiniGroupTypeField", {
    description: "The Box API's GroupMiniGroupTypeField values, as box-node-sdk declares them."
  })
)

export type GroupMiniGroupTypeField = typeof GroupMiniGroupTypeField.Type

export declare namespace GroupMiniGroupTypeField {
  /**
   * Encoded representation of {@link GroupMiniGroupTypeField}.
   *
   * @see {@link GroupMiniGroupTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "managed_group" | "all_users_group" | string
}

/**
 * The Box API's ItemsOrderDirectionField values, as box-node-sdk declares them.
 *
 * @see {@link ItemsOrderDirectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const ItemsOrderDirectionField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["ASC", "DESC"]),
  S.String
]).pipe(
  $I.annotate("ItemsOrderDirectionField", {
    description: "The Box API's ItemsOrderDirectionField values, as box-node-sdk declares them."
  })
)

export type ItemsOrderDirectionField = typeof ItemsOrderDirectionField.Type

export declare namespace ItemsOrderDirectionField {
  /**
   * Encoded representation of {@link ItemsOrderDirectionField}.
   *
   * @see {@link ItemsOrderDirectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ASC" | "DESC" | string
}

/**
 * The fields ItemsOrderField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link ItemsOrderFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ItemsOrderFieldFields extends S.Opaque<ItemsOrderFieldFields, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.pipe(S.annotateKey({ description: "The field to order by." }), S.optional)
  }).pipe(
    $I.annotate("ItemsOrderFieldFields", {
      description: "The fields ItemsOrderField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace ItemsOrderFieldFields {
  /**
   * Encoded representation of {@link ItemsOrderFieldFields}.
   *
   * @see {@link ItemsOrderFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly by?: string | undefined
  }
}

/**
 * The Box API's PreflightFileUploadCheckRequestBodyParentField record, as box-node-sdk declares it.
 *
 * @see {@link PreflightFileUploadCheckRequestBodyParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PreflightFileUploadCheckRequestBodyParentField extends S.Opaque<
  PreflightFileUploadCheckRequestBodyParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The ID of parent item." }), S.optional)
  }).pipe(
    $I.annotate("PreflightFileUploadCheckRequestBodyParentField", {
      description: "The Box API's PreflightFileUploadCheckRequestBodyParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace PreflightFileUploadCheckRequestBodyParentField {
  /**
   * Encoded representation of {@link PreflightFileUploadCheckRequestBodyParentField}.
   *
   * @see {@link PreflightFileUploadCheckRequestBodyParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id?: string | undefined
  }
}

/**
 * The values a literal list of box-node-sdk's ResourceScopeScopeField takes, declared once.
 *
 * @see {@link ResourceScopeScopeFieldValues.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const ResourceScopeScopeFieldValues = LiteralKit([
  "annotation_edit",
  "annotation_view_all",
  "annotation_view_self",
  "base_explorer",
  "base_picker",
  "base_preview",
  "base_upload",
  "item_delete",
  "item_download",
  "item_preview",
  "item_rename",
  "item_share",
  "item_upload",
  "item_read"
]).pipe(
  $I.annotate("ResourceScopeScopeFieldValues", {
    description: "The values a literal list of box-node-sdk's ResourceScopeScopeField takes, declared once."
  })
)

export type ResourceScopeScopeFieldValues = typeof ResourceScopeScopeFieldValues.Type

export declare namespace ResourceScopeScopeFieldValues {
  /**
   * Encoded representation of {@link ResourceScopeScopeFieldValues}.
   *
   * @see {@link ResourceScopeScopeFieldValues} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof ResourceScopeScopeFieldValues.literals)[number]
}

/**
 * The fields SharedLinkOtpAllowlistEntry writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SharedLinkOtpAllowlistEntryFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SharedLinkOtpAllowlistEntryFields extends S.Opaque<
  SharedLinkOtpAllowlistEntryFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    value: S.String.pipe(
      S.annotateKey({
        description:
          "The value of the allowlist entry. * For `email` entries, the full email address (must contain `@`). * For `domain` entries, the bare domain (e.g. `example.com`)."
      })
    )
  }).pipe(
    $I.annotate("SharedLinkOtpAllowlistEntryFields", {
      description:
        "The fields SharedLinkOtpAllowlistEntry writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SharedLinkOtpAllowlistEntryFields {
  /**
   * Encoded representation of {@link SharedLinkOtpAllowlistEntryFields}.
   *
   * @see {@link SharedLinkOtpAllowlistEntryFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly value: string
  }
}

/**
 * The Box API's SharedLinkOtpAllowlistEntryTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SharedLinkOtpAllowlistEntryTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SharedLinkOtpAllowlistEntryTypeField = LiteralKit(["email", "domain"]).pipe(
  $I.annotate("SharedLinkOtpAllowlistEntryTypeField", {
    description: "The Box API's SharedLinkOtpAllowlistEntryTypeField values, as box-node-sdk declares them."
  })
)

export type SharedLinkOtpAllowlistEntryTypeField = typeof SharedLinkOtpAllowlistEntryTypeField.Type

export declare namespace SharedLinkOtpAllowlistEntryTypeField {
  /**
   * Encoded representation of {@link SharedLinkOtpAllowlistEntryTypeField}.
   *
   * @see {@link SharedLinkOtpAllowlistEntryTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof SharedLinkOtpAllowlistEntryTypeField.literals)[number]
}

/**
 * The Box API's UpdateUserByIdRequestBodyNotificationEmailField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateUserByIdRequestBodyNotificationEmailField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateUserByIdRequestBodyNotificationEmailField extends S.Opaque<
  UpdateUserByIdRequestBodyNotificationEmailField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    email: S.RedactedFromValue(S.String).pipe(
      S.annotateKey({ description: "The email address to send the notifications to." }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateUserByIdRequestBodyNotificationEmailField", {
      description: "The Box API's UpdateUserByIdRequestBodyNotificationEmailField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateUserByIdRequestBodyNotificationEmailField {
  /**
   * Encoded representation of {@link UpdateUserByIdRequestBodyNotificationEmailField}.
   *
   * @see {@link UpdateUserByIdRequestBodyNotificationEmailField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly email?: string | undefined
  }
}

/**
 * The fields UpdateWebhookByIdRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UpdateWebhookByIdRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateWebhookByIdRequestBodyFields extends S.Opaque<
  UpdateWebhookByIdRequestBodyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    address: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("UpdateWebhookByIdRequestBodyFields", {
      description:
        "The fields UpdateWebhookByIdRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UpdateWebhookByIdRequestBodyFields {
  /**
   * Encoded representation of {@link UpdateWebhookByIdRequestBodyFields}.
   *
   * @see {@link UpdateWebhookByIdRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly address?: string | undefined
  }
}

/**
 * The fields UploadPartPlan writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UploadPartPlanFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadPartPlanFields extends S.Opaque<UploadPartPlanFields, { readonly brand: unique symbol }>()(
  S.Struct({
    size: S.Finite
  }).pipe(
    $I.annotate("UploadPartPlanFields", {
      description: "The fields UploadPartPlan writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UploadPartPlanFields {
  /**
   * Encoded representation of {@link UploadPartPlanFields}.
   *
   * @see {@link UploadPartPlanFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly size: number
  }
}

/**
 * The Box API's UserAvatarPicUrlsField record, as box-node-sdk declares it.
 *
 * @see {@link UserAvatarPicUrlsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserAvatarPicUrlsField extends S.Opaque<UserAvatarPicUrlsField, { readonly brand: unique symbol }>()(
  S.Struct({
    small: S.String.pipe(S.annotateKey({ description: "The location of a small-sized avatar." }), S.optional),
    large: S.String.pipe(S.annotateKey({ description: "The location of a large-sized avatar." }), S.optional),
    preview: S.String.pipe(S.annotateKey({ description: "The location of the avatar preview." }), S.optional)
  }).pipe(
    $I.annotate("UserAvatarPicUrlsField", {
      description: "The Box API's UserAvatarPicUrlsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UserAvatarPicUrlsField {
  /**
   * Encoded representation of {@link UserAvatarPicUrlsField}.
   *
   * @see {@link UserAvatarPicUrlsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly small?: string | undefined
    readonly large?: string | undefined
    readonly preview?: string | undefined
  }
}

/**
 * The Box API's UserBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link UserBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UserBaseTypeField = S.Literal("user").pipe(
  $I.annotate("UserBaseTypeField", {
    description: "The Box API's UserBaseTypeField values, as box-node-sdk declares them."
  })
)

export type UserBaseTypeField = typeof UserBaseTypeField.Type

export declare namespace UserBaseTypeField {
  /**
   * Encoded representation of {@link UserBaseTypeField}.
   *
   * @see {@link UserBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "user"
}

/**
 * The Box API's UserStatusField values, as box-node-sdk declares them.
 *
 * @see {@link UserStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UserStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["active", "inactive", "cannot_delete_edit", "cannot_delete_edit_upload"]),
  S.String
]).pipe(
  $I.annotate("UserStatusField", {
    description: "The Box API's UserStatusField values, as box-node-sdk declares them."
  })
)

export type UserStatusField = typeof UserStatusField.Type

export declare namespace UserStatusField {
  /**
   * Encoded representation of {@link UserStatusField}.
   *
   * @see {@link UserStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "active" | "inactive" | "cannot_delete_edit" | "cannot_delete_edit_upload" | string
}

/**
 * The Box API's WebLinkAllowedSharedLinkAccessLevelsField values, as box-node-sdk declares them.
 *
 * @see {@link WebLinkAllowedSharedLinkAccessLevelsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebLinkAllowedSharedLinkAccessLevelsField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("WebLinkAllowedSharedLinkAccessLevelsField", {
    description: "The Box API's WebLinkAllowedSharedLinkAccessLevelsField values, as box-node-sdk declares them."
  })
)

export type WebLinkAllowedSharedLinkAccessLevelsField = typeof WebLinkAllowedSharedLinkAccessLevelsField.Type

export declare namespace WebLinkAllowedSharedLinkAccessLevelsField {
  /**
   * Encoded representation of {@link WebLinkAllowedSharedLinkAccessLevelsField}.
   *
   * @see {@link WebLinkAllowedSharedLinkAccessLevelsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's WebLinkBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link WebLinkBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebLinkBaseTypeField = S.Literal("web_link").pipe(
  $I.annotate("WebLinkBaseTypeField", {
    description: "The Box API's WebLinkBaseTypeField values, as box-node-sdk declares them."
  })
)

export type WebLinkBaseTypeField = typeof WebLinkBaseTypeField.Type

export declare namespace WebLinkBaseTypeField {
  /**
   * Encoded representation of {@link WebLinkBaseTypeField}.
   *
   * @see {@link WebLinkBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "web_link"
}

/**
 * The Box API's WebLinkItemStatusField values, as box-node-sdk declares them.
 *
 * @see {@link WebLinkItemStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebLinkItemStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["active", "trashed", "deleted"]),
  S.String
]).pipe(
  $I.annotate("WebLinkItemStatusField", {
    description: "The Box API's WebLinkItemStatusField values, as box-node-sdk declares them."
  })
)

export type WebLinkItemStatusField = typeof WebLinkItemStatusField.Type

export declare namespace WebLinkItemStatusField {
  /**
   * Encoded representation of {@link WebLinkItemStatusField}.
   *
   * @see {@link WebLinkItemStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "active" | "trashed" | "deleted" | string
}

/**
 * The Box API's WebLinkSharedLinkAccessField values, as box-node-sdk declares them.
 *
 * @see {@link WebLinkSharedLinkAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebLinkSharedLinkAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("WebLinkSharedLinkAccessField", {
    description: "The Box API's WebLinkSharedLinkAccessField values, as box-node-sdk declares them."
  })
)

export type WebLinkSharedLinkAccessField = typeof WebLinkSharedLinkAccessField.Type

export declare namespace WebLinkSharedLinkAccessField {
  /**
   * Encoded representation of {@link WebLinkSharedLinkAccessField}.
   *
   * @see {@link WebLinkSharedLinkAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's WebLinkSharedLinkEffectiveAccessField values, as box-node-sdk declares them.
 *
 * @see {@link WebLinkSharedLinkEffectiveAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebLinkSharedLinkEffectiveAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("WebLinkSharedLinkEffectiveAccessField", {
    description: "The Box API's WebLinkSharedLinkEffectiveAccessField values, as box-node-sdk declares them."
  })
)

export type WebLinkSharedLinkEffectiveAccessField = typeof WebLinkSharedLinkEffectiveAccessField.Type

export declare namespace WebLinkSharedLinkEffectiveAccessField {
  /**
   * Encoded representation of {@link WebLinkSharedLinkEffectiveAccessField}.
   *
   * @see {@link WebLinkSharedLinkEffectiveAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's WebLinkSharedLinkEffectivePermissionField values, as box-node-sdk declares them.
 *
 * @see {@link WebLinkSharedLinkEffectivePermissionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebLinkSharedLinkEffectivePermissionField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["can_edit", "can_download", "can_preview", "no_access"]),
  S.String
]).pipe(
  $I.annotate("WebLinkSharedLinkEffectivePermissionField", {
    description: "The Box API's WebLinkSharedLinkEffectivePermissionField values, as box-node-sdk declares them."
  })
)

export type WebLinkSharedLinkEffectivePermissionField = typeof WebLinkSharedLinkEffectivePermissionField.Type

export declare namespace WebLinkSharedLinkEffectivePermissionField {
  /**
   * Encoded representation of {@link WebLinkSharedLinkEffectivePermissionField}.
   *
   * @see {@link WebLinkSharedLinkEffectivePermissionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "can_edit" | "can_download" | "can_preview" | "no_access" | string
}

/**
 * The Box API's ZipDownloadRequestItemsTypeField values, as box-node-sdk declares them.
 *
 * @see {@link ZipDownloadRequestItemsTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const ZipDownloadRequestItemsTypeField = LiteralKit(["file", "folder"]).pipe(
  $I.annotate("ZipDownloadRequestItemsTypeField", {
    description: "The Box API's ZipDownloadRequestItemsTypeField values, as box-node-sdk declares them."
  })
)

export type ZipDownloadRequestItemsTypeField = typeof ZipDownloadRequestItemsTypeField.Type

export declare namespace ZipDownloadRequestItemsTypeField {
  /**
   * Encoded representation of {@link ZipDownloadRequestItemsTypeField}.
   *
   * @see {@link ZipDownloadRequestItemsTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof ZipDownloadRequestItemsTypeField.literals)[number]
}

/**
 * The fields Collaboration writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationFields2 extends S.Opaque<CollaborationFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    expiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationFields2", {
      description: "The fields Collaboration writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationFields2 {
  /**
   * Encoded representation of {@link CollaborationFields2}.
   *
   * @see {@link CollaborationFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly expiresAt?: BoxSdkDateTime.Encoded | null | undefined
  }
}

/**
 * The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsOffsetPaginatedFields4.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsOffsetPaginatedFields4 extends S.Opaque<
  CollaborationsOffsetPaginatedFields4,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CollaborationsOffsetPaginatedFields2.fields,
    totalCount: S.Finite.pipe(
      S.annotateKey({
        description:
          "One greater than the offset of the last entry in the entire collection. The total number of entries in the collection may be less than `total_count`. This field is only returned for calls that use offset-based pagination. For marker-based paginated APIs, this field will be omitted."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationsOffsetPaginatedFields4", {
      description:
        "The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsOffsetPaginatedFields4 {
  /**
   * Encoded representation of {@link CollaborationsOffsetPaginatedFields4}.
   *
   * @see {@link CollaborationsOffsetPaginatedFields4} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsOffsetPaginatedFields2.Encoded {}
}

/**
 * The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsOffsetPaginatedFields5.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsOffsetPaginatedFields5 extends S.Opaque<
  CollaborationsOffsetPaginatedFields5,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CollaborationsOffsetPaginatedFields.fields,
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "The 0-based offset of the first entry in this set. This will be the same as the `offset` query parameter. This field is only returned for calls that use offset-based pagination. For marker-based paginated APIs, this field will be omitted."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationsOffsetPaginatedFields5", {
      description:
        "The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsOffsetPaginatedFields5 {
  /**
   * Encoded representation of {@link CollaborationsOffsetPaginatedFields5}.
   *
   * @see {@link CollaborationsOffsetPaginatedFields5} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsOffsetPaginatedFields.Encoded {}
}

/**
 * The Box API's Collection record, as box-node-sdk declares it.
 *
 * @see {@link Collection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Collection extends S.Opaque<Collection, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this collection." }), S.optional),
    type: S.suspend(
      (): S.ConstraintCodec<CollectionTypeField, CollectionTypeField.Encoded> => CollectionTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `collection`." }), S.optional),
    name: S.suspend(
      (): S.ConstraintCodec<CollectionNameField, CollectionNameField.Encoded> => CollectionNameField
    ).pipe(S.annotateKey({ description: "The name of the collection." }), S.optional),
    collectionType: S.suspend(
      (): S.ConstraintCodec<CollectionCollectionTypeField, CollectionCollectionTypeField.Encoded> =>
        CollectionCollectionTypeField
    ).pipe(
      S.annotateKey({
        description:
          "The type of the collection. This is used to determine the proper visual treatment for collections."
      }),
      S.optional
    )
  }).pipe($I.annotate("Collection", { description: "The Box API's Collection record, as box-node-sdk declares it." }))
) {}

export declare namespace Collection {
  /**
   * Encoded representation of {@link Collection}.
   *
   * @see {@link Collection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type?: CollectionTypeField.Encoded | undefined
    readonly name?: CollectionNameField.Encoded | undefined
    readonly collectionType?: CollectionCollectionTypeField.Encoded | undefined
  }
}

/**
 * The Box API's CreateUserAvatarHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateUserAvatarHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserAvatarHeaders extends S.Opaque<CreateUserAvatarHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateUserAvatarHeaders", {
      description: "The Box API's CreateUserAvatarHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateUserAvatarHeaders {
  /**
   * Encoded representation of {@link CreateUserAvatarHeaders}.
   *
   * @see {@link CreateUserAvatarHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateUserRequestBodyFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserRequestBodyFields2 extends S.Opaque<
  CreateUserRequestBodyFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    jobTitle: S.String.pipe(S.optional),
    phone: S.String.pipe(S.optional),
    ...UpdateWebhookByIdRequestBodyFields.fields
  }).pipe(
    $I.annotate("CreateUserRequestBodyFields2", {
      description: "The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateUserRequestBodyFields2 {
  /**
   * Encoded representation of {@link CreateUserRequestBodyFields2}.
   *
   * @see {@link CreateUserRequestBodyFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateWebhookByIdRequestBodyFields.Encoded {
    readonly jobTitle?: string | undefined
    readonly phone?: string | undefined
  }
}

/**
 * The Box API's DownloadFileHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DownloadFileHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadFileHeaders extends S.Opaque<DownloadFileHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    range: S.String.pipe(
      S.annotateKey({
        description:
          "The byte range of the content to download. The format `bytes={start_byte}-{end_byte}` can be used to specify what section of the file to download."
      }),
      S.optional
    ),
    ...DownloadFileHeadersFields.fields,
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DownloadFileHeaders", {
      description: "The Box API's DownloadFileHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DownloadFileHeaders {
  /**
   * Encoded representation of {@link DownloadFileHeaders}.
   *
   * @see {@link DownloadFileHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends DownloadFileHeadersFields.Encoded, CancelSignRequestHeaders.Encoded {
    readonly range?: string | undefined
  }
}

/**
 * The Box API's DownloadFileQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link DownloadFileQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadFileQueryParams extends S.Opaque<DownloadFileQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyFields.fields,
    version: S.String.pipe(S.annotateKey({ description: "The file version to download." }), S.optional),
    ...DownloadFileQueryParamsFields.fields,
    accessToken: S.RedactedFromValue(S.String).pipe(
      S.annotateKey({
        description:
          "An optional access token that can be used to pre-authenticate this request, which means that a download link can be shared with a browser or a third party service without them needing to know how to handle the authentication. When using this parameter, please make sure that the access token is sufficiently scoped down to only allow read access to that file and no other files or folders."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("DownloadFileQueryParams", {
      description: "The Box API's DownloadFileQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DownloadFileQueryParams {
  /**
   * Encoded representation of {@link DownloadFileQueryParams}.
   *
   * @see {@link DownloadFileQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyFields.Encoded, DownloadFileQueryParamsFields.Encoded {}
}

/**
 * The Box API's DownloadZipHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DownloadZipHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadZipHeaders extends S.Opaque<DownloadZipHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DownloadZipHeaders", {
      description: "The Box API's DownloadZipHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DownloadZipHeaders {
  /**
   * Encoded representation of {@link DownloadZipHeaders}.
   *
   * @see {@link DownloadZipHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's EventEventTypeField values, as box-node-sdk declares them.
 *
 * @see {@link EventEventTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const EventEventTypeField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<EventEventTypeFieldValues, EventEventTypeFieldValues.Encoded> => EventEventTypeFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("EventEventTypeField", {
    description: "The Box API's EventEventTypeField values, as box-node-sdk declares them."
  })
)

export type EventEventTypeField = typeof EventEventTypeField.Type

export declare namespace EventEventTypeField {
  /**
   * Encoded representation of {@link EventEventTypeField}.
   *
   * @see {@link EventEventTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = EventEventTypeFieldValues.Encoded | string
}

/**
 * The fields Event writes as other Box models do, declared once and spread into each.
 *
 * @see {@link EventFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventFields2 extends S.Opaque<EventFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.optional
    )
  }).pipe(
    $I.annotate("EventFields2", {
      description: "The fields Event writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace EventFields2 {
  /**
   * Encoded representation of {@link EventFields2}.
   *
   * @see {@link EventFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly createdAt?: BoxSdkDateTime.Encoded | undefined
  }
}

/**
 * The Box API's FileBase record, as box-node-sdk declares it.
 *
 * @see {@link FileBase.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileBase extends S.Opaque<FileBase, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(
      S.annotateKey({
        description:
          "The unique identifier that represent a file. The ID for any file can be determined by visiting a file in the web application and copying the ID from the URL. For example, for the URL `https://*.app.box.com/files/123` the `file_id` is `123`."
      })
    ),
    ...FileBaseFields.fields,
    etag: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The HTTP `etag` of this file. This can be used within some API endpoints in the `If-Match` and `If-None-Match` headers to only perform changes on the file if (no) changes have happened."
      }),
      S.optional
    ),
    type: S.suspend((): S.ConstraintCodec<FileBaseTypeField, FileBaseTypeField.Encoded> => FileBaseTypeField).pipe(
      S.annotateKey({ description: "The value will always be `file`." })
    )
  }).pipe($I.annotate("FileBase", { description: "The Box API's FileBase record, as box-node-sdk declares it." }))
) {}

export declare namespace FileBase {
  /**
   * Encoded representation of {@link FileBase}.
   *
   * @see {@link FileBase} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded, FileBaseFields.Encoded {
    readonly type: FileBaseTypeField.Encoded
  }
}

/**
 * The fields File writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFields extends S.Opaque<FileFields, { readonly brand: unique symbol }>()(
  S.Struct({
    sequenceId: S.String.pipe(S.optional),
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("FileFields", {
      description: "The fields File writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFields {
  /**
   * Encoded representation of {@link FileFields}.
   *
   * @see {@link FileFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventSourceClassificationField.Encoded {
    readonly sequenceId?: string | undefined
  }
}

/**
 * The Box API's FileFullClassificationField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullClassificationField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullClassificationField extends S.Opaque<
  FileFullClassificationField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.annotateKey({ description: "The name of the classification." }), S.optional),
    definition: S.String.pipe(
      S.annotateKey({ description: "An explanation of the meaning of this classification." }),
      S.optional
    ),
    color: S.String.pipe(
      S.annotateKey({
        description:
          "The color that is used to display the classification label in a user-interface. Colors are defined by the admin or co-admin who created the classification in the Box web app."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullClassificationField", {
      description: "The Box API's FileFullClassificationField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullClassificationField {
  /**
   * Encoded representation of {@link FileFullClassificationField}.
   *
   * @see {@link FileFullClassificationField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventSourceClassificationField.Encoded {
    readonly definition?: string | undefined
    readonly color?: string | undefined
  }
}

/**
 * The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFullPermissionsFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullPermissionsFieldFields extends S.Opaque<
  FileFullPermissionsFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canDelete: S.Boolean.pipe(S.annotateKey({ description: "Specifies if the current user can delete this item." })),
    ...FileSharedLinkPermissionsFieldFields.fields,
    canDownload: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the current user can download this item." })
    ),
    canInviteCollaborator: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Specifies if the current user can invite new users to collaborate on this item, and if the user can update the role of a user already collaborated on this item."
      })
    ),
    canRename: S.Boolean.pipe(S.annotateKey({ description: "Specifies if the user can rename this item." })),
    canSetShareAccess: S.Boolean.pipe(
      S.annotateKey({
        description: "Specifies if the user can change the access level of an existing shared link on this item."
      })
    ),
    canShare: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user can create a shared link for this item." })
    )
  }).pipe(
    $I.annotate("FileFullPermissionsFieldFields", {
      description:
        "The fields FileFullPermissionsField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFullPermissionsFieldFields {
  /**
   * Encoded representation of {@link FileFullPermissionsFieldFields}.
   *
   * @see {@link FileFullPermissionsFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileSharedLinkPermissionsFieldFields.Encoded {
    readonly canDelete: boolean
    readonly canInviteCollaborator: boolean
    readonly canRename: boolean
    readonly canSetShareAccess: boolean
    readonly canShare: boolean
  }
}

/**
 * The Box API's FileFullRepresentationsEntriesStatusField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullRepresentationsEntriesStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullRepresentationsEntriesStatusField extends S.Opaque<
  FileFullRepresentationsEntriesStatusField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    state: S.suspend(
      (): S.ConstraintCodec<
        FileFullRepresentationsEntriesStatusStateField,
        FileFullRepresentationsEntriesStatusStateField.Encoded
      > => FileFullRepresentationsEntriesStatusStateField
    ).pipe(
      S.annotateKey({
        description:
          "The status of the representation. * `success` defines the representation as ready to be viewed. * `viewable` defines a video to be ready for viewing. * `pending` defines the representation as to be generated. Retry this endpoint to re-check the status. * `none` defines that the representation will be created when requested. Request the URL defined in the `info` object to trigger this generation."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullRepresentationsEntriesStatusField", {
      description: "The Box API's FileFullRepresentationsEntriesStatusField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullRepresentationsEntriesStatusField {
  /**
   * Encoded representation of {@link FileFullRepresentationsEntriesStatusField}.
   *
   * @see {@link FileFullRepresentationsEntriesStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly state?: FileFullRepresentationsEntriesStatusStateField.Encoded | undefined
  }
}

/**
 * The fields FileSharedLinkField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileSharedLinkFieldFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileSharedLinkFieldFields2 extends S.Opaque<
  FileSharedLinkFieldFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    unsharedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The date and time when this link will be unshared. This field can only be set by users with paid accounts."
      }),
      S.optional
    ),
    isPasswordEnabled: S.Boolean.pipe(
      S.annotateKey({ description: "Defines if the shared link requires a password to access the item." })
    )
  }).pipe(
    $I.annotate("FileSharedLinkFieldFields2", {
      description: "The fields FileSharedLinkField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileSharedLinkFieldFields2 {
  /**
   * Encoded representation of {@link FileSharedLinkFieldFields2}.
   *
   * @see {@link FileSharedLinkFieldFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly unsharedAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly isPasswordEnabled: boolean
  }
}

/**
 * The Box API's FileSharedLinkPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link FileSharedLinkPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileSharedLinkPermissionsField extends S.Opaque<
  FileSharedLinkPermissionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileSharedLinkPermissionsFieldFields.fields,
    canDownload: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Defines if the shared link allows for the item to be downloaded. For shared links on folders, this also applies to any items in the folder. This value can be set to `true` when the effective access level is set to `open` or `company`, not `collaborators`."
      })
    ),
    ...FileFullPermissionsFieldFields3.fields,
    canPreview: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Defines if the shared link allows for the item to be previewed. This value is always `true`. For shared links on folders this also applies to any items in the folder."
      })
    ),
    canEdit: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Defines if the shared link allows for the item to be edited. This value can only be `true` if `can_download` is also `true` and if the item has a type of `file`."
      })
    )
  }).pipe(
    $I.annotate("FileSharedLinkPermissionsField", {
      description: "The Box API's FileSharedLinkPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileSharedLinkPermissionsField {
  /**
   * Encoded representation of {@link FileSharedLinkPermissionsField}.
   *
   * @see {@link FileSharedLinkPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends FileSharedLinkPermissionsFieldFields.Encoded, FileFullPermissionsFieldFields3.Encoded {
    readonly canEdit: boolean
  }
}

/**
 * The Box API's FileVersionMini record, as box-node-sdk declares it.
 *
 * @see {@link FileVersionMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileVersionMini extends S.Opaque<FileVersionMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier that represent a file version." })),
    type: S.suspend(
      (): S.ConstraintCodec<FileVersionBaseTypeField, FileVersionBaseTypeField.Encoded> => FileVersionBaseTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `file_version`." })),
    sha1: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("FileVersionMini", {
      description: "The Box API's FileVersionMini record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileVersionMini {
  /**
   * Encoded representation of {@link FileVersionMini}.
   *
   * @see {@link FileVersionMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: FileVersionBaseTypeField.Encoded
    readonly sha1?: string | undefined
  }
}

/**
 * The Box API's FolderFolderUploadEmailField record, as box-node-sdk declares it.
 *
 * @see {@link FolderFolderUploadEmailField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderFolderUploadEmailField extends S.Opaque<
  FolderFolderUploadEmailField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    access: S.suspend(
      (): S.ConstraintCodec<FolderFolderUploadEmailAccessField, FolderFolderUploadEmailAccessField.Encoded> =>
        FolderFolderUploadEmailAccessField
    ).pipe(
      S.annotateKey({
        description:
          "When this parameter has been set, users can email files to the email address that has been automatically created for this folder. To create an email address, set this property either when creating or updating the folder. When set to `collaborators`, only emails from registered email addresses for collaborators will be accepted. This includes any email aliases a user might have registered. When set to `open` it will accept emails from any email address."
      }),
      S.optional
    ),
    ...UpdateUserByIdRequestBodyNotificationEmailField.fields,
    email: S.RedactedFromValue(S.String).pipe(
      S.annotateKey({ description: "The optional upload email address for this folder." }),
      S.optional
    )
  }).pipe(
    $I.annotate("FolderFolderUploadEmailField", {
      description: "The Box API's FolderFolderUploadEmailField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderFolderUploadEmailField {
  /**
   * Encoded representation of {@link FolderFolderUploadEmailField}.
   *
   * @see {@link FolderFolderUploadEmailField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateUserByIdRequestBodyNotificationEmailField.Encoded {
    readonly access?: FolderFolderUploadEmailAccessField.Encoded | undefined
  }
}

/**
 * The Box API's GetEventStreamHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetEventStreamHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEventStreamHeadersInput extends S.Opaque<
  GetEventStreamHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetEventStreamHeadersInput", {
      description: "The Box API's GetEventStreamHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetEventStreamHeadersInput {
  /**
   * Encoded representation of {@link GetEventStreamHeadersInput}.
   *
   * @see {@link GetEventStreamHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetEventStreamQueryParamsEventTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GetEventStreamQueryParamsEventTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GetEventStreamQueryParamsEventTypeField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<GetEventsQueryParamsEventTypeFieldValues, GetEventsQueryParamsEventTypeFieldValues.Encoded> =>
      GetEventsQueryParamsEventTypeFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("GetEventStreamQueryParamsEventTypeField", {
    description: "The Box API's GetEventStreamQueryParamsEventTypeField values, as box-node-sdk declares them."
  })
)

export type GetEventStreamQueryParamsEventTypeField = typeof GetEventStreamQueryParamsEventTypeField.Type

export declare namespace GetEventStreamQueryParamsEventTypeField {
  /**
   * Encoded representation of {@link GetEventStreamQueryParamsEventTypeField}.
   *
   * @see {@link GetEventStreamQueryParamsEventTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = GetEventsQueryParamsEventTypeFieldValues.Encoded | string
}

/**
 * The fields GetEventStreamQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetEventStreamQueryParamsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEventStreamQueryParamsFields extends S.Opaque<
  GetEventStreamQueryParamsFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    createdAfter: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description:
          "The lower bound date and time to return events for. This can only be used when requesting the events with a `stream_type` of `admin_logs`. For any other `stream_type` this value will be ignored."
      }),
      S.optional
    ),
    createdBefore: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description:
          "The upper bound date and time to return events for. This can only be used when requesting the events with a `stream_type` of `admin_logs`. For any other `stream_type` this value will be ignored."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetEventStreamQueryParamsFields", {
      description:
        "The fields GetEventStreamQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetEventStreamQueryParamsFields {
  /**
   * Encoded representation of {@link GetEventStreamQueryParamsFields}.
   *
   * @see {@link GetEventStreamQueryParamsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly createdAfter?: BoxSdkDateTime.Encoded | undefined
    readonly createdBefore?: BoxSdkDateTime.Encoded | undefined
  }
}

/**
 * The fields GetEventStreamQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetEventStreamQueryParamsFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEventStreamQueryParamsFields2 extends S.Opaque<
  GetEventStreamQueryParamsFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    streamPosition: S.String.pipe(
      S.annotateKey({
        description:
          "The location in the event stream to start receiving events from. * `now` will return an empty list events and the latest stream position for initialization. * `0` or `null` will return all events."
      }),
      S.optional
    ),
    ...CollaborationsFields.fields,
    limit: S.Finite.pipe(
      S.annotateKey({
        description:
          "Limits the number of events returned. Note: Sometimes, the events less than the limit requested can be returned even when there may be more events remaining. This is primarily done in the case where a number of events have already been retrieved and these retrieved events are returned rather than delaying for an unknown amount of time to see if there are any more results."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetEventStreamQueryParamsFields2", {
      description:
        "The fields GetEventStreamQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetEventStreamQueryParamsFields2 {
  /**
   * Encoded representation of {@link GetEventStreamQueryParamsFields2}.
   *
   * @see {@link GetEventStreamQueryParamsFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields.Encoded {
    readonly streamPosition?: string | undefined
  }
}

/**
 * The Box API's GetFileThumbnailByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileThumbnailByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileThumbnailByIdHeaders extends S.Opaque<
  GetFileThumbnailByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileThumbnailByIdHeaders", {
      description: "The Box API's GetFileThumbnailByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileThumbnailByIdHeaders {
  /**
   * Encoded representation of {@link GetFileThumbnailByIdHeaders}.
   *
   * @see {@link GetFileThumbnailByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetUserAvatarHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetUserAvatarHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUserAvatarHeaders extends S.Opaque<GetUserAvatarHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetUserAvatarHeaders", {
      description: "The Box API's GetUserAvatarHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUserAvatarHeaders {
  /**
   * Encoded representation of {@link GetUserAvatarHeaders}.
   *
   * @see {@link GetUserAvatarHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetZipDownloadContentHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetZipDownloadContentHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetZipDownloadContentHeaders extends S.Opaque<
  GetZipDownloadContentHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetZipDownloadContentHeaders", {
      description: "The Box API's GetZipDownloadContentHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetZipDownloadContentHeaders {
  /**
   * Encoded representation of {@link GetZipDownloadContentHeaders}.
   *
   * @see {@link GetZipDownloadContentHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GroupMini record, as box-node-sdk declares it.
 *
 * @see {@link GroupMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GroupMini extends S.Opaque<GroupMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this object." })),
    type: S.suspend((): S.ConstraintCodec<GroupBaseTypeField, GroupBaseTypeField.Encoded> => GroupBaseTypeField).pipe(
      S.annotateKey({ description: "The value will always be `group`." })
    ),
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.optional),
    groupType: S.suspend(
      (): S.ConstraintCodec<GroupMiniGroupTypeField, GroupMiniGroupTypeField.Encoded> => GroupMiniGroupTypeField
    ).pipe(S.optional)
  }).pipe($I.annotate("GroupMini", { description: "The Box API's GroupMini record, as box-node-sdk declares it." }))
) {}

export declare namespace GroupMini {
  /**
   * Encoded representation of {@link GroupMini}.
   *
   * @see {@link GroupMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded, EventSourceClassificationField.Encoded {
    readonly type: GroupBaseTypeField.Encoded
    readonly groupType?: GroupMiniGroupTypeField.Encoded | undefined
  }
}

/**
 * The Box API's ItemsOrderField record, as box-node-sdk declares it.
 *
 * @see {@link ItemsOrderField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ItemsOrderField extends S.Opaque<ItemsOrderField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ItemsOrderFieldFields.fields,
    direction: S.suspend(
      (): S.ConstraintCodec<ItemsOrderDirectionField, ItemsOrderDirectionField.Encoded> => ItemsOrderDirectionField
    ).pipe(S.annotateKey({ description: "The direction to order by, either ascending or descending." }), S.optional)
  }).pipe(
    $I.annotate("ItemsOrderField", {
      description: "The Box API's ItemsOrderField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ItemsOrderField {
  /**
   * Encoded representation of {@link ItemsOrderField}.
   *
   * @see {@link ItemsOrderField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ItemsOrderFieldFields.Encoded {
    readonly direction?: ItemsOrderDirectionField.Encoded | undefined
  }
}

/**
 * The Box API's MetadataFull record, as box-node-sdk declares it.
 *
 * @see {@link MetadataFull.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataFull extends S.Opaque<MetadataFull, { readonly brand: unique symbol }>()(
  S.Struct({
    canEdit: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the user can edit this metadata instance." }),
      S.optional
    ),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "A UUID to identify the metadata instance." }), S.optional),
    ...EventFields3.fields,
    type: S.String.pipe(
      S.annotateKey({
        description:
          'A unique identifier for the "type" of this instance. This is an internal system property and should not be used by a client application.'
      }),
      S.optional
    ),
    typeVersion: S.Finite.pipe(
      S.annotateKey({
        description:
          "The last-known version of the template of the object. This is an internal system property and should not be used by a client application."
      }),
      S.optional
    ),
    extraData: S.Record(S.String, S.Unknown).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataFull", { description: "The Box API's MetadataFull record, as box-node-sdk declares it." })
  )
) {}

export declare namespace MetadataFull {
  /**
   * Encoded representation of {@link MetadataFull}.
   *
   * @see {@link MetadataFull} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded, EventFields3.Encoded {
    readonly canEdit?: boolean | undefined
    readonly typeVersion?: number | undefined
    readonly extraData?: { readonly [x: string]: unknown } | undefined
  }
}

/**
 * The Box API's ResourceScopeScopeField values, as box-node-sdk declares them.
 *
 * @see {@link ResourceScopeScopeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ResourceScopeScopeField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<ResourceScopeScopeFieldValues, ResourceScopeScopeFieldValues.Encoded> =>
      ResourceScopeScopeFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("ResourceScopeScopeField", {
    description: "The Box API's ResourceScopeScopeField values, as box-node-sdk declares them."
  })
)

export type ResourceScopeScopeField = typeof ResourceScopeScopeField.Type

export declare namespace ResourceScopeScopeField {
  /**
   * Encoded representation of {@link ResourceScopeScopeField}.
   *
   * @see {@link ResourceScopeScopeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = ResourceScopeScopeFieldValues.Encoded | string
}

/**
 * The fields RetentionPolicies writes as other Box models do, declared once and spread into each.
 *
 * @see {@link RetentionPoliciesFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPoliciesFields2 extends S.Opaque<RetentionPoliciesFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields.fields,
    limit: S.Finite.pipe(
      S.annotateKey({
        description:
          "The limit that was used for these entries. This will be the same as the `limit` query parameter unless that value exceeded the maximum value allowed. The maximum value varies by API."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("RetentionPoliciesFields2", {
      description: "The fields RetentionPolicies writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace RetentionPoliciesFields2 {
  /**
   * Encoded representation of {@link RetentionPoliciesFields2}.
   *
   * @see {@link RetentionPoliciesFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields.Encoded {}
}

/**
 * The Box API's UploadFileHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileHeaders extends S.Opaque<UploadFileHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    contentMd5: S.String.pipe(
      S.annotateKey({
        description:
          "An optional header containing the SHA1 hash of the file to ensure that the file was not corrupted in transit."
      }),
      S.optional
    ),
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("UploadFileHeaders", {
      description: "The Box API's UploadFileHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileHeaders {
  /**
   * Encoded representation of {@link UploadFileHeaders}.
   *
   * @see {@link UploadFileHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {
    readonly contentMd5?: string | undefined
  }
}

/**
 * The Box API's UploadFilePartByUrlHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link UploadFilePartByUrlHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFilePartByUrlHeadersInput extends S.Opaque<
  UploadFilePartByUrlHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields3.fields,
    digest: S.String.pipe(
      S.annotateKey({
        description:
          "The [RFC3230][1] message digest of the chunk uploaded. `SHA-1` and `SHA-512` ([RFC5843][2]) are supported. The digest must be base64 encoded. The format of this header is as `sha=BASE64_ENCODED_DIGEST` for `SHA-1`, or `sha-512=BASE64_ENCODED_DIGEST` for `SHA-512`. To get the value for the digest, use the openSSL command to encode the file part: `openssl sha1 -binary <FILE_PART_NAME> | base64` for `SHA-1`, or `openssl sha512 -binary <FILE_PART_NAME> | base64` for `SHA-512`. [1]: https://tools.ietf.org/html/rfc3230 [2]: https://tools.ietf.org/html/rfc5843"
      })
    ),
    contentRange: S.String.pipe(
      S.annotateKey({
        description:
          "The byte range of the chunk. Must not overlap with the range of a part already uploaded this session. Each part’s size must be exactly equal in size to the part size specified in the upload session that you created. One exception is the last part of the file, as this can be smaller. When providing the value for `content-range`, remember that: * The lower bound of each part's byte range must be a multiple of the part size. * The higher bound must be a multiple of the part size - 1."
      })
    ),
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("UploadFilePartByUrlHeadersInput", {
      description: "The Box API's UploadFilePartByUrlHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFilePartByUrlHeadersInput {
  /**
   * Encoded representation of {@link UploadFilePartByUrlHeadersInput}.
   *
   * @see {@link UploadFilePartByUrlHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends CreateFileUploadSessionCommitByUrlHeadersInputFields3.Encoded, CancelSignRequestHeaders.Encoded {
    readonly contentRange: string
  }
}

/**
 * The Box API's UploadFilePartByUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UploadFilePartByUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFilePartByUrlOptionalsInput extends S.Opaque<
  UploadFilePartByUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlOptionalsInput.fields
  }).pipe(
    $I.annotate("UploadFilePartByUrlOptionalsInput", {
      description: "The Box API's UploadFilePartByUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFilePartByUrlOptionalsInput {
  /**
   * Encoded representation of {@link UploadFilePartByUrlOptionalsInput}.
   *
   * @see {@link UploadFilePartByUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionCommitByUrlOptionalsInput.Encoded {}
}

/**
 * The Box API's UploadFilePartOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UploadFilePartOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFilePartOptionalsInput extends S.Opaque<
  UploadFilePartOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlOptionalsInput.fields
  }).pipe(
    $I.annotate("UploadFilePartOptionalsInput", {
      description: "The Box API's UploadFilePartOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFilePartOptionalsInput {
  /**
   * Encoded representation of {@link UploadFilePartOptionalsInput}.
   *
   * @see {@link UploadFilePartOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionCommitByUrlOptionalsInput.Encoded {}
}

/**
 * The Box API's UploadFileQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileQueryParams extends S.Opaque<UploadFileQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("UploadFileQueryParams", {
      description: "The Box API's UploadFileQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileQueryParams {
  /**
   * Encoded representation of {@link UploadFileQueryParams}.
   *
   * @see {@link UploadFileQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The fields UploadFileRequestBodyAttributesField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UploadFileRequestBodyAttributesFieldFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileRequestBodyAttributesFieldFields2 extends S.Opaque<
  UploadFileRequestBodyAttributesFieldFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFolderRequestBodyFields.fields,
    name: S.String.pipe(
      S.annotateKey({
        description:
          "The name of the file. File names must be unique within their parent folder. The name check is case-insensitive, so a file named `New File` cannot be created in a parent folder that already contains a folder named `new file`."
      })
    )
  }).pipe(
    $I.annotate("UploadFileRequestBodyAttributesFieldFields2", {
      description:
        "The fields UploadFileRequestBodyAttributesField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UploadFileRequestBodyAttributesFieldFields2 {
  /**
   * Encoded representation of {@link UploadFileRequestBodyAttributesFieldFields2}.
   *
   * @see {@link UploadFileRequestBodyAttributesFieldFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFolderRequestBodyFields.Encoded {}
}

/**
 * The Box API's UploadFileRequestBodyAttributesParentField record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileRequestBodyAttributesParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileRequestBodyAttributesParentField extends S.Opaque<
  UploadFileRequestBodyAttributesParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(
      S.annotateKey({ description: "The id of the parent folder. Use `0` for the user's root folder." })
    )
  }).pipe(
    $I.annotate("UploadFileRequestBodyAttributesParentField", {
      description: "The Box API's UploadFileRequestBodyAttributesParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileRequestBodyAttributesParentField {
  /**
   * Encoded representation of {@link UploadFileRequestBodyAttributesParentField}.
   *
   * @see {@link UploadFileRequestBodyAttributesParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {}
}

/**
 * The Box API's UploadFileVersionQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileVersionQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileVersionQueryParams extends S.Opaque<
  UploadFileVersionQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("UploadFileVersionQueryParams", {
      description: "The Box API's UploadFileVersionQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileVersionQueryParams {
  /**
   * Encoded representation of {@link UploadFileVersionQueryParams}.
   *
   * @see {@link UploadFileVersionQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The fields UploadFileVersionRequestBodyAttributesField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UploadFileVersionRequestBodyAttributesFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileVersionRequestBodyAttributesFieldFields extends S.Opaque<
  UploadFileVersionRequestBodyAttributesFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    contentModifiedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description: "Defines the time the file was last modified at. If not set, the upload time will be used."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UploadFileVersionRequestBodyAttributesFieldFields", {
      description:
        "The fields UploadFileVersionRequestBodyAttributesField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UploadFileVersionRequestBodyAttributesFieldFields {
  /**
   * Encoded representation of {@link UploadFileVersionRequestBodyAttributesFieldFields}.
   *
   * @see {@link UploadFileVersionRequestBodyAttributesFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly contentModifiedAt?: BoxSdkDateTime.Encoded | undefined
  }
}

/**
 * The Box API's UploadPart record, as box-node-sdk declares it.
 *
 * @see {@link UploadPart.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadPart extends S.Opaque<UploadPart, { readonly brand: unique symbol }>()(
  S.Struct({
    partId: S.String.pipe(S.annotateKey({ description: "The unique ID of the chunk." }), S.optional),
    ...CollaborationsOffsetPaginatedFields.fields,
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "The offset of the chunk within the file in bytes. The lower bound of the position of the chunk within the file."
      }),
      S.optional
    ),
    ...FileFields5.fields,
    size: S.Finite.pipe(S.annotateKey({ description: "The size of the chunk in bytes." }), S.optional),
    sha1: S.String.pipe(S.annotateKey({ description: "The SHA1 hash of the chunk." }), S.optional),
    sha512: S.String.pipe(
      S.annotateKey({ description: "The `SHA-512` hash of the chunk, as a hex string of 128 lower case characters." }),
      S.optional
    )
  }).pipe($I.annotate("UploadPart", { description: "The Box API's UploadPart record, as box-node-sdk declares it." }))
) {}

export declare namespace UploadPart {
  /**
   * Encoded representation of {@link UploadPart}.
   *
   * @see {@link UploadPart} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsOffsetPaginatedFields.Encoded, FileFields5.Encoded {
    readonly partId?: string | undefined
    readonly sha1?: string | undefined
    readonly sha512?: string | undefined
  }
}

/**
 * The Box API's UploadWithPreflightCheckQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link UploadWithPreflightCheckQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadWithPreflightCheckQueryParams extends S.Opaque<
  UploadWithPreflightCheckQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("UploadWithPreflightCheckQueryParams", {
      description: "The Box API's UploadWithPreflightCheckQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadWithPreflightCheckQueryParams {
  /**
   * Encoded representation of {@link UploadWithPreflightCheckQueryParams}.
   *
   * @see {@link UploadWithPreflightCheckQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's UserAvatar record, as box-node-sdk declares it.
 *
 * @see {@link UserAvatar.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserAvatar extends S.Opaque<UserAvatar, { readonly brand: unique symbol }>()(
  S.Struct({
    picUrls: S.suspend(
      (): S.ConstraintCodec<UserAvatarPicUrlsField, UserAvatarPicUrlsField.Encoded> => UserAvatarPicUrlsField
    ).pipe(S.annotateKey({ description: "Represents an object with user avatar URLs." }), S.optional)
  }).pipe($I.annotate("UserAvatar", { description: "The Box API's UserAvatar record, as box-node-sdk declares it." }))
) {}

export declare namespace UserAvatar {
  /**
   * Encoded representation of {@link UserAvatar}.
   *
   * @see {@link UserAvatar} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly picUrls?: UserAvatarPicUrlsField.Encoded | undefined
  }
}

/**
 * The Box API's UserBase record, as box-node-sdk declares it.
 *
 * @see {@link UserBase.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserBase extends S.Opaque<UserBase, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this user." })),
    type: S.suspend((): S.ConstraintCodec<UserBaseTypeField, UserBaseTypeField.Encoded> => UserBaseTypeField).pipe(
      S.annotateKey({ description: "The value will always be `user`." })
    )
  }).pipe($I.annotate("UserBase", { description: "The Box API's UserBase record, as box-node-sdk declares it." }))
) {}

export declare namespace UserBase {
  /**
   * Encoded representation of {@link UserBase}.
   *
   * @see {@link UserBase} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: UserBaseTypeField.Encoded
  }
}

/**
 * The Box API's UserNotificationEmailField record, as box-node-sdk declares it.
 *
 * @see {@link UserNotificationEmailField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserNotificationEmailField extends S.Opaque<
  UserNotificationEmailField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UpdateUserByIdRequestBodyNotificationEmailField.fields,
    isConfirmed: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if this email address has been confirmed." }),
      S.optional
    )
  }).pipe(
    $I.annotate("UserNotificationEmailField", {
      description: "The Box API's UserNotificationEmailField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UserNotificationEmailField {
  /**
   * Encoded representation of {@link UserNotificationEmailField}.
   *
   * @see {@link UserNotificationEmailField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateUserByIdRequestBodyNotificationEmailField.Encoded {
    readonly isConfirmed?: boolean | undefined
  }
}

/**
 * The fields WebLink writes as other Box models do, declared once and spread into each.
 *
 * @see {@link WebLinkFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebLinkFields extends S.Opaque<WebLinkFields, { readonly brand: unique symbol }>()(
  S.Struct({
    trashedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    ),
    purgedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    )
  }).pipe(
    $I.annotate("WebLinkFields", {
      description: "The fields WebLink writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace WebLinkFields {
  /**
   * Encoded representation of {@link WebLinkFields}.
   *
   * @see {@link WebLinkFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly trashedAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly purgedAt?: BoxSdkDateTime.Encoded | null | undefined
  }
}

/**
 * The Box API's ZipDownloadRequestItemsField record, as box-node-sdk declares it.
 *
 * @see {@link ZipDownloadRequestItemsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipDownloadRequestItemsField extends S.Opaque<
  ZipDownloadRequestItemsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<ZipDownloadRequestItemsTypeField, ZipDownloadRequestItemsTypeField.Encoded> =>
        ZipDownloadRequestItemsTypeField
    ).pipe(S.annotateKey({ description: "The type of the item to add to the archive." })),
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(
      S.annotateKey({
        description:
          "The identifier of the item to add to the archive. When this item is a folder then this can not be the root folder with ID `0`."
      })
    )
  }).pipe(
    $I.annotate("ZipDownloadRequestItemsField", {
      description: "The Box API's ZipDownloadRequestItemsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ZipDownloadRequestItemsField {
  /**
   * Encoded representation of {@link ZipDownloadRequestItemsField}.
   *
   * @see {@link ZipDownloadRequestItemsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: ZipDownloadRequestItemsTypeField.Encoded
  }
}

/**
 * The fields Collaboration writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationFields extends S.Opaque<CollaborationFields, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventFields2.fields,
    modifiedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationFields", {
      description: "The fields Collaboration writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationFields {
  /**
   * Encoded representation of {@link CollaborationFields}.
   *
   * @see {@link CollaborationFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventFields2.Encoded {
    readonly modifiedAt?: BoxSdkDateTime.Encoded | undefined
  }
}

/**
 * The Box API's CreateUserAvatarOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateUserAvatarOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserAvatarOptionalsInput extends S.Opaque<
  CreateUserAvatarOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<CreateUserAvatarHeaders, CreateUserAvatarHeaders.Encoded> => CreateUserAvatarHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateUserAvatarOptionalsInput", {
      description: "The Box API's CreateUserAvatarOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateUserAvatarOptionalsInput {
  /**
   * Encoded representation of {@link CreateUserAvatarOptionalsInput}.
   *
   * @see {@link CreateUserAvatarOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateUserAvatarHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DownloadFileOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DownloadFileOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadFileOptionalsInput extends S.Opaque<
  DownloadFileOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<DownloadFileQueryParams, DownloadFileQueryParams.Encoded> => DownloadFileQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<DownloadFileHeaders, DownloadFileHeaders.Encoded> => DownloadFileHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DownloadFileOptionalsInput", {
      description: "The Box API's DownloadFileOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DownloadFileOptionalsInput {
  /**
   * Encoded representation of {@link DownloadFileOptionalsInput}.
   *
   * @see {@link DownloadFileOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: DownloadFileQueryParams.Encoded | undefined
    readonly headers?: DownloadFileHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DownloadZipOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DownloadZipOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadZipOptionalsInput extends S.Opaque<DownloadZipOptionalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<DownloadZipHeaders, DownloadZipHeaders.Encoded> => DownloadZipHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DownloadZipOptionalsInput", {
      description: "The Box API's DownloadZipOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DownloadZipOptionalsInput {
  /**
   * Encoded representation of {@link DownloadZipOptionalsInput}.
   *
   * @see {@link DownloadZipOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: DownloadZipHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The fields File writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFields2 extends S.Opaque<FileFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    ...WebLinkFields.fields,
    contentCreatedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    ),
    contentModifiedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    )
  }).pipe(
    $I.annotate("FileFields2", {
      description: "The fields File writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFields2 {
  /**
   * Encoded representation of {@link FileFields2}.
   *
   * @see {@link FileFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends WebLinkFields.Encoded {
    readonly contentCreatedAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly contentModifiedAt?: BoxSdkDateTime.Encoded | null | undefined
  }
}

/**
 * The fields FileFull writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFullFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullFields extends S.Opaque<FileFullFields, { readonly brand: unique symbol }>()(
  S.Struct({
    collections: S.suspend((): S.ConstraintCodec<Collection, Collection.Encoded> => Collection).pipe(
      S.Array,
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullFields", {
      description: "The fields FileFull writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFullFields {
  /**
   * Encoded representation of {@link FileFullFields}.
   *
   * @see {@link FileFullFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly collections?: ReadonlyArray<Collection.Encoded> | undefined
  }
}

/**
 * The Box API's FileFullMetadataField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullMetadataField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullMetadataField extends S.Opaque<FileFullMetadataField, { readonly brand: unique symbol }>()(
  S.Struct({
    extraData: S.Record(
      S.String,
      S.Record(
        S.String,
        S.suspend((): S.ConstraintCodec<MetadataFull, MetadataFull.Encoded> => MetadataFull)
      )
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FileFullMetadataField", {
      description: "The Box API's FileFullMetadataField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullMetadataField {
  /**
   * Encoded representation of {@link FileFullMetadataField}.
   *
   * @see {@link FileFullMetadataField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly extraData?: { readonly [x: string]: { readonly [x: string]: MetadataFull.Encoded } } | undefined
  }
}

/**
 * The Box API's FileFullPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullPermissionsField extends S.Opaque<FileFullPermissionsField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FileFullPermissionsFieldFields.fields,
    canAnnotate: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user can place annotations on this file." })
    ),
    canComment: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user can place comments on this file." })
    ),
    ...FileFullPermissionsFieldFields3.fields,
    canPreview: S.Boolean.pipe(S.annotateKey({ description: "Specifies if the user can preview this file." })),
    ...FileFullPermissionsFieldFields4.fields,
    canUpload: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user can upload a new version of this file." })
    ),
    canViewAnnotationsAll: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user view all annotations placed on this file." })
    ),
    canViewAnnotationsSelf: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user view annotations placed by themselves on this file." })
    ),
    ...FileFullPermissionsFieldFields2.fields,
    canApplyWatermark: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user can apply a watermark to this file." }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullPermissionsField", {
      description: "The Box API's FileFullPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullPermissionsField {
  /**
   * Encoded representation of {@link FileFullPermissionsField}.
   *
   * @see {@link FileFullPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      FileFullPermissionsFieldFields.Encoded,
      FileFullPermissionsFieldFields3.Encoded,
      FileFullPermissionsFieldFields4.Encoded,
      FileFullPermissionsFieldFields2.Encoded {
    readonly canAnnotate: boolean
    readonly canComment: boolean
    readonly canViewAnnotationsAll: boolean
    readonly canViewAnnotationsSelf: boolean
  }
}

/**
 * The Box API's FileFullRepresentationsEntriesField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullRepresentationsEntriesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullRepresentationsEntriesField extends S.Opaque<
  FileFullRepresentationsEntriesField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    content: S.suspend(
      (): S.ConstraintCodec<
        FileFullRepresentationsEntriesContentField,
        FileFullRepresentationsEntriesContentField.Encoded
      > => FileFullRepresentationsEntriesContentField
    ).pipe(
      S.annotateKey({
        description: "An object containing the URL that can be used to actually fetch the representation."
      }),
      S.optional
    ),
    info: S.suspend(
      (): S.ConstraintCodec<FileFullRepresentationsEntriesInfoField, FileFullRepresentationsEntriesInfoField.Encoded> =>
        FileFullRepresentationsEntriesInfoField
    ).pipe(
      S.annotateKey({
        description: "An object containing the URL that can be used to fetch more info on this representation."
      }),
      S.optional
    ),
    properties: S.suspend(
      (): S.ConstraintCodec<
        FileFullRepresentationsEntriesPropertiesField,
        FileFullRepresentationsEntriesPropertiesField.Encoded
      > => FileFullRepresentationsEntriesPropertiesField
    ).pipe(S.annotateKey({ description: "An object containing the size and type of this presentation." }), S.optional),
    representation: S.String.pipe(
      S.annotateKey({ description: "Indicates the file type of the returned representation." }),
      S.optional
    ),
    status: S.suspend(
      (): S.ConstraintCodec<
        FileFullRepresentationsEntriesStatusField,
        FileFullRepresentationsEntriesStatusField.Encoded
      > => FileFullRepresentationsEntriesStatusField
    ).pipe(S.annotateKey({ description: "An object containing the status of this representation." }), S.optional)
  }).pipe(
    $I.annotate("FileFullRepresentationsEntriesField", {
      description: "The Box API's FileFullRepresentationsEntriesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullRepresentationsEntriesField {
  /**
   * Encoded representation of {@link FileFullRepresentationsEntriesField}.
   *
   * @see {@link FileFullRepresentationsEntriesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly content?: FileFullRepresentationsEntriesContentField.Encoded | undefined
    readonly info?: FileFullRepresentationsEntriesInfoField.Encoded | undefined
    readonly properties?: FileFullRepresentationsEntriesPropertiesField.Encoded | undefined
    readonly representation?: string | undefined
    readonly status?: FileFullRepresentationsEntriesStatusField.Encoded | undefined
  }
}

/**
 * The Box API's FileMini record, as box-node-sdk declares it.
 *
 * @see {@link FileMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileMini extends S.Opaque<FileMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FileBase.fields,
    ...FileFields.fields,
    sha1: S.String.pipe(S.optional),
    fileVersion: S.suspend((): S.ConstraintCodec<FileVersionMini, FileVersionMini.Encoded> => FileVersionMini).pipe(
      S.optional
    )
  }).pipe($I.annotate("FileMini", { description: "The Box API's FileMini record, as box-node-sdk declares it." }))
) {}

export declare namespace FileMini {
  /**
   * Encoded representation of {@link FileMini}.
   *
   * @see {@link FileMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileBase.Encoded, FileFields.Encoded {
    readonly sha1?: string | undefined
    readonly fileVersion?: FileVersionMini.Encoded | undefined
  }
}

/**
 * The Box API's FolderMini record, as box-node-sdk declares it.
 *
 * @see {@link FolderMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderMini extends S.Opaque<FolderMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(
      S.annotateKey({
        description:
          "The unique identifier that represent a folder. The ID for any folder can be determined by visiting a folder in the web application and copying the ID from the URL. For example, for the URL `https://*.app.box.com/folders/123` the `folder_id` is `123`."
      })
    ),
    ...FileBaseFields.fields,
    etag: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The HTTP `etag` of this folder. This can be used within some API endpoints in the `If-Match` and `If-None-Match` headers to only perform changes on the folder if (no) changes have happened."
      }),
      S.optional
    ),
    type: S.suspend(
      (): S.ConstraintCodec<FolderBaseTypeField, FolderBaseTypeField.Encoded> => FolderBaseTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `folder`." })),
    ...FileFields.fields
  }).pipe($I.annotate("FolderMini", { description: "The Box API's FolderMini record, as box-node-sdk declares it." }))
) {}

export declare namespace FolderMini {
  /**
   * Encoded representation of {@link FolderMini}.
   *
   * @see {@link FolderMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded, FileBaseFields.Encoded, FileFields.Encoded {
    readonly type: FolderBaseTypeField.Encoded
  }
}

/**
 * The Box API's FolderSharedLinkPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link FolderSharedLinkPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderSharedLinkPermissionsField extends S.Opaque<
  FolderSharedLinkPermissionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileSharedLinkPermissionsField.fields
  }).pipe(
    $I.annotate("FolderSharedLinkPermissionsField", {
      description: "The Box API's FolderSharedLinkPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderSharedLinkPermissionsField {
  /**
   * Encoded representation of {@link FolderSharedLinkPermissionsField}.
   *
   * @see {@link FolderSharedLinkPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileSharedLinkPermissionsField.Encoded {}
}

/**
 * The Box API's GetEventStreamQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetEventStreamQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEventStreamQueryParams extends S.Opaque<GetEventStreamQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    streamType: S.suspend(
      (): S.ConstraintCodec<
        GetEventStreamQueryParamsStreamTypeField,
        GetEventStreamQueryParamsStreamTypeField.Encoded
      > => GetEventStreamQueryParamsStreamTypeField
    ).pipe(
      S.annotateKey({
        description:
          "Defines the type of events that are returned * `all` returns everything for a user and is the default * `changes` returns events that may cause file tree changes such as file updates or collaborations. * `sync` is similar to `changes` but only applies to synced folders * `admin_logs` returns all events for an entire enterprise and requires the user making the API call to have admin permissions. This stream type is for programmatically pulling from a 1 year history of events across all users within the enterprise and within a `created_after` and `created_before` time frame. The complete history of events will be returned in chronological order based on the event time, but latency will be much higher than `admin_logs_streaming`. * `admin_logs_streaming` returns all events for an entire enterprise and requires the user making the API call to have admin permissions. This stream type is for polling for recent events across all users within the enterprise. Latency will be much lower than `admin_logs`, but events will not be returned in chronological order and may contain duplicates."
      }),
      S.optional
    ),
    ...GetEventStreamQueryParamsFields2.fields,
    eventType: S.suspend(
      (): S.ConstraintCodec<GetEventStreamQueryParamsEventTypeField, GetEventStreamQueryParamsEventTypeField.Encoded> =>
        GetEventStreamQueryParamsEventTypeField
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "A comma-separated list of events to filter by. This can only be used when requesting the events with a `stream_type` of `admin_logs` or `adming_logs_streaming`. For any other `stream_type` this value will be ignored."
      }),
      S.optional
    ),
    ...GetEventStreamQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetEventStreamQueryParams", {
      description: "The Box API's GetEventStreamQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetEventStreamQueryParams {
  /**
   * Encoded representation of {@link GetEventStreamQueryParams}.
   *
   * @see {@link GetEventStreamQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEventStreamQueryParamsFields2.Encoded, GetEventStreamQueryParamsFields.Encoded {
    readonly streamType?: GetEventStreamQueryParamsStreamTypeField.Encoded | undefined
    readonly eventType?: ReadonlyArray<GetEventStreamQueryParamsEventTypeField.Encoded> | undefined
  }
}

/**
 * The Box API's GetFileThumbnailByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileThumbnailByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileThumbnailByIdOptionalsInput extends S.Opaque<
  GetFileThumbnailByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFileThumbnailByIdQueryParams, GetFileThumbnailByIdQueryParams.Encoded> =>
        GetFileThumbnailByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileThumbnailByIdHeaders, GetFileThumbnailByIdHeaders.Encoded> =>
        GetFileThumbnailByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileThumbnailByIdOptionalsInput", {
      description: "The Box API's GetFileThumbnailByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileThumbnailByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetFileThumbnailByIdOptionalsInput}.
   *
   * @see {@link GetFileThumbnailByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFileThumbnailByIdQueryParams.Encoded | undefined
    readonly headers?: GetFileThumbnailByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetUserAvatarOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetUserAvatarOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUserAvatarOptionalsInput extends S.Opaque<
  GetUserAvatarOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetUserAvatarHeaders, GetUserAvatarHeaders.Encoded> => GetUserAvatarHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetUserAvatarOptionalsInput", {
      description: "The Box API's GetUserAvatarOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUserAvatarOptionalsInput {
  /**
   * Encoded representation of {@link GetUserAvatarOptionalsInput}.
   *
   * @see {@link GetUserAvatarOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetUserAvatarHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetZipDownloadContentOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetZipDownloadContentOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetZipDownloadContentOptionalsInput extends S.Opaque<
  GetZipDownloadContentOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetZipDownloadContentHeaders, GetZipDownloadContentHeaders.Encoded> =>
        GetZipDownloadContentHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetZipDownloadContentOptionalsInput", {
      description: "The Box API's GetZipDownloadContentOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetZipDownloadContentOptionalsInput {
  /**
   * Encoded representation of {@link GetZipDownloadContentOptionalsInput}.
   *
   * @see {@link GetZipDownloadContentOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetZipDownloadContentHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The fields RetentionPolicies writes as other Box models do, declared once and spread into each.
 *
 * @see {@link RetentionPoliciesFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPoliciesFields extends S.Opaque<RetentionPoliciesFields, { readonly brand: unique symbol }>()(
  S.Struct({
    ...RetentionPoliciesFields2.fields,
    nextMarker: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "The marker for the start of the next page of results." }),
      S.optional
    )
  }).pipe(
    $I.annotate("RetentionPoliciesFields", {
      description: "The fields RetentionPolicies writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace RetentionPoliciesFields {
  /**
   * Encoded representation of {@link RetentionPoliciesFields}.
   *
   * @see {@link RetentionPoliciesFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends RetentionPoliciesFields2.Encoded {
    readonly nextMarker?: string | null | undefined
  }
}

/**
 * The Box API's SharedLinkOtpAllowlistEntry record, as box-node-sdk declares it.
 *
 * @see {@link SharedLinkOtpAllowlistEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SharedLinkOtpAllowlistEntry extends S.Opaque<
  SharedLinkOtpAllowlistEntry,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<SharedLinkOtpAllowlistEntryTypeField, SharedLinkOtpAllowlistEntryTypeField.Encoded> =>
        SharedLinkOtpAllowlistEntryTypeField
    ).pipe(
      S.annotateKey({
        description:
          "The kind of allowlist entry. * `email` - The entry matches a single email address. * `domain` - The entry matches every email address under the given domain."
      })
    ),
    ...SharedLinkOtpAllowlistEntryFields.fields,
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "The date and time when the allowlist entry was added." })
    ),
    createdBy: S.suspend((): S.ConstraintCodec<UserBase, UserBase.Encoded> => UserBase)
  }).pipe(
    $I.annotate("SharedLinkOtpAllowlistEntry", {
      description: "The Box API's SharedLinkOtpAllowlistEntry record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SharedLinkOtpAllowlistEntry {
  /**
   * Encoded representation of {@link SharedLinkOtpAllowlistEntry}.
   *
   * @see {@link SharedLinkOtpAllowlistEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends SharedLinkOtpAllowlistEntryFields.Encoded {
    readonly type: SharedLinkOtpAllowlistEntryTypeField.Encoded
    readonly createdAt: BoxSdkDateTime.Encoded
    readonly createdBy: UserBase.Encoded
  }
}

/**
 * The Box API's UploadFileOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileOptionalsInput extends S.Opaque<UploadFileOptionalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<UploadFileQueryParams, UploadFileQueryParams.Encoded> => UploadFileQueryParams
    ).pipe(S.optional),
    headers: S.suspend((): S.ConstraintCodec<UploadFileHeaders, UploadFileHeaders.Encoded> => UploadFileHeaders).pipe(
      S.optional
    ),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UploadFileOptionalsInput", {
      description: "The Box API's UploadFileOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileOptionalsInput {
  /**
   * Encoded representation of {@link UploadFileOptionalsInput}.
   *
   * @see {@link UploadFileOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: UploadFileQueryParams.Encoded | undefined
    readonly headers?: UploadFileHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's UploadFilePartHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link UploadFilePartHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFilePartHeadersInput extends S.Opaque<
  UploadFilePartHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UploadFilePartByUrlHeadersInput.fields
  }).pipe(
    $I.annotate("UploadFilePartHeadersInput", {
      description: "The Box API's UploadFilePartHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFilePartHeadersInput {
  /**
   * Encoded representation of {@link UploadFilePartHeadersInput}.
   *
   * @see {@link UploadFilePartHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UploadFilePartByUrlHeadersInput.Encoded {}
}

/**
 * The fields UploadFileRequestBodyAttributesField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UploadFileRequestBodyAttributesFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileRequestBodyAttributesFieldFields extends S.Opaque<
  UploadFileRequestBodyAttributesFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    contentCreatedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description: "Defines the time the file was originally created at. If not set, the upload time will be used."
      }),
      S.optional
    ),
    ...UploadFileVersionRequestBodyAttributesFieldFields.fields
  }).pipe(
    $I.annotate("UploadFileRequestBodyAttributesFieldFields", {
      description:
        "The fields UploadFileRequestBodyAttributesField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UploadFileRequestBodyAttributesFieldFields {
  /**
   * Encoded representation of {@link UploadFileRequestBodyAttributesFieldFields}.
   *
   * @see {@link UploadFileRequestBodyAttributesFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UploadFileVersionRequestBodyAttributesFieldFields.Encoded {
    readonly contentCreatedAt?: BoxSdkDateTime.Encoded | undefined
  }
}

/**
 * The Box API's UploadFileVersionHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileVersionHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileVersionHeaders extends S.Opaque<UploadFileVersionHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields.fields,
    ...UploadFileHeaders.fields
  }).pipe(
    $I.annotate("UploadFileVersionHeaders", {
      description: "The Box API's UploadFileVersionHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileVersionHeaders {
  /**
   * Encoded representation of {@link UploadFileVersionHeaders}.
   *
   * @see {@link UploadFileVersionHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends CreateFileUploadSessionCommitByUrlHeadersInputFields.Encoded, UploadFileHeaders.Encoded {}
}

/**
 * The Box API's UploadFileVersionRequestBodyAttributesField record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileVersionRequestBodyAttributesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileVersionRequestBodyAttributesField extends S.Opaque<
  UploadFileVersionRequestBodyAttributesField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFolderRequestBodyFields.fields,
    name: S.String.pipe(
      S.annotateKey({
        description:
          "An optional new name for the file. If specified, the file will be renamed when the new version is uploaded."
      })
    ),
    ...UploadFileVersionRequestBodyAttributesFieldFields.fields
  }).pipe(
    $I.annotate("UploadFileVersionRequestBodyAttributesField", {
      description: "The Box API's UploadFileVersionRequestBodyAttributesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileVersionRequestBodyAttributesField {
  /**
   * Encoded representation of {@link UploadFileVersionRequestBodyAttributesField}.
   *
   * @see {@link UploadFileVersionRequestBodyAttributesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends CreateFolderRequestBodyFields.Encoded, UploadFileVersionRequestBodyAttributesFieldFields.Encoded {}
}

/**
 * The Box API's UploadWithPreflightCheckHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UploadWithPreflightCheckHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadWithPreflightCheckHeaders extends S.Opaque<
  UploadWithPreflightCheckHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UploadFileHeaders.fields
  }).pipe(
    $I.annotate("UploadWithPreflightCheckHeaders", {
      description: "The Box API's UploadWithPreflightCheckHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadWithPreflightCheckHeaders {
  /**
   * Encoded representation of {@link UploadWithPreflightCheckHeaders}.
   *
   * @see {@link UploadWithPreflightCheckHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UploadFileHeaders.Encoded {}
}

/**
 * The Box API's UploadWithPreflightCheckRequestBodyAttributesParentField record, as box-node-sdk declares it.
 *
 * @see {@link UploadWithPreflightCheckRequestBodyAttributesParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadWithPreflightCheckRequestBodyAttributesParentField extends S.Opaque<
  UploadWithPreflightCheckRequestBodyAttributesParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UploadFileRequestBodyAttributesParentField.fields
  }).pipe(
    $I.annotate("UploadWithPreflightCheckRequestBodyAttributesParentField", {
      description:
        "The Box API's UploadWithPreflightCheckRequestBodyAttributesParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadWithPreflightCheckRequestBodyAttributesParentField {
  /**
   * Encoded representation of {@link UploadWithPreflightCheckRequestBodyAttributesParentField}.
   *
   * @see {@link UploadWithPreflightCheckRequestBodyAttributesParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UploadFileRequestBodyAttributesParentField.Encoded {}
}

/**
 * The Box API's UploadedPart record, as box-node-sdk declares it.
 *
 * @see {@link UploadedPart.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadedPart extends S.Opaque<UploadedPart, { readonly brand: unique symbol }>()(
  S.Struct({
    part: S.suspend((): S.ConstraintCodec<UploadPart, UploadPart.Encoded> => UploadPart).pipe(S.optional)
  }).pipe(
    $I.annotate("UploadedPart", { description: "The Box API's UploadedPart record, as box-node-sdk declares it." })
  )
) {}

export declare namespace UploadedPart {
  /**
   * Encoded representation of {@link UploadedPart}.
   *
   * @see {@link UploadedPart} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly part?: UploadPart.Encoded | undefined
  }
}

/**
 * The Box API's UserMini record, as box-node-sdk declares it.
 *
 * @see {@link UserMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserMini extends S.Opaque<UserMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...UserBase.fields,
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.optional),
    ...CreateCollaborationRequestBodyAccessibleByFieldFields.fields
  }).pipe($I.annotate("UserMini", { description: "The Box API's UserMini record, as box-node-sdk declares it." }))
) {}

export declare namespace UserMini {
  /**
   * Encoded representation of {@link UserMini}.
   *
   * @see {@link UserMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      UserBase.Encoded,
      EventSourceClassificationField.Encoded,
      CreateCollaborationRequestBodyAccessibleByFieldFields.Encoded {}
}

/**
 * The Box API's WebLinkMini record, as box-node-sdk declares it.
 *
 * @see {@link WebLinkMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebLinkMini extends S.Opaque<WebLinkMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this web link." })),
    type: S.suspend(
      (): S.ConstraintCodec<WebLinkBaseTypeField, WebLinkBaseTypeField.Encoded> => WebLinkBaseTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `web_link`." })),
    etag: S.String.pipe(
      S.annotateKey({ description: "The entity tag of this web link. Used with `If-Match` headers." }),
      S.optional
    ),
    ...FileFullRepresentationsEntriesInfoField.fields,
    url: S.String.pipe(S.optional),
    ...FileFields.fields
  }).pipe($I.annotate("WebLinkMini", { description: "The Box API's WebLinkMini record, as box-node-sdk declares it." }))
) {}

export declare namespace WebLinkMini {
  /**
   * Encoded representation of {@link WebLinkMini}.
   *
   * @see {@link WebLinkMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CopyFileRequestBodyParentField.Encoded,
      FileFullRepresentationsEntriesInfoField.Encoded,
      FileFields.Encoded {
    readonly type: WebLinkBaseTypeField.Encoded
    readonly etag?: string | undefined
  }
}

/**
 * The Box API's WebLinkSharedLinkPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link WebLinkSharedLinkPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebLinkSharedLinkPermissionsField extends S.Opaque<
  WebLinkSharedLinkPermissionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileSharedLinkPermissionsField.fields
  }).pipe(
    $I.annotate("WebLinkSharedLinkPermissionsField", {
      description: "The Box API's WebLinkSharedLinkPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace WebLinkSharedLinkPermissionsField {
  /**
   * Encoded representation of {@link WebLinkSharedLinkPermissionsField}.
   *
   * @see {@link WebLinkSharedLinkPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileSharedLinkPermissionsField.Encoded {}
}

/**
 * The Box API's ZipDownloadRequest record, as box-node-sdk declares it.
 *
 * @see {@link ZipDownloadRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipDownloadRequest extends S.Opaque<ZipDownloadRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.suspend(
      (): S.ConstraintCodec<ZipDownloadRequestItemsField, ZipDownloadRequestItemsField.Encoded> =>
        ZipDownloadRequestItemsField
    ).pipe(
      S.Array,
      S.annotateKey({ description: "A list of items to add to the `zip` archive. These can be folders or files." })
    ),
    downloadFileName: S.String.pipe(
      S.annotateKey({
        description:
          "The optional name of the `zip` archive. This name will be appended by the `.zip` file extension, for example `January Financials.zip`."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("ZipDownloadRequest", {
      description: "The Box API's ZipDownloadRequest record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ZipDownloadRequest {
  /**
   * Encoded representation of {@link ZipDownloadRequest}.
   *
   * @see {@link ZipDownloadRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly items: ReadonlyArray<ZipDownloadRequestItemsField.Encoded>
    readonly downloadFileName?: string | undefined
  }
}

/**
 * The Box API's AppItemEventSource record, as box-node-sdk declares it.
 *
 * @see {@link AppItemEventSource.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class AppItemEventSource extends S.Opaque<AppItemEventSource, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The id of the `AppItem`." })),
    type: S.suspend(
      (): S.ConstraintCodec<AppItemEventSourceTypeField, AppItemEventSourceTypeField.Encoded> =>
        AppItemEventSourceTypeField
    ).pipe(
      S.annotateKey({ description: "The type of the source that this event represents. Can only be `app_item`." })
    ),
    appItemType: S.String.pipe(S.annotateKey({ description: "The type of the `AppItem`." })),
    user: S.suspend((): S.ConstraintCodec<UserMini, UserMini.Encoded> => UserMini).pipe(S.optional),
    group: S.suspend((): S.ConstraintCodec<GroupMini, GroupMini.Encoded> => GroupMini).pipe(S.optional)
  }).pipe(
    $I.annotate("AppItemEventSource", {
      description: "The Box API's AppItemEventSource record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace AppItemEventSource {
  /**
   * Encoded representation of {@link AppItemEventSource}.
   *
   * @see {@link AppItemEventSource} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: AppItemEventSourceTypeField.Encoded
    readonly appItemType: string
    readonly user?: UserMini.Encoded | undefined
    readonly group?: GroupMini.Encoded | undefined
  }
}

/**
 * The fields Collaborations writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsFields2 extends S.Opaque<CollaborationsFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    ...RetentionPoliciesFields.fields,
    prevMarker: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "The marker for the start of the previous page of results." }),
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationsFields2", {
      description: "The fields Collaborations writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsFields2 {
  /**
   * Encoded representation of {@link CollaborationsFields2}.
   *
   * @see {@link CollaborationsFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends RetentionPoliciesFields.Encoded {
    readonly prevMarker?: string | null | undefined
  }
}

/**
 * The fields Event writes as other Box models do, declared once and spread into each.
 *
 * @see {@link EventFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventFields extends S.Opaque<EventFields, { readonly brand: unique symbol }>()(
  S.Struct({
    createdBy: S.suspend((): S.ConstraintCodec<UserMini, UserMini.Encoded> => UserMini).pipe(S.optional)
  }).pipe(
    $I.annotate("EventFields", {
      description: "The fields Event writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace EventFields {
  /**
   * Encoded representation of {@link EventFields}.
   *
   * @see {@link EventFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly createdBy?: UserMini.Encoded | undefined
  }
}

/**
 * The fields EventSource writes as other Box models do, declared once and spread into each.
 *
 * @see {@link EventSourceFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventSourceFields extends S.Opaque<EventSourceFields, { readonly brand: unique symbol }>()(
  S.Struct({
    ownedBy: S.suspend((): S.ConstraintCodec<UserMini, UserMini.Encoded> => UserMini).pipe(S.optional)
  }).pipe(
    $I.annotate("EventSourceFields", {
      description: "The fields EventSource writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace EventSourceFields {
  /**
   * Encoded representation of {@link EventSourceFields}.
   *
   * @see {@link EventSourceFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ownedBy?: UserMini.Encoded | undefined
  }
}

/**
 * The fields EventSource writes as other Box models do, declared once and spread into each.
 *
 * @see {@link EventSourceFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventSourceFields2 extends S.Opaque<EventSourceFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    parent: S.suspend((): S.ConstraintCodec<FolderMini, FolderMini.Encoded> => FolderMini).pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("EventSourceFields2", {
      description: "The fields EventSource writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace EventSourceFields2 {
  /**
   * Encoded representation of {@link EventSourceFields2}.
   *
   * @see {@link EventSourceFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly parent?: FolderMini.Encoded | null | undefined
  }
}

/**
 * The Box API's FileFullRepresentationsField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullRepresentationsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullRepresentationsField extends S.Opaque<
  FileFullRepresentationsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    entries: S.suspend(
      (): S.ConstraintCodec<FileFullRepresentationsEntriesField, FileFullRepresentationsEntriesField.Encoded> =>
        FileFullRepresentationsEntriesField
    ).pipe(S.Array, S.annotateKey({ description: "A list of files." }), S.optional)
  }).pipe(
    $I.annotate("FileFullRepresentationsField", {
      description: "The Box API's FileFullRepresentationsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullRepresentationsField {
  /**
   * Encoded representation of {@link FileFullRepresentationsField}.
   *
   * @see {@link FileFullRepresentationsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly entries?: ReadonlyArray<FileFullRepresentationsEntriesField.Encoded> | undefined
  }
}

/**
 * The Box API's FilePathCollectionField record, as box-node-sdk declares it.
 *
 * @see {@link FilePathCollectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FilePathCollectionField extends S.Opaque<FilePathCollectionField, { readonly brand: unique symbol }>()(
  S.Struct({
    totalCount: S.Finite.pipe(S.annotateKey({ description: "The number of folders in this list." })),
    entries: S.suspend((): S.ConstraintCodec<FolderMini, FolderMini.Encoded> => FolderMini).pipe(
      S.Array,
      S.annotateKey({ description: "The parent folders for this item." })
    )
  }).pipe(
    $I.annotate("FilePathCollectionField", {
      description: "The Box API's FilePathCollectionField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FilePathCollectionField {
  /**
   * Encoded representation of {@link FilePathCollectionField}.
   *
   * @see {@link FilePathCollectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly totalCount: number
    readonly entries: ReadonlyArray<FolderMini.Encoded>
  }
}

/**
 * The Box API's FileSharedLinkOneTimePasscodeField record, as box-node-sdk declares it.
 *
 * @see {@link FileSharedLinkOneTimePasscodeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileSharedLinkOneTimePasscodeField extends S.Opaque<
  FileSharedLinkOneTimePasscodeField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    mode: S.String.pipe(
      S.annotateKey({
        description:
          "The current OTP enforcement mode for the shared link. * `none` - OTP enforcement is turned off. The shared link is accessible without any one-time-passcode verification. * `open` - Any anonymous recipient can request a one-time-passcode to any email address and access the shared link after verifying it. Collaborators and registered Box users access the link without being prompted. * `allowlist` - Anonymous recipients can request a one-time-passcode only when they enter an email that matches an entry on the `allowlist`."
      })
    ),
    allowlist: S.suspend(
      (): S.ConstraintCodec<SharedLinkOtpAllowlistEntry, SharedLinkOtpAllowlistEntry.Encoded> =>
        SharedLinkOtpAllowlistEntry
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "The list of email and domain entries that are permitted to access the shared link when `mode` is `allowlist`. Anonymous users whose email matches an entry can request and verify a one-time-passcode. Because the entries carry recipient email addresses and the identity of the user who added them, this field is only returned to users with owner, co-owner, or editor access on the item. For viewer collaborators and below the field is omitted. An allowlist contains at most 1000 entries, matching the limit enforced when setting the allowlist on a shared link."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileSharedLinkOneTimePasscodeField", {
      description: "The Box API's FileSharedLinkOneTimePasscodeField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileSharedLinkOneTimePasscodeField {
  /**
   * Encoded representation of {@link FileSharedLinkOneTimePasscodeField}.
   *
   * @see {@link FileSharedLinkOneTimePasscodeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mode: string
    readonly allowlist?: ReadonlyArray<SharedLinkOtpAllowlistEntry.Encoded> | undefined
  }
}

/**
 * The Box API's Resource values, as box-node-sdk declares them.
 *
 * @see {@link Resource.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const Resource = S.Union([
  S.suspend((): S.ConstraintCodec<FolderMini, FolderMini.Encoded> => FolderMini),
  S.suspend((): S.ConstraintCodec<FileMini, FileMini.Encoded> => FileMini)
]).pipe($I.annotate("Resource", { description: "The Box API's Resource values, as box-node-sdk declares them." }))

export type Resource = typeof Resource.Type

export declare namespace Resource {
  /**
   * Encoded representation of {@link Resource}.
   *
   * @see {@link Resource} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FolderMini.Encoded | FileMini.Encoded
}

/**
 * The Box API's UploadFileRequestBodyAttributesField record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileRequestBodyAttributesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileRequestBodyAttributesField extends S.Opaque<
  UploadFileRequestBodyAttributesField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UploadFileRequestBodyAttributesFieldFields2.fields,
    parent: S.suspend(
      (): S.ConstraintCodec<
        UploadFileRequestBodyAttributesParentField,
        UploadFileRequestBodyAttributesParentField.Encoded
      > => UploadFileRequestBodyAttributesParentField
    ).pipe(S.annotateKey({ description: "The parent folder to upload the file to." })),
    ...UploadFileRequestBodyAttributesFieldFields.fields
  }).pipe(
    $I.annotate("UploadFileRequestBodyAttributesField", {
      description: "The Box API's UploadFileRequestBodyAttributesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileRequestBodyAttributesField {
  /**
   * Encoded representation of {@link UploadFileRequestBodyAttributesField}.
   *
   * @see {@link UploadFileRequestBodyAttributesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends UploadFileRequestBodyAttributesFieldFields2.Encoded, UploadFileRequestBodyAttributesFieldFields.Encoded {
    readonly parent: UploadFileRequestBodyAttributesParentField.Encoded
  }
}

/**
 * The Box API's UploadFileVersionOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UploadFileVersionOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadFileVersionOptionalsInput extends S.Opaque<
  UploadFileVersionOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<UploadFileVersionQueryParams, UploadFileVersionQueryParams.Encoded> =>
        UploadFileVersionQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<UploadFileVersionHeaders, UploadFileVersionHeaders.Encoded> => UploadFileVersionHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UploadFileVersionOptionalsInput", {
      description: "The Box API's UploadFileVersionOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadFileVersionOptionalsInput {
  /**
   * Encoded representation of {@link UploadFileVersionOptionalsInput}.
   *
   * @see {@link UploadFileVersionOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: UploadFileVersionQueryParams.Encoded | undefined
    readonly headers?: UploadFileVersionHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's UploadWithPreflightCheckOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UploadWithPreflightCheckOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadWithPreflightCheckOptionalsInput extends S.Opaque<
  UploadWithPreflightCheckOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<UploadWithPreflightCheckQueryParams, UploadWithPreflightCheckQueryParams.Encoded> =>
        UploadWithPreflightCheckQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<UploadWithPreflightCheckHeaders, UploadWithPreflightCheckHeaders.Encoded> =>
        UploadWithPreflightCheckHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UploadWithPreflightCheckOptionalsInput", {
      description: "The Box API's UploadWithPreflightCheckOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadWithPreflightCheckOptionalsInput {
  /**
   * Encoded representation of {@link UploadWithPreflightCheckOptionalsInput}.
   *
   * @see {@link UploadWithPreflightCheckOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: UploadWithPreflightCheckQueryParams.Encoded | undefined
    readonly headers?: UploadWithPreflightCheckHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's UploadWithPreflightCheckRequestBodyAttributesField record, as box-node-sdk declares it.
 *
 * @see {@link UploadWithPreflightCheckRequestBodyAttributesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadWithPreflightCheckRequestBodyAttributesField extends S.Opaque<
  UploadWithPreflightCheckRequestBodyAttributesField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UploadFileRequestBodyAttributesFieldFields2.fields,
    parent: S.suspend(
      (): S.ConstraintCodec<
        UploadWithPreflightCheckRequestBodyAttributesParentField,
        UploadWithPreflightCheckRequestBodyAttributesParentField.Encoded
      > => UploadWithPreflightCheckRequestBodyAttributesParentField
    ).pipe(S.annotateKey({ description: "The parent folder to upload the file to." })),
    ...UploadFileRequestBodyAttributesFieldFields.fields,
    ...UploadPartPlanFields.fields,
    size: S.Finite.pipe(S.annotateKey({ description: "The size of the file in bytes" }))
  }).pipe(
    $I.annotate("UploadWithPreflightCheckRequestBodyAttributesField", {
      description:
        "The Box API's UploadWithPreflightCheckRequestBodyAttributesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadWithPreflightCheckRequestBodyAttributesField {
  /**
   * Encoded representation of {@link UploadWithPreflightCheckRequestBodyAttributesField}.
   *
   * @see {@link UploadWithPreflightCheckRequestBodyAttributesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      UploadFileRequestBodyAttributesFieldFields2.Encoded,
      UploadFileRequestBodyAttributesFieldFields.Encoded,
      UploadPartPlanFields.Encoded {
    readonly parent: UploadWithPreflightCheckRequestBodyAttributesParentField.Encoded
  }
}

/**
 * The Box API's User record, as box-node-sdk declares it.
 *
 * @see {@link User.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class User extends S.Opaque<User, { readonly brand: unique symbol }>()(
  S.Struct({
    ...UserMini.fields,
    ...CollaborationFields.fields,
    language: S.String.pipe(S.optional),
    timezone: S.String.pipe(S.optional),
    ...CreateUserRequestBodyFields5.fields,
    spaceUsed: S.Finite.pipe(S.optional),
    maxUploadSize: S.Finite.pipe(S.optional),
    status: S.suspend((): S.ConstraintCodec<UserStatusField, UserStatusField.Encoded> => UserStatusField).pipe(
      S.optional
    ),
    ...CreateUserRequestBodyFields2.fields,
    avatarUrl: S.String.pipe(S.optional),
    notificationEmail: S.suspend(
      (): S.ConstraintCodec<UserNotificationEmailField, UserNotificationEmailField.Encoded> =>
        UserNotificationEmailField
    ).pipe(S.NullOr, S.optional)
  }).pipe($I.annotate("User", { description: "The Box API's User record, as box-node-sdk declares it." }))
) {}

export declare namespace User {
  /**
   * Encoded representation of {@link User}.
   *
   * @see {@link User} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      UserMini.Encoded,
      CollaborationFields.Encoded,
      CreateUserRequestBodyFields5.Encoded,
      CreateUserRequestBodyFields2.Encoded {
    readonly language?: string | undefined
    readonly timezone?: string | undefined
    readonly spaceUsed?: number | undefined
    readonly maxUploadSize?: number | undefined
    readonly status?: UserStatusField.Encoded | undefined
    readonly avatarUrl?: string | undefined
    readonly notificationEmail?: UserNotificationEmailField.Encoded | null | undefined
  }
}

/**
 * The Box API's EventSource record, as box-node-sdk declares it.
 *
 * @see {@link EventSource.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventSource extends S.Opaque<EventSource, { readonly brand: unique symbol }>()(
  S.Struct({
    itemType: S.suspend(
      (): S.ConstraintCodec<EventSourceItemTypeField, EventSourceItemTypeField.Encoded> => EventSourceItemTypeField
    ).pipe(
      S.annotateKey({ description: "The type of the item that the event represents. Can be `file` or `folder`." })
    ),
    itemId: S.String.pipe(S.annotateKey({ description: "The unique identifier that represents the item." })),
    itemName: S.String.pipe(S.annotateKey({ description: "The name of the item." })),
    classification: S.suspend(
      (): S.ConstraintCodec<EventSourceClassificationField, EventSourceClassificationField.Encoded> =>
        EventSourceClassificationField
    ).pipe(
      S.annotateKey({
        description:
          "The object containing classification information for the item that triggered the event. This field will not appear if the item does not have a classification set."
      }),
      S.optional
    ),
    ...EventSourceFields2.fields,
    ...EventSourceFields.fields
  }).pipe($I.annotate("EventSource", { description: "The Box API's EventSource record, as box-node-sdk declares it." }))
) {}

export declare namespace EventSource {
  /**
   * Encoded representation of {@link EventSource}.
   *
   * @see {@link EventSource} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventSourceFields2.Encoded, EventSourceFields.Encoded {
    readonly itemType: EventSourceItemTypeField.Encoded
    readonly itemId: string
    readonly itemName: string
    readonly classification?: EventSourceClassificationField.Encoded | undefined
  }
}

/**
 * The fields File writes as other Box models do, declared once and spread into each.
 *
 * @see {@link FileFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFields3 extends S.Opaque<FileFields3, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventFields.fields,
    modifiedBy: S.suspend((): S.ConstraintCodec<UserMini, UserMini.Encoded> => UserMini).pipe(S.optional)
  }).pipe(
    $I.annotate("FileFields3", {
      description: "The fields File writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace FileFields3 {
  /**
   * Encoded representation of {@link FileFields3}.
   *
   * @see {@link FileFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventFields.Encoded {
    readonly modifiedBy?: UserMini.Encoded | undefined
  }
}

/**
 * The Box API's FileFullLockField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullLockField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullLockField extends S.Opaque<FileFullLockField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this lock." }), S.optional),
    type: S.suspend(
      (): S.ConstraintCodec<FileFullLockTypeField, FileFullLockTypeField.Encoded> => FileFullLockTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `lock`." }), S.optional),
    ...EventFields.fields,
    ...EventFields2.fields,
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "The time this lock was created at." }),
      S.optional
    ),
    expiredAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "The time this lock is to expire at, which might be in the past." }),
      S.optional
    ),
    ...FileFullLockFieldFields.fields,
    isDownloadPrevented: S.Boolean.pipe(
      S.annotateKey({ description: "Whether or not the file can be downloaded while locked." }),
      S.optional
    ),
    appType: S.suspend(
      (): S.ConstraintCodec<FileFullLockAppTypeField, FileFullLockAppTypeField.Encoded> => FileFullLockAppTypeField
    ).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If the lock is managed by an application rather than a user, this field identifies the type of the application that holds the lock. This is an open enum and may be extended with additional values in the future."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullLockField", {
      description: "The Box API's FileFullLockField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullLockField {
  /**
   * Encoded representation of {@link FileFullLockField}.
   *
   * @see {@link FileFullLockField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      PreflightFileUploadCheckRequestBodyParentField.Encoded,
      EventFields.Encoded,
      EventFields2.Encoded,
      FileFullLockFieldFields.Encoded {
    readonly type?: FileFullLockTypeField.Encoded | undefined
    readonly expiredAt?: BoxSdkDateTime.Encoded | undefined
    readonly appType?: FileFullLockAppTypeField.Encoded | null | undefined
  }
}

/**
 * The Box API's FileSharedLinkField record, as box-node-sdk declares it.
 *
 * @see {@link FileSharedLinkField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileSharedLinkField extends S.Opaque<FileSharedLinkField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FileSharedLinkFieldFields.fields,
    access: S.suspend(
      (): S.ConstraintCodec<FileSharedLinkAccessField, FileSharedLinkAccessField.Encoded> => FileSharedLinkAccessField
    ).pipe(
      S.annotateKey({
        description:
          "The access level for this shared link. * `open` - provides access to this item to anyone with this link * `company` - only provides access to this item to people the same company * `collaborators` - only provides access to this item to people who are collaborators on this item If this field is omitted when creating the shared link, the access level will be set to the default access level specified by the enterprise admin."
      }),
      S.optional
    ),
    effectiveAccess: S.suspend(
      (): S.ConstraintCodec<FileSharedLinkEffectiveAccessField, FileSharedLinkEffectiveAccessField.Encoded> =>
        FileSharedLinkEffectiveAccessField
    ).pipe(
      S.annotateKey({
        description:
          "The effective access level for the shared link. This can be a more restrictive access level than the value in the `access` field when the enterprise settings restrict the allowed access levels."
      })
    ),
    effectivePermission: S.suspend(
      (): S.ConstraintCodec<FileSharedLinkEffectivePermissionField, FileSharedLinkEffectivePermissionField.Encoded> =>
        FileSharedLinkEffectivePermissionField
    ).pipe(
      S.annotateKey({
        description:
          "The effective permissions for this shared link. These result in the more restrictive combination of the share link permissions and the item permissions set by the administrator, the owner, and any ancestor item such as a folder."
      })
    ),
    ...FileSharedLinkFieldFields2.fields,
    permissions: S.suspend(
      (): S.ConstraintCodec<FileSharedLinkPermissionsField, FileSharedLinkPermissionsField.Encoded> =>
        FileSharedLinkPermissionsField
    ).pipe(
      S.annotateKey({
        description:
          "Defines if this link allows a user to preview, edit, and download an item. These permissions refer to the shared link only and do not supersede permissions applied to the item itself."
      }),
      S.optional
    ),
    ...FileSharedLinkFieldFields3.fields,
    oneTimePasscode: S.suspend(
      (): S.ConstraintCodec<FileSharedLinkOneTimePasscodeField, FileSharedLinkOneTimePasscodeField.Encoded> =>
        FileSharedLinkOneTimePasscodeField
    )
  }).pipe(
    $I.annotate("FileSharedLinkField", {
      description: "The Box API's FileSharedLinkField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileSharedLinkField {
  /**
   * Encoded representation of {@link FileSharedLinkField}.
   *
   * @see {@link FileSharedLinkField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends FileSharedLinkFieldFields.Encoded, FileSharedLinkFieldFields2.Encoded, FileSharedLinkFieldFields3.Encoded {
    readonly access?: FileSharedLinkAccessField.Encoded | undefined
    readonly effectiveAccess: FileSharedLinkEffectiveAccessField.Encoded
    readonly effectivePermission: FileSharedLinkEffectivePermissionField.Encoded
    readonly permissions?: FileSharedLinkPermissionsField.Encoded | undefined
    readonly oneTimePasscode: FileSharedLinkOneTimePasscodeField.Encoded
  }
}

/**
 * The Box API's FolderPathCollectionField record, as box-node-sdk declares it.
 *
 * @see {@link FolderPathCollectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderPathCollectionField extends S.Opaque<FolderPathCollectionField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FilePathCollectionField.fields
  }).pipe(
    $I.annotate("FolderPathCollectionField", {
      description: "The Box API's FolderPathCollectionField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderPathCollectionField {
  /**
   * Encoded representation of {@link FolderPathCollectionField}.
   *
   * @see {@link FolderPathCollectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FilePathCollectionField.Encoded {}
}

/**
 * The Box API's FolderSharedLinkOneTimePasscodeField record, as box-node-sdk declares it.
 *
 * @see {@link FolderSharedLinkOneTimePasscodeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderSharedLinkOneTimePasscodeField extends S.Opaque<
  FolderSharedLinkOneTimePasscodeField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileSharedLinkOneTimePasscodeField.fields
  }).pipe(
    $I.annotate("FolderSharedLinkOneTimePasscodeField", {
      description: "The Box API's FolderSharedLinkOneTimePasscodeField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderSharedLinkOneTimePasscodeField {
  /**
   * Encoded representation of {@link FolderSharedLinkOneTimePasscodeField}.
   *
   * @see {@link FolderSharedLinkOneTimePasscodeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileSharedLinkOneTimePasscodeField.Encoded {}
}

/**
 * The fields Items writes as other Box models do, declared once and spread into each.
 *
 * @see {@link ItemsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ItemsFields extends S.Opaque<ItemsFields, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields2.fields,
    ...CollaborationsOffsetPaginatedFields4.fields,
    ...CollaborationsOffsetPaginatedFields5.fields
  }).pipe(
    $I.annotate("ItemsFields", {
      description: "The fields Items writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace ItemsFields {
  /**
   * Encoded representation of {@link ItemsFields}.
   *
   * @see {@link ItemsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CollaborationsFields2.Encoded,
      CollaborationsOffsetPaginatedFields4.Encoded,
      CollaborationsOffsetPaginatedFields5.Encoded {}
}

/**
 * The Box API's ResourceScope record, as box-node-sdk declares it.
 *
 * @see {@link ResourceScope.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ResourceScope extends S.Opaque<ResourceScope, { readonly brand: unique symbol }>()(
  S.Struct({
    scope: S.suspend(
      (): S.ConstraintCodec<ResourceScopeScopeField, ResourceScopeScopeField.Encoded> => ResourceScopeScopeField
    ).pipe(S.annotateKey({ description: "The scopes for the resource access." }), S.optional),
    object: S.suspend((): S.ConstraintCodec<Resource, Resource.Encoded> => Resource).pipe(S.optional)
  }).pipe(
    $I.annotate("ResourceScope", { description: "The Box API's ResourceScope record, as box-node-sdk declares it." })
  )
) {}

export declare namespace ResourceScope {
  /**
   * Encoded representation of {@link ResourceScope}.
   *
   * @see {@link ResourceScope} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly scope?: ResourceScopeScopeField.Encoded | undefined
    readonly object?: Resource.Encoded | undefined
  }
}

/**
 * The Box API's WebLinkPathCollectionField record, as box-node-sdk declares it.
 *
 * @see {@link WebLinkPathCollectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebLinkPathCollectionField extends S.Opaque<
  WebLinkPathCollectionField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FilePathCollectionField.fields
  }).pipe(
    $I.annotate("WebLinkPathCollectionField", {
      description: "The Box API's WebLinkPathCollectionField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace WebLinkPathCollectionField {
  /**
   * Encoded representation of {@link WebLinkPathCollectionField}.
   *
   * @see {@link WebLinkPathCollectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FilePathCollectionField.Encoded {}
}

/**
 * The Box API's WebLinkSharedLinkOneTimePasscodeField record, as box-node-sdk declares it.
 *
 * @see {@link WebLinkSharedLinkOneTimePasscodeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebLinkSharedLinkOneTimePasscodeField extends S.Opaque<
  WebLinkSharedLinkOneTimePasscodeField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileSharedLinkOneTimePasscodeField.fields
  }).pipe(
    $I.annotate("WebLinkSharedLinkOneTimePasscodeField", {
      description: "The Box API's WebLinkSharedLinkOneTimePasscodeField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace WebLinkSharedLinkOneTimePasscodeField {
  /**
   * Encoded representation of {@link WebLinkSharedLinkOneTimePasscodeField}.
   *
   * @see {@link WebLinkSharedLinkOneTimePasscodeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileSharedLinkOneTimePasscodeField.Encoded {}
}

/**
 * The Box API's File record, as box-node-sdk declares it.
 *
 * @see {@link File.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class File extends S.Opaque<File, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FileMini.fields,
    ...FileFields4.fields,
    ...FileFields5.fields,
    pathCollection: S.suspend(
      (): S.ConstraintCodec<FilePathCollectionField, FilePathCollectionField.Encoded> => FilePathCollectionField
    ).pipe(S.optional),
    ...CollaborationFields.fields,
    ...FileFields2.fields,
    ...FileFields3.fields,
    ...EventSourceFields.fields,
    sharedLink: S.suspend(
      (): S.ConstraintCodec<FileSharedLinkField, FileSharedLinkField.Encoded> => FileSharedLinkField
    ).pipe(S.NullOr, S.optional),
    ...EventSourceFields2.fields,
    itemStatus: S.suspend(
      (): S.ConstraintCodec<FileItemStatusField, FileItemStatusField.Encoded> => FileItemStatusField
    ).pipe(S.optional)
  }).pipe($I.annotate("File", { description: "The Box API's File record, as box-node-sdk declares it." }))
) {}

export declare namespace File {
  /**
   * Encoded representation of {@link File}.
   *
   * @see {@link File} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      FileMini.Encoded,
      FileFields4.Encoded,
      FileFields5.Encoded,
      CollaborationFields.Encoded,
      FileFields2.Encoded,
      FileFields3.Encoded,
      EventSourceFields.Encoded,
      EventSourceFields2.Encoded {
    readonly pathCollection?: FilePathCollectionField.Encoded | undefined
    readonly sharedLink?: FileSharedLinkField.Encoded | null | undefined
    readonly itemStatus?: FileItemStatusField.Encoded | undefined
  }
}

/**
 * The Box API's FileFullExpiringEmbedLinkField record, as box-node-sdk declares it.
 *
 * @see {@link FileFullExpiringEmbedLinkField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFullExpiringEmbedLinkField extends S.Opaque<
  FileFullExpiringEmbedLinkField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...DownloadFileQueryParamsFields.fields,
    accessToken: S.RedactedFromValue(S.String).pipe(
      S.annotateKey({ description: "The requested access token." }),
      S.optional
    ),
    expiresIn: S.Finite.pipe(
      S.annotateKey({ description: "The time in seconds by which this token will expire." }),
      S.optional
    ),
    tokenType: S.suspend(
      (): S.ConstraintCodec<FileFullExpiringEmbedLinkTokenTypeField, FileFullExpiringEmbedLinkTokenTypeField.Encoded> =>
        FileFullExpiringEmbedLinkTokenTypeField
    ).pipe(S.annotateKey({ description: "The type of access token returned." }), S.optional),
    restrictedTo: S.suspend((): S.ConstraintCodec<ResourceScope, ResourceScope.Encoded> => ResourceScope).pipe(
      S.Array,
      S.annotateKey({
        description:
          "The permissions that this access token permits, providing a list of resources (files, folders, etc) and the scopes permitted for each of those resources."
      }),
      S.optional
    ),
    ...FileFullRepresentationsEntriesInfoField.fields,
    url: S.String.pipe(
      S.annotateKey({
        description:
          "The actual expiring embed URL for this file, constructed from the file ID and access tokens specified in this object."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("FileFullExpiringEmbedLinkField", {
      description: "The Box API's FileFullExpiringEmbedLinkField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FileFullExpiringEmbedLinkField {
  /**
   * Encoded representation of {@link FileFullExpiringEmbedLinkField}.
   *
   * @see {@link FileFullExpiringEmbedLinkField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends DownloadFileQueryParamsFields.Encoded, FileFullRepresentationsEntriesInfoField.Encoded {
    readonly expiresIn?: number | undefined
    readonly tokenType?: FileFullExpiringEmbedLinkTokenTypeField.Encoded | undefined
    readonly restrictedTo?: ReadonlyArray<ResourceScope.Encoded> | undefined
  }
}

/**
 * The Box API's FolderSharedLinkField record, as box-node-sdk declares it.
 *
 * @see {@link FolderSharedLinkField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderSharedLinkField extends S.Opaque<FolderSharedLinkField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FileSharedLinkFieldFields.fields,
    access: S.suspend(
      (): S.ConstraintCodec<FolderSharedLinkAccessField, FolderSharedLinkAccessField.Encoded> =>
        FolderSharedLinkAccessField
    ).pipe(
      S.annotateKey({
        description:
          "The access level for this shared link. * `open` - provides access to this item to anyone with this link * `company` - only provides access to this item to people the same company * `collaborators` - only provides access to this item to people who are collaborators on this item If this field is omitted when creating the shared link, the access level will be set to the default access level specified by the enterprise admin."
      }),
      S.optional
    ),
    effectiveAccess: S.suspend(
      (): S.ConstraintCodec<FolderSharedLinkEffectiveAccessField, FolderSharedLinkEffectiveAccessField.Encoded> =>
        FolderSharedLinkEffectiveAccessField
    ).pipe(
      S.annotateKey({
        description:
          "The effective access level for the shared link. This can be a more restrictive access level than the value in the `access` field when the enterprise settings restrict the allowed access levels."
      })
    ),
    effectivePermission: S.suspend(
      (): S.ConstraintCodec<
        FolderSharedLinkEffectivePermissionField,
        FolderSharedLinkEffectivePermissionField.Encoded
      > => FolderSharedLinkEffectivePermissionField
    ).pipe(
      S.annotateKey({
        description:
          "The effective permissions for this shared link. These result in the more restrictive combination of the share link permissions and the item permissions set by the administrator, the owner, and any ancestor item such as a folder."
      })
    ),
    ...FileSharedLinkFieldFields2.fields,
    permissions: S.suspend(
      (): S.ConstraintCodec<FolderSharedLinkPermissionsField, FolderSharedLinkPermissionsField.Encoded> =>
        FolderSharedLinkPermissionsField
    ).pipe(
      S.annotateKey({
        description:
          "Defines if this link allows a user to preview, edit, and download an item. These permissions refer to the shared link only and do not supersede permissions applied to the item itself."
      }),
      S.optional
    ),
    ...FileSharedLinkFieldFields3.fields,
    oneTimePasscode: S.suspend(
      (): S.ConstraintCodec<FolderSharedLinkOneTimePasscodeField, FolderSharedLinkOneTimePasscodeField.Encoded> =>
        FolderSharedLinkOneTimePasscodeField
    )
  }).pipe(
    $I.annotate("FolderSharedLinkField", {
      description: "The Box API's FolderSharedLinkField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderSharedLinkField {
  /**
   * Encoded representation of {@link FolderSharedLinkField}.
   *
   * @see {@link FolderSharedLinkField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends FileSharedLinkFieldFields.Encoded, FileSharedLinkFieldFields2.Encoded, FileSharedLinkFieldFields3.Encoded {
    readonly access?: FolderSharedLinkAccessField.Encoded | undefined
    readonly effectiveAccess: FolderSharedLinkEffectiveAccessField.Encoded
    readonly effectivePermission: FolderSharedLinkEffectivePermissionField.Encoded
    readonly permissions?: FolderSharedLinkPermissionsField.Encoded | undefined
    readonly oneTimePasscode: FolderSharedLinkOneTimePasscodeField.Encoded
  }
}

/**
 * The Box API's WebLinkSharedLinkField record, as box-node-sdk declares it.
 *
 * @see {@link WebLinkSharedLinkField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebLinkSharedLinkField extends S.Opaque<WebLinkSharedLinkField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FileSharedLinkFieldFields.fields,
    access: S.suspend(
      (): S.ConstraintCodec<WebLinkSharedLinkAccessField, WebLinkSharedLinkAccessField.Encoded> =>
        WebLinkSharedLinkAccessField
    ).pipe(
      S.annotateKey({
        description:
          "The access level for this shared link. * `open` - provides access to this item to anyone with this link * `company` - only provides access to this item to people the same company * `collaborators` - only provides access to this item to people who are collaborators on this item If this field is omitted when creating the shared link, the access level will be set to the default access level specified by the enterprise admin."
      }),
      S.optional
    ),
    effectiveAccess: S.suspend(
      (): S.ConstraintCodec<WebLinkSharedLinkEffectiveAccessField, WebLinkSharedLinkEffectiveAccessField.Encoded> =>
        WebLinkSharedLinkEffectiveAccessField
    ).pipe(
      S.annotateKey({
        description:
          "The effective access level for the shared link. This can be a more restrictive access level than the value in the `access` field when the enterprise settings restrict the allowed access levels."
      })
    ),
    effectivePermission: S.suspend(
      (): S.ConstraintCodec<
        WebLinkSharedLinkEffectivePermissionField,
        WebLinkSharedLinkEffectivePermissionField.Encoded
      > => WebLinkSharedLinkEffectivePermissionField
    ).pipe(
      S.annotateKey({
        description:
          "The effective permissions for this shared link. These result in the more restrictive combination of the share link permissions and the item permissions set by the administrator, the owner, and any ancestor item such as a folder."
      })
    ),
    ...FileSharedLinkFieldFields2.fields,
    permissions: S.suspend(
      (): S.ConstraintCodec<WebLinkSharedLinkPermissionsField, WebLinkSharedLinkPermissionsField.Encoded> =>
        WebLinkSharedLinkPermissionsField
    ).pipe(
      S.annotateKey({
        description:
          "Defines if this link allows a user to preview, edit, and download an item. These permissions refer to the shared link only and do not supersede permissions applied to the item itself."
      }),
      S.optional
    ),
    ...FileSharedLinkFieldFields3.fields,
    oneTimePasscode: S.suspend(
      (): S.ConstraintCodec<WebLinkSharedLinkOneTimePasscodeField, WebLinkSharedLinkOneTimePasscodeField.Encoded> =>
        WebLinkSharedLinkOneTimePasscodeField
    )
  }).pipe(
    $I.annotate("WebLinkSharedLinkField", {
      description: "The Box API's WebLinkSharedLinkField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace WebLinkSharedLinkField {
  /**
   * Encoded representation of {@link WebLinkSharedLinkField}.
   *
   * @see {@link WebLinkSharedLinkField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends FileSharedLinkFieldFields.Encoded, FileSharedLinkFieldFields2.Encoded, FileSharedLinkFieldFields3.Encoded {
    readonly access?: WebLinkSharedLinkAccessField.Encoded | undefined
    readonly effectiveAccess: WebLinkSharedLinkEffectiveAccessField.Encoded
    readonly effectivePermission: WebLinkSharedLinkEffectivePermissionField.Encoded
    readonly permissions?: WebLinkSharedLinkPermissionsField.Encoded | undefined
    readonly oneTimePasscode: WebLinkSharedLinkOneTimePasscodeField.Encoded
  }
}

/**
 * The Box API's FileFull record, as box-node-sdk declares it.
 *
 * @see {@link FileFull.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FileFull extends S.Opaque<FileFull, { readonly brand: unique symbol }>()(
  S.Struct({
    ...File.fields,
    versionNumber: S.String.pipe(S.optional),
    commentCount: S.Finite.pipe(S.optional),
    permissions: S.suspend(
      (): S.ConstraintCodec<FileFullPermissionsField, FileFullPermissionsField.Encoded> => FileFullPermissionsField
    ).pipe(S.optional),
    ...FileFullFields2.fields,
    lock: S.suspend((): S.ConstraintCodec<FileFullLockField, FileFullLockField.Encoded> => FileFullLockField).pipe(
      S.NullOr,
      S.optional
    ),
    extension: S.String.pipe(S.optional),
    isPackage: S.Boolean.pipe(S.optional),
    expiringEmbedLink: S.suspend(
      (): S.ConstraintCodec<FileFullExpiringEmbedLinkField, FileFullExpiringEmbedLinkField.Encoded> =>
        FileFullExpiringEmbedLinkField
    ).pipe(S.optional),
    watermarkInfo: S.suspend(
      (): S.ConstraintCodec<FileFullWatermarkInfoField, FileFullWatermarkInfoField.Encoded> =>
        FileFullWatermarkInfoField
    ).pipe(S.optional),
    isAccessibleViaSharedLink: S.Boolean.pipe(S.optional),
    allowedInviteeRoles: S.suspend(
      (): S.ConstraintCodec<FileFullAllowedInviteeRolesField, FileFullAllowedInviteeRolesField.Encoded> =>
        FileFullAllowedInviteeRolesField
    ).pipe(S.Array, S.optional),
    isExternallyOwned: S.Boolean.pipe(S.optional),
    hasCollaborations: S.Boolean.pipe(S.optional),
    metadata: S.suspend(
      (): S.ConstraintCodec<FileFullMetadataField, FileFullMetadataField.Encoded> => FileFullMetadataField
    ).pipe(S.optional),
    ...CollaborationFields2.fields,
    representations: S.suspend(
      (): S.ConstraintCodec<FileFullRepresentationsField, FileFullRepresentationsField.Encoded> =>
        FileFullRepresentationsField
    ).pipe(S.optional),
    classification: S.suspend(
      (): S.ConstraintCodec<FileFullClassificationField, FileFullClassificationField.Encoded> =>
        FileFullClassificationField
    ).pipe(S.NullOr, S.optional),
    uploaderDisplayName: S.String.pipe(S.optional),
    dispositionAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    ),
    sharedLinkPermissionOptions: S.suspend(
      (): S.ConstraintCodec<
        FileFullSharedLinkPermissionOptionsField,
        FileFullSharedLinkPermissionOptionsField.Encoded
      > => FileFullSharedLinkPermissionOptionsField
    ).pipe(S.Array, S.NullOr, S.optional),
    isAssociatedWithAppItem: S.Boolean.pipe(S.optional),
    ...FileFullFields.fields,
    isDownloadAvailable: S.Boolean.pipe(S.optional),
    downloadUrl: S.String.pipe(S.optional),
    authenticatedDownloadUrl: S.String.pipe(S.optional),
    allowedSharedLinkAccessLevels: S.suspend(
      (): S.ConstraintCodec<
        FileFullAllowedSharedLinkAccessLevelsField,
        FileFullAllowedSharedLinkAccessLevelsField.Encoded
      > => FileFullAllowedSharedLinkAccessLevelsField
    ).pipe(S.Array, S.optional)
  }).pipe($I.annotate("FileFull", { description: "The Box API's FileFull record, as box-node-sdk declares it." }))
) {}

export declare namespace FileFull {
  /**
   * Encoded representation of {@link FileFull}.
   *
   * @see {@link FileFull} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends File.Encoded, FileFullFields2.Encoded, CollaborationFields2.Encoded, FileFullFields.Encoded {
    readonly versionNumber?: string | undefined
    readonly commentCount?: number | undefined
    readonly permissions?: FileFullPermissionsField.Encoded | undefined
    readonly lock?: FileFullLockField.Encoded | null | undefined
    readonly extension?: string | undefined
    readonly isPackage?: boolean | undefined
    readonly expiringEmbedLink?: FileFullExpiringEmbedLinkField.Encoded | undefined
    readonly watermarkInfo?: FileFullWatermarkInfoField.Encoded | undefined
    readonly isAccessibleViaSharedLink?: boolean | undefined
    readonly allowedInviteeRoles?: ReadonlyArray<FileFullAllowedInviteeRolesField.Encoded> | undefined
    readonly isExternallyOwned?: boolean | undefined
    readonly hasCollaborations?: boolean | undefined
    readonly metadata?: FileFullMetadataField.Encoded | undefined
    readonly representations?: FileFullRepresentationsField.Encoded | undefined
    readonly classification?: FileFullClassificationField.Encoded | null | undefined
    readonly uploaderDisplayName?: string | undefined
    readonly dispositionAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly sharedLinkPermissionOptions?:
      | ReadonlyArray<FileFullSharedLinkPermissionOptionsField.Encoded>
      | null
      | undefined
    readonly isAssociatedWithAppItem?: boolean | undefined
    readonly isDownloadAvailable?: boolean | undefined
    readonly downloadUrl?: string | undefined
    readonly authenticatedDownloadUrl?: string | undefined
    readonly allowedSharedLinkAccessLevels?:
      | ReadonlyArray<FileFullAllowedSharedLinkAccessLevelsField.Encoded>
      | undefined
  }
}

/**
 * The Box API's WebLink record, as box-node-sdk declares it.
 *
 * @see {@link WebLink.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebLink extends S.Opaque<WebLink, { readonly brand: unique symbol }>()(
  S.Struct({
    ...WebLinkMini.fields,
    parent: S.suspend((): S.ConstraintCodec<FolderMini, FolderMini.Encoded> => FolderMini).pipe(S.optional),
    ...FileFields4.fields,
    pathCollection: S.suspend(
      (): S.ConstraintCodec<WebLinkPathCollectionField, WebLinkPathCollectionField.Encoded> =>
        WebLinkPathCollectionField
    ).pipe(S.optional),
    ...CollaborationFields.fields,
    ...WebLinkFields.fields,
    ...FileFields3.fields,
    ...EventSourceFields.fields,
    sharedLink: S.suspend(
      (): S.ConstraintCodec<WebLinkSharedLinkField, WebLinkSharedLinkField.Encoded> => WebLinkSharedLinkField
    ).pipe(S.NullOr, S.optional),
    itemStatus: S.suspend(
      (): S.ConstraintCodec<WebLinkItemStatusField, WebLinkItemStatusField.Encoded> => WebLinkItemStatusField
    ).pipe(S.optional),
    ...FileFullFields.fields,
    allowedSharedLinkAccessLevels: S.suspend(
      (): S.ConstraintCodec<
        WebLinkAllowedSharedLinkAccessLevelsField,
        WebLinkAllowedSharedLinkAccessLevelsField.Encoded
      > => WebLinkAllowedSharedLinkAccessLevelsField
    ).pipe(S.Array, S.optional)
  }).pipe($I.annotate("WebLink", { description: "The Box API's WebLink record, as box-node-sdk declares it." }))
) {}

export declare namespace WebLink {
  /**
   * Encoded representation of {@link WebLink}.
   *
   * @see {@link WebLink} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      WebLinkMini.Encoded,
      FileFields4.Encoded,
      CollaborationFields.Encoded,
      WebLinkFields.Encoded,
      FileFields3.Encoded,
      EventSourceFields.Encoded,
      FileFullFields.Encoded {
    readonly parent?: FolderMini.Encoded | undefined
    readonly pathCollection?: WebLinkPathCollectionField.Encoded | undefined
    readonly sharedLink?: WebLinkSharedLinkField.Encoded | null | undefined
    readonly itemStatus?: WebLinkItemStatusField.Encoded | undefined
    readonly allowedSharedLinkAccessLevels?:
      | ReadonlyArray<WebLinkAllowedSharedLinkAccessLevelsField.Encoded>
      | undefined
  }
}

/**
 * The Box API's Files record, as box-node-sdk declares it.
 *
 * @see {@link Files.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Files extends S.Opaque<Files, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsOffsetPaginatedFields2.fields,
    totalCount: S.Finite.pipe(S.annotateKey({ description: "The number of files." }), S.optional),
    entries: S.suspend((): S.ConstraintCodec<FileFull, FileFull.Encoded> => FileFull).pipe(
      S.Array,
      S.annotateKey({ description: "A list of files." }),
      S.optional
    )
  }).pipe($I.annotate("Files", { description: "The Box API's Files record, as box-node-sdk declares it." }))
) {}

export declare namespace Files {
  /**
   * Encoded representation of {@link Files}.
   *
   * @see {@link Files} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsOffsetPaginatedFields2.Encoded {
    readonly entries?: ReadonlyArray<FileFull.Encoded> | undefined
  }
}

/**
 * The Box API's Item values, as box-node-sdk declares them.
 *
 * @see {@link Item.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const Item = S.Union([
  S.suspend((): S.ConstraintCodec<FileFull, FileFull.Encoded> => FileFull),
  S.suspend((): S.ConstraintCodec<FolderMini, FolderMini.Encoded> => FolderMini),
  S.suspend((): S.ConstraintCodec<WebLink, WebLink.Encoded> => WebLink)
]).pipe($I.annotate("Item", { description: "The Box API's Item values, as box-node-sdk declares them." }))

export type Item = typeof Item.Type

export declare namespace Item {
  /**
   * Encoded representation of {@link Item}.
   *
   * @see {@link Item} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FileFull.Encoded | FolderMini.Encoded | WebLink.Encoded
}

/**
 * The Box API's Items record, as box-node-sdk declares it.
 *
 * @see {@link Items.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Items extends S.Opaque<Items, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ItemsFields.fields,
    order: S.suspend((): S.ConstraintCodec<ItemsOrderField, ItemsOrderField.Encoded> => ItemsOrderField).pipe(
      S.Array,
      S.annotateKey({
        description:
          "The order by which items are returned. This field is only returned for calls that use offset-based pagination. For marker-based paginated APIs, this field will be omitted."
      }),
      S.optional
    ),
    entries: S.suspend((): S.ConstraintCodec<Item, Item.Encoded> => Item).pipe(
      S.Array,
      S.annotateKey({ description: "The items in this collection." }),
      S.optional
    )
  }).pipe($I.annotate("Items", { description: "The Box API's Items record, as box-node-sdk declares it." }))
) {}

export declare namespace Items {
  /**
   * Encoded representation of {@link Items}.
   *
   * @see {@link Items} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ItemsFields.Encoded {
    readonly order?: ReadonlyArray<ItemsOrderField.Encoded> | undefined
    readonly entries?: ReadonlyArray<Item.Encoded> | undefined
  }
}

/**
 * The Box API's Folder record, as box-node-sdk declares it.
 *
 * @see {@link Folder.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Folder extends S.Opaque<Folder, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FolderMini.fields,
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    ),
    modifiedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.optional
    ),
    ...FileFields4.fields,
    ...FileFields5.fields,
    pathCollection: S.suspend(
      (): S.ConstraintCodec<FolderPathCollectionField, FolderPathCollectionField.Encoded> => FolderPathCollectionField
    ).pipe(S.optional),
    ...FileFields3.fields,
    ...FileFields2.fields,
    ...EventSourceFields.fields,
    sharedLink: S.suspend(
      (): S.ConstraintCodec<FolderSharedLinkField, FolderSharedLinkField.Encoded> => FolderSharedLinkField
    ).pipe(S.NullOr, S.optional),
    folderUploadEmail: S.suspend(
      (): S.ConstraintCodec<FolderFolderUploadEmailField, FolderFolderUploadEmailField.Encoded> =>
        FolderFolderUploadEmailField
    ).pipe(S.NullOr, S.optional),
    ...EventSourceFields2.fields,
    itemStatus: S.suspend(
      (): S.ConstraintCodec<FolderItemStatusField, FolderItemStatusField.Encoded> => FolderItemStatusField
    ).pipe(S.optional),
    itemCollection: S.suspend((): S.ConstraintCodec<Items, Items.Encoded> => Items).pipe(S.optional)
  }).pipe($I.annotate("Folder", { description: "The Box API's Folder record, as box-node-sdk declares it." }))
) {}

export declare namespace Folder {
  /**
   * Encoded representation of {@link Folder}.
   *
   * @see {@link Folder} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      FolderMini.Encoded,
      FileFields4.Encoded,
      FileFields5.Encoded,
      FileFields3.Encoded,
      FileFields2.Encoded,
      EventSourceFields.Encoded,
      EventSourceFields2.Encoded {
    readonly createdAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly modifiedAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly pathCollection?: FolderPathCollectionField.Encoded | undefined
    readonly sharedLink?: FolderSharedLinkField.Encoded | null | undefined
    readonly folderUploadEmail?: FolderFolderUploadEmailField.Encoded | null | undefined
    readonly itemStatus?: FolderItemStatusField.Encoded | undefined
    readonly itemCollection?: Items.Encoded | undefined
  }
}

/**
 * The Box API's EventSourceResource values, as box-node-sdk declares them.
 *
 * @see {@link EventSourceResource.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const EventSourceResource = S.Union([
  S.suspend((): S.ConstraintCodec<User, User.Encoded> => User),
  S.suspend((): S.ConstraintCodec<EventSource, EventSource.Encoded> => EventSource),
  S.suspend((): S.ConstraintCodec<File, File.Encoded> => File),
  S.suspend((): S.ConstraintCodec<Folder, Folder.Encoded> => Folder),
  S.suspend((): S.ConstraintCodec<GenericSource, GenericSource.Encoded> => GenericSource),
  S.suspend((): S.ConstraintCodec<AppItemEventSource, AppItemEventSource.Encoded> => AppItemEventSource)
]).pipe(
  $I.annotate("EventSourceResource", {
    description: "The Box API's EventSourceResource values, as box-node-sdk declares them."
  })
)

export type EventSourceResource = typeof EventSourceResource.Type

export declare namespace EventSourceResource {
  /**
   * Encoded representation of {@link EventSourceResource}.
   *
   * @see {@link EventSourceResource} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | User.Encoded
    | EventSource.Encoded
    | File.Encoded
    | Folder.Encoded
    | GenericSource.Encoded
    | AppItemEventSource.Encoded
}

/**
 * The Box API's Event record, as box-node-sdk declares it.
 *
 * @see {@link Event.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Event extends S.Opaque<Event, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventFields3.fields,
    type: S.String.pipe(S.annotateKey({ description: "The value will always be `event`." }), S.optional),
    ...EventFields2.fields,
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "When the event object was created." }),
      S.optional
    ),
    recordedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "When the event object was recorded in database." }),
      S.optional
    ),
    eventId: S.String.pipe(
      S.annotateKey({ description: "The ID of the event object. You can use this to detect duplicate events." }),
      S.optional
    ),
    ...EventFields.fields,
    eventType: S.suspend(
      (): S.ConstraintCodec<EventEventTypeField, EventEventTypeField.Encoded> => EventEventTypeField
    ).pipe(S.optional),
    sessionId: S.String.pipe(
      S.annotateKey({
        description: "The session of the user that performed the action. Not all events will populate this attribute."
      }),
      S.optional
    ),
    source: S.suspend(
      (): S.ConstraintCodec<EventSourceResource, EventSourceResource.Encoded> => EventSourceResource
    ).pipe(S.optional),
    additionalDetails: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({
        description:
          "This object provides additional information about the event if available. This can include how a user performed an event as well as additional information to correlate an event to external KeySafe logs. Not all events have an `additional_details` object. This object is only available in the Enterprise Events."
      }),
      S.optional
    )
  }).pipe($I.annotate("Event", { description: "The Box API's Event record, as box-node-sdk declares it." }))
) {}

export declare namespace Event {
  /**
   * Encoded representation of {@link Event}.
   *
   * @see {@link Event} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventFields3.Encoded, EventFields2.Encoded, EventFields.Encoded {
    readonly recordedAt?: BoxSdkDateTime.Encoded | undefined
    readonly eventId?: string | undefined
    readonly eventType?: EventEventTypeField.Encoded | undefined
    readonly sessionId?: string | undefined
    readonly source?: EventSourceResource.Encoded | undefined
    readonly additionalDetails?: { readonly [x: string]: unknown } | undefined
  }
}

/**
 * The Box API's AppItemTypeField values, as box-node-sdk declares them.
 *
 * @see {@link AppItemTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const AppItemTypeField = S.Literal("app_item").pipe(
  $I.annotate("AppItemTypeField", {
    description: "The Box API's AppItemTypeField values, as box-node-sdk declares them."
  })
)

export type AppItemTypeField = typeof AppItemTypeField.Type

export declare namespace AppItemTypeField {
  /**
   * Encoded representation of {@link AppItemTypeField}.
   *
   * @see {@link AppItemTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "app_item"
}

/**
 * What box-node-sdk's avatars.deleteUserAvatar operation answers.
 *
 * @see {@link AvatarsDeleteUserAvatarSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const AvatarsDeleteUserAvatarSuccess = S.Undefined.pipe(
  $I.annotate("AvatarsDeleteUserAvatarSuccess", {
    description: "What box-node-sdk's avatars.deleteUserAvatar operation answers."
  })
)

export type AvatarsDeleteUserAvatarSuccess = typeof AvatarsDeleteUserAvatarSuccess.Type

export declare namespace AvatarsDeleteUserAvatarSuccess {
  /**
   * Encoded representation of {@link AvatarsDeleteUserAvatarSuccess}.
   *
   * @see {@link AvatarsDeleteUserAvatarSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * What box-node-sdk's chunkedUploads.deleteFileUploadSessionById operation answers.
 *
 * @see {@link ChunkedUploadsDeleteFileUploadSessionByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsDeleteFileUploadSessionByIdSuccess = S.Undefined.pipe(
  $I.annotate("ChunkedUploadsDeleteFileUploadSessionByIdSuccess", {
    description: "What box-node-sdk's chunkedUploads.deleteFileUploadSessionById operation answers."
  })
)

export type ChunkedUploadsDeleteFileUploadSessionByIdSuccess =
  typeof ChunkedUploadsDeleteFileUploadSessionByIdSuccess.Type

export declare namespace ChunkedUploadsDeleteFileUploadSessionByIdSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsDeleteFileUploadSessionByIdSuccess}.
   *
   * @see {@link ChunkedUploadsDeleteFileUploadSessionByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * What box-node-sdk's chunkedUploads.deleteFileUploadSessionByUrl operation answers.
 *
 * @see {@link ChunkedUploadsDeleteFileUploadSessionByUrlSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsDeleteFileUploadSessionByUrlSuccess = S.Undefined.pipe(
  $I.annotate("ChunkedUploadsDeleteFileUploadSessionByUrlSuccess", {
    description: "What box-node-sdk's chunkedUploads.deleteFileUploadSessionByUrl operation answers."
  })
)

export type ChunkedUploadsDeleteFileUploadSessionByUrlSuccess =
  typeof ChunkedUploadsDeleteFileUploadSessionByUrlSuccess.Type

export declare namespace ChunkedUploadsDeleteFileUploadSessionByUrlSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsDeleteFileUploadSessionByUrlSuccess}.
   *
   * @see {@link ChunkedUploadsDeleteFileUploadSessionByUrlSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * The Box API's CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField record, as box-node-sdk declares it.
 *
 * @see {@link CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField extends S.Opaque<
  CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    enterpriseHasStrongPasswordRequiredForExternalUsers: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether or not the enterprise that owns the content requires a strong password to collaborate on the content, or enforces an exposed password detection for the external collaborators."
      }),
      S.optional
    ),
    userHasStrongPassword: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Whether or not the user has a strong and not exposed password set for their account. The field is `null` when a strong password is not required."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField", {
      description:
        "The Box API's CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField {
  /**
   * Encoded representation of {@link CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField}.
   *
   * @see {@link CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly enterpriseHasStrongPasswordRequiredForExternalUsers?: boolean | undefined
    readonly userHasStrongPassword?: boolean | null | undefined
  }
}

/**
 * The Box API's CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField record, as box-node-sdk declares it.
 *
 * @see {@link CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField extends S.Opaque<
  CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    enterpriseHasTwoFactorAuthEnabled: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether or not the enterprise that owns the content requires two-factor authentication to be enabled in order to collaborate on the content."
      }),
      S.optional
    ),
    userHasTwoFactorAuthenticationEnabled: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Whether or not the user has two-factor authentication enabled. The field is `null` when two-factor authentication is not required."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField", {
      description:
        "The Box API's CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField {
  /**
   * Encoded representation of {@link CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField}.
   *
   * @see {@link CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly enterpriseHasTwoFactorAuthEnabled?: boolean | undefined
    readonly userHasTwoFactorAuthenticationEnabled?: boolean | null | undefined
  }
}

/**
 * The fields Collaboration writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationFields3 extends S.Opaque<CollaborationFields3, { readonly brand: unique symbol }>()(
  S.Struct({
    isAccessOnly: S.Boolean.pipe(
      S.annotateKey({
        description:
          "If set to `true`, collaborators have access to shared items, but such items won't be visible in the All Files list. Additionally, collaborators won't see the path to the root folder for the shared item."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationFields3", {
      description: "The fields Collaboration writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationFields3 {
  /**
   * Encoded representation of {@link CollaborationFields3}.
   *
   * @see {@link CollaborationFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly isAccessOnly?: boolean | undefined
  }
}

/**
 * The values a literal list of box-node-sdk's CollaborationRoleField takes, declared once.
 *
 * @see {@link CollaborationRoleFieldValues.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CollaborationRoleFieldValues = LiteralKit([
  "editor",
  "viewer",
  "previewer",
  "uploader",
  "previewer uploader",
  "viewer uploader",
  "co-owner",
  "owner"
]).pipe(
  $I.annotate("CollaborationRoleFieldValues", {
    description: "The values a literal list of box-node-sdk's CollaborationRoleField takes, declared once."
  })
)

export type CollaborationRoleFieldValues = typeof CollaborationRoleFieldValues.Type

export declare namespace CollaborationRoleFieldValues {
  /**
   * Encoded representation of {@link CollaborationRoleFieldValues}.
   *
   * @see {@link CollaborationRoleFieldValues} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof CollaborationRoleFieldValues.literals)[number]
}

/**
 * The Box API's CollaborationStatusField values, as box-node-sdk declares them.
 *
 * @see {@link CollaborationStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CollaborationStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["accepted", "pending", "rejected"]),
  S.String
]).pipe(
  $I.annotate("CollaborationStatusField", {
    description: "The Box API's CollaborationStatusField values, as box-node-sdk declares them."
  })
)

export type CollaborationStatusField = typeof CollaborationStatusField.Type

export declare namespace CollaborationStatusField {
  /**
   * Encoded representation of {@link CollaborationStatusField}.
   *
   * @see {@link CollaborationStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "accepted" | "pending" | "rejected" | string
}

/**
 * The Box API's CollaborationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link CollaborationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CollaborationTypeField = S.Literal("collaboration").pipe(
  $I.annotate("CollaborationTypeField", {
    description: "The Box API's CollaborationTypeField values, as box-node-sdk declares them."
  })
)

export type CollaborationTypeField = typeof CollaborationTypeField.Type

export declare namespace CollaborationTypeField {
  /**
   * Encoded representation of {@link CollaborationTypeField}.
   *
   * @see {@link CollaborationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "collaboration"
}

/**
 * The fields CreateCollaborationQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateCollaborationQueryParamsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationQueryParamsFields extends S.Opaque<
  CreateCollaborationQueryParamsFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    notify: S.Boolean.pipe(S.optional)
  }).pipe(
    $I.annotate("CreateCollaborationQueryParamsFields", {
      description:
        "The fields CreateCollaborationQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateCollaborationQueryParamsFields {
  /**
   * Encoded representation of {@link CreateCollaborationQueryParamsFields}.
   *
   * @see {@link CreateCollaborationQueryParamsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly notify?: boolean | undefined
  }
}

/**
 * The Box API's CreateCollaborationRequestBodyAccessibleByTypeField values, as box-node-sdk declares them.
 *
 * @see {@link CreateCollaborationRequestBodyAccessibleByTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateCollaborationRequestBodyAccessibleByTypeField = LiteralKit(["user", "group"]).pipe(
  $I.annotate("CreateCollaborationRequestBodyAccessibleByTypeField", {
    description:
      "The Box API's CreateCollaborationRequestBodyAccessibleByTypeField values, as box-node-sdk declares them."
  })
)

export type CreateCollaborationRequestBodyAccessibleByTypeField =
  typeof CreateCollaborationRequestBodyAccessibleByTypeField.Type

export declare namespace CreateCollaborationRequestBodyAccessibleByTypeField {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyAccessibleByTypeField}.
   *
   * @see {@link CreateCollaborationRequestBodyAccessibleByTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof CreateCollaborationRequestBodyAccessibleByTypeField.literals)[number]
}

/**
 * The fields CreateCollaborationRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateCollaborationRequestBodyFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationRequestBodyFields2 extends S.Opaque<
  CreateCollaborationRequestBodyFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canViewPath: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Determines if the invited users can see the entire parent path to the associated folder. The user will not gain privileges in any parent folder and therefore can not see content the user is not collaborated on. Be aware that this meaningfully increases the time required to load the invitee's **All Files** page. We recommend you limit the number of collaborations with `can_view_path` enabled to 1,000 per user. Only an owner or co-owners can invite collaborators with a `can_view_path` of `true`. Only an owner can update `can_view_path` on existing collaborations. `can_view_path` can only be used for folder collaborations. When you delete a folder with `can_view_path=true`, collaborators may still see the parent path. For instructions on how to remove this, see [Even though a folder invited via can_view_path is deleted, the path remains displayed](https://support.box.com/hc/en-us/articles/37472814319891-Even-though-a-folder-invited-via-can-view-path-is-deleted-the-path-remains-displayed)."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateCollaborationRequestBodyFields2", {
      description:
        "The fields CreateCollaborationRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateCollaborationRequestBodyFields2 {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyFields2}.
   *
   * @see {@link CreateCollaborationRequestBodyFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly canViewPath?: boolean | undefined
  }
}

/**
 * The Box API's CreateCollaborationRequestBodyItemTypeField values, as box-node-sdk declares them.
 *
 * @see {@link CreateCollaborationRequestBodyItemTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateCollaborationRequestBodyItemTypeField = LiteralKit(["file", "folder"]).pipe(
  $I.annotate("CreateCollaborationRequestBodyItemTypeField", {
    description: "The Box API's CreateCollaborationRequestBodyItemTypeField values, as box-node-sdk declares them."
  })
)

export type CreateCollaborationRequestBodyItemTypeField = typeof CreateCollaborationRequestBodyItemTypeField.Type

export declare namespace CreateCollaborationRequestBodyItemTypeField {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyItemTypeField}.
   *
   * @see {@link CreateCollaborationRequestBodyItemTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof CreateCollaborationRequestBodyItemTypeField.literals)[number]
}

/**
 * The Box API's CreateCollaborationRequestBodyRoleField values, as box-node-sdk declares them.
 *
 * @see {@link CreateCollaborationRequestBodyRoleField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateCollaborationRequestBodyRoleField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["editor", "viewer", "previewer", "uploader", "previewer uploader", "viewer uploader", "co-owner"]),
  S.String
]).pipe(
  $I.annotate("CreateCollaborationRequestBodyRoleField", {
    description: "The Box API's CreateCollaborationRequestBodyRoleField values, as box-node-sdk declares them."
  })
)

export type CreateCollaborationRequestBodyRoleField = typeof CreateCollaborationRequestBodyRoleField.Type

export declare namespace CreateCollaborationRequestBodyRoleField {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyRoleField}.
   *
   * @see {@link CreateCollaborationRequestBodyRoleField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "editor"
    | "viewer"
    | "previewer"
    | "uploader"
    | "previewer uploader"
    | "viewer uploader"
    | "co-owner"
    | string
}

/**
 * The fields CreateFileUploadSessionCommitByUrlHeadersInput writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateFileUploadSessionCommitByUrlHeadersInputFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitByUrlHeadersInputFields2 extends S.Opaque<
  CreateFileUploadSessionCommitByUrlHeadersInputFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ifNoneMatch: S.String.pipe(
      S.annotateKey({
        description:
          "Ensures an item is only returned if it has changed. Pass in the item's last observed `etag` value into this header and the endpoint will fail with a `304 Not Modified` if the item has not changed since."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitByUrlHeadersInputFields2", {
      description:
        "The fields CreateFileUploadSessionCommitByUrlHeadersInput writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitByUrlHeadersInputFields2 {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitByUrlHeadersInputFields2}.
   *
   * @see {@link CreateFileUploadSessionCommitByUrlHeadersInputFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ifNoneMatch?: string | undefined
  }
}

/**
 * The fields CreateFileUploadSessionForExistingFileRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateFileUploadSessionForExistingFileRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionForExistingFileRequestBodyFields extends S.Opaque<
  CreateFileUploadSessionForExistingFileRequestBodyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileSize: S.Finite.pipe(S.annotateKey({ description: "The total number of bytes of the file to be uploaded." }))
  }).pipe(
    $I.annotate("CreateFileUploadSessionForExistingFileRequestBodyFields", {
      description:
        "The fields CreateFileUploadSessionForExistingFileRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateFileUploadSessionForExistingFileRequestBodyFields {
  /**
   * Encoded representation of {@link CreateFileUploadSessionForExistingFileRequestBodyFields}.
   *
   * @see {@link CreateFileUploadSessionForExistingFileRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileSize: number
  }
}

/**
 * The fields CreateFileUploadSessionRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateFileUploadSessionRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionRequestBodyFields extends S.Opaque<
  CreateFileUploadSessionRequestBodyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    folderId: S.String
  }).pipe(
    $I.annotate("CreateFileUploadSessionRequestBodyFields", {
      description:
        "The fields CreateFileUploadSessionRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateFileUploadSessionRequestBodyFields {
  /**
   * Encoded representation of {@link CreateFileUploadSessionRequestBodyFields}.
   *
   * @see {@link CreateFileUploadSessionRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly folderId: string
  }
}

/**
 * The Box API's CreateFolderRequestBodyFolderUploadEmailAccessField values, as box-node-sdk declares them.
 *
 * @see {@link CreateFolderRequestBodyFolderUploadEmailAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateFolderRequestBodyFolderUploadEmailAccessField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("CreateFolderRequestBodyFolderUploadEmailAccessField", {
    description:
      "The Box API's CreateFolderRequestBodyFolderUploadEmailAccessField values, as box-node-sdk declares them."
  })
)

export type CreateFolderRequestBodyFolderUploadEmailAccessField =
  typeof CreateFolderRequestBodyFolderUploadEmailAccessField.Type

export declare namespace CreateFolderRequestBodyFolderUploadEmailAccessField {
  /**
   * Encoded representation of {@link CreateFolderRequestBodyFolderUploadEmailAccessField}.
   *
   * @see {@link CreateFolderRequestBodyFolderUploadEmailAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "collaborators" | string
}

/**
 * The Box API's CreateFolderRequestBodySyncStateField values, as box-node-sdk declares them.
 *
 * @see {@link CreateFolderRequestBodySyncStateField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateFolderRequestBodySyncStateField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["synced", "not_synced", "partially_synced"]),
  S.String
]).pipe(
  $I.annotate("CreateFolderRequestBodySyncStateField", {
    description: "The Box API's CreateFolderRequestBodySyncStateField values, as box-node-sdk declares them."
  })
)

export type CreateFolderRequestBodySyncStateField = typeof CreateFolderRequestBodySyncStateField.Type

export declare namespace CreateFolderRequestBodySyncStateField {
  /**
   * Encoded representation of {@link CreateFolderRequestBodySyncStateField}.
   *
   * @see {@link CreateFolderRequestBodySyncStateField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "synced" | "not_synced" | "partially_synced" | string
}

/**
 * The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateUserRequestBodyFields4.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserRequestBodyFields4 extends S.Opaque<
  CreateUserRequestBodyFields4,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    externalAppUserId: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("CreateUserRequestBodyFields4", {
      description: "The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateUserRequestBodyFields4 {
  /**
   * Encoded representation of {@link CreateUserRequestBodyFields4}.
   *
   * @see {@link CreateUserRequestBodyFields4} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly externalAppUserId?: string | undefined
  }
}

/**
 * The Box API's CreateUserRequestBodyRoleField values, as box-node-sdk declares them.
 *
 * @see {@link CreateUserRequestBodyRoleField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateUserRequestBodyRoleField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["coadmin", "user"]),
  S.String
]).pipe(
  $I.annotate("CreateUserRequestBodyRoleField", {
    description: "The Box API's CreateUserRequestBodyRoleField values, as box-node-sdk declares them."
  })
)

export type CreateUserRequestBodyRoleField = typeof CreateUserRequestBodyRoleField.Type

export declare namespace CreateUserRequestBodyRoleField {
  /**
   * Encoded representation of {@link CreateUserRequestBodyRoleField}.
   *
   * @see {@link CreateUserRequestBodyRoleField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "coadmin" | "user" | string
}

/**
 * The Box API's CreateUserRequestBodyStatusField values, as box-node-sdk declares them.
 *
 * @see {@link CreateUserRequestBodyStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateUserRequestBodyStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["active", "inactive", "cannot_delete_edit", "cannot_delete_edit_upload"]),
  S.String
]).pipe(
  $I.annotate("CreateUserRequestBodyStatusField", {
    description: "The Box API's CreateUserRequestBodyStatusField values, as box-node-sdk declares them."
  })
)

export type CreateUserRequestBodyStatusField = typeof CreateUserRequestBodyStatusField.Type

export declare namespace CreateUserRequestBodyStatusField {
  /**
   * Encoded representation of {@link CreateUserRequestBodyStatusField}.
   *
   * @see {@link CreateUserRequestBodyStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "active" | "inactive" | "cannot_delete_edit" | "cannot_delete_edit_upload" | string
}

/**
 * The Box API's CreateWebhookRequestBodyTargetTypeField values, as box-node-sdk declares them.
 *
 * @see {@link CreateWebhookRequestBodyTargetTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const CreateWebhookRequestBodyTargetTypeField = LiteralKit(["file", "folder"]).pipe(
  $I.annotate("CreateWebhookRequestBodyTargetTypeField", {
    description: "The Box API's CreateWebhookRequestBodyTargetTypeField values, as box-node-sdk declares them."
  })
)

export type CreateWebhookRequestBodyTargetTypeField = typeof CreateWebhookRequestBodyTargetTypeField.Type

export declare namespace CreateWebhookRequestBodyTargetTypeField {
  /**
   * Encoded representation of {@link CreateWebhookRequestBodyTargetTypeField}.
   *
   * @see {@link CreateWebhookRequestBodyTargetTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof CreateWebhookRequestBodyTargetTypeField.literals)[number]
}

/**
 * The Box API's DeleteFolderByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFolderByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFolderByIdQueryParams extends S.Opaque<
  DeleteFolderByIdQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    recursive: S.Boolean.pipe(
      S.annotateKey({
        description: "Delete a folder that is not empty by recursively deleting the folder and all of its content."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("DeleteFolderByIdQueryParams", {
      description: "The Box API's DeleteFolderByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFolderByIdQueryParams {
  /**
   * Encoded representation of {@link DeleteFolderByIdQueryParams}.
   *
   * @see {@link DeleteFolderByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly recursive?: boolean | undefined
  }
}

/**
 * What box-node-sdk's downloads.getDownloadFileUrl operation answers.
 *
 * @see {@link DownloadsGetDownloadFileUrlSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const DownloadsGetDownloadFileUrlSuccess = S.String.pipe(
  $I.annotate("DownloadsGetDownloadFileUrlSuccess", {
    description: "What box-node-sdk's downloads.getDownloadFileUrl operation answers."
  })
)

export type DownloadsGetDownloadFileUrlSuccess = typeof DownloadsGetDownloadFileUrlSuccess.Type

export declare namespace DownloadsGetDownloadFileUrlSuccess {
  /**
   * Encoded representation of {@link DownloadsGetDownloadFileUrlSuccess}.
   *
   * @see {@link DownloadsGetDownloadFileUrlSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * The fields Events writes as other Box models do, declared once and spread into each.
 *
 * @see {@link EventsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventsFields extends S.Opaque<EventsFields, { readonly brand: unique symbol }>()(
  S.Struct({
    chunkSize: S.Finite.pipe(S.optional)
  }).pipe(
    $I.annotate("EventsFields", {
      description: "The fields Events writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace EventsFields {
  /**
   * Encoded representation of {@link EventsFields}.
   *
   * @see {@link EventsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly chunkSize?: number | undefined
  }
}

/**
 * The Box API's EventsNextStreamPositionField values, as box-node-sdk declares them.
 *
 * @see {@link EventsNextStreamPositionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const EventsNextStreamPositionField = S.Union([S.String, S.Finite]).pipe(
  $I.annotate("EventsNextStreamPositionField", {
    description: "The Box API's EventsNextStreamPositionField values, as box-node-sdk declares them."
  })
)

export type EventsNextStreamPositionField = typeof EventsNextStreamPositionField.Type

export declare namespace EventsNextStreamPositionField {
  /**
   * Encoded representation of {@link EventsNextStreamPositionField}.
   *
   * @see {@link EventsNextStreamPositionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string | number
}

/**
 * What box-node-sdk's files.deleteFileById operation answers.
 *
 * @see {@link FilesDeleteFileByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FilesDeleteFileByIdSuccess = S.Undefined.pipe(
  $I.annotate("FilesDeleteFileByIdSuccess", {
    description: "What box-node-sdk's files.deleteFileById operation answers."
  })
)

export type FilesDeleteFileByIdSuccess = typeof FilesDeleteFileByIdSuccess.Type

export declare namespace FilesDeleteFileByIdSuccess {
  /**
   * Encoded representation of {@link FilesDeleteFileByIdSuccess}.
   *
   * @see {@link FilesDeleteFileByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * What box-node-sdk's files.getFileThumbnailUrl operation answers.
 *
 * @see {@link FilesGetFileThumbnailUrlSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FilesGetFileThumbnailUrlSuccess = S.String.pipe(
  $I.annotate("FilesGetFileThumbnailUrlSuccess", {
    description: "What box-node-sdk's files.getFileThumbnailUrl operation answers."
  })
)

export type FilesGetFileThumbnailUrlSuccess = typeof FilesGetFileThumbnailUrlSuccess.Type

export declare namespace FilesGetFileThumbnailUrlSuccess {
  /**
   * Encoded representation of {@link FilesGetFileThumbnailUrlSuccess}.
   *
   * @see {@link FilesGetFileThumbnailUrlSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * The Box API's FolderFullAllowedInviteeRolesField values, as box-node-sdk declares them.
 *
 * @see {@link FolderFullAllowedInviteeRolesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderFullAllowedInviteeRolesField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["editor", "viewer", "previewer", "uploader", "previewer uploader", "viewer uploader", "co-owner"]),
  S.String
]).pipe(
  $I.annotate("FolderFullAllowedInviteeRolesField", {
    description: "The Box API's FolderFullAllowedInviteeRolesField values, as box-node-sdk declares them."
  })
)

export type FolderFullAllowedInviteeRolesField = typeof FolderFullAllowedInviteeRolesField.Type

export declare namespace FolderFullAllowedInviteeRolesField {
  /**
   * Encoded representation of {@link FolderFullAllowedInviteeRolesField}.
   *
   * @see {@link FolderFullAllowedInviteeRolesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "editor"
    | "viewer"
    | "previewer"
    | "uploader"
    | "previewer uploader"
    | "viewer uploader"
    | "co-owner"
    | string
}

/**
 * The Box API's FolderFullAllowedSharedLinkAccessLevelsField values, as box-node-sdk declares them.
 *
 * @see {@link FolderFullAllowedSharedLinkAccessLevelsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderFullAllowedSharedLinkAccessLevelsField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("FolderFullAllowedSharedLinkAccessLevelsField", {
    description: "The Box API's FolderFullAllowedSharedLinkAccessLevelsField values, as box-node-sdk declares them."
  })
)

export type FolderFullAllowedSharedLinkAccessLevelsField = typeof FolderFullAllowedSharedLinkAccessLevelsField.Type

export declare namespace FolderFullAllowedSharedLinkAccessLevelsField {
  /**
   * Encoded representation of {@link FolderFullAllowedSharedLinkAccessLevelsField}.
   *
   * @see {@link FolderFullAllowedSharedLinkAccessLevelsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's FolderFullSyncStateField values, as box-node-sdk declares them.
 *
 * @see {@link FolderFullSyncStateField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const FolderFullSyncStateField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["synced", "not_synced", "partially_synced"]),
  S.String
]).pipe(
  $I.annotate("FolderFullSyncStateField", {
    description: "The Box API's FolderFullSyncStateField values, as box-node-sdk declares them."
  })
)

export type FolderFullSyncStateField = typeof FolderFullSyncStateField.Type

export declare namespace FolderFullSyncStateField {
  /**
   * Encoded representation of {@link FolderFullSyncStateField}.
   *
   * @see {@link FolderFullSyncStateField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "synced" | "not_synced" | "partially_synced" | string
}

/**
 * What box-node-sdk's folders.deleteFolderById operation answers.
 *
 * @see {@link FoldersDeleteFolderByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FoldersDeleteFolderByIdSuccess = S.Undefined.pipe(
  $I.annotate("FoldersDeleteFolderByIdSuccess", {
    description: "What box-node-sdk's folders.deleteFolderById operation answers."
  })
)

export type FoldersDeleteFolderByIdSuccess = typeof FoldersDeleteFolderByIdSuccess.Type

export declare namespace FoldersDeleteFolderByIdSuccess {
  /**
   * Encoded representation of {@link FoldersDeleteFolderByIdSuccess}.
   *
   * @see {@link FoldersDeleteFolderByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * The Box API's GetCollaborationsQueryParamsStatusField values, as box-node-sdk declares them.
 *
 * @see {@link GetCollaborationsQueryParamsStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetCollaborationsQueryParamsStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("pending"),
  S.String
]).pipe(
  $I.annotate("GetCollaborationsQueryParamsStatusField", {
    description: "The Box API's GetCollaborationsQueryParamsStatusField values, as box-node-sdk declares them."
  })
)

export type GetCollaborationsQueryParamsStatusField = typeof GetCollaborationsQueryParamsStatusField.Type

export declare namespace GetCollaborationsQueryParamsStatusField {
  /**
   * Encoded representation of {@link GetCollaborationsQueryParamsStatusField}.
   *
   * @see {@link GetCollaborationsQueryParamsStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "pending" | string
}

/**
 * The fields GetEnterpriseMetadataTemplatesQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetEnterpriseMetadataTemplatesQueryParamsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEnterpriseMetadataTemplatesQueryParamsFields extends S.Opaque<
  GetEnterpriseMetadataTemplatesQueryParamsFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    marker: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("GetEnterpriseMetadataTemplatesQueryParamsFields", {
      description:
        "The fields GetEnterpriseMetadataTemplatesQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetEnterpriseMetadataTemplatesQueryParamsFields {
  /**
   * Encoded representation of {@link GetEnterpriseMetadataTemplatesQueryParamsFields}.
   *
   * @see {@link GetEnterpriseMetadataTemplatesQueryParamsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly marker?: string | undefined
  }
}

/**
 * The Box API's GetEventsQueryParamsStreamTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GetEventsQueryParamsStreamTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetEventsQueryParamsStreamTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["all", "changes", "sync", "admin_logs", "admin_logs_streaming"]),
  S.String
]).pipe(
  $I.annotate("GetEventsQueryParamsStreamTypeField", {
    description: "The Box API's GetEventsQueryParamsStreamTypeField values, as box-node-sdk declares them."
  })
)

export type GetEventsQueryParamsStreamTypeField = typeof GetEventsQueryParamsStreamTypeField.Type

export declare namespace GetEventsQueryParamsStreamTypeField {
  /**
   * Encoded representation of {@link GetEventsQueryParamsStreamTypeField}.
   *
   * @see {@link GetEventsQueryParamsStreamTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "all" | "changes" | "sync" | "admin_logs" | "admin_logs_streaming" | string
}

/**
 * The Box API's GetFileThumbnailUrlExtension values, as box-node-sdk declares them.
 *
 * @see {@link GetFileThumbnailUrlExtension.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetFileThumbnailUrlExtension = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["png", "jpg"]),
  S.String
]).pipe(
  $I.annotate("GetFileThumbnailUrlExtension", {
    description: "The Box API's GetFileThumbnailUrlExtension values, as box-node-sdk declares them."
  })
)

export type GetFileThumbnailUrlExtension = typeof GetFileThumbnailUrlExtension.Type

export declare namespace GetFileThumbnailUrlExtension {
  /**
   * Encoded representation of {@link GetFileThumbnailUrlExtension}.
   *
   * @see {@link GetFileThumbnailUrlExtension} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "png" | "jpg" | string
}

/**
 * The Box API's GetFolderByIdQueryParamsDirectionField values, as box-node-sdk declares them.
 *
 * @see {@link GetFolderByIdQueryParamsDirectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetFolderByIdQueryParamsDirectionField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["ASC", "DESC"]),
  S.String
]).pipe(
  $I.annotate("GetFolderByIdQueryParamsDirectionField", {
    description: "The Box API's GetFolderByIdQueryParamsDirectionField values, as box-node-sdk declares them."
  })
)

export type GetFolderByIdQueryParamsDirectionField = typeof GetFolderByIdQueryParamsDirectionField.Type

export declare namespace GetFolderByIdQueryParamsDirectionField {
  /**
   * Encoded representation of {@link GetFolderByIdQueryParamsDirectionField}.
   *
   * @see {@link GetFolderByIdQueryParamsDirectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ASC" | "DESC" | string
}

/**
 * The Box API's GetFolderByIdQueryParamsSortField values, as box-node-sdk declares them.
 *
 * @see {@link GetFolderByIdQueryParamsSortField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetFolderByIdQueryParamsSortField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["id", "name", "date", "size"]),
  S.String
]).pipe(
  $I.annotate("GetFolderByIdQueryParamsSortField", {
    description: "The Box API's GetFolderByIdQueryParamsSortField values, as box-node-sdk declares them."
  })
)

export type GetFolderByIdQueryParamsSortField = typeof GetFolderByIdQueryParamsSortField.Type

export declare namespace GetFolderByIdQueryParamsSortField {
  /**
   * Encoded representation of {@link GetFolderByIdQueryParamsSortField}.
   *
   * @see {@link GetFolderByIdQueryParamsSortField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "id" | "name" | "date" | "size" | string
}

/**
 * The Box API's GetFolderItemsQueryParamsDirectionField values, as box-node-sdk declares them.
 *
 * @see {@link GetFolderItemsQueryParamsDirectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetFolderItemsQueryParamsDirectionField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["ASC", "DESC"]),
  S.String
]).pipe(
  $I.annotate("GetFolderItemsQueryParamsDirectionField", {
    description: "The Box API's GetFolderItemsQueryParamsDirectionField values, as box-node-sdk declares them."
  })
)

export type GetFolderItemsQueryParamsDirectionField = typeof GetFolderItemsQueryParamsDirectionField.Type

export declare namespace GetFolderItemsQueryParamsDirectionField {
  /**
   * Encoded representation of {@link GetFolderItemsQueryParamsDirectionField}.
   *
   * @see {@link GetFolderItemsQueryParamsDirectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ASC" | "DESC" | string
}

/**
 * The Box API's GetFolderItemsQueryParamsSortField values, as box-node-sdk declares them.
 *
 * @see {@link GetFolderItemsQueryParamsSortField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetFolderItemsQueryParamsSortField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["id", "name", "date", "size"]),
  S.String
]).pipe(
  $I.annotate("GetFolderItemsQueryParamsSortField", {
    description: "The Box API's GetFolderItemsQueryParamsSortField values, as box-node-sdk declares them."
  })
)

export type GetFolderItemsQueryParamsSortField = typeof GetFolderItemsQueryParamsSortField.Type

export declare namespace GetFolderItemsQueryParamsSortField {
  /**
   * Encoded representation of {@link GetFolderItemsQueryParamsSortField}.
   *
   * @see {@link GetFolderItemsQueryParamsSortField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "id" | "name" | "date" | "size" | string
}

/**
 * The Box API's GetFolderMetadataByIdScope values, as box-node-sdk declares them.
 *
 * @see {@link GetFolderMetadataByIdScope.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetFolderMetadataByIdScope = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["global", "enterprise"]),
  S.String
]).pipe(
  $I.annotate("GetFolderMetadataByIdScope", {
    description: "The Box API's GetFolderMetadataByIdScope values, as box-node-sdk declares them."
  })
)

export type GetFolderMetadataByIdScope = typeof GetFolderMetadataByIdScope.Type

export declare namespace GetFolderMetadataByIdScope {
  /**
   * Encoded representation of {@link GetFolderMetadataByIdScope}.
   *
   * @see {@link GetFolderMetadataByIdScope} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "global" | "enterprise" | string
}

/**
 * The Box API's GetFolderMetadataQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderMetadataQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderMetadataQueryParams extends S.Opaque<
  GetFolderMetadataQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    view: S.String.pipe(
      S.annotateKey({
        description:
          "Taxonomy field values are returned in `API view` by default, meaning the value is represented with a taxonomy node identifier. To retrieve the `Hydrated view`, where taxonomy values are represented with the full taxonomy node information, set this parameter to `hydrated`. This is the only supported value for this parameter."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetFolderMetadataQueryParams", {
      description: "The Box API's GetFolderMetadataQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderMetadataQueryParams {
  /**
   * Encoded representation of {@link GetFolderMetadataQueryParams}.
   *
   * @see {@link GetFolderMetadataQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly view?: string | undefined
  }
}

/**
 * The Box API's GetMetadataTemplateScope values, as box-node-sdk declares them.
 *
 * @see {@link GetMetadataTemplateScope.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetMetadataTemplateScope = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["global", "enterprise"]),
  S.String
]).pipe(
  $I.annotate("GetMetadataTemplateScope", {
    description: "The Box API's GetMetadataTemplateScope values, as box-node-sdk declares them."
  })
)

export type GetMetadataTemplateScope = typeof GetMetadataTemplateScope.Type

export declare namespace GetMetadataTemplateScope {
  /**
   * Encoded representation of {@link GetMetadataTemplateScope}.
   *
   * @see {@link GetMetadataTemplateScope} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "global" | "enterprise" | string
}

/**
 * The Box API's GetRetentionPoliciesQueryParamsPolicyTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GetRetentionPoliciesQueryParamsPolicyTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetRetentionPoliciesQueryParamsPolicyTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["finite", "indefinite"]),
  S.String
]).pipe(
  $I.annotate("GetRetentionPoliciesQueryParamsPolicyTypeField", {
    description: "The Box API's GetRetentionPoliciesQueryParamsPolicyTypeField values, as box-node-sdk declares them."
  })
)

export type GetRetentionPoliciesQueryParamsPolicyTypeField = typeof GetRetentionPoliciesQueryParamsPolicyTypeField.Type

export declare namespace GetRetentionPoliciesQueryParamsPolicyTypeField {
  /**
   * Encoded representation of {@link GetRetentionPoliciesQueryParamsPolicyTypeField}.
   *
   * @see {@link GetRetentionPoliciesQueryParamsPolicyTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "finite" | "indefinite" | string
}

/**
 * The Box API's GetRetentionPolicyAssignmentsQueryParamsTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GetRetentionPolicyAssignmentsQueryParamsTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetRetentionPolicyAssignmentsQueryParamsTypeField = LiteralKit([
  "folder",
  "enterprise",
  "metadata_template"
]).pipe(
  $I.annotate("GetRetentionPolicyAssignmentsQueryParamsTypeField", {
    description:
      "The Box API's GetRetentionPolicyAssignmentsQueryParamsTypeField values, as box-node-sdk declares them."
  })
)

export type GetRetentionPolicyAssignmentsQueryParamsTypeField =
  typeof GetRetentionPolicyAssignmentsQueryParamsTypeField.Type

export declare namespace GetRetentionPolicyAssignmentsQueryParamsTypeField {
  /**
   * Encoded representation of {@link GetRetentionPolicyAssignmentsQueryParamsTypeField}.
   *
   * @see {@link GetRetentionPolicyAssignmentsQueryParamsTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof GetRetentionPolicyAssignmentsQueryParamsTypeField.literals)[number]
}

/**
 * The Box API's GetUsersQueryParamsUserTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GetUsersQueryParamsUserTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const GetUsersQueryParamsUserTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["all", "managed", "external"]),
  S.String
]).pipe(
  $I.annotate("GetUsersQueryParamsUserTypeField", {
    description: "The Box API's GetUsersQueryParamsUserTypeField values, as box-node-sdk declares them."
  })
)

export type GetUsersQueryParamsUserTypeField = typeof GetUsersQueryParamsUserTypeField.Type

export declare namespace GetUsersQueryParamsUserTypeField {
  /**
   * Encoded representation of {@link GetUsersQueryParamsUserTypeField}.
   *
   * @see {@link GetUsersQueryParamsUserTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "all" | "managed" | "external" | string
}

/**
 * The fields MetadataBase writes as other Box models do, declared once and spread into each.
 *
 * @see {@link MetadataBaseFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataBaseFields extends S.Opaque<MetadataBaseFields, { readonly brand: unique symbol }>()(
  S.Struct({
    scope: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataBaseFields", {
      description: "The fields MetadataBase writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace MetadataBaseFields {
  /**
   * Encoded representation of {@link MetadataBaseFields}.
   *
   * @see {@link MetadataBaseFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly scope?: string | undefined
  }
}

/**
 * The fields MetadataCascadePolicy writes as other Box models do, declared once and spread into each.
 *
 * @see {@link MetadataCascadePolicyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataCascadePolicyFields extends S.Opaque<
  MetadataCascadePolicyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    templateKey: S.String.pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataCascadePolicyFields", {
      description: "The fields MetadataCascadePolicy writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace MetadataCascadePolicyFields {
  /**
   * Encoded representation of {@link MetadataCascadePolicyFields}.
   *
   * @see {@link MetadataCascadePolicyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly templateKey?: string | undefined
  }
}

/**
 * The Box API's MetadataCascadePolicyOwnerEnterpriseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link MetadataCascadePolicyOwnerEnterpriseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const MetadataCascadePolicyOwnerEnterpriseTypeField = S.Literal("enterprise").pipe(
  $I.annotate("MetadataCascadePolicyOwnerEnterpriseTypeField", {
    description: "The Box API's MetadataCascadePolicyOwnerEnterpriseTypeField values, as box-node-sdk declares them."
  })
)

export type MetadataCascadePolicyOwnerEnterpriseTypeField = typeof MetadataCascadePolicyOwnerEnterpriseTypeField.Type

export declare namespace MetadataCascadePolicyOwnerEnterpriseTypeField {
  /**
   * Encoded representation of {@link MetadataCascadePolicyOwnerEnterpriseTypeField}.
   *
   * @see {@link MetadataCascadePolicyOwnerEnterpriseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "enterprise"
}

/**
 * The Box API's MetadataCascadePolicyParentTypeField values, as box-node-sdk declares them.
 *
 * @see {@link MetadataCascadePolicyParentTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const MetadataCascadePolicyParentTypeField = S.Literal("folder").pipe(
  $I.annotate("MetadataCascadePolicyParentTypeField", {
    description: "The Box API's MetadataCascadePolicyParentTypeField values, as box-node-sdk declares them."
  })
)

export type MetadataCascadePolicyParentTypeField = typeof MetadataCascadePolicyParentTypeField.Type

export declare namespace MetadataCascadePolicyParentTypeField {
  /**
   * Encoded representation of {@link MetadataCascadePolicyParentTypeField}.
   *
   * @see {@link MetadataCascadePolicyParentTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "folder"
}

/**
 * The Box API's MetadataCascadePolicyTypeField values, as box-node-sdk declares them.
 *
 * @see {@link MetadataCascadePolicyTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const MetadataCascadePolicyTypeField = S.Literal("metadata_cascade_policy").pipe(
  $I.annotate("MetadataCascadePolicyTypeField", {
    description: "The Box API's MetadataCascadePolicyTypeField values, as box-node-sdk declares them."
  })
)

export type MetadataCascadePolicyTypeField = typeof MetadataCascadePolicyTypeField.Type

export declare namespace MetadataCascadePolicyTypeField {
  /**
   * Encoded representation of {@link MetadataCascadePolicyTypeField}.
   *
   * @see {@link MetadataCascadePolicyTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "metadata_cascade_policy"
}

/**
 * The fields MetadataTemplate writes as other Box models do, declared once and spread into each.
 *
 * @see {@link MetadataTemplateFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplateFields extends S.Opaque<MetadataTemplateFields, { readonly brand: unique symbol }>()(
  S.Struct({
    hidden: S.Boolean.pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataTemplateFields", {
      description: "The fields MetadataTemplate writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace MetadataTemplateFields {
  /**
   * Encoded representation of {@link MetadataTemplateFields}.
   *
   * @see {@link MetadataTemplateFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly hidden?: boolean | undefined
  }
}

/**
 * The fields MetadataTemplateFieldsField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link MetadataTemplateFieldsFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplateFieldsFieldFields extends S.Opaque<
  MetadataTemplateFieldsFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    key: S.String
  }).pipe(
    $I.annotate("MetadataTemplateFieldsFieldFields", {
      description:
        "The fields MetadataTemplateFieldsField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace MetadataTemplateFieldsFieldFields {
  /**
   * Encoded representation of {@link MetadataTemplateFieldsFieldFields}.
   *
   * @see {@link MetadataTemplateFieldsFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly key: string
  }
}

/**
 * The Box API's MetadataTemplateFieldsOptionsRulesField record, as box-node-sdk declares it.
 *
 * @see {@link MetadataTemplateFieldsOptionsRulesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplateFieldsOptionsRulesField extends S.Opaque<
  MetadataTemplateFieldsOptionsRulesField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    multiSelect: S.Boolean.pipe(
      S.annotateKey({ description: "Whether to allow users to select multiple values." }),
      S.optional
    ),
    selectableLevels: S.Finite.pipe(
      S.Array,
      S.annotateKey({
        description: "An array of integers defining which levels of the taxonomy are selectable by users."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("MetadataTemplateFieldsOptionsRulesField", {
      description: "The Box API's MetadataTemplateFieldsOptionsRulesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataTemplateFieldsOptionsRulesField {
  /**
   * Encoded representation of {@link MetadataTemplateFieldsOptionsRulesField}.
   *
   * @see {@link MetadataTemplateFieldsOptionsRulesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly multiSelect?: boolean | undefined
    readonly selectableLevels?: ReadonlyArray<number> | undefined
  }
}

/**
 * The Box API's MetadataTemplateFieldsTypeField values, as box-node-sdk declares them.
 *
 * @see {@link MetadataTemplateFieldsTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const MetadataTemplateFieldsTypeField = LiteralKit([
  "string",
  "float",
  "date",
  "enum",
  "multiSelect",
  "taxonomy",
  "integer"
]).pipe(
  $I.annotate("MetadataTemplateFieldsTypeField", {
    description: "The Box API's MetadataTemplateFieldsTypeField values, as box-node-sdk declares them."
  })
)

export type MetadataTemplateFieldsTypeField = typeof MetadataTemplateFieldsTypeField.Type

export declare namespace MetadataTemplateFieldsTypeField {
  /**
   * Encoded representation of {@link MetadataTemplateFieldsTypeField}.
   *
   * @see {@link MetadataTemplateFieldsTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof MetadataTemplateFieldsTypeField.literals)[number]
}

/**
 * The Box API's MetadataTemplateTypeField values, as box-node-sdk declares them.
 *
 * @see {@link MetadataTemplateTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const MetadataTemplateTypeField = S.Literal("metadata_template").pipe(
  $I.annotate("MetadataTemplateTypeField", {
    description: "The Box API's MetadataTemplateTypeField values, as box-node-sdk declares them."
  })
)

export type MetadataTemplateTypeField = typeof MetadataTemplateTypeField.Type

export declare namespace MetadataTemplateTypeField {
  /**
   * Encoded representation of {@link MetadataTemplateTypeField}.
   *
   * @see {@link MetadataTemplateTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "metadata_template"
}

/**
 * The fields RetentionPolicyAssignmentAssignedToField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link RetentionPolicyAssignmentAssignedToFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignmentAssignedToFieldFields extends S.Opaque<
  RetentionPolicyAssignmentAssignedToFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    id: S.String.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("RetentionPolicyAssignmentAssignedToFieldFields", {
      description:
        "The fields RetentionPolicyAssignmentAssignedToField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace RetentionPolicyAssignmentAssignedToFieldFields {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentAssignedToFieldFields}.
   *
   * @see {@link RetentionPolicyAssignmentAssignedToFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id?: string | null | undefined
  }
}

/**
 * The Box API's RetentionPolicyAssignmentAssignedToTypeField values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyAssignmentAssignedToTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyAssignmentAssignedToTypeField = LiteralKit([
  "folder",
  "enterprise",
  "metadata_template"
]).pipe(
  $I.annotate("RetentionPolicyAssignmentAssignedToTypeField", {
    description: "The Box API's RetentionPolicyAssignmentAssignedToTypeField values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyAssignmentAssignedToTypeField = typeof RetentionPolicyAssignmentAssignedToTypeField.Type

export declare namespace RetentionPolicyAssignmentAssignedToTypeField {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentAssignedToTypeField}.
   *
   * @see {@link RetentionPolicyAssignmentAssignedToTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof RetentionPolicyAssignmentAssignedToTypeField.literals)[number]
}

/**
 * The Box API's RetentionPolicyAssignmentCountsField record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicyAssignmentCountsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignmentCountsField extends S.Opaque<
  RetentionPolicyAssignmentCountsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    enterprise: S.Finite.pipe(
      S.annotateKey({ description: "The number of enterprise assignments this policy has. The maximum value is 1." }),
      S.optional
    ),
    folder: S.Finite.pipe(
      S.annotateKey({ description: "The number of folder assignments this policy has." }),
      S.optional
    ),
    metadataTemplate: S.Finite.pipe(
      S.annotateKey({ description: "The number of metadata template assignments this policy has." }),
      S.optional
    )
  }).pipe(
    $I.annotate("RetentionPolicyAssignmentCountsField", {
      description: "The Box API's RetentionPolicyAssignmentCountsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicyAssignmentCountsField {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentCountsField}.
   *
   * @see {@link RetentionPolicyAssignmentCountsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly enterprise?: number | undefined
    readonly folder?: number | undefined
    readonly metadataTemplate?: number | undefined
  }
}

/**
 * The Box API's RetentionPolicyAssignmentFilterFieldsField record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicyAssignmentFilterFieldsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignmentFilterFieldsField extends S.Opaque<
  RetentionPolicyAssignmentFilterFieldsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    field: S.String.pipe(S.NullOr, S.annotateKey({ description: "The metadata attribute key id." }), S.optional),
    value: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "The metadata attribute field id. For value, only enum and multiselect types are supported."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("RetentionPolicyAssignmentFilterFieldsField", {
      description: "The Box API's RetentionPolicyAssignmentFilterFieldsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicyAssignmentFilterFieldsField {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentFilterFieldsField}.
   *
   * @see {@link RetentionPolicyAssignmentFilterFieldsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly field?: string | null | undefined
    readonly value?: string | null | undefined
  }
}

/**
 * The Box API's RetentionPolicyAssignmentTypeField values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyAssignmentTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyAssignmentTypeField = S.Literal("retention_policy_assignment").pipe(
  $I.annotate("RetentionPolicyAssignmentTypeField", {
    description: "The Box API's RetentionPolicyAssignmentTypeField values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyAssignmentTypeField = typeof RetentionPolicyAssignmentTypeField.Type

export declare namespace RetentionPolicyAssignmentTypeField {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentTypeField}.
   *
   * @see {@link RetentionPolicyAssignmentTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "retention_policy_assignment"
}

/**
 * The Box API's RetentionPolicyBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyBaseTypeField = S.Literal("retention_policy").pipe(
  $I.annotate("RetentionPolicyBaseTypeField", {
    description: "The Box API's RetentionPolicyBaseTypeField values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyBaseTypeField = typeof RetentionPolicyBaseTypeField.Type

export declare namespace RetentionPolicyBaseTypeField {
  /**
   * Encoded representation of {@link RetentionPolicyBaseTypeField}.
   *
   * @see {@link RetentionPolicyBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "retention_policy"
}

/**
 * The Box API's RetentionPolicyMaxExtensionLengthResponseEnum values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyMaxExtensionLengthResponseEnum.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyMaxExtensionLengthResponseEnum = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("none"),
  S.String
]).pipe(
  $I.annotate("RetentionPolicyMaxExtensionLengthResponseEnum", {
    description: "The Box API's RetentionPolicyMaxExtensionLengthResponseEnum values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyMaxExtensionLengthResponseEnum = typeof RetentionPolicyMaxExtensionLengthResponseEnum.Type

export declare namespace RetentionPolicyMaxExtensionLengthResponseEnum {
  /**
   * Encoded representation of {@link RetentionPolicyMaxExtensionLengthResponseEnum}.
   *
   * @see {@link RetentionPolicyMaxExtensionLengthResponseEnum} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "none" | string
}

/**
 * The Box API's RetentionPolicyMiniDispositionActionField values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyMiniDispositionActionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyMiniDispositionActionField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["permanently_delete", "remove_retention"]),
  S.String
]).pipe(
  $I.annotate("RetentionPolicyMiniDispositionActionField", {
    description: "The Box API's RetentionPolicyMiniDispositionActionField values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyMiniDispositionActionField = typeof RetentionPolicyMiniDispositionActionField.Type

export declare namespace RetentionPolicyMiniDispositionActionField {
  /**
   * Encoded representation of {@link RetentionPolicyMiniDispositionActionField}.
   *
   * @see {@link RetentionPolicyMiniDispositionActionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "permanently_delete" | "remove_retention" | string
}

/**
 * The Box API's RetentionPolicyPolicyTypeField values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyPolicyTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyPolicyTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["finite", "indefinite"]),
  S.String
]).pipe(
  $I.annotate("RetentionPolicyPolicyTypeField", {
    description: "The Box API's RetentionPolicyPolicyTypeField values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyPolicyTypeField = typeof RetentionPolicyPolicyTypeField.Type

export declare namespace RetentionPolicyPolicyTypeField {
  /**
   * Encoded representation of {@link RetentionPolicyPolicyTypeField}.
   *
   * @see {@link RetentionPolicyPolicyTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "finite" | "indefinite" | string
}

/**
 * The Box API's RetentionPolicyRetentionTypeField values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyRetentionTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyRetentionTypeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["modifiable", "non_modifiable"]),
  S.String
]).pipe(
  $I.annotate("RetentionPolicyRetentionTypeField", {
    description: "The Box API's RetentionPolicyRetentionTypeField values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyRetentionTypeField = typeof RetentionPolicyRetentionTypeField.Type

export declare namespace RetentionPolicyRetentionTypeField {
  /**
   * Encoded representation of {@link RetentionPolicyRetentionTypeField}.
   *
   * @see {@link RetentionPolicyRetentionTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "modifiable" | "non_modifiable" | string
}

/**
 * The Box API's RetentionPolicyStatusField values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const RetentionPolicyStatusField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["active", "retired"]),
  S.String
]).pipe(
  $I.annotate("RetentionPolicyStatusField", {
    description: "The Box API's RetentionPolicyStatusField values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyStatusField = typeof RetentionPolicyStatusField.Type

export declare namespace RetentionPolicyStatusField {
  /**
   * Encoded representation of {@link RetentionPolicyStatusField}.
   *
   * @see {@link RetentionPolicyStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "active" | "retired" | string
}

/**
 * The Box API's SharedLinkOtpAllowlistEntryWritableTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SharedLinkOtpAllowlistEntryWritableTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SharedLinkOtpAllowlistEntryWritableTypeField = LiteralKit(["email", "domain"]).pipe(
  $I.annotate("SharedLinkOtpAllowlistEntryWritableTypeField", {
    description: "The Box API's SharedLinkOtpAllowlistEntryWritableTypeField values, as box-node-sdk declares them."
  })
)

export type SharedLinkOtpAllowlistEntryWritableTypeField = typeof SharedLinkOtpAllowlistEntryWritableTypeField.Type

export declare namespace SharedLinkOtpAllowlistEntryWritableTypeField {
  /**
   * Encoded representation of {@link SharedLinkOtpAllowlistEntryWritableTypeField}.
   *
   * @see {@link SharedLinkOtpAllowlistEntryWritableTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof SharedLinkOtpAllowlistEntryWritableTypeField.literals)[number]
}

/**
 * The Box API's SharedLinkOtpWritableAllowlistModeField values, as box-node-sdk declares them.
 *
 * @see {@link SharedLinkOtpWritableAllowlistModeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SharedLinkOtpWritableAllowlistModeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("allowlist"),
  S.String
]).pipe(
  $I.annotate("SharedLinkOtpWritableAllowlistModeField", {
    description: "The Box API's SharedLinkOtpWritableAllowlistModeField values, as box-node-sdk declares them."
  })
)

export type SharedLinkOtpWritableAllowlistModeField = typeof SharedLinkOtpWritableAllowlistModeField.Type

export declare namespace SharedLinkOtpWritableAllowlistModeField {
  /**
   * Encoded representation of {@link SharedLinkOtpWritableAllowlistModeField}.
   *
   * @see {@link SharedLinkOtpWritableAllowlistModeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "allowlist" | string
}

/**
 * The Box API's SharedLinkOtpWritableNoneModeField values, as box-node-sdk declares them.
 *
 * @see {@link SharedLinkOtpWritableNoneModeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SharedLinkOtpWritableNoneModeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("none"),
  S.String
]).pipe(
  $I.annotate("SharedLinkOtpWritableNoneModeField", {
    description: "The Box API's SharedLinkOtpWritableNoneModeField values, as box-node-sdk declares them."
  })
)

export type SharedLinkOtpWritableNoneModeField = typeof SharedLinkOtpWritableNoneModeField.Type

export declare namespace SharedLinkOtpWritableNoneModeField {
  /**
   * Encoded representation of {@link SharedLinkOtpWritableNoneModeField}.
   *
   * @see {@link SharedLinkOtpWritableNoneModeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "none" | string
}

/**
 * The Box API's SharedLinkOtpWritableOpenModeField values, as box-node-sdk declares them.
 *
 * @see {@link SharedLinkOtpWritableOpenModeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SharedLinkOtpWritableOpenModeField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  S.Literal("open"),
  S.String
]).pipe(
  $I.annotate("SharedLinkOtpWritableOpenModeField", {
    description: "The Box API's SharedLinkOtpWritableOpenModeField values, as box-node-sdk declares them."
  })
)

export type SharedLinkOtpWritableOpenModeField = typeof SharedLinkOtpWritableOpenModeField.Type

export declare namespace SharedLinkOtpWritableOpenModeField {
  /**
   * Encoded representation of {@link SharedLinkOtpWritableOpenModeField}.
   *
   * @see {@link SharedLinkOtpWritableOpenModeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | string
}

/**
 * The Box API's SignRequestCancelRequest record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestCancelRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCancelRequest extends S.Opaque<SignRequestCancelRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: S.String.pipe(
      S.annotateKey({ description: "An optional reason for cancelling the sign request." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestCancelRequest", {
      description: "The Box API's SignRequestCancelRequest record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestCancelRequest {
  /**
   * Encoded representation of {@link SignRequestCancelRequest}.
   *
   * @see {@link SignRequestCancelRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly reason?: string | undefined
  }
}

/**
 * The Box API's SignRequestCreateRequestSignatureColorField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestCreateRequestSignatureColorField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestCreateRequestSignatureColorField = S.Union([
  // literal-case: Box API values, sent and read as box-node-sdk writes them
  LiteralKit(["blue", "black", "red"]),
  S.String
]).pipe(
  $I.annotate("SignRequestCreateRequestSignatureColorField", {
    description: "The Box API's SignRequestCreateRequestSignatureColorField values, as box-node-sdk declares them."
  })
)

export type SignRequestCreateRequestSignatureColorField = typeof SignRequestCreateRequestSignatureColorField.Type

export declare namespace SignRequestCreateRequestSignatureColorField {
  /**
   * Encoded representation of {@link SignRequestCreateRequestSignatureColorField}.
   *
   * @see {@link SignRequestCreateRequestSignatureColorField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "blue" | "black" | "red" | string
}

/**
 * The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestCreateSignerFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateSignerFields extends S.Opaque<
  SignRequestCreateSignerFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    redirectUrl: S.String.pipe(S.NullOr, S.optional),
    declinedRedirectUrl: S.String.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("SignRequestCreateSignerFields", {
      description:
        "The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestCreateSignerFields {
  /**
   * Encoded representation of {@link SignRequestCreateSignerFields}.
   *
   * @see {@link SignRequestCreateSignerFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly redirectUrl?: string | null | undefined
    readonly declinedRedirectUrl?: string | null | undefined
  }
}

/**
 * The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestCreateSignerFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateSignerFields2 extends S.Opaque<
  SignRequestCreateSignerFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    isInPerson: S.Boolean.pipe(S.optional),
    order: S.Finite.pipe(S.annotateKey({ description: "Order of the signer." }), S.optional)
  }).pipe(
    $I.annotate("SignRequestCreateSignerFields2", {
      description:
        "The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestCreateSignerFields2 {
  /**
   * Encoded representation of {@link SignRequestCreateSignerFields2}.
   *
   * @see {@link SignRequestCreateSignerFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly isInPerson?: boolean | undefined
    readonly order?: number | undefined
  }
}

/**
 * The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestCreateSignerFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateSignerFields3 extends S.Opaque<
  SignRequestCreateSignerFields3,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    email: S.RedactedFromValue(S.String).pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("SignRequestCreateSignerFields3", {
      description:
        "The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestCreateSignerFields3 {
  /**
   * Encoded representation of {@link SignRequestCreateSignerFields3}.
   *
   * @see {@link SignRequestCreateSignerFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly email?: string | null | undefined
  }
}

/**
 * The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestCreateSignerFields4.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateSignerFields4 extends S.Opaque<
  SignRequestCreateSignerFields4,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    password: S.RedactedFromValue(S.String).pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("SignRequestCreateSignerFields4", {
      description:
        "The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestCreateSignerFields4 {
  /**
   * Encoded representation of {@link SignRequestCreateSignerFields4}.
   *
   * @see {@link SignRequestCreateSignerFields4} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly password?: string | null | undefined
  }
}

/**
 * The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestCreateSignerFields5.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateSignerFields5 extends S.Opaque<
  SignRequestCreateSignerFields5,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    loginRequired: S.Boolean.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("SignRequestCreateSignerFields5", {
      description:
        "The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestCreateSignerFields5 {
  /**
   * Encoded representation of {@link SignRequestCreateSignerFields5}.
   *
   * @see {@link SignRequestCreateSignerFields5} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly loginRequired?: boolean | null | undefined
  }
}

/**
 * The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestCreateSignerFields6.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateSignerFields6 extends S.Opaque<
  SignRequestCreateSignerFields6,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    signerGroupId: S.String.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("SignRequestCreateSignerFields6", {
      description:
        "The fields SignRequestCreateSigner writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestCreateSignerFields6 {
  /**
   * Encoded representation of {@link SignRequestCreateSignerFields6}.
   *
   * @see {@link SignRequestCreateSignerFields6} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly signerGroupId?: string | null | undefined
  }
}
