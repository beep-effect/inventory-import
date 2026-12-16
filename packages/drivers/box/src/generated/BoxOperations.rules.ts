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
import type { BoxMethodName } from "./BoxModels.schema.ts"
import {
  AvatarsDeleteUserAvatarSuccess,
  ChunkedUploadsDeleteFileUploadSessionByIdSuccess,
  ChunkedUploadsDeleteFileUploadSessionByUrlSuccess,
  DownloadsGetDownloadFileUrlSuccess,
  FilesDeleteFileByIdSuccess,
  FilesGetFileThumbnailUrlSuccess,
  FoldersDeleteFolderByIdSuccess
} from "./BoxModels.schema.ts"
import {
  ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess,
  ChunkedUploadsCreateFileUploadSessionSuccess,
  ChunkedUploadsGetCachedUploadPartPayload,
  ChunkedUploadsGetCachedUploadPartSuccess,
  ChunkedUploadsGetFileUploadSessionByIdSuccess,
  ChunkedUploadsGetFileUploadSessionByUrlSuccess,
  EventsGetEventsWithLongPollingPayload,
  FolderMetadataGetFolderMetadataByIdSuccess,
  SignRequestsResendSignRequestSuccess,
  UploadsPreflightFileUploadCheckSuccess,
  UserCollaborationsDeleteCollaborationByIdSuccess,
  UsersDeleteUserByIdSuccess,
  WebhooksDeleteWebhookByIdSuccess,
  WebhooksValidateMessagePayload,
  WebhooksValidateMessageSuccess
} from "./BoxModels2.schema.ts"
import {
  AvatarsDeleteUserAvatarPayload,
  ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload,
  ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess,
  ChunkedUploadsCreateFileUploadSessionCommitPayload,
  ChunkedUploadsCreateFileUploadSessionCommitSuccess,
  ChunkedUploadsCreateFileUploadSessionForExistingFilePayload,
  ChunkedUploadsCreateFileUploadSessionPayload,
  ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload,
  ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess,
  ChunkedUploadsCreateFileUploadSessionPlanPayload,
  ChunkedUploadsCreateFileUploadSessionPlanSuccess,
  ChunkedUploadsDeleteFileUploadSessionByIdPayload,
  ChunkedUploadsDeleteFileUploadSessionByUrlPayload,
  ChunkedUploadsGetFileUploadSessionByIdPayload,
  ChunkedUploadsGetFileUploadSessionByUrlPayload,
  ChunkedUploadsGetFileUploadSessionPartsByUrlPayload,
  ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess,
  ChunkedUploadsGetFileUploadSessionPartsPayload,
  ChunkedUploadsGetFileUploadSessionPartsSuccess,
  DownloadsGetDownloadFileUrlPayload,
  EventsGetEventsPayload,
  EventsGetEventsSuccess,
  EventsGetEventsWithLongPollingSuccess,
  FilesCopyFilePayload,
  FilesCopyFileSuccess,
  FilesDeleteFileByIdPayload,
  FilesGetFileByIdPayload,
  FilesGetFileByIdSuccess,
  FilesGetFileThumbnailUrlPayload,
  FilesUpdateFileByIdPayload,
  FilesUpdateFileByIdSuccess,
  FolderMetadataGetFolderMetadataByIdPayload,
  FolderMetadataGetFolderMetadataPayload,
  FolderMetadataGetFolderMetadataSuccess,
  FoldersCopyFolderPayload,
  FoldersCopyFolderSuccess,
  FoldersCreateFolderPayload,
  FoldersCreateFolderSuccess,
  FoldersDeleteFolderByIdPayload,
  FoldersGetFolderByIdPayload,
  FoldersGetFolderByIdSuccess,
  FoldersGetFolderItemsPayload,
  FoldersGetFolderItemsSuccess,
  FoldersUpdateFolderByIdPayload,
  FoldersUpdateFolderByIdSuccess,
  ListCollaborationsGetCollaborationsPayload,
  ListCollaborationsGetCollaborationsSuccess,
  ListCollaborationsGetFileCollaborationsPayload,
  ListCollaborationsGetFileCollaborationsSuccess,
  ListCollaborationsGetFolderCollaborationsPayload,
  ListCollaborationsGetFolderCollaborationsSuccess,
  ListCollaborationsGetGroupCollaborationsPayload,
  ListCollaborationsGetGroupCollaborationsSuccess,
  MetadataCascadePoliciesGetMetadataCascadePoliciesPayload,
  MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess,
  MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload,
  MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess,
  MetadataTemplatesGetEnterpriseMetadataTemplatesPayload,
  MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess,
  MetadataTemplatesGetGlobalMetadataTemplatesPayload,
  MetadataTemplatesGetGlobalMetadataTemplatesSuccess,
  MetadataTemplatesGetMetadataTemplateByIdPayload,
  MetadataTemplatesGetMetadataTemplateByIdSuccess,
  MetadataTemplatesGetMetadataTemplatePayload,
  MetadataTemplatesGetMetadataTemplateSuccess,
  MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload,
  MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess,
  RetentionPoliciesGetRetentionPoliciesPayload,
  RetentionPoliciesGetRetentionPoliciesSuccess,
  RetentionPoliciesGetRetentionPolicyByIdPayload,
  RetentionPoliciesGetRetentionPolicyByIdSuccess,
  RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload,
  RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess,
  RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload,
  RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess,
  RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload,
  RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess,
  SignRequestsCancelSignRequestPayload,
  SignRequestsCancelSignRequestSuccess,
  SignRequestsCreateSignRequestPayload,
  SignRequestsCreateSignRequestSuccess,
  SignRequestsGetSignRequestByIdPayload,
  SignRequestsGetSignRequestByIdSuccess,
  SignRequestsGetSignRequestsPayload,
  SignRequestsGetSignRequestsSuccess,
  SignRequestsResendSignRequestPayload,
  SignTemplatesGetSignTemplateByIdPayload,
  SignTemplatesGetSignTemplateByIdSuccess,
  SignTemplatesGetSignTemplatesPayload,
  SignTemplatesGetSignTemplatesSuccess,
  UploadsPreflightFileUploadCheckPayload,
  UserCollaborationsCreateCollaborationPayload,
  UserCollaborationsCreateCollaborationSuccess,
  UserCollaborationsDeleteCollaborationByIdPayload,
  UserCollaborationsGetCollaborationByIdPayload,
  UserCollaborationsGetCollaborationByIdSuccess,
  UserCollaborationsUpdateCollaborationByIdPayload,
  UserCollaborationsUpdateCollaborationByIdSuccess,
  UsersCreateUserPayload,
  UsersCreateUserSuccess,
  UsersDeleteUserByIdPayload,
  UsersGetUserByIdPayload,
  UsersGetUserByIdSuccess,
  UsersGetUserMePayload,
  UsersGetUserMeSuccess,
  UsersGetUsersPayload,
  UsersGetUsersSuccess,
  UsersUpdateUserByIdPayload,
  UsersUpdateUserByIdSuccess,
  WebhooksCreateWebhookPayload,
  WebhooksCreateWebhookSuccess,
  WebhooksDeleteWebhookByIdPayload,
  WebhooksGetWebhookByIdPayload,
  WebhooksGetWebhookByIdSuccess,
  WebhooksGetWebhooksPayload,
  WebhooksGetWebhooksSuccess,
  WebhooksUpdateWebhookByIdPayload,
  WebhooksUpdateWebhookByIdSuccess,
  ZipDownloadsCreateZipDownloadPayload,
  ZipDownloadsCreateZipDownloadSuccess,
  ZipDownloadsGetZipDownloadStatusPayload,
  ZipDownloadsGetZipDownloadStatusSuccess
} from "./BoxModels3.schema.ts"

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
  readonly method: BoxMethodName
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
 * @category models
 */
export interface BoxGeneratedOperations {
  readonly avatars: {
    readonly deleteUserAvatar: (
      payload: AvatarsDeleteUserAvatarPayload.Encoded
    ) => Effect.Effect<AvatarsDeleteUserAvatarSuccess, BoxError>
  }
  readonly chunkedUploads: {
    readonly createFileUploadSession: (
      payload: ChunkedUploadsCreateFileUploadSessionPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsCreateFileUploadSessionSuccess, BoxError>
    readonly createFileUploadSessionCommit: (
      payload: ChunkedUploadsCreateFileUploadSessionCommitPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsCreateFileUploadSessionCommitSuccess, BoxError>
    readonly createFileUploadSessionCommitByUrl: (
      payload: ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess, BoxError>
    readonly createFileUploadSessionForExistingFile: (
      payload: ChunkedUploadsCreateFileUploadSessionForExistingFilePayload.Encoded
    ) => Effect.Effect<ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess, BoxError>
    readonly createFileUploadSessionPlan: (
      payload: ChunkedUploadsCreateFileUploadSessionPlanPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsCreateFileUploadSessionPlanSuccess, BoxError>
    readonly createFileUploadSessionPlanByUrl: (
      payload: ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess, BoxError>
    readonly deleteFileUploadSessionById: (
      payload: ChunkedUploadsDeleteFileUploadSessionByIdPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsDeleteFileUploadSessionByIdSuccess, BoxError>
    readonly deleteFileUploadSessionByUrl: (
      payload: ChunkedUploadsDeleteFileUploadSessionByUrlPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsDeleteFileUploadSessionByUrlSuccess, BoxError>
    readonly getCachedUploadPart: (
      payload: ChunkedUploadsGetCachedUploadPartPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsGetCachedUploadPartSuccess, BoxError>
    readonly getFileUploadSessionById: (
      payload: ChunkedUploadsGetFileUploadSessionByIdPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsGetFileUploadSessionByIdSuccess, BoxError>
    readonly getFileUploadSessionByUrl: (
      payload: ChunkedUploadsGetFileUploadSessionByUrlPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsGetFileUploadSessionByUrlSuccess, BoxError>
    readonly getFileUploadSessionParts: (
      payload: ChunkedUploadsGetFileUploadSessionPartsPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsGetFileUploadSessionPartsSuccess, BoxError>
    readonly getFileUploadSessionPartsByUrl: (
      payload: ChunkedUploadsGetFileUploadSessionPartsByUrlPayload.Encoded
    ) => Effect.Effect<ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess, BoxError>
  }
  readonly downloads: {
    readonly getDownloadFileUrl: (
      payload: DownloadsGetDownloadFileUrlPayload.Encoded
    ) => Effect.Effect<DownloadsGetDownloadFileUrlSuccess, BoxError>
  }
  readonly events: {
    readonly getEvents: (payload: EventsGetEventsPayload.Encoded) => Effect.Effect<EventsGetEventsSuccess, BoxError>
    readonly getEventsWithLongPolling: (
      payload: EventsGetEventsWithLongPollingPayload.Encoded
    ) => Effect.Effect<EventsGetEventsWithLongPollingSuccess, BoxError>
  }
  readonly files: {
    readonly copyFile: (payload: FilesCopyFilePayload.Encoded) => Effect.Effect<FilesCopyFileSuccess, BoxError>
    readonly deleteFileById: (
      payload: FilesDeleteFileByIdPayload.Encoded
    ) => Effect.Effect<FilesDeleteFileByIdSuccess, BoxError>
    readonly getFileById: (payload: FilesGetFileByIdPayload.Encoded) => Effect.Effect<FilesGetFileByIdSuccess, BoxError>
    readonly getFileThumbnailUrl: (
      payload: FilesGetFileThumbnailUrlPayload.Encoded
    ) => Effect.Effect<FilesGetFileThumbnailUrlSuccess, BoxError>
    readonly updateFileById: (
      payload: FilesUpdateFileByIdPayload.Encoded
    ) => Effect.Effect<FilesUpdateFileByIdSuccess, BoxError>
  }
  readonly folderMetadata: {
    readonly getFolderMetadata: (
      payload: FolderMetadataGetFolderMetadataPayload.Encoded
    ) => Effect.Effect<FolderMetadataGetFolderMetadataSuccess, BoxError>
    readonly getFolderMetadataById: (
      payload: FolderMetadataGetFolderMetadataByIdPayload.Encoded
    ) => Effect.Effect<FolderMetadataGetFolderMetadataByIdSuccess, BoxError>
  }
  readonly folders: {
    readonly copyFolder: (
      payload: FoldersCopyFolderPayload.Encoded
    ) => Effect.Effect<FoldersCopyFolderSuccess, BoxError>
    readonly createFolder: (
      payload: FoldersCreateFolderPayload.Encoded
    ) => Effect.Effect<FoldersCreateFolderSuccess, BoxError>
    readonly deleteFolderById: (
      payload: FoldersDeleteFolderByIdPayload.Encoded
    ) => Effect.Effect<FoldersDeleteFolderByIdSuccess, BoxError>
    readonly getFolderById: (
      payload: FoldersGetFolderByIdPayload.Encoded
    ) => Effect.Effect<FoldersGetFolderByIdSuccess, BoxError>
    readonly getFolderItems: (
      payload: FoldersGetFolderItemsPayload.Encoded
    ) => Effect.Effect<FoldersGetFolderItemsSuccess, BoxError>
    readonly updateFolderById: (
      payload: FoldersUpdateFolderByIdPayload.Encoded
    ) => Effect.Effect<FoldersUpdateFolderByIdSuccess, BoxError>
  }
  readonly listCollaborations: {
    readonly getCollaborations: (
      payload: ListCollaborationsGetCollaborationsPayload.Encoded
    ) => Effect.Effect<ListCollaborationsGetCollaborationsSuccess, BoxError>
    readonly getFileCollaborations: (
      payload: ListCollaborationsGetFileCollaborationsPayload.Encoded
    ) => Effect.Effect<ListCollaborationsGetFileCollaborationsSuccess, BoxError>
    readonly getFolderCollaborations: (
      payload: ListCollaborationsGetFolderCollaborationsPayload.Encoded
    ) => Effect.Effect<ListCollaborationsGetFolderCollaborationsSuccess, BoxError>
    readonly getGroupCollaborations: (
      payload: ListCollaborationsGetGroupCollaborationsPayload.Encoded
    ) => Effect.Effect<ListCollaborationsGetGroupCollaborationsSuccess, BoxError>
  }
  readonly metadataCascadePolicies: {
    readonly getMetadataCascadePolicies: (
      payload: MetadataCascadePoliciesGetMetadataCascadePoliciesPayload.Encoded
    ) => Effect.Effect<MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess, BoxError>
    readonly getMetadataCascadePolicyById: (
      payload: MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload.Encoded
    ) => Effect.Effect<MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess, BoxError>
  }
  readonly metadataTemplates: {
    readonly getEnterpriseMetadataTemplates: (
      payload: MetadataTemplatesGetEnterpriseMetadataTemplatesPayload.Encoded
    ) => Effect.Effect<MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess, BoxError>
    readonly getGlobalMetadataTemplates: (
      payload: MetadataTemplatesGetGlobalMetadataTemplatesPayload.Encoded
    ) => Effect.Effect<MetadataTemplatesGetGlobalMetadataTemplatesSuccess, BoxError>
    readonly getMetadataTemplate: (
      payload: MetadataTemplatesGetMetadataTemplatePayload.Encoded
    ) => Effect.Effect<MetadataTemplatesGetMetadataTemplateSuccess, BoxError>
    readonly getMetadataTemplateById: (
      payload: MetadataTemplatesGetMetadataTemplateByIdPayload.Encoded
    ) => Effect.Effect<MetadataTemplatesGetMetadataTemplateByIdSuccess, BoxError>
    readonly getMetadataTemplatesByInstanceId: (
      payload: MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload.Encoded
    ) => Effect.Effect<MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess, BoxError>
  }
  readonly retentionPolicies: {
    readonly getRetentionPolicies: (
      payload: RetentionPoliciesGetRetentionPoliciesPayload.Encoded
    ) => Effect.Effect<RetentionPoliciesGetRetentionPoliciesSuccess, BoxError>
    readonly getRetentionPolicyById: (
      payload: RetentionPoliciesGetRetentionPolicyByIdPayload.Encoded
    ) => Effect.Effect<RetentionPoliciesGetRetentionPolicyByIdSuccess, BoxError>
  }
  readonly retentionPolicyAssignments: {
    readonly getFilesUnderRetentionPolicyAssignment: (
      payload: RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload.Encoded
    ) => Effect.Effect<RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess, BoxError>
    readonly getRetentionPolicyAssignmentById: (
      payload: RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload.Encoded
    ) => Effect.Effect<RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess, BoxError>
    readonly getRetentionPolicyAssignments: (
      payload: RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload.Encoded
    ) => Effect.Effect<RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess, BoxError>
  }
  readonly signRequests: {
    readonly cancelSignRequest: (
      payload: SignRequestsCancelSignRequestPayload.Encoded
    ) => Effect.Effect<SignRequestsCancelSignRequestSuccess, BoxError>
    readonly createSignRequest: (
      payload: SignRequestsCreateSignRequestPayload.Encoded
    ) => Effect.Effect<SignRequestsCreateSignRequestSuccess, BoxError>
    readonly getSignRequestById: (
      payload: SignRequestsGetSignRequestByIdPayload.Encoded
    ) => Effect.Effect<SignRequestsGetSignRequestByIdSuccess, BoxError>
    readonly getSignRequests: (
      payload: SignRequestsGetSignRequestsPayload.Encoded
    ) => Effect.Effect<SignRequestsGetSignRequestsSuccess, BoxError>
    readonly resendSignRequest: (
      payload: SignRequestsResendSignRequestPayload.Encoded
    ) => Effect.Effect<SignRequestsResendSignRequestSuccess, BoxError>
  }
  readonly signTemplates: {
    readonly getSignTemplateById: (
      payload: SignTemplatesGetSignTemplateByIdPayload.Encoded
    ) => Effect.Effect<SignTemplatesGetSignTemplateByIdSuccess, BoxError>
    readonly getSignTemplates: (
      payload: SignTemplatesGetSignTemplatesPayload.Encoded
    ) => Effect.Effect<SignTemplatesGetSignTemplatesSuccess, BoxError>
  }
  readonly uploads: {
    readonly preflightFileUploadCheck: (
      payload: UploadsPreflightFileUploadCheckPayload.Encoded
    ) => Effect.Effect<UploadsPreflightFileUploadCheckSuccess, BoxError>
  }
  readonly userCollaborations: {
    readonly createCollaboration: (
      payload: UserCollaborationsCreateCollaborationPayload.Encoded
    ) => Effect.Effect<UserCollaborationsCreateCollaborationSuccess, BoxError>
    readonly deleteCollaborationById: (
      payload: UserCollaborationsDeleteCollaborationByIdPayload.Encoded
    ) => Effect.Effect<UserCollaborationsDeleteCollaborationByIdSuccess, BoxError>
    readonly getCollaborationById: (
      payload: UserCollaborationsGetCollaborationByIdPayload.Encoded
    ) => Effect.Effect<UserCollaborationsGetCollaborationByIdSuccess, BoxError>
    readonly updateCollaborationById: (
      payload: UserCollaborationsUpdateCollaborationByIdPayload.Encoded
    ) => Effect.Effect<UserCollaborationsUpdateCollaborationByIdSuccess, BoxError>
  }
  readonly users: {
    readonly createUser: (payload: UsersCreateUserPayload.Encoded) => Effect.Effect<UsersCreateUserSuccess, BoxError>
    readonly deleteUserById: (
      payload: UsersDeleteUserByIdPayload.Encoded
    ) => Effect.Effect<UsersDeleteUserByIdSuccess, BoxError>
    readonly getUserById: (payload: UsersGetUserByIdPayload.Encoded) => Effect.Effect<UsersGetUserByIdSuccess, BoxError>
    readonly getUserMe: (payload: UsersGetUserMePayload.Encoded) => Effect.Effect<UsersGetUserMeSuccess, BoxError>
    readonly getUsers: (payload: UsersGetUsersPayload.Encoded) => Effect.Effect<UsersGetUsersSuccess, BoxError>
    readonly updateUserById: (
      payload: UsersUpdateUserByIdPayload.Encoded
    ) => Effect.Effect<UsersUpdateUserByIdSuccess, BoxError>
  }
  readonly webhooks: {
    readonly createWebhook: (
      payload: WebhooksCreateWebhookPayload.Encoded
    ) => Effect.Effect<WebhooksCreateWebhookSuccess, BoxError>
    readonly deleteWebhookById: (
      payload: WebhooksDeleteWebhookByIdPayload.Encoded
    ) => Effect.Effect<WebhooksDeleteWebhookByIdSuccess, BoxError>
    readonly getWebhookById: (
      payload: WebhooksGetWebhookByIdPayload.Encoded
    ) => Effect.Effect<WebhooksGetWebhookByIdSuccess, BoxError>
    readonly getWebhooks: (
      payload: WebhooksGetWebhooksPayload.Encoded
    ) => Effect.Effect<WebhooksGetWebhooksSuccess, BoxError>
    readonly updateWebhookById: (
      payload: WebhooksUpdateWebhookByIdPayload.Encoded
    ) => Effect.Effect<WebhooksUpdateWebhookByIdSuccess, BoxError>
    readonly validateMessage: (
      payload: WebhooksValidateMessagePayload.Encoded
    ) => Effect.Effect<WebhooksValidateMessageSuccess, BoxError>
  }
  readonly zipDownloads: {
    readonly createZipDownload: (
      payload: ZipDownloadsCreateZipDownloadPayload.Encoded
    ) => Effect.Effect<ZipDownloadsCreateZipDownloadSuccess, BoxError>
    readonly getZipDownloadStatus: (
      payload: ZipDownloadsGetZipDownloadStatusPayload.Encoded
    ) => Effect.Effect<ZipDownloadsGetZipDownloadStatusSuccess, BoxError>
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
        payloadSchema: AvatarsDeleteUserAvatarPayload,
        successSchema: AvatarsDeleteUserAvatarSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      })
  },
  chunkedUploads: {
    createFileUploadSession: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSession",
        payloadSchema: ChunkedUploadsCreateFileUploadSessionPayload,
        successSchema: ChunkedUploadsCreateFileUploadSessionSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    createFileUploadSessionCommit: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionCommit",
        payloadSchema: ChunkedUploadsCreateFileUploadSessionCommitPayload,
        successSchema: ChunkedUploadsCreateFileUploadSessionCommitSuccess,
        payload,
        parameters: ["uploadSessionId", "requestBody", "headersInput", "optionalsInput"]
      }),
    createFileUploadSessionCommitByUrl: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionCommitByUrl",
        payloadSchema: ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload,
        successSchema: ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess,
        payload,
        parameters: ["url", "requestBody", "headersInput", "optionalsInput"]
      }),
    createFileUploadSessionForExistingFile: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionForExistingFile",
        payloadSchema: ChunkedUploadsCreateFileUploadSessionForExistingFilePayload,
        successSchema: ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess,
        payload,
        parameters: ["fileId", "requestBody", "optionalsInput"]
      }),
    createFileUploadSessionPlan: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionPlan",
        payloadSchema: ChunkedUploadsCreateFileUploadSessionPlanPayload,
        successSchema: ChunkedUploadsCreateFileUploadSessionPlanSuccess,
        payload,
        parameters: ["uploadSessionId", "requestBody", "optionalsInput"]
      }),
    createFileUploadSessionPlanByUrl: (payload) =>
      run({
        method: "chunkedUploads.createFileUploadSessionPlanByUrl",
        payloadSchema: ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload,
        successSchema: ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess,
        payload,
        parameters: ["url", "requestBody", "optionalsInput"]
      }),
    deleteFileUploadSessionById: (payload) =>
      run({
        method: "chunkedUploads.deleteFileUploadSessionById",
        payloadSchema: ChunkedUploadsDeleteFileUploadSessionByIdPayload,
        successSchema: ChunkedUploadsDeleteFileUploadSessionByIdSuccess,
        payload,
        parameters: ["uploadSessionId", "optionalsInput"]
      }),
    deleteFileUploadSessionByUrl: (payload) =>
      run({
        method: "chunkedUploads.deleteFileUploadSessionByUrl",
        payloadSchema: ChunkedUploadsDeleteFileUploadSessionByUrlPayload,
        successSchema: ChunkedUploadsDeleteFileUploadSessionByUrlSuccess,
        payload,
        parameters: ["url", "optionalsInput"]
      }),
    getCachedUploadPart: (payload) =>
      run({
        method: "chunkedUploads.getCachedUploadPart",
        payloadSchema: ChunkedUploadsGetCachedUploadPartPayload,
        successSchema: ChunkedUploadsGetCachedUploadPartSuccess,
        payload,
        parameters: ["planUrl", "offset", "size", "sha512"]
      }),
    getFileUploadSessionById: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionById",
        payloadSchema: ChunkedUploadsGetFileUploadSessionByIdPayload,
        successSchema: ChunkedUploadsGetFileUploadSessionByIdSuccess,
        payload,
        parameters: ["uploadSessionId", "optionalsInput"]
      }),
    getFileUploadSessionByUrl: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionByUrl",
        payloadSchema: ChunkedUploadsGetFileUploadSessionByUrlPayload,
        successSchema: ChunkedUploadsGetFileUploadSessionByUrlSuccess,
        payload,
        parameters: ["url", "optionalsInput"]
      }),
    getFileUploadSessionParts: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionParts",
        payloadSchema: ChunkedUploadsGetFileUploadSessionPartsPayload,
        successSchema: ChunkedUploadsGetFileUploadSessionPartsSuccess,
        payload,
        parameters: ["uploadSessionId", "optionalsInput"]
      }),
    getFileUploadSessionPartsByUrl: (payload) =>
      run({
        method: "chunkedUploads.getFileUploadSessionPartsByUrl",
        payloadSchema: ChunkedUploadsGetFileUploadSessionPartsByUrlPayload,
        successSchema: ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess,
        payload,
        parameters: ["url", "optionalsInput"]
      })
  },
  downloads: {
    getDownloadFileUrl: (payload) =>
      run({
        method: "downloads.getDownloadFileUrl",
        payloadSchema: DownloadsGetDownloadFileUrlPayload,
        successSchema: DownloadsGetDownloadFileUrlSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      })
  },
  events: {
    getEvents: (payload) =>
      run({
        method: "events.getEvents",
        payloadSchema: EventsGetEventsPayload,
        successSchema: EventsGetEventsSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getEventsWithLongPolling: (payload) =>
      run({
        method: "events.getEventsWithLongPolling",
        payloadSchema: EventsGetEventsWithLongPollingPayload,
        successSchema: EventsGetEventsWithLongPollingSuccess,
        payload,
        parameters: ["headersInput", "cancellationToken"]
      })
  },
  files: {
    copyFile: (payload) =>
      run({
        method: "files.copyFile",
        payloadSchema: FilesCopyFilePayload,
        successSchema: FilesCopyFileSuccess,
        payload,
        parameters: ["fileId", "requestBody", "optionalsInput"]
      }),
    deleteFileById: (payload) =>
      run({
        method: "files.deleteFileById",
        payloadSchema: FilesDeleteFileByIdPayload,
        successSchema: FilesDeleteFileByIdSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      }),
    getFileById: (payload) =>
      run({
        method: "files.getFileById",
        payloadSchema: FilesGetFileByIdPayload,
        successSchema: FilesGetFileByIdSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      }),
    getFileThumbnailUrl: (payload) =>
      run({
        method: "files.getFileThumbnailUrl",
        payloadSchema: FilesGetFileThumbnailUrlPayload,
        successSchema: FilesGetFileThumbnailUrlSuccess,
        payload,
        parameters: ["fileId", "extension", "optionalsInput"]
      }),
    updateFileById: (payload) =>
      run({
        method: "files.updateFileById",
        payloadSchema: FilesUpdateFileByIdPayload,
        successSchema: FilesUpdateFileByIdSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      })
  },
  folderMetadata: {
    getFolderMetadata: (payload) =>
      run({
        method: "folderMetadata.getFolderMetadata",
        payloadSchema: FolderMetadataGetFolderMetadataPayload,
        successSchema: FolderMetadataGetFolderMetadataSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getFolderMetadataById: (payload) =>
      run({
        method: "folderMetadata.getFolderMetadataById",
        payloadSchema: FolderMetadataGetFolderMetadataByIdPayload,
        successSchema: FolderMetadataGetFolderMetadataByIdSuccess,
        payload,
        parameters: ["folderId", "scope", "templateKey", "optionalsInput"]
      })
  },
  folders: {
    copyFolder: (payload) =>
      run({
        method: "folders.copyFolder",
        payloadSchema: FoldersCopyFolderPayload,
        successSchema: FoldersCopyFolderSuccess,
        payload,
        parameters: ["folderId", "requestBody", "optionalsInput"]
      }),
    createFolder: (payload) =>
      run({
        method: "folders.createFolder",
        payloadSchema: FoldersCreateFolderPayload,
        successSchema: FoldersCreateFolderSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteFolderById: (payload) =>
      run({
        method: "folders.deleteFolderById",
        payloadSchema: FoldersDeleteFolderByIdPayload,
        successSchema: FoldersDeleteFolderByIdSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getFolderById: (payload) =>
      run({
        method: "folders.getFolderById",
        payloadSchema: FoldersGetFolderByIdPayload,
        successSchema: FoldersGetFolderByIdSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getFolderItems: (payload) =>
      run({
        method: "folders.getFolderItems",
        payloadSchema: FoldersGetFolderItemsPayload,
        successSchema: FoldersGetFolderItemsSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    updateFolderById: (payload) =>
      run({
        method: "folders.updateFolderById",
        payloadSchema: FoldersUpdateFolderByIdPayload,
        successSchema: FoldersUpdateFolderByIdSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      })
  },
  listCollaborations: {
    getCollaborations: (payload) =>
      run({
        method: "listCollaborations.getCollaborations",
        payloadSchema: ListCollaborationsGetCollaborationsPayload,
        successSchema: ListCollaborationsGetCollaborationsSuccess,
        payload,
        parameters: ["queryParams", "optionalsInput"]
      }),
    getFileCollaborations: (payload) =>
      run({
        method: "listCollaborations.getFileCollaborations",
        payloadSchema: ListCollaborationsGetFileCollaborationsPayload,
        successSchema: ListCollaborationsGetFileCollaborationsSuccess,
        payload,
        parameters: ["fileId", "optionalsInput"]
      }),
    getFolderCollaborations: (payload) =>
      run({
        method: "listCollaborations.getFolderCollaborations",
        payloadSchema: ListCollaborationsGetFolderCollaborationsPayload,
        successSchema: ListCollaborationsGetFolderCollaborationsSuccess,
        payload,
        parameters: ["folderId", "optionalsInput"]
      }),
    getGroupCollaborations: (payload) =>
      run({
        method: "listCollaborations.getGroupCollaborations",
        payloadSchema: ListCollaborationsGetGroupCollaborationsPayload,
        successSchema: ListCollaborationsGetGroupCollaborationsSuccess,
        payload,
        parameters: ["groupId", "optionalsInput"]
      })
  },
  metadataCascadePolicies: {
    getMetadataCascadePolicies: (payload) =>
      run({
        method: "metadataCascadePolicies.getMetadataCascadePolicies",
        payloadSchema: MetadataCascadePoliciesGetMetadataCascadePoliciesPayload,
        successSchema: MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess,
        payload,
        parameters: ["queryParams", "optionalsInput"]
      }),
    getMetadataCascadePolicyById: (payload) =>
      run({
        method: "metadataCascadePolicies.getMetadataCascadePolicyById",
        payloadSchema: MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload,
        successSchema: MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess,
        payload,
        parameters: ["metadataCascadePolicyId", "optionalsInput"]
      })
  },
  metadataTemplates: {
    getEnterpriseMetadataTemplates: (payload) =>
      run({
        method: "metadataTemplates.getEnterpriseMetadataTemplates",
        payloadSchema: MetadataTemplatesGetEnterpriseMetadataTemplatesPayload,
        successSchema: MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getGlobalMetadataTemplates: (payload) =>
      run({
        method: "metadataTemplates.getGlobalMetadataTemplates",
        payloadSchema: MetadataTemplatesGetGlobalMetadataTemplatesPayload,
        successSchema: MetadataTemplatesGetGlobalMetadataTemplatesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getMetadataTemplate: (payload) =>
      run({
        method: "metadataTemplates.getMetadataTemplate",
        payloadSchema: MetadataTemplatesGetMetadataTemplatePayload,
        successSchema: MetadataTemplatesGetMetadataTemplateSuccess,
        payload,
        parameters: ["scope", "templateKey", "optionalsInput"]
      }),
    getMetadataTemplateById: (payload) =>
      run({
        method: "metadataTemplates.getMetadataTemplateById",
        payloadSchema: MetadataTemplatesGetMetadataTemplateByIdPayload,
        successSchema: MetadataTemplatesGetMetadataTemplateByIdSuccess,
        payload,
        parameters: ["templateId", "optionalsInput"]
      }),
    getMetadataTemplatesByInstanceId: (payload) =>
      run({
        method: "metadataTemplates.getMetadataTemplatesByInstanceId",
        payloadSchema: MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload,
        successSchema: MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess,
        payload,
        parameters: ["queryParams", "optionalsInput"]
      })
  },
  retentionPolicies: {
    getRetentionPolicies: (payload) =>
      run({
        method: "retentionPolicies.getRetentionPolicies",
        payloadSchema: RetentionPoliciesGetRetentionPoliciesPayload,
        successSchema: RetentionPoliciesGetRetentionPoliciesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getRetentionPolicyById: (payload) =>
      run({
        method: "retentionPolicies.getRetentionPolicyById",
        payloadSchema: RetentionPoliciesGetRetentionPolicyByIdPayload,
        successSchema: RetentionPoliciesGetRetentionPolicyByIdSuccess,
        payload,
        parameters: ["retentionPolicyId", "optionalsInput"]
      })
  },
  retentionPolicyAssignments: {
    getFilesUnderRetentionPolicyAssignment: (payload) =>
      run({
        method: "retentionPolicyAssignments.getFilesUnderRetentionPolicyAssignment",
        payloadSchema: RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload,
        successSchema: RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess,
        payload,
        parameters: ["retentionPolicyAssignmentId", "optionalsInput"]
      }),
    getRetentionPolicyAssignmentById: (payload) =>
      run({
        method: "retentionPolicyAssignments.getRetentionPolicyAssignmentById",
        payloadSchema: RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload,
        successSchema: RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess,
        payload,
        parameters: ["retentionPolicyAssignmentId", "optionalsInput"]
      }),
    getRetentionPolicyAssignments: (payload) =>
      run({
        method: "retentionPolicyAssignments.getRetentionPolicyAssignments",
        payloadSchema: RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload,
        successSchema: RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess,
        payload,
        parameters: ["retentionPolicyId", "optionalsInput"]
      })
  },
  signRequests: {
    cancelSignRequest: (payload) =>
      run({
        method: "signRequests.cancelSignRequest",
        payloadSchema: SignRequestsCancelSignRequestPayload,
        successSchema: SignRequestsCancelSignRequestSuccess,
        payload,
        parameters: ["signRequestId", "optionalsInput"]
      }),
    createSignRequest: (payload) =>
      run({
        method: "signRequests.createSignRequest",
        payloadSchema: SignRequestsCreateSignRequestPayload,
        successSchema: SignRequestsCreateSignRequestSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    getSignRequestById: (payload) =>
      run({
        method: "signRequests.getSignRequestById",
        payloadSchema: SignRequestsGetSignRequestByIdPayload,
        successSchema: SignRequestsGetSignRequestByIdSuccess,
        payload,
        parameters: ["signRequestId", "optionalsInput"]
      }),
    getSignRequests: (payload) =>
      run({
        method: "signRequests.getSignRequests",
        payloadSchema: SignRequestsGetSignRequestsPayload,
        successSchema: SignRequestsGetSignRequestsSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    resendSignRequest: (payload) =>
      run({
        method: "signRequests.resendSignRequest",
        payloadSchema: SignRequestsResendSignRequestPayload,
        successSchema: SignRequestsResendSignRequestSuccess,
        payload,
        parameters: ["signRequestId", "optionalsInput"]
      })
  },
  signTemplates: {
    getSignTemplateById: (payload) =>
      run({
        method: "signTemplates.getSignTemplateById",
        payloadSchema: SignTemplatesGetSignTemplateByIdPayload,
        successSchema: SignTemplatesGetSignTemplateByIdSuccess,
        payload,
        parameters: ["templateId", "optionalsInput"]
      }),
    getSignTemplates: (payload) =>
      run({
        method: "signTemplates.getSignTemplates",
        payloadSchema: SignTemplatesGetSignTemplatesPayload,
        successSchema: SignTemplatesGetSignTemplatesSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      })
  },
  uploads: {
    preflightFileUploadCheck: (payload) =>
      run({
        method: "uploads.preflightFileUploadCheck",
        payloadSchema: UploadsPreflightFileUploadCheckPayload,
        successSchema: UploadsPreflightFileUploadCheckSuccess,
        payload,
        parameters: ["requestBody", "headersInput", "cancellationToken"]
      })
  },
  userCollaborations: {
    createCollaboration: (payload) =>
      run({
        method: "userCollaborations.createCollaboration",
        payloadSchema: UserCollaborationsCreateCollaborationPayload,
        successSchema: UserCollaborationsCreateCollaborationSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteCollaborationById: (payload) =>
      run({
        method: "userCollaborations.deleteCollaborationById",
        payloadSchema: UserCollaborationsDeleteCollaborationByIdPayload,
        successSchema: UserCollaborationsDeleteCollaborationByIdSuccess,
        payload,
        parameters: ["collaborationId", "optionalsInput"]
      }),
    getCollaborationById: (payload) =>
      run({
        method: "userCollaborations.getCollaborationById",
        payloadSchema: UserCollaborationsGetCollaborationByIdPayload,
        successSchema: UserCollaborationsGetCollaborationByIdSuccess,
        payload,
        parameters: ["collaborationId", "optionalsInput"]
      }),
    updateCollaborationById: (payload) =>
      run({
        method: "userCollaborations.updateCollaborationById",
        payloadSchema: UserCollaborationsUpdateCollaborationByIdPayload,
        successSchema: UserCollaborationsUpdateCollaborationByIdSuccess,
        payload,
        parameters: ["collaborationId", "optionalsInput"]
      })
  },
  users: {
    createUser: (payload) =>
      run({
        method: "users.createUser",
        payloadSchema: UsersCreateUserPayload,
        successSchema: UsersCreateUserSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteUserById: (payload) =>
      run({
        method: "users.deleteUserById",
        payloadSchema: UsersDeleteUserByIdPayload,
        successSchema: UsersDeleteUserByIdSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      }),
    getUserById: (payload) =>
      run({
        method: "users.getUserById",
        payloadSchema: UsersGetUserByIdPayload,
        successSchema: UsersGetUserByIdSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      }),
    getUserMe: (payload) =>
      run({
        method: "users.getUserMe",
        payloadSchema: UsersGetUserMePayload,
        successSchema: UsersGetUserMeSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    getUsers: (payload) =>
      run({
        method: "users.getUsers",
        payloadSchema: UsersGetUsersPayload,
        successSchema: UsersGetUsersSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    updateUserById: (payload) =>
      run({
        method: "users.updateUserById",
        payloadSchema: UsersUpdateUserByIdPayload,
        successSchema: UsersUpdateUserByIdSuccess,
        payload,
        parameters: ["userId", "optionalsInput"]
      })
  },
  webhooks: {
    createWebhook: (payload) =>
      run({
        method: "webhooks.createWebhook",
        payloadSchema: WebhooksCreateWebhookPayload,
        successSchema: WebhooksCreateWebhookSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    deleteWebhookById: (payload) =>
      run({
        method: "webhooks.deleteWebhookById",
        payloadSchema: WebhooksDeleteWebhookByIdPayload,
        successSchema: WebhooksDeleteWebhookByIdSuccess,
        payload,
        parameters: ["webhookId", "optionalsInput"]
      }),
    getWebhookById: (payload) =>
      run({
        method: "webhooks.getWebhookById",
        payloadSchema: WebhooksGetWebhookByIdPayload,
        successSchema: WebhooksGetWebhookByIdSuccess,
        payload,
        parameters: ["webhookId", "optionalsInput"]
      }),
    getWebhooks: (payload) =>
      run({
        method: "webhooks.getWebhooks",
        payloadSchema: WebhooksGetWebhooksPayload,
        successSchema: WebhooksGetWebhooksSuccess,
        payload,
        parameters: ["queryParams", "headersInput", "cancellationToken"]
      }),
    updateWebhookById: (payload) =>
      run({
        method: "webhooks.updateWebhookById",
        payloadSchema: WebhooksUpdateWebhookByIdPayload,
        successSchema: WebhooksUpdateWebhookByIdSuccess,
        payload,
        parameters: ["webhookId", "optionalsInput"]
      }),
    validateMessage: (payload) =>
      run({
        method: "webhooks.validateMessage",
        payloadSchema: WebhooksValidateMessagePayload,
        successSchema: WebhooksValidateMessageSuccess,
        payload,
        parameters: ["body", "headers", "primaryKey", "optionalsInput"]
      })
  },
  zipDownloads: {
    createZipDownload: (payload) =>
      run({
        method: "zipDownloads.createZipDownload",
        payloadSchema: ZipDownloadsCreateZipDownloadPayload,
        successSchema: ZipDownloadsCreateZipDownloadSuccess,
        payload,
        parameters: ["requestBody", "optionalsInput"]
      }),
    getZipDownloadStatus: (payload) =>
      run({
        method: "zipDownloads.getZipDownloadStatus",
        payloadSchema: ZipDownloadsGetZipDownloadStatusPayload,
        successSchema: ZipDownloadsGetZipDownloadStatusSuccess,
        payload,
        parameters: ["statusUrl", "optionalsInput"]
      })
  }
})
