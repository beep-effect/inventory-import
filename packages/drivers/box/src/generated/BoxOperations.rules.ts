/**
 * The generated operations of the driver: the shape of every wrapped manager of box-node-sdk, and the function that
 * builds each operation over one runner.
 *
 * **Details**
 *
 * Generated from the installed box-node-sdk by the package's `generate` command: run the command again rather than
 * editing this module. An operation takes its payload as it is encoded, and the runner decodes it, calls the SDK with
 * the payload's fields in the order of the method's parameters, and decodes the answer.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import type { BoxError } from "../Box.errors.ts"
import * as M from "./BoxModels.schema.ts"

/**
 * One call of a generated operation, as the runner receives it.
 *
 * **Details**
 *
 * `parameters` names the payload's fields in the order the SDK method takes them; a field named
 * `cancellationToken` or `optionalsInput` is where the runner adds its own cancellation.
 *
 * @category models
 */
export interface BoxSdkCall<Success> {
  /** The SDK operation, as its manager and method. */
  readonly method: M.BoxMethodName
  /** The schema the payload is decoded with before the call. */
  readonly payloadSchema: S.ConstraintDecoder<object>
  /** The schema the SDK's answer is decoded with. */
  readonly successSchema: S.ConstraintDecoder<Success>
  /** The payload as the caller gave it. */
  readonly payload: unknown
  /** The payload's fields, in the order of the SDK method's parameters. */
  readonly parameters: ReadonlyArray<string>
}

/**
 * The runner every generated operation goes through: it decodes the payload, calls the SDK and decodes the answer.
 *
 * @category models
 */
export type BoxRunSdkCall = <Success>(call: BoxSdkCall<Success>) => Effect.Effect<Success, BoxError>

/**
 * The generated operations of each wrapped manager, by manager and method.
 *
 * @category services
 */
export interface BoxGeneratedOperations {
  readonly avatars: {
    readonly deleteUserAvatar: (
      payload: M.AvatarsDeleteUserAvatarPayload.Encoded
    ) => Effect.Effect<M.AvatarsDeleteUserAvatarSuccess, BoxError>
  }
  readonly chunkedUploads: {
    readonly createFileUploadSession: (
      payload: M.ChunkedUploadsCreateFileUploadSessionPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsCreateFileUploadSessionSuccess, BoxError>
    readonly createFileUploadSessionCommit: (
      payload: M.ChunkedUploadsCreateFileUploadSessionCommitPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsCreateFileUploadSessionCommitSuccess, BoxError>
    readonly createFileUploadSessionCommitByUrl: (
      payload: M.ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess, BoxError>
    readonly createFileUploadSessionForExistingFile: (
      payload: M.ChunkedUploadsCreateFileUploadSessionForExistingFilePayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess, BoxError>
    readonly createFileUploadSessionPlan: (
      payload: M.ChunkedUploadsCreateFileUploadSessionPlanPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsCreateFileUploadSessionPlanSuccess, BoxError>
    readonly createFileUploadSessionPlanByUrl: (
      payload: M.ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess, BoxError>
    readonly deleteFileUploadSessionById: (
      payload: M.ChunkedUploadsDeleteFileUploadSessionByIdPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsDeleteFileUploadSessionByIdSuccess, BoxError>
    readonly deleteFileUploadSessionByUrl: (
      payload: M.ChunkedUploadsDeleteFileUploadSessionByUrlPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsDeleteFileUploadSessionByUrlSuccess, BoxError>
    readonly getCachedUploadPart: (
      payload: M.ChunkedUploadsGetCachedUploadPartPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsGetCachedUploadPartSuccess, BoxError>
    readonly getFileUploadSessionById: (
      payload: M.ChunkedUploadsGetFileUploadSessionByIdPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsGetFileUploadSessionByIdSuccess, BoxError>
    readonly getFileUploadSessionByUrl: (
      payload: M.ChunkedUploadsGetFileUploadSessionByUrlPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsGetFileUploadSessionByUrlSuccess, BoxError>
    readonly getFileUploadSessionParts: (
      payload: M.ChunkedUploadsGetFileUploadSessionPartsPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsGetFileUploadSessionPartsSuccess, BoxError>
    readonly getFileUploadSessionPartsByUrl: (
      payload: M.ChunkedUploadsGetFileUploadSessionPartsByUrlPayload.Encoded
    ) => Effect.Effect<M.ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess, BoxError>
  }
  readonly downloads: {
    readonly getDownloadFileUrl: (
      payload: M.DownloadsGetDownloadFileUrlPayload.Encoded
    ) => Effect.Effect<M.DownloadsGetDownloadFileUrlSuccess, BoxError>
  }
  readonly events: {
    readonly getEvents: (payload: M.EventsGetEventsPayload.Encoded) => Effect.Effect<M.EventsGetEventsSuccess, BoxError>
    readonly getEventsWithLongPolling: (
      payload: M.EventsGetEventsWithLongPollingPayload.Encoded
    ) => Effect.Effect<M.EventsGetEventsWithLongPollingSuccess, BoxError>
  }
  readonly files: {
    readonly copyFile: (payload: M.FilesCopyFilePayload.Encoded) => Effect.Effect<M.FilesCopyFileSuccess, BoxError>
    readonly deleteFileById: (
      payload: M.FilesDeleteFileByIdPayload.Encoded
    ) => Effect.Effect<M.FilesDeleteFileByIdSuccess, BoxError>
    readonly getFileById: (
      payload: M.FilesGetFileByIdPayload.Encoded
    ) => Effect.Effect<M.FilesGetFileByIdSuccess, BoxError>
    readonly getFileThumbnailUrl: (
      payload: M.FilesGetFileThumbnailUrlPayload.Encoded
    ) => Effect.Effect<M.FilesGetFileThumbnailUrlSuccess, BoxError>
    readonly updateFileById: (
      payload: M.FilesUpdateFileByIdPayload.Encoded
    ) => Effect.Effect<M.FilesUpdateFileByIdSuccess, BoxError>
  }
  readonly folderMetadata: {
    readonly getFolderMetadata: (
      payload: M.FolderMetadataGetFolderMetadataPayload.Encoded
    ) => Effect.Effect<M.FolderMetadataGetFolderMetadataSuccess, BoxError>
    readonly getFolderMetadataById: (
      payload: M.FolderMetadataGetFolderMetadataByIdPayload.Encoded
    ) => Effect.Effect<M.FolderMetadataGetFolderMetadataByIdSuccess, BoxError>
  }
  readonly folders: {
    readonly copyFolder: (
      payload: M.FoldersCopyFolderPayload.Encoded
    ) => Effect.Effect<M.FoldersCopyFolderSuccess, BoxError>
    readonly createFolder: (
      payload: M.FoldersCreateFolderPayload.Encoded
    ) => Effect.Effect<M.FoldersCreateFolderSuccess, BoxError>
    readonly deleteFolderById: (
      payload: M.FoldersDeleteFolderByIdPayload.Encoded
    ) => Effect.Effect<M.FoldersDeleteFolderByIdSuccess, BoxError>
    readonly getFolderById: (
      payload: M.FoldersGetFolderByIdPayload.Encoded
    ) => Effect.Effect<M.FoldersGetFolderByIdSuccess, BoxError>
    readonly getFolderItems: (
      payload: M.FoldersGetFolderItemsPayload.Encoded
    ) => Effect.Effect<M.FoldersGetFolderItemsSuccess, BoxError>
    readonly updateFolderById: (
      payload: M.FoldersUpdateFolderByIdPayload.Encoded
    ) => Effect.Effect<M.FoldersUpdateFolderByIdSuccess, BoxError>
  }
  readonly listCollaborations: {
    readonly getCollaborations: (
      payload: M.ListCollaborationsGetCollaborationsPayload.Encoded
    ) => Effect.Effect<M.ListCollaborationsGetCollaborationsSuccess, BoxError>
    readonly getFileCollaborations: (
      payload: M.ListCollaborationsGetFileCollaborationsPayload.Encoded
    ) => Effect.Effect<M.ListCollaborationsGetFileCollaborationsSuccess, BoxError>
    readonly getFolderCollaborations: (
      payload: M.ListCollaborationsGetFolderCollaborationsPayload.Encoded
    ) => Effect.Effect<M.ListCollaborationsGetFolderCollaborationsSuccess, BoxError>
    readonly getGroupCollaborations: (
      payload: M.ListCollaborationsGetGroupCollaborationsPayload.Encoded
    ) => Effect.Effect<M.ListCollaborationsGetGroupCollaborationsSuccess, BoxError>
  }
  readonly metadataCascadePolicies: {
    readonly getMetadataCascadePolicies: (
      payload: M.MetadataCascadePoliciesGetMetadataCascadePoliciesPayload.Encoded
    ) => Effect.Effect<M.MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess, BoxError>
    readonly getMetadataCascadePolicyById: (
      payload: M.MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload.Encoded
    ) => Effect.Effect<M.MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess, BoxError>
  }
  readonly metadataTemplates: {
    readonly getEnterpriseMetadataTemplates: (
      payload: M.MetadataTemplatesGetEnterpriseMetadataTemplatesPayload.Encoded
    ) => Effect.Effect<M.MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess, BoxError>
    readonly getGlobalMetadataTemplates: (
      payload: M.MetadataTemplatesGetGlobalMetadataTemplatesPayload.Encoded
    ) => Effect.Effect<M.MetadataTemplatesGetGlobalMetadataTemplatesSuccess, BoxError>
    readonly getMetadataTemplate: (
      payload: M.MetadataTemplatesGetMetadataTemplatePayload.Encoded
    ) => Effect.Effect<M.MetadataTemplatesGetMetadataTemplateSuccess, BoxError>
    readonly getMetadataTemplateById: (
      payload: M.MetadataTemplatesGetMetadataTemplateByIdPayload.Encoded
    ) => Effect.Effect<M.MetadataTemplatesGetMetadataTemplateByIdSuccess, BoxError>
    readonly getMetadataTemplatesByInstanceId: (
      payload: M.MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload.Encoded
    ) => Effect.Effect<M.MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess, BoxError>
  }
  readonly retentionPolicies: {
    readonly getRetentionPolicies: (
      payload: M.RetentionPoliciesGetRetentionPoliciesPayload.Encoded
    ) => Effect.Effect<M.RetentionPoliciesGetRetentionPoliciesSuccess, BoxError>
    readonly getRetentionPolicyById: (
      payload: M.RetentionPoliciesGetRetentionPolicyByIdPayload.Encoded
    ) => Effect.Effect<M.RetentionPoliciesGetRetentionPolicyByIdSuccess, BoxError>
  }
  readonly retentionPolicyAssignments: {
    readonly getFilesUnderRetentionPolicyAssignment: (
      payload: M.RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload.Encoded
    ) => Effect.Effect<M.RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess, BoxError>
    readonly getRetentionPolicyAssignmentById: (
      payload: M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload.Encoded
    ) => Effect.Effect<M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess, BoxError>
    readonly getRetentionPolicyAssignments: (
      payload: M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload.Encoded
    ) => Effect.Effect<M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess, BoxError>
  }
  readonly signRequests: {
    readonly cancelSignRequest: (
      payload: M.SignRequestsCancelSignRequestPayload.Encoded
    ) => Effect.Effect<M.SignRequestsCancelSignRequestSuccess, BoxError>
    readonly createSignRequest: (
      payload: M.SignRequestsCreateSignRequestPayload.Encoded
    ) => Effect.Effect<M.SignRequestsCreateSignRequestSuccess, BoxError>
    readonly getSignRequestById: (
      payload: M.SignRequestsGetSignRequestByIdPayload.Encoded
    ) => Effect.Effect<M.SignRequestsGetSignRequestByIdSuccess, BoxError>
    readonly getSignRequests: (
      payload: M.SignRequestsGetSignRequestsPayload.Encoded
    ) => Effect.Effect<M.SignRequestsGetSignRequestsSuccess, BoxError>
    readonly resendSignRequest: (
      payload: M.SignRequestsResendSignRequestPayload.Encoded
    ) => Effect.Effect<M.SignRequestsResendSignRequestSuccess, BoxError>
  }
  readonly signTemplates: {
    readonly getSignTemplateById: (
      payload: M.SignTemplatesGetSignTemplateByIdPayload.Encoded
    ) => Effect.Effect<M.SignTemplatesGetSignTemplateByIdSuccess, BoxError>
    readonly getSignTemplates: (
      payload: M.SignTemplatesGetSignTemplatesPayload.Encoded
    ) => Effect.Effect<M.SignTemplatesGetSignTemplatesSuccess, BoxError>
  }
  readonly uploads: {
    readonly preflightFileUploadCheck: (
      payload: M.UploadsPreflightFileUploadCheckPayload.Encoded
    ) => Effect.Effect<M.UploadsPreflightFileUploadCheckSuccess, BoxError>
  }
  readonly userCollaborations: {
    readonly createCollaboration: (
      payload: M.UserCollaborationsCreateCollaborationPayload.Encoded
    ) => Effect.Effect<M.UserCollaborationsCreateCollaborationSuccess, BoxError>
    readonly deleteCollaborationById: (
      payload: M.UserCollaborationsDeleteCollaborationByIdPayload.Encoded
    ) => Effect.Effect<M.UserCollaborationsDeleteCollaborationByIdSuccess, BoxError>
    readonly getCollaborationById: (
      payload: M.UserCollaborationsGetCollaborationByIdPayload.Encoded
    ) => Effect.Effect<M.UserCollaborationsGetCollaborationByIdSuccess, BoxError>
    readonly updateCollaborationById: (
      payload: M.UserCollaborationsUpdateCollaborationByIdPayload.Encoded
    ) => Effect.Effect<M.UserCollaborationsUpdateCollaborationByIdSuccess, BoxError>
  }
  readonly users: {
    readonly createUser: (
      payload: M.UsersCreateUserPayload.Encoded
    ) => Effect.Effect<M.UsersCreateUserSuccess, BoxError>
    readonly deleteUserById: (
      payload: M.UsersDeleteUserByIdPayload.Encoded
    ) => Effect.Effect<M.UsersDeleteUserByIdSuccess, BoxError>
    readonly getUserById: (
      payload: M.UsersGetUserByIdPayload.Encoded
    ) => Effect.Effect<M.UsersGetUserByIdSuccess, BoxError>
    readonly getUserMe: (payload: M.UsersGetUserMePayload.Encoded) => Effect.Effect<M.UsersGetUserMeSuccess, BoxError>
    readonly getUsers: (payload: M.UsersGetUsersPayload.Encoded) => Effect.Effect<M.UsersGetUsersSuccess, BoxError>
    readonly updateUserById: (
      payload: M.UsersUpdateUserByIdPayload.Encoded
    ) => Effect.Effect<M.UsersUpdateUserByIdSuccess, BoxError>
  }
  readonly webhooks: {
    readonly createWebhook: (
      payload: M.WebhooksCreateWebhookPayload.Encoded
    ) => Effect.Effect<M.WebhooksCreateWebhookSuccess, BoxError>
    readonly deleteWebhookById: (
      payload: M.WebhooksDeleteWebhookByIdPayload.Encoded
    ) => Effect.Effect<M.WebhooksDeleteWebhookByIdSuccess, BoxError>
    readonly getWebhookById: (
      payload: M.WebhooksGetWebhookByIdPayload.Encoded
    ) => Effect.Effect<M.WebhooksGetWebhookByIdSuccess, BoxError>
    readonly getWebhooks: (
      payload: M.WebhooksGetWebhooksPayload.Encoded
    ) => Effect.Effect<M.WebhooksGetWebhooksSuccess, BoxError>
    readonly updateWebhookById: (
      payload: M.WebhooksUpdateWebhookByIdPayload.Encoded
    ) => Effect.Effect<M.WebhooksUpdateWebhookByIdSuccess, BoxError>
    readonly validateMessage: (
      payload: M.WebhooksValidateMessagePayload.Encoded
    ) => Effect.Effect<M.WebhooksValidateMessageSuccess, BoxError>
  }
  readonly zipDownloads: {
    readonly createZipDownload: (
      payload: M.ZipDownloadsCreateZipDownloadPayload.Encoded
    ) => Effect.Effect<M.ZipDownloadsCreateZipDownloadSuccess, BoxError>
    readonly getZipDownloadStatus: (
      payload: M.ZipDownloadsGetZipDownloadStatusPayload.Encoded
    ) => Effect.Effect<M.ZipDownloadsGetZipDownloadStatusSuccess, BoxError>
  }
}

/**
 * Builds every generated operation over one runner.
 *
 * @category constructors
 */
export const makeGeneratedOperations = (run: BoxRunSdkCall): BoxGeneratedOperations => ({
  avatars: {
    deleteUserAvatar: (payload) =>
      run({
        method: "avatars.deleteUserAvatar",
        payloadSchema: M.AvatarsDeleteUserAvatarPayload,
        successSchema: M.AvatarsDeleteUserAvatarSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      })
  },
  chunkedUploads: {
    createFileUploadSession: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSession",
        payloadSchema: M.ChunkedUploadsCreateFileUploadSessionPayload,
        successSchema: M.ChunkedUploadsCreateFileUploadSessionSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    createFileUploadSessionCommit: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionCommit",
        payloadSchema: M.ChunkedUploadsCreateFileUploadSessionCommitPayload,
        successSchema: M.ChunkedUploadsCreateFileUploadSessionCommitSuccess,
        payload,
        parameters: ["uploadSessionId", "requestBody", "headersInput", "optionalsInput"]
      }),
    createFileUploadSessionCommitByUrl: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionCommitByUrl",
        payloadSchema: M.ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload,
        successSchema: M.ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess,
        payload,
        parameters: ["url", "requestBody", "headersInput", "optionalsInput"]
      }),
    createFileUploadSessionForExistingFile: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionForExistingFile",
        payloadSchema: M.ChunkedUploadsCreateFileUploadSessionForExistingFilePayload,
        successSchema: M.ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess,
        payload,
        parameters: ["fileId", "requestBody", "optionalsInput"]
      }),
    createFileUploadSessionPlan: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionPlan",
        payloadSchema: M.ChunkedUploadsCreateFileUploadSessionPlanPayload,
        successSchema: M.ChunkedUploadsCreateFileUploadSessionPlanSuccess,
        payload,
        parameters: ["uploadSessionId", "requestBody", "optionalsInput"]
      }),
    createFileUploadSessionPlanByUrl: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionPlanByUrl",
        payloadSchema: M.ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload,
        successSchema: M.ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess,
        payload,
        parameters: ["url", "requestBody", "optionalsInput"]
      }),
    deleteFileUploadSessionById: (payload) =>
      run({
        method: "chunkedUploads.deleteFileUploadSessionById",
        payloadSchema: M.ChunkedUploadsDeleteFileUploadSessionByIdPayload,
        successSchema: M.ChunkedUploadsDeleteFileUploadSessionByIdSuccess,
        payload,
        parameters: ["uploadSessionId", "optionalsInput"]
      }),
    deleteFileUploadSessionByUrl: (payload) =>
      run({
        method: "chunkedUploads.deleteFileUploadSessionByUrl",
        payloadSchema: M.ChunkedUploadsDeleteFileUploadSessionByUrlPayload,
        successSchema: M.ChunkedUploadsDeleteFileUploadSessionByUrlSuccess,
        payload,
        parameters: ["url", "optionalsInput"]
      }),
    getCachedUploadPart: (payload) =>
      run({
        method: "chunkedUploads.getCachedUploadPart",
        payloadSchema: M.ChunkedUploadsGetCachedUploadPartPayload,
        successSchema: M.ChunkedUploadsGetCachedUploadPartSuccess,
        payload,
        parameters: ["planUrl", "offset", "size", "sha512"]
      }),
    getFileUploadSessionById: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionById",
        payloadSchema: M.ChunkedUploadsGetFileUploadSessionByIdPayload,
        successSchema: M.ChunkedUploadsGetFileUploadSessionByIdSuccess,
        payload,
        parameters: ["uploadSessionId", "optionalsInput"]
      }),
    getFileUploadSessionByUrl: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionByUrl",
        payloadSchema: M.ChunkedUploadsGetFileUploadSessionByUrlPayload,
        successSchema: M.ChunkedUploadsGetFileUploadSessionByUrlSuccess,
        payload,
        parameters: ["url", "optionalsInput"]
      }),
    getFileUploadSessionParts: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionParts",
        payloadSchema: M.ChunkedUploadsGetFileUploadSessionPartsPayload,
        successSchema: M.ChunkedUploadsGetFileUploadSessionPartsSuccess,
        payload,
        parameters: ["uploadSessionId", "optionalsInput"]
      }),
    getFileUploadSessionPartsByUrl: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionPartsByUrl",
        payloadSchema: M.ChunkedUploadsGetFileUploadSessionPartsByUrlPayload,
        successSchema: M.ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess,
        payload,
        parameters: ["url", "optionalsInput"]
      })
  },
  downloads: {
    getDownloadFileUrl: (payload) =>
      run({
        method: "downloads.getDownloadFileUrl",
        payloadSchema: M.DownloadsGetDownloadFileUrlPayload,
        successSchema: M.DownloadsGetDownloadFileUrlSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      })
  },
  events: {
    getEvents: (payload) =>
      run({
        method: "events.getEvents",
        payloadSchema: M.EventsGetEventsPayload,
        successSchema: M.EventsGetEventsSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getEventsWithLongPolling: (payload) =>
      run({
        method: "events.getEventsWithLongPolling",
        payloadSchema: M.EventsGetEventsWithLongPollingPayload,
        successSchema: M.EventsGetEventsWithLongPollingSuccess,
        payload,
        parameters: ["headersInput", "cancellationToken"]
      })
  },
  files: {
    copyFile: (payload) =>
      run({
        method: "files.copyFile",
        payloadSchema: M.FilesCopyFilePayload,
        successSchema: M.FilesCopyFileSuccess,
        payload,
        parameters: ["fileId", "requestBody", "optionalsInput"]
      }),
    deleteFileById: (payload) =>
      run({
        method: "files.deleteFileById",
        payloadSchema: M.FilesDeleteFileByIdPayload,
        successSchema: M.FilesDeleteFileByIdSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      }),
    getFileById: (payload) =>
      run({
        method: "files.getFileById",
        payloadSchema: M.FilesGetFileByIdPayload,
        successSchema: M.FilesGetFileByIdSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      }),
    getFileThumbnailUrl: (payload) =>
      run({
        method: "files.getFileThumbnailUrl",
        payloadSchema: M.FilesGetFileThumbnailUrlPayload,
        successSchema: M.FilesGetFileThumbnailUrlSuccess,
        payload,
        parameters: ["fileId", "extension", "optionalsInput"]
      }),
    updateFileById: (payload) =>
      run({
        method: "files.updateFileById",
        payloadSchema: M.FilesUpdateFileByIdPayload,
        successSchema: M.FilesUpdateFileByIdSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      })
  },
  folderMetadata: {
    getFolderMetadata: (payload) =>
      run({
        method: "folderMetadata.getFolderMetadata",
        payloadSchema: M.FolderMetadataGetFolderMetadataPayload,
        successSchema: M.FolderMetadataGetFolderMetadataSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getFolderMetadataById: (payload) =>
      run({
        method: "folderMetadata.getFolderMetadataById",
        payloadSchema: M.FolderMetadataGetFolderMetadataByIdPayload,
        successSchema: M.FolderMetadataGetFolderMetadataByIdSuccess,
        payload,
        parameters: ["folderId", "scope", "templateKey", "optionalsInput"]
      })
  },
  folders: {
    copyFolder: (payload) =>
      run({
        method: "folders.copyFolder",
        payloadSchema: M.FoldersCopyFolderPayload,
        successSchema: M.FoldersCopyFolderSuccess,
        payload,
        parameters: ["folderId", "requestBody", "optionalsInput"]
      }),
    createFolder: (payload) =>
      run({
        method: "folders.createFolder",
        payloadSchema: M.FoldersCreateFolderPayload,
        successSchema: M.FoldersCreateFolderSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteFolderById: (payload) =>
      run({
        method: "folders.deleteFolderById",
        payloadSchema: M.FoldersDeleteFolderByIdPayload,
        successSchema: M.FoldersDeleteFolderByIdSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getFolderById: (payload) =>
      run({
        method: "folders.getFolderById",
        payloadSchema: M.FoldersGetFolderByIdPayload,
        successSchema: M.FoldersGetFolderByIdSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getFolderItems: (payload) =>
      run({
        method: "folders.getFolderItems",
        payloadSchema: M.FoldersGetFolderItemsPayload,
        successSchema: M.FoldersGetFolderItemsSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    updateFolderById: (payload) =>
      run({
        method: "folders.updateFolderById",
        payloadSchema: M.FoldersUpdateFolderByIdPayload,
        successSchema: M.FoldersUpdateFolderByIdSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      })
  },
  listCollaborations: {
    getCollaborations: (payload) =>
      run({
        method: "listCollaborations.getCollaborations",
        payloadSchema: M.ListCollaborationsGetCollaborationsPayload,
        successSchema: M.ListCollaborationsGetCollaborationsSuccess,
        payload,
        parameters: ["queryParams", "optionalsInput"]
      }),
    getFileCollaborations: (payload) =>
      run({
        method: "listCollaborations.getFileCollaborations",
        payloadSchema: M.ListCollaborationsGetFileCollaborationsPayload,
        successSchema: M.ListCollaborationsGetFileCollaborationsSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      }),
    getFolderCollaborations: (payload) =>
      run({
        method: "listCollaborations.getFolderCollaborations",
        payloadSchema: M.ListCollaborationsGetFolderCollaborationsPayload,
        successSchema: M.ListCollaborationsGetFolderCollaborationsSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getGroupCollaborations: (payload) =>
      run({
        method: "listCollaborations.getGroupCollaborations",
        payloadSchema: M.ListCollaborationsGetGroupCollaborationsPayload,
        successSchema: M.ListCollaborationsGetGroupCollaborationsSuccess,
        payload,
        parameters: ["groupId", "optionalsInput"]
      })
  },
  metadataCascadePolicies: {
    getMetadataCascadePolicies: (payload) =>
      run({
        method: "metadataCascadePolicies.getMetadataCascadePolicies",
        payloadSchema: M.MetadataCascadePoliciesGetMetadataCascadePoliciesPayload,
        successSchema: M.MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess,
        payload,
        parameters: ["queryParams", "optionalsInput"]
      }),
    getMetadataCascadePolicyById: (payload) =>
      run({
        method: "metadataCascadePolicies.getMetadataCascadePolicyById",
        payloadSchema: M.MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload,
        successSchema: M.MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess,
        payload,
        parameters: ["metadataCascadePolicyId", "optionalsInput"]
      })
  },
  metadataTemplates: {
    getEnterpriseMetadataTemplates: (payload) =>
      run({
        method: "metadataTemplates.getEnterpriseMetadataTemplates",
        payloadSchema: M.MetadataTemplatesGetEnterpriseMetadataTemplatesPayload,
        successSchema: M.MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getGlobalMetadataTemplates: (payload) =>
      run({
        method: "metadataTemplates.getGlobalMetadataTemplates",
        payloadSchema: M.MetadataTemplatesGetGlobalMetadataTemplatesPayload,
        successSchema: M.MetadataTemplatesGetGlobalMetadataTemplatesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getMetadataTemplate: (payload) =>
      run({
        method: "metadataTemplates.getMetadataTemplate",
        payloadSchema: M.MetadataTemplatesGetMetadataTemplatePayload,
        successSchema: M.MetadataTemplatesGetMetadataTemplateSuccess,
        payload,
        parameters: ["scope", "templateKey", "optionalsInput"]
      }),
    getMetadataTemplateById: (payload) =>
      run({
        method: "metadataTemplates.getMetadataTemplateById",
        payloadSchema: M.MetadataTemplatesGetMetadataTemplateByIdPayload,
        successSchema: M.MetadataTemplatesGetMetadataTemplateByIdSuccess,
        payload,
        parameters: ["templateId", "optionalsInput"]
      }),
    getMetadataTemplatesByInstanceId: (payload) =>
      run({
        method: "metadataTemplates.getMetadataTemplatesByInstanceId",
        payloadSchema: M.MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload,
        successSchema: M.MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess,
        payload,
        parameters: ["queryParams", "optionalsInput"]
      })
  },
  retentionPolicies: {
    getRetentionPolicies: (payload) =>
      run({
        method: "retentionPolicies.getRetentionPolicies",
        payloadSchema: M.RetentionPoliciesGetRetentionPoliciesPayload,
        successSchema: M.RetentionPoliciesGetRetentionPoliciesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getRetentionPolicyById: (payload) =>
      run({
        method: "retentionPolicies.getRetentionPolicyById",
        payloadSchema: M.RetentionPoliciesGetRetentionPolicyByIdPayload,
        successSchema: M.RetentionPoliciesGetRetentionPolicyByIdSuccess,
        payload,
        parameters: ["retentionPolicyId", "optionalsInput"]
      })
  },
  retentionPolicyAssignments: {
    getFilesUnderRetentionPolicyAssignment: (payload) =>
      run({
        method: "retentionPolicyAssignments.getFilesUnderRetentionPolicyAssignment",
        payloadSchema: M.RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload,
        successSchema: M.RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess,
        payload,
        parameters: ["retentionPolicyAssignmentId", "optionalsInput"]
      }),
    getRetentionPolicyAssignmentById: (payload) =>
      run({
        method: "retentionPolicyAssignments.getRetentionPolicyAssignmentById",
        payloadSchema: M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload,
        successSchema: M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess,
        payload,
        parameters: ["retentionPolicyAssignmentId", "optionalsInput"]
      }),
    getRetentionPolicyAssignments: (payload) =>
      run({
        method: "retentionPolicyAssignments.getRetentionPolicyAssignments",
        payloadSchema: M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload,
        successSchema: M.RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess,
        payload,
        parameters: ["retentionPolicyId", "optionalsInput"]
      })
  },
  signRequests: {
    cancelSignRequest: (payload) =>
      run({
        method: "signRequests.cancelSignRequest",
        payloadSchema: M.SignRequestsCancelSignRequestPayload,
        successSchema: M.SignRequestsCancelSignRequestSuccess,
        payload,
        parameters: ["signRequestId", "optionalsInput"]
      }),
    createSignRequest: (payload) =>
      run({
        method: "signRequests.createSignRequest",
        payloadSchema: M.SignRequestsCreateSignRequestPayload,
        successSchema: M.SignRequestsCreateSignRequestSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    getSignRequestById: (payload) =>
      run({
        method: "signRequests.getSignRequestById",
        payloadSchema: M.SignRequestsGetSignRequestByIdPayload,
        successSchema: M.SignRequestsGetSignRequestByIdSuccess,
        payload,
        parameters: ["signRequestId", "optionalsInput"]
      }),
    getSignRequests: (payload) =>
      run({
        method: "signRequests.getSignRequests",
        payloadSchema: M.SignRequestsGetSignRequestsPayload,
        successSchema: M.SignRequestsGetSignRequestsSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    resendSignRequest: (payload) =>
      run({
        method: "signRequests.resendSignRequest",
        payloadSchema: M.SignRequestsResendSignRequestPayload,
        successSchema: M.SignRequestsResendSignRequestSuccess,
        payload,
        parameters: ["signRequestId", "optionalsInput"]
      })
  },
  signTemplates: {
    getSignTemplateById: (payload) =>
      run({
        method: "signTemplates.getSignTemplateById",
        payloadSchema: M.SignTemplatesGetSignTemplateByIdPayload,
        successSchema: M.SignTemplatesGetSignTemplateByIdSuccess,
        payload,
        parameters: ["templateId", "optionalsInput"]
      }),
    getSignTemplates: (payload) =>
      run({
        method: "signTemplates.getSignTemplates",
        payloadSchema: M.SignTemplatesGetSignTemplatesPayload,
        successSchema: M.SignTemplatesGetSignTemplatesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      })
  },
  uploads: {
    preflightFileUploadCheck: (payload) =>
      run({
        method: "uploads.preflightFileUploadCheck",
        payloadSchema: M.UploadsPreflightFileUploadCheckPayload,
        successSchema: M.UploadsPreflightFileUploadCheckSuccess,
        payload,
        parameters: ["requestBody", "headersInput", "cancellationToken"]
      })
  },
  userCollaborations: {
    createCollaboration: (payload) =>
      run({
        method: "userCollaborations.createCollaboration",
        payloadSchema: M.UserCollaborationsCreateCollaborationPayload,
        successSchema: M.UserCollaborationsCreateCollaborationSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteCollaborationById: (payload) =>
      run({
        method: "userCollaborations.deleteCollaborationById",
        payloadSchema: M.UserCollaborationsDeleteCollaborationByIdPayload,
        successSchema: M.UserCollaborationsDeleteCollaborationByIdSuccess,
        payload,
        parameters: ["collaborationId", "optionalsInput"]
      }),
    getCollaborationById: (payload) =>
      run({
        method: "userCollaborations.getCollaborationById",
        payloadSchema: M.UserCollaborationsGetCollaborationByIdPayload,
        successSchema: M.UserCollaborationsGetCollaborationByIdSuccess,
        payload,
        parameters: ["collaborationId", "optionalsInput"]
      }),
    updateCollaborationById: (payload) =>
      run({
        method: "userCollaborations.updateCollaborationById",
        payloadSchema: M.UserCollaborationsUpdateCollaborationByIdPayload,
        successSchema: M.UserCollaborationsUpdateCollaborationByIdSuccess,
        payload,
        parameters: ["collaborationId", "optionalsInput"]
      })
  },
  users: {
    createUser: (payload) =>
      run({
        method: "users.createUser",
        payloadSchema: M.UsersCreateUserPayload,
        successSchema: M.UsersCreateUserSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteUserById: (payload) =>
      run({
        method: "users.deleteUserById",
        payloadSchema: M.UsersDeleteUserByIdPayload,
        successSchema: M.UsersDeleteUserByIdSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      }),
    getUserById: (payload) =>
      run({
        method: "users.getUserById",
        payloadSchema: M.UsersGetUserByIdPayload,
        successSchema: M.UsersGetUserByIdSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      }),
    getUserMe: (payload) =>
      run({
        method: "users.getUserMe",
        payloadSchema: M.UsersGetUserMePayload,
        successSchema: M.UsersGetUserMeSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getUsers: (payload) =>
      run({
        method: "users.getUsers",
        payloadSchema: M.UsersGetUsersPayload,
        successSchema: M.UsersGetUsersSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    updateUserById: (payload) =>
      run({
        method: "users.updateUserById",
        payloadSchema: M.UsersUpdateUserByIdPayload,
        successSchema: M.UsersUpdateUserByIdSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      })
  },
  webhooks: {
    createWebhook: (payload) =>
      run({
        method: "webhooks.createWebhook",
        payloadSchema: M.WebhooksCreateWebhookPayload,
        successSchema: M.WebhooksCreateWebhookSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteWebhookById: (payload) =>
      run({
        method: "webhooks.deleteWebhookById",
        payloadSchema: M.WebhooksDeleteWebhookByIdPayload,
        successSchema: M.WebhooksDeleteWebhookByIdSuccess,
        payload,
        parameters: ["webhookId", "optionalsInput"]
      }),
    getWebhookById: (payload) =>
      run({
        method: "webhooks.getWebhookById",
        payloadSchema: M.WebhooksGetWebhookByIdPayload,
        successSchema: M.WebhooksGetWebhookByIdSuccess,
        payload,
        parameters: ["webhookId", "optionalsInput"]
      }),
    getWebhooks: (payload) =>
      run({
        method: "webhooks.getWebhooks",
        payloadSchema: M.WebhooksGetWebhooksPayload,
        successSchema: M.WebhooksGetWebhooksSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    updateWebhookById: (payload) =>
      run({
        method: "webhooks.updateWebhookById",
        payloadSchema: M.WebhooksUpdateWebhookByIdPayload,
        successSchema: M.WebhooksUpdateWebhookByIdSuccess,
        payload,
        parameters: ["webhookId", "optionalsInput"]
      }),
    validateMessage: (payload) =>
      run({
        method: "webhooks.validateMessage",
        payloadSchema: M.WebhooksValidateMessagePayload,
        successSchema: M.WebhooksValidateMessageSuccess,
        payload,
        parameters: ["body", "headers", "primaryKey", "optionalsInput"]
      })
  },
  zipDownloads: {
    createZipDownload: (payload) =>
      run({
        method: "zipDownloads.createZipDownload",
        payloadSchema: M.ZipDownloadsCreateZipDownloadPayload,
        successSchema: M.ZipDownloadsCreateZipDownloadSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    getZipDownloadStatus: (payload) =>
      run({
        method: "zipDownloads.getZipDownloadStatus",
        payloadSchema: M.ZipDownloadsGetZipDownloadStatusPayload,
        successSchema: M.ZipDownloadsGetZipDownloadStatusSuccess,
        payload,
        parameters: ["statusUrl", "optionalsInput"]
      })
  }
})
