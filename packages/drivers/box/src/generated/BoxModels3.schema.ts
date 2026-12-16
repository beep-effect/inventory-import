/**
 * Part 3 of the Box API's generated models: records as box-node-sdk declares them, and the payload
 * and answer of generated operations, each an Effect schema with its encoded type written out.
 *
 * **Details**
 *
 * Generated from the installed box-node-sdk by the package's `generate` command: run the command again rather than
 * editing this module. It imports only from the models modules before it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import {
  BoxSdkDateTime,
  CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField,
  CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField,
  CollaborationFields,
  CollaborationFields2,
  CollaborationFields3,
  CollaborationStatusField,
  CollaborationTypeField,
  CollaborationsFields,
  CollaborationsFields2,
  CollaborationsOffsetPaginatedFields,
  CopyFileQueryParams,
  CopyFileRequestBodyParentField,
  CreateCollaborationQueryParamsFields,
  CreateCollaborationRequestBodyAccessibleByFieldFields,
  CreateCollaborationRequestBodyFields2,
  CreateFileUploadSessionCommitByUrlOptionalsInput,
  CreateFileUploadSessionRequestBodyFields,
  CreateFolderRequestBodyFields,
  CreateFolderRequestBodySyncStateField,
  CreateUserRequestBodyFields4,
  CreateUserRequestBodyRoleField,
  CreateUserRequestBodyStatusField,
  DeleteFolderByIdQueryParams,
  Event,
  EventFields,
  EventFields2,
  EventSourceClassificationField,
  EventsFields,
  EventsNextStreamPositionField,
  FileBase,
  FileFields4,
  FileFull,
  FileFullFields,
  FileFullFields2,
  FileFullLockFieldFields,
  FileFullMetadataField,
  FileMini,
  Files,
  Folder,
  FolderFullAllowedInviteeRolesField,
  FolderFullAllowedSharedLinkAccessLevelsField,
  FolderFullSyncStateField,
  FolderMini,
  GetFileThumbnailUrlExtension,
  GetFolderItemsQueryParamsDirectionField,
  GetFolderItemsQueryParamsSortField,
  GetFolderMetadataByIdScope,
  GetMetadataTemplateScope,
  GetRetentionPolicyAssignmentsQueryParamsTypeField,
  GetUsersQueryParamsUserTypeField,
  GroupMini,
  Items,
  ItemsFields,
  MetadataBaseFields,
  MetadataCascadePolicyFields,
  MetadataCascadePolicyTypeField,
  MetadataTemplateFields,
  MetadataTemplateFieldsFieldFields,
  MetadataTemplateFieldsOptionsRulesField,
  MetadataTemplateFieldsTypeField,
  MetadataTemplateTypeField,
  PreflightFileUploadCheckRequestBodyParentField,
  RetentionPoliciesFields,
  RetentionPolicyAssignmentCountsField,
  RetentionPolicyAssignmentFilterFieldsField,
  RetentionPolicyAssignmentTypeField,
  RetentionPolicyBaseTypeField,
  RetentionPolicyMiniDispositionActionField,
  RetentionPolicyPolicyTypeField,
  RetentionPolicyRetentionTypeField,
  RetentionPolicyStatusField,
  SharedLinkOtpWritableAllowlistModeField,
  SignRequestCreateRequestSignatureColorField,
  SignRequestCreateSignerFields,
  SignRequestCreateSignerFields2,
  SignRequestCreateSignerFields3,
  SignRequestCreateSignerFields4,
  SignRequestCreateSignerFields5,
  SignRequestCreateSignerFields6,
  UpdateUserByIdRequestBodyNotificationEmailField,
  UploadPart,
  User,
  UserMini,
  WebLinkMini,
  ZipDownloadRequest
} from "./BoxModels.schema.ts"
import {
  AppItem,
  CancelSignRequestOptionalsInput,
  CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField,
  CollaborationRoleField,
  CollaborationsOffsetPaginatedFields3,
  CopyFileOptionalsInput,
  CopyFileRequestBody,
  CopyFolderOptionalsInput,
  CopyFolderRequestBody,
  CreateCollaborationOptionalsInput,
  CreateCollaborationRequestBody,
  CreateCollaborationRequestBodyFields,
  CreateFileUploadSessionCommitByUrlHeadersInput,
  CreateFileUploadSessionCommitByUrlRequestBody,
  CreateFileUploadSessionCommitHeadersInput,
  CreateFileUploadSessionCommitOptionalsInput,
  CreateFileUploadSessionForExistingFileOptionalsInput,
  CreateFileUploadSessionForExistingFileRequestBody,
  CreateFileUploadSessionOptionalsInput,
  CreateFileUploadSessionPlanByUrlOptionalsInput,
  CreateFileUploadSessionPlanOptionalsInput,
  CreateFileUploadSessionRequestBody,
  CreateFolderOptionalsInput,
  CreateFolderRequestBodyFolderUploadEmailField,
  CreateFolderRequestBodyParentField,
  CreateSignRequestOptionalsInput,
  CreateUserOptionalsInput,
  CreateUserRequestBodyFields3,
  CreateUserRequestBodyFields6,
  CreateWebhookOptionalsInput,
  CreateWebhookRequestBodyTargetField,
  CreateWebhookRequestBodyTargetFieldFields,
  CreateWebhookRequestBodyTriggersField,
  CreateZipDownloadOptionalsInput,
  DeleteCollaborationByIdOptionalsInput,
  DeleteFileByIdHeaders,
  DeleteFileByIdOptionalsInput,
  DeleteFileUploadSessionByIdOptionalsInput,
  DeleteFileUploadSessionByUrlOptionalsInput,
  DeleteFolderByIdHeaders,
  DeleteUserAvatarOptionalsInput,
  DeleteUserByIdOptionalsInput,
  DeleteWebhookByIdOptionalsInput,
  FolderFullClassificationField,
  FolderFullPermissionsField,
  FolderFullWatermarkInfoField,
  GetCollaborationByIdOptionalsInput,
  GetCollaborationsOptionalsInput,
  GetCollaborationsQueryParams,
  GetCollaborationsQueryParamsFields,
  GetCollaborationsQueryParamsFields2,
  GetDownloadFileUrlHeaders,
  GetDownloadFileUrlQueryParams,
  GetEnterpriseMetadataTemplatesHeadersInput,
  GetEnterpriseMetadataTemplatesQueryParams,
  GetEnterpriseMetadataTemplatesQueryParamsFields2,
  GetEventsHeadersInput,
  GetEventsQueryParams,
  GetFileByIdOptionalsInput,
  GetFileByIdQueryParams,
  GetFileCollaborationsHeaders,
  GetFileCollaborationsQueryParams,
  GetFileThumbnailUrlOptionalsInput,
  GetFileUploadSessionByIdOptionalsInput,
  GetFileUploadSessionByUrlOptionalsInput,
  GetFileUploadSessionPartsByUrlHeaders,
  GetFileUploadSessionPartsByUrlQueryParams,
  GetFileUploadSessionPartsHeaders,
  GetFilesUnderRetentionPolicyAssignmentHeaders,
  GetFolderByIdHeaders,
  GetFolderByIdQueryParams,
  GetFolderCollaborationsHeaders,
  GetFolderItemsHeaders,
  GetFolderItemsQueryParamsFields,
  GetFolderMetadataByIdOptionalsInput,
  GetFolderMetadataOptionalsInput,
  GetGlobalMetadataTemplatesHeadersInput,
  GetGroupCollaborationsHeaders,
  GetGroupCollaborationsQueryParams,
  GetMetadataCascadePoliciesOptionalsInput,
  GetMetadataCascadePoliciesQueryParams,
  GetMetadataCascadePolicyByIdOptionalsInput,
  GetMetadataTemplateByIdOptionalsInput,
  GetMetadataTemplateOptionalsInput,
  GetMetadataTemplatesByInstanceIdOptionalsInput,
  GetMetadataTemplatesByInstanceIdQueryParams,
  GetRetentionPoliciesHeadersInput,
  GetRetentionPoliciesQueryParams,
  GetRetentionPoliciesQueryParamsFields,
  GetRetentionPolicyAssignmentByIdOptionalsInput,
  GetRetentionPolicyAssignmentsHeaders,
  GetRetentionPolicyByIdHeaders,
  GetRetentionPolicyByIdQueryParams,
  GetSignRequestByIdHeaders,
  GetSignRequestsHeadersInput,
  GetSignTemplateByIdHeaders,
  GetSignTemplatesHeadersInput,
  GetUserByIdHeaders,
  GetUserByIdQueryParams,
  GetUserMeHeadersInput,
  GetUserMeQueryParams,
  GetUsersHeadersInput,
  GetWebhookByIdHeaders,
  GetWebhooksHeadersInput,
  GetZipDownloadStatusHeaders,
  MetadataBase,
  MetadataCascadePolicyOwnerEnterpriseField,
  MetadataCascadePolicyParentField,
  MetadataTemplateFieldsOptionsField,
  PreflightFileUploadCheckHeadersInput,
  PreflightFileUploadCheckRequestBody,
  RealtimeServer,
  ResendSignRequestHeaders,
  RetentionPolicyAssignmentAssignedToField,
  RetentionPolicyMaxExtensionLengthResponse,
  SharedLinkOtpAllowlistEntryWritable,
  SharedLinkOtpWritableNone,
  SharedLinkOtpWritableOpen,
  SignRequestCreateSignerRoleField,
  SignRequestPrefillTag,
  SignRequestSignerAttachment,
  SignRequestSignerAttachmentFields,
  SignRequestSignerInputContentTypeField,
  SignRequestSignerInputCustomValidation,
  SignRequestSignerInputDateAsiaValidation,
  SignRequestSignerInputDateEuValidation,
  SignRequestSignerInputDateIsoValidation,
  SignRequestSignerInputDateUsValidation,
  SignRequestSignerInputEmailValidation,
  SignRequestSignerInputFields2,
  SignRequestSignerInputNumberWithCommaValidation,
  SignRequestSignerInputNumberWithPeriodValidation,
  SignRequestSignerInputSsnValidation,
  SignRequestSignerInputTypeField,
  SignRequestSignerInputZip4Validation,
  SignRequestSignerInputZipValidation,
  SignRequestSignerInputZipjpValidation,
  SignRequestSignerSignerDecisionField,
  SignRequestSignerVerificationMethodCacPiv,
  SignRequestSignerVerificationMethodLogin,
  SignRequestSignerVerificationMethodPhoneSms,
  SignRequestStatusField,
  SignRequestTypeField,
  SignTemplateAdditionalInfoNonEditableField,
  SignTemplateAdditionalInfoRequiredField,
  SignTemplateCustomBrandingField,
  SignTemplateFields,
  SignTemplateFields2,
  SignTemplateFields3,
  SignTemplateReadySignLinkField,
  SignTemplateTypeField,
  TemplateSignerFields,
  TemplateSignerInputContentTypeField,
  TemplateSignerInputCoordinatesField,
  TemplateSignerInputDimensionsField,
  TemplateSignerInputTypeField,
  TemplateSignerRoleField,
  TemplateSignerVerificationMethodCacPiv,
  TemplateSignerVerificationMethodLogin,
  TemplateSignerVerificationMethodPhoneSms,
  TrackingCode,
  UpdateCollaborationByIdHeaders,
  UpdateCollaborationByIdRequestBodyRoleField,
  UpdateCollaborationByIdRequestBodyStatusField,
  UpdateFileByIdQueryParams,
  UpdateFileByIdRequestBodyCollectionsField,
  UpdateFileByIdRequestBodyFields,
  UpdateFileByIdRequestBodyLockAccessField,
  UpdateFileByIdRequestBodyParentField,
  UpdateFileByIdRequestBodyPermissionsField,
  UpdateFileByIdRequestBodySharedLinkAccessField,
  UpdateFileByIdRequestBodySharedLinkFieldFields,
  UpdateFileByIdRequestBodySharedLinkPermissionsField,
  UpdateFolderByIdQueryParams,
  UpdateFolderByIdRequestBodyFolderUploadEmailField,
  UpdateFolderByIdRequestBodySharedLinkAccessField,
  UpdateFolderByIdRequestBodySharedLinkPermissionsField,
  UpdateFolderByIdRequestBodySyncStateField,
  UpdateUserByIdHeaders,
  UpdateUserByIdQueryParams,
  UpdateUserByIdRequestBodyRoleField,
  UpdateUserByIdRequestBodyStatusField,
  UpdateWebhookByIdHeaders,
  UpdateWebhookByIdRequestBodyFields2,
  UpdateWebhookByIdRequestBodyTargetTypeField,
  UpdateWebhookByIdRequestBodyTriggersField,
  UploadPartPlan,
  UploadPartsOrderField,
  UserFullEnterpriseField,
  UserFullFields,
  UserFullRoleField,
  UsersOrderField,
  WebhookMiniTargetTypeField,
  WebhookMiniTypeField,
  WebhookTriggersField,
  ZipDownloadNameConflictsField,
  ZipDownloadStatus
} from "./BoxModels2.schema.ts"

/**
 * The Box API's GetRetentionPolicyAssignmentsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyAssignmentsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyAssignmentsQueryParams extends S.Opaque<
  GetRetentionPolicyAssignmentsQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        GetRetentionPolicyAssignmentsQueryParamsTypeField,
        GetRetentionPolicyAssignmentsQueryParamsTypeField.Encoded
      > => GetRetentionPolicyAssignmentsQueryParamsTypeField
    ).pipe(S.annotateKey({ description: "The type of the retention policy assignment to retrieve." }), S.optional),
    ...CopyFileQueryParams.fields,
    ...GetRetentionPoliciesQueryParamsFields.fields,
    ...GetCollaborationsQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetRetentionPolicyAssignmentsQueryParams", {
      description: "The Box API's GetRetentionPolicyAssignmentsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyAssignmentsQueryParams {
  /**
   * Encoded representation of {@link GetRetentionPolicyAssignmentsQueryParams}.
   *
   * @see {@link GetRetentionPolicyAssignmentsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CopyFileQueryParams.Encoded,
      GetRetentionPoliciesQueryParamsFields.Encoded,
      GetCollaborationsQueryParamsFields.Encoded {
    readonly type?: GetRetentionPolicyAssignmentsQueryParamsTypeField.Encoded | undefined
  }
}

/**
 * The Box API's GetRetentionPolicyByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyByIdOptionalsInput extends S.Opaque<
  GetRetentionPolicyByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetRetentionPolicyByIdQueryParams, GetRetentionPolicyByIdQueryParams.Encoded> =>
        GetRetentionPolicyByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetRetentionPolicyByIdHeaders, GetRetentionPolicyByIdHeaders.Encoded> =>
        GetRetentionPolicyByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetRetentionPolicyByIdOptionalsInput", {
      description: "The Box API's GetRetentionPolicyByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetRetentionPolicyByIdOptionalsInput}.
   *
   * @see {@link GetRetentionPolicyByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetRetentionPolicyByIdQueryParams.Encoded | undefined
    readonly headers?: GetRetentionPolicyByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetSignRequestByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetSignRequestByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignRequestByIdOptionalsInput extends S.Opaque<
  GetSignRequestByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetSignRequestByIdHeaders, GetSignRequestByIdHeaders.Encoded> => GetSignRequestByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetSignRequestByIdOptionalsInput", {
      description: "The Box API's GetSignRequestByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignRequestByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetSignRequestByIdOptionalsInput}.
   *
   * @see {@link GetSignRequestByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetSignRequestByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetSignRequestsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetSignRequestsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignRequestsQueryParams extends S.Opaque<
  GetSignRequestsQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParamsFields2.fields,
    ...GetCollaborationsQueryParamsFields.fields,
    senders: S.String.pipe(
      S.Array,
      S.annotateKey({
        description:
          "A list of sender emails to filter the signature requests by sender. If provided, `shared_requests` must be set to `true`."
      }),
      S.optional
    ),
    sharedRequests: S.Boolean.pipe(
      S.annotateKey({
        description:
          "If set to `true`, only includes requests that user is not an owner, but user is a collaborator. Collaborator access is determined by the user access level of the sign files of the request. Default is `false`. Must be set to `true` if `senders` are provided."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetSignRequestsQueryParams", {
      description: "The Box API's GetSignRequestsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignRequestsQueryParams {
  /**
   * Encoded representation of {@link GetSignRequestsQueryParams}.
   *
   * @see {@link GetSignRequestsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends GetEnterpriseMetadataTemplatesQueryParamsFields2.Encoded, GetCollaborationsQueryParamsFields.Encoded {
    readonly senders?: ReadonlyArray<string> | undefined
    readonly sharedRequests?: boolean | undefined
  }
}

/**
 * The Box API's GetSignTemplateByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetSignTemplateByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignTemplateByIdOptionalsInput extends S.Opaque<
  GetSignTemplateByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetSignTemplateByIdHeaders, GetSignTemplateByIdHeaders.Encoded> =>
        GetSignTemplateByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetSignTemplateByIdOptionalsInput", {
      description: "The Box API's GetSignTemplateByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignTemplateByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetSignTemplateByIdOptionalsInput}.
   *
   * @see {@link GetSignTemplateByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetSignTemplateByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetUserByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetUserByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUserByIdOptionalsInput extends S.Opaque<GetUserByIdOptionalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetUserByIdQueryParams, GetUserByIdQueryParams.Encoded> => GetUserByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetUserByIdHeaders, GetUserByIdHeaders.Encoded> => GetUserByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetUserByIdOptionalsInput", {
      description: "The Box API's GetUserByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUserByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetUserByIdOptionalsInput}.
   *
   * @see {@link GetUserByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetUserByIdQueryParams.Encoded | undefined
    readonly headers?: GetUserByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetWebhookByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetWebhookByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetWebhookByIdOptionalsInput extends S.Opaque<
  GetWebhookByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetWebhookByIdHeaders, GetWebhookByIdHeaders.Encoded> => GetWebhookByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetWebhookByIdOptionalsInput", {
      description: "The Box API's GetWebhookByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetWebhookByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetWebhookByIdOptionalsInput}.
   *
   * @see {@link GetWebhookByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetWebhookByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetZipDownloadStatusOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetZipDownloadStatusOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetZipDownloadStatusOptionalsInput extends S.Opaque<
  GetZipDownloadStatusOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetZipDownloadStatusHeaders, GetZipDownloadStatusHeaders.Encoded> =>
        GetZipDownloadStatusHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetZipDownloadStatusOptionalsInput", {
      description: "The Box API's GetZipDownloadStatusOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetZipDownloadStatusOptionalsInput {
  /**
   * Encoded representation of {@link GetZipDownloadStatusOptionalsInput}.
   *
   * @see {@link GetZipDownloadStatusOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetZipDownloadStatusHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's Metadata values, as box-node-sdk declares them.
 *
 * @see {@link Metadata.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const Metadata = S.suspend((): S.ConstraintCodec<MetadataBase, MetadataBase.Encoded> => MetadataBase).pipe(
  $I.annotate("Metadata", { description: "The Box API's Metadata values, as box-node-sdk declares them." })
)

export type Metadata = typeof Metadata.Type

export declare namespace Metadata {
  /**
   * Encoded representation of {@link Metadata}.
   *
   * @see {@link Metadata} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataBase.Encoded
}

/**
 * The Box API's MetadataCascadePolicy record, as box-node-sdk declares it.
 *
 * @see {@link MetadataCascadePolicy.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataCascadePolicy extends S.Opaque<MetadataCascadePolicy, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The ID of the metadata cascade policy object." })),
    type: S.suspend(
      (): S.ConstraintCodec<MetadataCascadePolicyTypeField, MetadataCascadePolicyTypeField.Encoded> =>
        MetadataCascadePolicyTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `metadata_cascade_policy`." })),
    ownerEnterprise: S.suspend(
      (): S.ConstraintCodec<
        MetadataCascadePolicyOwnerEnterpriseField,
        MetadataCascadePolicyOwnerEnterpriseField.Encoded
      > => MetadataCascadePolicyOwnerEnterpriseField
    ).pipe(S.annotateKey({ description: "The enterprise that owns this policy." }), S.optional),
    parent: S.suspend(
      (): S.ConstraintCodec<MetadataCascadePolicyParentField, MetadataCascadePolicyParentField.Encoded> =>
        MetadataCascadePolicyParentField
    ).pipe(S.annotateKey({ description: "Represent the folder the policy is applied to." }), S.optional),
    ...MetadataBaseFields.fields,
    scope: S.String.pipe(
      S.annotateKey({
        description:
          "The scope of the metadata cascade policy can either be `global` or `enterprise_*`. The `global` scope is used for policies that are available to any Box enterprise. The `enterprise_*` scope represents policies that have been created within a specific enterprise, where `*` will be the ID of that enterprise."
      }),
      S.optional
    ),
    ...MetadataCascadePolicyFields.fields,
    templateKey: S.String.pipe(
      S.annotateKey({
        description:
          "The key of the template that is cascaded down to the folder's children. In many cases the template key is automatically derived of its display name, for example `Contract Template` would become `contractTemplate`. In some cases the creator of the template will have provided its own template key. Please [list the templates for an enterprise][list], or get all instances on a [file][file] or [folder][folder] to inspect a template's key. [list]: https://developer.box.com/reference/get-metadata-templates-enterprise [file]: https://developer.box.com/reference/get-files-id-metadata [folder]: https://developer.box.com/reference/get-folders-id-metadata"
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("MetadataCascadePolicy", {
      description: "The Box API's MetadataCascadePolicy record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataCascadePolicy {
  /**
   * Encoded representation of {@link MetadataCascadePolicy}.
   *
   * @see {@link MetadataCascadePolicy} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends CopyFileRequestBodyParentField.Encoded, MetadataBaseFields.Encoded, MetadataCascadePolicyFields.Encoded {
    readonly type: MetadataCascadePolicyTypeField.Encoded
    readonly ownerEnterprise?: MetadataCascadePolicyOwnerEnterpriseField.Encoded | undefined
    readonly parent?: MetadataCascadePolicyParentField.Encoded | undefined
  }
}

/**
 * The Box API's MetadataTemplateFieldsField record, as box-node-sdk declares it.
 *
 * @see {@link MetadataTemplateFieldsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplateFieldsField extends S.Opaque<
  MetadataTemplateFieldsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<MetadataTemplateFieldsTypeField, MetadataTemplateFieldsTypeField.Encoded> =>
        MetadataTemplateFieldsTypeField
    ).pipe(
      S.annotateKey({
        description:
          "The type of field. The basic fields are a `string` field for text, a `float` field for numbers, and a `date` fields to present the user with a date-time picker. Additionally, metadata templates support an `enum` field for a basic list of items, and `multiSelect` field for a similar list of items where the user can select more than one value. Metadata taxonomies are also supported as a `taxonomy` field type with a specific set of additional properties, which describe its structure. **Note**: The `integer` value is deprecated. It is still present in the response, but cannot be used in the POST request."
      })
    ),
    ...MetadataTemplateFieldsFieldFields.fields,
    key: S.String.pipe(
      S.annotateKey({
        description:
          "A unique identifier for the field. The identifier must be unique within the template to which it belongs."
      })
    ),
    displayName: S.String.pipe(
      S.annotateKey({
        description: "The display name of the field as it is shown to the user in the web and mobile apps."
      })
    ),
    ...FileFields4.fields,
    description: S.String.pipe(
      S.annotateKey({ description: "A description of the field. This is not shown to the user." }),
      S.optional
    ),
    ...MetadataTemplateFields.fields,
    hidden: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether this field is hidden in the UI for the user and can only be set through the API instead."
      }),
      S.optional
    ),
    options: S.suspend(
      (): S.ConstraintCodec<MetadataTemplateFieldsOptionsField, MetadataTemplateFieldsOptionsField.Encoded> =>
        MetadataTemplateFieldsOptionsField
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "A list of options for this field. This is used in combination with the `enum` and `multiSelect` field types."
      }),
      S.optional
    ),
    taxonomyKey: S.String.pipe(
      S.annotateKey({
        description:
          "The unique key of the metadata taxonomy to use for this taxonomy field. This property is required when the field `type` is set to `taxonomy`."
      }),
      S.optional
    ),
    taxonomyId: S.String.pipe(
      S.annotateKey({
        description:
          "The unique ID of the metadata taxonomy to use for this taxonomy field. This property is required when the field `type` is set to `taxonomy`."
      }),
      S.optional
    ),
    namespace: S.String.pipe(
      S.annotateKey({
        description:
          "The namespace of the metadata taxonomy to use for this taxonomy field. This property is required when the field `type` is set to `taxonomy`."
      }),
      S.optional
    ),
    optionsRules: S.suspend(
      (): S.ConstraintCodec<MetadataTemplateFieldsOptionsRulesField, MetadataTemplateFieldsOptionsRulesField.Encoded> =>
        MetadataTemplateFieldsOptionsRulesField
    ).pipe(
      S.annotateKey({
        description:
          "An object defining additional rules for the options of the taxonomy field. This property is required when the field `type` is set to `taxonomy`."
      }),
      S.optional
    ),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique ID of the metadata template field." }), S.optional)
  }).pipe(
    $I.annotate("MetadataTemplateFieldsField", {
      description: "The Box API's MetadataTemplateFieldsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataTemplateFieldsField {
  /**
   * Encoded representation of {@link MetadataTemplateFieldsField}.
   *
   * @see {@link MetadataTemplateFieldsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      MetadataTemplateFieldsFieldFields.Encoded,
      FileFields4.Encoded,
      MetadataTemplateFields.Encoded,
      PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type: MetadataTemplateFieldsTypeField.Encoded
    readonly displayName: string
    readonly options?: ReadonlyArray<MetadataTemplateFieldsOptionsField.Encoded> | undefined
    readonly taxonomyKey?: string | undefined
    readonly taxonomyId?: string | undefined
    readonly namespace?: string | undefined
    readonly optionsRules?: MetadataTemplateFieldsOptionsRulesField.Encoded | undefined
  }
}

/**
 * The Box API's RealtimeServers record, as box-node-sdk declares it.
 *
 * @see {@link RealtimeServers.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RealtimeServers extends S.Opaque<RealtimeServers, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventsFields.fields,
    chunkSize: S.Finite.pipe(S.annotateKey({ description: "The number of items in this response." }), S.optional),
    entries: S.suspend((): S.ConstraintCodec<RealtimeServer, RealtimeServer.Encoded> => RealtimeServer).pipe(
      S.Array,
      S.annotateKey({ description: "A list of real-time servers." }),
      S.optional
    )
  }).pipe(
    $I.annotate("RealtimeServers", {
      description: "The Box API's RealtimeServers record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RealtimeServers {
  /**
   * Encoded representation of {@link RealtimeServers}.
   *
   * @see {@link RealtimeServers} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventsFields.Encoded {
    readonly entries?: ReadonlyArray<RealtimeServer.Encoded> | undefined
  }
}

/**
 * The Box API's ResendSignRequestOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link ResendSignRequestOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ResendSignRequestOptionalsInput extends S.Opaque<
  ResendSignRequestOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<ResendSignRequestHeaders, ResendSignRequestHeaders.Encoded> => ResendSignRequestHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("ResendSignRequestOptionalsInput", {
      description: "The Box API's ResendSignRequestOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ResendSignRequestOptionalsInput {
  /**
   * Encoded representation of {@link ResendSignRequestOptionalsInput}.
   *
   * @see {@link ResendSignRequestOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: ResendSignRequestHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's RetentionPolicyMini record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicyMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyMini extends S.Opaque<RetentionPolicyMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier that represents a retention policy." })),
    type: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyBaseTypeField, RetentionPolicyBaseTypeField.Encoded> =>
        RetentionPolicyBaseTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `retention_policy`." })),
    policyName: S.String.pipe(S.optional),
    retentionLength: S.String.pipe(S.optional),
    dispositionAction: S.suspend(
      (): S.ConstraintCodec<
        RetentionPolicyMiniDispositionActionField,
        RetentionPolicyMiniDispositionActionField.Encoded
      > => RetentionPolicyMiniDispositionActionField
    ).pipe(S.optional),
    maxExtensionLength: S.suspend(
      (): S.ConstraintCodec<
        RetentionPolicyMaxExtensionLengthResponse,
        RetentionPolicyMaxExtensionLengthResponse.Encoded
      > => RetentionPolicyMaxExtensionLengthResponse
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("RetentionPolicyMini", {
      description: "The Box API's RetentionPolicyMini record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicyMini {
  /**
   * Encoded representation of {@link RetentionPolicyMini}.
   *
   * @see {@link RetentionPolicyMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: RetentionPolicyBaseTypeField.Encoded
    readonly policyName?: string | undefined
    readonly retentionLength?: string | undefined
    readonly dispositionAction?: RetentionPolicyMiniDispositionActionField.Encoded | undefined
    readonly maxExtensionLength?: RetentionPolicyMaxExtensionLengthResponse.Encoded | undefined
  }
}

/**
 * The Box API's SharedLinkOtpWritableAllowlist record, as box-node-sdk declares it.
 *
 * @see {@link SharedLinkOtpWritableAllowlist.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SharedLinkOtpWritableAllowlist extends S.Opaque<
  SharedLinkOtpWritableAllowlist,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    mode: S.suspend(
      (): S.ConstraintCodec<SharedLinkOtpWritableAllowlistModeField, SharedLinkOtpWritableAllowlistModeField.Encoded> =>
        SharedLinkOtpWritableAllowlistModeField
    ).pipe(
      S.annotateKey({
        description: "Set to `allowlist` to restrict OTP requests to emails matching an entry on the `allowlist`."
      })
    ),
    allowlist: S.suspend(
      (): S.ConstraintCodec<SharedLinkOtpAllowlistEntryWritable, SharedLinkOtpAllowlistEntryWritable.Encoded> =>
        SharedLinkOtpAllowlistEntryWritable
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "The list of email and domain entries that are permitted to access the shared link when `mode` is `allowlist`. Anonymous users whose email matches an entry can request and verify a one-time-passcode. Providing this field replaces the entire existing allowlist; passing an empty array clears all entries. Required when `mode` is `allowlist`."
      })
    )
  }).pipe(
    $I.annotate("SharedLinkOtpWritableAllowlist", {
      description: "The Box API's SharedLinkOtpWritableAllowlist record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SharedLinkOtpWritableAllowlist {
  /**
   * Encoded representation of {@link SharedLinkOtpWritableAllowlist}.
   *
   * @see {@link SharedLinkOtpWritableAllowlist} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mode: SharedLinkOtpWritableAllowlistModeField.Encoded
    readonly allowlist: ReadonlyArray<SharedLinkOtpAllowlistEntryWritable.Encoded>
  }
}

/**
 * The fields SignRequest writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestFields extends S.Opaque<SignRequestFields, { readonly brand: unique symbol }>()(
  S.Struct({
    isDocumentPreparationNeeded: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Indicates if the sender should receive a `prepare_url` in the response to complete document preparation using the UI."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields.fields,
    redirectUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "When specified, the signature request will be redirected to this url when a document is signed."
      }),
      S.optional
    ),
    declinedRedirectUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "The uri that a signer will be redirected to after declining to sign a document." }),
      S.optional
    ),
    areTextSignaturesEnabled: S.Boolean.pipe(
      S.annotateKey({ description: "Disables the usage of signatures generated by typing (text)." }),
      S.optional
    ),
    ...SignTemplateFields.fields,
    emailSubject: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Subject of sign request email. This is cleaned by sign request. If this field is not passed, a default subject will be used."
      }),
      S.optional
    ),
    emailMessage: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Message to include in sign request email. The field is cleaned through sanitization of specific characters. However, some html tags are allowed. Links included in the message are also converted to hyperlinks in the email. The message may contain the following html tags including `a`, `abbr`, `b`, `blockquote`, `code`, `em`, `i`, `ul`, `li`, `ol`, and `strong`. Be aware that when the text to html ratio is too high, the email may end up in spam filters. Custom styles on these tags are not allowed. If this field is not passed, a default message will be used."
      }),
      S.optional
    ),
    areRemindersEnabled: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Reminds signers to sign a document on day 3, 8, 13 and 18. Reminders are only sent to outstanding signers."
      }),
      S.optional
    ),
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.annotateKey({ description: "Name of the signature request." }), S.optional),
    prefillTags: S.suspend(
      (): S.ConstraintCodec<SignRequestPrefillTag, SignRequestPrefillTag.Encoded> => SignRequestPrefillTag
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "When a document contains sign-related tags in the content, you can prefill them using this `prefill_tags` by referencing the 'id' of the tag as the `external_id` field of the prefill tag."
      }),
      S.optional
    ),
    ...SignTemplateFields2.fields,
    externalId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "This can be used to reference an ID in an external system that the sign request is related to."
      }),
      S.optional
    ),
    templateId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "When a signature request is created from a template this field will indicate the id of that template."
      }),
      S.optional
    ),
    externalSystemName: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Used as an optional system name to appear in the signature log next to the signers who have been assigned the `embed_url_external_id`."
      }),
      S.optional
    ),
    ...SignTemplateFields3.fields,
    requestFlow: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The flow type of the sign request. Values can include `standard` or `cfr11`. When not specified during creation, a default is chosen based on admin settings."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestFields", {
      description: "The fields SignRequest writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestFields {
  /**
   * Encoded representation of {@link SignRequestFields}.
   *
   * @see {@link SignRequestFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      SignRequestCreateSignerFields.Encoded,
      SignTemplateFields.Encoded,
      EventSourceClassificationField.Encoded,
      SignTemplateFields2.Encoded,
      SignTemplateFields3.Encoded {
    readonly isDocumentPreparationNeeded?: boolean | undefined
    readonly areTextSignaturesEnabled?: boolean | undefined
    readonly areRemindersEnabled?: boolean | undefined
    readonly prefillTags?: ReadonlyArray<SignRequestPrefillTag.Encoded> | undefined
    readonly externalId?: string | null | undefined
    readonly templateId?: string | null | undefined
    readonly externalSystemName?: string | null | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputValidation values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestSignerInputValidation = S.Union([
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputEmailValidation, SignRequestSignerInputEmailValidation.Encoded> =>
      SignRequestSignerInputEmailValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputCustomValidation, SignRequestSignerInputCustomValidation.Encoded> =>
      SignRequestSignerInputCustomValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputZipValidation, SignRequestSignerInputZipValidation.Encoded> =>
      SignRequestSignerInputZipValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputZip4Validation, SignRequestSignerInputZip4Validation.Encoded> =>
      SignRequestSignerInputZip4Validation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputZipjpValidation, SignRequestSignerInputZipjpValidation.Encoded> =>
      SignRequestSignerInputZipjpValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputSsnValidation, SignRequestSignerInputSsnValidation.Encoded> =>
      SignRequestSignerInputSsnValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<
      SignRequestSignerInputNumberWithPeriodValidation,
      SignRequestSignerInputNumberWithPeriodValidation.Encoded
    > => SignRequestSignerInputNumberWithPeriodValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<
      SignRequestSignerInputNumberWithCommaValidation,
      SignRequestSignerInputNumberWithCommaValidation.Encoded
    > => SignRequestSignerInputNumberWithCommaValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputDateIsoValidation, SignRequestSignerInputDateIsoValidation.Encoded> =>
      SignRequestSignerInputDateIsoValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputDateUsValidation, SignRequestSignerInputDateUsValidation.Encoded> =>
      SignRequestSignerInputDateUsValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputDateEuValidation, SignRequestSignerInputDateEuValidation.Encoded> =>
      SignRequestSignerInputDateEuValidation
  ),
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerInputDateAsiaValidation, SignRequestSignerInputDateAsiaValidation.Encoded> =>
      SignRequestSignerInputDateAsiaValidation
  )
]).pipe(
  $I.annotate("SignRequestSignerInputValidation", {
    description: "The Box API's SignRequestSignerInputValidation values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputValidation = typeof SignRequestSignerInputValidation.Type

export declare namespace SignRequestSignerInputValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputValidation}.
   *
   * @see {@link SignRequestSignerInputValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | SignRequestSignerInputEmailValidation.Encoded
    | SignRequestSignerInputCustomValidation.Encoded
    | SignRequestSignerInputZipValidation.Encoded
    | SignRequestSignerInputZip4Validation.Encoded
    | SignRequestSignerInputZipjpValidation.Encoded
    | SignRequestSignerInputSsnValidation.Encoded
    | SignRequestSignerInputNumberWithPeriodValidation.Encoded
    | SignRequestSignerInputNumberWithCommaValidation.Encoded
    | SignRequestSignerInputDateIsoValidation.Encoded
    | SignRequestSignerInputDateUsValidation.Encoded
    | SignRequestSignerInputDateEuValidation.Encoded
    | SignRequestSignerInputDateAsiaValidation.Encoded
}

/**
 * The Box API's SignRequestSignerVerificationMethod values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerVerificationMethod.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestSignerVerificationMethod = S.Union([
  S.suspend(
    (): S.ConstraintCodec<SignRequestSignerVerificationMethodLogin, SignRequestSignerVerificationMethodLogin.Encoded> =>
      SignRequestSignerVerificationMethodLogin
  ),
  S.suspend(
    (): S.ConstraintCodec<
      SignRequestSignerVerificationMethodPhoneSms,
      SignRequestSignerVerificationMethodPhoneSms.Encoded
    > => SignRequestSignerVerificationMethodPhoneSms
  ),
  S.suspend(
    (): S.ConstraintCodec<
      SignRequestSignerVerificationMethodCacPiv,
      SignRequestSignerVerificationMethodCacPiv.Encoded
    > => SignRequestSignerVerificationMethodCacPiv
  )
]).pipe(
  $I.annotate("SignRequestSignerVerificationMethod", {
    description: "The Box API's SignRequestSignerVerificationMethod values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerVerificationMethod = typeof SignRequestSignerVerificationMethod.Type

export declare namespace SignRequestSignerVerificationMethod {
  /**
   * Encoded representation of {@link SignRequestSignerVerificationMethod}.
   *
   * @see {@link SignRequestSignerVerificationMethod} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | SignRequestSignerVerificationMethodLogin.Encoded
    | SignRequestSignerVerificationMethodPhoneSms.Encoded
    | SignRequestSignerVerificationMethodCacPiv.Encoded
}

/**
 * What a caller gives box-node-sdk's signRequests.cancelSignRequest operation.
 *
 * @see {@link SignRequestsCancelSignRequestPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestsCancelSignRequestPayload extends S.Opaque<
  SignRequestsCancelSignRequestPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    signRequestId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CancelSignRequestOptionalsInput, CancelSignRequestOptionalsInput.Encoded> =>
        CancelSignRequestOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("SignRequestsCancelSignRequestPayload", {
      description: "What a caller gives box-node-sdk's signRequests.cancelSignRequest operation."
    })
  )
) {}

export declare namespace SignRequestsCancelSignRequestPayload {
  /**
   * Encoded representation of {@link SignRequestsCancelSignRequestPayload}.
   *
   * @see {@link SignRequestsCancelSignRequestPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly signRequestId: string
    readonly optionalsInput?: CancelSignRequestOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's SignTemplateAdditionalInfoField record, as box-node-sdk declares it.
 *
 * @see {@link SignTemplateAdditionalInfoField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplateAdditionalInfoField extends S.Opaque<
  SignTemplateAdditionalInfoField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    nonEditable: S.suspend(
      (): S.ConstraintCodec<
        SignTemplateAdditionalInfoNonEditableField,
        SignTemplateAdditionalInfoNonEditableField.Encoded
      > => SignTemplateAdditionalInfoNonEditableField
    ).pipe(S.Array, S.annotateKey({ description: "Non editable fields." }), S.optional),
    required: S.suspend(
      (): S.ConstraintCodec<SignTemplateAdditionalInfoRequiredField, SignTemplateAdditionalInfoRequiredField.Encoded> =>
        SignTemplateAdditionalInfoRequiredField
    ).pipe(S.annotateKey({ description: "Required fields." }), S.optional)
  }).pipe(
    $I.annotate("SignTemplateAdditionalInfoField", {
      description: "The Box API's SignTemplateAdditionalInfoField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignTemplateAdditionalInfoField {
  /**
   * Encoded representation of {@link SignTemplateAdditionalInfoField}.
   *
   * @see {@link SignTemplateAdditionalInfoField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly nonEditable?: ReadonlyArray<SignTemplateAdditionalInfoNonEditableField.Encoded> | undefined
    readonly required?: SignTemplateAdditionalInfoRequiredField.Encoded | undefined
  }
}

/**
 * The Box API's TemplateSignerVerificationMethod values, as box-node-sdk declares them.
 *
 * @see {@link TemplateSignerVerificationMethod.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TemplateSignerVerificationMethod = S.Union([
  S.suspend(
    (): S.ConstraintCodec<TemplateSignerVerificationMethodLogin, TemplateSignerVerificationMethodLogin.Encoded> =>
      TemplateSignerVerificationMethodLogin
  ),
  S.suspend(
    (): S.ConstraintCodec<TemplateSignerVerificationMethodPhoneSms, TemplateSignerVerificationMethodPhoneSms.Encoded> =>
      TemplateSignerVerificationMethodPhoneSms
  ),
  S.suspend(
    (): S.ConstraintCodec<TemplateSignerVerificationMethodCacPiv, TemplateSignerVerificationMethodCacPiv.Encoded> =>
      TemplateSignerVerificationMethodCacPiv
  )
]).pipe(
  $I.annotate("TemplateSignerVerificationMethod", {
    description: "The Box API's TemplateSignerVerificationMethod values, as box-node-sdk declares them."
  })
)

export type TemplateSignerVerificationMethod = typeof TemplateSignerVerificationMethod.Type

export declare namespace TemplateSignerVerificationMethod {
  /**
   * Encoded representation of {@link TemplateSignerVerificationMethod}.
   *
   * @see {@link TemplateSignerVerificationMethod} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | TemplateSignerVerificationMethodLogin.Encoded
    | TemplateSignerVerificationMethodPhoneSms.Encoded
    | TemplateSignerVerificationMethodCacPiv.Encoded
}

/**
 * The Box API's UpdateCollaborationByIdRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link UpdateCollaborationByIdRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateCollaborationByIdRequestBody extends S.Opaque<
  UpdateCollaborationByIdRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    role: S.suspend(
      (): S.ConstraintCodec<
        UpdateCollaborationByIdRequestBodyRoleField,
        UpdateCollaborationByIdRequestBodyRoleField.Encoded
      > => UpdateCollaborationByIdRequestBodyRoleField
    ).pipe(S.annotateKey({ description: "The level of access granted." }), S.optional),
    status: S.suspend(
      (): S.ConstraintCodec<
        UpdateCollaborationByIdRequestBodyStatusField,
        UpdateCollaborationByIdRequestBodyStatusField.Encoded
      > => UpdateCollaborationByIdRequestBodyStatusField
    ).pipe(
      S.annotateKey({
        description:
          "Set the status of a `pending` collaboration invitation, effectively accepting, or rejecting the invite."
      }),
      S.optional
    ),
    ...CreateCollaborationRequestBodyFields.fields,
    expiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description:
          "Update the expiration date for the collaboration. At this date, the collaboration will be automatically removed from the item. This feature will only work if the **Automatically remove invited collaborators: Allow folder owners to extend the expiry date** setting has been enabled in the **Enterprise Settings** of the **Admin Console**. When the setting is not enabled, collaborations can not have an expiry date and a value for this field will be result in an error. Additionally, a collaboration can only be given an expiration if it was created after the **Automatically remove invited collaborator** setting was enabled."
      }),
      S.optional
    ),
    ...CreateCollaborationRequestBodyFields2.fields
  }).pipe(
    $I.annotate("UpdateCollaborationByIdRequestBody", {
      description: "The Box API's UpdateCollaborationByIdRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateCollaborationByIdRequestBody {
  /**
   * Encoded representation of {@link UpdateCollaborationByIdRequestBody}.
   *
   * @see {@link UpdateCollaborationByIdRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends CreateCollaborationRequestBodyFields.Encoded, CreateCollaborationRequestBodyFields2.Encoded {
    readonly role?: UpdateCollaborationByIdRequestBodyRoleField.Encoded | undefined
    readonly status?: UpdateCollaborationByIdRequestBodyStatusField.Encoded | undefined
  }
}

/**
 * The Box API's UpdateFileByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdHeaders extends S.Opaque<UpdateFileByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DeleteFileByIdHeaders.fields
  }).pipe(
    $I.annotate("UpdateFileByIdHeaders", {
      description: "The Box API's UpdateFileByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdHeaders {
  /**
   * Encoded representation of {@link UpdateFileByIdHeaders}.
   *
   * @see {@link UpdateFileByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends DeleteFileByIdHeaders.Encoded {}
}

/**
 * The Box API's UpdateFileByIdRequestBodyLockField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdRequestBodyLockField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodyLockField extends S.Opaque<
  UpdateFileByIdRequestBodyLockField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    access: S.suspend(
      (): S.ConstraintCodec<
        UpdateFileByIdRequestBodyLockAccessField,
        UpdateFileByIdRequestBodyLockAccessField.Encoded
      > => UpdateFileByIdRequestBodyLockAccessField
    ).pipe(S.annotateKey({ description: "The type of this object." }), S.optional),
    ...CreateCollaborationRequestBodyFields.fields,
    expiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "Defines the time at which the lock expires." }),
      S.optional
    ),
    ...FileFullLockFieldFields.fields,
    isDownloadPrevented: S.Boolean.pipe(
      S.annotateKey({ description: "Defines if the file can be downloaded while it is locked." }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodyLockField", {
      description: "The Box API's UpdateFileByIdRequestBodyLockField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodyLockField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodyLockField}.
   *
   * @see {@link UpdateFileByIdRequestBodyLockField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateCollaborationRequestBodyFields.Encoded, FileFullLockFieldFields.Encoded {
    readonly access?: UpdateFileByIdRequestBodyLockAccessField.Encoded | undefined
  }
}

/**
 * The Box API's UpdateFolderByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdHeaders extends S.Opaque<UpdateFolderByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DeleteFileByIdHeaders.fields
  }).pipe(
    $I.annotate("UpdateFolderByIdHeaders", {
      description: "The Box API's UpdateFolderByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdHeaders {
  /**
   * Encoded representation of {@link UpdateFolderByIdHeaders}.
   *
   * @see {@link UpdateFolderByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends DeleteFileByIdHeaders.Encoded {}
}

/**
 * The Box API's UpdateFolderByIdRequestBodyCollectionsField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdRequestBodyCollectionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdRequestBodyCollectionsField extends S.Opaque<
  UpdateFolderByIdRequestBodyCollectionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UpdateFileByIdRequestBodyCollectionsField.fields
  }).pipe(
    $I.annotate("UpdateFolderByIdRequestBodyCollectionsField", {
      description: "The Box API's UpdateFolderByIdRequestBodyCollectionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdRequestBodyCollectionsField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodyCollectionsField}.
   *
   * @see {@link UpdateFolderByIdRequestBodyCollectionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateFileByIdRequestBodyCollectionsField.Encoded {}
}

/**
 * The Box API's UpdateFolderByIdRequestBodyParentField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdRequestBodyParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdRequestBodyParentField extends S.Opaque<
  UpdateFolderByIdRequestBodyParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UpdateFileByIdRequestBodyParentField.fields
  }).pipe(
    $I.annotate("UpdateFolderByIdRequestBodyParentField", {
      description: "The Box API's UpdateFolderByIdRequestBodyParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdRequestBodyParentField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodyParentField}.
   *
   * @see {@link UpdateFolderByIdRequestBodyParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateFileByIdRequestBodyParentField.Encoded {}
}

/**
 * The Box API's UpdateWebhookByIdRequestBodyTargetField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateWebhookByIdRequestBodyTargetField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateWebhookByIdRequestBodyTargetField extends S.Opaque<
  UpdateWebhookByIdRequestBodyTargetField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateWebhookRequestBodyTargetFieldFields.fields,
    type: S.suspend(
      (): S.ConstraintCodec<
        UpdateWebhookByIdRequestBodyTargetTypeField,
        UpdateWebhookByIdRequestBodyTargetTypeField.Encoded
      > => UpdateWebhookByIdRequestBodyTargetTypeField
    ).pipe(S.annotateKey({ description: "The type of item to trigger a webhook." }), S.optional)
  }).pipe(
    $I.annotate("UpdateWebhookByIdRequestBodyTargetField", {
      description: "The Box API's UpdateWebhookByIdRequestBodyTargetField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateWebhookByIdRequestBodyTargetField {
  /**
   * Encoded representation of {@link UpdateWebhookByIdRequestBodyTargetField}.
   *
   * @see {@link UpdateWebhookByIdRequestBodyTargetField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateWebhookRequestBodyTargetFieldFields.Encoded {
    readonly type?: UpdateWebhookByIdRequestBodyTargetTypeField.Encoded | undefined
  }
}

/**
 * The Box API's UploadPartPlanHit record, as box-node-sdk declares it.
 *
 * @see {@link UploadPartPlanHit.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadPartPlanHit extends S.Opaque<UploadPartPlanHit, { readonly brand: unique symbol }>()(
  S.Struct({
    ...UploadPartPlan.fields,
    partId: S.String.pipe(S.annotateKey({ description: "The unique ID of the chunk." }))
  }).pipe(
    $I.annotate("UploadPartPlanHit", {
      description: "The Box API's UploadPartPlanHit record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadPartPlanHit {
  /**
   * Encoded representation of {@link UploadPartPlanHit}.
   *
   * @see {@link UploadPartPlanHit} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UploadPartPlan.Encoded {
    readonly partId: string
  }
}

/**
 * The Box API's UploadSessionPlanRequest record, as box-node-sdk declares it.
 *
 * @see {@link UploadSessionPlanRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadSessionPlanRequest extends S.Opaque<UploadSessionPlanRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    parts: S.suspend((): S.ConstraintCodec<UploadPartPlan, UploadPartPlan.Encoded> => UploadPartPlan).pipe(
      S.Array,
      S.annotateKey({ description: "The list of parts to check for existence." })
    )
  }).pipe(
    $I.annotate("UploadSessionPlanRequest", {
      description: "The Box API's UploadSessionPlanRequest record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadSessionPlanRequest {
  /**
   * Encoded representation of {@link UploadSessionPlanRequest}.
   *
   * @see {@link UploadSessionPlanRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly parts: ReadonlyArray<UploadPartPlan.Encoded>
  }
}

/**
 * What a caller gives box-node-sdk's uploads.preflightFileUploadCheck operation.
 *
 * @see {@link UploadsPreflightFileUploadCheckPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadsPreflightFileUploadCheckPayload extends S.Opaque<
  UploadsPreflightFileUploadCheckPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<PreflightFileUploadCheckRequestBody, PreflightFileUploadCheckRequestBody.Encoded> =>
        PreflightFileUploadCheckRequestBody
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<PreflightFileUploadCheckHeadersInput, PreflightFileUploadCheckHeadersInput.Encoded> =>
        PreflightFileUploadCheckHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UploadsPreflightFileUploadCheckPayload", {
      description: "What a caller gives box-node-sdk's uploads.preflightFileUploadCheck operation."
    })
  )
) {}

export declare namespace UploadsPreflightFileUploadCheckPayload {
  /**
   * Encoded representation of {@link UploadsPreflightFileUploadCheckPayload}.
   *
   * @see {@link UploadsPreflightFileUploadCheckPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody?: PreflightFileUploadCheckRequestBody.Encoded | undefined
    readonly headersInput?: PreflightFileUploadCheckHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The fields UserFull writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UserFullFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserFullFields2 extends S.Opaque<UserFullFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    trackingCodes: S.suspend((): S.ConstraintCodec<TrackingCode, TrackingCode.Encoded> => TrackingCode).pipe(
      S.Array,
      S.optional
    ),
    canSeeManagedUsers: S.Boolean.pipe(S.optional)
  }).pipe(
    $I.annotate("UserFullFields2", {
      description: "The fields UserFull writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UserFullFields2 {
  /**
   * Encoded representation of {@link UserFullFields2}.
   *
   * @see {@link UserFullFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly trackingCodes?: ReadonlyArray<TrackingCode.Encoded> | undefined
    readonly canSeeManagedUsers?: boolean | undefined
  }
}

/**
 * What a caller gives box-node-sdk's users.getUserMe operation.
 *
 * @see {@link UsersGetUserMePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UsersGetUserMePayload extends S.Opaque<UsersGetUserMePayload, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetUserMeQueryParams, GetUserMeQueryParams.Encoded> => GetUserMeQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetUserMeHeadersInput, GetUserMeHeadersInput.Encoded> => GetUserMeHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UsersGetUserMePayload", {
      description: "What a caller gives box-node-sdk's users.getUserMe operation."
    })
  )
) {}

export declare namespace UsersGetUserMePayload {
  /**
   * Encoded representation of {@link UsersGetUserMePayload}.
   *
   * @see {@link UsersGetUserMePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetUserMeQueryParams.Encoded | undefined
    readonly headersInput?: GetUserMeHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's WebhookMiniTargetField record, as box-node-sdk declares it.
 *
 * @see {@link WebhookMiniTargetField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhookMiniTargetField extends S.Opaque<WebhookMiniTargetField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateWebhookRequestBodyTargetFieldFields.fields,
    type: S.suspend(
      (): S.ConstraintCodec<WebhookMiniTargetTypeField, WebhookMiniTargetTypeField.Encoded> =>
        WebhookMiniTargetTypeField
    ).pipe(S.annotateKey({ description: "The type of item to trigger a webhook." }), S.optional)
  }).pipe(
    $I.annotate("WebhookMiniTargetField", {
      description: "The Box API's WebhookMiniTargetField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace WebhookMiniTargetField {
  /**
   * Encoded representation of {@link WebhookMiniTargetField}.
   *
   * @see {@link WebhookMiniTargetField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateWebhookRequestBodyTargetFieldFields.Encoded {
    readonly type?: WebhookMiniTargetTypeField.Encoded | undefined
  }
}

/**
 * The Box API's ZipDownload record, as box-node-sdk declares it.
 *
 * @see {@link ZipDownload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipDownload extends S.Opaque<ZipDownload, { readonly brand: unique symbol }>()(
  S.Struct({
    downloadUrl: S.String.pipe(
      S.annotateKey({
        description:
          "The URL that can be used to download the `zip` archive. A `Get` request to this URL will start streaming the items requested. By default, this URL is only valid for a few seconds, until the `expires_at` time, unless a download is started after which it is valid for the duration of the download. It is important to note that the domain and path of this URL might change between API calls, and therefore it's important to use this URL as-is."
      }),
      S.optional
    ),
    statusUrl: S.String.pipe(
      S.annotateKey({
        description:
          "The URL that can be used to get the status of the `zip` archive being downloaded. A `Get` request to this URL will return the number of files in the archive as well as the number of items already downloaded or skipped. By default, this URL is only valid for a few seconds, until the `expires_at` time, unless a download is started after which the URL is valid for 12 hours from the start of the download. It is important to note that the domain and path of this URL might change between API calls, and therefore it's important to use this URL as-is."
      }),
      S.optional
    ),
    ...CreateCollaborationRequestBodyFields.fields,
    expiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description:
          "The time and date when this archive will expire. After this time the `status_url` and `download_url` will return an error. By default, these URLs are only valid for a few seconds, unless a download is started after which the `download_url` is valid for the duration of the download, and the `status_url` is valid for 12 hours from the start of the download."
      }),
      S.optional
    ),
    nameConflicts: S.suspend(
      (): S.ConstraintCodec<ZipDownloadNameConflictsField, ZipDownloadNameConflictsField.Encoded> =>
        ZipDownloadNameConflictsField
    ).pipe(
      S.Array,
      S.Array,
      S.annotateKey({
        description:
          "A list of conflicts that occurred when trying to create the archive. This would occur when multiple items have been requested with the same name. To solve these conflicts, the API will automatically rename an item and return a mapping between the original item's name and its new name. For every conflict, both files will be renamed and therefore this list will always be a multiple of 2."
      }),
      S.optional
    )
  }).pipe($I.annotate("ZipDownload", { description: "The Box API's ZipDownload record, as box-node-sdk declares it." }))
) {}

export declare namespace ZipDownload {
  /**
   * Encoded representation of {@link ZipDownload}.
   *
   * @see {@link ZipDownload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateCollaborationRequestBodyFields.Encoded {
    readonly downloadUrl?: string | undefined
    readonly statusUrl?: string | undefined
    readonly nameConflicts?: ReadonlyArray<ReadonlyArray<ZipDownloadNameConflictsField.Encoded>> | undefined
  }
}

/**
 * What box-node-sdk's zipDownloads.getZipDownloadStatus operation answers.
 *
 * @see {@link ZipDownloadsGetZipDownloadStatusSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ZipDownloadsGetZipDownloadStatusSuccess = S.suspend(
  (): S.ConstraintCodec<ZipDownloadStatus, ZipDownloadStatus.Encoded> => ZipDownloadStatus
).pipe(
  $I.annotate("ZipDownloadsGetZipDownloadStatusSuccess", {
    description: "What box-node-sdk's zipDownloads.getZipDownloadStatus operation answers."
  })
)

export type ZipDownloadsGetZipDownloadStatusSuccess = typeof ZipDownloadsGetZipDownloadStatusSuccess.Type

export declare namespace ZipDownloadsGetZipDownloadStatusSuccess {
  /**
   * Encoded representation of {@link ZipDownloadsGetZipDownloadStatusSuccess}.
   *
   * @see {@link ZipDownloadsGetZipDownloadStatusSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = ZipDownloadStatus.Encoded
}

/**
 * What a caller gives box-node-sdk's avatars.deleteUserAvatar operation.
 *
 * @see {@link AvatarsDeleteUserAvatarPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class AvatarsDeleteUserAvatarPayload extends S.Opaque<
  AvatarsDeleteUserAvatarPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    userId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<DeleteUserAvatarOptionalsInput, DeleteUserAvatarOptionalsInput.Encoded> =>
        DeleteUserAvatarOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("AvatarsDeleteUserAvatarPayload", {
      description: "What a caller gives box-node-sdk's avatars.deleteUserAvatar operation."
    })
  )
) {}

export declare namespace AvatarsDeleteUserAvatarPayload {
  /**
   * Encoded representation of {@link AvatarsDeleteUserAvatarPayload}.
   *
   * @see {@link AvatarsDeleteUserAvatarPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly userId: string
    readonly optionalsInput?: DeleteUserAvatarOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionCommitByUrl operation.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload extends S.Opaque<
  ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    url: S.String,
    requestBody: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionCommitByUrlRequestBody,
        CreateFileUploadSessionCommitByUrlRequestBody.Encoded
      > => CreateFileUploadSessionCommitByUrlRequestBody
    ),
    headersInput: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionCommitByUrlHeadersInput,
        CreateFileUploadSessionCommitByUrlHeadersInput.Encoded
      > => CreateFileUploadSessionCommitByUrlHeadersInput
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionCommitByUrlOptionalsInput,
        CreateFileUploadSessionCommitByUrlOptionalsInput.Encoded
      > => CreateFileUploadSessionCommitByUrlOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionCommitByUrl operation."
    })
  )
) {}

export declare namespace ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionCommitByUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly requestBody: CreateFileUploadSessionCommitByUrlRequestBody.Encoded
    readonly headersInput: CreateFileUploadSessionCommitByUrlHeadersInput.Encoded
    readonly optionalsInput?: CreateFileUploadSessionCommitByUrlOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionForExistingFile operation.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionForExistingFilePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsCreateFileUploadSessionForExistingFilePayload extends S.Opaque<
  ChunkedUploadsCreateFileUploadSessionForExistingFilePayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileId: S.String,
    requestBody: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionForExistingFileRequestBody,
        CreateFileUploadSessionForExistingFileRequestBody.Encoded
      > => CreateFileUploadSessionForExistingFileRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionForExistingFileOptionalsInput,
        CreateFileUploadSessionForExistingFileOptionalsInput.Encoded
      > => CreateFileUploadSessionForExistingFileOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsCreateFileUploadSessionForExistingFilePayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionForExistingFile operation."
    })
  )
) {}

export declare namespace ChunkedUploadsCreateFileUploadSessionForExistingFilePayload {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionForExistingFilePayload}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionForExistingFilePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly requestBody: CreateFileUploadSessionForExistingFileRequestBody.Encoded
    readonly optionalsInput?: CreateFileUploadSessionForExistingFileOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.createFileUploadSession operation.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsCreateFileUploadSessionPayload extends S.Opaque<
  ChunkedUploadsCreateFileUploadSessionPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<CreateFileUploadSessionRequestBody, CreateFileUploadSessionRequestBody.Encoded> =>
        CreateFileUploadSessionRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CreateFileUploadSessionOptionalsInput, CreateFileUploadSessionOptionalsInput.Encoded> =>
        CreateFileUploadSessionOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsCreateFileUploadSessionPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.createFileUploadSession operation."
    })
  )
) {}

export declare namespace ChunkedUploadsCreateFileUploadSessionPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionPayload}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: CreateFileUploadSessionRequestBody.Encoded
    readonly optionalsInput?: CreateFileUploadSessionOptionalsInput.Encoded | undefined
  }
}

/**
 * The fields ChunkedUploadsCreateFileUploadSessionPlanPayload writes as other Box models do, declared once and spread into each.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionPlanPayloadFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsCreateFileUploadSessionPlanPayloadFields extends S.Opaque<
  ChunkedUploadsCreateFileUploadSessionPlanPayloadFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<UploadSessionPlanRequest, UploadSessionPlanRequest.Encoded> => UploadSessionPlanRequest
    )
  }).pipe(
    $I.annotate("ChunkedUploadsCreateFileUploadSessionPlanPayloadFields", {
      description:
        "The fields ChunkedUploadsCreateFileUploadSessionPlanPayload writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace ChunkedUploadsCreateFileUploadSessionPlanPayloadFields {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionPlanPayloadFields}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionPlanPayloadFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: UploadSessionPlanRequest.Encoded
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.deleteFileUploadSessionById operation.
 *
 * @see {@link ChunkedUploadsDeleteFileUploadSessionByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsDeleteFileUploadSessionByIdPayload extends S.Opaque<
  ChunkedUploadsDeleteFileUploadSessionByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    uploadSessionId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        DeleteFileUploadSessionByIdOptionalsInput,
        DeleteFileUploadSessionByIdOptionalsInput.Encoded
      > => DeleteFileUploadSessionByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsDeleteFileUploadSessionByIdPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.deleteFileUploadSessionById operation."
    })
  )
) {}

export declare namespace ChunkedUploadsDeleteFileUploadSessionByIdPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsDeleteFileUploadSessionByIdPayload}.
   *
   * @see {@link ChunkedUploadsDeleteFileUploadSessionByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly uploadSessionId: string
    readonly optionalsInput?: DeleteFileUploadSessionByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.deleteFileUploadSessionByUrl operation.
 *
 * @see {@link ChunkedUploadsDeleteFileUploadSessionByUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsDeleteFileUploadSessionByUrlPayload extends S.Opaque<
  ChunkedUploadsDeleteFileUploadSessionByUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    url: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        DeleteFileUploadSessionByUrlOptionalsInput,
        DeleteFileUploadSessionByUrlOptionalsInput.Encoded
      > => DeleteFileUploadSessionByUrlOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsDeleteFileUploadSessionByUrlPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.deleteFileUploadSessionByUrl operation."
    })
  )
) {}

export declare namespace ChunkedUploadsDeleteFileUploadSessionByUrlPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsDeleteFileUploadSessionByUrlPayload}.
   *
   * @see {@link ChunkedUploadsDeleteFileUploadSessionByUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly optionalsInput?: DeleteFileUploadSessionByUrlOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionById operation.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsGetFileUploadSessionByIdPayload extends S.Opaque<
  ChunkedUploadsGetFileUploadSessionByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    uploadSessionId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionByIdOptionalsInput, GetFileUploadSessionByIdOptionalsInput.Encoded> =>
        GetFileUploadSessionByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsGetFileUploadSessionByIdPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionById operation."
    })
  )
) {}

export declare namespace ChunkedUploadsGetFileUploadSessionByIdPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionByIdPayload}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly uploadSessionId: string
    readonly optionalsInput?: GetFileUploadSessionByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionByUrl operation.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionByUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsGetFileUploadSessionByUrlPayload extends S.Opaque<
  ChunkedUploadsGetFileUploadSessionByUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    url: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionByUrlOptionalsInput, GetFileUploadSessionByUrlOptionalsInput.Encoded> =>
        GetFileUploadSessionByUrlOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsGetFileUploadSessionByUrlPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionByUrl operation."
    })
  )
) {}

export declare namespace ChunkedUploadsGetFileUploadSessionByUrlPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionByUrlPayload}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionByUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly optionalsInput?: GetFileUploadSessionByUrlOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's CollaborationAcceptanceRequirementsStatusField record, as box-node-sdk declares it.
 *
 * @see {@link CollaborationAcceptanceRequirementsStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationAcceptanceRequirementsStatusField extends S.Opaque<
  CollaborationAcceptanceRequirementsStatusField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    termsOfServiceRequirement: S.suspend(
      (): S.ConstraintCodec<
        CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField,
        CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField.Encoded
      > => CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField
    ).pipe(S.optional),
    strongPasswordRequirement: S.suspend(
      (): S.ConstraintCodec<
        CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField,
        CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField.Encoded
      > => CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField
    ).pipe(S.optional),
    twoFactorAuthenticationRequirement: S.suspend(
      (): S.ConstraintCodec<
        CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField,
        CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField.Encoded
      > => CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("CollaborationAcceptanceRequirementsStatusField", {
      description: "The Box API's CollaborationAcceptanceRequirementsStatusField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CollaborationAcceptanceRequirementsStatusField {
  /**
   * Encoded representation of {@link CollaborationAcceptanceRequirementsStatusField}.
   *
   * @see {@link CollaborationAcceptanceRequirementsStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly termsOfServiceRequirement?:
      | CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField.Encoded
      | undefined
    readonly strongPasswordRequirement?:
      | CollaborationAcceptanceRequirementsStatusStrongPasswordRequirementField.Encoded
      | undefined
    readonly twoFactorAuthenticationRequirement?:
      | CollaborationAcceptanceRequirementsStatusTwoFactorAuthenticationRequirementField.Encoded
      | undefined
  }
}

/**
 * The Box API's CollaborationItem values, as box-node-sdk declares them.
 *
 * @see {@link CollaborationItem.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const CollaborationItem = S.Union([
  S.suspend((): S.ConstraintCodec<FileMini, FileMini.Encoded> => FileMini),
  S.suspend((): S.ConstraintCodec<FolderMini, FolderMini.Encoded> => FolderMini),
  S.suspend((): S.ConstraintCodec<WebLinkMini, WebLinkMini.Encoded> => WebLinkMini)
]).pipe(
  $I.annotate("CollaborationItem", {
    description: "The Box API's CollaborationItem values, as box-node-sdk declares them."
  })
)

export type CollaborationItem = typeof CollaborationItem.Type

export declare namespace CollaborationItem {
  /**
   * Encoded representation of {@link CollaborationItem}.
   *
   * @see {@link CollaborationItem} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FileMini.Encoded | FolderMini.Encoded | WebLinkMini.Encoded
}

/**
 * The Box API's CreateFileUploadSessionCommitRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionCommitRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitRequestBody extends S.Opaque<
  CreateFileUploadSessionCommitRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlRequestBody.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitRequestBody", {
      description: "The Box API's CreateFileUploadSessionCommitRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitRequestBody {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitRequestBody}.
   *
   * @see {@link CreateFileUploadSessionCommitRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionCommitByUrlRequestBody.Encoded {}
}

/**
 * The Box API's CreateFolderRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateFolderRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFolderRequestBody extends S.Opaque<CreateFolderRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateFolderRequestBodyFields.fields,
    name: S.String.pipe(
      S.annotateKey({
        description:
          "The name for the new folder. The following restrictions to folder names apply: names containing non-printable ASCII characters, forward and backward slashes (`/`, `\\`), names with trailing spaces, and names `.` and `..` are not allowed. Folder names must be unique within their parent folder. The name check is case-insensitive, so a folder named `New Folder` cannot be created in a parent folder that already contains a folder named `new folder`."
      })
    ),
    parent: S.suspend(
      (): S.ConstraintCodec<CreateFolderRequestBodyParentField, CreateFolderRequestBodyParentField.Encoded> =>
        CreateFolderRequestBodyParentField
    ).pipe(S.annotateKey({ description: "The parent folder to create the new folder within." })),
    folderUploadEmail: S.suspend(
      (): S.ConstraintCodec<
        CreateFolderRequestBodyFolderUploadEmailField,
        CreateFolderRequestBodyFolderUploadEmailField.Encoded
      > => CreateFolderRequestBodyFolderUploadEmailField
    ).pipe(S.optional),
    syncState: S.suspend(
      (): S.ConstraintCodec<CreateFolderRequestBodySyncStateField, CreateFolderRequestBodySyncStateField.Encoded> =>
        CreateFolderRequestBodySyncStateField
    ).pipe(
      S.annotateKey({
        description:
          "Specifies whether a folder should be synced to a user's device or not. This is used by Box Sync (discontinued) and is not used by Box Drive."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateFolderRequestBody", {
      description: "The Box API's CreateFolderRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFolderRequestBody {
  /**
   * Encoded representation of {@link CreateFolderRequestBody}.
   *
   * @see {@link CreateFolderRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFolderRequestBodyFields.Encoded {
    readonly parent: CreateFolderRequestBodyParentField.Encoded
    readonly folderUploadEmail?: CreateFolderRequestBodyFolderUploadEmailField.Encoded | undefined
    readonly syncState?: CreateFolderRequestBodySyncStateField.Encoded | undefined
  }
}

/**
 * The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateUserRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserRequestBodyFields extends S.Opaque<
  CreateUserRequestBodyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UserFullFields2.fields,
    trackingCodes: S.suspend((): S.ConstraintCodec<TrackingCode, TrackingCode.Encoded> => TrackingCode).pipe(
      S.Array,
      S.annotateKey({
        description:
          "Tracking codes allow an admin to generate reports from the admin console and assign an attribute to a specific group of users. This setting must be enabled for an enterprise before it can be used."
      }),
      S.optional
    ),
    canSeeManagedUsers: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the user can see other enterprise users in their contact list." }),
      S.optional
    ),
    timezone: S.String.pipe(S.annotateKey({ description: "The user's timezone." }), S.optional),
    ...UserFullFields.fields,
    isExternalCollabRestricted: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the user is allowed to collaborate with users outside their enterprise." }),
      S.optional
    ),
    isExemptFromDeviceLimits: S.Boolean.pipe(
      S.annotateKey({ description: "Whether to exempt the user from enterprise device limits." }),
      S.optional
    ),
    isExemptFromLoginVerification: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the user must use two-factor authentication." }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateUserRequestBodyFields", {
      description: "The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateUserRequestBodyFields {
  /**
   * Encoded representation of {@link CreateUserRequestBodyFields}.
   *
   * @see {@link CreateUserRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UserFullFields2.Encoded, UserFullFields.Encoded {
    readonly timezone?: string | undefined
  }
}

/**
 * The Box API's CreateWebhookRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateWebhookRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateWebhookRequestBody extends S.Opaque<CreateWebhookRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    target: S.suspend(
      (): S.ConstraintCodec<CreateWebhookRequestBodyTargetField, CreateWebhookRequestBodyTargetField.Encoded> =>
        CreateWebhookRequestBodyTargetField
    ).pipe(S.annotateKey({ description: "The item that will trigger the webhook." })),
    address: S.String.pipe(S.annotateKey({ description: "The URL that is notified by this webhook." })),
    triggers: S.suspend(
      (): S.ConstraintCodec<CreateWebhookRequestBodyTriggersField, CreateWebhookRequestBodyTriggersField.Encoded> =>
        CreateWebhookRequestBodyTriggersField
    ).pipe(S.Array, S.annotateKey({ description: "An array of event names that this webhook is to be triggered for." }))
  }).pipe(
    $I.annotate("CreateWebhookRequestBody", {
      description: "The Box API's CreateWebhookRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateWebhookRequestBody {
  /**
   * Encoded representation of {@link CreateWebhookRequestBody}.
   *
   * @see {@link CreateWebhookRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly target: CreateWebhookRequestBodyTargetField.Encoded
    readonly address: string
    readonly triggers: ReadonlyArray<CreateWebhookRequestBodyTriggersField.Encoded>
  }
}

/**
 * The Box API's DeleteFolderByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFolderByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFolderByIdOptionalsInput extends S.Opaque<
  DeleteFolderByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<DeleteFolderByIdQueryParams, DeleteFolderByIdQueryParams.Encoded> =>
        DeleteFolderByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteFolderByIdHeaders, DeleteFolderByIdHeaders.Encoded> => DeleteFolderByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteFolderByIdOptionalsInput", {
      description: "The Box API's DeleteFolderByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFolderByIdOptionalsInput {
  /**
   * Encoded representation of {@link DeleteFolderByIdOptionalsInput}.
   *
   * @see {@link DeleteFolderByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: DeleteFolderByIdQueryParams.Encoded | undefined
    readonly headers?: DeleteFolderByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's events.getEvents operation.
 *
 * @see {@link EventsGetEventsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventsGetEventsPayload extends S.Opaque<EventsGetEventsPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetEventsQueryParams, GetEventsQueryParams.Encoded> => GetEventsQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetEventsHeadersInput, GetEventsHeadersInput.Encoded> => GetEventsHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("EventsGetEventsPayload", {
      description: "What a caller gives box-node-sdk's events.getEvents operation."
    })
  )
) {}

export declare namespace EventsGetEventsPayload {
  /**
   * Encoded representation of {@link EventsGetEventsPayload}.
   *
   * @see {@link EventsGetEventsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetEventsQueryParams.Encoded | undefined
    readonly headersInput?: GetEventsHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What box-node-sdk's events.getEventsWithLongPolling operation answers.
 *
 * @see {@link EventsGetEventsWithLongPollingSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const EventsGetEventsWithLongPollingSuccess = S.suspend(
  (): S.ConstraintCodec<RealtimeServers, RealtimeServers.Encoded> => RealtimeServers
).pipe(
  $I.annotate("EventsGetEventsWithLongPollingSuccess", {
    description: "What box-node-sdk's events.getEventsWithLongPolling operation answers."
  })
)

export type EventsGetEventsWithLongPollingSuccess = typeof EventsGetEventsWithLongPollingSuccess.Type

export declare namespace EventsGetEventsWithLongPollingSuccess {
  /**
   * Encoded representation of {@link EventsGetEventsWithLongPollingSuccess}.
   *
   * @see {@link EventsGetEventsWithLongPollingSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = RealtimeServers.Encoded
}

/**
 * What a caller gives box-node-sdk's files.copyFile operation.
 *
 * @see {@link FilesCopyFilePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FilesCopyFilePayload extends S.Opaque<FilesCopyFilePayload, { readonly brand: unique symbol }>()(
  S.Struct({
    fileId: S.String,
    requestBody: S.suspend(
      (): S.ConstraintCodec<CopyFileRequestBody, CopyFileRequestBody.Encoded> => CopyFileRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CopyFileOptionalsInput, CopyFileOptionalsInput.Encoded> => CopyFileOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FilesCopyFilePayload", { description: "What a caller gives box-node-sdk's files.copyFile operation." })
  )
) {}

export declare namespace FilesCopyFilePayload {
  /**
   * Encoded representation of {@link FilesCopyFilePayload}.
   *
   * @see {@link FilesCopyFilePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly requestBody: CopyFileRequestBody.Encoded
    readonly optionalsInput?: CopyFileOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's files.deleteFileById operation.
 *
 * @see {@link FilesDeleteFileByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FilesDeleteFileByIdPayload extends S.Opaque<
  FilesDeleteFileByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<DeleteFileByIdOptionalsInput, DeleteFileByIdOptionalsInput.Encoded> =>
        DeleteFileByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FilesDeleteFileByIdPayload", {
      description: "What a caller gives box-node-sdk's files.deleteFileById operation."
    })
  )
) {}

export declare namespace FilesDeleteFileByIdPayload {
  /**
   * Encoded representation of {@link FilesDeleteFileByIdPayload}.
   *
   * @see {@link FilesDeleteFileByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly optionalsInput?: DeleteFileByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's files.getFileById operation.
 *
 * @see {@link FilesGetFileByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FilesGetFileByIdPayload extends S.Opaque<FilesGetFileByIdPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    fileId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFileByIdOptionalsInput, GetFileByIdOptionalsInput.Encoded> => GetFileByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FilesGetFileByIdPayload", {
      description: "What a caller gives box-node-sdk's files.getFileById operation."
    })
  )
) {}

export declare namespace FilesGetFileByIdPayload {
  /**
   * Encoded representation of {@link FilesGetFileByIdPayload}.
   *
   * @see {@link FilesGetFileByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly optionalsInput?: GetFileByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's files.getFileThumbnailUrl operation.
 *
 * @see {@link FilesGetFileThumbnailUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FilesGetFileThumbnailUrlPayload extends S.Opaque<
  FilesGetFileThumbnailUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileId: S.String,
    extension: S.suspend(
      (): S.ConstraintCodec<GetFileThumbnailUrlExtension, GetFileThumbnailUrlExtension.Encoded> =>
        GetFileThumbnailUrlExtension
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFileThumbnailUrlOptionalsInput, GetFileThumbnailUrlOptionalsInput.Encoded> =>
        GetFileThumbnailUrlOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FilesGetFileThumbnailUrlPayload", {
      description: "What a caller gives box-node-sdk's files.getFileThumbnailUrl operation."
    })
  )
) {}

export declare namespace FilesGetFileThumbnailUrlPayload {
  /**
   * Encoded representation of {@link FilesGetFileThumbnailUrlPayload}.
   *
   * @see {@link FilesGetFileThumbnailUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly extension: GetFileThumbnailUrlExtension.Encoded
    readonly optionalsInput?: GetFileThumbnailUrlOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's FolderFullMetadataField record, as box-node-sdk declares it.
 *
 * @see {@link FolderFullMetadataField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderFullMetadataField extends S.Opaque<FolderFullMetadataField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FileFullMetadataField.fields
  }).pipe(
    $I.annotate("FolderFullMetadataField", {
      description: "The Box API's FolderFullMetadataField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderFullMetadataField {
  /**
   * Encoded representation of {@link FolderFullMetadataField}.
   *
   * @see {@link FolderFullMetadataField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileFullMetadataField.Encoded {}
}

/**
 * What a caller gives box-node-sdk's folderMetadata.getFolderMetadataById operation.
 *
 * @see {@link FolderMetadataGetFolderMetadataByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderMetadataGetFolderMetadataByIdPayload extends S.Opaque<
  FolderMetadataGetFolderMetadataByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    scope: S.suspend(
      (): S.ConstraintCodec<GetFolderMetadataByIdScope, GetFolderMetadataByIdScope.Encoded> =>
        GetFolderMetadataByIdScope
    ),
    templateKey: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFolderMetadataByIdOptionalsInput, GetFolderMetadataByIdOptionalsInput.Encoded> =>
        GetFolderMetadataByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FolderMetadataGetFolderMetadataByIdPayload", {
      description: "What a caller gives box-node-sdk's folderMetadata.getFolderMetadataById operation."
    })
  )
) {}

export declare namespace FolderMetadataGetFolderMetadataByIdPayload {
  /**
   * Encoded representation of {@link FolderMetadataGetFolderMetadataByIdPayload}.
   *
   * @see {@link FolderMetadataGetFolderMetadataByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly scope: GetFolderMetadataByIdScope.Encoded
    readonly templateKey: string
    readonly optionalsInput?: GetFolderMetadataByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's folderMetadata.getFolderMetadata operation.
 *
 * @see {@link FolderMetadataGetFolderMetadataPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderMetadataGetFolderMetadataPayload extends S.Opaque<
  FolderMetadataGetFolderMetadataPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFolderMetadataOptionalsInput, GetFolderMetadataOptionalsInput.Encoded> =>
        GetFolderMetadataOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FolderMetadataGetFolderMetadataPayload", {
      description: "What a caller gives box-node-sdk's folderMetadata.getFolderMetadata operation."
    })
  )
) {}

export declare namespace FolderMetadataGetFolderMetadataPayload {
  /**
   * Encoded representation of {@link FolderMetadataGetFolderMetadataPayload}.
   *
   * @see {@link FolderMetadataGetFolderMetadataPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly optionalsInput?: GetFolderMetadataOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's folders.copyFolder operation.
 *
 * @see {@link FoldersCopyFolderPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FoldersCopyFolderPayload extends S.Opaque<FoldersCopyFolderPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    requestBody: S.suspend(
      (): S.ConstraintCodec<CopyFolderRequestBody, CopyFolderRequestBody.Encoded> => CopyFolderRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CopyFolderOptionalsInput, CopyFolderOptionalsInput.Encoded> => CopyFolderOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FoldersCopyFolderPayload", {
      description: "What a caller gives box-node-sdk's folders.copyFolder operation."
    })
  )
) {}

export declare namespace FoldersCopyFolderPayload {
  /**
   * Encoded representation of {@link FoldersCopyFolderPayload}.
   *
   * @see {@link FoldersCopyFolderPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly requestBody: CopyFolderRequestBody.Encoded
    readonly optionalsInput?: CopyFolderOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's GetDownloadFileUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetDownloadFileUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetDownloadFileUrlOptionalsInput extends S.Opaque<
  GetDownloadFileUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetDownloadFileUrlQueryParams, GetDownloadFileUrlQueryParams.Encoded> =>
        GetDownloadFileUrlQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetDownloadFileUrlHeaders, GetDownloadFileUrlHeaders.Encoded> => GetDownloadFileUrlHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetDownloadFileUrlOptionalsInput", {
      description: "The Box API's GetDownloadFileUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetDownloadFileUrlOptionalsInput {
  /**
   * Encoded representation of {@link GetDownloadFileUrlOptionalsInput}.
   *
   * @see {@link GetDownloadFileUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetDownloadFileUrlQueryParams.Encoded | undefined
    readonly headers?: GetDownloadFileUrlHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFileCollaborationsOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileCollaborationsOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileCollaborationsOptionalsInput extends S.Opaque<
  GetFileCollaborationsOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFileCollaborationsQueryParams, GetFileCollaborationsQueryParams.Encoded> =>
        GetFileCollaborationsQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileCollaborationsHeaders, GetFileCollaborationsHeaders.Encoded> =>
        GetFileCollaborationsHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileCollaborationsOptionalsInput", {
      description: "The Box API's GetFileCollaborationsOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileCollaborationsOptionalsInput {
  /**
   * Encoded representation of {@link GetFileCollaborationsOptionalsInput}.
   *
   * @see {@link GetFileCollaborationsOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFileCollaborationsQueryParams.Encoded | undefined
    readonly headers?: GetFileCollaborationsHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFileUploadSessionPartsByUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionPartsByUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionPartsByUrlOptionalsInput extends S.Opaque<
  GetFileUploadSessionPartsByUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<
        GetFileUploadSessionPartsByUrlQueryParams,
        GetFileUploadSessionPartsByUrlQueryParams.Encoded
      > => GetFileUploadSessionPartsByUrlQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionPartsByUrlHeaders, GetFileUploadSessionPartsByUrlHeaders.Encoded> =>
        GetFileUploadSessionPartsByUrlHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileUploadSessionPartsByUrlOptionalsInput", {
      description: "The Box API's GetFileUploadSessionPartsByUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionPartsByUrlOptionalsInput {
  /**
   * Encoded representation of {@link GetFileUploadSessionPartsByUrlOptionalsInput}.
   *
   * @see {@link GetFileUploadSessionPartsByUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFileUploadSessionPartsByUrlQueryParams.Encoded | undefined
    readonly headers?: GetFileUploadSessionPartsByUrlHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFileUploadSessionPartsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionPartsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionPartsQueryParams extends S.Opaque<
  GetFileUploadSessionPartsQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetFileUploadSessionPartsByUrlQueryParams.fields
  }).pipe(
    $I.annotate("GetFileUploadSessionPartsQueryParams", {
      description: "The Box API's GetFileUploadSessionPartsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionPartsQueryParams {
  /**
   * Encoded representation of {@link GetFileUploadSessionPartsQueryParams}.
   *
   * @see {@link GetFileUploadSessionPartsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetFileUploadSessionPartsByUrlQueryParams.Encoded {}
}

/**
 * The Box API's GetFilesUnderRetentionPolicyAssignmentQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFilesUnderRetentionPolicyAssignmentQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFilesUnderRetentionPolicyAssignmentQueryParams extends S.Opaque<
  GetFilesUnderRetentionPolicyAssignmentQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParams.fields
  }).pipe(
    $I.annotate("GetFilesUnderRetentionPolicyAssignmentQueryParams", {
      description:
        "The Box API's GetFilesUnderRetentionPolicyAssignmentQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFilesUnderRetentionPolicyAssignmentQueryParams {
  /**
   * Encoded representation of {@link GetFilesUnderRetentionPolicyAssignmentQueryParams}.
   *
   * @see {@link GetFilesUnderRetentionPolicyAssignmentQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEnterpriseMetadataTemplatesQueryParams.Encoded {}
}

/**
 * The Box API's GetFolderByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderByIdOptionalsInput extends S.Opaque<
  GetFolderByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFolderByIdQueryParams, GetFolderByIdQueryParams.Encoded> => GetFolderByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFolderByIdHeaders, GetFolderByIdHeaders.Encoded> => GetFolderByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFolderByIdOptionalsInput", {
      description: "The Box API's GetFolderByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetFolderByIdOptionalsInput}.
   *
   * @see {@link GetFolderByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFolderByIdQueryParams.Encoded | undefined
    readonly headers?: GetFolderByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFolderCollaborationsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderCollaborationsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderCollaborationsQueryParams extends S.Opaque<
  GetFolderCollaborationsQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetFileCollaborationsQueryParams.fields
  }).pipe(
    $I.annotate("GetFolderCollaborationsQueryParams", {
      description: "The Box API's GetFolderCollaborationsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderCollaborationsQueryParams {
  /**
   * Encoded representation of {@link GetFolderCollaborationsQueryParams}.
   *
   * @see {@link GetFolderCollaborationsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetFileCollaborationsQueryParams.Encoded {}
}

/**
 * The Box API's GetFolderItemsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderItemsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderItemsQueryParams extends S.Opaque<GetFolderItemsQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...GetFileByIdQueryParams.fields,
    ...GetFolderItemsQueryParamsFields.fields,
    ...CollaborationsOffsetPaginatedFields.fields,
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "The offset of the item at which to begin the response. Offset-based pagination is not guaranteed to work reliably for high offset values and may fail for large datasets. In those cases, use marker-based pagination by setting `usemarker` to `true`."
      }),
      S.optional
    ),
    ...GetCollaborationsQueryParamsFields.fields,
    sort: S.suspend(
      (): S.ConstraintCodec<GetFolderItemsQueryParamsSortField, GetFolderItemsQueryParamsSortField.Encoded> =>
        GetFolderItemsQueryParamsSortField
    ).pipe(
      S.annotateKey({
        description:
          "Defines the **second** attribute by which items are sorted. The folder type affects the way the items are sorted: * **Standard folder**: Items are always sorted by their `type` first, with folders listed before files, and files listed before web links. * **Root folder**: This parameter is not supported for marker-based pagination on the root folder (the folder with an `id` of `0`). * **Shared folder with parent path to the associated folder visible to the collaborator**: Items are always sorted by their `type` first, with folders listed before files, and files listed before web links."
      }),
      S.optional
    ),
    direction: S.suspend(
      (): S.ConstraintCodec<GetFolderItemsQueryParamsDirectionField, GetFolderItemsQueryParamsDirectionField.Encoded> =>
        GetFolderItemsQueryParamsDirectionField
    ).pipe(
      S.annotateKey({
        description:
          "The direction to sort results in. This can be either in alphabetical ascending (`ASC`) or descending (`DESC`) order."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetFolderItemsQueryParams", {
      description: "The Box API's GetFolderItemsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderItemsQueryParams {
  /**
   * Encoded representation of {@link GetFolderItemsQueryParams}.
   *
   * @see {@link GetFolderItemsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      GetFileByIdQueryParams.Encoded,
      GetFolderItemsQueryParamsFields.Encoded,
      CollaborationsOffsetPaginatedFields.Encoded,
      GetCollaborationsQueryParamsFields.Encoded {
    readonly sort?: GetFolderItemsQueryParamsSortField.Encoded | undefined
    readonly direction?: GetFolderItemsQueryParamsDirectionField.Encoded | undefined
  }
}

/**
 * The Box API's GetGlobalMetadataTemplatesQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetGlobalMetadataTemplatesQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetGlobalMetadataTemplatesQueryParams extends S.Opaque<
  GetGlobalMetadataTemplatesQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParams.fields
  }).pipe(
    $I.annotate("GetGlobalMetadataTemplatesQueryParams", {
      description: "The Box API's GetGlobalMetadataTemplatesQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetGlobalMetadataTemplatesQueryParams {
  /**
   * Encoded representation of {@link GetGlobalMetadataTemplatesQueryParams}.
   *
   * @see {@link GetGlobalMetadataTemplatesQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEnterpriseMetadataTemplatesQueryParams.Encoded {}
}

/**
 * The Box API's GetGroupCollaborationsOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetGroupCollaborationsOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetGroupCollaborationsOptionalsInput extends S.Opaque<
  GetGroupCollaborationsOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetGroupCollaborationsQueryParams, GetGroupCollaborationsQueryParams.Encoded> =>
        GetGroupCollaborationsQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetGroupCollaborationsHeaders, GetGroupCollaborationsHeaders.Encoded> =>
        GetGroupCollaborationsHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetGroupCollaborationsOptionalsInput", {
      description: "The Box API's GetGroupCollaborationsOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetGroupCollaborationsOptionalsInput {
  /**
   * Encoded representation of {@link GetGroupCollaborationsOptionalsInput}.
   *
   * @see {@link GetGroupCollaborationsOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetGroupCollaborationsQueryParams.Encoded | undefined
    readonly headers?: GetGroupCollaborationsHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetRetentionPolicyAssignmentsOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyAssignmentsOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyAssignmentsOptionalsInput extends S.Opaque<
  GetRetentionPolicyAssignmentsOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<
        GetRetentionPolicyAssignmentsQueryParams,
        GetRetentionPolicyAssignmentsQueryParams.Encoded
      > => GetRetentionPolicyAssignmentsQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetRetentionPolicyAssignmentsHeaders, GetRetentionPolicyAssignmentsHeaders.Encoded> =>
        GetRetentionPolicyAssignmentsHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetRetentionPolicyAssignmentsOptionalsInput", {
      description: "The Box API's GetRetentionPolicyAssignmentsOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyAssignmentsOptionalsInput {
  /**
   * Encoded representation of {@link GetRetentionPolicyAssignmentsOptionalsInput}.
   *
   * @see {@link GetRetentionPolicyAssignmentsOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetRetentionPolicyAssignmentsQueryParams.Encoded | undefined
    readonly headers?: GetRetentionPolicyAssignmentsHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetSignTemplatesQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetSignTemplatesQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignTemplatesQueryParams extends S.Opaque<
  GetSignTemplatesQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParams.fields
  }).pipe(
    $I.annotate("GetSignTemplatesQueryParams", {
      description: "The Box API's GetSignTemplatesQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignTemplatesQueryParams {
  /**
   * Encoded representation of {@link GetSignTemplatesQueryParams}.
   *
   * @see {@link GetSignTemplatesQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEnterpriseMetadataTemplatesQueryParams.Encoded {}
}

/**
 * The Box API's GetUsersQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetUsersQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUsersQueryParams extends S.Opaque<GetUsersQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    filterTerm: S.String.pipe(
      S.annotateKey({
        description:
          "Limits the results to only users who's `name` or `login` start with the search term. For externally managed users, the search term needs to completely match the in order to find the user, and it will only return one user at a time."
      }),
      S.optional
    ),
    userType: S.suspend(
      (): S.ConstraintCodec<GetUsersQueryParamsUserTypeField, GetUsersQueryParamsUserTypeField.Encoded> =>
        GetUsersQueryParamsUserTypeField
    ).pipe(
      S.annotateKey({
        description:
          "Limits the results to the kind of user specified. * `all` returns every kind of user for whom the `login` or `name` partially matches the `filter_term`. It will only return an external user if the login matches the `filter_term` completely, and in that case it will only return that user. * `managed` returns all managed and app users for whom the `login` or `name` partially matches the `filter_term`. * `external` returns all external users for whom the `login` matches the `filter_term` exactly."
      }),
      S.optional
    ),
    ...CreateUserRequestBodyFields4.fields,
    externalAppUserId: S.String.pipe(
      S.annotateKey({
        description:
          "Limits the results to app users with the given `external_app_user_id` value. When creating an app user, an `external_app_user_id` value can be set. This value can then be used in this endpoint to find any users that match that `external_app_user_id` value."
      }),
      S.optional
    ),
    ...CopyFileQueryParams.fields,
    ...GetCollaborationsQueryParamsFields2.fields,
    ...GetCollaborationsQueryParamsFields.fields,
    ...GetFolderItemsQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetUsersQueryParams", {
      description: "The Box API's GetUsersQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUsersQueryParams {
  /**
   * Encoded representation of {@link GetUsersQueryParams}.
   *
   * @see {@link GetUsersQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateUserRequestBodyFields4.Encoded,
      CopyFileQueryParams.Encoded,
      GetCollaborationsQueryParamsFields2.Encoded,
      GetCollaborationsQueryParamsFields.Encoded,
      GetFolderItemsQueryParamsFields.Encoded {
    readonly filterTerm?: string | undefined
    readonly userType?: GetUsersQueryParamsUserTypeField.Encoded | undefined
  }
}

/**
 * The Box API's GetWebhooksQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetWebhooksQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetWebhooksQueryParams extends S.Opaque<GetWebhooksQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParams.fields
  }).pipe(
    $I.annotate("GetWebhooksQueryParams", {
      description: "The Box API's GetWebhooksQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetWebhooksQueryParams {
  /**
   * Encoded representation of {@link GetWebhooksQueryParams}.
   *
   * @see {@link GetWebhooksQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEnterpriseMetadataTemplatesQueryParams.Encoded {}
}

/**
 * What a caller gives box-node-sdk's listCollaborations.getCollaborations operation.
 *
 * @see {@link ListCollaborationsGetCollaborationsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ListCollaborationsGetCollaborationsPayload extends S.Opaque<
  ListCollaborationsGetCollaborationsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetCollaborationsQueryParams, GetCollaborationsQueryParams.Encoded> =>
        GetCollaborationsQueryParams
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetCollaborationsOptionalsInput, GetCollaborationsOptionalsInput.Encoded> =>
        GetCollaborationsOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ListCollaborationsGetCollaborationsPayload", {
      description: "What a caller gives box-node-sdk's listCollaborations.getCollaborations operation."
    })
  )
) {}

export declare namespace ListCollaborationsGetCollaborationsPayload {
  /**
   * Encoded representation of {@link ListCollaborationsGetCollaborationsPayload}.
   *
   * @see {@link ListCollaborationsGetCollaborationsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams: GetCollaborationsQueryParams.Encoded
    readonly optionalsInput?: GetCollaborationsOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicies operation.
 *
 * @see {@link MetadataCascadePoliciesGetMetadataCascadePoliciesPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataCascadePoliciesGetMetadataCascadePoliciesPayload extends S.Opaque<
  MetadataCascadePoliciesGetMetadataCascadePoliciesPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetMetadataCascadePoliciesQueryParams, GetMetadataCascadePoliciesQueryParams.Encoded> =>
        GetMetadataCascadePoliciesQueryParams
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        GetMetadataCascadePoliciesOptionalsInput,
        GetMetadataCascadePoliciesOptionalsInput.Encoded
      > => GetMetadataCascadePoliciesOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataCascadePoliciesGetMetadataCascadePoliciesPayload", {
      description: "What a caller gives box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicies operation."
    })
  )
) {}

export declare namespace MetadataCascadePoliciesGetMetadataCascadePoliciesPayload {
  /**
   * Encoded representation of {@link MetadataCascadePoliciesGetMetadataCascadePoliciesPayload}.
   *
   * @see {@link MetadataCascadePoliciesGetMetadataCascadePoliciesPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams: GetMetadataCascadePoliciesQueryParams.Encoded
    readonly optionalsInput?: GetMetadataCascadePoliciesOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicyById operation.
 *
 * @see {@link MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload extends S.Opaque<
  MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    metadataCascadePolicyId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        GetMetadataCascadePolicyByIdOptionalsInput,
        GetMetadataCascadePolicyByIdOptionalsInput.Encoded
      > => GetMetadataCascadePolicyByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload", {
      description: "What a caller gives box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicyById operation."
    })
  )
) {}

export declare namespace MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload {
  /**
   * Encoded representation of {@link MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload}.
   *
   * @see {@link MetadataCascadePoliciesGetMetadataCascadePolicyByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly metadataCascadePolicyId: string
    readonly optionalsInput?: GetMetadataCascadePolicyByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicyById operation answers.
 *
 * @see {@link MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataCascadePolicy, MetadataCascadePolicy.Encoded> => MetadataCascadePolicy
).pipe(
  $I.annotate("MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess", {
    description: "What box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicyById operation answers."
  })
)

export type MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess =
  typeof MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess.Type

export declare namespace MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess {
  /**
   * Encoded representation of {@link MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess}.
   *
   * @see {@link MetadataCascadePoliciesGetMetadataCascadePolicyByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataCascadePolicy.Encoded
}

/**
 * The Box API's MetadataTemplate record, as box-node-sdk declares it.
 *
 * @see {@link MetadataTemplate.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplate extends S.Opaque<MetadataTemplate, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The ID of the metadata template." })),
    type: S.suspend(
      (): S.ConstraintCodec<MetadataTemplateTypeField, MetadataTemplateTypeField.Encoded> => MetadataTemplateTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `metadata_template`." })),
    ...MetadataBaseFields.fields,
    scope: S.String.pipe(
      S.annotateKey({
        description:
          "The scope of the metadata template can either be `global` or `enterprise_*`. The `global` scope is used for templates that are available to any Box enterprise. The `enterprise_*` scope represents templates that have been created within a specific enterprise, where `*` will be the ID of that enterprise."
      }),
      S.optional
    ),
    ...MetadataCascadePolicyFields.fields,
    templateKey: S.String.pipe(
      S.annotateKey({
        description:
          "A unique identifier for the template. This identifier is unique across the `scope` of the enterprise to which the metadata template is being applied, yet is not necessarily unique across different enterprises."
      }),
      S.optional
    ),
    displayName: S.String.pipe(
      S.annotateKey({
        description: "The display name of the template. This can be seen in the Box web app and mobile apps."
      }),
      S.optional
    ),
    ...MetadataTemplateFields.fields,
    hidden: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Defines if this template is visible in the Box web app UI, or if it is purely intended for usage through the API."
      }),
      S.optional
    ),
    fields: S.suspend(
      (): S.ConstraintCodec<MetadataTemplateFieldsField, MetadataTemplateFieldsField.Encoded> =>
        MetadataTemplateFieldsField
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "An ordered list of template fields which are part of the template. Each field can be a regular text field, date field, number field, as well as a single or multi-select list."
      }),
      S.optional
    ),
    copyInstanceOnItemCopy: S.Boolean.pipe(
      S.annotateKey({ description: "Whether or not to include the metadata when a file or folder is copied." }),
      S.optional
    )
  }).pipe(
    $I.annotate("MetadataTemplate", {
      description: "The Box API's MetadataTemplate record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataTemplate {
  /**
   * Encoded representation of {@link MetadataTemplate}.
   *
   * @see {@link MetadataTemplate} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CopyFileRequestBodyParentField.Encoded,
      MetadataBaseFields.Encoded,
      MetadataCascadePolicyFields.Encoded,
      MetadataTemplateFields.Encoded {
    readonly type: MetadataTemplateTypeField.Encoded
    readonly displayName?: string | undefined
    readonly fields?: ReadonlyArray<MetadataTemplateFieldsField.Encoded> | undefined
    readonly copyInstanceOnItemCopy?: boolean | undefined
  }
}

/**
 * What a caller gives box-node-sdk's metadataTemplates.getEnterpriseMetadataTemplates operation.
 *
 * @see {@link MetadataTemplatesGetEnterpriseMetadataTemplatesPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplatesGetEnterpriseMetadataTemplatesPayload extends S.Opaque<
  MetadataTemplatesGetEnterpriseMetadataTemplatesPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<
        GetEnterpriseMetadataTemplatesQueryParams,
        GetEnterpriseMetadataTemplatesQueryParams.Encoded
      > => GetEnterpriseMetadataTemplatesQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<
        GetEnterpriseMetadataTemplatesHeadersInput,
        GetEnterpriseMetadataTemplatesHeadersInput.Encoded
      > => GetEnterpriseMetadataTemplatesHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataTemplatesGetEnterpriseMetadataTemplatesPayload", {
      description: "What a caller gives box-node-sdk's metadataTemplates.getEnterpriseMetadataTemplates operation."
    })
  )
) {}

export declare namespace MetadataTemplatesGetEnterpriseMetadataTemplatesPayload {
  /**
   * Encoded representation of {@link MetadataTemplatesGetEnterpriseMetadataTemplatesPayload}.
   *
   * @see {@link MetadataTemplatesGetEnterpriseMetadataTemplatesPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetEnterpriseMetadataTemplatesQueryParams.Encoded | undefined
    readonly headersInput?: GetEnterpriseMetadataTemplatesHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's metadataTemplates.getMetadataTemplateById operation.
 *
 * @see {@link MetadataTemplatesGetMetadataTemplateByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplatesGetMetadataTemplateByIdPayload extends S.Opaque<
  MetadataTemplatesGetMetadataTemplateByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    templateId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetMetadataTemplateByIdOptionalsInput, GetMetadataTemplateByIdOptionalsInput.Encoded> =>
        GetMetadataTemplateByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataTemplatesGetMetadataTemplateByIdPayload", {
      description: "What a caller gives box-node-sdk's metadataTemplates.getMetadataTemplateById operation."
    })
  )
) {}

export declare namespace MetadataTemplatesGetMetadataTemplateByIdPayload {
  /**
   * Encoded representation of {@link MetadataTemplatesGetMetadataTemplateByIdPayload}.
   *
   * @see {@link MetadataTemplatesGetMetadataTemplateByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly templateId: string
    readonly optionalsInput?: GetMetadataTemplateByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's metadataTemplates.getMetadataTemplate operation.
 *
 * @see {@link MetadataTemplatesGetMetadataTemplatePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplatesGetMetadataTemplatePayload extends S.Opaque<
  MetadataTemplatesGetMetadataTemplatePayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    scope: S.suspend(
      (): S.ConstraintCodec<GetMetadataTemplateScope, GetMetadataTemplateScope.Encoded> => GetMetadataTemplateScope
    ),
    templateKey: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetMetadataTemplateOptionalsInput, GetMetadataTemplateOptionalsInput.Encoded> =>
        GetMetadataTemplateOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataTemplatesGetMetadataTemplatePayload", {
      description: "What a caller gives box-node-sdk's metadataTemplates.getMetadataTemplate operation."
    })
  )
) {}

export declare namespace MetadataTemplatesGetMetadataTemplatePayload {
  /**
   * Encoded representation of {@link MetadataTemplatesGetMetadataTemplatePayload}.
   *
   * @see {@link MetadataTemplatesGetMetadataTemplatePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly scope: GetMetadataTemplateScope.Encoded
    readonly templateKey: string
    readonly optionalsInput?: GetMetadataTemplateOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's metadataTemplates.getMetadataTemplatesByInstanceId operation.
 *
 * @see {@link MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload extends S.Opaque<
  MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<
        GetMetadataTemplatesByInstanceIdQueryParams,
        GetMetadataTemplatesByInstanceIdQueryParams.Encoded
      > => GetMetadataTemplatesByInstanceIdQueryParams
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        GetMetadataTemplatesByInstanceIdOptionalsInput,
        GetMetadataTemplatesByInstanceIdOptionalsInput.Encoded
      > => GetMetadataTemplatesByInstanceIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload", {
      description: "What a caller gives box-node-sdk's metadataTemplates.getMetadataTemplatesByInstanceId operation."
    })
  )
) {}

export declare namespace MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload {
  /**
   * Encoded representation of {@link MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload}.
   *
   * @see {@link MetadataTemplatesGetMetadataTemplatesByInstanceIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams: GetMetadataTemplatesByInstanceIdQueryParams.Encoded
    readonly optionalsInput?: GetMetadataTemplatesByInstanceIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's Metadatas record, as box-node-sdk declares it.
 *
 * @see {@link Metadatas.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Metadatas extends S.Opaque<Metadatas, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.suspend((): S.ConstraintCodec<Metadata, Metadata.Encoded> => Metadata).pipe(
      S.Array,
      S.annotateKey({ description: "A list of metadata instances, as applied to this file or folder." }),
      S.optional
    ),
    ...CollaborationsFields.fields,
    limit: S.Finite.pipe(
      S.annotateKey({ description: "The limit that was used for this page of results." }),
      S.optional
    )
  }).pipe($I.annotate("Metadatas", { description: "The Box API's Metadatas record, as box-node-sdk declares it." }))
) {}

export declare namespace Metadatas {
  /**
   * Encoded representation of {@link Metadatas}.
   *
   * @see {@link Metadatas} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields.Encoded {
    readonly entries?: ReadonlyArray<Metadata.Encoded> | undefined
  }
}

/**
 * What a caller gives box-node-sdk's retentionPolicies.getRetentionPolicies operation.
 *
 * @see {@link RetentionPoliciesGetRetentionPoliciesPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPoliciesGetRetentionPoliciesPayload extends S.Opaque<
  RetentionPoliciesGetRetentionPoliciesPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetRetentionPoliciesQueryParams, GetRetentionPoliciesQueryParams.Encoded> =>
        GetRetentionPoliciesQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetRetentionPoliciesHeadersInput, GetRetentionPoliciesHeadersInput.Encoded> =>
        GetRetentionPoliciesHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("RetentionPoliciesGetRetentionPoliciesPayload", {
      description: "What a caller gives box-node-sdk's retentionPolicies.getRetentionPolicies operation."
    })
  )
) {}

export declare namespace RetentionPoliciesGetRetentionPoliciesPayload {
  /**
   * Encoded representation of {@link RetentionPoliciesGetRetentionPoliciesPayload}.
   *
   * @see {@link RetentionPoliciesGetRetentionPoliciesPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetRetentionPoliciesQueryParams.Encoded | undefined
    readonly headersInput?: GetRetentionPoliciesHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's retentionPolicies.getRetentionPolicyById operation.
 *
 * @see {@link RetentionPoliciesGetRetentionPolicyByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPoliciesGetRetentionPolicyByIdPayload extends S.Opaque<
  RetentionPoliciesGetRetentionPolicyByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    retentionPolicyId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetRetentionPolicyByIdOptionalsInput, GetRetentionPolicyByIdOptionalsInput.Encoded> =>
        GetRetentionPolicyByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("RetentionPoliciesGetRetentionPolicyByIdPayload", {
      description: "What a caller gives box-node-sdk's retentionPolicies.getRetentionPolicyById operation."
    })
  )
) {}

export declare namespace RetentionPoliciesGetRetentionPolicyByIdPayload {
  /**
   * Encoded representation of {@link RetentionPoliciesGetRetentionPolicyByIdPayload}.
   *
   * @see {@link RetentionPoliciesGetRetentionPolicyByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly retentionPolicyId: string
    readonly optionalsInput?: GetRetentionPolicyByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's RetentionPolicyAssignment record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicyAssignment.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignment extends S.Opaque<RetentionPolicyAssignment, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for a retention policy assignment." })),
    type: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyAssignmentTypeField, RetentionPolicyAssignmentTypeField.Encoded> =>
        RetentionPolicyAssignmentTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `retention_policy_assignment`." })),
    retentionPolicy: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyMini, RetentionPolicyMini.Encoded> => RetentionPolicyMini
    ).pipe(S.optional),
    assignedTo: S.suspend(
      (): S.ConstraintCodec<
        RetentionPolicyAssignmentAssignedToField,
        RetentionPolicyAssignmentAssignedToField.Encoded
      > => RetentionPolicyAssignmentAssignedToField
    ).pipe(
      S.annotateKey({
        description:
          "The `type` and `id` of the content that is under retention. The `type` can either be `folder` `enterprise`, or `metadata_template`."
      }),
      S.optional
    ),
    filterFields: S.suspend(
      (): S.ConstraintCodec<
        RetentionPolicyAssignmentFilterFieldsField,
        RetentionPolicyAssignmentFilterFieldsField.Encoded
      > => RetentionPolicyAssignmentFilterFieldsField
    ).pipe(
      S.Array,
      S.NullOr,
      S.annotateKey({
        description:
          "An array of field objects. Values are only returned if the `assigned_to` type is `metadata_template`. Otherwise, the array is blank."
      }),
      S.optional
    ),
    assignedBy: S.suspend((): S.ConstraintCodec<UserMini, UserMini.Encoded> => UserMini).pipe(S.optional),
    assignedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "When the retention policy assignment object was created." }),
      S.optional
    ),
    startDateField: S.String.pipe(
      S.annotateKey({
        description:
          "The date the retention policy assignment begins. If the `assigned_to` type is `metadata_template`, this field can be a date field's metadata attribute key id."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("RetentionPolicyAssignment", {
      description: "The Box API's RetentionPolicyAssignment record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicyAssignment {
  /**
   * Encoded representation of {@link RetentionPolicyAssignment}.
   *
   * @see {@link RetentionPolicyAssignment} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: RetentionPolicyAssignmentTypeField.Encoded
    readonly retentionPolicy?: RetentionPolicyMini.Encoded | undefined
    readonly assignedTo?: RetentionPolicyAssignmentAssignedToField.Encoded | undefined
    readonly filterFields?: ReadonlyArray<RetentionPolicyAssignmentFilterFieldsField.Encoded> | null | undefined
    readonly assignedBy?: UserMini.Encoded | undefined
    readonly assignedAt?: BoxSdkDateTime.Encoded | undefined
    readonly startDateField?: string | undefined
  }
}

/**
 * What a caller gives box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignmentById operation.
 *
 * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload extends S.Opaque<
  RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    retentionPolicyAssignmentId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        GetRetentionPolicyAssignmentByIdOptionalsInput,
        GetRetentionPolicyAssignmentByIdOptionalsInput.Encoded
      > => GetRetentionPolicyAssignmentByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload", {
      description:
        "What a caller gives box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignmentById operation."
    })
  )
) {}

export declare namespace RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload}.
   *
   * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly retentionPolicyAssignmentId: string
    readonly optionalsInput?: GetRetentionPolicyAssignmentByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's SharedLinkOtpWritable values, as box-node-sdk declares them.
 *
 * @see {@link SharedLinkOtpWritable.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SharedLinkOtpWritable = S.Union([
  S.suspend(
    (): S.ConstraintCodec<SharedLinkOtpWritableNone, SharedLinkOtpWritableNone.Encoded> => SharedLinkOtpWritableNone
  ),
  S.suspend(
    (): S.ConstraintCodec<SharedLinkOtpWritableOpen, SharedLinkOtpWritableOpen.Encoded> => SharedLinkOtpWritableOpen
  ),
  S.suspend(
    (): S.ConstraintCodec<SharedLinkOtpWritableAllowlist, SharedLinkOtpWritableAllowlist.Encoded> =>
      SharedLinkOtpWritableAllowlist
  )
]).pipe(
  $I.annotate("SharedLinkOtpWritable", {
    description: "The Box API's SharedLinkOtpWritable values, as box-node-sdk declares them."
  })
)

export type SharedLinkOtpWritable = typeof SharedLinkOtpWritable.Type

export declare namespace SharedLinkOtpWritable {
  /**
   * Encoded representation of {@link SharedLinkOtpWritable}.
   *
   * @see {@link SharedLinkOtpWritable} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | SharedLinkOtpWritableNone.Encoded
    | SharedLinkOtpWritableOpen.Encoded
    | SharedLinkOtpWritableAllowlist.Encoded
}

/**
 * The Box API's SignRequestCreateSigner record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestCreateSigner.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateSigner extends S.Opaque<SignRequestCreateSigner, { readonly brand: unique symbol }>()(
  S.Struct({
    ...SignRequestCreateSignerFields3.fields,
    email: S.RedactedFromValue(S.String).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Email address of the signer. The email address of the signer is required when making signature requests, except when using templates that are configured to include emails."
      }),
      S.optional
    ),
    role: S.suspend(
      (): S.ConstraintCodec<SignRequestCreateSignerRoleField, SignRequestCreateSignerRoleField.Encoded> =>
        SignRequestCreateSignerRoleField
    ).pipe(
      S.annotateKey({
        description:
          "Defines the role of the signer in the signature request. A `signer` must sign the document and an `approver` must approve the document. A `final_copy_reader` only receives the final signed document and signing log."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields2.fields,
    isInPerson: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Used in combination with an embed URL for a sender. After the sender signs, they are redirected to the next `in_person` signer."
      }),
      S.optional
    ),
    embedUrlExternalUserId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "User ID for the signer in an external application responsible for authentication when accessing the embed URL."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields.fields,
    redirectUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The URL that a signer will be redirected to after signing a document. Defining this URL overrides default or global redirect URL settings for a specific signer. If no declined redirect URL is specified, this URL will be used for decline actions as well."
      }),
      S.optional
    ),
    declinedRedirectUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The URL that a signer will be redirect to after declining to sign a document. Defining this URL overrides default or global declined redirect URL settings for a specific signer."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields5.fields,
    loginRequired: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If set to true, the signer will need to log in to a Box account before signing the request. If the signer does not have an existing account, they will have the option to create a free Box account."
      }),
      S.optional
    ),
    verificationPhoneNumber: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If set, this phone number will be used to verify the signer via two-factor authentication before they are able to sign the document. Cannot be selected in combination with `login_required`."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields4.fields,
    password: S.RedactedFromValue(S.String).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If set, the signer is required to enter the password before they are able to sign a document. This field is write only."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields6.fields,
    signerGroupId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If set, signers who have the same value will be assigned to the same input and to the same signer group. A signer group is not a Box Group. It is an entity that belongs to a Sign Request and can only be used/accessed within this Sign Request. A signer group is expected to have more than one signer. If the provided value is only used for one signer, this value will be ignored and request will be handled as it was intended for an individual signer. The value provided can be any string and only used to determine which signers belongs to same group. A successful response will provide a generated UUID value instead for signers in the same signer group."
      }),
      S.optional
    ),
    suppressNotifications: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If true, no emails about the sign request are sent. The `embed_url_external_user_id` parameter is required when using `suppress_notifications` for a signer."
      }),
      S.optional
    ),
    language: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The language of the user, formatted in modified version of the [ISO 639-1](https://developer.box.com/guides/api-calls/language-codes) format."
      }),
      S.optional
    ),
    verificationMethod: S.suspend(
      (): S.ConstraintCodec<SignRequestSignerVerificationMethod, SignRequestSignerVerificationMethod.Encoded> =>
        SignRequestSignerVerificationMethod
    ).pipe(S.annotateKey({ description: "The verification method for the signer." }), S.optional)
  }).pipe(
    $I.annotate("SignRequestCreateSigner", {
      description: "The Box API's SignRequestCreateSigner record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestCreateSigner {
  /**
   * Encoded representation of {@link SignRequestCreateSigner}.
   *
   * @see {@link SignRequestCreateSigner} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      SignRequestCreateSignerFields3.Encoded,
      SignRequestCreateSignerFields2.Encoded,
      SignRequestCreateSignerFields.Encoded,
      SignRequestCreateSignerFields5.Encoded,
      SignRequestCreateSignerFields4.Encoded,
      SignRequestCreateSignerFields6.Encoded {
    readonly role?: SignRequestCreateSignerRoleField.Encoded | undefined
    readonly embedUrlExternalUserId?: string | null | undefined
    readonly verificationPhoneNumber?: string | null | undefined
    readonly suppressNotifications?: boolean | null | undefined
    readonly language?: string | null | undefined
    readonly verificationMethod?: SignRequestSignerVerificationMethod.Encoded | undefined
  }
}

/**
 * The fields SignRequest writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestFields2 extends S.Opaque<SignRequestFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    parentFolder: S.suspend((): S.ConstraintCodec<FolderMini, FolderMini.Encoded> => FolderMini).pipe(S.optional)
  }).pipe(
    $I.annotate("SignRequestFields2", {
      description: "The fields SignRequest writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestFields2 {
  /**
   * Encoded representation of {@link SignRequestFields2}.
   *
   * @see {@link SignRequestFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly parentFolder?: FolderMini.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestSignFilesField record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignFilesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignFilesField extends S.Opaque<SignRequestSignFilesField, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.suspend((): S.ConstraintCodec<FileMini, FileMini.Encoded> => FileMini).pipe(S.Array, S.optional),
    isReadyForDownload: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Indicates whether the `sign_files` documents are processing and the PDFs may be out of date. A change to any document requires processing on all `sign_files`. We recommended waiting until processing is finished (and this value is true) before downloading the PDFs."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignFilesField", {
      description: "The Box API's SignRequestSignFilesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignFilesField {
  /**
   * Encoded representation of {@link SignRequestSignFilesField}.
   *
   * @see {@link SignRequestSignFilesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly files?: ReadonlyArray<FileMini.Encoded> | undefined
    readonly isReadyForDownload?: boolean | undefined
  }
}

/**
 * The fields SignRequestSignerInput writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestSignerInputFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputFields extends S.Opaque<
  SignRequestSignerInputFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    readOnly: S.Boolean.pipe(
      S.annotateKey({ description: "Indicates whether this input is read-only (cannot be modified by signers)." }),
      S.optional
    ),
    validation: S.suspend(
      (): S.ConstraintCodec<SignRequestSignerInputValidation, SignRequestSignerInputValidation.Encoded> =>
        SignRequestSignerInputValidation
    ).pipe(
      S.annotateKey({
        description:
          "Specifies the formatting rules that signers must follow for text field inputs. If set, this validation is mandatory."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputFields", {
      description:
        "The fields SignRequestSignerInput writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestSignerInputFields {
  /**
   * Encoded representation of {@link SignRequestSignerInputFields}.
   *
   * @see {@link SignRequestSignerInputFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly readOnly?: boolean | undefined
    readonly validation?: SignRequestSignerInputValidation.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's signRequests.getSignRequestById operation.
 *
 * @see {@link SignRequestsGetSignRequestByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestsGetSignRequestByIdPayload extends S.Opaque<
  SignRequestsGetSignRequestByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    signRequestId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetSignRequestByIdOptionalsInput, GetSignRequestByIdOptionalsInput.Encoded> =>
        GetSignRequestByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("SignRequestsGetSignRequestByIdPayload", {
      description: "What a caller gives box-node-sdk's signRequests.getSignRequestById operation."
    })
  )
) {}

export declare namespace SignRequestsGetSignRequestByIdPayload {
  /**
   * Encoded representation of {@link SignRequestsGetSignRequestByIdPayload}.
   *
   * @see {@link SignRequestsGetSignRequestByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly signRequestId: string
    readonly optionalsInput?: GetSignRequestByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's signRequests.getSignRequests operation.
 *
 * @see {@link SignRequestsGetSignRequestsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestsGetSignRequestsPayload extends S.Opaque<
  SignRequestsGetSignRequestsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetSignRequestsQueryParams, GetSignRequestsQueryParams.Encoded> =>
        GetSignRequestsQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetSignRequestsHeadersInput, GetSignRequestsHeadersInput.Encoded> =>
        GetSignRequestsHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("SignRequestsGetSignRequestsPayload", {
      description: "What a caller gives box-node-sdk's signRequests.getSignRequests operation."
    })
  )
) {}

export declare namespace SignRequestsGetSignRequestsPayload {
  /**
   * Encoded representation of {@link SignRequestsGetSignRequestsPayload}.
   *
   * @see {@link SignRequestsGetSignRequestsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetSignRequestsQueryParams.Encoded | undefined
    readonly headersInput?: GetSignRequestsHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's signRequests.resendSignRequest operation.
 *
 * @see {@link SignRequestsResendSignRequestPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestsResendSignRequestPayload extends S.Opaque<
  SignRequestsResendSignRequestPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    signRequestId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<ResendSignRequestOptionalsInput, ResendSignRequestOptionalsInput.Encoded> =>
        ResendSignRequestOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("SignRequestsResendSignRequestPayload", {
      description: "What a caller gives box-node-sdk's signRequests.resendSignRequest operation."
    })
  )
) {}

export declare namespace SignRequestsResendSignRequestPayload {
  /**
   * Encoded representation of {@link SignRequestsResendSignRequestPayload}.
   *
   * @see {@link SignRequestsResendSignRequestPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly signRequestId: string
    readonly optionalsInput?: ResendSignRequestOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's signTemplates.getSignTemplateById operation.
 *
 * @see {@link SignTemplatesGetSignTemplateByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplatesGetSignTemplateByIdPayload extends S.Opaque<
  SignTemplatesGetSignTemplateByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    templateId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetSignTemplateByIdOptionalsInput, GetSignTemplateByIdOptionalsInput.Encoded> =>
        GetSignTemplateByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("SignTemplatesGetSignTemplateByIdPayload", {
      description: "What a caller gives box-node-sdk's signTemplates.getSignTemplateById operation."
    })
  )
) {}

export declare namespace SignTemplatesGetSignTemplateByIdPayload {
  /**
   * Encoded representation of {@link SignTemplatesGetSignTemplateByIdPayload}.
   *
   * @see {@link SignTemplatesGetSignTemplateByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly templateId: string
    readonly optionalsInput?: GetSignTemplateByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's UpdateCollaborationByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UpdateCollaborationByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateCollaborationByIdOptionalsInput extends S.Opaque<
  UpdateCollaborationByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<UpdateCollaborationByIdRequestBody, UpdateCollaborationByIdRequestBody.Encoded> =>
        UpdateCollaborationByIdRequestBody
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<UpdateCollaborationByIdHeaders, UpdateCollaborationByIdHeaders.Encoded> =>
        UpdateCollaborationByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UpdateCollaborationByIdOptionalsInput", {
      description: "The Box API's UpdateCollaborationByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateCollaborationByIdOptionalsInput {
  /**
   * Encoded representation of {@link UpdateCollaborationByIdOptionalsInput}.
   *
   * @see {@link UpdateCollaborationByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody?: UpdateCollaborationByIdRequestBody.Encoded | undefined
    readonly headers?: UpdateCollaborationByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's UpdateWebhookByIdRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link UpdateWebhookByIdRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateWebhookByIdRequestBody extends S.Opaque<
  UpdateWebhookByIdRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    target: S.suspend(
      (): S.ConstraintCodec<UpdateWebhookByIdRequestBodyTargetField, UpdateWebhookByIdRequestBodyTargetField.Encoded> =>
        UpdateWebhookByIdRequestBodyTargetField
    ).pipe(S.annotateKey({ description: "The item that will trigger the webhook." }), S.optional),
    ...UpdateWebhookByIdRequestBodyFields2.fields,
    triggers: S.suspend(
      (): S.ConstraintCodec<
        UpdateWebhookByIdRequestBodyTriggersField,
        UpdateWebhookByIdRequestBodyTriggersField.Encoded
      > => UpdateWebhookByIdRequestBodyTriggersField
    ).pipe(
      S.Array,
      S.annotateKey({ description: "An array of event names that this webhook is to be triggered for." }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateWebhookByIdRequestBody", {
      description: "The Box API's UpdateWebhookByIdRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateWebhookByIdRequestBody {
  /**
   * Encoded representation of {@link UpdateWebhookByIdRequestBody}.
   *
   * @see {@link UpdateWebhookByIdRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateWebhookByIdRequestBodyFields2.Encoded {
    readonly target?: UpdateWebhookByIdRequestBodyTargetField.Encoded | undefined
    readonly triggers?: ReadonlyArray<UpdateWebhookByIdRequestBodyTriggersField.Encoded> | undefined
  }
}

/**
 * The Box API's UploadParts record, as box-node-sdk declares it.
 *
 * @see {@link UploadParts.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadParts extends S.Opaque<UploadParts, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsOffsetPaginatedFields3.fields,
    order: S.suspend(
      (): S.ConstraintCodec<UploadPartsOrderField, UploadPartsOrderField.Encoded> => UploadPartsOrderField
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "The order by which items are returned. This field is only returned for calls that use offset-based pagination. For marker-based paginated APIs, this field will be omitted."
      }),
      S.optional
    ),
    entries: S.suspend((): S.ConstraintCodec<UploadPart, UploadPart.Encoded> => UploadPart).pipe(
      S.Array,
      S.annotateKey({ description: "A list of uploaded chunks for an upload session." }),
      S.optional
    )
  }).pipe($I.annotate("UploadParts", { description: "The Box API's UploadParts record, as box-node-sdk declares it." }))
) {}

export declare namespace UploadParts {
  /**
   * Encoded representation of {@link UploadParts}.
   *
   * @see {@link UploadParts} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsOffsetPaginatedFields3.Encoded {
    readonly order?: ReadonlyArray<UploadPartsOrderField.Encoded> | undefined
    readonly entries?: ReadonlyArray<UploadPart.Encoded> | undefined
  }
}

/**
 * The Box API's UploadSessionPlanResponse record, as box-node-sdk declares it.
 *
 * @see {@link UploadSessionPlanResponse.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadSessionPlanResponse extends S.Opaque<UploadSessionPlanResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    uploadSessionId: S.String.pipe(S.annotateKey({ description: "The unique identifier for this upload session." })),
    hits: S.suspend((): S.ConstraintCodec<UploadPartPlanHit, UploadPartPlanHit.Encoded> => UploadPartPlanHit).pipe(
      S.Array,
      S.annotateKey({ description: "Parts that already exist on the server and do not need to be uploaded again." })
    ),
    misses: S.suspend((): S.ConstraintCodec<UploadPartPlan, UploadPartPlan.Encoded> => UploadPartPlan).pipe(
      S.Array,
      S.annotateKey({ description: "Parts that do not exist on the server and need to be uploaded." })
    )
  }).pipe(
    $I.annotate("UploadSessionPlanResponse", {
      description: "The Box API's UploadSessionPlanResponse record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadSessionPlanResponse {
  /**
   * Encoded representation of {@link UploadSessionPlanResponse}.
   *
   * @see {@link UploadSessionPlanResponse} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly uploadSessionId: string
    readonly hits: ReadonlyArray<UploadPartPlanHit.Encoded>
    readonly misses: ReadonlyArray<UploadPartPlan.Encoded>
  }
}

/**
 * The Box API's UserCollaborations record, as box-node-sdk declares it.
 *
 * @see {@link UserCollaborations.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserCollaborations extends S.Opaque<UserCollaborations, { readonly brand: unique symbol }>()(
  S.Struct({
    ...UserMini.fields,
    isActive: S.Boolean.pipe(S.optional)
  }).pipe(
    $I.annotate("UserCollaborations", {
      description: "The Box API's UserCollaborations record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UserCollaborations {
  /**
   * Encoded representation of {@link UserCollaborations}.
   *
   * @see {@link UserCollaborations} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UserMini.Encoded {
    readonly isActive?: boolean | undefined
  }
}

/**
 * What a caller gives box-node-sdk's userCollaborations.createCollaboration operation.
 *
 * @see {@link UserCollaborationsCreateCollaborationPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserCollaborationsCreateCollaborationPayload extends S.Opaque<
  UserCollaborationsCreateCollaborationPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<CreateCollaborationRequestBody, CreateCollaborationRequestBody.Encoded> =>
        CreateCollaborationRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CreateCollaborationOptionalsInput, CreateCollaborationOptionalsInput.Encoded> =>
        CreateCollaborationOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UserCollaborationsCreateCollaborationPayload", {
      description: "What a caller gives box-node-sdk's userCollaborations.createCollaboration operation."
    })
  )
) {}

export declare namespace UserCollaborationsCreateCollaborationPayload {
  /**
   * Encoded representation of {@link UserCollaborationsCreateCollaborationPayload}.
   *
   * @see {@link UserCollaborationsCreateCollaborationPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: CreateCollaborationRequestBody.Encoded
    readonly optionalsInput?: CreateCollaborationOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's userCollaborations.deleteCollaborationById operation.
 *
 * @see {@link UserCollaborationsDeleteCollaborationByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserCollaborationsDeleteCollaborationByIdPayload extends S.Opaque<
  UserCollaborationsDeleteCollaborationByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    collaborationId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<DeleteCollaborationByIdOptionalsInput, DeleteCollaborationByIdOptionalsInput.Encoded> =>
        DeleteCollaborationByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UserCollaborationsDeleteCollaborationByIdPayload", {
      description: "What a caller gives box-node-sdk's userCollaborations.deleteCollaborationById operation."
    })
  )
) {}

export declare namespace UserCollaborationsDeleteCollaborationByIdPayload {
  /**
   * Encoded representation of {@link UserCollaborationsDeleteCollaborationByIdPayload}.
   *
   * @see {@link UserCollaborationsDeleteCollaborationByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly collaborationId: string
    readonly optionalsInput?: DeleteCollaborationByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's userCollaborations.getCollaborationById operation.
 *
 * @see {@link UserCollaborationsGetCollaborationByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserCollaborationsGetCollaborationByIdPayload extends S.Opaque<
  UserCollaborationsGetCollaborationByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    collaborationId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetCollaborationByIdOptionalsInput, GetCollaborationByIdOptionalsInput.Encoded> =>
        GetCollaborationByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UserCollaborationsGetCollaborationByIdPayload", {
      description: "What a caller gives box-node-sdk's userCollaborations.getCollaborationById operation."
    })
  )
) {}

export declare namespace UserCollaborationsGetCollaborationByIdPayload {
  /**
   * Encoded representation of {@link UserCollaborationsGetCollaborationByIdPayload}.
   *
   * @see {@link UserCollaborationsGetCollaborationByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly collaborationId: string
    readonly optionalsInput?: GetCollaborationByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's users.deleteUserById operation.
 *
 * @see {@link UsersDeleteUserByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UsersDeleteUserByIdPayload extends S.Opaque<
  UsersDeleteUserByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    userId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<DeleteUserByIdOptionalsInput, DeleteUserByIdOptionalsInput.Encoded> =>
        DeleteUserByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UsersDeleteUserByIdPayload", {
      description: "What a caller gives box-node-sdk's users.deleteUserById operation."
    })
  )
) {}

export declare namespace UsersDeleteUserByIdPayload {
  /**
   * Encoded representation of {@link UsersDeleteUserByIdPayload}.
   *
   * @see {@link UsersDeleteUserByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly userId: string
    readonly optionalsInput?: DeleteUserByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's users.getUserById operation.
 *
 * @see {@link UsersGetUserByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UsersGetUserByIdPayload extends S.Opaque<UsersGetUserByIdPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetUserByIdOptionalsInput, GetUserByIdOptionalsInput.Encoded> => GetUserByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UsersGetUserByIdPayload", {
      description: "What a caller gives box-node-sdk's users.getUserById operation."
    })
  )
) {}

export declare namespace UsersGetUserByIdPayload {
  /**
   * Encoded representation of {@link UsersGetUserByIdPayload}.
   *
   * @see {@link UsersGetUserByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly userId: string
    readonly optionalsInput?: GetUserByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's WebhookMini record, as box-node-sdk declares it.
 *
 * @see {@link WebhookMini.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhookMini extends S.Opaque<WebhookMini, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this webhook." }), S.optional),
    type: S.suspend(
      (): S.ConstraintCodec<WebhookMiniTypeField, WebhookMiniTypeField.Encoded> => WebhookMiniTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `webhook`." }), S.optional),
    target: S.suspend(
      (): S.ConstraintCodec<WebhookMiniTargetField, WebhookMiniTargetField.Encoded> => WebhookMiniTargetField
    ).pipe(S.annotateKey({ description: "The item that will trigger the webhook." }), S.optional)
  }).pipe($I.annotate("WebhookMini", { description: "The Box API's WebhookMini record, as box-node-sdk declares it." }))
) {}

export declare namespace WebhookMini {
  /**
   * Encoded representation of {@link WebhookMini}.
   *
   * @see {@link WebhookMini} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type?: WebhookMiniTypeField.Encoded | undefined
    readonly target?: WebhookMiniTargetField.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's webhooks.deleteWebhookById operation.
 *
 * @see {@link WebhooksDeleteWebhookByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhooksDeleteWebhookByIdPayload extends S.Opaque<
  WebhooksDeleteWebhookByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    webhookId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<DeleteWebhookByIdOptionalsInput, DeleteWebhookByIdOptionalsInput.Encoded> =>
        DeleteWebhookByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("WebhooksDeleteWebhookByIdPayload", {
      description: "What a caller gives box-node-sdk's webhooks.deleteWebhookById operation."
    })
  )
) {}

export declare namespace WebhooksDeleteWebhookByIdPayload {
  /**
   * Encoded representation of {@link WebhooksDeleteWebhookByIdPayload}.
   *
   * @see {@link WebhooksDeleteWebhookByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly webhookId: string
    readonly optionalsInput?: DeleteWebhookByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's webhooks.getWebhookById operation.
 *
 * @see {@link WebhooksGetWebhookByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhooksGetWebhookByIdPayload extends S.Opaque<
  WebhooksGetWebhookByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    webhookId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetWebhookByIdOptionalsInput, GetWebhookByIdOptionalsInput.Encoded> =>
        GetWebhookByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("WebhooksGetWebhookByIdPayload", {
      description: "What a caller gives box-node-sdk's webhooks.getWebhookById operation."
    })
  )
) {}

export declare namespace WebhooksGetWebhookByIdPayload {
  /**
   * Encoded representation of {@link WebhooksGetWebhookByIdPayload}.
   *
   * @see {@link WebhooksGetWebhookByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly webhookId: string
    readonly optionalsInput?: GetWebhookByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's zipDownloads.createZipDownload operation.
 *
 * @see {@link ZipDownloadsCreateZipDownloadPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipDownloadsCreateZipDownloadPayload extends S.Opaque<
  ZipDownloadsCreateZipDownloadPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend((): S.ConstraintCodec<ZipDownloadRequest, ZipDownloadRequest.Encoded> => ZipDownloadRequest),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CreateZipDownloadOptionalsInput, CreateZipDownloadOptionalsInput.Encoded> =>
        CreateZipDownloadOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ZipDownloadsCreateZipDownloadPayload", {
      description: "What a caller gives box-node-sdk's zipDownloads.createZipDownload operation."
    })
  )
) {}

export declare namespace ZipDownloadsCreateZipDownloadPayload {
  /**
   * Encoded representation of {@link ZipDownloadsCreateZipDownloadPayload}.
   *
   * @see {@link ZipDownloadsCreateZipDownloadPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: ZipDownloadRequest.Encoded
    readonly optionalsInput?: CreateZipDownloadOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's zipDownloads.createZipDownload operation answers.
 *
 * @see {@link ZipDownloadsCreateZipDownloadSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ZipDownloadsCreateZipDownloadSuccess = S.suspend(
  (): S.ConstraintCodec<ZipDownload, ZipDownload.Encoded> => ZipDownload
).pipe(
  $I.annotate("ZipDownloadsCreateZipDownloadSuccess", {
    description: "What box-node-sdk's zipDownloads.createZipDownload operation answers."
  })
)

export type ZipDownloadsCreateZipDownloadSuccess = typeof ZipDownloadsCreateZipDownloadSuccess.Type

export declare namespace ZipDownloadsCreateZipDownloadSuccess {
  /**
   * Encoded representation of {@link ZipDownloadsCreateZipDownloadSuccess}.
   *
   * @see {@link ZipDownloadsCreateZipDownloadSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = ZipDownload.Encoded
}

/**
 * What a caller gives box-node-sdk's zipDownloads.getZipDownloadStatus operation.
 *
 * @see {@link ZipDownloadsGetZipDownloadStatusPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipDownloadsGetZipDownloadStatusPayload extends S.Opaque<
  ZipDownloadsGetZipDownloadStatusPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    statusUrl: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetZipDownloadStatusOptionalsInput, GetZipDownloadStatusOptionalsInput.Encoded> =>
        GetZipDownloadStatusOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ZipDownloadsGetZipDownloadStatusPayload", {
      description: "What a caller gives box-node-sdk's zipDownloads.getZipDownloadStatus operation."
    })
  )
) {}

export declare namespace ZipDownloadsGetZipDownloadStatusPayload {
  /**
   * Encoded representation of {@link ZipDownloadsGetZipDownloadStatusPayload}.
   *
   * @see {@link ZipDownloadsGetZipDownloadStatusPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly statusUrl: string
    readonly optionalsInput?: GetZipDownloadStatusOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionCommit operation.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionCommitPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsCreateFileUploadSessionCommitPayload extends S.Opaque<
  ChunkedUploadsCreateFileUploadSessionCommitPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    uploadSessionId: S.String,
    requestBody: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionCommitRequestBody,
        CreateFileUploadSessionCommitRequestBody.Encoded
      > => CreateFileUploadSessionCommitRequestBody
    ),
    headersInput: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionCommitHeadersInput,
        CreateFileUploadSessionCommitHeadersInput.Encoded
      > => CreateFileUploadSessionCommitHeadersInput
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionCommitOptionalsInput,
        CreateFileUploadSessionCommitOptionalsInput.Encoded
      > => CreateFileUploadSessionCommitOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsCreateFileUploadSessionCommitPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionCommit operation."
    })
  )
) {}

export declare namespace ChunkedUploadsCreateFileUploadSessionCommitPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionCommitPayload}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionCommitPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly uploadSessionId: string
    readonly requestBody: CreateFileUploadSessionCommitRequestBody.Encoded
    readonly headersInput: CreateFileUploadSessionCommitHeadersInput.Encoded
    readonly optionalsInput?: CreateFileUploadSessionCommitOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionPlanByUrl operation.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload extends S.Opaque<
  ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    url: S.String,
    ...ChunkedUploadsCreateFileUploadSessionPlanPayloadFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionPlanByUrlOptionalsInput,
        CreateFileUploadSessionPlanByUrlOptionalsInput.Encoded
      > => CreateFileUploadSessionPlanByUrlOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionPlanByUrl operation."
    })
  )
) {}

export declare namespace ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionPlanByUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ChunkedUploadsCreateFileUploadSessionPlanPayloadFields.Encoded {
    readonly url: string
    readonly optionalsInput?: CreateFileUploadSessionPlanByUrlOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's chunkedUploads.createFileUploadSessionPlanByUrl operation answers.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess = S.suspend(
  (): S.ConstraintCodec<UploadSessionPlanResponse, UploadSessionPlanResponse.Encoded> => UploadSessionPlanResponse
).pipe(
  $I.annotate("ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess", {
    description: "What box-node-sdk's chunkedUploads.createFileUploadSessionPlanByUrl operation answers."
  })
)

export type ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess =
  typeof ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess.Type

export declare namespace ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionPlanByUrlSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadSessionPlanResponse.Encoded
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionPlan operation.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionPlanPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsCreateFileUploadSessionPlanPayload extends S.Opaque<
  ChunkedUploadsCreateFileUploadSessionPlanPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    uploadSessionId: S.String,
    ...ChunkedUploadsCreateFileUploadSessionPlanPayloadFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionPlanOptionalsInput,
        CreateFileUploadSessionPlanOptionalsInput.Encoded
      > => CreateFileUploadSessionPlanOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsCreateFileUploadSessionPlanPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.createFileUploadSessionPlan operation."
    })
  )
) {}

export declare namespace ChunkedUploadsCreateFileUploadSessionPlanPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionPlanPayload}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionPlanPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ChunkedUploadsCreateFileUploadSessionPlanPayloadFields.Encoded {
    readonly uploadSessionId: string
    readonly optionalsInput?: CreateFileUploadSessionPlanOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's chunkedUploads.createFileUploadSessionPlan operation answers.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionPlanSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsCreateFileUploadSessionPlanSuccess = S.suspend(
  (): S.ConstraintCodec<UploadSessionPlanResponse, UploadSessionPlanResponse.Encoded> => UploadSessionPlanResponse
).pipe(
  $I.annotate("ChunkedUploadsCreateFileUploadSessionPlanSuccess", {
    description: "What box-node-sdk's chunkedUploads.createFileUploadSessionPlan operation answers."
  })
)

export type ChunkedUploadsCreateFileUploadSessionPlanSuccess =
  typeof ChunkedUploadsCreateFileUploadSessionPlanSuccess.Type

export declare namespace ChunkedUploadsCreateFileUploadSessionPlanSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionPlanSuccess}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionPlanSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadSessionPlanResponse.Encoded
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionPartsByUrl operation.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionPartsByUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsGetFileUploadSessionPartsByUrlPayload extends S.Opaque<
  ChunkedUploadsGetFileUploadSessionPartsByUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    url: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        GetFileUploadSessionPartsByUrlOptionalsInput,
        GetFileUploadSessionPartsByUrlOptionalsInput.Encoded
      > => GetFileUploadSessionPartsByUrlOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsGetFileUploadSessionPartsByUrlPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionPartsByUrl operation."
    })
  )
) {}

export declare namespace ChunkedUploadsGetFileUploadSessionPartsByUrlPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionPartsByUrlPayload}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionPartsByUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly optionalsInput?: GetFileUploadSessionPartsByUrlOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's chunkedUploads.getFileUploadSessionPartsByUrl operation answers.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess = S.suspend(
  (): S.ConstraintCodec<UploadParts, UploadParts.Encoded> => UploadParts
).pipe(
  $I.annotate("ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess", {
    description: "What box-node-sdk's chunkedUploads.getFileUploadSessionPartsByUrl operation answers."
  })
)

export type ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess =
  typeof ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess.Type

export declare namespace ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionPartsByUrlSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadParts.Encoded
}

/**
 * What box-node-sdk's chunkedUploads.getFileUploadSessionParts operation answers.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionPartsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsGetFileUploadSessionPartsSuccess = S.suspend(
  (): S.ConstraintCodec<UploadParts, UploadParts.Encoded> => UploadParts
).pipe(
  $I.annotate("ChunkedUploadsGetFileUploadSessionPartsSuccess", {
    description: "What box-node-sdk's chunkedUploads.getFileUploadSessionParts operation answers."
  })
)

export type ChunkedUploadsGetFileUploadSessionPartsSuccess = typeof ChunkedUploadsGetFileUploadSessionPartsSuccess.Type

export declare namespace ChunkedUploadsGetFileUploadSessionPartsSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionPartsSuccess}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionPartsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadParts.Encoded
}

/**
 * The Box API's CollaborationAccessGrantee values, as box-node-sdk declares them.
 *
 * @see {@link CollaborationAccessGrantee.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const CollaborationAccessGrantee = S.Union([
  S.suspend((): S.ConstraintCodec<UserCollaborations, UserCollaborations.Encoded> => UserCollaborations),
  S.suspend((): S.ConstraintCodec<GroupMini, GroupMini.Encoded> => GroupMini)
]).pipe(
  $I.annotate("CollaborationAccessGrantee", {
    description: "The Box API's CollaborationAccessGrantee values, as box-node-sdk declares them."
  })
)

export type CollaborationAccessGrantee = typeof CollaborationAccessGrantee.Type

export declare namespace CollaborationAccessGrantee {
  /**
   * Encoded representation of {@link CollaborationAccessGrantee}.
   *
   * @see {@link CollaborationAccessGrantee} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UserCollaborations.Encoded | GroupMini.Encoded
}

/**
 * The Box API's CreateUserRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateUserRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserRequestBody extends S.Opaque<CreateUserRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateFolderRequestBodyFields.fields,
    name: S.String.pipe(S.annotateKey({ description: "The name of the user." })),
    ...CreateCollaborationRequestBodyAccessibleByFieldFields.fields,
    login: S.String.pipe(
      S.annotateKey({
        description:
          "The email address the user uses to log in Required, unless `is_platform_access_only` is set to `true`."
      }),
      S.optional
    ),
    isPlatformAccessOnly: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies that the user is an app user." }),
      S.optional
    ),
    role: S.suspend(
      (): S.ConstraintCodec<CreateUserRequestBodyRoleField, CreateUserRequestBodyRoleField.Encoded> =>
        CreateUserRequestBodyRoleField
    ).pipe(S.annotateKey({ description: "The user’s enterprise role." }), S.optional),
    ...CreateUserRequestBodyFields3.fields,
    ...CreateUserRequestBodyFields6.fields,
    ...CreateUserRequestBodyFields.fields,
    status: S.suspend(
      (): S.ConstraintCodec<CreateUserRequestBodyStatusField, CreateUserRequestBodyStatusField.Encoded> =>
        CreateUserRequestBodyStatusField
    ).pipe(S.annotateKey({ description: "The user's account status." }), S.optional),
    ...CreateUserRequestBodyFields4.fields,
    externalAppUserId: S.String.pipe(
      S.annotateKey({
        description:
          "An external identifier for an app user, which can be used to look up the user. This can be used to tie user IDs from external identity providers to Box users."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateUserRequestBody", {
      description: "The Box API's CreateUserRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateUserRequestBody {
  /**
   * Encoded representation of {@link CreateUserRequestBody}.
   *
   * @see {@link CreateUserRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateFolderRequestBodyFields.Encoded,
      CreateCollaborationRequestBodyAccessibleByFieldFields.Encoded,
      CreateUserRequestBodyFields3.Encoded,
      CreateUserRequestBodyFields6.Encoded,
      CreateUserRequestBodyFields.Encoded,
      CreateUserRequestBodyFields4.Encoded {
    readonly isPlatformAccessOnly?: boolean | undefined
    readonly role?: CreateUserRequestBodyRoleField.Encoded | undefined
    readonly status?: CreateUserRequestBodyStatusField.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's downloads.getDownloadFileUrl operation.
 *
 * @see {@link DownloadsGetDownloadFileUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadsGetDownloadFileUrlPayload extends S.Opaque<
  DownloadsGetDownloadFileUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetDownloadFileUrlOptionalsInput, GetDownloadFileUrlOptionalsInput.Encoded> =>
        GetDownloadFileUrlOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("DownloadsGetDownloadFileUrlPayload", {
      description: "What a caller gives box-node-sdk's downloads.getDownloadFileUrl operation."
    })
  )
) {}

export declare namespace DownloadsGetDownloadFileUrlPayload {
  /**
   * Encoded representation of {@link DownloadsGetDownloadFileUrlPayload}.
   *
   * @see {@link DownloadsGetDownloadFileUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly optionalsInput?: GetDownloadFileUrlOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's FilesUnderRetention record, as box-node-sdk declares it.
 *
 * @see {@link FilesUnderRetention.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FilesUnderRetention extends S.Opaque<FilesUnderRetention, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields2.fields,
    entries: S.suspend((): S.ConstraintCodec<FileMini, FileMini.Encoded> => FileMini).pipe(
      S.Array,
      S.annotateKey({ description: "A list of files." }),
      S.optional
    )
  }).pipe(
    $I.annotate("FilesUnderRetention", {
      description: "The Box API's FilesUnderRetention record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FilesUnderRetention {
  /**
   * Encoded representation of {@link FilesUnderRetention}.
   *
   * @see {@link FilesUnderRetention} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields2.Encoded {
    readonly entries?: ReadonlyArray<FileMini.Encoded> | undefined
  }
}

/**
 * What box-node-sdk's folderMetadata.getFolderMetadata operation answers.
 *
 * @see {@link FolderMetadataGetFolderMetadataSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FolderMetadataGetFolderMetadataSuccess = S.suspend(
  (): S.ConstraintCodec<Metadatas, Metadatas.Encoded> => Metadatas
).pipe(
  $I.annotate("FolderMetadataGetFolderMetadataSuccess", {
    description: "What box-node-sdk's folderMetadata.getFolderMetadata operation answers."
  })
)

export type FolderMetadataGetFolderMetadataSuccess = typeof FolderMetadataGetFolderMetadataSuccess.Type

export declare namespace FolderMetadataGetFolderMetadataSuccess {
  /**
   * Encoded representation of {@link FolderMetadataGetFolderMetadataSuccess}.
   *
   * @see {@link FolderMetadataGetFolderMetadataSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Metadatas.Encoded
}

/**
 * What a caller gives box-node-sdk's folders.createFolder operation.
 *
 * @see {@link FoldersCreateFolderPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FoldersCreateFolderPayload extends S.Opaque<
  FoldersCreateFolderPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<CreateFolderRequestBody, CreateFolderRequestBody.Encoded> => CreateFolderRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CreateFolderOptionalsInput, CreateFolderOptionalsInput.Encoded> =>
        CreateFolderOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FoldersCreateFolderPayload", {
      description: "What a caller gives box-node-sdk's folders.createFolder operation."
    })
  )
) {}

export declare namespace FoldersCreateFolderPayload {
  /**
   * Encoded representation of {@link FoldersCreateFolderPayload}.
   *
   * @see {@link FoldersCreateFolderPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: CreateFolderRequestBody.Encoded
    readonly optionalsInput?: CreateFolderOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's folders.deleteFolderById operation.
 *
 * @see {@link FoldersDeleteFolderByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FoldersDeleteFolderByIdPayload extends S.Opaque<
  FoldersDeleteFolderByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<DeleteFolderByIdOptionalsInput, DeleteFolderByIdOptionalsInput.Encoded> =>
        DeleteFolderByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FoldersDeleteFolderByIdPayload", {
      description: "What a caller gives box-node-sdk's folders.deleteFolderById operation."
    })
  )
) {}

export declare namespace FoldersDeleteFolderByIdPayload {
  /**
   * Encoded representation of {@link FoldersDeleteFolderByIdPayload}.
   *
   * @see {@link FoldersDeleteFolderByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly optionalsInput?: DeleteFolderByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's folders.getFolderById operation.
 *
 * @see {@link FoldersGetFolderByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FoldersGetFolderByIdPayload extends S.Opaque<
  FoldersGetFolderByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFolderByIdOptionalsInput, GetFolderByIdOptionalsInput.Encoded> =>
        GetFolderByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FoldersGetFolderByIdPayload", {
      description: "What a caller gives box-node-sdk's folders.getFolderById operation."
    })
  )
) {}

export declare namespace FoldersGetFolderByIdPayload {
  /**
   * Encoded representation of {@link FoldersGetFolderByIdPayload}.
   *
   * @see {@link FoldersGetFolderByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly optionalsInput?: GetFolderByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's GetFileUploadSessionPartsOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionPartsOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionPartsOptionalsInput extends S.Opaque<
  GetFileUploadSessionPartsOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionPartsQueryParams, GetFileUploadSessionPartsQueryParams.Encoded> =>
        GetFileUploadSessionPartsQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionPartsHeaders, GetFileUploadSessionPartsHeaders.Encoded> =>
        GetFileUploadSessionPartsHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileUploadSessionPartsOptionalsInput", {
      description: "The Box API's GetFileUploadSessionPartsOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionPartsOptionalsInput {
  /**
   * Encoded representation of {@link GetFileUploadSessionPartsOptionalsInput}.
   *
   * @see {@link GetFileUploadSessionPartsOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFileUploadSessionPartsQueryParams.Encoded | undefined
    readonly headers?: GetFileUploadSessionPartsHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFilesUnderRetentionPolicyAssignmentOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFilesUnderRetentionPolicyAssignmentOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFilesUnderRetentionPolicyAssignmentOptionalsInput extends S.Opaque<
  GetFilesUnderRetentionPolicyAssignmentOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<
        GetFilesUnderRetentionPolicyAssignmentQueryParams,
        GetFilesUnderRetentionPolicyAssignmentQueryParams.Encoded
      > => GetFilesUnderRetentionPolicyAssignmentQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<
        GetFilesUnderRetentionPolicyAssignmentHeaders,
        GetFilesUnderRetentionPolicyAssignmentHeaders.Encoded
      > => GetFilesUnderRetentionPolicyAssignmentHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFilesUnderRetentionPolicyAssignmentOptionalsInput", {
      description:
        "The Box API's GetFilesUnderRetentionPolicyAssignmentOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFilesUnderRetentionPolicyAssignmentOptionalsInput {
  /**
   * Encoded representation of {@link GetFilesUnderRetentionPolicyAssignmentOptionalsInput}.
   *
   * @see {@link GetFilesUnderRetentionPolicyAssignmentOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFilesUnderRetentionPolicyAssignmentQueryParams.Encoded | undefined
    readonly headers?: GetFilesUnderRetentionPolicyAssignmentHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFolderCollaborationsOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderCollaborationsOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderCollaborationsOptionalsInput extends S.Opaque<
  GetFolderCollaborationsOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFolderCollaborationsQueryParams, GetFolderCollaborationsQueryParams.Encoded> =>
        GetFolderCollaborationsQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFolderCollaborationsHeaders, GetFolderCollaborationsHeaders.Encoded> =>
        GetFolderCollaborationsHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFolderCollaborationsOptionalsInput", {
      description: "The Box API's GetFolderCollaborationsOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderCollaborationsOptionalsInput {
  /**
   * Encoded representation of {@link GetFolderCollaborationsOptionalsInput}.
   *
   * @see {@link GetFolderCollaborationsOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFolderCollaborationsQueryParams.Encoded | undefined
    readonly headers?: GetFolderCollaborationsHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFolderItemsOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderItemsOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderItemsOptionalsInput extends S.Opaque<
  GetFolderItemsOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFolderItemsQueryParams, GetFolderItemsQueryParams.Encoded> => GetFolderItemsQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFolderItemsHeaders, GetFolderItemsHeaders.Encoded> => GetFolderItemsHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFolderItemsOptionalsInput", {
      description: "The Box API's GetFolderItemsOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderItemsOptionalsInput {
  /**
   * Encoded representation of {@link GetFolderItemsOptionalsInput}.
   *
   * @see {@link GetFolderItemsOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFolderItemsQueryParams.Encoded | undefined
    readonly headers?: GetFolderItemsHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's listCollaborations.getFileCollaborations operation.
 *
 * @see {@link ListCollaborationsGetFileCollaborationsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ListCollaborationsGetFileCollaborationsPayload extends S.Opaque<
  ListCollaborationsGetFileCollaborationsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFileCollaborationsOptionalsInput, GetFileCollaborationsOptionalsInput.Encoded> =>
        GetFileCollaborationsOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ListCollaborationsGetFileCollaborationsPayload", {
      description: "What a caller gives box-node-sdk's listCollaborations.getFileCollaborations operation."
    })
  )
) {}

export declare namespace ListCollaborationsGetFileCollaborationsPayload {
  /**
   * Encoded representation of {@link ListCollaborationsGetFileCollaborationsPayload}.
   *
   * @see {@link ListCollaborationsGetFileCollaborationsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly optionalsInput?: GetFileCollaborationsOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's listCollaborations.getGroupCollaborations operation.
 *
 * @see {@link ListCollaborationsGetGroupCollaborationsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ListCollaborationsGetGroupCollaborationsPayload extends S.Opaque<
  ListCollaborationsGetGroupCollaborationsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    groupId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetGroupCollaborationsOptionalsInput, GetGroupCollaborationsOptionalsInput.Encoded> =>
        GetGroupCollaborationsOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ListCollaborationsGetGroupCollaborationsPayload", {
      description: "What a caller gives box-node-sdk's listCollaborations.getGroupCollaborations operation."
    })
  )
) {}

export declare namespace ListCollaborationsGetGroupCollaborationsPayload {
  /**
   * Encoded representation of {@link ListCollaborationsGetGroupCollaborationsPayload}.
   *
   * @see {@link ListCollaborationsGetGroupCollaborationsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly groupId: string
    readonly optionalsInput?: GetGroupCollaborationsOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's MetadataCascadePolicies record, as box-node-sdk declares it.
 *
 * @see {@link MetadataCascadePolicies.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataCascadePolicies extends S.Opaque<MetadataCascadePolicies, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields2.fields,
    entries: S.suspend(
      (): S.ConstraintCodec<MetadataCascadePolicy, MetadataCascadePolicy.Encoded> => MetadataCascadePolicy
    ).pipe(S.Array, S.annotateKey({ description: "A list of metadata cascade policies." }), S.optional)
  }).pipe(
    $I.annotate("MetadataCascadePolicies", {
      description: "The Box API's MetadataCascadePolicies record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataCascadePolicies {
  /**
   * Encoded representation of {@link MetadataCascadePolicies}.
   *
   * @see {@link MetadataCascadePolicies} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields2.Encoded {
    readonly entries?: ReadonlyArray<MetadataCascadePolicy.Encoded> | undefined
  }
}

/**
 * The Box API's MetadataTemplates record, as box-node-sdk declares it.
 *
 * @see {@link MetadataTemplates.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplates extends S.Opaque<MetadataTemplates, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields2.fields,
    entries: S.suspend((): S.ConstraintCodec<MetadataTemplate, MetadataTemplate.Encoded> => MetadataTemplate).pipe(
      S.Array,
      S.annotateKey({ description: "A list of metadata templates." }),
      S.optional
    )
  }).pipe(
    $I.annotate("MetadataTemplates", {
      description: "The Box API's MetadataTemplates record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataTemplates {
  /**
   * Encoded representation of {@link MetadataTemplates}.
   *
   * @see {@link MetadataTemplates} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields2.Encoded {
    readonly entries?: ReadonlyArray<MetadataTemplate.Encoded> | undefined
  }
}

/**
 * What a caller gives box-node-sdk's metadataTemplates.getGlobalMetadataTemplates operation.
 *
 * @see {@link MetadataTemplatesGetGlobalMetadataTemplatesPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplatesGetGlobalMetadataTemplatesPayload extends S.Opaque<
  MetadataTemplatesGetGlobalMetadataTemplatesPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetGlobalMetadataTemplatesQueryParams, GetGlobalMetadataTemplatesQueryParams.Encoded> =>
        GetGlobalMetadataTemplatesQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetGlobalMetadataTemplatesHeadersInput, GetGlobalMetadataTemplatesHeadersInput.Encoded> =>
        GetGlobalMetadataTemplatesHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("MetadataTemplatesGetGlobalMetadataTemplatesPayload", {
      description: "What a caller gives box-node-sdk's metadataTemplates.getGlobalMetadataTemplates operation."
    })
  )
) {}

export declare namespace MetadataTemplatesGetGlobalMetadataTemplatesPayload {
  /**
   * Encoded representation of {@link MetadataTemplatesGetGlobalMetadataTemplatesPayload}.
   *
   * @see {@link MetadataTemplatesGetGlobalMetadataTemplatesPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetGlobalMetadataTemplatesQueryParams.Encoded | undefined
    readonly headersInput?: GetGlobalMetadataTemplatesHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What box-node-sdk's metadataTemplates.getMetadataTemplateById operation answers.
 *
 * @see {@link MetadataTemplatesGetMetadataTemplateByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MetadataTemplatesGetMetadataTemplateByIdSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataTemplate, MetadataTemplate.Encoded> => MetadataTemplate
).pipe(
  $I.annotate("MetadataTemplatesGetMetadataTemplateByIdSuccess", {
    description: "What box-node-sdk's metadataTemplates.getMetadataTemplateById operation answers."
  })
)

export type MetadataTemplatesGetMetadataTemplateByIdSuccess =
  typeof MetadataTemplatesGetMetadataTemplateByIdSuccess.Type

export declare namespace MetadataTemplatesGetMetadataTemplateByIdSuccess {
  /**
   * Encoded representation of {@link MetadataTemplatesGetMetadataTemplateByIdSuccess}.
   *
   * @see {@link MetadataTemplatesGetMetadataTemplateByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataTemplate.Encoded
}

/**
 * What box-node-sdk's metadataTemplates.getMetadataTemplate operation answers.
 *
 * @see {@link MetadataTemplatesGetMetadataTemplateSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MetadataTemplatesGetMetadataTemplateSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataTemplate, MetadataTemplate.Encoded> => MetadataTemplate
).pipe(
  $I.annotate("MetadataTemplatesGetMetadataTemplateSuccess", {
    description: "What box-node-sdk's metadataTemplates.getMetadataTemplate operation answers."
  })
)

export type MetadataTemplatesGetMetadataTemplateSuccess = typeof MetadataTemplatesGetMetadataTemplateSuccess.Type

export declare namespace MetadataTemplatesGetMetadataTemplateSuccess {
  /**
   * Encoded representation of {@link MetadataTemplatesGetMetadataTemplateSuccess}.
   *
   * @see {@link MetadataTemplatesGetMetadataTemplateSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataTemplate.Encoded
}

/**
 * The Box API's RetentionPolicy record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicy.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicy extends S.Opaque<RetentionPolicy, { readonly brand: unique symbol }>()(
  S.Struct({
    ...RetentionPolicyMini.fields,
    ...FileFields4.fields,
    policyType: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyPolicyTypeField, RetentionPolicyPolicyTypeField.Encoded> =>
        RetentionPolicyPolicyTypeField
    ).pipe(S.optional),
    retentionType: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyRetentionTypeField, RetentionPolicyRetentionTypeField.Encoded> =>
        RetentionPolicyRetentionTypeField
    ).pipe(S.optional),
    status: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyStatusField, RetentionPolicyStatusField.Encoded> =>
        RetentionPolicyStatusField
    ).pipe(S.optional),
    ...EventFields.fields,
    ...CollaborationFields.fields,
    canOwnerExtendRetention: S.Boolean.pipe(S.optional),
    areOwnersNotified: S.Boolean.pipe(S.optional),
    customNotificationRecipients: S.suspend((): S.ConstraintCodec<UserMini, UserMini.Encoded> => UserMini).pipe(
      S.Array,
      S.optional
    ),
    assignmentCounts: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyAssignmentCountsField, RetentionPolicyAssignmentCountsField.Encoded> =>
        RetentionPolicyAssignmentCountsField
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("RetentionPolicy", {
      description: "The Box API's RetentionPolicy record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicy {
  /**
   * Encoded representation of {@link RetentionPolicy}.
   *
   * @see {@link RetentionPolicy} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends RetentionPolicyMini.Encoded, FileFields4.Encoded, EventFields.Encoded, CollaborationFields.Encoded {
    readonly policyType?: RetentionPolicyPolicyTypeField.Encoded | undefined
    readonly retentionType?: RetentionPolicyRetentionTypeField.Encoded | undefined
    readonly status?: RetentionPolicyStatusField.Encoded | undefined
    readonly canOwnerExtendRetention?: boolean | undefined
    readonly areOwnersNotified?: boolean | undefined
    readonly customNotificationRecipients?: ReadonlyArray<UserMini.Encoded> | undefined
    readonly assignmentCounts?: RetentionPolicyAssignmentCountsField.Encoded | undefined
  }
}

/**
 * The Box API's RetentionPolicyAssignments record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicyAssignments.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignments extends S.Opaque<
  RetentionPolicyAssignments,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    entries: S.suspend(
      (): S.ConstraintCodec<RetentionPolicyAssignment, RetentionPolicyAssignment.Encoded> => RetentionPolicyAssignment
    ).pipe(S.Array, S.annotateKey({ description: "A list of retention policy assignments." }), S.optional),
    ...RetentionPoliciesFields.fields
  }).pipe(
    $I.annotate("RetentionPolicyAssignments", {
      description: "The Box API's RetentionPolicyAssignments record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicyAssignments {
  /**
   * Encoded representation of {@link RetentionPolicyAssignments}.
   *
   * @see {@link RetentionPolicyAssignments} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends RetentionPoliciesFields.Encoded {
    readonly entries?: ReadonlyArray<RetentionPolicyAssignment.Encoded> | undefined
  }
}

/**
 * What box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignmentById operation answers.
 *
 * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess = S.suspend(
  (): S.ConstraintCodec<RetentionPolicyAssignment, RetentionPolicyAssignment.Encoded> => RetentionPolicyAssignment
).pipe(
  $I.annotate("RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess", {
    description: "What box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignmentById operation answers."
  })
)

export type RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess =
  typeof RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess.Type

export declare namespace RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess}.
   *
   * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = RetentionPolicyAssignment.Encoded
}

/**
 * What a caller gives box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignments operation.
 *
 * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload extends S.Opaque<
  RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    retentionPolicyId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        GetRetentionPolicyAssignmentsOptionalsInput,
        GetRetentionPolicyAssignmentsOptionalsInput.Encoded
      > => GetRetentionPolicyAssignmentsOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload", {
      description:
        "What a caller gives box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignments operation."
    })
  )
) {}

export declare namespace RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload}.
   *
   * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly retentionPolicyId: string
    readonly optionalsInput?: GetRetentionPolicyAssignmentsOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestCreateRequest record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestCreateRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestCreateRequest extends S.Opaque<SignRequestCreateRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...SignRequestFields.fields,
    sourceFiles: S.suspend((): S.ConstraintCodec<FileBase, FileBase.Encoded> => FileBase).pipe(
      S.Array,
      S.NullOr,
      S.annotateKey({
        description:
          "List of files to create a signing document from. This is currently limited to ten files. Only the ID and type fields are required for each file."
      }),
      S.optional
    ),
    signatureColor: S.suspend(
      (): S.ConstraintCodec<
        SignRequestCreateRequestSignatureColorField,
        SignRequestCreateRequestSignatureColorField.Encoded
      > => SignRequestCreateRequestSignatureColorField
    ).pipe(
      S.NullOr,
      S.annotateKey({ description: "Force a specific color for the signature (blue, black, or red)." }),
      S.optional
    ),
    signers: S.suspend(
      (): S.ConstraintCodec<SignRequestCreateSigner, SignRequestCreateSigner.Encoded> => SignRequestCreateSigner
    ).pipe(
      S.Array,
      S.annotateKey({
        description:
          "Array of signers for the signature request. 35 is the max number of signers permitted. **Note**: It may happen that some signers belong to conflicting [segments](https://developer.box.com/reference/resources/shield-information-barrier-segment-member) (user groups). This means that due to the security policies, users are assigned to segments to prevent exchanges or communication that could lead to ethical conflicts. In such a case, an attempt to send the sign request will result in an error. Read more about [segments and ethical walls](https://support.box.com/hc/en-us/articles/9920431507603-Understanding-Information-Barriers#h_01GFVJEHQA06N7XEZ4GCZ9GFAQ)."
      })
    ),
    ...SignRequestFields2.fields
  }).pipe(
    $I.annotate("SignRequestCreateRequest", {
      description: "The Box API's SignRequestCreateRequest record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestCreateRequest {
  /**
   * Encoded representation of {@link SignRequestCreateRequest}.
   *
   * @see {@link SignRequestCreateRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends SignRequestFields.Encoded, SignRequestFields2.Encoded {
    readonly sourceFiles?: ReadonlyArray<FileBase.Encoded> | null | undefined
    readonly signatureColor?: SignRequestCreateRequestSignatureColorField.Encoded | null | undefined
    readonly signers: ReadonlyArray<SignRequestCreateSigner.Encoded>
  }
}

/**
 * The Box API's SignRequestSignerInput record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInput extends S.Opaque<SignRequestSignerInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...SignRequestPrefillTag.fields,
    type: S.suspend(
      (): S.ConstraintCodec<SignRequestSignerInputTypeField, SignRequestSignerInputTypeField.Encoded> =>
        SignRequestSignerInputTypeField
    ).pipe(S.annotateKey({ description: "Type of input." }), S.optional),
    contentType: S.suspend(
      (): S.ConstraintCodec<SignRequestSignerInputContentTypeField, SignRequestSignerInputContentTypeField.Encoded> =>
        SignRequestSignerInputContentTypeField
    ).pipe(S.annotateKey({ description: "Content type of input." }), S.optional),
    ...SignRequestSignerInputFields2.fields,
    ...SignRequestSignerInputFields.fields,
    reason: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The reason for the signer's input, applicable to signature or initial content types in a `cfr11` request flow. The value is `null` when not applicable."
      }),
      S.optional
    ),
    isValidated: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Indicates whether the signer's input has been validated through re-authentication. Applicable only for signature or initial content types in a `cfr11` request flow. The value is `null` for standard request flows or non-applicable input types."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInput", {
      description: "The Box API's SignRequestSignerInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInput {
  /**
   * Encoded representation of {@link SignRequestSignerInput}.
   *
   * @see {@link SignRequestSignerInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends SignRequestPrefillTag.Encoded, SignRequestSignerInputFields2.Encoded, SignRequestSignerInputFields.Encoded {
    readonly type?: SignRequestSignerInputTypeField.Encoded | undefined
    readonly contentType?: SignRequestSignerInputContentTypeField.Encoded | undefined
    readonly reason?: string | null | undefined
    readonly isValidated?: boolean | null | undefined
  }
}

/**
 * What a caller gives box-node-sdk's signTemplates.getSignTemplates operation.
 *
 * @see {@link SignTemplatesGetSignTemplatesPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplatesGetSignTemplatesPayload extends S.Opaque<
  SignTemplatesGetSignTemplatesPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetSignTemplatesQueryParams, GetSignTemplatesQueryParams.Encoded> =>
        GetSignTemplatesQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetSignTemplatesHeadersInput, GetSignTemplatesHeadersInput.Encoded> =>
        GetSignTemplatesHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("SignTemplatesGetSignTemplatesPayload", {
      description: "What a caller gives box-node-sdk's signTemplates.getSignTemplates operation."
    })
  )
) {}

export declare namespace SignTemplatesGetSignTemplatesPayload {
  /**
   * Encoded representation of {@link SignTemplatesGetSignTemplatesPayload}.
   *
   * @see {@link SignTemplatesGetSignTemplatesPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetSignTemplatesQueryParams.Encoded | undefined
    readonly headersInput?: GetSignTemplatesHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's TemplateSignerInput record, as box-node-sdk declares it.
 *
 * @see {@link TemplateSignerInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSignerInput extends S.Opaque<TemplateSignerInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...SignRequestPrefillTag.fields,
    type: S.suspend(
      (): S.ConstraintCodec<TemplateSignerInputTypeField, TemplateSignerInputTypeField.Encoded> =>
        TemplateSignerInputTypeField
    ).pipe(S.annotateKey({ description: "Type of input." }), S.optional),
    contentType: S.suspend(
      (): S.ConstraintCodec<TemplateSignerInputContentTypeField, TemplateSignerInputContentTypeField.Encoded> =>
        TemplateSignerInputContentTypeField
    ).pipe(S.annotateKey({ description: "Content type of input." }), S.optional),
    isRequired: S.Boolean.pipe(S.annotateKey({ description: "Whether or not the input is required." }), S.optional),
    ...SignRequestSignerInputFields2.fields,
    documentId: S.String.pipe(S.NullOr, S.annotateKey({ description: "Document identifier." }), S.optional),
    dropdownChoices: S.String.pipe(
      S.Array,
      S.NullOr,
      S.annotateKey({
        description:
          "When the input is of the type `dropdown` this values will be filled with all the dropdown options."
      }),
      S.optional
    ),
    groupId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "When the input is of type `radio` they can be grouped to gather with this identifier."
      }),
      S.optional
    ),
    coordinates: S.suspend(
      (): S.ConstraintCodec<TemplateSignerInputCoordinatesField, TemplateSignerInputCoordinatesField.Encoded> =>
        TemplateSignerInputCoordinatesField
    ).pipe(S.annotateKey({ description: "Where the input is located on a page." }), S.optional),
    dimensions: S.suspend(
      (): S.ConstraintCodec<TemplateSignerInputDimensionsField, TemplateSignerInputDimensionsField.Encoded> =>
        TemplateSignerInputDimensionsField
    ).pipe(S.annotateKey({ description: "The size of the input." }), S.optional),
    ...TemplateSignerFields.fields,
    label: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "The label field is used especially for text, attachment, radio, and checkbox type inputs."
      }),
      S.optional
    ),
    ...SignRequestSignerInputFields.fields
  }).pipe(
    $I.annotate("TemplateSignerInput", {
      description: "The Box API's TemplateSignerInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace TemplateSignerInput {
  /**
   * Encoded representation of {@link TemplateSignerInput}.
   *
   * @see {@link TemplateSignerInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      SignRequestPrefillTag.Encoded,
      SignRequestSignerInputFields2.Encoded,
      TemplateSignerFields.Encoded,
      SignRequestSignerInputFields.Encoded {
    readonly type?: TemplateSignerInputTypeField.Encoded | undefined
    readonly contentType?: TemplateSignerInputContentTypeField.Encoded | undefined
    readonly isRequired?: boolean | undefined
    readonly documentId?: string | null | undefined
    readonly dropdownChoices?: ReadonlyArray<string> | null | undefined
    readonly groupId?: string | null | undefined
    readonly coordinates?: TemplateSignerInputCoordinatesField.Encoded | undefined
    readonly dimensions?: TemplateSignerInputDimensionsField.Encoded | undefined
  }
}

/**
 * The fields UpdateFileByIdRequestBodySharedLinkField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UpdateFileByIdRequestBodySharedLinkFieldFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodySharedLinkFieldFields2 extends S.Opaque<
  UpdateFileByIdRequestBodySharedLinkFieldFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    oneTimePasscode: S.suspend(
      (): S.ConstraintCodec<SharedLinkOtpWritable, SharedLinkOtpWritable.Encoded> => SharedLinkOtpWritable
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodySharedLinkFieldFields2", {
      description:
        "The fields UpdateFileByIdRequestBodySharedLinkField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodySharedLinkFieldFields2 {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodySharedLinkFieldFields2}.
   *
   * @see {@link UpdateFileByIdRequestBodySharedLinkFieldFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly oneTimePasscode?: SharedLinkOtpWritable.Encoded | undefined
  }
}

/**
 * The Box API's UpdateUserByIdRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link UpdateUserByIdRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateUserByIdRequestBody extends S.Opaque<UpdateUserByIdRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    enterprise: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "Set this to `null` to roll the user out of the enterprise and make them a free user."
      }),
      S.optional
    ),
    ...CreateCollaborationQueryParamsFields.fields,
    notify: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the user should receive an email when they are rolled out of an enterprise."
      }),
      S.optional
    ),
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.annotateKey({ description: "The name of the user." }), S.optional),
    ...CreateCollaborationRequestBodyAccessibleByFieldFields.fields,
    login: S.String.pipe(
      S.annotateKey({
        description:
          "The email address the user uses to log in Note: If the target user's email is not confirmed, then the primary login address cannot be changed."
      }),
      S.optional
    ),
    role: S.suspend(
      (): S.ConstraintCodec<UpdateUserByIdRequestBodyRoleField, UpdateUserByIdRequestBodyRoleField.Encoded> =>
        UpdateUserByIdRequestBodyRoleField
    ).pipe(S.annotateKey({ description: "The user’s enterprise role." }), S.optional),
    ...CreateUserRequestBodyFields3.fields,
    ...CreateUserRequestBodyFields.fields,
    isPasswordResetRequired: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the user is required to reset their password." }),
      S.optional
    ),
    isCollaboratedContentAvailableWhenOwnerInactive: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether collaborators can access content owned by the user when the user is inactive. This setting preserves existing collaborator access and does not grant new permissions."
      }),
      S.optional
    ),
    status: S.suspend(
      (): S.ConstraintCodec<UpdateUserByIdRequestBodyStatusField, UpdateUserByIdRequestBodyStatusField.Encoded> =>
        UpdateUserByIdRequestBodyStatusField
    ).pipe(S.annotateKey({ description: "The user's account status." }), S.optional),
    ...CreateUserRequestBodyFields6.fields,
    notificationEmail: S.suspend(
      (): S.ConstraintCodec<
        UpdateUserByIdRequestBodyNotificationEmailField,
        UpdateUserByIdRequestBodyNotificationEmailField.Encoded
      > => UpdateUserByIdRequestBodyNotificationEmailField
    ).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "An alternate notification email address to which email notifications are sent. When it's confirmed, this will be the email address to which notifications are sent instead of to the primary email address. Set this value to `null` to remove the notification email."
      }),
      S.optional
    ),
    ...CreateUserRequestBodyFields4.fields,
    externalAppUserId: S.String.pipe(
      S.annotateKey({
        description:
          "An external identifier for an app user, which can be used to look up the user. This can be used to tie user IDs from external identity providers to Box users. Note: In order to update this field, you need to request a token using the application that created the app user."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateUserByIdRequestBody", {
      description: "The Box API's UpdateUserByIdRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateUserByIdRequestBody {
  /**
   * Encoded representation of {@link UpdateUserByIdRequestBody}.
   *
   * @see {@link UpdateUserByIdRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateCollaborationQueryParamsFields.Encoded,
      EventSourceClassificationField.Encoded,
      CreateCollaborationRequestBodyAccessibleByFieldFields.Encoded,
      CreateUserRequestBodyFields3.Encoded,
      CreateUserRequestBodyFields.Encoded,
      CreateUserRequestBodyFields6.Encoded,
      CreateUserRequestBodyFields4.Encoded {
    readonly enterprise?: string | null | undefined
    readonly role?: UpdateUserByIdRequestBodyRoleField.Encoded | undefined
    readonly isPasswordResetRequired?: boolean | undefined
    readonly isCollaboratedContentAvailableWhenOwnerInactive?: boolean | undefined
    readonly status?: UpdateUserByIdRequestBodyStatusField.Encoded | undefined
    readonly notificationEmail?: UpdateUserByIdRequestBodyNotificationEmailField.Encoded | null | undefined
  }
}

/**
 * The Box API's UpdateWebhookByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UpdateWebhookByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateWebhookByIdOptionalsInput extends S.Opaque<
  UpdateWebhookByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<UpdateWebhookByIdRequestBody, UpdateWebhookByIdRequestBody.Encoded> =>
        UpdateWebhookByIdRequestBody
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<UpdateWebhookByIdHeaders, UpdateWebhookByIdHeaders.Encoded> => UpdateWebhookByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UpdateWebhookByIdOptionalsInput", {
      description: "The Box API's UpdateWebhookByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateWebhookByIdOptionalsInput {
  /**
   * Encoded representation of {@link UpdateWebhookByIdOptionalsInput}.
   *
   * @see {@link UpdateWebhookByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody?: UpdateWebhookByIdRequestBody.Encoded | undefined
    readonly headers?: UpdateWebhookByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's userCollaborations.updateCollaborationById operation.
 *
 * @see {@link UserCollaborationsUpdateCollaborationByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserCollaborationsUpdateCollaborationByIdPayload extends S.Opaque<
  UserCollaborationsUpdateCollaborationByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    collaborationId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<UpdateCollaborationByIdOptionalsInput, UpdateCollaborationByIdOptionalsInput.Encoded> =>
        UpdateCollaborationByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UserCollaborationsUpdateCollaborationByIdPayload", {
      description: "What a caller gives box-node-sdk's userCollaborations.updateCollaborationById operation."
    })
  )
) {}

export declare namespace UserCollaborationsUpdateCollaborationByIdPayload {
  /**
   * Encoded representation of {@link UserCollaborationsUpdateCollaborationByIdPayload}.
   *
   * @see {@link UserCollaborationsUpdateCollaborationByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly collaborationId: string
    readonly optionalsInput?: UpdateCollaborationByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's UserFull record, as box-node-sdk declares it.
 *
 * @see {@link UserFull.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserFull extends S.Opaque<UserFull, { readonly brand: unique symbol }>()(
  S.Struct({
    ...User.fields,
    role: S.suspend((): S.ConstraintCodec<UserFullRoleField, UserFullRoleField.Encoded> => UserFullRoleField).pipe(
      S.optional
    ),
    ...UserFullFields2.fields,
    isSyncEnabled: S.Boolean.pipe(S.optional),
    ...UserFullFields.fields,
    isCollaboratedContentAvailableWhenOwnerInactive: S.Boolean.pipe(S.optional),
    enterprise: S.suspend(
      (): S.ConstraintCodec<UserFullEnterpriseField, UserFullEnterpriseField.Encoded> => UserFullEnterpriseField
    ).pipe(S.optional),
    myTags: S.String.pipe(S.Array, S.optional),
    hostname: S.String.pipe(S.optional),
    isPlatformAccessOnly: S.Boolean.pipe(S.optional),
    ...CreateUserRequestBodyFields4.fields
  }).pipe($I.annotate("UserFull", { description: "The Box API's UserFull record, as box-node-sdk declares it." }))
) {}

export declare namespace UserFull {
  /**
   * Encoded representation of {@link UserFull}.
   *
   * @see {@link UserFull} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends User.Encoded, UserFullFields2.Encoded, UserFullFields.Encoded, CreateUserRequestBodyFields4.Encoded {
    readonly role?: UserFullRoleField.Encoded | undefined
    readonly isSyncEnabled?: boolean | undefined
    readonly isCollaboratedContentAvailableWhenOwnerInactive?: boolean | undefined
    readonly enterprise?: UserFullEnterpriseField.Encoded | undefined
    readonly myTags?: ReadonlyArray<string> | undefined
    readonly hostname?: string | undefined
    readonly isPlatformAccessOnly?: boolean | undefined
  }
}

/**
 * What a caller gives box-node-sdk's users.getUsers operation.
 *
 * @see {@link UsersGetUsersPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UsersGetUsersPayload extends S.Opaque<UsersGetUsersPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetUsersQueryParams, GetUsersQueryParams.Encoded> => GetUsersQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetUsersHeadersInput, GetUsersHeadersInput.Encoded> => GetUsersHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UsersGetUsersPayload", { description: "What a caller gives box-node-sdk's users.getUsers operation." })
  )
) {}

export declare namespace UsersGetUsersPayload {
  /**
   * Encoded representation of {@link UsersGetUsersPayload}.
   *
   * @see {@link UsersGetUsersPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetUsersQueryParams.Encoded | undefined
    readonly headersInput?: GetUsersHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's Webhook record, as box-node-sdk declares it.
 *
 * @see {@link Webhook.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Webhook extends S.Opaque<Webhook, { readonly brand: unique symbol }>()(
  S.Struct({
    ...WebhookMini.fields,
    ...EventFields.fields,
    ...EventFields2.fields,
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "A timestamp identifying the time that the webhook was created." }),
      S.optional
    ),
    ...UpdateWebhookByIdRequestBodyFields2.fields,
    triggers: S.suspend(
      (): S.ConstraintCodec<WebhookTriggersField, WebhookTriggersField.Encoded> => WebhookTriggersField
    ).pipe(
      S.Array,
      S.annotateKey({ description: "An array of event names that this webhook is to be triggered for." }),
      S.optional
    )
  }).pipe($I.annotate("Webhook", { description: "The Box API's Webhook record, as box-node-sdk declares it." }))
) {}

export declare namespace Webhook {
  /**
   * Encoded representation of {@link Webhook}.
   *
   * @see {@link Webhook} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      WebhookMini.Encoded,
      EventFields.Encoded,
      EventFields2.Encoded,
      UpdateWebhookByIdRequestBodyFields2.Encoded {
    readonly triggers?: ReadonlyArray<WebhookTriggersField.Encoded> | undefined
  }
}

/**
 * The Box API's Webhooks record, as box-node-sdk declares it.
 *
 * @see {@link Webhooks.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Webhooks extends S.Opaque<Webhooks, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields2.fields,
    entries: S.suspend((): S.ConstraintCodec<WebhookMini, WebhookMini.Encoded> => WebhookMini).pipe(
      S.Array,
      S.annotateKey({ description: "A list of webhooks." }),
      S.optional
    )
  }).pipe($I.annotate("Webhooks", { description: "The Box API's Webhooks record, as box-node-sdk declares it." }))
) {}

export declare namespace Webhooks {
  /**
   * Encoded representation of {@link Webhooks}.
   *
   * @see {@link Webhooks} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields2.Encoded {
    readonly entries?: ReadonlyArray<WebhookMini.Encoded> | undefined
  }
}

/**
 * What a caller gives box-node-sdk's webhooks.createWebhook operation.
 *
 * @see {@link WebhooksCreateWebhookPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhooksCreateWebhookPayload extends S.Opaque<
  WebhooksCreateWebhookPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<CreateWebhookRequestBody, CreateWebhookRequestBody.Encoded> => CreateWebhookRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CreateWebhookOptionalsInput, CreateWebhookOptionalsInput.Encoded> =>
        CreateWebhookOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("WebhooksCreateWebhookPayload", {
      description: "What a caller gives box-node-sdk's webhooks.createWebhook operation."
    })
  )
) {}

export declare namespace WebhooksCreateWebhookPayload {
  /**
   * Encoded representation of {@link WebhooksCreateWebhookPayload}.
   *
   * @see {@link WebhooksCreateWebhookPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: CreateWebhookRequestBody.Encoded
    readonly optionalsInput?: CreateWebhookOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's webhooks.getWebhooks operation.
 *
 * @see {@link WebhooksGetWebhooksPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhooksGetWebhooksPayload extends S.Opaque<
  WebhooksGetWebhooksPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetWebhooksQueryParams, GetWebhooksQueryParams.Encoded> => GetWebhooksQueryParams
    ).pipe(S.optional),
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetWebhooksHeadersInput, GetWebhooksHeadersInput.Encoded> => GetWebhooksHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("WebhooksGetWebhooksPayload", {
      description: "What a caller gives box-node-sdk's webhooks.getWebhooks operation."
    })
  )
) {}

export declare namespace WebhooksGetWebhooksPayload {
  /**
   * Encoded representation of {@link WebhooksGetWebhooksPayload}.
   *
   * @see {@link WebhooksGetWebhooksPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetWebhooksQueryParams.Encoded | undefined
    readonly headersInput?: GetWebhooksHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionParts operation.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionPartsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsGetFileUploadSessionPartsPayload extends S.Opaque<
  ChunkedUploadsGetFileUploadSessionPartsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    uploadSessionId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionPartsOptionalsInput, GetFileUploadSessionPartsOptionalsInput.Encoded> =>
        GetFileUploadSessionPartsOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ChunkedUploadsGetFileUploadSessionPartsPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.getFileUploadSessionParts operation."
    })
  )
) {}

export declare namespace ChunkedUploadsGetFileUploadSessionPartsPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionPartsPayload}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionPartsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly uploadSessionId: string
    readonly optionalsInput?: GetFileUploadSessionPartsOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's Collaboration record, as box-node-sdk declares it.
 *
 * @see {@link Collaboration.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Collaboration extends S.Opaque<Collaboration, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this collaboration." })),
    type: S.suspend(
      (): S.ConstraintCodec<CollaborationTypeField, CollaborationTypeField.Encoded> => CollaborationTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `collaboration`." })),
    item: S.suspend((): S.ConstraintCodec<CollaborationItem, CollaborationItem.Encoded> => CollaborationItem).pipe(
      S.NullOr,
      S.optional
    ),
    appItem: S.suspend((): S.ConstraintCodec<AppItem, AppItem.Encoded> => AppItem).pipe(S.NullOr, S.optional),
    accessibleBy: S.suspend(
      (): S.ConstraintCodec<CollaborationAccessGrantee, CollaborationAccessGrantee.Encoded> =>
        CollaborationAccessGrantee
    ).pipe(S.optional),
    inviteEmail: S.RedactedFromValue(S.String).pipe(
      S.NullOr,
      S.annotateKey({
        description: "The email address used to invite an unregistered collaborator, if they are not a registered user."
      }),
      S.optional
    ),
    role: S.suspend(
      (): S.ConstraintCodec<CollaborationRoleField, CollaborationRoleField.Encoded> => CollaborationRoleField
    ).pipe(S.annotateKey({ description: "The level of access granted." }), S.optional),
    ...CollaborationFields2.fields,
    expiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.annotateKey({ description: "When the collaboration will expire, or `null` if no expiration date is set." }),
      S.optional
    ),
    ...CollaborationFields3.fields,
    status: S.suspend(
      (): S.ConstraintCodec<CollaborationStatusField, CollaborationStatusField.Encoded> => CollaborationStatusField
    ).pipe(
      S.annotateKey({
        description:
          "The status of the collaboration invitation. If the status is `pending`, `name` returns an empty string."
      }),
      S.optional
    ),
    acknowledgedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description: "When the `status` of the collaboration object changed to `accepted` or `rejected`."
      }),
      S.optional
    ),
    createdBy: S.suspend(
      (): S.ConstraintCodec<UserCollaborations, UserCollaborations.Encoded> => UserCollaborations
    ).pipe(S.optional),
    ...CollaborationFields.fields,
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "When the collaboration object was created." }),
      S.optional
    ),
    modifiedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "When the collaboration object was last modified." }),
      S.optional
    ),
    acceptanceRequirementsStatus: S.suspend(
      (): S.ConstraintCodec<
        CollaborationAcceptanceRequirementsStatusField,
        CollaborationAcceptanceRequirementsStatusField.Encoded
      > => CollaborationAcceptanceRequirementsStatusField
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("Collaboration", { description: "The Box API's Collaboration record, as box-node-sdk declares it." })
  )
) {}

export declare namespace Collaboration {
  /**
   * Encoded representation of {@link Collaboration}.
   *
   * @see {@link Collaboration} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CopyFileRequestBodyParentField.Encoded,
      CollaborationFields2.Encoded,
      CollaborationFields3.Encoded,
      CollaborationFields.Encoded {
    readonly type: CollaborationTypeField.Encoded
    readonly item?: CollaborationItem.Encoded | null | undefined
    readonly appItem?: AppItem.Encoded | null | undefined
    readonly accessibleBy?: CollaborationAccessGrantee.Encoded | undefined
    readonly inviteEmail?: string | null | undefined
    readonly role?: CollaborationRoleField.Encoded | undefined
    readonly status?: CollaborationStatusField.Encoded | undefined
    readonly acknowledgedAt?: BoxSdkDateTime.Encoded | undefined
    readonly createdBy?: UserCollaborations.Encoded | undefined
    readonly acceptanceRequirementsStatus?: CollaborationAcceptanceRequirementsStatusField.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's folders.getFolderItems operation.
 *
 * @see {@link FoldersGetFolderItemsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FoldersGetFolderItemsPayload extends S.Opaque<
  FoldersGetFolderItemsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFolderItemsOptionalsInput, GetFolderItemsOptionalsInput.Encoded> =>
        GetFolderItemsOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FoldersGetFolderItemsPayload", {
      description: "What a caller gives box-node-sdk's folders.getFolderItems operation."
    })
  )
) {}

export declare namespace FoldersGetFolderItemsPayload {
  /**
   * Encoded representation of {@link FoldersGetFolderItemsPayload}.
   *
   * @see {@link FoldersGetFolderItemsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly optionalsInput?: GetFolderItemsOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's listCollaborations.getFolderCollaborations operation.
 *
 * @see {@link ListCollaborationsGetFolderCollaborationsPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ListCollaborationsGetFolderCollaborationsPayload extends S.Opaque<
  ListCollaborationsGetFolderCollaborationsPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<GetFolderCollaborationsOptionalsInput, GetFolderCollaborationsOptionalsInput.Encoded> =>
        GetFolderCollaborationsOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("ListCollaborationsGetFolderCollaborationsPayload", {
      description: "What a caller gives box-node-sdk's listCollaborations.getFolderCollaborations operation."
    })
  )
) {}

export declare namespace ListCollaborationsGetFolderCollaborationsPayload {
  /**
   * Encoded representation of {@link ListCollaborationsGetFolderCollaborationsPayload}.
   *
   * @see {@link ListCollaborationsGetFolderCollaborationsPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly optionalsInput?: GetFolderCollaborationsOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicies operation answers.
 *
 * @see {@link MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataCascadePolicies, MetadataCascadePolicies.Encoded> => MetadataCascadePolicies
).pipe(
  $I.annotate("MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess", {
    description: "What box-node-sdk's metadataCascadePolicies.getMetadataCascadePolicies operation answers."
  })
)

export type MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess =
  typeof MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess.Type

export declare namespace MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess {
  /**
   * Encoded representation of {@link MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess}.
   *
   * @see {@link MetadataCascadePoliciesGetMetadataCascadePoliciesSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataCascadePolicies.Encoded
}

/**
 * What box-node-sdk's metadataTemplates.getEnterpriseMetadataTemplates operation answers.
 *
 * @see {@link MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataTemplates, MetadataTemplates.Encoded> => MetadataTemplates
).pipe(
  $I.annotate("MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess", {
    description: "What box-node-sdk's metadataTemplates.getEnterpriseMetadataTemplates operation answers."
  })
)

export type MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess =
  typeof MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess.Type

export declare namespace MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess {
  /**
   * Encoded representation of {@link MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess}.
   *
   * @see {@link MetadataTemplatesGetEnterpriseMetadataTemplatesSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataTemplates.Encoded
}

/**
 * What box-node-sdk's metadataTemplates.getGlobalMetadataTemplates operation answers.
 *
 * @see {@link MetadataTemplatesGetGlobalMetadataTemplatesSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MetadataTemplatesGetGlobalMetadataTemplatesSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataTemplates, MetadataTemplates.Encoded> => MetadataTemplates
).pipe(
  $I.annotate("MetadataTemplatesGetGlobalMetadataTemplatesSuccess", {
    description: "What box-node-sdk's metadataTemplates.getGlobalMetadataTemplates operation answers."
  })
)

export type MetadataTemplatesGetGlobalMetadataTemplatesSuccess =
  typeof MetadataTemplatesGetGlobalMetadataTemplatesSuccess.Type

export declare namespace MetadataTemplatesGetGlobalMetadataTemplatesSuccess {
  /**
   * Encoded representation of {@link MetadataTemplatesGetGlobalMetadataTemplatesSuccess}.
   *
   * @see {@link MetadataTemplatesGetGlobalMetadataTemplatesSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataTemplates.Encoded
}

/**
 * What box-node-sdk's metadataTemplates.getMetadataTemplatesByInstanceId operation answers.
 *
 * @see {@link MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataTemplates, MetadataTemplates.Encoded> => MetadataTemplates
).pipe(
  $I.annotate("MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess", {
    description: "What box-node-sdk's metadataTemplates.getMetadataTemplatesByInstanceId operation answers."
  })
)

export type MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess =
  typeof MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess.Type

export declare namespace MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess {
  /**
   * Encoded representation of {@link MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess}.
   *
   * @see {@link MetadataTemplatesGetMetadataTemplatesByInstanceIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataTemplates.Encoded
}

/**
 * The Box API's RetentionPolicies record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicies.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicies extends S.Opaque<RetentionPolicies, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.suspend((): S.ConstraintCodec<RetentionPolicy, RetentionPolicy.Encoded> => RetentionPolicy).pipe(
      S.Array,
      S.annotateKey({ description: "A list in which each entry represents a retention policy object." }),
      S.optional
    ),
    ...RetentionPoliciesFields.fields
  }).pipe(
    $I.annotate("RetentionPolicies", {
      description: "The Box API's RetentionPolicies record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicies {
  /**
   * Encoded representation of {@link RetentionPolicies}.
   *
   * @see {@link RetentionPolicies} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends RetentionPoliciesFields.Encoded {
    readonly entries?: ReadonlyArray<RetentionPolicy.Encoded> | undefined
  }
}

/**
 * What box-node-sdk's retentionPolicies.getRetentionPolicyById operation answers.
 *
 * @see {@link RetentionPoliciesGetRetentionPolicyByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RetentionPoliciesGetRetentionPolicyByIdSuccess = S.suspend(
  (): S.ConstraintCodec<RetentionPolicy, RetentionPolicy.Encoded> => RetentionPolicy
).pipe(
  $I.annotate("RetentionPoliciesGetRetentionPolicyByIdSuccess", {
    description: "What box-node-sdk's retentionPolicies.getRetentionPolicyById operation answers."
  })
)

export type RetentionPoliciesGetRetentionPolicyByIdSuccess = typeof RetentionPoliciesGetRetentionPolicyByIdSuccess.Type

export declare namespace RetentionPoliciesGetRetentionPolicyByIdSuccess {
  /**
   * Encoded representation of {@link RetentionPoliciesGetRetentionPolicyByIdSuccess}.
   *
   * @see {@link RetentionPoliciesGetRetentionPolicyByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = RetentionPolicy.Encoded
}

/**
 * What a caller gives box-node-sdk's retentionPolicyAssignments.getFilesUnderRetentionPolicyAssignment operation.
 *
 * @see {@link RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload extends S.Opaque<
  RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    retentionPolicyAssignmentId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<
        GetFilesUnderRetentionPolicyAssignmentOptionalsInput,
        GetFilesUnderRetentionPolicyAssignmentOptionalsInput.Encoded
      > => GetFilesUnderRetentionPolicyAssignmentOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload", {
      description:
        "What a caller gives box-node-sdk's retentionPolicyAssignments.getFilesUnderRetentionPolicyAssignment operation."
    })
  )
) {}

export declare namespace RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload}.
   *
   * @see {@link RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly retentionPolicyAssignmentId: string
    readonly optionalsInput?: GetFilesUnderRetentionPolicyAssignmentOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's retentionPolicyAssignments.getFilesUnderRetentionPolicyAssignment operation answers.
 *
 * @see {@link RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess = S.suspend(
  (): S.ConstraintCodec<FilesUnderRetention, FilesUnderRetention.Encoded> => FilesUnderRetention
).pipe(
  $I.annotate("RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess", {
    description:
      "What box-node-sdk's retentionPolicyAssignments.getFilesUnderRetentionPolicyAssignment operation answers."
  })
)

export type RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess =
  typeof RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess.Type

export declare namespace RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess}.
   *
   * @see {@link RetentionPolicyAssignmentsGetFilesUnderRetentionPolicyAssignmentSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FilesUnderRetention.Encoded
}

/**
 * What box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignments operation answers.
 *
 * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess = S.suspend(
  (): S.ConstraintCodec<RetentionPolicyAssignments, RetentionPolicyAssignments.Encoded> => RetentionPolicyAssignments
).pipe(
  $I.annotate("RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess", {
    description: "What box-node-sdk's retentionPolicyAssignments.getRetentionPolicyAssignments operation answers."
  })
)

export type RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess =
  typeof RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess.Type

export declare namespace RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess}.
   *
   * @see {@link RetentionPolicyAssignmentsGetRetentionPolicyAssignmentsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = RetentionPolicyAssignments.Encoded
}

/**
 * The Box API's SignRequestSigner record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSigner.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSigner extends S.Opaque<SignRequestSigner, { readonly brand: unique symbol }>()(
  S.Struct({
    ...SignRequestCreateSigner.fields,
    hasViewedDocument: S.Boolean.pipe(
      S.annotateKey({ description: "Set to `true` if the signer views the document." }),
      S.optional
    ),
    signerDecision: S.suspend(
      (): S.ConstraintCodec<SignRequestSignerSignerDecisionField, SignRequestSignerSignerDecisionField.Encoded> =>
        SignRequestSignerSignerDecisionField
    ).pipe(S.NullOr, S.annotateKey({ description: "Final decision made by the signer." }), S.optional),
    inputs: S.suspend(
      (): S.ConstraintCodec<SignRequestSignerInput, SignRequestSignerInput.Encoded> => SignRequestSignerInput
    ).pipe(S.Array, S.optional),
    embedUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "URL to direct a signer to for signing." }),
      S.optional
    ),
    iframeableEmbedUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "This URL is specifically designed for signing documents within an HTML `iframe` tag. It will be returned in the response only if the `embed_url_external_user_id` parameter was passed in the `create Box Sign request` call."
      }),
      S.optional
    ),
    attachments: S.suspend(
      (): S.ConstraintCodec<SignRequestSignerAttachment, SignRequestSignerAttachment.Encoded> =>
        SignRequestSignerAttachment
    ).pipe(S.Array, S.NullOr, S.annotateKey({ description: "Attachments that the signer uploaded." }), S.optional)
  }).pipe(
    $I.annotate("SignRequestSigner", {
      description: "The Box API's SignRequestSigner record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSigner {
  /**
   * Encoded representation of {@link SignRequestSigner}.
   *
   * @see {@link SignRequestSigner} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends SignRequestCreateSigner.Encoded {
    readonly hasViewedDocument?: boolean | undefined
    readonly signerDecision?: SignRequestSignerSignerDecisionField.Encoded | null | undefined
    readonly inputs?: ReadonlyArray<SignRequestSignerInput.Encoded> | undefined
    readonly embedUrl?: string | null | undefined
    readonly iframeableEmbedUrl?: string | null | undefined
    readonly attachments?: ReadonlyArray<SignRequestSignerAttachment.Encoded> | null | undefined
  }
}

/**
 * What a caller gives box-node-sdk's signRequests.createSignRequest operation.
 *
 * @see {@link SignRequestsCreateSignRequestPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestsCreateSignRequestPayload extends S.Opaque<
  SignRequestsCreateSignRequestPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<SignRequestCreateRequest, SignRequestCreateRequest.Encoded> => SignRequestCreateRequest
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CreateSignRequestOptionalsInput, CreateSignRequestOptionalsInput.Encoded> =>
        CreateSignRequestOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("SignRequestsCreateSignRequestPayload", {
      description: "What a caller gives box-node-sdk's signRequests.createSignRequest operation."
    })
  )
) {}

export declare namespace SignRequestsCreateSignRequestPayload {
  /**
   * Encoded representation of {@link SignRequestsCreateSignRequestPayload}.
   *
   * @see {@link SignRequestsCreateSignRequestPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: SignRequestCreateRequest.Encoded
    readonly optionalsInput?: CreateSignRequestOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's TemplateSigner record, as box-node-sdk declares it.
 *
 * @see {@link TemplateSigner.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSigner extends S.Opaque<TemplateSigner, { readonly brand: unique symbol }>()(
  S.Struct({
    inputs: S.suspend(
      (): S.ConstraintCodec<TemplateSignerInput, TemplateSignerInput.Encoded> => TemplateSignerInput
    ).pipe(S.Array, S.optional),
    ...SignRequestCreateSignerFields3.fields,
    email: S.RedactedFromValue(S.String).pipe(
      S.NullOr,
      S.annotateKey({ description: "Email address of the signer." }),
      S.optional
    ),
    role: S.suspend(
      (): S.ConstraintCodec<TemplateSignerRoleField, TemplateSignerRoleField.Encoded> => TemplateSignerRoleField
    ).pipe(
      S.annotateKey({
        description:
          "Defines the role of the signer in the signature request. A role of `signer` needs to sign the document, a role `approver` approves the document and a `final_copy_reader` role only receives the final signed document and signing log."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields2.fields,
    isInPerson: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Used in combination with an embed URL for a sender. After the sender signs, they will be redirected to the next `in_person` signer."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields6.fields,
    signerGroupId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If provided, this value points signers that are assigned the same inputs and belongs to same signer group. A signer group is not a Box Group. It is an entity that belongs to the template itself and can only be used within Box Sign requests created from it."
      }),
      S.optional
    ),
    ...TemplateSignerFields.fields,
    label: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "A placeholder label for the signer set by the template creator to differentiate between signers."
      }),
      S.optional
    ),
    publicId: S.String.pipe(
      S.annotateKey({
        description: "An identifier for the signer. This can be used to identify a signer within the template."
      }),
      S.optional
    ),
    isPasswordRequired: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If true for signers with a defined email, the password provided when the template was created is used by default. If true for signers without a specified / defined email, the creator needs to provide a password when using the template."
      }),
      S.optional
    ),
    isPhoneNumberRequired: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "If true for signers with a defined email, the phone number provided when the template was created is used by default. If true for signers without a specified / defined email, the template creator needs to provide a phone number when creating a request."
      }),
      S.optional
    ),
    ...SignRequestCreateSignerFields5.fields,
    loginRequired: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({ description: "If true, the signer is required to login to access the document." }),
      S.optional
    ),
    verificationMethod: S.suspend(
      (): S.ConstraintCodec<TemplateSignerVerificationMethod, TemplateSignerVerificationMethod.Encoded> =>
        TemplateSignerVerificationMethod
    ).pipe(S.annotateKey({ description: "The verification method for the signer." }), S.optional)
  }).pipe(
    $I.annotate("TemplateSigner", { description: "The Box API's TemplateSigner record, as box-node-sdk declares it." })
  )
) {}

export declare namespace TemplateSigner {
  /**
   * Encoded representation of {@link TemplateSigner}.
   *
   * @see {@link TemplateSigner} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      SignRequestCreateSignerFields3.Encoded,
      SignRequestCreateSignerFields2.Encoded,
      SignRequestCreateSignerFields6.Encoded,
      TemplateSignerFields.Encoded,
      SignRequestCreateSignerFields5.Encoded {
    readonly inputs?: ReadonlyArray<TemplateSignerInput.Encoded> | undefined
    readonly role?: TemplateSignerRoleField.Encoded | undefined
    readonly publicId?: string | undefined
    readonly isPasswordRequired?: boolean | null | undefined
    readonly isPhoneNumberRequired?: boolean | null | undefined
    readonly verificationMethod?: TemplateSignerVerificationMethod.Encoded | undefined
  }
}

/**
 * The Box API's UpdateFileByIdRequestBodySharedLinkField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdRequestBodySharedLinkField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodySharedLinkField extends S.Opaque<
  UpdateFileByIdRequestBodySharedLinkField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    access: S.suspend(
      (): S.ConstraintCodec<
        UpdateFileByIdRequestBodySharedLinkAccessField,
        UpdateFileByIdRequestBodySharedLinkAccessField.Encoded
      > => UpdateFileByIdRequestBodySharedLinkAccessField
    ).pipe(
      S.annotateKey({
        description:
          'The level of access for the shared link. This can be restricted to anyone with the link (`open`), only people within the company (`company`) and only those who have been invited to the folder (`collaborators`). If not set, this field defaults to the access level specified by the enterprise admin. To create a shared link with this default setting pass the `shared_link` object with no `access` field, for example `{ "shared_link": {} }`. The `company` access level is only available to paid accounts.'
      }),
      S.optional
    ),
    ...UpdateFileByIdRequestBodySharedLinkFieldFields.fields,
    permissions: S.suspend(
      (): S.ConstraintCodec<
        UpdateFileByIdRequestBodySharedLinkPermissionsField,
        UpdateFileByIdRequestBodySharedLinkPermissionsField.Encoded
      > => UpdateFileByIdRequestBodySharedLinkPermissionsField
    ).pipe(S.optional),
    ...UpdateFileByIdRequestBodySharedLinkFieldFields2.fields
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodySharedLinkField", {
      description: "The Box API's UpdateFileByIdRequestBodySharedLinkField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodySharedLinkField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodySharedLinkField}.
   *
   * @see {@link UpdateFileByIdRequestBodySharedLinkField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      UpdateFileByIdRequestBodySharedLinkFieldFields.Encoded,
      UpdateFileByIdRequestBodySharedLinkFieldFields2.Encoded {
    readonly access?: UpdateFileByIdRequestBodySharedLinkAccessField.Encoded | undefined
    readonly permissions?: UpdateFileByIdRequestBodySharedLinkPermissionsField.Encoded | undefined
  }
}

/**
 * The Box API's UpdateFolderByIdRequestBodySharedLinkField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdRequestBodySharedLinkField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdRequestBodySharedLinkField extends S.Opaque<
  UpdateFolderByIdRequestBodySharedLinkField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    access: S.suspend(
      (): S.ConstraintCodec<
        UpdateFolderByIdRequestBodySharedLinkAccessField,
        UpdateFolderByIdRequestBodySharedLinkAccessField.Encoded
      > => UpdateFolderByIdRequestBodySharedLinkAccessField
    ).pipe(
      S.annotateKey({
        description:
          'The level of access for the shared link. This can be restricted to anyone with the link (`open`), only people within the company (`company`) and only those who have been invited to the folder (`collaborators`). If not set, this field defaults to the access level specified by the enterprise admin. To create a shared link with this default setting pass the `shared_link` object with no `access` field, for example `{ "shared_link": {} }`. The `company` access level is only available to paid accounts.'
      }),
      S.optional
    ),
    ...UpdateFileByIdRequestBodySharedLinkFieldFields.fields,
    permissions: S.suspend(
      (): S.ConstraintCodec<
        UpdateFolderByIdRequestBodySharedLinkPermissionsField,
        UpdateFolderByIdRequestBodySharedLinkPermissionsField.Encoded
      > => UpdateFolderByIdRequestBodySharedLinkPermissionsField
    ).pipe(S.optional),
    ...UpdateFileByIdRequestBodySharedLinkFieldFields2.fields
  }).pipe(
    $I.annotate("UpdateFolderByIdRequestBodySharedLinkField", {
      description: "The Box API's UpdateFolderByIdRequestBodySharedLinkField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdRequestBodySharedLinkField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodySharedLinkField}.
   *
   * @see {@link UpdateFolderByIdRequestBodySharedLinkField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      UpdateFileByIdRequestBodySharedLinkFieldFields.Encoded,
      UpdateFileByIdRequestBodySharedLinkFieldFields2.Encoded {
    readonly access?: UpdateFolderByIdRequestBodySharedLinkAccessField.Encoded | undefined
    readonly permissions?: UpdateFolderByIdRequestBodySharedLinkPermissionsField.Encoded | undefined
  }
}

/**
 * The Box API's UpdateUserByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UpdateUserByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateUserByIdOptionalsInput extends S.Opaque<
  UpdateUserByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<UpdateUserByIdRequestBody, UpdateUserByIdRequestBody.Encoded> => UpdateUserByIdRequestBody
    ).pipe(S.optional),
    queryParams: S.suspend(
      (): S.ConstraintCodec<UpdateUserByIdQueryParams, UpdateUserByIdQueryParams.Encoded> => UpdateUserByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<UpdateUserByIdHeaders, UpdateUserByIdHeaders.Encoded> => UpdateUserByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UpdateUserByIdOptionalsInput", {
      description: "The Box API's UpdateUserByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateUserByIdOptionalsInput {
  /**
   * Encoded representation of {@link UpdateUserByIdOptionalsInput}.
   *
   * @see {@link UpdateUserByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody?: UpdateUserByIdRequestBody.Encoded | undefined
    readonly queryParams?: UpdateUserByIdQueryParams.Encoded | undefined
    readonly headers?: UpdateUserByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's Users record, as box-node-sdk declares it.
 *
 * @see {@link Users.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Users extends S.Opaque<Users, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ItemsFields.fields,
    order: S.suspend((): S.ConstraintCodec<UsersOrderField, UsersOrderField.Encoded> => UsersOrderField).pipe(
      S.Array,
      S.annotateKey({
        description:
          "The order by which items are returned. This field is only returned for calls that use offset-based pagination. For marker-based paginated APIs, this field will be omitted."
      }),
      S.optional
    ),
    entries: S.suspend((): S.ConstraintCodec<UserFull, UserFull.Encoded> => UserFull).pipe(
      S.Array,
      S.annotateKey({ description: "A list of users." }),
      S.optional
    )
  }).pipe($I.annotate("Users", { description: "The Box API's Users record, as box-node-sdk declares it." }))
) {}

export declare namespace Users {
  /**
   * Encoded representation of {@link Users}.
   *
   * @see {@link Users} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ItemsFields.Encoded {
    readonly order?: ReadonlyArray<UsersOrderField.Encoded> | undefined
    readonly entries?: ReadonlyArray<UserFull.Encoded> | undefined
  }
}

/**
 * What a caller gives box-node-sdk's users.createUser operation.
 *
 * @see {@link UsersCreateUserPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UsersCreateUserPayload extends S.Opaque<UsersCreateUserPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<CreateUserRequestBody, CreateUserRequestBody.Encoded> => CreateUserRequestBody
    ),
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<CreateUserOptionalsInput, CreateUserOptionalsInput.Encoded> => CreateUserOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UsersCreateUserPayload", {
      description: "What a caller gives box-node-sdk's users.createUser operation."
    })
  )
) {}

export declare namespace UsersCreateUserPayload {
  /**
   * Encoded representation of {@link UsersCreateUserPayload}.
   *
   * @see {@link UsersCreateUserPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody: CreateUserRequestBody.Encoded
    readonly optionalsInput?: CreateUserOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's users.createUser operation answers.
 *
 * @see {@link UsersCreateUserSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UsersCreateUserSuccess = S.suspend((): S.ConstraintCodec<UserFull, UserFull.Encoded> => UserFull).pipe(
  $I.annotate("UsersCreateUserSuccess", { description: "What box-node-sdk's users.createUser operation answers." })
)

export type UsersCreateUserSuccess = typeof UsersCreateUserSuccess.Type

export declare namespace UsersCreateUserSuccess {
  /**
   * Encoded representation of {@link UsersCreateUserSuccess}.
   *
   * @see {@link UsersCreateUserSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UserFull.Encoded
}

/**
 * What box-node-sdk's users.getUserById operation answers.
 *
 * @see {@link UsersGetUserByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UsersGetUserByIdSuccess = S.suspend((): S.ConstraintCodec<UserFull, UserFull.Encoded> => UserFull).pipe(
  $I.annotate("UsersGetUserByIdSuccess", { description: "What box-node-sdk's users.getUserById operation answers." })
)

export type UsersGetUserByIdSuccess = typeof UsersGetUserByIdSuccess.Type

export declare namespace UsersGetUserByIdSuccess {
  /**
   * Encoded representation of {@link UsersGetUserByIdSuccess}.
   *
   * @see {@link UsersGetUserByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UserFull.Encoded
}

/**
 * What box-node-sdk's users.getUserMe operation answers.
 *
 * @see {@link UsersGetUserMeSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UsersGetUserMeSuccess = S.suspend((): S.ConstraintCodec<UserFull, UserFull.Encoded> => UserFull).pipe(
  $I.annotate("UsersGetUserMeSuccess", { description: "What box-node-sdk's users.getUserMe operation answers." })
)

export type UsersGetUserMeSuccess = typeof UsersGetUserMeSuccess.Type

export declare namespace UsersGetUserMeSuccess {
  /**
   * Encoded representation of {@link UsersGetUserMeSuccess}.
   *
   * @see {@link UsersGetUserMeSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UserFull.Encoded
}

/**
 * What box-node-sdk's users.updateUserById operation answers.
 *
 * @see {@link UsersUpdateUserByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UsersUpdateUserByIdSuccess = S.suspend((): S.ConstraintCodec<UserFull, UserFull.Encoded> => UserFull).pipe(
  $I.annotate("UsersUpdateUserByIdSuccess", {
    description: "What box-node-sdk's users.updateUserById operation answers."
  })
)

export type UsersUpdateUserByIdSuccess = typeof UsersUpdateUserByIdSuccess.Type

export declare namespace UsersUpdateUserByIdSuccess {
  /**
   * Encoded representation of {@link UsersUpdateUserByIdSuccess}.
   *
   * @see {@link UsersUpdateUserByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UserFull.Encoded
}

/**
 * What box-node-sdk's webhooks.createWebhook operation answers.
 *
 * @see {@link WebhooksCreateWebhookSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const WebhooksCreateWebhookSuccess = S.suspend((): S.ConstraintCodec<Webhook, Webhook.Encoded> => Webhook).pipe(
  $I.annotate("WebhooksCreateWebhookSuccess", {
    description: "What box-node-sdk's webhooks.createWebhook operation answers."
  })
)

export type WebhooksCreateWebhookSuccess = typeof WebhooksCreateWebhookSuccess.Type

export declare namespace WebhooksCreateWebhookSuccess {
  /**
   * Encoded representation of {@link WebhooksCreateWebhookSuccess}.
   *
   * @see {@link WebhooksCreateWebhookSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Webhook.Encoded
}

/**
 * What box-node-sdk's webhooks.getWebhookById operation answers.
 *
 * @see {@link WebhooksGetWebhookByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const WebhooksGetWebhookByIdSuccess = S.suspend((): S.ConstraintCodec<Webhook, Webhook.Encoded> => Webhook).pipe(
  $I.annotate("WebhooksGetWebhookByIdSuccess", {
    description: "What box-node-sdk's webhooks.getWebhookById operation answers."
  })
)

export type WebhooksGetWebhookByIdSuccess = typeof WebhooksGetWebhookByIdSuccess.Type

export declare namespace WebhooksGetWebhookByIdSuccess {
  /**
   * Encoded representation of {@link WebhooksGetWebhookByIdSuccess}.
   *
   * @see {@link WebhooksGetWebhookByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Webhook.Encoded
}

/**
 * What box-node-sdk's webhooks.getWebhooks operation answers.
 *
 * @see {@link WebhooksGetWebhooksSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const WebhooksGetWebhooksSuccess = S.suspend((): S.ConstraintCodec<Webhooks, Webhooks.Encoded> => Webhooks).pipe(
  $I.annotate("WebhooksGetWebhooksSuccess", {
    description: "What box-node-sdk's webhooks.getWebhooks operation answers."
  })
)

export type WebhooksGetWebhooksSuccess = typeof WebhooksGetWebhooksSuccess.Type

export declare namespace WebhooksGetWebhooksSuccess {
  /**
   * Encoded representation of {@link WebhooksGetWebhooksSuccess}.
   *
   * @see {@link WebhooksGetWebhooksSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Webhooks.Encoded
}

/**
 * What a caller gives box-node-sdk's webhooks.updateWebhookById operation.
 *
 * @see {@link WebhooksUpdateWebhookByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhooksUpdateWebhookByIdPayload extends S.Opaque<
  WebhooksUpdateWebhookByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    webhookId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<UpdateWebhookByIdOptionalsInput, UpdateWebhookByIdOptionalsInput.Encoded> =>
        UpdateWebhookByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("WebhooksUpdateWebhookByIdPayload", {
      description: "What a caller gives box-node-sdk's webhooks.updateWebhookById operation."
    })
  )
) {}

export declare namespace WebhooksUpdateWebhookByIdPayload {
  /**
   * Encoded representation of {@link WebhooksUpdateWebhookByIdPayload}.
   *
   * @see {@link WebhooksUpdateWebhookByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly webhookId: string
    readonly optionalsInput?: UpdateWebhookByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's webhooks.updateWebhookById operation answers.
 *
 * @see {@link WebhooksUpdateWebhookByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const WebhooksUpdateWebhookByIdSuccess = S.suspend(
  (): S.ConstraintCodec<Webhook, Webhook.Encoded> => Webhook
).pipe(
  $I.annotate("WebhooksUpdateWebhookByIdSuccess", {
    description: "What box-node-sdk's webhooks.updateWebhookById operation answers."
  })
)

export type WebhooksUpdateWebhookByIdSuccess = typeof WebhooksUpdateWebhookByIdSuccess.Type

export declare namespace WebhooksUpdateWebhookByIdSuccess {
  /**
   * Encoded representation of {@link WebhooksUpdateWebhookByIdSuccess}.
   *
   * @see {@link WebhooksUpdateWebhookByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Webhook.Encoded
}

/**
 * The fields Collaborations writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsFields3 extends S.Opaque<CollaborationsFields3, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.suspend((): S.ConstraintCodec<Collaboration, Collaboration.Encoded> => Collaboration).pipe(
      S.Array,
      S.annotateKey({ description: "A list of collaborations." }),
      S.optional
    )
  }).pipe(
    $I.annotate("CollaborationsFields3", {
      description: "The fields Collaborations writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsFields3 {
  /**
   * Encoded representation of {@link CollaborationsFields3}.
   *
   * @see {@link CollaborationsFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly entries?: ReadonlyArray<Collaboration.Encoded> | undefined
  }
}

/**
 * What box-node-sdk's retentionPolicies.getRetentionPolicies operation answers.
 *
 * @see {@link RetentionPoliciesGetRetentionPoliciesSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RetentionPoliciesGetRetentionPoliciesSuccess = S.suspend(
  (): S.ConstraintCodec<RetentionPolicies, RetentionPolicies.Encoded> => RetentionPolicies
).pipe(
  $I.annotate("RetentionPoliciesGetRetentionPoliciesSuccess", {
    description: "What box-node-sdk's retentionPolicies.getRetentionPolicies operation answers."
  })
)

export type RetentionPoliciesGetRetentionPoliciesSuccess = typeof RetentionPoliciesGetRetentionPoliciesSuccess.Type

export declare namespace RetentionPoliciesGetRetentionPoliciesSuccess {
  /**
   * Encoded representation of {@link RetentionPoliciesGetRetentionPoliciesSuccess}.
   *
   * @see {@link RetentionPoliciesGetRetentionPoliciesSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = RetentionPolicies.Encoded
}

/**
 * The Box API's SignRequest record, as box-node-sdk declares it.
 *
 * @see {@link SignRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequest extends S.Opaque<SignRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...SignRequestFields.fields,
    type: S.suspend(
      (): S.ConstraintCodec<SignRequestTypeField, SignRequestTypeField.Encoded> => SignRequestTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `sign-request`." }), S.optional),
    sourceFiles: S.suspend((): S.ConstraintCodec<FileBase, FileBase.Encoded> => FileBase).pipe(
      S.Array,
      S.annotateKey({
        description:
          "List of files to create a signing document from. This is currently limited to ten files. Only the ID and type fields are required for each file."
      }),
      S.optional
    ),
    signers: S.suspend((): S.ConstraintCodec<SignRequestSigner, SignRequestSigner.Encoded> => SignRequestSigner).pipe(
      S.Array,
      S.annotateKey({ description: "Array of signers for the signature request." }),
      S.optional
    ),
    signatureColor: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "Force a specific color for the signature (blue, black, or red)." }),
      S.optional
    ),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "Box Sign request ID." }), S.optional),
    prepareUrl: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "This URL is returned if `is_document_preparation_needed` is set to `true` in the request. The parameter is used to prepare the signature request using the UI. The signature request is not sent until the preparation phase is complete."
      }),
      S.optional
    ),
    signingLog: S.suspend((): S.ConstraintCodec<FileMini, FileMini.Encoded> => FileMini).pipe(S.optional),
    status: S.suspend(
      (): S.ConstraintCodec<SignRequestStatusField, SignRequestStatusField.Encoded> => SignRequestStatusField
    ).pipe(S.annotateKey({ description: "Describes the status of the signature request." }), S.optional),
    signFiles: S.suspend(
      (): S.ConstraintCodec<SignRequestSignFilesField, SignRequestSignFilesField.Encoded> => SignRequestSignFilesField
    ).pipe(
      S.annotateKey({
        description:
          "List of files that will be signed, which are copies of the original source files. A new version of these files are created as signers sign and can be downloaded at any point in the signing process."
      }),
      S.optional
    ),
    autoExpireAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Uses `days_valid` to calculate the date and time, in GMT, the sign request will expire if unsigned."
      }),
      S.optional
    ),
    ...SignRequestFields2.fields,
    collaboratorLevel: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          'The collaborator level of the user to the sign request. Values can include "owner", "editor", and "viewer".'
      }),
      S.optional
    ),
    shortId: S.String.pipe(S.annotateKey({ description: "Short identifier for the sign request." }), S.optional),
    ...EventFields2.fields,
    createdAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "Timestamp marking when the sign request was created." }),
      S.optional
    ),
    finishedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.NullOr,
      S.annotateKey({ description: "Timestamp indicating when all signing actions completed." }),
      S.optional
    ),
    errorCode: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "When the sign request is in an error state, identifies the specific reason. Null when no error code applies."
      }),
      S.optional
    ),
    senderEmail: S.RedactedFromValue(S.String).pipe(
      S.NullOr,
      S.annotateKey({ description: "The email address of the sender of the sign request." }),
      S.optional
    ),
    senderId: S.Finite.pipe(
      S.NullOr,
      S.annotateKey({ description: "The user ID of the sender of the sign request." }),
      S.optional
    )
  }).pipe($I.annotate("SignRequest", { description: "The Box API's SignRequest record, as box-node-sdk declares it." }))
) {}

export declare namespace SignRequest {
  /**
   * Encoded representation of {@link SignRequest}.
   *
   * @see {@link SignRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      SignRequestFields.Encoded,
      PreflightFileUploadCheckRequestBodyParentField.Encoded,
      SignRequestFields2.Encoded,
      EventFields2.Encoded {
    readonly type?: SignRequestTypeField.Encoded | undefined
    readonly sourceFiles?: ReadonlyArray<FileBase.Encoded> | undefined
    readonly signers?: ReadonlyArray<SignRequestSigner.Encoded> | undefined
    readonly signatureColor?: string | null | undefined
    readonly prepareUrl?: string | null | undefined
    readonly signingLog?: FileMini.Encoded | undefined
    readonly status?: SignRequestStatusField.Encoded | undefined
    readonly signFiles?: SignRequestSignFilesField.Encoded | undefined
    readonly autoExpireAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly collaboratorLevel?: string | null | undefined
    readonly shortId?: string | undefined
    readonly finishedAt?: BoxSdkDateTime.Encoded | null | undefined
    readonly errorCode?: string | null | undefined
    readonly senderEmail?: string | null | undefined
    readonly senderId?: number | null | undefined
  }
}

/**
 * The Box API's SignTemplate record, as box-node-sdk declares it.
 *
 * @see {@link SignTemplate.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplate extends S.Opaque<SignTemplate, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<SignTemplateTypeField, SignTemplateTypeField.Encoded> => SignTemplateTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `sign-template`." }), S.optional),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "Template identifier." }), S.optional),
    ...SignRequestSignerAttachmentFields.fields,
    name: S.String.pipe(S.NullOr, S.annotateKey({ description: "The name of the template." }), S.optional),
    ...SignTemplateFields.fields,
    emailSubject: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Subject of signature request email. This is cleaned by sign request. If this field is not passed, a default subject will be used."
      }),
      S.optional
    ),
    emailMessage: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Message to include in signature request email. The field is cleaned through sanitization of specific characters. However, some html tags are allowed. Links included in the message are also converted to hyperlinks in the email. The message may contain the following html tags including `a`, `abbr`, `acronym`, `b`, `blockquote`, `code`, `em`, `i`, `ul`, `li`, `ol`, and `strong`. Be aware that when the text to html ratio is too high, the email may end up in spam filters. Custom styles on these tags are not allowed. If this field is not passed, a default message will be used."
      }),
      S.optional
    ),
    ...SignTemplateFields2.fields,
    ...SignRequestFields2.fields,
    sourceFiles: S.suspend((): S.ConstraintCodec<FileMini, FileMini.Encoded> => FileMini).pipe(
      S.Array,
      S.annotateKey({
        description:
          "List of files to create a signing document from. Only the ID and type fields are required for each file."
      }),
      S.optional
    ),
    areFieldsLocked: S.Boolean.pipe(
      S.annotateKey({ description: "Indicates if the template input fields are editable or not." }),
      S.optional
    ),
    areOptionsLocked: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Indicates if the template document options are editable or not, for example renaming the document."
      }),
      S.optional
    ),
    areRecipientsLocked: S.Boolean.pipe(
      S.annotateKey({ description: "Indicates if the template signers are editable or not." }),
      S.optional
    ),
    areEmailSettingsLocked: S.Boolean.pipe(
      S.annotateKey({ description: "Indicates if the template email settings are editable or not." }),
      S.optional
    ),
    areFilesLocked: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Indicates if the template files are editable or not. This includes deleting or renaming template files."
      }),
      S.optional
    ),
    signers: S.suspend((): S.ConstraintCodec<TemplateSigner, TemplateSigner.Encoded> => TemplateSigner).pipe(
      S.Array,
      S.annotateKey({
        description:
          "Array of signers for the template. **Note**: It may happen that some signers specified in the template belong to conflicting [segments](https://developer.box.com/reference/resources/shield-information-barrier-segment-member) (user groups). This means that due to the security policies, users are assigned to segments to prevent exchanges or communication that could lead to ethical conflicts. In such a case, an attempt to send a sign request based on a template that lists signers in conflicting segments will result in an error. Read more about [segments and ethical walls](https://support.box.com/hc/en-us/articles/9920431507603-Understanding-Information-Barriers#h_01GFVJEHQA06N7XEZ4GCZ9GFAQ)."
      }),
      S.optional
    ),
    additionalInfo: S.suspend(
      (): S.ConstraintCodec<SignTemplateAdditionalInfoField, SignTemplateAdditionalInfoField.Encoded> =>
        SignTemplateAdditionalInfoField
    ).pipe(
      S.annotateKey({
        description: "Additional information on which fields are required and which fields are not editable."
      }),
      S.optional
    ),
    readySignLink: S.suspend(
      (): S.ConstraintCodec<SignTemplateReadySignLinkField, SignTemplateReadySignLinkField.Encoded> =>
        SignTemplateReadySignLinkField
    ).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Box's ready-sign link feature enables you to create a link to a signature request that you've created from a template. Use this link when you want to post a signature request on a public form — such as an email, social media post, or web page — without knowing who the signers will be. Note: The ready-sign link feature is limited to Enterprise Plus customers and not available to Box Verified Enterprises."
      }),
      S.optional
    ),
    customBranding: S.suspend(
      (): S.ConstraintCodec<SignTemplateCustomBrandingField, SignTemplateCustomBrandingField.Encoded> =>
        SignTemplateCustomBrandingField
    ).pipe(
      S.NullOr,
      S.annotateKey({ description: "Custom branding applied to notifications and signature requests." }),
      S.optional
    ),
    ...SignTemplateFields3.fields,
    requestFlow: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The sign flow of sign requests created from the template. Values can include `standard` or `cfr11`."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignTemplate", { description: "The Box API's SignTemplate record, as box-node-sdk declares it." })
  )
) {}

export declare namespace SignTemplate {
  /**
   * Encoded representation of {@link SignTemplate}.
   *
   * @see {@link SignTemplate} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      PreflightFileUploadCheckRequestBodyParentField.Encoded,
      SignRequestSignerAttachmentFields.Encoded,
      SignTemplateFields.Encoded,
      SignTemplateFields2.Encoded,
      SignRequestFields2.Encoded,
      SignTemplateFields3.Encoded {
    readonly type?: SignTemplateTypeField.Encoded | undefined
    readonly sourceFiles?: ReadonlyArray<FileMini.Encoded> | undefined
    readonly areFieldsLocked?: boolean | undefined
    readonly areOptionsLocked?: boolean | undefined
    readonly areRecipientsLocked?: boolean | undefined
    readonly areEmailSettingsLocked?: boolean | undefined
    readonly areFilesLocked?: boolean | undefined
    readonly signers?: ReadonlyArray<TemplateSigner.Encoded> | undefined
    readonly additionalInfo?: SignTemplateAdditionalInfoField.Encoded | undefined
    readonly readySignLink?: SignTemplateReadySignLinkField.Encoded | null | undefined
    readonly customBranding?: SignTemplateCustomBrandingField.Encoded | null | undefined
  }
}

/**
 * The Box API's UpdateFileByIdRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBody extends S.Opaque<UpdateFileByIdRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(
      S.annotateKey({
        description:
          "An optional different name for the file. This can be used to rename the file. File names must be unique within their parent folder. The name check is case-insensitive, so a file named `New File` cannot be created in a parent folder that already contains a folder named `new file`."
      }),
      S.optional
    ),
    ...FileFields4.fields,
    description: S.String.pipe(
      S.annotateKey({
        description:
          "The description for a file. This can be seen in the right-hand sidebar panel when viewing a file in the Box web app. Additionally, this index is used in the search index of the file, allowing users to find the file by the content in the description."
      }),
      S.optional
    ),
    parent: S.suspend(
      (): S.ConstraintCodec<UpdateFileByIdRequestBodyParentField, UpdateFileByIdRequestBodyParentField.Encoded> =>
        UpdateFileByIdRequestBodyParentField
    ).pipe(S.optional),
    sharedLink: S.suspend(
      (): S.ConstraintCodec<
        UpdateFileByIdRequestBodySharedLinkField,
        UpdateFileByIdRequestBodySharedLinkField.Encoded
      > => UpdateFileByIdRequestBodySharedLinkField
    ).pipe(S.NullOr, S.optional),
    lock: S.suspend(
      (): S.ConstraintCodec<UpdateFileByIdRequestBodyLockField, UpdateFileByIdRequestBodyLockField.Encoded> =>
        UpdateFileByIdRequestBodyLockField
    ).pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Defines a lock on an item. This prevents the item from being moved, renamed, or otherwise changed by anyone other than the user who created the lock. Set this to `null` to remove the lock."
      }),
      S.optional
    ),
    dispositionAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description:
          "The retention expiration timestamp for the given file. This date cannot be shortened once set on a file."
      }),
      S.optional
    ),
    permissions: S.suspend(
      (): S.ConstraintCodec<
        UpdateFileByIdRequestBodyPermissionsField,
        UpdateFileByIdRequestBodyPermissionsField.Encoded
      > => UpdateFileByIdRequestBodyPermissionsField
    ).pipe(S.annotateKey({ description: "Defines who can download a file." }), S.optional),
    collections: S.suspend(
      (): S.ConstraintCodec<
        UpdateFileByIdRequestBodyCollectionsField,
        UpdateFileByIdRequestBodyCollectionsField.Encoded
      > => UpdateFileByIdRequestBodyCollectionsField
    ).pipe(
      S.Array,
      S.NullOr,
      S.annotateKey({
        description:
          "An array of collections to make this file a member of. Currently we only support the `favorites` collection. To get the ID for a collection, use the [List all collections][1] endpoint. Passing an empty array `[]` or `null` will remove the file from all collections. [1]: https://developer.box.com/reference/get-collections"
      }),
      S.optional
    ),
    ...UpdateFileByIdRequestBodyFields.fields
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBody", {
      description: "The Box API's UpdateFileByIdRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBody {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBody}.
   *
   * @see {@link UpdateFileByIdRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends EventSourceClassificationField.Encoded, FileFields4.Encoded, UpdateFileByIdRequestBodyFields.Encoded {
    readonly parent?: UpdateFileByIdRequestBodyParentField.Encoded | undefined
    readonly sharedLink?: UpdateFileByIdRequestBodySharedLinkField.Encoded | null | undefined
    readonly lock?: UpdateFileByIdRequestBodyLockField.Encoded | null | undefined
    readonly dispositionAt?: BoxSdkDateTime.Encoded | undefined
    readonly permissions?: UpdateFileByIdRequestBodyPermissionsField.Encoded | undefined
    readonly collections?: ReadonlyArray<UpdateFileByIdRequestBodyCollectionsField.Encoded> | null | undefined
  }
}

/**
 * The Box API's UpdateFolderByIdRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdRequestBody extends S.Opaque<
  UpdateFolderByIdRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(
      S.annotateKey({
        description:
          "The optional new name for this folder. The following restrictions to folder names apply: names containing non-printable ASCII characters, forward and backward slashes (`/`, `\\`), names with trailing spaces, and names `.` and `..` are not allowed. Folder names must be unique within their parent folder. The name check is case-insensitive, so a folder named `New Folder` cannot be created in a parent folder that already contains a folder named `new folder`."
      }),
      S.optional
    ),
    ...FileFields4.fields,
    description: S.String.pipe(S.annotateKey({ description: "The optional description of this folder." }), S.optional),
    syncState: S.suspend(
      (): S.ConstraintCodec<
        UpdateFolderByIdRequestBodySyncStateField,
        UpdateFolderByIdRequestBodySyncStateField.Encoded
      > => UpdateFolderByIdRequestBodySyncStateField
    ).pipe(
      S.annotateKey({
        description:
          "Specifies whether a folder should be synced to a user's device or not. This is used by Box Sync (discontinued) and is not used by Box Drive."
      }),
      S.optional
    ),
    canNonOwnersInvite: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Specifies if users who are not the owner of the folder can invite new collaborators to the folder."
      }),
      S.optional
    ),
    parent: S.suspend(
      (): S.ConstraintCodec<UpdateFolderByIdRequestBodyParentField, UpdateFolderByIdRequestBodyParentField.Encoded> =>
        UpdateFolderByIdRequestBodyParentField
    ).pipe(S.optional),
    sharedLink: S.suspend(
      (): S.ConstraintCodec<
        UpdateFolderByIdRequestBodySharedLinkField,
        UpdateFolderByIdRequestBodySharedLinkField.Encoded
      > => UpdateFolderByIdRequestBodySharedLinkField
    ).pipe(S.optional),
    folderUploadEmail: S.suspend(
      (): S.ConstraintCodec<
        UpdateFolderByIdRequestBodyFolderUploadEmailField,
        UpdateFolderByIdRequestBodyFolderUploadEmailField.Encoded
      > => UpdateFolderByIdRequestBodyFolderUploadEmailField
    ).pipe(S.NullOr, S.optional),
    ...UpdateFileByIdRequestBodyFields.fields,
    isCollaborationRestrictedToEnterprise: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Specifies if new invites to this folder are restricted to users within the enterprise. This does not affect existing collaborations."
      }),
      S.optional
    ),
    collections: S.suspend(
      (): S.ConstraintCodec<
        UpdateFolderByIdRequestBodyCollectionsField,
        UpdateFolderByIdRequestBodyCollectionsField.Encoded
      > => UpdateFolderByIdRequestBodyCollectionsField
    ).pipe(
      S.Array,
      S.NullOr,
      S.annotateKey({
        description:
          "An array of collections to make this folder a member of. Currently we only support the `favorites` collection. To get the ID for a collection, use the [List all collections][1] endpoint. Passing an empty array `[]` or `null` will remove the folder from all collections. [1]: https://developer.box.com/reference/get-collections"
      }),
      S.optional
    ),
    canNonOwnersViewCollaborators: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Restricts collaborators who are not the owner of this folder from viewing other collaborations on this folder. It also restricts non-owners from inviting new collaborators. When setting this field to `false`, it is required to also set `can_non_owners_invite_collaborators` to `false` if it has not already been set."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFolderByIdRequestBody", {
      description: "The Box API's UpdateFolderByIdRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdRequestBody {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBody}.
   *
   * @see {@link UpdateFolderByIdRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends EventSourceClassificationField.Encoded, FileFields4.Encoded, UpdateFileByIdRequestBodyFields.Encoded {
    readonly syncState?: UpdateFolderByIdRequestBodySyncStateField.Encoded | undefined
    readonly canNonOwnersInvite?: boolean | undefined
    readonly parent?: UpdateFolderByIdRequestBodyParentField.Encoded | undefined
    readonly sharedLink?: UpdateFolderByIdRequestBodySharedLinkField.Encoded | undefined
    readonly folderUploadEmail?: UpdateFolderByIdRequestBodyFolderUploadEmailField.Encoded | null | undefined
    readonly isCollaborationRestrictedToEnterprise?: boolean | undefined
    readonly collections?: ReadonlyArray<UpdateFolderByIdRequestBodyCollectionsField.Encoded> | null | undefined
    readonly canNonOwnersViewCollaborators?: boolean | undefined
  }
}

/**
 * What box-node-sdk's userCollaborations.createCollaboration operation answers.
 *
 * @see {@link UserCollaborationsCreateCollaborationSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UserCollaborationsCreateCollaborationSuccess = S.suspend(
  (): S.ConstraintCodec<Collaboration, Collaboration.Encoded> => Collaboration
).pipe(
  $I.annotate("UserCollaborationsCreateCollaborationSuccess", {
    description: "What box-node-sdk's userCollaborations.createCollaboration operation answers."
  })
)

export type UserCollaborationsCreateCollaborationSuccess = typeof UserCollaborationsCreateCollaborationSuccess.Type

export declare namespace UserCollaborationsCreateCollaborationSuccess {
  /**
   * Encoded representation of {@link UserCollaborationsCreateCollaborationSuccess}.
   *
   * @see {@link UserCollaborationsCreateCollaborationSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Collaboration.Encoded
}

/**
 * What box-node-sdk's userCollaborations.getCollaborationById operation answers.
 *
 * @see {@link UserCollaborationsGetCollaborationByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UserCollaborationsGetCollaborationByIdSuccess = S.suspend(
  (): S.ConstraintCodec<Collaboration, Collaboration.Encoded> => Collaboration
).pipe(
  $I.annotate("UserCollaborationsGetCollaborationByIdSuccess", {
    description: "What box-node-sdk's userCollaborations.getCollaborationById operation answers."
  })
)

export type UserCollaborationsGetCollaborationByIdSuccess = typeof UserCollaborationsGetCollaborationByIdSuccess.Type

export declare namespace UserCollaborationsGetCollaborationByIdSuccess {
  /**
   * Encoded representation of {@link UserCollaborationsGetCollaborationByIdSuccess}.
   *
   * @see {@link UserCollaborationsGetCollaborationByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Collaboration.Encoded
}

/**
 * What box-node-sdk's userCollaborations.updateCollaborationById operation answers.
 *
 * @see {@link UserCollaborationsUpdateCollaborationByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UserCollaborationsUpdateCollaborationByIdSuccess = S.suspend(
  (): S.ConstraintCodec<Collaboration, Collaboration.Encoded> => Collaboration
).pipe(
  S.UndefinedOr,
  $I.annotate("UserCollaborationsUpdateCollaborationByIdSuccess", {
    description: "What box-node-sdk's userCollaborations.updateCollaborationById operation answers."
  })
)

export type UserCollaborationsUpdateCollaborationByIdSuccess =
  typeof UserCollaborationsUpdateCollaborationByIdSuccess.Type

export declare namespace UserCollaborationsUpdateCollaborationByIdSuccess {
  /**
   * Encoded representation of {@link UserCollaborationsUpdateCollaborationByIdSuccess}.
   *
   * @see {@link UserCollaborationsUpdateCollaborationByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Collaboration.Encoded | undefined
}

/**
 * What box-node-sdk's users.getUsers operation answers.
 *
 * @see {@link UsersGetUsersSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UsersGetUsersSuccess = S.suspend((): S.ConstraintCodec<Users, Users.Encoded> => Users).pipe(
  $I.annotate("UsersGetUsersSuccess", { description: "What box-node-sdk's users.getUsers operation answers." })
)

export type UsersGetUsersSuccess = typeof UsersGetUsersSuccess.Type

export declare namespace UsersGetUsersSuccess {
  /**
   * Encoded representation of {@link UsersGetUsersSuccess}.
   *
   * @see {@link UsersGetUsersSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Users.Encoded
}

/**
 * What a caller gives box-node-sdk's users.updateUserById operation.
 *
 * @see {@link UsersUpdateUserByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UsersUpdateUserByIdPayload extends S.Opaque<
  UsersUpdateUserByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    userId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<UpdateUserByIdOptionalsInput, UpdateUserByIdOptionalsInput.Encoded> =>
        UpdateUserByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UsersUpdateUserByIdPayload", {
      description: "What a caller gives box-node-sdk's users.updateUserById operation."
    })
  )
) {}

export declare namespace UsersUpdateUserByIdPayload {
  /**
   * Encoded representation of {@link UsersUpdateUserByIdPayload}.
   *
   * @see {@link UsersUpdateUserByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly userId: string
    readonly optionalsInput?: UpdateUserByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's Collaborations record, as box-node-sdk declares it.
 *
 * @see {@link Collaborations.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Collaborations extends S.Opaque<Collaborations, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields2.fields,
    ...CollaborationsFields3.fields
  }).pipe(
    $I.annotate("Collaborations", { description: "The Box API's Collaborations record, as box-node-sdk declares it." })
  )
) {}

export declare namespace Collaborations {
  /**
   * Encoded representation of {@link Collaborations}.
   *
   * @see {@link Collaborations} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields2.Encoded, CollaborationsFields3.Encoded {}
}

/**
 * The Box API's CollaborationsOffsetPaginated record, as box-node-sdk declares it.
 *
 * @see {@link CollaborationsOffsetPaginated.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsOffsetPaginated extends S.Opaque<
  CollaborationsOffsetPaginated,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CollaborationsOffsetPaginatedFields3.fields,
    ...CollaborationsFields3.fields
  }).pipe(
    $I.annotate("CollaborationsOffsetPaginated", {
      description: "The Box API's CollaborationsOffsetPaginated record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CollaborationsOffsetPaginated {
  /**
   * Encoded representation of {@link CollaborationsOffsetPaginated}.
   *
   * @see {@link CollaborationsOffsetPaginated} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsOffsetPaginatedFields3.Encoded, CollaborationsFields3.Encoded {}
}

/**
 * What box-node-sdk's files.copyFile operation answers.
 *
 * @see {@link FilesCopyFileSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FilesCopyFileSuccess = S.suspend((): S.ConstraintCodec<FileFull, FileFull.Encoded> => FileFull).pipe(
  $I.annotate("FilesCopyFileSuccess", { description: "What box-node-sdk's files.copyFile operation answers." })
)

export type FilesCopyFileSuccess = typeof FilesCopyFileSuccess.Type

export declare namespace FilesCopyFileSuccess {
  /**
   * Encoded representation of {@link FilesCopyFileSuccess}.
   *
   * @see {@link FilesCopyFileSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FileFull.Encoded
}

/**
 * What box-node-sdk's files.getFileById operation answers.
 *
 * @see {@link FilesGetFileByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FilesGetFileByIdSuccess = S.suspend((): S.ConstraintCodec<FileFull, FileFull.Encoded> => FileFull).pipe(
  $I.annotate("FilesGetFileByIdSuccess", { description: "What box-node-sdk's files.getFileById operation answers." })
)

export type FilesGetFileByIdSuccess = typeof FilesGetFileByIdSuccess.Type

export declare namespace FilesGetFileByIdSuccess {
  /**
   * Encoded representation of {@link FilesGetFileByIdSuccess}.
   *
   * @see {@link FilesGetFileByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FileFull.Encoded
}

/**
 * What box-node-sdk's files.updateFileById operation answers.
 *
 * @see {@link FilesUpdateFileByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FilesUpdateFileByIdSuccess = S.suspend((): S.ConstraintCodec<FileFull, FileFull.Encoded> => FileFull).pipe(
  $I.annotate("FilesUpdateFileByIdSuccess", {
    description: "What box-node-sdk's files.updateFileById operation answers."
  })
)

export type FilesUpdateFileByIdSuccess = typeof FilesUpdateFileByIdSuccess.Type

export declare namespace FilesUpdateFileByIdSuccess {
  /**
   * Encoded representation of {@link FilesUpdateFileByIdSuccess}.
   *
   * @see {@link FilesUpdateFileByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FileFull.Encoded
}

/**
 * The Box API's SignRequests record, as box-node-sdk declares it.
 *
 * @see {@link SignRequests.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequests extends S.Opaque<SignRequests, { readonly brand: unique symbol }>()(
  S.Struct({
    ...RetentionPoliciesFields.fields,
    entries: S.suspend((): S.ConstraintCodec<SignRequest, SignRequest.Encoded> => SignRequest).pipe(
      S.Array,
      S.annotateKey({ description: "A list of Box Sign requests." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequests", { description: "The Box API's SignRequests record, as box-node-sdk declares it." })
  )
) {}

export declare namespace SignRequests {
  /**
   * Encoded representation of {@link SignRequests}.
   *
   * @see {@link SignRequests} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends RetentionPoliciesFields.Encoded {
    readonly entries?: ReadonlyArray<SignRequest.Encoded> | undefined
  }
}

/**
 * What box-node-sdk's signRequests.cancelSignRequest operation answers.
 *
 * @see {@link SignRequestsCancelSignRequestSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestsCancelSignRequestSuccess = S.suspend(
  (): S.ConstraintCodec<SignRequest, SignRequest.Encoded> => SignRequest
).pipe(
  $I.annotate("SignRequestsCancelSignRequestSuccess", {
    description: "What box-node-sdk's signRequests.cancelSignRequest operation answers."
  })
)

export type SignRequestsCancelSignRequestSuccess = typeof SignRequestsCancelSignRequestSuccess.Type

export declare namespace SignRequestsCancelSignRequestSuccess {
  /**
   * Encoded representation of {@link SignRequestsCancelSignRequestSuccess}.
   *
   * @see {@link SignRequestsCancelSignRequestSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignRequest.Encoded
}

/**
 * What box-node-sdk's signRequests.createSignRequest operation answers.
 *
 * @see {@link SignRequestsCreateSignRequestSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestsCreateSignRequestSuccess = S.suspend(
  (): S.ConstraintCodec<SignRequest, SignRequest.Encoded> => SignRequest
).pipe(
  $I.annotate("SignRequestsCreateSignRequestSuccess", {
    description: "What box-node-sdk's signRequests.createSignRequest operation answers."
  })
)

export type SignRequestsCreateSignRequestSuccess = typeof SignRequestsCreateSignRequestSuccess.Type

export declare namespace SignRequestsCreateSignRequestSuccess {
  /**
   * Encoded representation of {@link SignRequestsCreateSignRequestSuccess}.
   *
   * @see {@link SignRequestsCreateSignRequestSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignRequest.Encoded
}

/**
 * What box-node-sdk's signRequests.getSignRequestById operation answers.
 *
 * @see {@link SignRequestsGetSignRequestByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestsGetSignRequestByIdSuccess = S.suspend(
  (): S.ConstraintCodec<SignRequest, SignRequest.Encoded> => SignRequest
).pipe(
  $I.annotate("SignRequestsGetSignRequestByIdSuccess", {
    description: "What box-node-sdk's signRequests.getSignRequestById operation answers."
  })
)

export type SignRequestsGetSignRequestByIdSuccess = typeof SignRequestsGetSignRequestByIdSuccess.Type

export declare namespace SignRequestsGetSignRequestByIdSuccess {
  /**
   * Encoded representation of {@link SignRequestsGetSignRequestByIdSuccess}.
   *
   * @see {@link SignRequestsGetSignRequestByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignRequest.Encoded
}

/**
 * The Box API's SignTemplates record, as box-node-sdk declares it.
 *
 * @see {@link SignTemplates.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplates extends S.Opaque<SignTemplates, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CollaborationsFields2.fields,
    entries: S.suspend((): S.ConstraintCodec<SignTemplate, SignTemplate.Encoded> => SignTemplate).pipe(
      S.Array,
      S.annotateKey({ description: "A list of templates." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignTemplates", { description: "The Box API's SignTemplates record, as box-node-sdk declares it." })
  )
) {}

export declare namespace SignTemplates {
  /**
   * Encoded representation of {@link SignTemplates}.
   *
   * @see {@link SignTemplates} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields2.Encoded {
    readonly entries?: ReadonlyArray<SignTemplate.Encoded> | undefined
  }
}

/**
 * What box-node-sdk's signTemplates.getSignTemplateById operation answers.
 *
 * @see {@link SignTemplatesGetSignTemplateByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignTemplatesGetSignTemplateByIdSuccess = S.suspend(
  (): S.ConstraintCodec<SignTemplate, SignTemplate.Encoded> => SignTemplate
).pipe(
  $I.annotate("SignTemplatesGetSignTemplateByIdSuccess", {
    description: "What box-node-sdk's signTemplates.getSignTemplateById operation answers."
  })
)

export type SignTemplatesGetSignTemplateByIdSuccess = typeof SignTemplatesGetSignTemplateByIdSuccess.Type

export declare namespace SignTemplatesGetSignTemplateByIdSuccess {
  /**
   * Encoded representation of {@link SignTemplatesGetSignTemplateByIdSuccess}.
   *
   * @see {@link SignTemplatesGetSignTemplateByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignTemplate.Encoded
}

/**
 * The Box API's UpdateFileByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdOptionalsInput extends S.Opaque<
  UpdateFileByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<UpdateFileByIdRequestBody, UpdateFileByIdRequestBody.Encoded> => UpdateFileByIdRequestBody
    ).pipe(S.optional),
    queryParams: S.suspend(
      (): S.ConstraintCodec<UpdateFileByIdQueryParams, UpdateFileByIdQueryParams.Encoded> => UpdateFileByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<UpdateFileByIdHeaders, UpdateFileByIdHeaders.Encoded> => UpdateFileByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UpdateFileByIdOptionalsInput", {
      description: "The Box API's UpdateFileByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdOptionalsInput {
  /**
   * Encoded representation of {@link UpdateFileByIdOptionalsInput}.
   *
   * @see {@link UpdateFileByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody?: UpdateFileByIdRequestBody.Encoded | undefined
    readonly queryParams?: UpdateFileByIdQueryParams.Encoded | undefined
    readonly headers?: UpdateFileByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's UpdateFolderByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdOptionalsInput extends S.Opaque<
  UpdateFolderByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<UpdateFolderByIdRequestBody, UpdateFolderByIdRequestBody.Encoded> =>
        UpdateFolderByIdRequestBody
    ).pipe(S.optional),
    queryParams: S.suspend(
      (): S.ConstraintCodec<UpdateFolderByIdQueryParams, UpdateFolderByIdQueryParams.Encoded> =>
        UpdateFolderByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<UpdateFolderByIdHeaders, UpdateFolderByIdHeaders.Encoded> => UpdateFolderByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("UpdateFolderByIdOptionalsInput", {
      description: "The Box API's UpdateFolderByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdOptionalsInput {
  /**
   * Encoded representation of {@link UpdateFolderByIdOptionalsInput}.
   *
   * @see {@link UpdateFolderByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody?: UpdateFolderByIdRequestBody.Encoded | undefined
    readonly queryParams?: UpdateFolderByIdQueryParams.Encoded | undefined
    readonly headers?: UpdateFolderByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What box-node-sdk's chunkedUploads.createFileUploadSessionCommitByUrl operation answers.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess = S.suspend(
  (): S.ConstraintCodec<Files, Files.Encoded> => Files
).pipe(
  S.UndefinedOr,
  $I.annotate("ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess", {
    description: "What box-node-sdk's chunkedUploads.createFileUploadSessionCommitByUrl operation answers."
  })
)

export type ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess =
  typeof ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess.Type

export declare namespace ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionCommitByUrlSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Files.Encoded | undefined
}

/**
 * What box-node-sdk's chunkedUploads.createFileUploadSessionCommit operation answers.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionCommitSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsCreateFileUploadSessionCommitSuccess = S.suspend(
  (): S.ConstraintCodec<Files, Files.Encoded> => Files
).pipe(
  S.UndefinedOr,
  $I.annotate("ChunkedUploadsCreateFileUploadSessionCommitSuccess", {
    description: "What box-node-sdk's chunkedUploads.createFileUploadSessionCommit operation answers."
  })
)

export type ChunkedUploadsCreateFileUploadSessionCommitSuccess =
  typeof ChunkedUploadsCreateFileUploadSessionCommitSuccess.Type

export declare namespace ChunkedUploadsCreateFileUploadSessionCommitSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionCommitSuccess}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionCommitSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Files.Encoded | undefined
}

/**
 * What a caller gives box-node-sdk's files.updateFileById operation.
 *
 * @see {@link FilesUpdateFileByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FilesUpdateFileByIdPayload extends S.Opaque<
  FilesUpdateFileByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileId: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<UpdateFileByIdOptionalsInput, UpdateFileByIdOptionalsInput.Encoded> =>
        UpdateFileByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FilesUpdateFileByIdPayload", {
      description: "What a caller gives box-node-sdk's files.updateFileById operation."
    })
  )
) {}

export declare namespace FilesUpdateFileByIdPayload {
  /**
   * Encoded representation of {@link FilesUpdateFileByIdPayload}.
   *
   * @see {@link FilesUpdateFileByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly optionalsInput?: UpdateFileByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What a caller gives box-node-sdk's folders.updateFolderById operation.
 *
 * @see {@link FoldersUpdateFolderByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FoldersUpdateFolderByIdPayload extends S.Opaque<
  FoldersUpdateFolderByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<UpdateFolderByIdOptionalsInput, UpdateFolderByIdOptionalsInput.Encoded> =>
        UpdateFolderByIdOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("FoldersUpdateFolderByIdPayload", {
      description: "What a caller gives box-node-sdk's folders.updateFolderById operation."
    })
  )
) {}

export declare namespace FoldersUpdateFolderByIdPayload {
  /**
   * Encoded representation of {@link FoldersUpdateFolderByIdPayload}.
   *
   * @see {@link FoldersUpdateFolderByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionRequestBodyFields.Encoded {
    readonly optionalsInput?: UpdateFolderByIdOptionalsInput.Encoded | undefined
  }
}

/**
 * What box-node-sdk's listCollaborations.getCollaborations operation answers.
 *
 * @see {@link ListCollaborationsGetCollaborationsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ListCollaborationsGetCollaborationsSuccess = S.suspend(
  (): S.ConstraintCodec<CollaborationsOffsetPaginated, CollaborationsOffsetPaginated.Encoded> =>
    CollaborationsOffsetPaginated
).pipe(
  $I.annotate("ListCollaborationsGetCollaborationsSuccess", {
    description: "What box-node-sdk's listCollaborations.getCollaborations operation answers."
  })
)

export type ListCollaborationsGetCollaborationsSuccess = typeof ListCollaborationsGetCollaborationsSuccess.Type

export declare namespace ListCollaborationsGetCollaborationsSuccess {
  /**
   * Encoded representation of {@link ListCollaborationsGetCollaborationsSuccess}.
   *
   * @see {@link ListCollaborationsGetCollaborationsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = CollaborationsOffsetPaginated.Encoded
}

/**
 * What box-node-sdk's listCollaborations.getFileCollaborations operation answers.
 *
 * @see {@link ListCollaborationsGetFileCollaborationsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ListCollaborationsGetFileCollaborationsSuccess = S.suspend(
  (): S.ConstraintCodec<Collaborations, Collaborations.Encoded> => Collaborations
).pipe(
  $I.annotate("ListCollaborationsGetFileCollaborationsSuccess", {
    description: "What box-node-sdk's listCollaborations.getFileCollaborations operation answers."
  })
)

export type ListCollaborationsGetFileCollaborationsSuccess = typeof ListCollaborationsGetFileCollaborationsSuccess.Type

export declare namespace ListCollaborationsGetFileCollaborationsSuccess {
  /**
   * Encoded representation of {@link ListCollaborationsGetFileCollaborationsSuccess}.
   *
   * @see {@link ListCollaborationsGetFileCollaborationsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Collaborations.Encoded
}

/**
 * What box-node-sdk's listCollaborations.getFolderCollaborations operation answers.
 *
 * @see {@link ListCollaborationsGetFolderCollaborationsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ListCollaborationsGetFolderCollaborationsSuccess = S.suspend(
  (): S.ConstraintCodec<Collaborations, Collaborations.Encoded> => Collaborations
).pipe(
  $I.annotate("ListCollaborationsGetFolderCollaborationsSuccess", {
    description: "What box-node-sdk's listCollaborations.getFolderCollaborations operation answers."
  })
)

export type ListCollaborationsGetFolderCollaborationsSuccess =
  typeof ListCollaborationsGetFolderCollaborationsSuccess.Type

export declare namespace ListCollaborationsGetFolderCollaborationsSuccess {
  /**
   * Encoded representation of {@link ListCollaborationsGetFolderCollaborationsSuccess}.
   *
   * @see {@link ListCollaborationsGetFolderCollaborationsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Collaborations.Encoded
}

/**
 * What box-node-sdk's listCollaborations.getGroupCollaborations operation answers.
 *
 * @see {@link ListCollaborationsGetGroupCollaborationsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ListCollaborationsGetGroupCollaborationsSuccess = S.suspend(
  (): S.ConstraintCodec<CollaborationsOffsetPaginated, CollaborationsOffsetPaginated.Encoded> =>
    CollaborationsOffsetPaginated
).pipe(
  $I.annotate("ListCollaborationsGetGroupCollaborationsSuccess", {
    description: "What box-node-sdk's listCollaborations.getGroupCollaborations operation answers."
  })
)

export type ListCollaborationsGetGroupCollaborationsSuccess =
  typeof ListCollaborationsGetGroupCollaborationsSuccess.Type

export declare namespace ListCollaborationsGetGroupCollaborationsSuccess {
  /**
   * Encoded representation of {@link ListCollaborationsGetGroupCollaborationsSuccess}.
   *
   * @see {@link ListCollaborationsGetGroupCollaborationsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = CollaborationsOffsetPaginated.Encoded
}

/**
 * What box-node-sdk's signRequests.getSignRequests operation answers.
 *
 * @see {@link SignRequestsGetSignRequestsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestsGetSignRequestsSuccess = S.suspend(
  (): S.ConstraintCodec<SignRequests, SignRequests.Encoded> => SignRequests
).pipe(
  $I.annotate("SignRequestsGetSignRequestsSuccess", {
    description: "What box-node-sdk's signRequests.getSignRequests operation answers."
  })
)

export type SignRequestsGetSignRequestsSuccess = typeof SignRequestsGetSignRequestsSuccess.Type

export declare namespace SignRequestsGetSignRequestsSuccess {
  /**
   * Encoded representation of {@link SignRequestsGetSignRequestsSuccess}.
   *
   * @see {@link SignRequestsGetSignRequestsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignRequests.Encoded
}

/**
 * What box-node-sdk's signTemplates.getSignTemplates operation answers.
 *
 * @see {@link SignTemplatesGetSignTemplatesSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignTemplatesGetSignTemplatesSuccess = S.suspend(
  (): S.ConstraintCodec<SignTemplates, SignTemplates.Encoded> => SignTemplates
).pipe(
  $I.annotate("SignTemplatesGetSignTemplatesSuccess", {
    description: "What box-node-sdk's signTemplates.getSignTemplates operation answers."
  })
)

export type SignTemplatesGetSignTemplatesSuccess = typeof SignTemplatesGetSignTemplatesSuccess.Type

export declare namespace SignTemplatesGetSignTemplatesSuccess {
  /**
   * Encoded representation of {@link SignTemplatesGetSignTemplatesSuccess}.
   *
   * @see {@link SignTemplatesGetSignTemplatesSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignTemplates.Encoded
}

/**
 * What box-node-sdk's folders.getFolderItems operation answers.
 *
 * @see {@link FoldersGetFolderItemsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FoldersGetFolderItemsSuccess = S.suspend((): S.ConstraintCodec<Items, Items.Encoded> => Items).pipe(
  $I.annotate("FoldersGetFolderItemsSuccess", {
    description: "What box-node-sdk's folders.getFolderItems operation answers."
  })
)

export type FoldersGetFolderItemsSuccess = typeof FoldersGetFolderItemsSuccess.Type

export declare namespace FoldersGetFolderItemsSuccess {
  /**
   * Encoded representation of {@link FoldersGetFolderItemsSuccess}.
   *
   * @see {@link FoldersGetFolderItemsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Items.Encoded
}

/**
 * The Box API's FolderFull record, as box-node-sdk declares it.
 *
 * @see {@link FolderFull.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderFull extends S.Opaque<FolderFull, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Folder.fields,
    syncState: S.suspend(
      (): S.ConstraintCodec<FolderFullSyncStateField, FolderFullSyncStateField.Encoded> => FolderFullSyncStateField
    ).pipe(S.optional),
    hasCollaborations: S.Boolean.pipe(S.optional),
    permissions: S.suspend(
      (): S.ConstraintCodec<FolderFullPermissionsField, FolderFullPermissionsField.Encoded> =>
        FolderFullPermissionsField
    ).pipe(S.optional),
    ...FileFullFields2.fields,
    canNonOwnersInvite: S.Boolean.pipe(S.optional),
    isExternallyOwned: S.Boolean.pipe(S.optional),
    metadata: S.suspend(
      (): S.ConstraintCodec<FolderFullMetadataField, FolderFullMetadataField.Encoded> => FolderFullMetadataField
    ).pipe(S.optional),
    isCollaborationRestrictedToEnterprise: S.Boolean.pipe(S.optional),
    allowedSharedLinkAccessLevels: S.suspend(
      (): S.ConstraintCodec<
        FolderFullAllowedSharedLinkAccessLevelsField,
        FolderFullAllowedSharedLinkAccessLevelsField.Encoded
      > => FolderFullAllowedSharedLinkAccessLevelsField
    ).pipe(S.Array, S.optional),
    allowedInviteeRoles: S.suspend(
      (): S.ConstraintCodec<FolderFullAllowedInviteeRolesField, FolderFullAllowedInviteeRolesField.Encoded> =>
        FolderFullAllowedInviteeRolesField
    ).pipe(S.Array, S.optional),
    watermarkInfo: S.suspend(
      (): S.ConstraintCodec<FolderFullWatermarkInfoField, FolderFullWatermarkInfoField.Encoded> =>
        FolderFullWatermarkInfoField
    ).pipe(S.optional),
    isAccessibleViaSharedLink: S.Boolean.pipe(S.optional),
    canNonOwnersViewCollaborators: S.Boolean.pipe(S.optional),
    classification: S.suspend(
      (): S.ConstraintCodec<FolderFullClassificationField, FolderFullClassificationField.Encoded> =>
        FolderFullClassificationField
    ).pipe(S.optional),
    isAssociatedWithAppItem: S.Boolean.pipe(S.optional),
    ...FileFullFields.fields
  }).pipe($I.annotate("FolderFull", { description: "The Box API's FolderFull record, as box-node-sdk declares it." }))
) {}

export declare namespace FolderFull {
  /**
   * Encoded representation of {@link FolderFull}.
   *
   * @see {@link FolderFull} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends Folder.Encoded, FileFullFields2.Encoded, FileFullFields.Encoded {
    readonly syncState?: FolderFullSyncStateField.Encoded | undefined
    readonly hasCollaborations?: boolean | undefined
    readonly permissions?: FolderFullPermissionsField.Encoded | undefined
    readonly canNonOwnersInvite?: boolean | undefined
    readonly isExternallyOwned?: boolean | undefined
    readonly metadata?: FolderFullMetadataField.Encoded | undefined
    readonly isCollaborationRestrictedToEnterprise?: boolean | undefined
    readonly allowedSharedLinkAccessLevels?:
      | ReadonlyArray<FolderFullAllowedSharedLinkAccessLevelsField.Encoded>
      | undefined
    readonly allowedInviteeRoles?: ReadonlyArray<FolderFullAllowedInviteeRolesField.Encoded> | undefined
    readonly watermarkInfo?: FolderFullWatermarkInfoField.Encoded | undefined
    readonly isAccessibleViaSharedLink?: boolean | undefined
    readonly canNonOwnersViewCollaborators?: boolean | undefined
    readonly classification?: FolderFullClassificationField.Encoded | undefined
    readonly isAssociatedWithAppItem?: boolean | undefined
  }
}

/**
 * What box-node-sdk's folders.copyFolder operation answers.
 *
 * @see {@link FoldersCopyFolderSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FoldersCopyFolderSuccess = S.suspend(
  (): S.ConstraintCodec<FolderFull, FolderFull.Encoded> => FolderFull
).pipe(
  $I.annotate("FoldersCopyFolderSuccess", { description: "What box-node-sdk's folders.copyFolder operation answers." })
)

export type FoldersCopyFolderSuccess = typeof FoldersCopyFolderSuccess.Type

export declare namespace FoldersCopyFolderSuccess {
  /**
   * Encoded representation of {@link FoldersCopyFolderSuccess}.
   *
   * @see {@link FoldersCopyFolderSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FolderFull.Encoded
}

/**
 * What box-node-sdk's folders.createFolder operation answers.
 *
 * @see {@link FoldersCreateFolderSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FoldersCreateFolderSuccess = S.suspend(
  (): S.ConstraintCodec<FolderFull, FolderFull.Encoded> => FolderFull
).pipe(
  $I.annotate("FoldersCreateFolderSuccess", {
    description: "What box-node-sdk's folders.createFolder operation answers."
  })
)

export type FoldersCreateFolderSuccess = typeof FoldersCreateFolderSuccess.Type

export declare namespace FoldersCreateFolderSuccess {
  /**
   * Encoded representation of {@link FoldersCreateFolderSuccess}.
   *
   * @see {@link FoldersCreateFolderSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FolderFull.Encoded
}

/**
 * What box-node-sdk's folders.getFolderById operation answers.
 *
 * @see {@link FoldersGetFolderByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FoldersGetFolderByIdSuccess = S.suspend(
  (): S.ConstraintCodec<FolderFull, FolderFull.Encoded> => FolderFull
).pipe(
  $I.annotate("FoldersGetFolderByIdSuccess", {
    description: "What box-node-sdk's folders.getFolderById operation answers."
  })
)

export type FoldersGetFolderByIdSuccess = typeof FoldersGetFolderByIdSuccess.Type

export declare namespace FoldersGetFolderByIdSuccess {
  /**
   * Encoded representation of {@link FoldersGetFolderByIdSuccess}.
   *
   * @see {@link FoldersGetFolderByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FolderFull.Encoded
}

/**
 * What box-node-sdk's folders.updateFolderById operation answers.
 *
 * @see {@link FoldersUpdateFolderByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FoldersUpdateFolderByIdSuccess = S.suspend(
  (): S.ConstraintCodec<FolderFull, FolderFull.Encoded> => FolderFull
).pipe(
  $I.annotate("FoldersUpdateFolderByIdSuccess", {
    description: "What box-node-sdk's folders.updateFolderById operation answers."
  })
)

export type FoldersUpdateFolderByIdSuccess = typeof FoldersUpdateFolderByIdSuccess.Type

export declare namespace FoldersUpdateFolderByIdSuccess {
  /**
   * Encoded representation of {@link FoldersUpdateFolderByIdSuccess}.
   *
   * @see {@link FoldersUpdateFolderByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FolderFull.Encoded
}

/**
 * The Box API's Events record, as box-node-sdk declares it.
 *
 * @see {@link Events.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Events extends S.Opaque<Events, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventsFields.fields,
    chunkSize: S.Finite.pipe(
      S.annotateKey({ description: "The number of events returned in this response." }),
      S.optional
    ),
    nextStreamPosition: S.suspend(
      (): S.ConstraintCodec<EventsNextStreamPositionField, EventsNextStreamPositionField.Encoded> =>
        EventsNextStreamPositionField
    ).pipe(
      S.annotateKey({ description: "The stream position of the start of the next page (chunk) of events." }),
      S.optional
    ),
    entries: S.suspend((): S.ConstraintCodec<Event, Event.Encoded> => Event).pipe(
      S.Array,
      S.annotateKey({ description: "A list of events." }),
      S.optional
    )
  }).pipe($I.annotate("Events", { description: "The Box API's Events record, as box-node-sdk declares it." }))
) {}

export declare namespace Events {
  /**
   * Encoded representation of {@link Events}.
   *
   * @see {@link Events} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventsFields.Encoded {
    readonly nextStreamPosition?: EventsNextStreamPositionField.Encoded | undefined
    readonly entries?: ReadonlyArray<Event.Encoded> | undefined
  }
}

/**
 * What box-node-sdk's events.getEvents operation answers.
 *
 * @see {@link EventsGetEventsSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const EventsGetEventsSuccess = S.suspend((): S.ConstraintCodec<Events, Events.Encoded> => Events).pipe(
  $I.annotate("EventsGetEventsSuccess", { description: "What box-node-sdk's events.getEvents operation answers." })
)

export type EventsGetEventsSuccess = typeof EventsGetEventsSuccess.Type

export declare namespace EventsGetEventsSuccess {
  /**
   * Encoded representation of {@link EventsGetEventsSuccess}.
   *
   * @see {@link EventsGetEventsSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Events.Encoded
}
