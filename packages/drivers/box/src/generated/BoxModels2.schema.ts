/**
 * Part 2 of the Box API's generated models: records as box-node-sdk declares them, and the payload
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

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import {
  AppItemTypeField,
  BoxSdkDate,
  BoxSdkDateTime,
  CancelSignRequestHeaders,
  CollaborationFields3,
  CollaborationRoleFieldValues,
  CollaborationsFields,
  CollaborationsOffsetPaginatedFields,
  CollaborationsOffsetPaginatedFields4,
  CollaborationsOffsetPaginatedFields5,
  CopyFileQueryParams,
  CopyFileRequestBodyFields,
  CopyFileRequestBodyParentField,
  CreateCollaborationQueryParamsFields,
  CreateCollaborationRequestBodyAccessibleByFieldFields,
  CreateCollaborationRequestBodyAccessibleByTypeField,
  CreateCollaborationRequestBodyFields2,
  CreateCollaborationRequestBodyItemTypeField,
  CreateCollaborationRequestBodyRoleField,
  CreateFileUploadSessionCommitByUrlHeadersInputFields,
  CreateFileUploadSessionCommitByUrlHeadersInputFields2,
  CreateFileUploadSessionCommitByUrlHeadersInputFields3,
  CreateFileUploadSessionCommitByUrlOptionalsInput,
  CreateFileUploadSessionForExistingFileRequestBodyFields,
  CreateFileUploadSessionRequestBodyFields,
  CreateFolderRequestBodyFolderUploadEmailAccessField,
  CreateUserRequestBodyFields2,
  CreateUserRequestBodyFields5,
  CreateWebhookRequestBodyTargetTypeField,
  DownloadFileHeaders,
  DownloadFileHeadersFields,
  DownloadFileQueryParams,
  EventFields3,
  EventSourceClassificationField,
  FileFields5,
  FileFullClassificationField,
  FileFullFields2,
  FileFullPermissionsFieldFields,
  FileFullPermissionsFieldFields2,
  FileFullPermissionsFieldFields4,
  FileFullRepresentationsEntriesInfoField,
  FileFullWatermarkInfoField,
  GetCollaborationsQueryParamsStatusField,
  GetEnterpriseMetadataTemplatesQueryParamsFields,
  GetEventStreamQueryParamsFields,
  GetEventStreamQueryParamsFields2,
  GetEventsQueryParamsEventTypeFieldValues,
  GetEventsQueryParamsStreamTypeField,
  GetFileThumbnailByIdQueryParams,
  GetFolderByIdQueryParamsDirectionField,
  GetFolderByIdQueryParamsSortField,
  GetFolderMetadataQueryParams,
  GetRetentionPoliciesQueryParamsPolicyTypeField,
  GetRetentionPolicyAssignmentsQueryParamsTypeField,
  ItemsOrderFieldFields,
  MetadataBaseFields,
  MetadataCascadePolicyOwnerEnterpriseTypeField,
  MetadataCascadePolicyParentTypeField,
  MetadataFull,
  MetadataTemplateFieldsFieldFields,
  PreflightFileUploadCheckRequestBodyParentField,
  RetentionPoliciesFields2,
  RetentionPolicyAssignmentAssignedToFieldFields,
  RetentionPolicyAssignmentAssignedToTypeField,
  RetentionPolicyMaxExtensionLengthResponseEnum,
  SharedLinkOtpAllowlistEntryFields,
  SharedLinkOtpAllowlistEntryWritableTypeField,
  SharedLinkOtpWritableNoneModeField,
  SharedLinkOtpWritableOpenModeField,
  SignRequestCancelRequest,
  SignRequestCreateSignerFields5,
  SignRequestSignerAttachmentFields,
  SignRequestSignerInputContentTypeFieldValues,
  SignRequestSignerInputCustomValidationValidationTypeField,
  UpdateWebhookByIdRequestBodyFields,
  UploadPart,
  UploadPartPlanFields
} from "./BoxModels.schema.ts"

/**
 * The Box API's SignRequestSignerInputDateAsiaValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputDateAsiaValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputDateAsiaValidationValidationTypeField = S.Union([
  S.Literal("date_asia"),
  S.String
]).pipe(
  $I.annotate("SignRequestSignerInputDateAsiaValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputDateAsiaValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputDateAsiaValidationValidationTypeField =
  typeof SignRequestSignerInputDateAsiaValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputDateAsiaValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateAsiaValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputDateAsiaValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "date_asia" | string
}

/**
 * The Box API's SignRequestSignerInputDateEuValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputDateEuValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputDateEuValidationValidationTypeField = S.Union([S.Literal("date_eu"), S.String]).pipe(
  $I.annotate("SignRequestSignerInputDateEuValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputDateEuValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputDateEuValidationValidationTypeField =
  typeof SignRequestSignerInputDateEuValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputDateEuValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateEuValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputDateEuValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "date_eu" | string
}

/**
 * The Box API's SignRequestSignerInputDateIsoValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputDateIsoValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputDateIsoValidationValidationTypeField = S.Union([
  S.Literal("date_iso"),
  S.String
]).pipe(
  $I.annotate("SignRequestSignerInputDateIsoValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputDateIsoValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputDateIsoValidationValidationTypeField =
  typeof SignRequestSignerInputDateIsoValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputDateIsoValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateIsoValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputDateIsoValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "date_iso" | string
}

/**
 * The Box API's SignRequestSignerInputDateUsValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputDateUsValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputDateUsValidationValidationTypeField = S.Union([S.Literal("date_us"), S.String]).pipe(
  $I.annotate("SignRequestSignerInputDateUsValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputDateUsValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputDateUsValidationValidationTypeField =
  typeof SignRequestSignerInputDateUsValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputDateUsValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateUsValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputDateUsValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "date_us" | string
}

/**
 * The Box API's SignRequestSignerInputEmailValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputEmailValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputEmailValidationValidationTypeField = S.Union([S.Literal("email"), S.String]).pipe(
  $I.annotate("SignRequestSignerInputEmailValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputEmailValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputEmailValidationValidationTypeField =
  typeof SignRequestSignerInputEmailValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputEmailValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputEmailValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputEmailValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "email" | string
}

/**
 * The fields SignRequestSignerInput writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignRequestSignerInputFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputFields2 extends S.Opaque<
  SignRequestSignerInputFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    pageIndex: S.Finite.pipe(S.annotateKey({ description: "Index of page that the input is on." }))
  }).pipe(
    $I.annotate("SignRequestSignerInputFields2", {
      description:
        "The fields SignRequestSignerInput writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignRequestSignerInputFields2 {
  /**
   * Encoded representation of {@link SignRequestSignerInputFields2}.
   *
   * @see {@link SignRequestSignerInputFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pageIndex: number
  }
}

/**
 * The Box API's SignRequestSignerInputNumberWithCommaValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputNumberWithCommaValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputNumberWithCommaValidationValidationTypeField = S.Union([
  S.Literal("number_with_comma"),
  S.String
]).pipe(
  $I.annotate("SignRequestSignerInputNumberWithCommaValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputNumberWithCommaValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputNumberWithCommaValidationValidationTypeField =
  typeof SignRequestSignerInputNumberWithCommaValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputNumberWithCommaValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputNumberWithCommaValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputNumberWithCommaValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "number_with_comma" | string
}

/**
 * The Box API's SignRequestSignerInputNumberWithPeriodValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputNumberWithPeriodValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputNumberWithPeriodValidationValidationTypeField = S.Union([
  S.Literal("number_with_period"),
  S.String
]).pipe(
  $I.annotate("SignRequestSignerInputNumberWithPeriodValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputNumberWithPeriodValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputNumberWithPeriodValidationValidationTypeField =
  typeof SignRequestSignerInputNumberWithPeriodValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputNumberWithPeriodValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputNumberWithPeriodValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputNumberWithPeriodValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "number_with_period" | string
}

/**
 * The Box API's SignRequestSignerInputSsnValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputSsnValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputSsnValidationValidationTypeField = S.Union([S.Literal("ssn"), S.String]).pipe(
  $I.annotate("SignRequestSignerInputSsnValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputSsnValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputSsnValidationValidationTypeField =
  typeof SignRequestSignerInputSsnValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputSsnValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputSsnValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputSsnValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ssn" | string
}

/**
 * The Box API's SignRequestSignerInputTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputTypeField = LiteralKit([
  "signature",
  "date",
  "text",
  "checkbox",
  "radio",
  "dropdown"
]).pipe(
  $I.annotate("SignRequestSignerInputTypeField", {
    description: "The Box API's SignRequestSignerInputTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputTypeField = typeof SignRequestSignerInputTypeField.Type

export declare namespace SignRequestSignerInputTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputTypeField}.
   *
   * @see {@link SignRequestSignerInputTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof SignRequestSignerInputTypeField.literals)[number]
}

/**
 * The Box API's SignRequestSignerInputZip4ValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputZip4ValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputZip4ValidationValidationTypeField = S.Union([S.Literal("zip_4"), S.String]).pipe(
  $I.annotate("SignRequestSignerInputZip4ValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputZip4ValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputZip4ValidationValidationTypeField =
  typeof SignRequestSignerInputZip4ValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputZip4ValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputZip4ValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputZip4ValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "zip_4" | string
}

/**
 * The Box API's SignRequestSignerInputZipValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputZipValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputZipValidationValidationTypeField = S.Union([S.Literal("zip"), S.String]).pipe(
  $I.annotate("SignRequestSignerInputZipValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputZipValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputZipValidationValidationTypeField =
  typeof SignRequestSignerInputZipValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputZipValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputZipValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputZipValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "zip" | string
}

/**
 * The Box API's SignRequestSignerInputZipjpValidationValidationTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputZipjpValidationValidationTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerInputZipjpValidationValidationTypeField = S.Union([S.Literal("zip_jp"), S.String]).pipe(
  $I.annotate("SignRequestSignerInputZipjpValidationValidationTypeField", {
    description:
      "The Box API's SignRequestSignerInputZipjpValidationValidationTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputZipjpValidationValidationTypeField =
  typeof SignRequestSignerInputZipjpValidationValidationTypeField.Type

export declare namespace SignRequestSignerInputZipjpValidationValidationTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputZipjpValidationValidationTypeField}.
   *
   * @see {@link SignRequestSignerInputZipjpValidationValidationTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "zip_jp" | string
}

/**
 * The Box API's SignRequestSignerSignerDecisionTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerSignerDecisionTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerSignerDecisionTypeField = LiteralKit(["signed", "declined"]).pipe(
  $I.annotate("SignRequestSignerSignerDecisionTypeField", {
    description: "The Box API's SignRequestSignerSignerDecisionTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerSignerDecisionTypeField = typeof SignRequestSignerSignerDecisionTypeField.Type

export declare namespace SignRequestSignerSignerDecisionTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerSignerDecisionTypeField}.
   *
   * @see {@link SignRequestSignerSignerDecisionTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof SignRequestSignerSignerDecisionTypeField.literals)[number]
}

/**
 * The Box API's SignRequestSignerVerificationMethodCacPivTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerVerificationMethodCacPivTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerVerificationMethodCacPivTypeField = S.Literal("cac_piv").pipe(
  $I.annotate("SignRequestSignerVerificationMethodCacPivTypeField", {
    description:
      "The Box API's SignRequestSignerVerificationMethodCacPivTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerVerificationMethodCacPivTypeField =
  typeof SignRequestSignerVerificationMethodCacPivTypeField.Type

export declare namespace SignRequestSignerVerificationMethodCacPivTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerVerificationMethodCacPivTypeField}.
   *
   * @see {@link SignRequestSignerVerificationMethodCacPivTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "cac_piv"
}

/**
 * The Box API's SignRequestSignerVerificationMethodLoginTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerVerificationMethodLoginTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerVerificationMethodLoginTypeField = S.Literal("login").pipe(
  $I.annotate("SignRequestSignerVerificationMethodLoginTypeField", {
    description:
      "The Box API's SignRequestSignerVerificationMethodLoginTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerVerificationMethodLoginTypeField =
  typeof SignRequestSignerVerificationMethodLoginTypeField.Type

export declare namespace SignRequestSignerVerificationMethodLoginTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerVerificationMethodLoginTypeField}.
   *
   * @see {@link SignRequestSignerVerificationMethodLoginTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "login"
}

/**
 * The Box API's SignRequestSignerVerificationMethodPhoneSmsTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerVerificationMethodPhoneSmsTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestSignerVerificationMethodPhoneSmsTypeField = S.Literal("phone").pipe(
  $I.annotate("SignRequestSignerVerificationMethodPhoneSmsTypeField", {
    description:
      "The Box API's SignRequestSignerVerificationMethodPhoneSmsTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerVerificationMethodPhoneSmsTypeField =
  typeof SignRequestSignerVerificationMethodPhoneSmsTypeField.Type

export declare namespace SignRequestSignerVerificationMethodPhoneSmsTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerVerificationMethodPhoneSmsTypeField}.
   *
   * @see {@link SignRequestSignerVerificationMethodPhoneSmsTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "phone"
}

/**
 * The values a literal list of box-node-sdk's SignRequestStatusField takes, declared once.
 *
 * @see {@link SignRequestStatusFieldValues.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestStatusFieldValues = LiteralKit([
  "converting",
  "created",
  "sent",
  "viewed",
  "signed",
  "cancelled",
  "declined",
  "error",
  "error_converting",
  "error_sending",
  "expired",
  "finalizing",
  "error_finalizing"
]).pipe(
  $I.annotate("SignRequestStatusFieldValues", {
    description: "The values a literal list of box-node-sdk's SignRequestStatusField takes, declared once."
  })
)

export type SignRequestStatusFieldValues = typeof SignRequestStatusFieldValues.Type

export declare namespace SignRequestStatusFieldValues {
  /**
   * Encoded representation of {@link SignRequestStatusFieldValues}.
   *
   * @see {@link SignRequestStatusFieldValues} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof SignRequestStatusFieldValues.literals)[number]
}

/**
 * The Box API's SignRequestTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignRequestTypeField = S.Literal("sign-request").pipe(
  $I.annotate("SignRequestTypeField", {
    description: "The Box API's SignRequestTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestTypeField = typeof SignRequestTypeField.Type

export declare namespace SignRequestTypeField {
  /**
   * Encoded representation of {@link SignRequestTypeField}.
   *
   * @see {@link SignRequestTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "sign-request"
}

/**
 * What box-node-sdk's signRequests.resendSignRequest operation answers.
 *
 * @see {@link SignRequestsResendSignRequestSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestsResendSignRequestSuccess = S.Undefined.pipe(
  $I.annotate("SignRequestsResendSignRequestSuccess", {
    description: "What box-node-sdk's signRequests.resendSignRequest operation answers."
  })
)

export type SignRequestsResendSignRequestSuccess = typeof SignRequestsResendSignRequestSuccess.Type

export declare namespace SignRequestsResendSignRequestSuccess {
  /**
   * Encoded representation of {@link SignRequestsResendSignRequestSuccess}.
   *
   * @see {@link SignRequestsResendSignRequestSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * The Box API's SignTemplateAdditionalInfoNonEditableField values, as box-node-sdk declares them.
 *
 * @see {@link SignTemplateAdditionalInfoNonEditableField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignTemplateAdditionalInfoNonEditableField = S.Union([
  LiteralKit(["email_subject", "email_message", "name", "days_valid", "signers", "source_files"]),
  S.String
]).pipe(
  $I.annotate("SignTemplateAdditionalInfoNonEditableField", {
    description: "The Box API's SignTemplateAdditionalInfoNonEditableField values, as box-node-sdk declares them."
  })
)

export type SignTemplateAdditionalInfoNonEditableField = typeof SignTemplateAdditionalInfoNonEditableField.Type

export declare namespace SignTemplateAdditionalInfoNonEditableField {
  /**
   * Encoded representation of {@link SignTemplateAdditionalInfoNonEditableField}.
   *
   * @see {@link SignTemplateAdditionalInfoNonEditableField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "email_subject" | "email_message" | "name" | "days_valid" | "signers" | "source_files" | string
}

/**
 * The Box API's SignTemplateAdditionalInfoRequiredSignersField values, as box-node-sdk declares them.
 *
 * @see {@link SignTemplateAdditionalInfoRequiredSignersField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignTemplateAdditionalInfoRequiredSignersField = S.Union([S.Literal("email"), S.String]).pipe(
  $I.annotate("SignTemplateAdditionalInfoRequiredSignersField", {
    description: "The Box API's SignTemplateAdditionalInfoRequiredSignersField values, as box-node-sdk declares them."
  })
)

export type SignTemplateAdditionalInfoRequiredSignersField = typeof SignTemplateAdditionalInfoRequiredSignersField.Type

export declare namespace SignTemplateAdditionalInfoRequiredSignersField {
  /**
   * Encoded representation of {@link SignTemplateAdditionalInfoRequiredSignersField}.
   *
   * @see {@link SignTemplateAdditionalInfoRequiredSignersField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "email" | string
}

/**
 * The Box API's SignTemplateCustomBrandingField record, as box-node-sdk declares it.
 *
 * @see {@link SignTemplateCustomBrandingField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplateCustomBrandingField extends S.Opaque<
  SignTemplateCustomBrandingField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    companyName: S.String.pipe(S.NullOr, S.annotateKey({ description: "Name of the company." }), S.optional),
    logoUri: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "Custom branding logo URI in the form of a base64 image." }),
      S.optional
    ),
    brandingColor: S.String.pipe(S.NullOr, S.annotateKey({ description: "Custom branding color in hex." }), S.optional),
    emailFooterText: S.String.pipe(S.NullOr, S.annotateKey({ description: "Content of the email footer." }), S.optional)
  }).pipe(
    $I.annotate("SignTemplateCustomBrandingField", {
      description: "The Box API's SignTemplateCustomBrandingField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignTemplateCustomBrandingField {
  /**
   * Encoded representation of {@link SignTemplateCustomBrandingField}.
   *
   * @see {@link SignTemplateCustomBrandingField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly companyName?: string | null | undefined
    readonly logoUri?: string | null | undefined
    readonly brandingColor?: string | null | undefined
    readonly emailFooterText?: string | null | undefined
  }
}

/**
 * The fields SignTemplate writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignTemplateFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplateFields extends S.Opaque<SignTemplateFields, { readonly brand: unique symbol }>()(
  S.Struct({
    emailSubject: S.String.pipe(S.NullOr, S.optional),
    emailMessage: S.String.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("SignTemplateFields", {
      description: "The fields SignTemplate writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignTemplateFields {
  /**
   * Encoded representation of {@link SignTemplateFields}.
   *
   * @see {@link SignTemplateFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly emailSubject?: string | null | undefined
    readonly emailMessage?: string | null | undefined
  }
}

/**
 * The fields SignTemplate writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignTemplateFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplateFields2 extends S.Opaque<SignTemplateFields2, { readonly brand: unique symbol }>()(
  S.Struct({
    daysValid: S.Finite.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Set the number of days after which the created signature request will automatically expire if not completed. By default, we do not apply any expiration date on signature requests, and the signature request does not expire."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignTemplateFields2", {
      description: "The fields SignTemplate writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignTemplateFields2 {
  /**
   * Encoded representation of {@link SignTemplateFields2}.
   *
   * @see {@link SignTemplateFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly daysValid?: number | null | undefined
  }
}

/**
 * The fields SignTemplate writes as other Box models do, declared once and spread into each.
 *
 * @see {@link SignTemplateFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplateFields3 extends S.Opaque<SignTemplateFields3, { readonly brand: unique symbol }>()(
  S.Struct({
    requestFlow: S.String.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("SignTemplateFields3", {
      description: "The fields SignTemplate writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace SignTemplateFields3 {
  /**
   * Encoded representation of {@link SignTemplateFields3}.
   *
   * @see {@link SignTemplateFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestFlow?: string | null | undefined
  }
}

/**
 * The Box API's SignTemplateTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignTemplateTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const SignTemplateTypeField = S.Literal("sign-template").pipe(
  $I.annotate("SignTemplateTypeField", {
    description: "The Box API's SignTemplateTypeField values, as box-node-sdk declares them."
  })
)

export type SignTemplateTypeField = typeof SignTemplateTypeField.Type

export declare namespace SignTemplateTypeField {
  /**
   * Encoded representation of {@link SignTemplateTypeField}.
   *
   * @see {@link SignTemplateTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "sign-template"
}

/**
 * The fields TemplateSigner writes as other Box models do, declared once and spread into each.
 *
 * @see {@link TemplateSignerFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSignerFields extends S.Opaque<TemplateSignerFields, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.NullOr, S.optional)
  }).pipe(
    $I.annotate("TemplateSignerFields", {
      description: "The fields TemplateSigner writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace TemplateSignerFields {
  /**
   * Encoded representation of {@link TemplateSignerFields}.
   *
   * @see {@link TemplateSignerFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly label?: string | null | undefined
  }
}

/**
 * The Box API's TemplateSignerInputCoordinatesField record, as box-node-sdk declares it.
 *
 * @see {@link TemplateSignerInputCoordinatesField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSignerInputCoordinatesField extends S.Opaque<
  TemplateSignerInputCoordinatesField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    x: S.Finite.pipe(
      S.annotateKey({ description: "Relative x coordinate to the page the input is on, ranging from 0 to 1." }),
      S.optional
    ),
    y: S.Finite.pipe(
      S.annotateKey({ description: "Relative y coordinate to the page the input is on, ranging from 0 to 1." }),
      S.optional
    )
  }).pipe(
    $I.annotate("TemplateSignerInputCoordinatesField", {
      description: "The Box API's TemplateSignerInputCoordinatesField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace TemplateSignerInputCoordinatesField {
  /**
   * Encoded representation of {@link TemplateSignerInputCoordinatesField}.
   *
   * @see {@link TemplateSignerInputCoordinatesField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly x?: number | undefined
    readonly y?: number | undefined
  }
}

/**
 * The Box API's TemplateSignerInputDimensionsField record, as box-node-sdk declares it.
 *
 * @see {@link TemplateSignerInputDimensionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSignerInputDimensionsField extends S.Opaque<
  TemplateSignerInputDimensionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    width: S.Finite.pipe(
      S.annotateKey({ description: "Relative width to the page the input is on, ranging from 0 to 1." }),
      S.optional
    ),
    height: S.Finite.pipe(
      S.annotateKey({ description: "Relative height to the page the input is on, ranging from 0 to 1." }),
      S.optional
    )
  }).pipe(
    $I.annotate("TemplateSignerInputDimensionsField", {
      description: "The Box API's TemplateSignerInputDimensionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace TemplateSignerInputDimensionsField {
  /**
   * Encoded representation of {@link TemplateSignerInputDimensionsField}.
   *
   * @see {@link TemplateSignerInputDimensionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly width?: number | undefined
    readonly height?: number | undefined
  }
}

/**
 * The Box API's TemplateSignerInputTypeField values, as box-node-sdk declares them.
 *
 * @see {@link TemplateSignerInputTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const TemplateSignerInputTypeField = LiteralKit([
  "signature",
  "date",
  "text",
  "checkbox",
  "attachment",
  "radio",
  "dropdown"
]).pipe(
  $I.annotate("TemplateSignerInputTypeField", {
    description: "The Box API's TemplateSignerInputTypeField values, as box-node-sdk declares them."
  })
)

export type TemplateSignerInputTypeField = typeof TemplateSignerInputTypeField.Type

export declare namespace TemplateSignerInputTypeField {
  /**
   * Encoded representation of {@link TemplateSignerInputTypeField}.
   *
   * @see {@link TemplateSignerInputTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof TemplateSignerInputTypeField.literals)[number]
}

/**
 * The Box API's TemplateSignerRoleField values, as box-node-sdk declares them.
 *
 * @see {@link TemplateSignerRoleField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const TemplateSignerRoleField = S.Union([
  LiteralKit(["signer", "approver", "final_copy_reader"]),
  S.String
]).pipe(
  $I.annotate("TemplateSignerRoleField", {
    description: "The Box API's TemplateSignerRoleField values, as box-node-sdk declares them."
  })
)

export type TemplateSignerRoleField = typeof TemplateSignerRoleField.Type

export declare namespace TemplateSignerRoleField {
  /**
   * Encoded representation of {@link TemplateSignerRoleField}.
   *
   * @see {@link TemplateSignerRoleField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "signer" | "approver" | "final_copy_reader" | string
}

/**
 * The Box API's TemplateSignerVerificationMethodCacPivTypeField values, as box-node-sdk declares them.
 *
 * @see {@link TemplateSignerVerificationMethodCacPivTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const TemplateSignerVerificationMethodCacPivTypeField = S.Literal("cac_piv").pipe(
  $I.annotate("TemplateSignerVerificationMethodCacPivTypeField", {
    description: "The Box API's TemplateSignerVerificationMethodCacPivTypeField values, as box-node-sdk declares them."
  })
)

export type TemplateSignerVerificationMethodCacPivTypeField =
  typeof TemplateSignerVerificationMethodCacPivTypeField.Type

export declare namespace TemplateSignerVerificationMethodCacPivTypeField {
  /**
   * Encoded representation of {@link TemplateSignerVerificationMethodCacPivTypeField}.
   *
   * @see {@link TemplateSignerVerificationMethodCacPivTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "cac_piv"
}

/**
 * The Box API's TemplateSignerVerificationMethodLoginTypeField values, as box-node-sdk declares them.
 *
 * @see {@link TemplateSignerVerificationMethodLoginTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const TemplateSignerVerificationMethodLoginTypeField = S.Literal("login").pipe(
  $I.annotate("TemplateSignerVerificationMethodLoginTypeField", {
    description: "The Box API's TemplateSignerVerificationMethodLoginTypeField values, as box-node-sdk declares them."
  })
)

export type TemplateSignerVerificationMethodLoginTypeField = typeof TemplateSignerVerificationMethodLoginTypeField.Type

export declare namespace TemplateSignerVerificationMethodLoginTypeField {
  /**
   * Encoded representation of {@link TemplateSignerVerificationMethodLoginTypeField}.
   *
   * @see {@link TemplateSignerVerificationMethodLoginTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "login"
}

/**
 * The Box API's TemplateSignerVerificationMethodPhoneSmsTypeField values, as box-node-sdk declares them.
 *
 * @see {@link TemplateSignerVerificationMethodPhoneSmsTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const TemplateSignerVerificationMethodPhoneSmsTypeField = S.Literal("phone").pipe(
  $I.annotate("TemplateSignerVerificationMethodPhoneSmsTypeField", {
    description:
      "The Box API's TemplateSignerVerificationMethodPhoneSmsTypeField values, as box-node-sdk declares them."
  })
)

export type TemplateSignerVerificationMethodPhoneSmsTypeField =
  typeof TemplateSignerVerificationMethodPhoneSmsTypeField.Type

export declare namespace TemplateSignerVerificationMethodPhoneSmsTypeField {
  /**
   * Encoded representation of {@link TemplateSignerVerificationMethodPhoneSmsTypeField}.
   *
   * @see {@link TemplateSignerVerificationMethodPhoneSmsTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "phone"
}

/**
 * The Box API's TermsOfServiceBaseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link TermsOfServiceBaseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const TermsOfServiceBaseTypeField = S.Literal("terms_of_service").pipe(
  $I.annotate("TermsOfServiceBaseTypeField", {
    description: "The Box API's TermsOfServiceBaseTypeField values, as box-node-sdk declares them."
  })
)

export type TermsOfServiceBaseTypeField = typeof TermsOfServiceBaseTypeField.Type

export declare namespace TermsOfServiceBaseTypeField {
  /**
   * Encoded representation of {@link TermsOfServiceBaseTypeField}.
   *
   * @see {@link TermsOfServiceBaseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "terms_of_service"
}

/**
 * The Box API's TrackingCodeTypeField values, as box-node-sdk declares them.
 *
 * @see {@link TrackingCodeTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const TrackingCodeTypeField = S.Literal("tracking_code").pipe(
  $I.annotate("TrackingCodeTypeField", {
    description: "The Box API's TrackingCodeTypeField values, as box-node-sdk declares them."
  })
)

export type TrackingCodeTypeField = typeof TrackingCodeTypeField.Type

export declare namespace TrackingCodeTypeField {
  /**
   * Encoded representation of {@link TrackingCodeTypeField}.
   *
   * @see {@link TrackingCodeTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "tracking_code"
}

/**
 * The Box API's UpdateCollaborationByIdRequestBodyStatusField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateCollaborationByIdRequestBodyStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateCollaborationByIdRequestBodyStatusField = S.Union([
  LiteralKit(["pending", "accepted", "rejected"]),
  S.String
]).pipe(
  $I.annotate("UpdateCollaborationByIdRequestBodyStatusField", {
    description: "The Box API's UpdateCollaborationByIdRequestBodyStatusField values, as box-node-sdk declares them."
  })
)

export type UpdateCollaborationByIdRequestBodyStatusField = typeof UpdateCollaborationByIdRequestBodyStatusField.Type

export declare namespace UpdateCollaborationByIdRequestBodyStatusField {
  /**
   * Encoded representation of {@link UpdateCollaborationByIdRequestBodyStatusField}.
   *
   * @see {@link UpdateCollaborationByIdRequestBodyStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "pending" | "accepted" | "rejected" | string
}

/**
 * The Box API's UpdateFileByIdRequestBodyLockAccessField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateFileByIdRequestBodyLockAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateFileByIdRequestBodyLockAccessField = S.Union([S.Literal("lock"), S.String]).pipe(
  $I.annotate("UpdateFileByIdRequestBodyLockAccessField", {
    description: "The Box API's UpdateFileByIdRequestBodyLockAccessField values, as box-node-sdk declares them."
  })
)

export type UpdateFileByIdRequestBodyLockAccessField = typeof UpdateFileByIdRequestBodyLockAccessField.Type

export declare namespace UpdateFileByIdRequestBodyLockAccessField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodyLockAccessField}.
   *
   * @see {@link UpdateFileByIdRequestBodyLockAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "lock" | string
}

/**
 * The Box API's UpdateFileByIdRequestBodyPermissionsCanDownloadField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateFileByIdRequestBodyPermissionsCanDownloadField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateFileByIdRequestBodyPermissionsCanDownloadField = S.Union([
  LiteralKit(["open", "company"]),
  S.String
]).pipe(
  $I.annotate("UpdateFileByIdRequestBodyPermissionsCanDownloadField", {
    description:
      "The Box API's UpdateFileByIdRequestBodyPermissionsCanDownloadField values, as box-node-sdk declares them."
  })
)

export type UpdateFileByIdRequestBodyPermissionsCanDownloadField =
  typeof UpdateFileByIdRequestBodyPermissionsCanDownloadField.Type

export declare namespace UpdateFileByIdRequestBodyPermissionsCanDownloadField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodyPermissionsCanDownloadField}.
   *
   * @see {@link UpdateFileByIdRequestBodyPermissionsCanDownloadField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | string
}

/**
 * The Box API's UpdateFileByIdRequestBodySharedLinkAccessField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateFileByIdRequestBodySharedLinkAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateFileByIdRequestBodySharedLinkAccessField = S.Union([
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("UpdateFileByIdRequestBodySharedLinkAccessField", {
    description: "The Box API's UpdateFileByIdRequestBodySharedLinkAccessField values, as box-node-sdk declares them."
  })
)

export type UpdateFileByIdRequestBodySharedLinkAccessField = typeof UpdateFileByIdRequestBodySharedLinkAccessField.Type

export declare namespace UpdateFileByIdRequestBodySharedLinkAccessField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodySharedLinkAccessField}.
   *
   * @see {@link UpdateFileByIdRequestBodySharedLinkAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's UpdateFileByIdRequestBodySharedLinkPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdRequestBodySharedLinkPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodySharedLinkPermissionsField extends S.Opaque<
  UpdateFileByIdRequestBodySharedLinkPermissionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canDownload: S.Boolean.pipe(
      S.annotateKey({
        description:
          "If the shared link allows for downloading of files. This can only be set when `access` is set to `open` or `company`."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodySharedLinkPermissionsField", {
      description:
        "The Box API's UpdateFileByIdRequestBodySharedLinkPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodySharedLinkPermissionsField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodySharedLinkPermissionsField}.
   *
   * @see {@link UpdateFileByIdRequestBodySharedLinkPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly canDownload?: boolean | undefined
  }
}

/**
 * The Box API's UpdateFolderByIdRequestBodyFolderUploadEmailAccessField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateFolderByIdRequestBodyFolderUploadEmailAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateFolderByIdRequestBodyFolderUploadEmailAccessField = S.Union([
  LiteralKit(["open", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("UpdateFolderByIdRequestBodyFolderUploadEmailAccessField", {
    description:
      "The Box API's UpdateFolderByIdRequestBodyFolderUploadEmailAccessField values, as box-node-sdk declares them."
  })
)

export type UpdateFolderByIdRequestBodyFolderUploadEmailAccessField =
  typeof UpdateFolderByIdRequestBodyFolderUploadEmailAccessField.Type

export declare namespace UpdateFolderByIdRequestBodyFolderUploadEmailAccessField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodyFolderUploadEmailAccessField}.
   *
   * @see {@link UpdateFolderByIdRequestBodyFolderUploadEmailAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "collaborators" | string
}

/**
 * The Box API's UpdateFolderByIdRequestBodySharedLinkAccessField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateFolderByIdRequestBodySharedLinkAccessField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateFolderByIdRequestBodySharedLinkAccessField = S.Union([
  LiteralKit(["open", "company", "collaborators"]),
  S.String
]).pipe(
  $I.annotate("UpdateFolderByIdRequestBodySharedLinkAccessField", {
    description: "The Box API's UpdateFolderByIdRequestBodySharedLinkAccessField values, as box-node-sdk declares them."
  })
)

export type UpdateFolderByIdRequestBodySharedLinkAccessField =
  typeof UpdateFolderByIdRequestBodySharedLinkAccessField.Type

export declare namespace UpdateFolderByIdRequestBodySharedLinkAccessField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodySharedLinkAccessField}.
   *
   * @see {@link UpdateFolderByIdRequestBodySharedLinkAccessField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "open" | "company" | "collaborators" | string
}

/**
 * The Box API's UpdateFolderByIdRequestBodySyncStateField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateFolderByIdRequestBodySyncStateField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateFolderByIdRequestBodySyncStateField = S.Union([
  LiteralKit(["synced", "not_synced", "partially_synced"]),
  S.String
]).pipe(
  $I.annotate("UpdateFolderByIdRequestBodySyncStateField", {
    description: "The Box API's UpdateFolderByIdRequestBodySyncStateField values, as box-node-sdk declares them."
  })
)

export type UpdateFolderByIdRequestBodySyncStateField = typeof UpdateFolderByIdRequestBodySyncStateField.Type

export declare namespace UpdateFolderByIdRequestBodySyncStateField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodySyncStateField}.
   *
   * @see {@link UpdateFolderByIdRequestBodySyncStateField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "synced" | "not_synced" | "partially_synced" | string
}

/**
 * The Box API's UpdateUserByIdRequestBodyRoleField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateUserByIdRequestBodyRoleField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateUserByIdRequestBodyRoleField = S.Union([LiteralKit(["coadmin", "user"]), S.String]).pipe(
  $I.annotate("UpdateUserByIdRequestBodyRoleField", {
    description: "The Box API's UpdateUserByIdRequestBodyRoleField values, as box-node-sdk declares them."
  })
)

export type UpdateUserByIdRequestBodyRoleField = typeof UpdateUserByIdRequestBodyRoleField.Type

export declare namespace UpdateUserByIdRequestBodyRoleField {
  /**
   * Encoded representation of {@link UpdateUserByIdRequestBodyRoleField}.
   *
   * @see {@link UpdateUserByIdRequestBodyRoleField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "coadmin" | "user" | string
}

/**
 * The Box API's UpdateUserByIdRequestBodyStatusField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateUserByIdRequestBodyStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateUserByIdRequestBodyStatusField = S.Union([
  LiteralKit(["active", "inactive", "cannot_delete_edit", "cannot_delete_edit_upload"]),
  S.String
]).pipe(
  $I.annotate("UpdateUserByIdRequestBodyStatusField", {
    description: "The Box API's UpdateUserByIdRequestBodyStatusField values, as box-node-sdk declares them."
  })
)

export type UpdateUserByIdRequestBodyStatusField = typeof UpdateUserByIdRequestBodyStatusField.Type

export declare namespace UpdateUserByIdRequestBodyStatusField {
  /**
   * Encoded representation of {@link UpdateUserByIdRequestBodyStatusField}.
   *
   * @see {@link UpdateUserByIdRequestBodyStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "active" | "inactive" | "cannot_delete_edit" | "cannot_delete_edit_upload" | string
}

/**
 * The Box API's UpdateWebhookByIdRequestBodyTargetTypeField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateWebhookByIdRequestBodyTargetTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UpdateWebhookByIdRequestBodyTargetTypeField = LiteralKit(["file", "folder"]).pipe(
  $I.annotate("UpdateWebhookByIdRequestBodyTargetTypeField", {
    description: "The Box API's UpdateWebhookByIdRequestBodyTargetTypeField values, as box-node-sdk declares them."
  })
)

export type UpdateWebhookByIdRequestBodyTargetTypeField = typeof UpdateWebhookByIdRequestBodyTargetTypeField.Type

export declare namespace UpdateWebhookByIdRequestBodyTargetTypeField {
  /**
   * Encoded representation of {@link UpdateWebhookByIdRequestBodyTargetTypeField}.
   *
   * @see {@link UpdateWebhookByIdRequestBodyTargetTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof UpdateWebhookByIdRequestBodyTargetTypeField.literals)[number]
}

/**
 * The Box API's UploadPartsOrderDirectionField values, as box-node-sdk declares them.
 *
 * @see {@link UploadPartsOrderDirectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UploadPartsOrderDirectionField = S.Union([LiteralKit(["ASC", "DESC"]), S.String]).pipe(
  $I.annotate("UploadPartsOrderDirectionField", {
    description: "The Box API's UploadPartsOrderDirectionField values, as box-node-sdk declares them."
  })
)

export type UploadPartsOrderDirectionField = typeof UploadPartsOrderDirectionField.Type

export declare namespace UploadPartsOrderDirectionField {
  /**
   * Encoded representation of {@link UploadPartsOrderDirectionField}.
   *
   * @see {@link UploadPartsOrderDirectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ASC" | "DESC" | string
}

/**
 * The Box API's UploadSessionSessionEndpointsField record, as box-node-sdk declares it.
 *
 * @see {@link UploadSessionSessionEndpointsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadSessionSessionEndpointsField extends S.Opaque<
  UploadSessionSessionEndpointsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    plan: S.String.pipe(
      S.annotateKey({
        description: "The URL used to plan the upload session by checking which parts already exist on the server."
      }),
      S.optional
    ),
    uploadPart: S.String.pipe(S.annotateKey({ description: "The URL to upload parts to." }), S.optional),
    commit: S.String.pipe(S.annotateKey({ description: "The URL used to commit the file." }), S.optional),
    abort: S.String.pipe(S.annotateKey({ description: "The URL for used to abort the session." }), S.optional),
    listParts: S.String.pipe(S.annotateKey({ description: "The URL users to list all parts." }), S.optional),
    status: S.String.pipe(S.annotateKey({ description: "The URL used to get the status of the upload." }), S.optional),
    logEvent: S.String.pipe(S.annotateKey({ description: "The URL used to get the upload log from." }), S.optional)
  }).pipe(
    $I.annotate("UploadSessionSessionEndpointsField", {
      description: "The Box API's UploadSessionSessionEndpointsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadSessionSessionEndpointsField {
  /**
   * Encoded representation of {@link UploadSessionSessionEndpointsField}.
   *
   * @see {@link UploadSessionSessionEndpointsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly plan?: string | undefined
    readonly uploadPart?: string | undefined
    readonly commit?: string | undefined
    readonly abort?: string | undefined
    readonly listParts?: string | undefined
    readonly status?: string | undefined
    readonly logEvent?: string | undefined
  }
}

/**
 * The Box API's UploadSessionTypeField values, as box-node-sdk declares them.
 *
 * @see {@link UploadSessionTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UploadSessionTypeField = S.Literal("upload_session").pipe(
  $I.annotate("UploadSessionTypeField", {
    description: "The Box API's UploadSessionTypeField values, as box-node-sdk declares them."
  })
)

export type UploadSessionTypeField = typeof UploadSessionTypeField.Type

export declare namespace UploadSessionTypeField {
  /**
   * Encoded representation of {@link UploadSessionTypeField}.
   *
   * @see {@link UploadSessionTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "upload_session"
}

/**
 * The Box API's UploadUrl record, as box-node-sdk declares it.
 *
 * @see {@link UploadUrl.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadUrl extends S.Opaque<UploadUrl, { readonly brand: unique symbol }>()(
  S.Struct({
    uploadUrl: S.String.pipe(
      S.annotateKey({ description: "A URL for an upload session that can be used to upload the file." }),
      S.optional
    ),
    uploadToken: S.String.pipe(
      S.annotateKey({ description: "An optional access token to use to upload the file." }),
      S.optional
    )
  }).pipe($I.annotate("UploadUrl", { description: "The Box API's UploadUrl record, as box-node-sdk declares it." }))
) {}

export declare namespace UploadUrl {
  /**
   * Encoded representation of {@link UploadUrl}.
   *
   * @see {@link UploadUrl} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly uploadUrl?: string | undefined
    readonly uploadToken?: string | undefined
  }
}

/**
 * What box-node-sdk's userCollaborations.deleteCollaborationById operation answers.
 *
 * @see {@link UserCollaborationsDeleteCollaborationByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UserCollaborationsDeleteCollaborationByIdSuccess = S.Undefined.pipe(
  $I.annotate("UserCollaborationsDeleteCollaborationByIdSuccess", {
    description: "What box-node-sdk's userCollaborations.deleteCollaborationById operation answers."
  })
)

export type UserCollaborationsDeleteCollaborationByIdSuccess =
  typeof UserCollaborationsDeleteCollaborationByIdSuccess.Type

export declare namespace UserCollaborationsDeleteCollaborationByIdSuccess {
  /**
   * Encoded representation of {@link UserCollaborationsDeleteCollaborationByIdSuccess}.
   *
   * @see {@link UserCollaborationsDeleteCollaborationByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * The Box API's UserFullEnterpriseTypeField values, as box-node-sdk declares them.
 *
 * @see {@link UserFullEnterpriseTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UserFullEnterpriseTypeField = S.Literal("enterprise").pipe(
  $I.annotate("UserFullEnterpriseTypeField", {
    description: "The Box API's UserFullEnterpriseTypeField values, as box-node-sdk declares them."
  })
)

export type UserFullEnterpriseTypeField = typeof UserFullEnterpriseTypeField.Type

export declare namespace UserFullEnterpriseTypeField {
  /**
   * Encoded representation of {@link UserFullEnterpriseTypeField}.
   *
   * @see {@link UserFullEnterpriseTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "enterprise"
}

/**
 * The fields UserFull writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UserFullFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserFullFields extends S.Opaque<UserFullFields, { readonly brand: unique symbol }>()(
  S.Struct({
    isExternalCollabRestricted: S.Boolean.pipe(S.optional),
    isExemptFromDeviceLimits: S.Boolean.pipe(S.optional),
    isExemptFromLoginVerification: S.Boolean.pipe(S.optional)
  }).pipe(
    $I.annotate("UserFullFields", {
      description: "The fields UserFull writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UserFullFields {
  /**
   * Encoded representation of {@link UserFullFields}.
   *
   * @see {@link UserFullFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly isExternalCollabRestricted?: boolean | undefined
    readonly isExemptFromDeviceLimits?: boolean | undefined
    readonly isExemptFromLoginVerification?: boolean | undefined
  }
}

/**
 * The Box API's UserFullRoleField values, as box-node-sdk declares them.
 *
 * @see {@link UserFullRoleField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UserFullRoleField = S.Union([LiteralKit(["admin", "coadmin", "user"]), S.String]).pipe(
  $I.annotate("UserFullRoleField", {
    description: "The Box API's UserFullRoleField values, as box-node-sdk declares them."
  })
)

export type UserFullRoleField = typeof UserFullRoleField.Type

export declare namespace UserFullRoleField {
  /**
   * Encoded representation of {@link UserFullRoleField}.
   *
   * @see {@link UserFullRoleField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "admin" | "coadmin" | "user" | string
}

/**
 * What box-node-sdk's users.deleteUserById operation answers.
 *
 * @see {@link UsersDeleteUserByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UsersDeleteUserByIdSuccess = S.Undefined.pipe(
  $I.annotate("UsersDeleteUserByIdSuccess", {
    description: "What box-node-sdk's users.deleteUserById operation answers."
  })
)

export type UsersDeleteUserByIdSuccess = typeof UsersDeleteUserByIdSuccess.Type

export declare namespace UsersDeleteUserByIdSuccess {
  /**
   * Encoded representation of {@link UsersDeleteUserByIdSuccess}.
   *
   * @see {@link UsersDeleteUserByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * The Box API's UsersOrderDirectionField values, as box-node-sdk declares them.
 *
 * @see {@link UsersOrderDirectionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const UsersOrderDirectionField = S.Union([LiteralKit(["ASC", "DESC"]), S.String]).pipe(
  $I.annotate("UsersOrderDirectionField", {
    description: "The Box API's UsersOrderDirectionField values, as box-node-sdk declares them."
  })
)

export type UsersOrderDirectionField = typeof UsersOrderDirectionField.Type

export declare namespace UsersOrderDirectionField {
  /**
   * Encoded representation of {@link UsersOrderDirectionField}.
   *
   * @see {@link UsersOrderDirectionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ASC" | "DESC" | string
}

/**
 * The Box API's ValidateMessageOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link ValidateMessageOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ValidateMessageOptionalsInput extends S.Opaque<
  ValidateMessageOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    secondaryKey: S.String.pipe(S.optional),
    maxAge: S.Finite.pipe(S.optional)
  }).pipe(
    $I.annotate("ValidateMessageOptionalsInput", {
      description: "The Box API's ValidateMessageOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ValidateMessageOptionalsInput {
  /**
   * Encoded representation of {@link ValidateMessageOptionalsInput}.
   *
   * @see {@link ValidateMessageOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly secondaryKey?: string | undefined
    readonly maxAge?: number | undefined
  }
}

/**
 * The Box API's WebhookMiniTargetTypeField values, as box-node-sdk declares them.
 *
 * @see {@link WebhookMiniTargetTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebhookMiniTargetTypeField = LiteralKit(["file", "folder"]).pipe(
  $I.annotate("WebhookMiniTargetTypeField", {
    description: "The Box API's WebhookMiniTargetTypeField values, as box-node-sdk declares them."
  })
)

export type WebhookMiniTargetTypeField = typeof WebhookMiniTargetTypeField.Type

export declare namespace WebhookMiniTargetTypeField {
  /**
   * Encoded representation of {@link WebhookMiniTargetTypeField}.
   *
   * @see {@link WebhookMiniTargetTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof WebhookMiniTargetTypeField.literals)[number]
}

/**
 * The Box API's WebhookMiniTypeField values, as box-node-sdk declares them.
 *
 * @see {@link WebhookMiniTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebhookMiniTypeField = S.Literal("webhook").pipe(
  $I.annotate("WebhookMiniTypeField", {
    description: "The Box API's WebhookMiniTypeField values, as box-node-sdk declares them."
  })
)

export type WebhookMiniTypeField = typeof WebhookMiniTypeField.Type

export declare namespace WebhookMiniTypeField {
  /**
   * Encoded representation of {@link WebhookMiniTypeField}.
   *
   * @see {@link WebhookMiniTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "webhook"
}

/**
 * The values a literal list of box-node-sdk's WebhookTriggersField takes, declared once.
 *
 * @see {@link WebhookTriggersFieldValues.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const WebhookTriggersFieldValues = LiteralKit([
  "FILE.UPLOADED",
  "FILE.PREVIEWED",
  "FILE.DOWNLOADED",
  "FILE.TRASHED",
  "FILE.DELETED",
  "FILE.RESTORED",
  "FILE.COPIED",
  "FILE.MOVED",
  "FILE.LOCKED",
  "FILE.UNLOCKED",
  "FILE.RENAMED",
  "COMMENT.CREATED",
  "COMMENT.UPDATED",
  "COMMENT.DELETED",
  "TASK_ASSIGNMENT.CREATED",
  "TASK_ASSIGNMENT.UPDATED",
  "METADATA_INSTANCE.CREATED",
  "METADATA_INSTANCE.UPDATED",
  "METADATA_INSTANCE.DELETED",
  "FOLDER.CREATED",
  "FOLDER.RENAMED",
  "FOLDER.DOWNLOADED",
  "FOLDER.RESTORED",
  "FOLDER.DELETED",
  "FOLDER.COPIED",
  "FOLDER.MOVED",
  "FOLDER.TRASHED",
  "WEBHOOK.DELETED",
  "COLLABORATION.CREATED",
  "COLLABORATION.ACCEPTED",
  "COLLABORATION.REJECTED",
  "COLLABORATION.REMOVED",
  "COLLABORATION.UPDATED",
  "SHARED_LINK.DELETED",
  "SHARED_LINK.CREATED",
  "SHARED_LINK.UPDATED",
  "SIGN_REQUEST.COMPLETED",
  "SIGN_REQUEST.DECLINED",
  "SIGN_REQUEST.EXPIRED",
  "SIGN_REQUEST.SIGNER_EMAIL_BOUNCED",
  "SIGN_REQUEST.SIGN_SIGNER_SIGNED",
  "SIGN_REQUEST.SIGN_DOCUMENT_CREATED",
  "SIGN_REQUEST.SIGN_ERROR_FINALIZING"
]).pipe(
  $I.annotate("WebhookTriggersFieldValues", {
    description: "The values a literal list of box-node-sdk's WebhookTriggersField takes, declared once."
  })
)

export type WebhookTriggersFieldValues = typeof WebhookTriggersFieldValues.Type

export declare namespace WebhookTriggersFieldValues {
  /**
   * Encoded representation of {@link WebhookTriggersFieldValues}.
   *
   * @see {@link WebhookTriggersFieldValues} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof WebhookTriggersFieldValues.literals)[number]
}

/**
 * What box-node-sdk's webhooks.deleteWebhookById operation answers.
 *
 * @see {@link WebhooksDeleteWebhookByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const WebhooksDeleteWebhookByIdSuccess = S.Undefined.pipe(
  $I.annotate("WebhooksDeleteWebhookByIdSuccess", {
    description: "What box-node-sdk's webhooks.deleteWebhookById operation answers."
  })
)

export type WebhooksDeleteWebhookByIdSuccess = typeof WebhooksDeleteWebhookByIdSuccess.Type

export declare namespace WebhooksDeleteWebhookByIdSuccess {
  /**
   * Encoded representation of {@link WebhooksDeleteWebhookByIdSuccess}.
   *
   * @see {@link WebhooksDeleteWebhookByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = undefined
}

/**
 * What box-node-sdk's webhooks.validateMessage operation answers.
 *
 * @see {@link WebhooksValidateMessageSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const WebhooksValidateMessageSuccess = S.Boolean.pipe(
  $I.annotate("WebhooksValidateMessageSuccess", {
    description: "What box-node-sdk's webhooks.validateMessage operation answers."
  })
)

export type WebhooksValidateMessageSuccess = typeof WebhooksValidateMessageSuccess.Type

export declare namespace WebhooksValidateMessageSuccess {
  /**
   * Encoded representation of {@link WebhooksValidateMessageSuccess}.
   *
   * @see {@link WebhooksValidateMessageSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = boolean
}

/**
 * The Box API's ZipDownloadNameConflictsTypeField values, as box-node-sdk declares them.
 *
 * @see {@link ZipDownloadNameConflictsTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const ZipDownloadNameConflictsTypeField = LiteralKit(["file", "folder"]).pipe(
  $I.annotate("ZipDownloadNameConflictsTypeField", {
    description: "The Box API's ZipDownloadNameConflictsTypeField values, as box-node-sdk declares them."
  })
)

export type ZipDownloadNameConflictsTypeField = typeof ZipDownloadNameConflictsTypeField.Type

export declare namespace ZipDownloadNameConflictsTypeField {
  /**
   * Encoded representation of {@link ZipDownloadNameConflictsTypeField}.
   *
   * @see {@link ZipDownloadNameConflictsTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = (typeof ZipDownloadNameConflictsTypeField.literals)[number]
}

/**
 * The Box API's ZipDownloadStatusStateField values, as box-node-sdk declares them.
 *
 * @see {@link ZipDownloadStatusStateField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box API values, sent and read as box-node-sdk writes them
export const ZipDownloadStatusStateField = S.Union([LiteralKit(["in_progress", "failed", "succeeded"]), S.String]).pipe(
  $I.annotate("ZipDownloadStatusStateField", {
    description: "The Box API's ZipDownloadStatusStateField values, as box-node-sdk declares them."
  })
)

export type ZipDownloadStatusStateField = typeof ZipDownloadStatusStateField.Type

export declare namespace ZipDownloadStatusStateField {
  /**
   * Encoded representation of {@link ZipDownloadStatusStateField}.
   *
   * @see {@link ZipDownloadStatusStateField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "in_progress" | "failed" | "succeeded" | string
}

/**
 * The Box API's AppItem record, as box-node-sdk declares it.
 *
 * @see {@link AppItem.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class AppItem extends S.Opaque<AppItem, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this app item." })),
    type: S.suspend((): S.ConstraintCodec<AppItemTypeField, AppItemTypeField.Encoded> => AppItemTypeField).pipe(
      S.annotateKey({ description: "The value will always be `app_item`." })
    ),
    applicationType: S.String.pipe(S.annotateKey({ description: "The type of the app that owns this app item." }))
  }).pipe($I.annotate("AppItem", { description: "The Box API's AppItem record, as box-node-sdk declares it." }))
) {}

export declare namespace AppItem {
  /**
   * Encoded representation of {@link AppItem}.
   *
   * @see {@link AppItem} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: AppItemTypeField.Encoded
    readonly applicationType: string
  }
}

/**
 * The Box API's CancelSignRequestOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CancelSignRequestOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CancelSignRequestOptionalsInput extends S.Opaque<
  CancelSignRequestOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    requestBody: S.suspend(
      (): S.ConstraintCodec<SignRequestCancelRequest, SignRequestCancelRequest.Encoded> => SignRequestCancelRequest
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<CancelSignRequestHeaders, CancelSignRequestHeaders.Encoded> => CancelSignRequestHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CancelSignRequestOptionalsInput", {
      description: "The Box API's CancelSignRequestOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CancelSignRequestOptionalsInput {
  /**
   * Encoded representation of {@link CancelSignRequestOptionalsInput}.
   *
   * @see {@link CancelSignRequestOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestBody?: SignRequestCancelRequest.Encoded | undefined
    readonly headers?: CancelSignRequestHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CollaborationRoleField values, as box-node-sdk declares them.
 *
 * @see {@link CollaborationRoleField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const CollaborationRoleField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<CollaborationRoleFieldValues, CollaborationRoleFieldValues.Encoded> =>
      CollaborationRoleFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("CollaborationRoleField", {
    description: "The Box API's CollaborationRoleField values, as box-node-sdk declares them."
  })
)

export type CollaborationRoleField = typeof CollaborationRoleField.Type

export declare namespace CollaborationRoleField {
  /**
   * Encoded representation of {@link CollaborationRoleField}.
   *
   * @see {@link CollaborationRoleField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = CollaborationRoleFieldValues.Encoded | string
}

/**
 * The Box API's CopyFileHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CopyFileHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFileHeaders extends S.Opaque<CopyFileHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CopyFileHeaders", {
      description: "The Box API's CopyFileHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFileHeaders {
  /**
   * Encoded representation of {@link CopyFileHeaders}.
   *
   * @see {@link CopyFileHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CopyFileRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CopyFileRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFileRequestBody extends S.Opaque<CopyFileRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(
      S.annotateKey({
        description:
          "An optional new name for the copied file. There are some restrictions to the file name. Names containing non-printable ASCII characters, forward and backward slashes (`/`, `\\`), and protected names like `.` and `..` are automatically sanitized by removing the non-allowed characters."
      }),
      S.optional
    ),
    ...CopyFileRequestBodyFields.fields,
    version: S.String.pipe(
      S.annotateKey({ description: "An optional ID of the specific file version to copy." }),
      S.optional
    ),
    parent: S.suspend(
      (): S.ConstraintCodec<CopyFileRequestBodyParentField, CopyFileRequestBodyParentField.Encoded> =>
        CopyFileRequestBodyParentField
    ).pipe(S.annotateKey({ description: "The destination folder to copy the file to." }))
  }).pipe(
    $I.annotate("CopyFileRequestBody", {
      description: "The Box API's CopyFileRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFileRequestBody {
  /**
   * Encoded representation of {@link CopyFileRequestBody}.
   *
   * @see {@link CopyFileRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventSourceClassificationField.Encoded, CopyFileRequestBodyFields.Encoded {
    readonly parent: CopyFileRequestBodyParentField.Encoded
  }
}

/**
 * The Box API's CopyFolderHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CopyFolderHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFolderHeaders extends S.Opaque<CopyFolderHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CopyFolderHeaders", {
      description: "The Box API's CopyFolderHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFolderHeaders {
  /**
   * Encoded representation of {@link CopyFolderHeaders}.
   *
   * @see {@link CopyFolderHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CopyFolderQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link CopyFolderQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFolderQueryParams extends S.Opaque<CopyFolderQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("CopyFolderQueryParams", {
      description: "The Box API's CopyFolderQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFolderQueryParams {
  /**
   * Encoded representation of {@link CopyFolderQueryParams}.
   *
   * @see {@link CopyFolderQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's CopyFolderRequestBodyParentField record, as box-node-sdk declares it.
 *
 * @see {@link CopyFolderRequestBodyParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFolderRequestBodyParentField extends S.Opaque<
  CopyFolderRequestBodyParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The ID of parent folder." }))
  }).pipe(
    $I.annotate("CopyFolderRequestBodyParentField", {
      description: "The Box API's CopyFolderRequestBodyParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFolderRequestBodyParentField {
  /**
   * Encoded representation of {@link CopyFolderRequestBodyParentField}.
   *
   * @see {@link CopyFolderRequestBodyParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {}
}

/**
 * The Box API's CreateCollaborationHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateCollaborationHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationHeaders extends S.Opaque<
  CreateCollaborationHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateCollaborationHeaders", {
      description: "The Box API's CreateCollaborationHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateCollaborationHeaders {
  /**
   * Encoded representation of {@link CreateCollaborationHeaders}.
   *
   * @see {@link CreateCollaborationHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateCollaborationQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link CreateCollaborationQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationQueryParams extends S.Opaque<
  CreateCollaborationQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields,
    ...CreateCollaborationQueryParamsFields.fields,
    notify: S.Boolean.pipe(
      S.annotateKey({ description: "Determines if users should receive email notification for the action performed." }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateCollaborationQueryParams", {
      description: "The Box API's CreateCollaborationQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateCollaborationQueryParams {
  /**
   * Encoded representation of {@link CreateCollaborationQueryParams}.
   *
   * @see {@link CreateCollaborationQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded, CreateCollaborationQueryParamsFields.Encoded {}
}

/**
 * The Box API's CreateCollaborationRequestBodyAccessibleByField record, as box-node-sdk declares it.
 *
 * @see {@link CreateCollaborationRequestBodyAccessibleByField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationRequestBodyAccessibleByField extends S.Opaque<
  CreateCollaborationRequestBodyAccessibleByField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        CreateCollaborationRequestBodyAccessibleByTypeField,
        CreateCollaborationRequestBodyAccessibleByTypeField.Encoded
      > => CreateCollaborationRequestBodyAccessibleByTypeField
    ).pipe(S.annotateKey({ description: "The type of collaborator to invite." })),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(
      S.annotateKey({
        description: "The ID of the user or group. Alternatively, use `login` to specify a user by email address."
      }),
      S.optional
    ),
    ...CreateCollaborationRequestBodyAccessibleByFieldFields.fields,
    login: S.String.pipe(
      S.annotateKey({
        description:
          "The email address of the user to grant access to the item. Alternatively, use `id` to specify a user by user ID."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateCollaborationRequestBodyAccessibleByField", {
      description: "The Box API's CreateCollaborationRequestBodyAccessibleByField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateCollaborationRequestBodyAccessibleByField {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyAccessibleByField}.
   *
   * @see {@link CreateCollaborationRequestBodyAccessibleByField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      PreflightFileUploadCheckRequestBodyParentField.Encoded,
      CreateCollaborationRequestBodyAccessibleByFieldFields.Encoded {
    readonly type: CreateCollaborationRequestBodyAccessibleByTypeField.Encoded
  }
}

/**
 * The fields CreateCollaborationRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateCollaborationRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationRequestBodyFields extends S.Opaque<
  CreateCollaborationRequestBodyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    expiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.optional
    )
  }).pipe(
    $I.annotate("CreateCollaborationRequestBodyFields", {
      description:
        "The fields CreateCollaborationRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateCollaborationRequestBodyFields {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyFields}.
   *
   * @see {@link CreateCollaborationRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly expiresAt?: BoxSdkDateTime.Encoded | undefined
  }
}

/**
 * The Box API's CreateCollaborationRequestBodyItemField record, as box-node-sdk declares it.
 *
 * @see {@link CreateCollaborationRequestBodyItemField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationRequestBodyItemField extends S.Opaque<
  CreateCollaborationRequestBodyItemField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        CreateCollaborationRequestBodyItemTypeField,
        CreateCollaborationRequestBodyItemTypeField.Encoded
      > => CreateCollaborationRequestBodyItemTypeField
    ).pipe(
      S.annotateKey({ description: "The type of the item that this collaboration will be granted access to." }),
      S.optional
    ),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The ID of the item that will be granted access to." }), S.optional)
  }).pipe(
    $I.annotate("CreateCollaborationRequestBodyItemField", {
      description: "The Box API's CreateCollaborationRequestBodyItemField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateCollaborationRequestBodyItemField {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBodyItemField}.
   *
   * @see {@link CreateCollaborationRequestBodyItemField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type?: CreateCollaborationRequestBodyItemTypeField.Encoded | undefined
  }
}

/**
 * The Box API's CreateFileUploadSessionCommitByUrlHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionCommitByUrlHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitByUrlHeadersInput extends S.Opaque<
  CreateFileUploadSessionCommitByUrlHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields3.fields,
    digest: S.String.pipe(
      S.annotateKey({
        description:
          "The [RFC3230][1] message digest of the whole file. Only SHA1 is supported. The SHA1 digest must be Base64 encoded. The format of this header is as `sha=BASE64_ENCODED_DIGEST`. `SHA-512` is not supported for the whole-file digest, even if the parts were uploaded with `SHA-512` digests. [1]: https://tools.ietf.org/html/rfc3230"
      })
    ),
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields.fields,
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields2.fields,
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitByUrlHeadersInput", {
      description: "The Box API's CreateFileUploadSessionCommitByUrlHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitByUrlHeadersInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitByUrlHeadersInput}.
   *
   * @see {@link CreateFileUploadSessionCommitByUrlHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateFileUploadSessionCommitByUrlHeadersInputFields3.Encoded,
      CreateFileUploadSessionCommitByUrlHeadersInputFields.Encoded,
      CreateFileUploadSessionCommitByUrlHeadersInputFields2.Encoded,
      CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateFileUploadSessionCommitOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionCommitOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitOptionalsInput extends S.Opaque<
  CreateFileUploadSessionCommitOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlOptionalsInput.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitOptionalsInput", {
      description: "The Box API's CreateFileUploadSessionCommitOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitOptionalsInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitOptionalsInput}.
   *
   * @see {@link CreateFileUploadSessionCommitOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionCommitByUrlOptionalsInput.Encoded {}
}

/**
 * The Box API's CreateFileUploadSessionForExistingFileHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionForExistingFileHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionForExistingFileHeaders extends S.Opaque<
  CreateFileUploadSessionForExistingFileHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionForExistingFileHeaders", {
      description: "The Box API's CreateFileUploadSessionForExistingFileHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionForExistingFileHeaders {
  /**
   * Encoded representation of {@link CreateFileUploadSessionForExistingFileHeaders}.
   *
   * @see {@link CreateFileUploadSessionForExistingFileHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateFileUploadSessionForExistingFileRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionForExistingFileRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionForExistingFileRequestBody extends S.Opaque<
  CreateFileUploadSessionForExistingFileRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionForExistingFileRequestBodyFields.fields,
    fileName: S.String.pipe(S.annotateKey({ description: "The optional new name of new file." }), S.optional)
  }).pipe(
    $I.annotate("CreateFileUploadSessionForExistingFileRequestBody", {
      description:
        "The Box API's CreateFileUploadSessionForExistingFileRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionForExistingFileRequestBody {
  /**
   * Encoded representation of {@link CreateFileUploadSessionForExistingFileRequestBody}.
   *
   * @see {@link CreateFileUploadSessionForExistingFileRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionForExistingFileRequestBodyFields.Encoded {
    readonly fileName?: string | undefined
  }
}

/**
 * The Box API's CreateFileUploadSessionHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionHeaders extends S.Opaque<
  CreateFileUploadSessionHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionHeaders", {
      description: "The Box API's CreateFileUploadSessionHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionHeaders {
  /**
   * Encoded representation of {@link CreateFileUploadSessionHeaders}.
   *
   * @see {@link CreateFileUploadSessionHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateFileUploadSessionPlanByUrlHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionPlanByUrlHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionPlanByUrlHeaders extends S.Opaque<
  CreateFileUploadSessionPlanByUrlHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionPlanByUrlHeaders", {
      description: "The Box API's CreateFileUploadSessionPlanByUrlHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionPlanByUrlHeaders {
  /**
   * Encoded representation of {@link CreateFileUploadSessionPlanByUrlHeaders}.
   *
   * @see {@link CreateFileUploadSessionPlanByUrlHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateFileUploadSessionPlanHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionPlanHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionPlanHeaders extends S.Opaque<
  CreateFileUploadSessionPlanHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionPlanHeaders", {
      description: "The Box API's CreateFileUploadSessionPlanHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionPlanHeaders {
  /**
   * Encoded representation of {@link CreateFileUploadSessionPlanHeaders}.
   *
   * @see {@link CreateFileUploadSessionPlanHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateFileUploadSessionRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionRequestBody extends S.Opaque<
  CreateFileUploadSessionRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    folderId: S.String.pipe(S.annotateKey({ description: "The ID of the folder to upload the new file to." })),
    ...CreateFileUploadSessionForExistingFileRequestBodyFields.fields,
    fileName: S.String.pipe(S.annotateKey({ description: "The name of new file." }))
  }).pipe(
    $I.annotate("CreateFileUploadSessionRequestBody", {
      description: "The Box API's CreateFileUploadSessionRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionRequestBody {
  /**
   * Encoded representation of {@link CreateFileUploadSessionRequestBody}.
   *
   * @see {@link CreateFileUploadSessionRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateFileUploadSessionRequestBodyFields.Encoded,
      CreateFileUploadSessionForExistingFileRequestBodyFields.Encoded {
    readonly fileName: string
  }
}

/**
 * The Box API's CreateFolderHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateFolderHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFolderHeaders extends S.Opaque<CreateFolderHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateFolderHeaders", {
      description: "The Box API's CreateFolderHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFolderHeaders {
  /**
   * Encoded representation of {@link CreateFolderHeaders}.
   *
   * @see {@link CreateFolderHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateFolderQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link CreateFolderQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFolderQueryParams extends S.Opaque<CreateFolderQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("CreateFolderQueryParams", {
      description: "The Box API's CreateFolderQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFolderQueryParams {
  /**
   * Encoded representation of {@link CreateFolderQueryParams}.
   *
   * @see {@link CreateFolderQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's CreateFolderRequestBodyFolderUploadEmailField record, as box-node-sdk declares it.
 *
 * @see {@link CreateFolderRequestBodyFolderUploadEmailField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFolderRequestBodyFolderUploadEmailField extends S.Opaque<
  CreateFolderRequestBodyFolderUploadEmailField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    access: S.suspend(
      (): S.ConstraintCodec<
        CreateFolderRequestBodyFolderUploadEmailAccessField,
        CreateFolderRequestBodyFolderUploadEmailAccessField.Encoded
      > => CreateFolderRequestBodyFolderUploadEmailAccessField
    ).pipe(
      S.annotateKey({
        description:
          "When this parameter has been set, users can email files to the email address that has been automatically created for this folder. To create an email address, set this property either when creating or updating the folder. When set to `collaborators`, only emails from registered email addresses for collaborators will be accepted. This includes any email aliases a user might have registered. When set to `open` it will accept emails from any email address."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateFolderRequestBodyFolderUploadEmailField", {
      description: "The Box API's CreateFolderRequestBodyFolderUploadEmailField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFolderRequestBodyFolderUploadEmailField {
  /**
   * Encoded representation of {@link CreateFolderRequestBodyFolderUploadEmailField}.
   *
   * @see {@link CreateFolderRequestBodyFolderUploadEmailField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly access?: CreateFolderRequestBodyFolderUploadEmailAccessField.Encoded | undefined
  }
}

/**
 * The Box API's CreateSignRequestHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateSignRequestHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateSignRequestHeaders extends S.Opaque<CreateSignRequestHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateSignRequestHeaders", {
      description: "The Box API's CreateSignRequestHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateSignRequestHeaders {
  /**
   * Encoded representation of {@link CreateSignRequestHeaders}.
   *
   * @see {@link CreateSignRequestHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateUserHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateUserHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserHeaders extends S.Opaque<CreateUserHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateUserHeaders", {
      description: "The Box API's CreateUserHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateUserHeaders {
  /**
   * Encoded representation of {@link CreateUserHeaders}.
   *
   * @see {@link CreateUserHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's CreateUserQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link CreateUserQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserQueryParams extends S.Opaque<CreateUserQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("CreateUserQueryParams", {
      description: "The Box API's CreateUserQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateUserQueryParams {
  /**
   * Encoded representation of {@link CreateUserQueryParams}.
   *
   * @see {@link CreateUserQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateUserRequestBodyFields6.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserRequestBodyFields6 extends S.Opaque<
  CreateUserRequestBodyFields6,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateUserRequestBodyFields5.fields,
    spaceAmount: S.Finite.pipe(
      S.annotateKey({
        description: "The user’s total available space in bytes. Set this to `-1` to indicate unlimited storage."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateUserRequestBodyFields6", {
      description: "The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateUserRequestBodyFields6 {
  /**
   * Encoded representation of {@link CreateUserRequestBodyFields6}.
   *
   * @see {@link CreateUserRequestBodyFields6} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateUserRequestBodyFields5.Encoded {}
}

/**
 * The Box API's CreateWebhookHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateWebhookHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateWebhookHeaders extends S.Opaque<CreateWebhookHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateWebhookHeaders", {
      description: "The Box API's CreateWebhookHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateWebhookHeaders {
  /**
   * Encoded representation of {@link CreateWebhookHeaders}.
   *
   * @see {@link CreateWebhookHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The fields CreateWebhookRequestBodyTargetField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateWebhookRequestBodyTargetFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateWebhookRequestBodyTargetFieldFields extends S.Opaque<
  CreateWebhookRequestBodyTargetFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The ID of the item to trigger a webhook." }), S.optional)
  }).pipe(
    $I.annotate("CreateWebhookRequestBodyTargetFieldFields", {
      description:
        "The fields CreateWebhookRequestBodyTargetField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateWebhookRequestBodyTargetFieldFields {
  /**
   * Encoded representation of {@link CreateWebhookRequestBodyTargetFieldFields}.
   *
   * @see {@link CreateWebhookRequestBodyTargetFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {}
}

/**
 * The Box API's CreateWebhookRequestBodyTriggersField values, as box-node-sdk declares them.
 *
 * @see {@link CreateWebhookRequestBodyTriggersField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const CreateWebhookRequestBodyTriggersField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<WebhookTriggersFieldValues, WebhookTriggersFieldValues.Encoded> => WebhookTriggersFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("CreateWebhookRequestBodyTriggersField", {
    description: "The Box API's CreateWebhookRequestBodyTriggersField values, as box-node-sdk declares them."
  })
)

export type CreateWebhookRequestBodyTriggersField = typeof CreateWebhookRequestBodyTriggersField.Type

export declare namespace CreateWebhookRequestBodyTriggersField {
  /**
   * Encoded representation of {@link CreateWebhookRequestBodyTriggersField}.
   *
   * @see {@link CreateWebhookRequestBodyTriggersField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = WebhookTriggersFieldValues.Encoded | string
}

/**
 * The Box API's CreateZipDownloadHeaders record, as box-node-sdk declares it.
 *
 * @see {@link CreateZipDownloadHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateZipDownloadHeaders extends S.Opaque<CreateZipDownloadHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("CreateZipDownloadHeaders", {
      description: "The Box API's CreateZipDownloadHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateZipDownloadHeaders {
  /**
   * Encoded representation of {@link CreateZipDownloadHeaders}.
   *
   * @see {@link CreateZipDownloadHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's DeleteCollaborationByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteCollaborationByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteCollaborationByIdHeaders extends S.Opaque<
  DeleteCollaborationByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DeleteCollaborationByIdHeaders", {
      description: "The Box API's DeleteCollaborationByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteCollaborationByIdHeaders {
  /**
   * Encoded representation of {@link DeleteCollaborationByIdHeaders}.
   *
   * @see {@link DeleteCollaborationByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's DeleteFileByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFileByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFileByIdHeaders extends S.Opaque<DeleteFileByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields.fields,
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DeleteFileByIdHeaders", {
      description: "The Box API's DeleteFileByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFileByIdHeaders {
  /**
   * Encoded representation of {@link DeleteFileByIdHeaders}.
   *
   * @see {@link DeleteFileByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends CreateFileUploadSessionCommitByUrlHeadersInputFields.Encoded, CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's DeleteFileUploadSessionByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFileUploadSessionByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFileUploadSessionByIdHeaders extends S.Opaque<
  DeleteFileUploadSessionByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DeleteFileUploadSessionByIdHeaders", {
      description: "The Box API's DeleteFileUploadSessionByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFileUploadSessionByIdHeaders {
  /**
   * Encoded representation of {@link DeleteFileUploadSessionByIdHeaders}.
   *
   * @see {@link DeleteFileUploadSessionByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's DeleteFileUploadSessionByUrlHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFileUploadSessionByUrlHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFileUploadSessionByUrlHeaders extends S.Opaque<
  DeleteFileUploadSessionByUrlHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DeleteFileUploadSessionByUrlHeaders", {
      description: "The Box API's DeleteFileUploadSessionByUrlHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFileUploadSessionByUrlHeaders {
  /**
   * Encoded representation of {@link DeleteFileUploadSessionByUrlHeaders}.
   *
   * @see {@link DeleteFileUploadSessionByUrlHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's DeleteUserAvatarHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteUserAvatarHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteUserAvatarHeaders extends S.Opaque<DeleteUserAvatarHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DeleteUserAvatarHeaders", {
      description: "The Box API's DeleteUserAvatarHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteUserAvatarHeaders {
  /**
   * Encoded representation of {@link DeleteUserAvatarHeaders}.
   *
   * @see {@link DeleteUserAvatarHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's DeleteUserByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteUserByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteUserByIdHeaders extends S.Opaque<DeleteUserByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DeleteUserByIdHeaders", {
      description: "The Box API's DeleteUserByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteUserByIdHeaders {
  /**
   * Encoded representation of {@link DeleteUserByIdHeaders}.
   *
   * @see {@link DeleteUserByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's DeleteUserByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link DeleteUserByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteUserByIdQueryParams extends S.Opaque<DeleteUserByIdQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateCollaborationQueryParamsFields.fields,
    notify: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the user will receive email notification of the deletion." }),
      S.optional
    ),
    force: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Specifies whether to delete the user even if they still own files. If the user owns content and the enterprise has a retention policy, including a retired one, or a legal hold that is not fully released, setting `force` to `true` doesn't delete the user. The request returns a `403` error, and you must transfer the user's content before deleting the user."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("DeleteUserByIdQueryParams", {
      description: "The Box API's DeleteUserByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteUserByIdQueryParams {
  /**
   * Encoded representation of {@link DeleteUserByIdQueryParams}.
   *
   * @see {@link DeleteUserByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateCollaborationQueryParamsFields.Encoded {
    readonly force?: boolean | undefined
  }
}

/**
 * The Box API's DeleteWebhookByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteWebhookByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteWebhookByIdHeaders extends S.Opaque<DeleteWebhookByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("DeleteWebhookByIdHeaders", {
      description: "The Box API's DeleteWebhookByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteWebhookByIdHeaders {
  /**
   * Encoded representation of {@link DeleteWebhookByIdHeaders}.
   *
   * @see {@link DeleteWebhookByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's FolderFullWatermarkInfoField record, as box-node-sdk declares it.
 *
 * @see {@link FolderFullWatermarkInfoField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderFullWatermarkInfoField extends S.Opaque<
  FolderFullWatermarkInfoField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileFullWatermarkInfoField.fields
  }).pipe(
    $I.annotate("FolderFullWatermarkInfoField", {
      description: "The Box API's FolderFullWatermarkInfoField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderFullWatermarkInfoField {
  /**
   * Encoded representation of {@link FolderFullWatermarkInfoField}.
   *
   * @see {@link FolderFullWatermarkInfoField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileFullWatermarkInfoField.Encoded {}
}

/**
 * The Box API's GetCollaborationByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetCollaborationByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationByIdHeaders extends S.Opaque<
  GetCollaborationByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetCollaborationByIdHeaders", {
      description: "The Box API's GetCollaborationByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetCollaborationByIdHeaders {
  /**
   * Encoded representation of {@link GetCollaborationByIdHeaders}.
   *
   * @see {@link GetCollaborationByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetCollaborationByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetCollaborationByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationByIdQueryParams extends S.Opaque<
  GetCollaborationByIdQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("GetCollaborationByIdQueryParams", {
      description: "The Box API's GetCollaborationByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetCollaborationByIdQueryParams {
  /**
   * Encoded representation of {@link GetCollaborationByIdQueryParams}.
   *
   * @see {@link GetCollaborationByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's GetCollaborationsHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetCollaborationsHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationsHeaders extends S.Opaque<GetCollaborationsHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetCollaborationsHeaders", {
      description: "The Box API's GetCollaborationsHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetCollaborationsHeaders {
  /**
   * Encoded representation of {@link GetCollaborationsHeaders}.
   *
   * @see {@link GetCollaborationsHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The fields GetCollaborationsQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetCollaborationsQueryParamsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationsQueryParamsFields extends S.Opaque<
  GetCollaborationsQueryParamsFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CollaborationsFields.fields,
    limit: S.Finite.pipe(S.annotateKey({ description: "The maximum number of items to return per page." }), S.optional)
  }).pipe(
    $I.annotate("GetCollaborationsQueryParamsFields", {
      description:
        "The fields GetCollaborationsQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetCollaborationsQueryParamsFields {
  /**
   * Encoded representation of {@link GetCollaborationsQueryParamsFields}.
   *
   * @see {@link GetCollaborationsQueryParamsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsFields.Encoded {}
}

/**
 * The fields GetCollaborationsQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetCollaborationsQueryParamsFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationsQueryParamsFields2 extends S.Opaque<
  GetCollaborationsQueryParamsFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CollaborationsOffsetPaginatedFields.fields,
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "The offset of the item at which to begin the response. Queries with offset parameter value exceeding 10000 will be rejected with a 400 response."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetCollaborationsQueryParamsFields2", {
      description:
        "The fields GetCollaborationsQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetCollaborationsQueryParamsFields2 {
  /**
   * Encoded representation of {@link GetCollaborationsQueryParamsFields2}.
   *
   * @see {@link GetCollaborationsQueryParamsFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CollaborationsOffsetPaginatedFields.Encoded {}
}

/**
 * The Box API's GetEnterpriseMetadataTemplatesHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetEnterpriseMetadataTemplatesHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEnterpriseMetadataTemplatesHeadersInput extends S.Opaque<
  GetEnterpriseMetadataTemplatesHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetEnterpriseMetadataTemplatesHeadersInput", {
      description: "The Box API's GetEnterpriseMetadataTemplatesHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetEnterpriseMetadataTemplatesHeadersInput {
  /**
   * Encoded representation of {@link GetEnterpriseMetadataTemplatesHeadersInput}.
   *
   * @see {@link GetEnterpriseMetadataTemplatesHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The fields GetEnterpriseMetadataTemplatesQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetEnterpriseMetadataTemplatesQueryParamsFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEnterpriseMetadataTemplatesQueryParamsFields2 extends S.Opaque<
  GetEnterpriseMetadataTemplatesQueryParamsFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParamsFields.fields,
    marker: S.String.pipe(
      S.annotateKey({
        description:
          "Defines the position marker at which to begin returning results. This is used when paginating using marker-based pagination. This requires `usemarker` to be set to `true`."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetEnterpriseMetadataTemplatesQueryParamsFields2", {
      description:
        "The fields GetEnterpriseMetadataTemplatesQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetEnterpriseMetadataTemplatesQueryParamsFields2 {
  /**
   * Encoded representation of {@link GetEnterpriseMetadataTemplatesQueryParamsFields2}.
   *
   * @see {@link GetEnterpriseMetadataTemplatesQueryParamsFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEnterpriseMetadataTemplatesQueryParamsFields.Encoded {}
}

/**
 * The Box API's GetEventsHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetEventsHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEventsHeadersInput extends S.Opaque<GetEventsHeadersInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetEventsHeadersInput", {
      description: "The Box API's GetEventsHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetEventsHeadersInput {
  /**
   * Encoded representation of {@link GetEventsHeadersInput}.
   *
   * @see {@link GetEventsHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetEventsQueryParamsEventTypeField values, as box-node-sdk declares them.
 *
 * @see {@link GetEventsQueryParamsEventTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GetEventsQueryParamsEventTypeField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<GetEventsQueryParamsEventTypeFieldValues, GetEventsQueryParamsEventTypeFieldValues.Encoded> =>
      GetEventsQueryParamsEventTypeFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("GetEventsQueryParamsEventTypeField", {
    description: "The Box API's GetEventsQueryParamsEventTypeField values, as box-node-sdk declares them."
  })
)

export type GetEventsQueryParamsEventTypeField = typeof GetEventsQueryParamsEventTypeField.Type

export declare namespace GetEventsQueryParamsEventTypeField {
  /**
   * Encoded representation of {@link GetEventsQueryParamsEventTypeField}.
   *
   * @see {@link GetEventsQueryParamsEventTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = GetEventsQueryParamsEventTypeFieldValues.Encoded | string
}

/**
 * The Box API's GetEventsWithLongPollingHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetEventsWithLongPollingHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEventsWithLongPollingHeadersInput extends S.Opaque<
  GetEventsWithLongPollingHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetEventsWithLongPollingHeadersInput", {
      description: "The Box API's GetEventsWithLongPollingHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetEventsWithLongPollingHeadersInput {
  /**
   * Encoded representation of {@link GetEventsWithLongPollingHeadersInput}.
   *
   * @see {@link GetEventsWithLongPollingHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFileByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileByIdHeaders extends S.Opaque<GetFileByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields2.fields,
    ...DownloadFileHeadersFields.fields,
    xRepHints: S.String.pipe(
      S.annotateKey({
        description:
          "A header required to request specific `representations` of a file. Use this in combination with the `fields` query parameter to request a specific file representation. The general format for these representations is `X-Rep-Hints: [...]` where `[...]` is one or many hints in the format `[fileType?query]`. For example, to request a `png` representation in `32x32` as well as `64x64` pixel dimensions provide the following hints. `x-rep-hints: [jpg?dimensions=32x32][jpg?dimensions=64x64]` Additionally, a `text` representation is available for all document file types in Box using the `[extracted_text]` representation. `x-rep-hints: [extracted_text]`."
      }),
      S.optional
    ),
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileByIdHeaders", {
      description: "The Box API's GetFileByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileByIdHeaders {
  /**
   * Encoded representation of {@link GetFileByIdHeaders}.
   *
   * @see {@link GetFileByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateFileUploadSessionCommitByUrlHeadersInputFields2.Encoded,
      DownloadFileHeadersFields.Encoded,
      CancelSignRequestHeaders.Encoded {
    readonly xRepHints?: string | undefined
  }
}

/**
 * The Box API's GetFileByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFileByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileByIdQueryParams extends S.Opaque<GetFileByIdQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields,
    fields: S.String.pipe(
      S.Array,
      S.annotateKey({
        description:
          "A comma-separated list of attributes to include in the response. This can be used to request fields that are not normally returned in a standard response. Be aware that specifying this parameter will have the effect that none of the standard fields are returned in the response unless explicitly specified, instead only fields for the mini representation are returned, additional to the fields requested. Additionally this field can be used to query any metadata applied to the file by specifying the `metadata` field as well as the scope and key of the template to retrieve, for example `?fields=metadata.enterprise_12345.contractTemplate`."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetFileByIdQueryParams", {
      description: "The Box API's GetFileByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileByIdQueryParams {
  /**
   * Encoded representation of {@link GetFileByIdQueryParams}.
   *
   * @see {@link GetFileByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's GetFileCollaborationsHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileCollaborationsHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileCollaborationsHeaders extends S.Opaque<
  GetFileCollaborationsHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileCollaborationsHeaders", {
      description: "The Box API's GetFileCollaborationsHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileCollaborationsHeaders {
  /**
   * Encoded representation of {@link GetFileCollaborationsHeaders}.
   *
   * @see {@link GetFileCollaborationsHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFileThumbnailUrlHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileThumbnailUrlHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileThumbnailUrlHeaders extends S.Opaque<
  GetFileThumbnailUrlHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileThumbnailUrlHeaders", {
      description: "The Box API's GetFileThumbnailUrlHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileThumbnailUrlHeaders {
  /**
   * Encoded representation of {@link GetFileThumbnailUrlHeaders}.
   *
   * @see {@link GetFileThumbnailUrlHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFileThumbnailUrlQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFileThumbnailUrlQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileThumbnailUrlQueryParams extends S.Opaque<
  GetFileThumbnailUrlQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetFileThumbnailByIdQueryParams.fields
  }).pipe(
    $I.annotate("GetFileThumbnailUrlQueryParams", {
      description: "The Box API's GetFileThumbnailUrlQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileThumbnailUrlQueryParams {
  /**
   * Encoded representation of {@link GetFileThumbnailUrlQueryParams}.
   *
   * @see {@link GetFileThumbnailUrlQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetFileThumbnailByIdQueryParams.Encoded {}
}

/**
 * The Box API's GetFileUploadSessionByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionByIdHeaders extends S.Opaque<
  GetFileUploadSessionByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileUploadSessionByIdHeaders", {
      description: "The Box API's GetFileUploadSessionByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionByIdHeaders {
  /**
   * Encoded representation of {@link GetFileUploadSessionByIdHeaders}.
   *
   * @see {@link GetFileUploadSessionByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFileUploadSessionByUrlHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionByUrlHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionByUrlHeaders extends S.Opaque<
  GetFileUploadSessionByUrlHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileUploadSessionByUrlHeaders", {
      description: "The Box API's GetFileUploadSessionByUrlHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionByUrlHeaders {
  /**
   * Encoded representation of {@link GetFileUploadSessionByUrlHeaders}.
   *
   * @see {@link GetFileUploadSessionByUrlHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFileUploadSessionPartsByUrlHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionPartsByUrlHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionPartsByUrlHeaders extends S.Opaque<
  GetFileUploadSessionPartsByUrlHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileUploadSessionPartsByUrlHeaders", {
      description: "The Box API's GetFileUploadSessionPartsByUrlHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionPartsByUrlHeaders {
  /**
   * Encoded representation of {@link GetFileUploadSessionPartsByUrlHeaders}.
   *
   * @see {@link GetFileUploadSessionPartsByUrlHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFileUploadSessionPartsHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionPartsHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionPartsHeaders extends S.Opaque<
  GetFileUploadSessionPartsHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFileUploadSessionPartsHeaders", {
      description: "The Box API's GetFileUploadSessionPartsHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionPartsHeaders {
  /**
   * Encoded representation of {@link GetFileUploadSessionPartsHeaders}.
   *
   * @see {@link GetFileUploadSessionPartsHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFilesUnderRetentionPolicyAssignmentHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFilesUnderRetentionPolicyAssignmentHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFilesUnderRetentionPolicyAssignmentHeaders extends S.Opaque<
  GetFilesUnderRetentionPolicyAssignmentHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFilesUnderRetentionPolicyAssignmentHeaders", {
      description: "The Box API's GetFilesUnderRetentionPolicyAssignmentHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFilesUnderRetentionPolicyAssignmentHeaders {
  /**
   * Encoded representation of {@link GetFilesUnderRetentionPolicyAssignmentHeaders}.
   *
   * @see {@link GetFilesUnderRetentionPolicyAssignmentHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFolderByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderByIdHeaders extends S.Opaque<GetFolderByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlHeadersInputFields2.fields,
    ...DownloadFileHeadersFields.fields,
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFolderByIdHeaders", {
      description: "The Box API's GetFolderByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderByIdHeaders {
  /**
   * Encoded representation of {@link GetFolderByIdHeaders}.
   *
   * @see {@link GetFolderByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateFileUploadSessionCommitByUrlHeadersInputFields2.Encoded,
      DownloadFileHeadersFields.Encoded,
      CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFolderCollaborationsHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderCollaborationsHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderCollaborationsHeaders extends S.Opaque<
  GetFolderCollaborationsHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFolderCollaborationsHeaders", {
      description: "The Box API's GetFolderCollaborationsHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderCollaborationsHeaders {
  /**
   * Encoded representation of {@link GetFolderCollaborationsHeaders}.
   *
   * @see {@link GetFolderCollaborationsHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFolderItemsHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderItemsHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderItemsHeaders extends S.Opaque<GetFolderItemsHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DownloadFileHeadersFields.fields,
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFolderItemsHeaders", {
      description: "The Box API's GetFolderItemsHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderItemsHeaders {
  /**
   * Encoded representation of {@link GetFolderItemsHeaders}.
   *
   * @see {@link GetFolderItemsHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends DownloadFileHeadersFields.Encoded, CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFolderMetadataByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderMetadataByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderMetadataByIdHeaders extends S.Opaque<
  GetFolderMetadataByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFolderMetadataByIdHeaders", {
      description: "The Box API's GetFolderMetadataByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderMetadataByIdHeaders {
  /**
   * Encoded representation of {@link GetFolderMetadataByIdHeaders}.
   *
   * @see {@link GetFolderMetadataByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetFolderMetadataHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderMetadataHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderMetadataHeaders extends S.Opaque<GetFolderMetadataHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetFolderMetadataHeaders", {
      description: "The Box API's GetFolderMetadataHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderMetadataHeaders {
  /**
   * Encoded representation of {@link GetFolderMetadataHeaders}.
   *
   * @see {@link GetFolderMetadataHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetGlobalMetadataTemplatesHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetGlobalMetadataTemplatesHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetGlobalMetadataTemplatesHeadersInput extends S.Opaque<
  GetGlobalMetadataTemplatesHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetGlobalMetadataTemplatesHeadersInput", {
      description: "The Box API's GetGlobalMetadataTemplatesHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetGlobalMetadataTemplatesHeadersInput {
  /**
   * Encoded representation of {@link GetGlobalMetadataTemplatesHeadersInput}.
   *
   * @see {@link GetGlobalMetadataTemplatesHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetGroupCollaborationsHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetGroupCollaborationsHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetGroupCollaborationsHeaders extends S.Opaque<
  GetGroupCollaborationsHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetGroupCollaborationsHeaders", {
      description: "The Box API's GetGroupCollaborationsHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetGroupCollaborationsHeaders {
  /**
   * Encoded representation of {@link GetGroupCollaborationsHeaders}.
   *
   * @see {@link GetGroupCollaborationsHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetMetadataCascadePoliciesHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataCascadePoliciesHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataCascadePoliciesHeaders extends S.Opaque<
  GetMetadataCascadePoliciesHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetMetadataCascadePoliciesHeaders", {
      description: "The Box API's GetMetadataCascadePoliciesHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataCascadePoliciesHeaders {
  /**
   * Encoded representation of {@link GetMetadataCascadePoliciesHeaders}.
   *
   * @see {@link GetMetadataCascadePoliciesHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetMetadataCascadePolicyByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataCascadePolicyByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataCascadePolicyByIdHeaders extends S.Opaque<
  GetMetadataCascadePolicyByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetMetadataCascadePolicyByIdHeaders", {
      description: "The Box API's GetMetadataCascadePolicyByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataCascadePolicyByIdHeaders {
  /**
   * Encoded representation of {@link GetMetadataCascadePolicyByIdHeaders}.
   *
   * @see {@link GetMetadataCascadePolicyByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetMetadataTemplateByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataTemplateByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataTemplateByIdHeaders extends S.Opaque<
  GetMetadataTemplateByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetMetadataTemplateByIdHeaders", {
      description: "The Box API's GetMetadataTemplateByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataTemplateByIdHeaders {
  /**
   * Encoded representation of {@link GetMetadataTemplateByIdHeaders}.
   *
   * @see {@link GetMetadataTemplateByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetMetadataTemplateHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataTemplateHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataTemplateHeaders extends S.Opaque<
  GetMetadataTemplateHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetMetadataTemplateHeaders", {
      description: "The Box API's GetMetadataTemplateHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataTemplateHeaders {
  /**
   * Encoded representation of {@link GetMetadataTemplateHeaders}.
   *
   * @see {@link GetMetadataTemplateHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetMetadataTemplatesByInstanceIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataTemplatesByInstanceIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataTemplatesByInstanceIdHeaders extends S.Opaque<
  GetMetadataTemplatesByInstanceIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetMetadataTemplatesByInstanceIdHeaders", {
      description: "The Box API's GetMetadataTemplatesByInstanceIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataTemplatesByInstanceIdHeaders {
  /**
   * Encoded representation of {@link GetMetadataTemplatesByInstanceIdHeaders}.
   *
   * @see {@link GetMetadataTemplatesByInstanceIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetRetentionPoliciesHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPoliciesHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPoliciesHeadersInput extends S.Opaque<
  GetRetentionPoliciesHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetRetentionPoliciesHeadersInput", {
      description: "The Box API's GetRetentionPoliciesHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPoliciesHeadersInput {
  /**
   * Encoded representation of {@link GetRetentionPoliciesHeadersInput}.
   *
   * @see {@link GetRetentionPoliciesHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The fields GetRetentionPoliciesQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetRetentionPoliciesQueryParamsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPoliciesQueryParamsFields extends S.Opaque<
  GetRetentionPoliciesQueryParamsFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParamsFields.fields,
    marker: S.String.pipe(
      S.annotateKey({
        description:
          "Defines the position marker at which to begin returning results. This is used when paginating using marker-based pagination."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("GetRetentionPoliciesQueryParamsFields", {
      description:
        "The fields GetRetentionPoliciesQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetRetentionPoliciesQueryParamsFields {
  /**
   * Encoded representation of {@link GetRetentionPoliciesQueryParamsFields}.
   *
   * @see {@link GetRetentionPoliciesQueryParamsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEnterpriseMetadataTemplatesQueryParamsFields.Encoded {}
}

/**
 * The Box API's GetRetentionPolicyAssignmentByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyAssignmentByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyAssignmentByIdHeaders extends S.Opaque<
  GetRetentionPolicyAssignmentByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetRetentionPolicyAssignmentByIdHeaders", {
      description: "The Box API's GetRetentionPolicyAssignmentByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyAssignmentByIdHeaders {
  /**
   * Encoded representation of {@link GetRetentionPolicyAssignmentByIdHeaders}.
   *
   * @see {@link GetRetentionPolicyAssignmentByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetRetentionPolicyAssignmentByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyAssignmentByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyAssignmentByIdQueryParams extends S.Opaque<
  GetRetentionPolicyAssignmentByIdQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("GetRetentionPolicyAssignmentByIdQueryParams", {
      description: "The Box API's GetRetentionPolicyAssignmentByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyAssignmentByIdQueryParams {
  /**
   * Encoded representation of {@link GetRetentionPolicyAssignmentByIdQueryParams}.
   *
   * @see {@link GetRetentionPolicyAssignmentByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's GetRetentionPolicyAssignmentsHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyAssignmentsHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyAssignmentsHeaders extends S.Opaque<
  GetRetentionPolicyAssignmentsHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetRetentionPolicyAssignmentsHeaders", {
      description: "The Box API's GetRetentionPolicyAssignmentsHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyAssignmentsHeaders {
  /**
   * Encoded representation of {@link GetRetentionPolicyAssignmentsHeaders}.
   *
   * @see {@link GetRetentionPolicyAssignmentsHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetRetentionPolicyByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyByIdHeaders extends S.Opaque<
  GetRetentionPolicyByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetRetentionPolicyByIdHeaders", {
      description: "The Box API's GetRetentionPolicyByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyByIdHeaders {
  /**
   * Encoded representation of {@link GetRetentionPolicyByIdHeaders}.
   *
   * @see {@link GetRetentionPolicyByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetRetentionPolicyByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyByIdQueryParams extends S.Opaque<
  GetRetentionPolicyByIdQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("GetRetentionPolicyByIdQueryParams", {
      description: "The Box API's GetRetentionPolicyByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyByIdQueryParams {
  /**
   * Encoded representation of {@link GetRetentionPolicyByIdQueryParams}.
   *
   * @see {@link GetRetentionPolicyByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's GetSignRequestByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetSignRequestByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignRequestByIdHeaders extends S.Opaque<GetSignRequestByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetSignRequestByIdHeaders", {
      description: "The Box API's GetSignRequestByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignRequestByIdHeaders {
  /**
   * Encoded representation of {@link GetSignRequestByIdHeaders}.
   *
   * @see {@link GetSignRequestByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetSignRequestsHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetSignRequestsHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignRequestsHeadersInput extends S.Opaque<
  GetSignRequestsHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetSignRequestsHeadersInput", {
      description: "The Box API's GetSignRequestsHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignRequestsHeadersInput {
  /**
   * Encoded representation of {@link GetSignRequestsHeadersInput}.
   *
   * @see {@link GetSignRequestsHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetSignTemplateByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetSignTemplateByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignTemplateByIdHeaders extends S.Opaque<
  GetSignTemplateByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetSignTemplateByIdHeaders", {
      description: "The Box API's GetSignTemplateByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignTemplateByIdHeaders {
  /**
   * Encoded representation of {@link GetSignTemplateByIdHeaders}.
   *
   * @see {@link GetSignTemplateByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetSignTemplatesHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetSignTemplatesHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetSignTemplatesHeadersInput extends S.Opaque<
  GetSignTemplatesHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetSignTemplatesHeadersInput", {
      description: "The Box API's GetSignTemplatesHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetSignTemplatesHeadersInput {
  /**
   * Encoded representation of {@link GetSignTemplatesHeadersInput}.
   *
   * @see {@link GetSignTemplatesHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetUserByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetUserByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUserByIdHeaders extends S.Opaque<GetUserByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetUserByIdHeaders", {
      description: "The Box API's GetUserByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUserByIdHeaders {
  /**
   * Encoded representation of {@link GetUserByIdHeaders}.
   *
   * @see {@link GetUserByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetUserByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetUserByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUserByIdQueryParams extends S.Opaque<GetUserByIdQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("GetUserByIdQueryParams", {
      description: "The Box API's GetUserByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUserByIdQueryParams {
  /**
   * Encoded representation of {@link GetUserByIdQueryParams}.
   *
   * @see {@link GetUserByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's GetUserMeHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetUserMeHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUserMeHeadersInput extends S.Opaque<GetUserMeHeadersInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetUserMeHeadersInput", {
      description: "The Box API's GetUserMeHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUserMeHeadersInput {
  /**
   * Encoded representation of {@link GetUserMeHeadersInput}.
   *
   * @see {@link GetUserMeHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetUserMeQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetUserMeQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUserMeQueryParams extends S.Opaque<GetUserMeQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("GetUserMeQueryParams", {
      description: "The Box API's GetUserMeQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUserMeQueryParams {
  /**
   * Encoded representation of {@link GetUserMeQueryParams}.
   *
   * @see {@link GetUserMeQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's GetUsersHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetUsersHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetUsersHeadersInput extends S.Opaque<GetUsersHeadersInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetUsersHeadersInput", {
      description: "The Box API's GetUsersHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetUsersHeadersInput {
  /**
   * Encoded representation of {@link GetUsersHeadersInput}.
   *
   * @see {@link GetUsersHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetWebhookByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetWebhookByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetWebhookByIdHeaders extends S.Opaque<GetWebhookByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetWebhookByIdHeaders", {
      description: "The Box API's GetWebhookByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetWebhookByIdHeaders {
  /**
   * Encoded representation of {@link GetWebhookByIdHeaders}.
   *
   * @see {@link GetWebhookByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetWebhooksHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link GetWebhooksHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetWebhooksHeadersInput extends S.Opaque<GetWebhooksHeadersInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetWebhooksHeadersInput", {
      description: "The Box API's GetWebhooksHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetWebhooksHeadersInput {
  /**
   * Encoded representation of {@link GetWebhooksHeadersInput}.
   *
   * @see {@link GetWebhooksHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's GetZipDownloadStatusHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetZipDownloadStatusHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetZipDownloadStatusHeaders extends S.Opaque<
  GetZipDownloadStatusHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("GetZipDownloadStatusHeaders", {
      description: "The Box API's GetZipDownloadStatusHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetZipDownloadStatusHeaders {
  /**
   * Encoded representation of {@link GetZipDownloadStatusHeaders}.
   *
   * @see {@link GetZipDownloadStatusHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's MetadataBase record, as box-node-sdk declares it.
 *
 * @see {@link MetadataBase.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataBase extends S.Opaque<MetadataBase, { readonly brand: unique symbol }>()(
  S.Struct({
    parent: S.String.pipe(
      S.annotateKey({
        description:
          "The identifier of the item that this metadata instance has been attached to. This combines the `type` and the `id` of the parent in the form `{type}_{id}`."
      }),
      S.optional
    ),
    template: S.String.pipe(S.annotateKey({ description: "The name of the template." }), S.optional),
    ...MetadataBaseFields.fields,
    scope: S.String.pipe(
      S.annotateKey({
        description:
          "An ID for the scope in which this template has been applied. This will be `enterprise_{enterprise_id}` for templates defined for use in this enterprise, and `global` for general templates that are available to all enterprises using Box."
      }),
      S.optional
    ),
    version: S.Finite.pipe(
      S.annotateKey({
        description:
          "The version of the metadata instance. This version starts at 0 and increases every time a user-defined property is modified."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("MetadataBase", { description: "The Box API's MetadataBase record, as box-node-sdk declares it." })
  )
) {}

export declare namespace MetadataBase {
  /**
   * Encoded representation of {@link MetadataBase}.
   *
   * @see {@link MetadataBase} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends MetadataBaseFields.Encoded {
    readonly parent?: string | undefined
    readonly template?: string | undefined
    readonly version?: number | undefined
  }
}

/**
 * The Box API's MetadataCascadePolicyOwnerEnterpriseField record, as box-node-sdk declares it.
 *
 * @see {@link MetadataCascadePolicyOwnerEnterpriseField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataCascadePolicyOwnerEnterpriseField extends S.Opaque<
  MetadataCascadePolicyOwnerEnterpriseField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        MetadataCascadePolicyOwnerEnterpriseTypeField,
        MetadataCascadePolicyOwnerEnterpriseTypeField.Encoded
      > => MetadataCascadePolicyOwnerEnterpriseTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `enterprise`." }), S.optional),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The ID of the enterprise that owns the policy." }), S.optional)
  }).pipe(
    $I.annotate("MetadataCascadePolicyOwnerEnterpriseField", {
      description: "The Box API's MetadataCascadePolicyOwnerEnterpriseField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataCascadePolicyOwnerEnterpriseField {
  /**
   * Encoded representation of {@link MetadataCascadePolicyOwnerEnterpriseField}.
   *
   * @see {@link MetadataCascadePolicyOwnerEnterpriseField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type?: MetadataCascadePolicyOwnerEnterpriseTypeField.Encoded | undefined
  }
}

/**
 * The Box API's MetadataCascadePolicyParentField record, as box-node-sdk declares it.
 *
 * @see {@link MetadataCascadePolicyParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataCascadePolicyParentField extends S.Opaque<
  MetadataCascadePolicyParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<MetadataCascadePolicyParentTypeField, MetadataCascadePolicyParentTypeField.Encoded> =>
        MetadataCascadePolicyParentTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `folder`." }), S.optional),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The ID of the folder the policy is applied to." }), S.optional)
  }).pipe(
    $I.annotate("MetadataCascadePolicyParentField", {
      description: "The Box API's MetadataCascadePolicyParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataCascadePolicyParentField {
  /**
   * Encoded representation of {@link MetadataCascadePolicyParentField}.
   *
   * @see {@link MetadataCascadePolicyParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type?: MetadataCascadePolicyParentTypeField.Encoded | undefined
  }
}

/**
 * The Box API's MetadataTemplateFieldsOptionsField record, as box-node-sdk declares it.
 *
 * @see {@link MetadataTemplateFieldsOptionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataTemplateFieldsOptionsField extends S.Opaque<
  MetadataTemplateFieldsOptionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...MetadataTemplateFieldsFieldFields.fields,
    key: S.String.pipe(
      S.annotateKey({
        description:
          "The text value of the option. This represents both the display name of the option and the internal key used when updating templates."
      })
    ),
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The internal unique identifier of the option." }), S.optional)
  }).pipe(
    $I.annotate("MetadataTemplateFieldsOptionsField", {
      description: "The Box API's MetadataTemplateFieldsOptionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace MetadataTemplateFieldsOptionsField {
  /**
   * Encoded representation of {@link MetadataTemplateFieldsOptionsField}.
   *
   * @see {@link MetadataTemplateFieldsOptionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends MetadataTemplateFieldsFieldFields.Encoded, PreflightFileUploadCheckRequestBodyParentField.Encoded {}
}

/**
 * The Box API's PreflightFileUploadCheckHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link PreflightFileUploadCheckHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PreflightFileUploadCheckHeadersInput extends S.Opaque<
  PreflightFileUploadCheckHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("PreflightFileUploadCheckHeadersInput", {
      description: "The Box API's PreflightFileUploadCheckHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace PreflightFileUploadCheckHeadersInput {
  /**
   * Encoded representation of {@link PreflightFileUploadCheckHeadersInput}.
   *
   * @see {@link PreflightFileUploadCheckHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's PreflightFileUploadCheckRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link PreflightFileUploadCheckRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PreflightFileUploadCheckRequestBody extends S.Opaque<
  PreflightFileUploadCheckRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.annotateKey({ description: "The name for the file." }), S.optional),
    ...FileFields5.fields,
    size: S.Finite.pipe(S.annotateKey({ description: "The size of the file in bytes." }), S.optional),
    parent: S.suspend(
      (): S.ConstraintCodec<
        PreflightFileUploadCheckRequestBodyParentField,
        PreflightFileUploadCheckRequestBodyParentField.Encoded
      > => PreflightFileUploadCheckRequestBodyParentField
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("PreflightFileUploadCheckRequestBody", {
      description: "The Box API's PreflightFileUploadCheckRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace PreflightFileUploadCheckRequestBody {
  /**
   * Encoded representation of {@link PreflightFileUploadCheckRequestBody}.
   *
   * @see {@link PreflightFileUploadCheckRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventSourceClassificationField.Encoded, FileFields5.Encoded {
    readonly parent?: PreflightFileUploadCheckRequestBodyParentField.Encoded | undefined
  }
}

/**
 * The Box API's RealtimeServer record, as box-node-sdk declares it.
 *
 * @see {@link RealtimeServer.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RealtimeServer extends S.Opaque<RealtimeServer, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventFields3.fields,
    type: S.String.pipe(S.annotateKey({ description: "The value will always be `realtime_server`." }), S.optional),
    ...FileFullRepresentationsEntriesInfoField.fields,
    url: S.String.pipe(S.annotateKey({ description: "The URL for the server." }), S.optional),
    ttl: S.String.pipe(
      S.annotateKey({ description: "The time in minutes for which this server is available." }),
      S.optional
    ),
    maxRetries: S.String.pipe(
      S.annotateKey({
        description:
          "The maximum number of retries this server will allow before a new long poll should be started by getting a [new list of server](https://developer.box.com/reference/options-events)."
      }),
      S.optional
    ),
    retryTimeout: S.Finite.pipe(
      S.annotateKey({
        description:
          "The maximum number of seconds without a response after which you should retry the long poll connection. This helps to overcome network issues where the long poll looks to be working but no packages are coming through."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("RealtimeServer", { description: "The Box API's RealtimeServer record, as box-node-sdk declares it." })
  )
) {}

export declare namespace RealtimeServer {
  /**
   * Encoded representation of {@link RealtimeServer}.
   *
   * @see {@link RealtimeServer} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventFields3.Encoded, FileFullRepresentationsEntriesInfoField.Encoded {
    readonly ttl?: string | undefined
    readonly maxRetries?: string | undefined
    readonly retryTimeout?: number | undefined
  }
}

/**
 * The Box API's ResendSignRequestHeaders record, as box-node-sdk declares it.
 *
 * @see {@link ResendSignRequestHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ResendSignRequestHeaders extends S.Opaque<ResendSignRequestHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("ResendSignRequestHeaders", {
      description: "The Box API's ResendSignRequestHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ResendSignRequestHeaders {
  /**
   * Encoded representation of {@link ResendSignRequestHeaders}.
   *
   * @see {@link ResendSignRequestHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's RetentionPolicyAssignmentAssignedToField record, as box-node-sdk declares it.
 *
 * @see {@link RetentionPolicyAssignmentAssignedToField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RetentionPolicyAssignmentAssignedToField extends S.Opaque<
  RetentionPolicyAssignmentAssignedToField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...RetentionPolicyAssignmentAssignedToFieldFields.fields,
    id: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The ID of the folder, enterprise, or metadata template the policy is assigned to. Set to null or omit when type is set to enterprise."
      }),
      S.optional
    ),
    type: S.suspend(
      (): S.ConstraintCodec<
        RetentionPolicyAssignmentAssignedToTypeField,
        RetentionPolicyAssignmentAssignedToTypeField.Encoded
      > => RetentionPolicyAssignmentAssignedToTypeField
    ).pipe(S.annotateKey({ description: "The type of resource the policy is assigned to." }), S.optional)
  }).pipe(
    $I.annotate("RetentionPolicyAssignmentAssignedToField", {
      description: "The Box API's RetentionPolicyAssignmentAssignedToField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace RetentionPolicyAssignmentAssignedToField {
  /**
   * Encoded representation of {@link RetentionPolicyAssignmentAssignedToField}.
   *
   * @see {@link RetentionPolicyAssignmentAssignedToField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends RetentionPolicyAssignmentAssignedToFieldFields.Encoded {
    readonly type?: RetentionPolicyAssignmentAssignedToTypeField.Encoded | undefined
  }
}

/**
 * The Box API's RetentionPolicyMaxExtensionLengthResponse values, as box-node-sdk declares them.
 *
 * @see {@link RetentionPolicyMaxExtensionLengthResponse.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RetentionPolicyMaxExtensionLengthResponse = S.Union([
  S.suspend(
    (): S.ConstraintCodec<
      RetentionPolicyMaxExtensionLengthResponseEnum,
      RetentionPolicyMaxExtensionLengthResponseEnum.Encoded
    > => RetentionPolicyMaxExtensionLengthResponseEnum
  ),
  S.String
]).pipe(
  $I.annotate("RetentionPolicyMaxExtensionLengthResponse", {
    description: "The Box API's RetentionPolicyMaxExtensionLengthResponse values, as box-node-sdk declares them."
  })
)

export type RetentionPolicyMaxExtensionLengthResponse = typeof RetentionPolicyMaxExtensionLengthResponse.Type

export declare namespace RetentionPolicyMaxExtensionLengthResponse {
  /**
   * Encoded representation of {@link RetentionPolicyMaxExtensionLengthResponse}.
   *
   * @see {@link RetentionPolicyMaxExtensionLengthResponse} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = RetentionPolicyMaxExtensionLengthResponseEnum.Encoded | string
}

/**
 * The Box API's SharedLinkOtpAllowlistEntryWritable record, as box-node-sdk declares it.
 *
 * @see {@link SharedLinkOtpAllowlistEntryWritable.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SharedLinkOtpAllowlistEntryWritable extends S.Opaque<
  SharedLinkOtpAllowlistEntryWritable,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        SharedLinkOtpAllowlistEntryWritableTypeField,
        SharedLinkOtpAllowlistEntryWritableTypeField.Encoded
      > => SharedLinkOtpAllowlistEntryWritableTypeField
    ).pipe(
      S.annotateKey({
        description:
          "The kind of allowlist entry. * `email` - The entry matches a single email address. * `domain` - The entry matches every email address under the given domain."
      })
    ),
    ...SharedLinkOtpAllowlistEntryFields.fields
  }).pipe(
    $I.annotate("SharedLinkOtpAllowlistEntryWritable", {
      description: "The Box API's SharedLinkOtpAllowlistEntryWritable record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SharedLinkOtpAllowlistEntryWritable {
  /**
   * Encoded representation of {@link SharedLinkOtpAllowlistEntryWritable}.
   *
   * @see {@link SharedLinkOtpAllowlistEntryWritable} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends SharedLinkOtpAllowlistEntryFields.Encoded {
    readonly type: SharedLinkOtpAllowlistEntryWritableTypeField.Encoded
  }
}

/**
 * The Box API's SharedLinkOtpWritableNone record, as box-node-sdk declares it.
 *
 * @see {@link SharedLinkOtpWritableNone.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SharedLinkOtpWritableNone extends S.Opaque<SharedLinkOtpWritableNone, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: S.suspend(
      (): S.ConstraintCodec<SharedLinkOtpWritableNoneModeField, SharedLinkOtpWritableNoneModeField.Encoded> =>
        SharedLinkOtpWritableNoneModeField
    ).pipe(S.annotateKey({ description: "Set to `none` to disable OTP enforcement for the shared link." }))
  }).pipe(
    $I.annotate("SharedLinkOtpWritableNone", {
      description: "The Box API's SharedLinkOtpWritableNone record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SharedLinkOtpWritableNone {
  /**
   * Encoded representation of {@link SharedLinkOtpWritableNone}.
   *
   * @see {@link SharedLinkOtpWritableNone} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mode: SharedLinkOtpWritableNoneModeField.Encoded
  }
}

/**
 * The Box API's SharedLinkOtpWritableOpen record, as box-node-sdk declares it.
 *
 * @see {@link SharedLinkOtpWritableOpen.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SharedLinkOtpWritableOpen extends S.Opaque<SharedLinkOtpWritableOpen, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: S.suspend(
      (): S.ConstraintCodec<SharedLinkOtpWritableOpenModeField, SharedLinkOtpWritableOpenModeField.Encoded> =>
        SharedLinkOtpWritableOpenModeField
    ).pipe(
      S.annotateKey({
        description:
          "Set to `open` to allow any anonymous recipient to request a one-time-passcode to any email address."
      })
    )
  }).pipe(
    $I.annotate("SharedLinkOtpWritableOpen", {
      description: "The Box API's SharedLinkOtpWritableOpen record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SharedLinkOtpWritableOpen {
  /**
   * Encoded representation of {@link SharedLinkOtpWritableOpen}.
   *
   * @see {@link SharedLinkOtpWritableOpen} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mode: SharedLinkOtpWritableOpenModeField.Encoded
  }
}

/**
 * The Box API's SignRequestPrefillTag record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestPrefillTag.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestPrefillTag extends S.Opaque<SignRequestPrefillTag, { readonly brand: unique symbol }>()(
  S.Struct({
    documentTagId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description: "This references the ID of a specific tag contained in a file of the signature request."
      }),
      S.optional
    ),
    textValue: S.String.pipe(S.NullOr, S.annotateKey({ description: "Text prefill value." }), S.optional),
    checkboxValue: S.Boolean.pipe(S.NullOr, S.annotateKey({ description: "Checkbox prefill value." }), S.optional),
    dateValue: S.suspend((): S.ConstraintCodec<BoxSdkDate, BoxSdkDate.Encoded> => BoxSdkDate).pipe(
      S.NullOr,
      S.annotateKey({ description: "Date prefill value." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestPrefillTag", {
      description: "The Box API's SignRequestPrefillTag record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestPrefillTag {
  /**
   * Encoded representation of {@link SignRequestPrefillTag}.
   *
   * @see {@link SignRequestPrefillTag} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly documentTagId?: string | null | undefined
    readonly textValue?: string | null | undefined
    readonly checkboxValue?: boolean | null | undefined
    readonly dateValue?: BoxSdkDate.Encoded | null | undefined
  }
}

/**
 * The Box API's SignRequestSignerAttachment record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerAttachment.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerAttachment extends S.Opaque<
  SignRequestSignerAttachment,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...RetentionPolicyAssignmentAssignedToFieldFields.fields,
    id: S.String.pipe(S.NullOr, S.annotateKey({ description: "Identifier of the attachment file." }), S.optional),
    ...SignRequestSignerAttachmentFields.fields,
    name: S.String.pipe(S.NullOr, S.annotateKey({ description: "Display name of the attachment file." }), S.optional)
  }).pipe(
    $I.annotate("SignRequestSignerAttachment", {
      description: "The Box API's SignRequestSignerAttachment record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerAttachment {
  /**
   * Encoded representation of {@link SignRequestSignerAttachment}.
   *
   * @see {@link SignRequestSignerAttachment} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends RetentionPolicyAssignmentAssignedToFieldFields.Encoded, SignRequestSignerAttachmentFields.Encoded {}
}

/**
 * The Box API's SignRequestSignerInputContentTypeField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestSignerInputContentTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestSignerInputContentTypeField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<
      SignRequestSignerInputContentTypeFieldValues,
      SignRequestSignerInputContentTypeFieldValues.Encoded
    > => SignRequestSignerInputContentTypeFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("SignRequestSignerInputContentTypeField", {
    description: "The Box API's SignRequestSignerInputContentTypeField values, as box-node-sdk declares them."
  })
)

export type SignRequestSignerInputContentTypeField = typeof SignRequestSignerInputContentTypeField.Type

export declare namespace SignRequestSignerInputContentTypeField {
  /**
   * Encoded representation of {@link SignRequestSignerInputContentTypeField}.
   *
   * @see {@link SignRequestSignerInputContentTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignRequestSignerInputContentTypeFieldValues.Encoded | string
}

/**
 * The Box API's SignRequestSignerInputCustomValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputCustomValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputCustomValidation extends S.Opaque<
  SignRequestSignerInputCustomValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputCustomValidationValidationTypeField,
        SignRequestSignerInputCustomValidationValidationTypeField.Encoded
      > => SignRequestSignerInputCustomValidationValidationTypeField
    ).pipe(
      S.annotateKey({
        description:
          "Defines the validation format for the text input as custom. A custom regular expression is used for validation."
      })
    ),
    customRegex: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "Regular expression used for validation." }),
      S.optional
    ),
    customErrorMessage: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "Error message shown if input fails custom regular expression validation." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputCustomValidation", {
      description: "The Box API's SignRequestSignerInputCustomValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputCustomValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputCustomValidation}.
   *
   * @see {@link SignRequestSignerInputCustomValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType: SignRequestSignerInputCustomValidationValidationTypeField.Encoded
    readonly customRegex?: string | null | undefined
    readonly customErrorMessage?: string | null | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputDateAsiaValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputDateAsiaValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputDateAsiaValidation extends S.Opaque<
  SignRequestSignerInputDateAsiaValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputDateAsiaValidationValidationTypeField,
        SignRequestSignerInputDateAsiaValidationValidationTypeField.Encoded
      > => SignRequestSignerInputDateAsiaValidationValidationTypeField
    ).pipe(
      S.annotateKey({ description: "Validates that the text input uses the Asian date format `YYYY/MM/DD`." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputDateAsiaValidation", {
      description: "The Box API's SignRequestSignerInputDateAsiaValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputDateAsiaValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateAsiaValidation}.
   *
   * @see {@link SignRequestSignerInputDateAsiaValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType?: SignRequestSignerInputDateAsiaValidationValidationTypeField.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputDateEuValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputDateEuValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputDateEuValidation extends S.Opaque<
  SignRequestSignerInputDateEuValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputDateEuValidationValidationTypeField,
        SignRequestSignerInputDateEuValidationValidationTypeField.Encoded
      > => SignRequestSignerInputDateEuValidationValidationTypeField
    ).pipe(
      S.annotateKey({ description: "Validates that the text input uses the European date format `DD/MM/YYYY`." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputDateEuValidation", {
      description: "The Box API's SignRequestSignerInputDateEuValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputDateEuValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateEuValidation}.
   *
   * @see {@link SignRequestSignerInputDateEuValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType?: SignRequestSignerInputDateEuValidationValidationTypeField.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputDateIsoValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputDateIsoValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputDateIsoValidation extends S.Opaque<
  SignRequestSignerInputDateIsoValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputDateIsoValidationValidationTypeField,
        SignRequestSignerInputDateIsoValidationValidationTypeField.Encoded
      > => SignRequestSignerInputDateIsoValidationValidationTypeField
    ).pipe(
      S.annotateKey({ description: "Validates that the text input uses the ISO date format `YYYY-MM-DD`." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputDateIsoValidation", {
      description: "The Box API's SignRequestSignerInputDateIsoValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputDateIsoValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateIsoValidation}.
   *
   * @see {@link SignRequestSignerInputDateIsoValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType?: SignRequestSignerInputDateIsoValidationValidationTypeField.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputDateUsValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputDateUsValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputDateUsValidation extends S.Opaque<
  SignRequestSignerInputDateUsValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputDateUsValidationValidationTypeField,
        SignRequestSignerInputDateUsValidationValidationTypeField.Encoded
      > => SignRequestSignerInputDateUsValidationValidationTypeField
    ).pipe(
      S.annotateKey({ description: "Validates that the text input uses the US date format `MM/DD/YYYY`." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputDateUsValidation", {
      description: "The Box API's SignRequestSignerInputDateUsValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputDateUsValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputDateUsValidation}.
   *
   * @see {@link SignRequestSignerInputDateUsValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType?: SignRequestSignerInputDateUsValidationValidationTypeField.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputEmailValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputEmailValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputEmailValidation extends S.Opaque<
  SignRequestSignerInputEmailValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputEmailValidationValidationTypeField,
        SignRequestSignerInputEmailValidationValidationTypeField.Encoded
      > => SignRequestSignerInputEmailValidationValidationTypeField
    ).pipe(S.annotateKey({ description: "Validates that the text input is an email address." }))
  }).pipe(
    $I.annotate("SignRequestSignerInputEmailValidation", {
      description: "The Box API's SignRequestSignerInputEmailValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputEmailValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputEmailValidation}.
   *
   * @see {@link SignRequestSignerInputEmailValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType: SignRequestSignerInputEmailValidationValidationTypeField.Encoded
  }
}

/**
 * The Box API's SignRequestSignerInputNumberWithCommaValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputNumberWithCommaValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputNumberWithCommaValidation extends S.Opaque<
  SignRequestSignerInputNumberWithCommaValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputNumberWithCommaValidationValidationTypeField,
        SignRequestSignerInputNumberWithCommaValidationValidationTypeField.Encoded
      > => SignRequestSignerInputNumberWithCommaValidationValidationTypeField
    ).pipe(
      S.annotateKey({
        description:
          "Validates that the text input uses a number format with a comma as the decimal separator (for example, 1,23)."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputNumberWithCommaValidation", {
      description: "The Box API's SignRequestSignerInputNumberWithCommaValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputNumberWithCommaValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputNumberWithCommaValidation}.
   *
   * @see {@link SignRequestSignerInputNumberWithCommaValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType?: SignRequestSignerInputNumberWithCommaValidationValidationTypeField.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputNumberWithPeriodValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputNumberWithPeriodValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputNumberWithPeriodValidation extends S.Opaque<
  SignRequestSignerInputNumberWithPeriodValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputNumberWithPeriodValidationValidationTypeField,
        SignRequestSignerInputNumberWithPeriodValidationValidationTypeField.Encoded
      > => SignRequestSignerInputNumberWithPeriodValidationValidationTypeField
    ).pipe(
      S.annotateKey({
        description:
          "Validates that the text input uses a number format with a period as the decimal separator (for example, 1.23)."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerInputNumberWithPeriodValidation", {
      description: "The Box API's SignRequestSignerInputNumberWithPeriodValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputNumberWithPeriodValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputNumberWithPeriodValidation}.
   *
   * @see {@link SignRequestSignerInputNumberWithPeriodValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType?: SignRequestSignerInputNumberWithPeriodValidationValidationTypeField.Encoded | undefined
  }
}

/**
 * The Box API's SignRequestSignerInputSsnValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputSsnValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputSsnValidation extends S.Opaque<
  SignRequestSignerInputSsnValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputSsnValidationValidationTypeField,
        SignRequestSignerInputSsnValidationValidationTypeField.Encoded
      > => SignRequestSignerInputSsnValidationValidationTypeField
    ).pipe(S.annotateKey({ description: "Validates that the text input is a Social Security Number (SSN)." }))
  }).pipe(
    $I.annotate("SignRequestSignerInputSsnValidation", {
      description: "The Box API's SignRequestSignerInputSsnValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputSsnValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputSsnValidation}.
   *
   * @see {@link SignRequestSignerInputSsnValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType: SignRequestSignerInputSsnValidationValidationTypeField.Encoded
  }
}

/**
 * The Box API's SignRequestSignerInputZip4Validation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputZip4Validation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputZip4Validation extends S.Opaque<
  SignRequestSignerInputZip4Validation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputZip4ValidationValidationTypeField,
        SignRequestSignerInputZip4ValidationValidationTypeField.Encoded
      > => SignRequestSignerInputZip4ValidationValidationTypeField
    ).pipe(S.annotateKey({ description: "Validates that the text input is a ZIP+4 code." }))
  }).pipe(
    $I.annotate("SignRequestSignerInputZip4Validation", {
      description: "The Box API's SignRequestSignerInputZip4Validation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputZip4Validation {
  /**
   * Encoded representation of {@link SignRequestSignerInputZip4Validation}.
   *
   * @see {@link SignRequestSignerInputZip4Validation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType: SignRequestSignerInputZip4ValidationValidationTypeField.Encoded
  }
}

/**
 * The Box API's SignRequestSignerInputZipValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputZipValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputZipValidation extends S.Opaque<
  SignRequestSignerInputZipValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputZipValidationValidationTypeField,
        SignRequestSignerInputZipValidationValidationTypeField.Encoded
      > => SignRequestSignerInputZipValidationValidationTypeField
    ).pipe(S.annotateKey({ description: "Validates that the text input is a ZIP code." }))
  }).pipe(
    $I.annotate("SignRequestSignerInputZipValidation", {
      description: "The Box API's SignRequestSignerInputZipValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputZipValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputZipValidation}.
   *
   * @see {@link SignRequestSignerInputZipValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType: SignRequestSignerInputZipValidationValidationTypeField.Encoded
  }
}

/**
 * The Box API's SignRequestSignerInputZipjpValidation record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerInputZipjpValidation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerInputZipjpValidation extends S.Opaque<
  SignRequestSignerInputZipjpValidation,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    validationType: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerInputZipjpValidationValidationTypeField,
        SignRequestSignerInputZipjpValidationValidationTypeField.Encoded
      > => SignRequestSignerInputZipjpValidationValidationTypeField
    ).pipe(S.annotateKey({ description: "Validates that the text input is a Japanese ZIP code." }))
  }).pipe(
    $I.annotate("SignRequestSignerInputZipjpValidation", {
      description: "The Box API's SignRequestSignerInputZipjpValidation record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerInputZipjpValidation {
  /**
   * Encoded representation of {@link SignRequestSignerInputZipjpValidation}.
   *
   * @see {@link SignRequestSignerInputZipjpValidation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly validationType: SignRequestSignerInputZipjpValidationValidationTypeField.Encoded
  }
}

/**
 * The Box API's SignRequestSignerSignerDecisionField record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerSignerDecisionField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerSignerDecisionField extends S.Opaque<
  SignRequestSignerSignerDecisionField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerSignerDecisionTypeField,
        SignRequestSignerSignerDecisionTypeField.Encoded
      > => SignRequestSignerSignerDecisionTypeField
    ).pipe(S.annotateKey({ description: "Type of decision made by the signer." }), S.optional),
    finalizedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "Date and Time that the decision was made." }),
      S.optional
    ),
    additionalInfo: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "Additional info about the decision, such as the decline reason from the signer." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignRequestSignerSignerDecisionField", {
      description: "The Box API's SignRequestSignerSignerDecisionField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerSignerDecisionField {
  /**
   * Encoded representation of {@link SignRequestSignerSignerDecisionField}.
   *
   * @see {@link SignRequestSignerSignerDecisionField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type?: SignRequestSignerSignerDecisionTypeField.Encoded | undefined
    readonly finalizedAt?: BoxSdkDateTime.Encoded | undefined
    readonly additionalInfo?: string | null | undefined
  }
}

/**
 * The Box API's SignRequestSignerVerificationMethodCacPiv record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerVerificationMethodCacPiv.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerVerificationMethodCacPiv extends S.Opaque<
  SignRequestSignerVerificationMethodCacPiv,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerVerificationMethodCacPivTypeField,
        SignRequestSignerVerificationMethodCacPivTypeField.Encoded
      > => SignRequestSignerVerificationMethodCacPivTypeField
    ).pipe(S.annotateKey({ description: "The type of verification method." }))
  }).pipe(
    $I.annotate("SignRequestSignerVerificationMethodCacPiv", {
      description: "The Box API's SignRequestSignerVerificationMethodCacPiv record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerVerificationMethodCacPiv {
  /**
   * Encoded representation of {@link SignRequestSignerVerificationMethodCacPiv}.
   *
   * @see {@link SignRequestSignerVerificationMethodCacPiv} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type: SignRequestSignerVerificationMethodCacPivTypeField.Encoded
  }
}

/**
 * The Box API's SignRequestSignerVerificationMethodLogin record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerVerificationMethodLogin.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerVerificationMethodLogin extends S.Opaque<
  SignRequestSignerVerificationMethodLogin,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerVerificationMethodLoginTypeField,
        SignRequestSignerVerificationMethodLoginTypeField.Encoded
      > => SignRequestSignerVerificationMethodLoginTypeField
    ).pipe(S.annotateKey({ description: "The type of verification method." }))
  }).pipe(
    $I.annotate("SignRequestSignerVerificationMethodLogin", {
      description: "The Box API's SignRequestSignerVerificationMethodLogin record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerVerificationMethodLogin {
  /**
   * Encoded representation of {@link SignRequestSignerVerificationMethodLogin}.
   *
   * @see {@link SignRequestSignerVerificationMethodLogin} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type: SignRequestSignerVerificationMethodLoginTypeField.Encoded
  }
}

/**
 * The Box API's SignRequestSignerVerificationMethodPhoneSms record, as box-node-sdk declares it.
 *
 * @see {@link SignRequestSignerVerificationMethodPhoneSms.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignRequestSignerVerificationMethodPhoneSms extends S.Opaque<
  SignRequestSignerVerificationMethodPhoneSms,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        SignRequestSignerVerificationMethodPhoneSmsTypeField,
        SignRequestSignerVerificationMethodPhoneSmsTypeField.Encoded
      > => SignRequestSignerVerificationMethodPhoneSmsTypeField
    ).pipe(S.annotateKey({ description: "The type of verification method." })),
    phoneNumber: S.String.pipe(S.annotateKey({ description: "The phone number to where the message will be sent." }))
  }).pipe(
    $I.annotate("SignRequestSignerVerificationMethodPhoneSms", {
      description: "The Box API's SignRequestSignerVerificationMethodPhoneSms record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignRequestSignerVerificationMethodPhoneSms {
  /**
   * Encoded representation of {@link SignRequestSignerVerificationMethodPhoneSms}.
   *
   * @see {@link SignRequestSignerVerificationMethodPhoneSms} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type: SignRequestSignerVerificationMethodPhoneSmsTypeField.Encoded
    readonly phoneNumber: string
  }
}

/**
 * The Box API's SignRequestStatusField values, as box-node-sdk declares them.
 *
 * @see {@link SignRequestStatusField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SignRequestStatusField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<SignRequestStatusFieldValues, SignRequestStatusFieldValues.Encoded> =>
      SignRequestStatusFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("SignRequestStatusField", {
    description: "The Box API's SignRequestStatusField values, as box-node-sdk declares them."
  })
)

export type SignRequestStatusField = typeof SignRequestStatusField.Type

export declare namespace SignRequestStatusField {
  /**
   * Encoded representation of {@link SignRequestStatusField}.
   *
   * @see {@link SignRequestStatusField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignRequestStatusFieldValues.Encoded | string
}

/**
 * The Box API's SignTemplateAdditionalInfoRequiredField record, as box-node-sdk declares it.
 *
 * @see {@link SignTemplateAdditionalInfoRequiredField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplateAdditionalInfoRequiredField extends S.Opaque<
  SignTemplateAdditionalInfoRequiredField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    signers: S.suspend(
      (): S.ConstraintCodec<
        SignTemplateAdditionalInfoRequiredSignersField,
        SignTemplateAdditionalInfoRequiredSignersField.Encoded
      > => SignTemplateAdditionalInfoRequiredSignersField
    ).pipe(S.Array, S.Array, S.annotateKey({ description: "Required signer fields." }), S.optional)
  }).pipe(
    $I.annotate("SignTemplateAdditionalInfoRequiredField", {
      description: "The Box API's SignTemplateAdditionalInfoRequiredField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignTemplateAdditionalInfoRequiredField {
  /**
   * Encoded representation of {@link SignTemplateAdditionalInfoRequiredField}.
   *
   * @see {@link SignTemplateAdditionalInfoRequiredField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly signers?: ReadonlyArray<ReadonlyArray<SignTemplateAdditionalInfoRequiredSignersField.Encoded>> | undefined
  }
}

/**
 * The Box API's SignTemplateReadySignLinkField record, as box-node-sdk declares it.
 *
 * @see {@link SignTemplateReadySignLinkField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SignTemplateReadySignLinkField extends S.Opaque<
  SignTemplateReadySignLinkField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileFullRepresentationsEntriesInfoField.fields,
    url: S.String.pipe(S.annotateKey({ description: "The URL that can be sent to signers." }), S.optional),
    ...SignRequestSignerAttachmentFields.fields,
    name: S.String.pipe(S.NullOr, S.annotateKey({ description: "Request name." }), S.optional),
    instructions: S.String.pipe(
      S.NullOr,
      S.annotateKey({ description: "Extra instructions for all signers." }),
      S.optional
    ),
    folderId: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The destination folder to place final, signed document and signing log. Only `ID` and `type` fields are required. The root folder, folder ID `0`, cannot be used."
      }),
      S.optional
    ),
    isNotificationDisabled: S.Boolean.pipe(
      S.annotateKey({ description: "Whether to disable notifications when a signer has signed." }),
      S.optional
    ),
    isActive: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the ready sign link is enabled or not." }),
      S.optional
    )
  }).pipe(
    $I.annotate("SignTemplateReadySignLinkField", {
      description: "The Box API's SignTemplateReadySignLinkField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace SignTemplateReadySignLinkField {
  /**
   * Encoded representation of {@link SignTemplateReadySignLinkField}.
   *
   * @see {@link SignTemplateReadySignLinkField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends FileFullRepresentationsEntriesInfoField.Encoded, SignRequestSignerAttachmentFields.Encoded {
    readonly instructions?: string | null | undefined
    readonly folderId?: string | null | undefined
    readonly isNotificationDisabled?: boolean | undefined
    readonly isActive?: boolean | undefined
  }
}

/**
 * The Box API's TemplateSignerInputContentTypeField values, as box-node-sdk declares them.
 *
 * @see {@link TemplateSignerInputContentTypeField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TemplateSignerInputContentTypeField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<
      SignRequestSignerInputContentTypeFieldValues,
      SignRequestSignerInputContentTypeFieldValues.Encoded
    > => SignRequestSignerInputContentTypeFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("TemplateSignerInputContentTypeField", {
    description: "The Box API's TemplateSignerInputContentTypeField values, as box-node-sdk declares them."
  })
)

export type TemplateSignerInputContentTypeField = typeof TemplateSignerInputContentTypeField.Type

export declare namespace TemplateSignerInputContentTypeField {
  /**
   * Encoded representation of {@link TemplateSignerInputContentTypeField}.
   *
   * @see {@link TemplateSignerInputContentTypeField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = SignRequestSignerInputContentTypeFieldValues.Encoded | string
}

/**
 * The Box API's TemplateSignerVerificationMethodCacPiv record, as box-node-sdk declares it.
 *
 * @see {@link TemplateSignerVerificationMethodCacPiv.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSignerVerificationMethodCacPiv extends S.Opaque<
  TemplateSignerVerificationMethodCacPiv,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        TemplateSignerVerificationMethodCacPivTypeField,
        TemplateSignerVerificationMethodCacPivTypeField.Encoded
      > => TemplateSignerVerificationMethodCacPivTypeField
    ).pipe(S.annotateKey({ description: "The type of verification method." }))
  }).pipe(
    $I.annotate("TemplateSignerVerificationMethodCacPiv", {
      description: "The Box API's TemplateSignerVerificationMethodCacPiv record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace TemplateSignerVerificationMethodCacPiv {
  /**
   * Encoded representation of {@link TemplateSignerVerificationMethodCacPiv}.
   *
   * @see {@link TemplateSignerVerificationMethodCacPiv} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type: TemplateSignerVerificationMethodCacPivTypeField.Encoded
  }
}

/**
 * The Box API's TemplateSignerVerificationMethodLogin record, as box-node-sdk declares it.
 *
 * @see {@link TemplateSignerVerificationMethodLogin.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSignerVerificationMethodLogin extends S.Opaque<
  TemplateSignerVerificationMethodLogin,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        TemplateSignerVerificationMethodLoginTypeField,
        TemplateSignerVerificationMethodLoginTypeField.Encoded
      > => TemplateSignerVerificationMethodLoginTypeField
    ).pipe(S.annotateKey({ description: "The type of verification method." }))
  }).pipe(
    $I.annotate("TemplateSignerVerificationMethodLogin", {
      description: "The Box API's TemplateSignerVerificationMethodLogin record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace TemplateSignerVerificationMethodLogin {
  /**
   * Encoded representation of {@link TemplateSignerVerificationMethodLogin}.
   *
   * @see {@link TemplateSignerVerificationMethodLogin} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type: TemplateSignerVerificationMethodLoginTypeField.Encoded
  }
}

/**
 * The Box API's TemplateSignerVerificationMethodPhoneSms record, as box-node-sdk declares it.
 *
 * @see {@link TemplateSignerVerificationMethodPhoneSms.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TemplateSignerVerificationMethodPhoneSms extends S.Opaque<
  TemplateSignerVerificationMethodPhoneSms,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<
        TemplateSignerVerificationMethodPhoneSmsTypeField,
        TemplateSignerVerificationMethodPhoneSmsTypeField.Encoded
      > => TemplateSignerVerificationMethodPhoneSmsTypeField
    ).pipe(S.annotateKey({ description: "The type of verification method." }))
  }).pipe(
    $I.annotate("TemplateSignerVerificationMethodPhoneSms", {
      description: "The Box API's TemplateSignerVerificationMethodPhoneSms record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace TemplateSignerVerificationMethodPhoneSms {
  /**
   * Encoded representation of {@link TemplateSignerVerificationMethodPhoneSms}.
   *
   * @see {@link TemplateSignerVerificationMethodPhoneSms} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly type: TemplateSignerVerificationMethodPhoneSmsTypeField.Encoded
  }
}

/**
 * The Box API's TermsOfServiceBase record, as box-node-sdk declares it.
 *
 * @see {@link TermsOfServiceBase.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TermsOfServiceBase extends S.Opaque<TermsOfServiceBase, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this terms of service." })),
    type: S.suspend(
      (): S.ConstraintCodec<TermsOfServiceBaseTypeField, TermsOfServiceBaseTypeField.Encoded> =>
        TermsOfServiceBaseTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `terms_of_service`." }))
  }).pipe(
    $I.annotate("TermsOfServiceBase", {
      description: "The Box API's TermsOfServiceBase record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace TermsOfServiceBase {
  /**
   * Encoded representation of {@link TermsOfServiceBase}.
   *
   * @see {@link TermsOfServiceBase} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileRequestBodyParentField.Encoded {
    readonly type: TermsOfServiceBaseTypeField.Encoded
  }
}

/**
 * The Box API's TrackingCode record, as box-node-sdk declares it.
 *
 * @see {@link TrackingCode.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TrackingCode extends S.Opaque<TrackingCode, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.suspend(
      (): S.ConstraintCodec<TrackingCodeTypeField, TrackingCodeTypeField.Encoded> => TrackingCodeTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `tracking_code`." }), S.optional),
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(
      S.annotateKey({
        description: "The name of the tracking code, which must be preconfigured in the Admin Console."
      }),
      S.optional
    ),
    value: S.String.pipe(S.annotateKey({ description: "The value of the tracking code." }), S.optional)
  }).pipe(
    $I.annotate("TrackingCode", { description: "The Box API's TrackingCode record, as box-node-sdk declares it." })
  )
) {}

export declare namespace TrackingCode {
  /**
   * Encoded representation of {@link TrackingCode}.
   *
   * @see {@link TrackingCode} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventSourceClassificationField.Encoded {
    readonly type?: TrackingCodeTypeField.Encoded | undefined
    readonly value?: string | undefined
  }
}

/**
 * The Box API's UpdateCollaborationByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UpdateCollaborationByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateCollaborationByIdHeaders extends S.Opaque<
  UpdateCollaborationByIdHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("UpdateCollaborationByIdHeaders", {
      description: "The Box API's UpdateCollaborationByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateCollaborationByIdHeaders {
  /**
   * Encoded representation of {@link UpdateCollaborationByIdHeaders}.
   *
   * @see {@link UpdateCollaborationByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's UpdateCollaborationByIdRequestBodyRoleField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateCollaborationByIdRequestBodyRoleField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UpdateCollaborationByIdRequestBodyRoleField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<CollaborationRoleFieldValues, CollaborationRoleFieldValues.Encoded> =>
      CollaborationRoleFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("UpdateCollaborationByIdRequestBodyRoleField", {
    description: "The Box API's UpdateCollaborationByIdRequestBodyRoleField values, as box-node-sdk declares them."
  })
)

export type UpdateCollaborationByIdRequestBodyRoleField = typeof UpdateCollaborationByIdRequestBodyRoleField.Type

export declare namespace UpdateCollaborationByIdRequestBodyRoleField {
  /**
   * Encoded representation of {@link UpdateCollaborationByIdRequestBodyRoleField}.
   *
   * @see {@link UpdateCollaborationByIdRequestBodyRoleField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = CollaborationRoleFieldValues.Encoded | string
}

/**
 * The Box API's UpdateFileByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdQueryParams extends S.Opaque<UpdateFileByIdQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("UpdateFileByIdQueryParams", {
      description: "The Box API's UpdateFileByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdQueryParams {
  /**
   * Encoded representation of {@link UpdateFileByIdQueryParams}.
   *
   * @see {@link UpdateFileByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's UpdateFileByIdRequestBodyCollectionsField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdRequestBodyCollectionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodyCollectionsField extends S.Opaque<
  UpdateFileByIdRequestBodyCollectionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this object." }), S.optional),
    ...EventFields3.fields,
    type: S.String.pipe(S.annotateKey({ description: "The type for this object." }), S.optional)
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodyCollectionsField", {
      description: "The Box API's UpdateFileByIdRequestBodyCollectionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodyCollectionsField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodyCollectionsField}.
   *
   * @see {@link UpdateFileByIdRequestBodyCollectionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded, EventFields3.Encoded {}
}

/**
 * The fields UpdateFileByIdRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UpdateFileByIdRequestBodyFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodyFields extends S.Opaque<
  UpdateFileByIdRequestBodyFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileFullFields2.fields,
    tags: S.String.pipe(
      S.Array,
      S.annotateKey({
        description:
          "The tags for this item. These tags are shown in the Box web app and mobile apps next to an item. To add or remove a tag, retrieve the item's current tags, modify them, and then update this field. There is a limit of 100 tags per item, and 10,000 unique tags per enterprise."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodyFields", {
      description:
        "The fields UpdateFileByIdRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodyFields {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodyFields}.
   *
   * @see {@link UpdateFileByIdRequestBodyFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileFullFields2.Encoded {}
}

/**
 * The Box API's UpdateFileByIdRequestBodyParentField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdRequestBodyParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodyParentField extends S.Opaque<
  UpdateFileByIdRequestBodyParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    userId: S.String.pipe(
      S.annotateKey({
        description:
          "The input for `user_id` is optional. Moving to non-root folder is not allowed when `user_id` is present. Parent folder id should be zero when `user_id` is provided."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodyParentField", {
      description: "The Box API's UpdateFileByIdRequestBodyParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodyParentField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodyParentField}.
   *
   * @see {@link UpdateFileByIdRequestBodyParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly userId?: string | undefined
  }
}

/**
 * The Box API's UpdateFileByIdRequestBodyPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFileByIdRequestBodyPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodyPermissionsField extends S.Opaque<
  UpdateFileByIdRequestBodyPermissionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    canDownload: S.suspend(
      (): S.ConstraintCodec<
        UpdateFileByIdRequestBodyPermissionsCanDownloadField,
        UpdateFileByIdRequestBodyPermissionsCanDownloadField.Encoded
      > => UpdateFileByIdRequestBodyPermissionsCanDownloadField
    ).pipe(
      S.annotateKey({
        description:
          "Defines who is allowed to download this file. The possible values are either `open` for everyone or `company` for the other members of the user's enterprise. This setting overrides the download permissions that are normally part of the `role` of a collaboration. When set to `company`, this essentially removes the download option for external users with `viewer` or `editor` a roles."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodyPermissionsField", {
      description: "The Box API's UpdateFileByIdRequestBodyPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodyPermissionsField {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodyPermissionsField}.
   *
   * @see {@link UpdateFileByIdRequestBodyPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly canDownload?: UpdateFileByIdRequestBodyPermissionsCanDownloadField.Encoded | undefined
  }
}

/**
 * The fields UpdateFileByIdRequestBodySharedLinkField writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UpdateFileByIdRequestBodySharedLinkFieldFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFileByIdRequestBodySharedLinkFieldFields extends S.Opaque<
  UpdateFileByIdRequestBodySharedLinkFieldFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...SignRequestCreateSignerFields5.fields,
    password: S.String.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "The password required to access the shared link. Set the password to `null` to remove it. Passwords must now be at least eight characters long and include a number, upper case letter, or a non-numeric or non-alphabetic character. A password can only be set when `access` is set to `open`."
      }),
      S.optional
    ),
    vanityName: S.String.pipe(
      S.annotateKey({
        description:
          "Defines a custom vanity name to use in the shared link URL, for example `https://app.box.com/v/my-shared-link`. Custom URLs should not be used when sharing sensitive content as vanity URLs are a lot easier to guess than regular shared links."
      }),
      S.optional
    ),
    unsharedAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description:
          "The timestamp at which this shared link will expire. This field can only be set by users with paid accounts."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFileByIdRequestBodySharedLinkFieldFields", {
      description:
        "The fields UpdateFileByIdRequestBodySharedLinkField writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UpdateFileByIdRequestBodySharedLinkFieldFields {
  /**
   * Encoded representation of {@link UpdateFileByIdRequestBodySharedLinkFieldFields}.
   *
   * @see {@link UpdateFileByIdRequestBodySharedLinkFieldFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends SignRequestCreateSignerFields5.Encoded {
    readonly vanityName?: string | undefined
    readonly unsharedAt?: BoxSdkDateTime.Encoded | undefined
  }
}

/**
 * The Box API's UpdateFolderByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdQueryParams extends S.Opaque<
  UpdateFolderByIdQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("UpdateFolderByIdQueryParams", {
      description: "The Box API's UpdateFolderByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdQueryParams {
  /**
   * Encoded representation of {@link UpdateFolderByIdQueryParams}.
   *
   * @see {@link UpdateFolderByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's UpdateFolderByIdRequestBodyFolderUploadEmailField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdRequestBodyFolderUploadEmailField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdRequestBodyFolderUploadEmailField extends S.Opaque<
  UpdateFolderByIdRequestBodyFolderUploadEmailField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    access: S.suspend(
      (): S.ConstraintCodec<
        UpdateFolderByIdRequestBodyFolderUploadEmailAccessField,
        UpdateFolderByIdRequestBodyFolderUploadEmailAccessField.Encoded
      > => UpdateFolderByIdRequestBodyFolderUploadEmailAccessField
    ).pipe(
      S.annotateKey({
        description:
          "When this parameter has been set, users can email files to the email address that has been automatically created for this folder. To create an email address, set this property either when creating or updating the folder. When set to `collaborators`, only emails from registered email addresses for collaborators will be accepted. This includes any email aliases a user might have registered. When set to `open` it will accept emails from any email address."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("UpdateFolderByIdRequestBodyFolderUploadEmailField", {
      description:
        "The Box API's UpdateFolderByIdRequestBodyFolderUploadEmailField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdRequestBodyFolderUploadEmailField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodyFolderUploadEmailField}.
   *
   * @see {@link UpdateFolderByIdRequestBodyFolderUploadEmailField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly access?: UpdateFolderByIdRequestBodyFolderUploadEmailAccessField.Encoded | undefined
  }
}

/**
 * The Box API's UpdateFolderByIdRequestBodySharedLinkPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link UpdateFolderByIdRequestBodySharedLinkPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateFolderByIdRequestBodySharedLinkPermissionsField extends S.Opaque<
  UpdateFolderByIdRequestBodySharedLinkPermissionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UpdateFileByIdRequestBodySharedLinkPermissionsField.fields
  }).pipe(
    $I.annotate("UpdateFolderByIdRequestBodySharedLinkPermissionsField", {
      description:
        "The Box API's UpdateFolderByIdRequestBodySharedLinkPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateFolderByIdRequestBodySharedLinkPermissionsField {
  /**
   * Encoded representation of {@link UpdateFolderByIdRequestBodySharedLinkPermissionsField}.
   *
   * @see {@link UpdateFolderByIdRequestBodySharedLinkPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateFileByIdRequestBodySharedLinkPermissionsField.Encoded {}
}

/**
 * The Box API's UpdateUserByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UpdateUserByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateUserByIdHeaders extends S.Opaque<UpdateUserByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("UpdateUserByIdHeaders", {
      description: "The Box API's UpdateUserByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateUserByIdHeaders {
  /**
   * Encoded representation of {@link UpdateUserByIdHeaders}.
   *
   * @see {@link UpdateUserByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The Box API's UpdateUserByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link UpdateUserByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateUserByIdQueryParams extends S.Opaque<UpdateUserByIdQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CopyFileQueryParams.fields
  }).pipe(
    $I.annotate("UpdateUserByIdQueryParams", {
      description: "The Box API's UpdateUserByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateUserByIdQueryParams {
  /**
   * Encoded representation of {@link UpdateUserByIdQueryParams}.
   *
   * @see {@link UpdateUserByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFileQueryParams.Encoded {}
}

/**
 * The Box API's UpdateWebhookByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link UpdateWebhookByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateWebhookByIdHeaders extends S.Opaque<UpdateWebhookByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CancelSignRequestHeaders.fields
  }).pipe(
    $I.annotate("UpdateWebhookByIdHeaders", {
      description: "The Box API's UpdateWebhookByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UpdateWebhookByIdHeaders {
  /**
   * Encoded representation of {@link UpdateWebhookByIdHeaders}.
   *
   * @see {@link UpdateWebhookByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CancelSignRequestHeaders.Encoded {}
}

/**
 * The fields UpdateWebhookByIdRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link UpdateWebhookByIdRequestBodyFields2.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UpdateWebhookByIdRequestBodyFields2 extends S.Opaque<
  UpdateWebhookByIdRequestBodyFields2,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...UpdateWebhookByIdRequestBodyFields.fields,
    address: S.String.pipe(S.annotateKey({ description: "The URL that is notified by this webhook." }), S.optional)
  }).pipe(
    $I.annotate("UpdateWebhookByIdRequestBodyFields2", {
      description:
        "The fields UpdateWebhookByIdRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace UpdateWebhookByIdRequestBodyFields2 {
  /**
   * Encoded representation of {@link UpdateWebhookByIdRequestBodyFields2}.
   *
   * @see {@link UpdateWebhookByIdRequestBodyFields2} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UpdateWebhookByIdRequestBodyFields.Encoded {}
}

/**
 * The Box API's UpdateWebhookByIdRequestBodyTriggersField values, as box-node-sdk declares them.
 *
 * @see {@link UpdateWebhookByIdRequestBodyTriggersField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UpdateWebhookByIdRequestBodyTriggersField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<WebhookTriggersFieldValues, WebhookTriggersFieldValues.Encoded> => WebhookTriggersFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("UpdateWebhookByIdRequestBodyTriggersField", {
    description: "The Box API's UpdateWebhookByIdRequestBodyTriggersField values, as box-node-sdk declares them."
  })
)

export type UpdateWebhookByIdRequestBodyTriggersField = typeof UpdateWebhookByIdRequestBodyTriggersField.Type

export declare namespace UpdateWebhookByIdRequestBodyTriggersField {
  /**
   * Encoded representation of {@link UpdateWebhookByIdRequestBodyTriggersField}.
   *
   * @see {@link UpdateWebhookByIdRequestBodyTriggersField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = WebhookTriggersFieldValues.Encoded | string
}

/**
 * The Box API's UploadPartPlan record, as box-node-sdk declares it.
 *
 * @see {@link UploadPartPlan.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadPartPlan extends S.Opaque<UploadPartPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "The offset of the chunk within the file in bytes. The lower bound of the position of the chunk within the file."
      })
    ),
    ...UploadPartPlanFields.fields,
    size: S.Finite.pipe(S.annotateKey({ description: "The size of the chunk in bytes." })),
    sha512: S.String.pipe(
      S.annotateKey({ description: "The `SHA-512` hash of the chunk, as a hex string of 128 lower case characters." })
    )
  }).pipe(
    $I.annotate("UploadPartPlan", { description: "The Box API's UploadPartPlan record, as box-node-sdk declares it." })
  )
) {}

export declare namespace UploadPartPlan {
  /**
   * Encoded representation of {@link UploadPartPlan}.
   *
   * @see {@link UploadPartPlan} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UploadPartPlanFields.Encoded {
    readonly offset: number
    readonly sha512: string
  }
}

/**
 * The Box API's UploadPartsOrderField record, as box-node-sdk declares it.
 *
 * @see {@link UploadPartsOrderField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadPartsOrderField extends S.Opaque<UploadPartsOrderField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ItemsOrderFieldFields.fields,
    direction: S.suspend(
      (): S.ConstraintCodec<UploadPartsOrderDirectionField, UploadPartsOrderDirectionField.Encoded> =>
        UploadPartsOrderDirectionField
    ).pipe(S.annotateKey({ description: "The direction to order by, either ascending or descending." }), S.optional)
  }).pipe(
    $I.annotate("UploadPartsOrderField", {
      description: "The Box API's UploadPartsOrderField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UploadPartsOrderField {
  /**
   * Encoded representation of {@link UploadPartsOrderField}.
   *
   * @see {@link UploadPartsOrderField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ItemsOrderFieldFields.Encoded {
    readonly direction?: UploadPartsOrderDirectionField.Encoded | undefined
  }
}

/**
 * The Box API's UploadSession record, as box-node-sdk declares it.
 *
 * @see {@link UploadSession.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadSession extends S.Opaque<UploadSession, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this session." }), S.optional),
    type: S.suspend(
      (): S.ConstraintCodec<UploadSessionTypeField, UploadSessionTypeField.Encoded> => UploadSessionTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `upload_session`." }), S.optional),
    sessionExpiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({ description: "The date and time when this session expires." }),
      S.optional
    ),
    partSize: S.Finite.pipe(
      S.annotateKey({
        description:
          "The size in bytes that must be used for all parts of the upload. Only the last part is allowed to be of a smaller size."
      }),
      S.optional
    ),
    totalParts: S.Finite.pipe(
      S.annotateKey({
        description:
          "The total number of parts expected in this upload session, as determined by the file size and part size."
      }),
      S.optional
    ),
    numPartsProcessed: S.Finite.pipe(
      S.annotateKey({
        description:
          "The number of parts that have been uploaded and processed by the server. This starts at `0`. When committing a file, inspecting this property can provide insight if all parts have been uploaded correctly."
      }),
      S.optional
    ),
    sessionEndpoints: S.suspend(
      (): S.ConstraintCodec<UploadSessionSessionEndpointsField, UploadSessionSessionEndpointsField.Encoded> =>
        UploadSessionSessionEndpointsField
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("UploadSession", { description: "The Box API's UploadSession record, as box-node-sdk declares it." })
  )
) {}

export declare namespace UploadSession {
  /**
   * Encoded representation of {@link UploadSession}.
   *
   * @see {@link UploadSession} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type?: UploadSessionTypeField.Encoded | undefined
    readonly sessionExpiresAt?: BoxSdkDateTime.Encoded | undefined
    readonly partSize?: number | undefined
    readonly totalParts?: number | undefined
    readonly numPartsProcessed?: number | undefined
    readonly sessionEndpoints?: UploadSessionSessionEndpointsField.Encoded | undefined
  }
}

/**
 * What box-node-sdk's uploads.preflightFileUploadCheck operation answers.
 *
 * @see {@link UploadsPreflightFileUploadCheckSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const UploadsPreflightFileUploadCheckSuccess = S.suspend(
  (): S.ConstraintCodec<UploadUrl, UploadUrl.Encoded> => UploadUrl
).pipe(
  $I.annotate("UploadsPreflightFileUploadCheckSuccess", {
    description: "What box-node-sdk's uploads.preflightFileUploadCheck operation answers."
  })
)

export type UploadsPreflightFileUploadCheckSuccess = typeof UploadsPreflightFileUploadCheckSuccess.Type

export declare namespace UploadsPreflightFileUploadCheckSuccess {
  /**
   * Encoded representation of {@link UploadsPreflightFileUploadCheckSuccess}.
   *
   * @see {@link UploadsPreflightFileUploadCheckSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadUrl.Encoded
}

/**
 * The Box API's UserFullEnterpriseField record, as box-node-sdk declares it.
 *
 * @see {@link UserFullEnterpriseField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UserFullEnterpriseField extends S.Opaque<UserFullEnterpriseField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The unique identifier for this enterprise." }), S.optional),
    type: S.suspend(
      (): S.ConstraintCodec<UserFullEnterpriseTypeField, UserFullEnterpriseTypeField.Encoded> =>
        UserFullEnterpriseTypeField
    ).pipe(S.annotateKey({ description: "The value will always be `enterprise`." }), S.optional),
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(S.annotateKey({ description: "The name of the enterprise." }), S.optional)
  }).pipe(
    $I.annotate("UserFullEnterpriseField", {
      description: "The Box API's UserFullEnterpriseField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UserFullEnterpriseField {
  /**
   * Encoded representation of {@link UserFullEnterpriseField}.
   *
   * @see {@link UserFullEnterpriseField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends PreflightFileUploadCheckRequestBodyParentField.Encoded, EventSourceClassificationField.Encoded {
    readonly type?: UserFullEnterpriseTypeField.Encoded | undefined
  }
}

/**
 * The Box API's UsersOrderField record, as box-node-sdk declares it.
 *
 * @see {@link UsersOrderField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UsersOrderField extends S.Opaque<UsersOrderField, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ItemsOrderFieldFields.fields,
    direction: S.suspend(
      (): S.ConstraintCodec<UsersOrderDirectionField, UsersOrderDirectionField.Encoded> => UsersOrderDirectionField
    ).pipe(S.annotateKey({ description: "The direction to order by, either ascending or descending." }), S.optional)
  }).pipe(
    $I.annotate("UsersOrderField", {
      description: "The Box API's UsersOrderField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace UsersOrderField {
  /**
   * Encoded representation of {@link UsersOrderField}.
   *
   * @see {@link UsersOrderField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ItemsOrderFieldFields.Encoded {
    readonly direction?: UsersOrderDirectionField.Encoded | undefined
  }
}

/**
 * The Box API's WebhookTriggersField values, as box-node-sdk declares them.
 *
 * @see {@link WebhookTriggersField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const WebhookTriggersField = S.Union([
  S.suspend(
    (): S.ConstraintCodec<WebhookTriggersFieldValues, WebhookTriggersFieldValues.Encoded> => WebhookTriggersFieldValues
  ),
  S.String
]).pipe(
  $I.annotate("WebhookTriggersField", {
    description: "The Box API's WebhookTriggersField values, as box-node-sdk declares them."
  })
)

export type WebhookTriggersField = typeof WebhookTriggersField.Type

export declare namespace WebhookTriggersField {
  /**
   * Encoded representation of {@link WebhookTriggersField}.
   *
   * @see {@link WebhookTriggersField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = WebhookTriggersFieldValues.Encoded | string
}

/**
 * What a caller gives box-node-sdk's webhooks.validateMessage operation.
 *
 * @see {@link WebhooksValidateMessagePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WebhooksValidateMessagePayload extends S.Opaque<
  WebhooksValidateMessagePayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    body: S.String,
    headers: S.Record(S.String, S.String),
    primaryKey: S.String,
    optionalsInput: S.suspend(
      (): S.ConstraintCodec<ValidateMessageOptionalsInput, ValidateMessageOptionalsInput.Encoded> =>
        ValidateMessageOptionalsInput
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("WebhooksValidateMessagePayload", {
      description: "What a caller gives box-node-sdk's webhooks.validateMessage operation."
    })
  )
) {}

export declare namespace WebhooksValidateMessagePayload {
  /**
   * Encoded representation of {@link WebhooksValidateMessagePayload}.
   *
   * @see {@link WebhooksValidateMessagePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly body: string
    readonly headers: { readonly [x: string]: string }
    readonly primaryKey: string
    readonly optionalsInput?: ValidateMessageOptionalsInput.Encoded | undefined
  }
}

/**
 * The Box API's ZipDownloadNameConflictsField record, as box-node-sdk declares it.
 *
 * @see {@link ZipDownloadNameConflictsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipDownloadNameConflictsField extends S.Opaque<
  ZipDownloadNameConflictsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...PreflightFileUploadCheckRequestBodyParentField.fields,
    id: S.String.pipe(S.annotateKey({ description: "The identifier of the item." }), S.optional),
    type: S.suspend(
      (): S.ConstraintCodec<ZipDownloadNameConflictsTypeField, ZipDownloadNameConflictsTypeField.Encoded> =>
        ZipDownloadNameConflictsTypeField
    ).pipe(S.annotateKey({ description: "The type of this item." }), S.optional),
    originalName: S.String.pipe(S.annotateKey({ description: "Box Developer Documentation." }), S.optional),
    downloadName: S.String.pipe(
      S.annotateKey({ description: "The new name of this item as it will appear in the downloaded `zip` archive." }),
      S.optional
    )
  }).pipe(
    $I.annotate("ZipDownloadNameConflictsField", {
      description: "The Box API's ZipDownloadNameConflictsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ZipDownloadNameConflictsField {
  /**
   * Encoded representation of {@link ZipDownloadNameConflictsField}.
   *
   * @see {@link ZipDownloadNameConflictsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends PreflightFileUploadCheckRequestBodyParentField.Encoded {
    readonly type?: ZipDownloadNameConflictsTypeField.Encoded | undefined
    readonly originalName?: string | undefined
    readonly downloadName?: string | undefined
  }
}

/**
 * The Box API's ZipDownloadStatus record, as box-node-sdk declares it.
 *
 * @see {@link ZipDownloadStatus.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipDownloadStatus extends S.Opaque<ZipDownloadStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    totalFileCount: S.Finite.pipe(
      S.annotateKey({ description: "The total number of files in the archive." }),
      S.optional
    ),
    downloadedFileCount: S.Finite.pipe(
      S.annotateKey({ description: "The number of files that have already been downloaded." }),
      S.optional
    ),
    skippedFileCount: S.Finite.pipe(
      S.annotateKey({
        description:
          "The number of files that have been skipped as they could not be downloaded. In many cases this is due to permission issues that have surfaced between the creation of the request for the archive and the archive being downloaded."
      }),
      S.optional
    ),
    skippedFolderCount: S.Finite.pipe(
      S.annotateKey({
        description:
          "The number of folders that have been skipped as they could not be downloaded. In many cases this is due to permission issues that have surfaced between the creation of the request for the archive and the archive being downloaded."
      }),
      S.optional
    ),
    state: S.suspend(
      (): S.ConstraintCodec<ZipDownloadStatusStateField, ZipDownloadStatusStateField.Encoded> =>
        ZipDownloadStatusStateField
    ).pipe(S.annotateKey({ description: "The state of the archive being downloaded." }), S.optional)
  }).pipe(
    $I.annotate("ZipDownloadStatus", {
      description: "The Box API's ZipDownloadStatus record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace ZipDownloadStatus {
  /**
   * Encoded representation of {@link ZipDownloadStatus}.
   *
   * @see {@link ZipDownloadStatus} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly totalFileCount?: number | undefined
    readonly downloadedFileCount?: number | undefined
    readonly skippedFileCount?: number | undefined
    readonly skippedFolderCount?: number | undefined
    readonly state?: ZipDownloadStatusStateField.Encoded | undefined
  }
}

/**
 * What box-node-sdk's chunkedUploads.createFileUploadSessionForExistingFile operation answers.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess = S.suspend(
  (): S.ConstraintCodec<UploadSession, UploadSession.Encoded> => UploadSession
).pipe(
  $I.annotate("ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess", {
    description: "What box-node-sdk's chunkedUploads.createFileUploadSessionForExistingFile operation answers."
  })
)

export type ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess =
  typeof ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess.Type

export declare namespace ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionForExistingFileSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadSession.Encoded
}

/**
 * What box-node-sdk's chunkedUploads.createFileUploadSession operation answers.
 *
 * @see {@link ChunkedUploadsCreateFileUploadSessionSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsCreateFileUploadSessionSuccess = S.suspend(
  (): S.ConstraintCodec<UploadSession, UploadSession.Encoded> => UploadSession
).pipe(
  $I.annotate("ChunkedUploadsCreateFileUploadSessionSuccess", {
    description: "What box-node-sdk's chunkedUploads.createFileUploadSession operation answers."
  })
)

export type ChunkedUploadsCreateFileUploadSessionSuccess = typeof ChunkedUploadsCreateFileUploadSessionSuccess.Type

export declare namespace ChunkedUploadsCreateFileUploadSessionSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsCreateFileUploadSessionSuccess}.
   *
   * @see {@link ChunkedUploadsCreateFileUploadSessionSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadSession.Encoded
}

/**
 * What a caller gives box-node-sdk's chunkedUploads.getCachedUploadPart operation.
 *
 * @see {@link ChunkedUploadsGetCachedUploadPartPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ChunkedUploadsGetCachedUploadPartPayload extends S.Opaque<
  ChunkedUploadsGetCachedUploadPartPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    planUrl: S.String,
    ...UploadPartPlan.fields,
    offset: S.Finite,
    size: S.Finite,
    sha512: S.String
  }).pipe(
    $I.annotate("ChunkedUploadsGetCachedUploadPartPayload", {
      description: "What a caller gives box-node-sdk's chunkedUploads.getCachedUploadPart operation."
    })
  )
) {}

export declare namespace ChunkedUploadsGetCachedUploadPartPayload {
  /**
   * Encoded representation of {@link ChunkedUploadsGetCachedUploadPartPayload}.
   *
   * @see {@link ChunkedUploadsGetCachedUploadPartPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends UploadPartPlan.Encoded {
    readonly planUrl: string
  }
}

/**
 * What box-node-sdk's chunkedUploads.getCachedUploadPart operation answers.
 *
 * @see {@link ChunkedUploadsGetCachedUploadPartSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsGetCachedUploadPartSuccess = S.suspend(
  (): S.ConstraintCodec<UploadPart, UploadPart.Encoded> => UploadPart
).pipe(
  S.UndefinedOr,
  $I.annotate("ChunkedUploadsGetCachedUploadPartSuccess", {
    description: "What box-node-sdk's chunkedUploads.getCachedUploadPart operation answers."
  })
)

export type ChunkedUploadsGetCachedUploadPartSuccess = typeof ChunkedUploadsGetCachedUploadPartSuccess.Type

export declare namespace ChunkedUploadsGetCachedUploadPartSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsGetCachedUploadPartSuccess}.
   *
   * @see {@link ChunkedUploadsGetCachedUploadPartSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadPart.Encoded | undefined
}

/**
 * What box-node-sdk's chunkedUploads.getFileUploadSessionById operation answers.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsGetFileUploadSessionByIdSuccess = S.suspend(
  (): S.ConstraintCodec<UploadSession, UploadSession.Encoded> => UploadSession
).pipe(
  $I.annotate("ChunkedUploadsGetFileUploadSessionByIdSuccess", {
    description: "What box-node-sdk's chunkedUploads.getFileUploadSessionById operation answers."
  })
)

export type ChunkedUploadsGetFileUploadSessionByIdSuccess = typeof ChunkedUploadsGetFileUploadSessionByIdSuccess.Type

export declare namespace ChunkedUploadsGetFileUploadSessionByIdSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionByIdSuccess}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadSession.Encoded
}

/**
 * What box-node-sdk's chunkedUploads.getFileUploadSessionByUrl operation answers.
 *
 * @see {@link ChunkedUploadsGetFileUploadSessionByUrlSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ChunkedUploadsGetFileUploadSessionByUrlSuccess = S.suspend(
  (): S.ConstraintCodec<UploadSession, UploadSession.Encoded> => UploadSession
).pipe(
  $I.annotate("ChunkedUploadsGetFileUploadSessionByUrlSuccess", {
    description: "What box-node-sdk's chunkedUploads.getFileUploadSessionByUrl operation answers."
  })
)

export type ChunkedUploadsGetFileUploadSessionByUrlSuccess = typeof ChunkedUploadsGetFileUploadSessionByUrlSuccess.Type

export declare namespace ChunkedUploadsGetFileUploadSessionByUrlSuccess {
  /**
   * Encoded representation of {@link ChunkedUploadsGetFileUploadSessionByUrlSuccess}.
   *
   * @see {@link ChunkedUploadsGetFileUploadSessionByUrlSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = UploadSession.Encoded
}

/**
 * The Box API's CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField record, as box-node-sdk declares it.
 *
 * @see {@link CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField extends S.Opaque<
  CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    isAccepted: S.Boolean.pipe(
      S.NullOr,
      S.annotateKey({
        description:
          "Whether or not the terms of service have been accepted. The field is `null` when there is no terms of service required."
      }),
      S.optional
    ),
    termsOfService: S.suspend(
      (): S.ConstraintCodec<TermsOfServiceBase, TermsOfServiceBase.Encoded> => TermsOfServiceBase
    ).pipe(S.optional)
  }).pipe(
    $I.annotate("CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField", {
      description:
        "The Box API's CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField {
  /**
   * Encoded representation of {@link CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField}.
   *
   * @see {@link CollaborationAcceptanceRequirementsStatusTermsOfServiceRequirementField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly isAccepted?: boolean | null | undefined
    readonly termsOfService?: TermsOfServiceBase.Encoded | undefined
  }
}

/**
 * The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CollaborationsOffsetPaginatedFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CollaborationsOffsetPaginatedFields3 extends S.Opaque<
  CollaborationsOffsetPaginatedFields3,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CollaborationsOffsetPaginatedFields4.fields,
    ...RetentionPoliciesFields2.fields,
    ...CollaborationsOffsetPaginatedFields5.fields
  }).pipe(
    $I.annotate("CollaborationsOffsetPaginatedFields3", {
      description:
        "The fields CollaborationsOffsetPaginated writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CollaborationsOffsetPaginatedFields3 {
  /**
   * Encoded representation of {@link CollaborationsOffsetPaginatedFields3}.
   *
   * @see {@link CollaborationsOffsetPaginatedFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CollaborationsOffsetPaginatedFields4.Encoded,
      RetentionPoliciesFields2.Encoded,
      CollaborationsOffsetPaginatedFields5.Encoded {}
}

/**
 * The Box API's CopyFileOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CopyFileOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFileOptionalsInput extends S.Opaque<CopyFileOptionalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<CopyFileQueryParams, CopyFileQueryParams.Encoded> => CopyFileQueryParams
    ).pipe(S.optional),
    headers: S.suspend((): S.ConstraintCodec<CopyFileHeaders, CopyFileHeaders.Encoded> => CopyFileHeaders).pipe(
      S.optional
    ),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CopyFileOptionalsInput", {
      description: "The Box API's CopyFileOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFileOptionalsInput {
  /**
   * Encoded representation of {@link CopyFileOptionalsInput}.
   *
   * @see {@link CopyFileOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: CopyFileQueryParams.Encoded | undefined
    readonly headers?: CopyFileHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CopyFolderOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CopyFolderOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFolderOptionalsInput extends S.Opaque<CopyFolderOptionalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<CopyFolderQueryParams, CopyFolderQueryParams.Encoded> => CopyFolderQueryParams
    ).pipe(S.optional),
    headers: S.suspend((): S.ConstraintCodec<CopyFolderHeaders, CopyFolderHeaders.Encoded> => CopyFolderHeaders).pipe(
      S.optional
    ),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CopyFolderOptionalsInput", {
      description: "The Box API's CopyFolderOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFolderOptionalsInput {
  /**
   * Encoded representation of {@link CopyFolderOptionalsInput}.
   *
   * @see {@link CopyFolderOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: CopyFolderQueryParams.Encoded | undefined
    readonly headers?: CopyFolderHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CopyFolderRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CopyFolderRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CopyFolderRequestBody extends S.Opaque<CopyFolderRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    ...EventSourceClassificationField.fields,
    name: S.String.pipe(
      S.annotateKey({
        description:
          "An optional new name for the copied folder. There are some restrictions to the file name. Names containing non-printable ASCII characters, forward and backward slashes (`/`, `\\`), as well as names with trailing spaces are prohibited. Additionally, the names `.` and `..` are not allowed either."
      }),
      S.optional
    ),
    parent: S.suspend(
      (): S.ConstraintCodec<CopyFolderRequestBodyParentField, CopyFolderRequestBodyParentField.Encoded> =>
        CopyFolderRequestBodyParentField
    ).pipe(S.annotateKey({ description: "The destination folder to copy the folder to." }))
  }).pipe(
    $I.annotate("CopyFolderRequestBody", {
      description: "The Box API's CopyFolderRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CopyFolderRequestBody {
  /**
   * Encoded representation of {@link CopyFolderRequestBody}.
   *
   * @see {@link CopyFolderRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends EventSourceClassificationField.Encoded {
    readonly parent: CopyFolderRequestBodyParentField.Encoded
  }
}

/**
 * The Box API's CreateCollaborationOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateCollaborationOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationOptionalsInput extends S.Opaque<
  CreateCollaborationOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<CreateCollaborationQueryParams, CreateCollaborationQueryParams.Encoded> =>
        CreateCollaborationQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<CreateCollaborationHeaders, CreateCollaborationHeaders.Encoded> =>
        CreateCollaborationHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateCollaborationOptionalsInput", {
      description: "The Box API's CreateCollaborationOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateCollaborationOptionalsInput {
  /**
   * Encoded representation of {@link CreateCollaborationOptionalsInput}.
   *
   * @see {@link CreateCollaborationOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: CreateCollaborationQueryParams.Encoded | undefined
    readonly headers?: CreateCollaborationHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateCollaborationRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateCollaborationRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateCollaborationRequestBody extends S.Opaque<
  CreateCollaborationRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    item: S.suspend(
      (): S.ConstraintCodec<CreateCollaborationRequestBodyItemField, CreateCollaborationRequestBodyItemField.Encoded> =>
        CreateCollaborationRequestBodyItemField
    ).pipe(S.annotateKey({ description: "The item to attach the comment to." })),
    accessibleBy: S.suspend(
      (): S.ConstraintCodec<
        CreateCollaborationRequestBodyAccessibleByField,
        CreateCollaborationRequestBodyAccessibleByField.Encoded
      > => CreateCollaborationRequestBodyAccessibleByField
    ).pipe(S.annotateKey({ description: "The user or group to give access to the item." })),
    role: S.suspend(
      (): S.ConstraintCodec<CreateCollaborationRequestBodyRoleField, CreateCollaborationRequestBodyRoleField.Encoded> =>
        CreateCollaborationRequestBodyRoleField
    ).pipe(S.annotateKey({ description: "The level of access granted." })),
    ...CollaborationFields3.fields,
    ...CreateCollaborationRequestBodyFields2.fields,
    ...CreateCollaborationRequestBodyFields.fields,
    expiresAt: S.suspend((): S.ConstraintCodec<BoxSdkDateTime, BoxSdkDateTime.Encoded> => BoxSdkDateTime).pipe(
      S.annotateKey({
        description:
          "Set the expiration date for the collaboration. At this date, the collaboration will be automatically removed from the item. This feature will only work if the **Automatically remove invited collaborators: Allow folder owners to extend the expiry date** setting has been enabled in the **Enterprise Settings** of the **Admin Console**. When the setting is not enabled, collaborations can not have an expiry date and a value for this field will be result in an error."
      }),
      S.optional
    )
  }).pipe(
    $I.annotate("CreateCollaborationRequestBody", {
      description: "The Box API's CreateCollaborationRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateCollaborationRequestBody {
  /**
   * Encoded representation of {@link CreateCollaborationRequestBody}.
   *
   * @see {@link CreateCollaborationRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CollaborationFields3.Encoded,
      CreateCollaborationRequestBodyFields2.Encoded,
      CreateCollaborationRequestBodyFields.Encoded {
    readonly item: CreateCollaborationRequestBodyItemField.Encoded
    readonly accessibleBy: CreateCollaborationRequestBodyAccessibleByField.Encoded
    readonly role: CreateCollaborationRequestBodyRoleField.Encoded
  }
}

/**
 * The Box API's CreateFileUploadSessionCommitByUrlRequestBody record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionCommitByUrlRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitByUrlRequestBody extends S.Opaque<
  CreateFileUploadSessionCommitByUrlRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    parts: S.suspend((): S.ConstraintCodec<UploadPart, UploadPart.Encoded> => UploadPart).pipe(
      S.Array,
      S.annotateKey({
        description:
          "The list details for the uploaded parts. Each entry can include `sha1` or `sha512`. Include `sha512` on every entry or on none of them. A request where only some entries include `sha512` is rejected. Include parts that the server already has, returned as `hits` by the [`Plan upload session`](https://developer.box.com/reference/post-files-upload-sessions-id-plan) endpoint. Use the `part_id`, `offset`, and `size` from the plan response. If the other entries include `sha512`, include the `sha512` value from the plan response. Otherwise, leave the hash out of these entries."
      })
    )
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitByUrlRequestBody", {
      description: "The Box API's CreateFileUploadSessionCommitByUrlRequestBody record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitByUrlRequestBody {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitByUrlRequestBody}.
   *
   * @see {@link CreateFileUploadSessionCommitByUrlRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly parts: ReadonlyArray<UploadPart.Encoded>
  }
}

/**
 * The Box API's CreateFileUploadSessionCommitHeadersInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionCommitHeadersInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionCommitHeadersInput extends S.Opaque<
  CreateFileUploadSessionCommitHeadersInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionCommitByUrlHeadersInput.fields
  }).pipe(
    $I.annotate("CreateFileUploadSessionCommitHeadersInput", {
      description: "The Box API's CreateFileUploadSessionCommitHeadersInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionCommitHeadersInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionCommitHeadersInput}.
   *
   * @see {@link CreateFileUploadSessionCommitHeadersInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateFileUploadSessionCommitByUrlHeadersInput.Encoded {}
}

/**
 * The Box API's CreateFileUploadSessionForExistingFileOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionForExistingFileOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionForExistingFileOptionalsInput extends S.Opaque<
  CreateFileUploadSessionForExistingFileOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<
        CreateFileUploadSessionForExistingFileHeaders,
        CreateFileUploadSessionForExistingFileHeaders.Encoded
      > => CreateFileUploadSessionForExistingFileHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateFileUploadSessionForExistingFileOptionalsInput", {
      description:
        "The Box API's CreateFileUploadSessionForExistingFileOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionForExistingFileOptionalsInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionForExistingFileOptionalsInput}.
   *
   * @see {@link CreateFileUploadSessionForExistingFileOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateFileUploadSessionForExistingFileHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateFileUploadSessionOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionOptionalsInput extends S.Opaque<
  CreateFileUploadSessionOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<CreateFileUploadSessionHeaders, CreateFileUploadSessionHeaders.Encoded> =>
        CreateFileUploadSessionHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateFileUploadSessionOptionalsInput", {
      description: "The Box API's CreateFileUploadSessionOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionOptionalsInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionOptionalsInput}.
   *
   * @see {@link CreateFileUploadSessionOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateFileUploadSessionHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateFileUploadSessionPlanByUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionPlanByUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionPlanByUrlOptionalsInput extends S.Opaque<
  CreateFileUploadSessionPlanByUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<CreateFileUploadSessionPlanByUrlHeaders, CreateFileUploadSessionPlanByUrlHeaders.Encoded> =>
        CreateFileUploadSessionPlanByUrlHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateFileUploadSessionPlanByUrlOptionalsInput", {
      description: "The Box API's CreateFileUploadSessionPlanByUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionPlanByUrlOptionalsInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionPlanByUrlOptionalsInput}.
   *
   * @see {@link CreateFileUploadSessionPlanByUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateFileUploadSessionPlanByUrlHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateFileUploadSessionPlanOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFileUploadSessionPlanOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFileUploadSessionPlanOptionalsInput extends S.Opaque<
  CreateFileUploadSessionPlanOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<CreateFileUploadSessionPlanHeaders, CreateFileUploadSessionPlanHeaders.Encoded> =>
        CreateFileUploadSessionPlanHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateFileUploadSessionPlanOptionalsInput", {
      description: "The Box API's CreateFileUploadSessionPlanOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFileUploadSessionPlanOptionalsInput {
  /**
   * Encoded representation of {@link CreateFileUploadSessionPlanOptionalsInput}.
   *
   * @see {@link CreateFileUploadSessionPlanOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateFileUploadSessionPlanHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateFolderOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateFolderOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFolderOptionalsInput extends S.Opaque<
  CreateFolderOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<CreateFolderQueryParams, CreateFolderQueryParams.Encoded> => CreateFolderQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<CreateFolderHeaders, CreateFolderHeaders.Encoded> => CreateFolderHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateFolderOptionalsInput", {
      description: "The Box API's CreateFolderOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFolderOptionalsInput {
  /**
   * Encoded representation of {@link CreateFolderOptionalsInput}.
   *
   * @see {@link CreateFolderOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: CreateFolderQueryParams.Encoded | undefined
    readonly headers?: CreateFolderHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateFolderRequestBodyParentField record, as box-node-sdk declares it.
 *
 * @see {@link CreateFolderRequestBodyParentField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateFolderRequestBodyParentField extends S.Opaque<
  CreateFolderRequestBodyParentField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFolderRequestBodyParentField.fields
  }).pipe(
    $I.annotate("CreateFolderRequestBodyParentField", {
      description: "The Box API's CreateFolderRequestBodyParentField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateFolderRequestBodyParentField {
  /**
   * Encoded representation of {@link CreateFolderRequestBodyParentField}.
   *
   * @see {@link CreateFolderRequestBodyParentField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CopyFolderRequestBodyParentField.Encoded {}
}

/**
 * The Box API's CreateSignRequestOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateSignRequestOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateSignRequestOptionalsInput extends S.Opaque<
  CreateSignRequestOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<CreateSignRequestHeaders, CreateSignRequestHeaders.Encoded> => CreateSignRequestHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateSignRequestOptionalsInput", {
      description: "The Box API's CreateSignRequestOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateSignRequestOptionalsInput {
  /**
   * Encoded representation of {@link CreateSignRequestOptionalsInput}.
   *
   * @see {@link CreateSignRequestOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateSignRequestHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateUserOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateUserOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserOptionalsInput extends S.Opaque<CreateUserOptionalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<CreateUserQueryParams, CreateUserQueryParams.Encoded> => CreateUserQueryParams
    ).pipe(S.optional),
    headers: S.suspend((): S.ConstraintCodec<CreateUserHeaders, CreateUserHeaders.Encoded> => CreateUserHeaders).pipe(
      S.optional
    ),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateUserOptionalsInput", {
      description: "The Box API's CreateUserOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateUserOptionalsInput {
  /**
   * Encoded representation of {@link CreateUserOptionalsInput}.
   *
   * @see {@link CreateUserOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: CreateUserQueryParams.Encoded | undefined
    readonly headers?: CreateUserHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each.
 *
 * @see {@link CreateUserRequestBodyFields3.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateUserRequestBodyFields3 extends S.Opaque<
  CreateUserRequestBodyFields3,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    language: S.String.pipe(
      S.annotateKey({
        description:
          "The language of the user, formatted in modified version of the [ISO 639-1](https://developer.box.com/guides/api-calls/language-codes) format."
      }),
      S.optional
    ),
    isSyncEnabled: S.Boolean.pipe(S.annotateKey({ description: "Whether the user can use Box Sync." }), S.optional),
    ...CreateUserRequestBodyFields2.fields,
    jobTitle: S.String.pipe(S.annotateKey({ description: "The user’s job title." }), S.optional),
    phone: S.String.pipe(S.annotateKey({ description: "The user’s phone number." }), S.optional),
    address: S.String.pipe(S.annotateKey({ description: "The user’s address." }), S.optional)
  }).pipe(
    $I.annotate("CreateUserRequestBodyFields3", {
      description: "The fields CreateUserRequestBody writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace CreateUserRequestBodyFields3 {
  /**
   * Encoded representation of {@link CreateUserRequestBodyFields3}.
   *
   * @see {@link CreateUserRequestBodyFields3} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateUserRequestBodyFields2.Encoded {
    readonly language?: string | undefined
    readonly isSyncEnabled?: boolean | undefined
  }
}

/**
 * The Box API's CreateWebhookOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateWebhookOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateWebhookOptionalsInput extends S.Opaque<
  CreateWebhookOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<CreateWebhookHeaders, CreateWebhookHeaders.Encoded> => CreateWebhookHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateWebhookOptionalsInput", {
      description: "The Box API's CreateWebhookOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateWebhookOptionalsInput {
  /**
   * Encoded representation of {@link CreateWebhookOptionalsInput}.
   *
   * @see {@link CreateWebhookOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateWebhookHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's CreateWebhookRequestBodyTargetField record, as box-node-sdk declares it.
 *
 * @see {@link CreateWebhookRequestBodyTargetField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateWebhookRequestBodyTargetField extends S.Opaque<
  CreateWebhookRequestBodyTargetField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateWebhookRequestBodyTargetFieldFields.fields,
    type: S.suspend(
      (): S.ConstraintCodec<CreateWebhookRequestBodyTargetTypeField, CreateWebhookRequestBodyTargetTypeField.Encoded> =>
        CreateWebhookRequestBodyTargetTypeField
    ).pipe(S.annotateKey({ description: "The type of item to trigger a webhook." }), S.optional)
  }).pipe(
    $I.annotate("CreateWebhookRequestBodyTargetField", {
      description: "The Box API's CreateWebhookRequestBodyTargetField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateWebhookRequestBodyTargetField {
  /**
   * Encoded representation of {@link CreateWebhookRequestBodyTargetField}.
   *
   * @see {@link CreateWebhookRequestBodyTargetField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends CreateWebhookRequestBodyTargetFieldFields.Encoded {
    readonly type?: CreateWebhookRequestBodyTargetTypeField.Encoded | undefined
  }
}

/**
 * The Box API's CreateZipDownloadOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link CreateZipDownloadOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CreateZipDownloadOptionalsInput extends S.Opaque<
  CreateZipDownloadOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<CreateZipDownloadHeaders, CreateZipDownloadHeaders.Encoded> => CreateZipDownloadHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("CreateZipDownloadOptionalsInput", {
      description: "The Box API's CreateZipDownloadOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace CreateZipDownloadOptionalsInput {
  /**
   * Encoded representation of {@link CreateZipDownloadOptionalsInput}.
   *
   * @see {@link CreateZipDownloadOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: CreateZipDownloadHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DeleteCollaborationByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteCollaborationByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteCollaborationByIdOptionalsInput extends S.Opaque<
  DeleteCollaborationByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteCollaborationByIdHeaders, DeleteCollaborationByIdHeaders.Encoded> =>
        DeleteCollaborationByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteCollaborationByIdOptionalsInput", {
      description: "The Box API's DeleteCollaborationByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteCollaborationByIdOptionalsInput {
  /**
   * Encoded representation of {@link DeleteCollaborationByIdOptionalsInput}.
   *
   * @see {@link DeleteCollaborationByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: DeleteCollaborationByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DeleteFileByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFileByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFileByIdOptionalsInput extends S.Opaque<
  DeleteFileByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteFileByIdHeaders, DeleteFileByIdHeaders.Encoded> => DeleteFileByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteFileByIdOptionalsInput", {
      description: "The Box API's DeleteFileByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFileByIdOptionalsInput {
  /**
   * Encoded representation of {@link DeleteFileByIdOptionalsInput}.
   *
   * @see {@link DeleteFileByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: DeleteFileByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DeleteFileUploadSessionByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFileUploadSessionByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFileUploadSessionByIdOptionalsInput extends S.Opaque<
  DeleteFileUploadSessionByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteFileUploadSessionByIdHeaders, DeleteFileUploadSessionByIdHeaders.Encoded> =>
        DeleteFileUploadSessionByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteFileUploadSessionByIdOptionalsInput", {
      description: "The Box API's DeleteFileUploadSessionByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFileUploadSessionByIdOptionalsInput {
  /**
   * Encoded representation of {@link DeleteFileUploadSessionByIdOptionalsInput}.
   *
   * @see {@link DeleteFileUploadSessionByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: DeleteFileUploadSessionByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DeleteFileUploadSessionByUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFileUploadSessionByUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFileUploadSessionByUrlOptionalsInput extends S.Opaque<
  DeleteFileUploadSessionByUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteFileUploadSessionByUrlHeaders, DeleteFileUploadSessionByUrlHeaders.Encoded> =>
        DeleteFileUploadSessionByUrlHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteFileUploadSessionByUrlOptionalsInput", {
      description: "The Box API's DeleteFileUploadSessionByUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFileUploadSessionByUrlOptionalsInput {
  /**
   * Encoded representation of {@link DeleteFileUploadSessionByUrlOptionalsInput}.
   *
   * @see {@link DeleteFileUploadSessionByUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: DeleteFileUploadSessionByUrlHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DeleteFolderByIdHeaders record, as box-node-sdk declares it.
 *
 * @see {@link DeleteFolderByIdHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteFolderByIdHeaders extends S.Opaque<DeleteFolderByIdHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DeleteFileByIdHeaders.fields
  }).pipe(
    $I.annotate("DeleteFolderByIdHeaders", {
      description: "The Box API's DeleteFolderByIdHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteFolderByIdHeaders {
  /**
   * Encoded representation of {@link DeleteFolderByIdHeaders}.
   *
   * @see {@link DeleteFolderByIdHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends DeleteFileByIdHeaders.Encoded {}
}

/**
 * The Box API's DeleteUserAvatarOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteUserAvatarOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteUserAvatarOptionalsInput extends S.Opaque<
  DeleteUserAvatarOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteUserAvatarHeaders, DeleteUserAvatarHeaders.Encoded> => DeleteUserAvatarHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteUserAvatarOptionalsInput", {
      description: "The Box API's DeleteUserAvatarOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteUserAvatarOptionalsInput {
  /**
   * Encoded representation of {@link DeleteUserAvatarOptionalsInput}.
   *
   * @see {@link DeleteUserAvatarOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: DeleteUserAvatarHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DeleteUserByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteUserByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteUserByIdOptionalsInput extends S.Opaque<
  DeleteUserByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<DeleteUserByIdQueryParams, DeleteUserByIdQueryParams.Encoded> => DeleteUserByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteUserByIdHeaders, DeleteUserByIdHeaders.Encoded> => DeleteUserByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteUserByIdOptionalsInput", {
      description: "The Box API's DeleteUserByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteUserByIdOptionalsInput {
  /**
   * Encoded representation of {@link DeleteUserByIdOptionalsInput}.
   *
   * @see {@link DeleteUserByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: DeleteUserByIdQueryParams.Encoded | undefined
    readonly headers?: DeleteUserByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's DeleteWebhookByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link DeleteWebhookByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DeleteWebhookByIdOptionalsInput extends S.Opaque<
  DeleteWebhookByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<DeleteWebhookByIdHeaders, DeleteWebhookByIdHeaders.Encoded> => DeleteWebhookByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("DeleteWebhookByIdOptionalsInput", {
      description: "The Box API's DeleteWebhookByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace DeleteWebhookByIdOptionalsInput {
  /**
   * Encoded representation of {@link DeleteWebhookByIdOptionalsInput}.
   *
   * @see {@link DeleteWebhookByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: DeleteWebhookByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * What a caller gives box-node-sdk's events.getEventsWithLongPolling operation.
 *
 * @see {@link EventsGetEventsWithLongPollingPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class EventsGetEventsWithLongPollingPayload extends S.Opaque<
  EventsGetEventsWithLongPollingPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headersInput: S.suspend(
      (): S.ConstraintCodec<GetEventsWithLongPollingHeadersInput, GetEventsWithLongPollingHeadersInput.Encoded> =>
        GetEventsWithLongPollingHeadersInput
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("EventsGetEventsWithLongPollingPayload", {
      description: "What a caller gives box-node-sdk's events.getEventsWithLongPolling operation."
    })
  )
) {}

export declare namespace EventsGetEventsWithLongPollingPayload {
  /**
   * Encoded representation of {@link EventsGetEventsWithLongPollingPayload}.
   *
   * @see {@link EventsGetEventsWithLongPollingPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headersInput?: GetEventsWithLongPollingHeadersInput.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's FolderFullClassificationField record, as box-node-sdk declares it.
 *
 * @see {@link FolderFullClassificationField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderFullClassificationField extends S.Opaque<
  FolderFullClassificationField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileFullClassificationField.fields
  }).pipe(
    $I.annotate("FolderFullClassificationField", {
      description: "The Box API's FolderFullClassificationField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderFullClassificationField {
  /**
   * Encoded representation of {@link FolderFullClassificationField}.
   *
   * @see {@link FolderFullClassificationField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends FileFullClassificationField.Encoded {}
}

/**
 * The Box API's FolderFullPermissionsField record, as box-node-sdk declares it.
 *
 * @see {@link FolderFullPermissionsField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FolderFullPermissionsField extends S.Opaque<
  FolderFullPermissionsField,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...FileFullPermissionsFieldFields.fields,
    ...FileFullPermissionsFieldFields4.fields,
    canUpload: S.Boolean.pipe(S.annotateKey({ description: "Specifies if the user can upload into this folder." })),
    ...FileFullPermissionsFieldFields2.fields,
    canApplyWatermark: S.Boolean.pipe(
      S.annotateKey({ description: "Specifies if the user can apply a watermark to this folder and its contents." }),
      S.optional
    )
  }).pipe(
    $I.annotate("FolderFullPermissionsField", {
      description: "The Box API's FolderFullPermissionsField record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace FolderFullPermissionsField {
  /**
   * Encoded representation of {@link FolderFullPermissionsField}.
   *
   * @see {@link FolderFullPermissionsField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      FileFullPermissionsFieldFields.Encoded,
      FileFullPermissionsFieldFields4.Encoded,
      FileFullPermissionsFieldFields2.Encoded {}
}

/**
 * What box-node-sdk's folderMetadata.getFolderMetadataById operation answers.
 *
 * @see {@link FolderMetadataGetFolderMetadataByIdSuccess.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FolderMetadataGetFolderMetadataByIdSuccess = S.suspend(
  (): S.ConstraintCodec<MetadataFull, MetadataFull.Encoded> => MetadataFull
).pipe(
  $I.annotate("FolderMetadataGetFolderMetadataByIdSuccess", {
    description: "What box-node-sdk's folderMetadata.getFolderMetadataById operation answers."
  })
)

export type FolderMetadataGetFolderMetadataByIdSuccess = typeof FolderMetadataGetFolderMetadataByIdSuccess.Type

export declare namespace FolderMetadataGetFolderMetadataByIdSuccess {
  /**
   * Encoded representation of {@link FolderMetadataGetFolderMetadataByIdSuccess}.
   *
   * @see {@link FolderMetadataGetFolderMetadataByIdSuccess} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = MetadataFull.Encoded
}

/**
 * The Box API's GetCollaborationByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetCollaborationByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationByIdOptionalsInput extends S.Opaque<
  GetCollaborationByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetCollaborationByIdQueryParams, GetCollaborationByIdQueryParams.Encoded> =>
        GetCollaborationByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetCollaborationByIdHeaders, GetCollaborationByIdHeaders.Encoded> =>
        GetCollaborationByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetCollaborationByIdOptionalsInput", {
      description: "The Box API's GetCollaborationByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetCollaborationByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetCollaborationByIdOptionalsInput}.
   *
   * @see {@link GetCollaborationByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetCollaborationByIdQueryParams.Encoded | undefined
    readonly headers?: GetCollaborationByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetCollaborationsOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetCollaborationsOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationsOptionalsInput extends S.Opaque<
  GetCollaborationsOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetCollaborationsHeaders, GetCollaborationsHeaders.Encoded> => GetCollaborationsHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetCollaborationsOptionalsInput", {
      description: "The Box API's GetCollaborationsOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetCollaborationsOptionalsInput {
  /**
   * Encoded representation of {@link GetCollaborationsOptionalsInput}.
   *
   * @see {@link GetCollaborationsOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetCollaborationsHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetCollaborationsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetCollaborationsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetCollaborationsQueryParams extends S.Opaque<
  GetCollaborationsQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    status: S.suspend(
      (): S.ConstraintCodec<GetCollaborationsQueryParamsStatusField, GetCollaborationsQueryParamsStatusField.Encoded> =>
        GetCollaborationsQueryParamsStatusField
    ).pipe(S.annotateKey({ description: "The status of the collaborations to retrieve." })),
    ...CopyFileQueryParams.fields,
    ...GetCollaborationsQueryParamsFields2.fields,
    ...GetCollaborationsQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetCollaborationsQueryParams", {
      description: "The Box API's GetCollaborationsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetCollaborationsQueryParams {
  /**
   * Encoded representation of {@link GetCollaborationsQueryParams}.
   *
   * @see {@link GetCollaborationsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CopyFileQueryParams.Encoded,
      GetCollaborationsQueryParamsFields2.Encoded,
      GetCollaborationsQueryParamsFields.Encoded {
    readonly status: GetCollaborationsQueryParamsStatusField.Encoded
  }
}

/**
 * The Box API's GetDownloadFileUrlHeaders record, as box-node-sdk declares it.
 *
 * @see {@link GetDownloadFileUrlHeaders.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetDownloadFileUrlHeaders extends S.Opaque<GetDownloadFileUrlHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DownloadFileHeaders.fields
  }).pipe(
    $I.annotate("GetDownloadFileUrlHeaders", {
      description: "The Box API's GetDownloadFileUrlHeaders record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetDownloadFileUrlHeaders {
  /**
   * Encoded representation of {@link GetDownloadFileUrlHeaders}.
   *
   * @see {@link GetDownloadFileUrlHeaders} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends DownloadFileHeaders.Encoded {}
}

/**
 * The Box API's GetDownloadFileUrlQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetDownloadFileUrlQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetDownloadFileUrlQueryParams extends S.Opaque<
  GetDownloadFileUrlQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...DownloadFileQueryParams.fields
  }).pipe(
    $I.annotate("GetDownloadFileUrlQueryParams", {
      description: "The Box API's GetDownloadFileUrlQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetDownloadFileUrlQueryParams {
  /**
   * Encoded representation of {@link GetDownloadFileUrlQueryParams}.
   *
   * @see {@link GetDownloadFileUrlQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends DownloadFileQueryParams.Encoded {}
}

/**
 * The Box API's GetEnterpriseMetadataTemplatesQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetEnterpriseMetadataTemplatesQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEnterpriseMetadataTemplatesQueryParams extends S.Opaque<
  GetEnterpriseMetadataTemplatesQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetEnterpriseMetadataTemplatesQueryParamsFields2.fields,
    ...GetCollaborationsQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetEnterpriseMetadataTemplatesQueryParams", {
      description: "The Box API's GetEnterpriseMetadataTemplatesQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetEnterpriseMetadataTemplatesQueryParams {
  /**
   * Encoded representation of {@link GetEnterpriseMetadataTemplatesQueryParams}.
   *
   * @see {@link GetEnterpriseMetadataTemplatesQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends GetEnterpriseMetadataTemplatesQueryParamsFields2.Encoded, GetCollaborationsQueryParamsFields.Encoded {}
}

/**
 * The Box API's GetEventsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetEventsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetEventsQueryParams extends S.Opaque<GetEventsQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    streamType: S.suspend(
      (): S.ConstraintCodec<GetEventsQueryParamsStreamTypeField, GetEventsQueryParamsStreamTypeField.Encoded> =>
        GetEventsQueryParamsStreamTypeField
    ).pipe(
      S.annotateKey({
        description:
          "Defines the type of events that are returned * `all` returns everything for a user and is the default * `changes` returns events that may cause file tree changes such as file updates or collaborations. * `sync` is similar to `changes` but only applies to synced folders * `admin_logs` returns all events for an entire enterprise and requires the user making the API call to have admin permissions. This stream type is for programmatically pulling from a 1 year history of events across all users within the enterprise and within a `created_after` and `created_before` time frame. The complete history of events will be returned in chronological order based on the event time, but latency will be much higher than `admin_logs_streaming`. * `admin_logs_streaming` returns all events for an entire enterprise and requires the user making the API call to have admin permissions. This stream type is for polling for recent events across all users within the enterprise. Latency will be much lower than `admin_logs`, but events will not be returned in chronological order and may contain duplicates."
      }),
      S.optional
    ),
    ...GetEventStreamQueryParamsFields2.fields,
    eventType: S.suspend(
      (): S.ConstraintCodec<GetEventsQueryParamsEventTypeField, GetEventsQueryParamsEventTypeField.Encoded> =>
        GetEventsQueryParamsEventTypeField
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
    $I.annotate("GetEventsQueryParams", {
      description: "The Box API's GetEventsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetEventsQueryParams {
  /**
   * Encoded representation of {@link GetEventsQueryParams}.
   *
   * @see {@link GetEventsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEventStreamQueryParamsFields2.Encoded, GetEventStreamQueryParamsFields.Encoded {
    readonly streamType?: GetEventsQueryParamsStreamTypeField.Encoded | undefined
    readonly eventType?: ReadonlyArray<GetEventsQueryParamsEventTypeField.Encoded> | undefined
  }
}

/**
 * The Box API's GetFileByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileByIdOptionalsInput extends S.Opaque<GetFileByIdOptionalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFileByIdQueryParams, GetFileByIdQueryParams.Encoded> => GetFileByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileByIdHeaders, GetFileByIdHeaders.Encoded> => GetFileByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileByIdOptionalsInput", {
      description: "The Box API's GetFileByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetFileByIdOptionalsInput}.
   *
   * @see {@link GetFileByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFileByIdQueryParams.Encoded | undefined
    readonly headers?: GetFileByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFileCollaborationsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFileCollaborationsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileCollaborationsQueryParams extends S.Opaque<
  GetFileCollaborationsQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CopyFileQueryParams.fields,
    ...GetCollaborationsQueryParamsFields.fields,
    ...GetEnterpriseMetadataTemplatesQueryParamsFields2.fields
  }).pipe(
    $I.annotate("GetFileCollaborationsQueryParams", {
      description: "The Box API's GetFileCollaborationsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileCollaborationsQueryParams {
  /**
   * Encoded representation of {@link GetFileCollaborationsQueryParams}.
   *
   * @see {@link GetFileCollaborationsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CopyFileQueryParams.Encoded,
      GetCollaborationsQueryParamsFields.Encoded,
      GetEnterpriseMetadataTemplatesQueryParamsFields2.Encoded {}
}

/**
 * The Box API's GetFileThumbnailUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileThumbnailUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileThumbnailUrlOptionalsInput extends S.Opaque<
  GetFileThumbnailUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFileThumbnailUrlQueryParams, GetFileThumbnailUrlQueryParams.Encoded> =>
        GetFileThumbnailUrlQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileThumbnailUrlHeaders, GetFileThumbnailUrlHeaders.Encoded> =>
        GetFileThumbnailUrlHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileThumbnailUrlOptionalsInput", {
      description: "The Box API's GetFileThumbnailUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileThumbnailUrlOptionalsInput {
  /**
   * Encoded representation of {@link GetFileThumbnailUrlOptionalsInput}.
   *
   * @see {@link GetFileThumbnailUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFileThumbnailUrlQueryParams.Encoded | undefined
    readonly headers?: GetFileThumbnailUrlHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFileUploadSessionByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionByIdOptionalsInput extends S.Opaque<
  GetFileUploadSessionByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionByIdHeaders, GetFileUploadSessionByIdHeaders.Encoded> =>
        GetFileUploadSessionByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileUploadSessionByIdOptionalsInput", {
      description: "The Box API's GetFileUploadSessionByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetFileUploadSessionByIdOptionalsInput}.
   *
   * @see {@link GetFileUploadSessionByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetFileUploadSessionByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFileUploadSessionByUrlOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionByUrlOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionByUrlOptionalsInput extends S.Opaque<
  GetFileUploadSessionByUrlOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetFileUploadSessionByUrlHeaders, GetFileUploadSessionByUrlHeaders.Encoded> =>
        GetFileUploadSessionByUrlHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFileUploadSessionByUrlOptionalsInput", {
      description: "The Box API's GetFileUploadSessionByUrlOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionByUrlOptionalsInput {
  /**
   * Encoded representation of {@link GetFileUploadSessionByUrlOptionalsInput}.
   *
   * @see {@link GetFileUploadSessionByUrlOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetFileUploadSessionByUrlHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFileUploadSessionPartsByUrlQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFileUploadSessionPartsByUrlQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFileUploadSessionPartsByUrlQueryParams extends S.Opaque<
  GetFileUploadSessionPartsByUrlQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetCollaborationsQueryParamsFields2.fields,
    ...GetCollaborationsQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetFileUploadSessionPartsByUrlQueryParams", {
      description: "The Box API's GetFileUploadSessionPartsByUrlQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFileUploadSessionPartsByUrlQueryParams {
  /**
   * Encoded representation of {@link GetFileUploadSessionPartsByUrlQueryParams}.
   *
   * @see {@link GetFileUploadSessionPartsByUrlQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends GetCollaborationsQueryParamsFields2.Encoded, GetCollaborationsQueryParamsFields.Encoded {}
}

/**
 * The Box API's GetFolderByIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderByIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderByIdQueryParams extends S.Opaque<GetFolderByIdQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...GetFileByIdQueryParams.fields,
    sort: S.suspend(
      (): S.ConstraintCodec<GetFolderByIdQueryParamsSortField, GetFolderByIdQueryParamsSortField.Encoded> =>
        GetFolderByIdQueryParamsSortField
    ).pipe(
      S.annotateKey({
        description:
          "Defines the **second** attribute by which items are sorted. The folder type affects the way the items are sorted: * **Standard folder**: Items are always sorted by their `type` first, with folders listed before files, and files listed before web links. * **Root folder**: This parameter is not supported for marker-based pagination on the root folder (the folder with an `id` of `0`). * **Shared folder with parent path to the associated folder visible to the collaborator**: Items are always sorted by their `type` first, with folders listed before files, and files listed before web links."
      }),
      S.optional
    ),
    direction: S.suspend(
      (): S.ConstraintCodec<GetFolderByIdQueryParamsDirectionField, GetFolderByIdQueryParamsDirectionField.Encoded> =>
        GetFolderByIdQueryParamsDirectionField
    ).pipe(
      S.annotateKey({
        description:
          "The direction to sort results in. This can be either in alphabetical ascending (`ASC`) or descending (`DESC`) order."
      }),
      S.optional
    ),
    ...CollaborationsOffsetPaginatedFields.fields,
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "The offset of the item at which to begin the response. Offset-based pagination is not guaranteed to work reliably for high offset values and may fail for large datasets. In those cases, reduce the number of items in the folder (for example, by restructuring the folder into smaller subfolders) before retrying the request."
      }),
      S.optional
    ),
    ...GetCollaborationsQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetFolderByIdQueryParams", {
      description: "The Box API's GetFolderByIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderByIdQueryParams {
  /**
   * Encoded representation of {@link GetFolderByIdQueryParams}.
   *
   * @see {@link GetFolderByIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      GetFileByIdQueryParams.Encoded,
      CollaborationsOffsetPaginatedFields.Encoded,
      GetCollaborationsQueryParamsFields.Encoded {
    readonly sort?: GetFolderByIdQueryParamsSortField.Encoded | undefined
    readonly direction?: GetFolderByIdQueryParamsDirectionField.Encoded | undefined
  }
}

/**
 * The fields GetFolderItemsQueryParams writes as other Box models do, declared once and spread into each.
 *
 * @see {@link GetFolderItemsQueryParamsFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderItemsQueryParamsFields extends S.Opaque<
  GetFolderItemsQueryParamsFields,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    usemarker: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Specifies whether to use marker-based pagination instead of offset-based pagination. Only one pagination method can be used at a time. By setting this value to true, the API will return a `marker` field that can be passed as a parameter to this endpoint to get the next page of the response."
      }),
      S.optional
    ),
    ...GetEnterpriseMetadataTemplatesQueryParamsFields2.fields
  }).pipe(
    $I.annotate("GetFolderItemsQueryParamsFields", {
      description:
        "The fields GetFolderItemsQueryParams writes as other Box models do, declared once and spread into each."
    })
  )
) {}

export declare namespace GetFolderItemsQueryParamsFields {
  /**
   * Encoded representation of {@link GetFolderItemsQueryParamsFields}.
   *
   * @see {@link GetFolderItemsQueryParamsFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends GetEnterpriseMetadataTemplatesQueryParamsFields2.Encoded {
    readonly usemarker?: boolean | undefined
  }
}

/**
 * The Box API's GetFolderMetadataByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderMetadataByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderMetadataByIdOptionalsInput extends S.Opaque<
  GetFolderMetadataByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetFolderMetadataByIdHeaders, GetFolderMetadataByIdHeaders.Encoded> =>
        GetFolderMetadataByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFolderMetadataByIdOptionalsInput", {
      description: "The Box API's GetFolderMetadataByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderMetadataByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetFolderMetadataByIdOptionalsInput}.
   *
   * @see {@link GetFolderMetadataByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetFolderMetadataByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetFolderMetadataOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetFolderMetadataOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetFolderMetadataOptionalsInput extends S.Opaque<
  GetFolderMetadataOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<GetFolderMetadataQueryParams, GetFolderMetadataQueryParams.Encoded> =>
        GetFolderMetadataQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetFolderMetadataHeaders, GetFolderMetadataHeaders.Encoded> => GetFolderMetadataHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetFolderMetadataOptionalsInput", {
      description: "The Box API's GetFolderMetadataOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetFolderMetadataOptionalsInput {
  /**
   * Encoded representation of {@link GetFolderMetadataOptionalsInput}.
   *
   * @see {@link GetFolderMetadataOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetFolderMetadataQueryParams.Encoded | undefined
    readonly headers?: GetFolderMetadataHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetGroupCollaborationsQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetGroupCollaborationsQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetGroupCollaborationsQueryParams extends S.Opaque<
  GetGroupCollaborationsQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GetCollaborationsQueryParamsFields.fields,
    ...GetCollaborationsQueryParamsFields2.fields
  }).pipe(
    $I.annotate("GetGroupCollaborationsQueryParams", {
      description: "The Box API's GetGroupCollaborationsQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetGroupCollaborationsQueryParams {
  /**
   * Encoded representation of {@link GetGroupCollaborationsQueryParams}.
   *
   * @see {@link GetGroupCollaborationsQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends GetCollaborationsQueryParamsFields.Encoded, GetCollaborationsQueryParamsFields2.Encoded {}
}

/**
 * The Box API's GetMetadataCascadePoliciesOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataCascadePoliciesOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataCascadePoliciesOptionalsInput extends S.Opaque<
  GetMetadataCascadePoliciesOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetMetadataCascadePoliciesHeaders, GetMetadataCascadePoliciesHeaders.Encoded> =>
        GetMetadataCascadePoliciesHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetMetadataCascadePoliciesOptionalsInput", {
      description: "The Box API's GetMetadataCascadePoliciesOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataCascadePoliciesOptionalsInput {
  /**
   * Encoded representation of {@link GetMetadataCascadePoliciesOptionalsInput}.
   *
   * @see {@link GetMetadataCascadePoliciesOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetMetadataCascadePoliciesHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetMetadataCascadePoliciesQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataCascadePoliciesQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataCascadePoliciesQueryParams extends S.Opaque<
  GetMetadataCascadePoliciesQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...CreateFileUploadSessionRequestBodyFields.fields,
    folderId: S.String.pipe(
      S.annotateKey({
        description:
          "Specifies which folder to return policies for. This can not be used on the root folder with ID `0`."
      })
    ),
    ownerEnterpriseId: S.String.pipe(
      S.annotateKey({
        description:
          "The ID of the enterprise ID for which to find metadata cascade policies. If not specified, it defaults to the current enterprise."
      }),
      S.optional
    ),
    ...GetEnterpriseMetadataTemplatesQueryParamsFields2.fields,
    ...GetCollaborationsQueryParamsFields2.fields
  }).pipe(
    $I.annotate("GetMetadataCascadePoliciesQueryParams", {
      description: "The Box API's GetMetadataCascadePoliciesQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataCascadePoliciesQueryParams {
  /**
   * Encoded representation of {@link GetMetadataCascadePoliciesQueryParams}.
   *
   * @see {@link GetMetadataCascadePoliciesQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CreateFileUploadSessionRequestBodyFields.Encoded,
      GetEnterpriseMetadataTemplatesQueryParamsFields2.Encoded,
      GetCollaborationsQueryParamsFields2.Encoded {
    readonly ownerEnterpriseId?: string | undefined
  }
}

/**
 * The Box API's GetMetadataCascadePolicyByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataCascadePolicyByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataCascadePolicyByIdOptionalsInput extends S.Opaque<
  GetMetadataCascadePolicyByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetMetadataCascadePolicyByIdHeaders, GetMetadataCascadePolicyByIdHeaders.Encoded> =>
        GetMetadataCascadePolicyByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetMetadataCascadePolicyByIdOptionalsInput", {
      description: "The Box API's GetMetadataCascadePolicyByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataCascadePolicyByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetMetadataCascadePolicyByIdOptionalsInput}.
   *
   * @see {@link GetMetadataCascadePolicyByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetMetadataCascadePolicyByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetMetadataTemplateByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataTemplateByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataTemplateByIdOptionalsInput extends S.Opaque<
  GetMetadataTemplateByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetMetadataTemplateByIdHeaders, GetMetadataTemplateByIdHeaders.Encoded> =>
        GetMetadataTemplateByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetMetadataTemplateByIdOptionalsInput", {
      description: "The Box API's GetMetadataTemplateByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataTemplateByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetMetadataTemplateByIdOptionalsInput}.
   *
   * @see {@link GetMetadataTemplateByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetMetadataTemplateByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetMetadataTemplateOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataTemplateOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataTemplateOptionalsInput extends S.Opaque<
  GetMetadataTemplateOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetMetadataTemplateHeaders, GetMetadataTemplateHeaders.Encoded> =>
        GetMetadataTemplateHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetMetadataTemplateOptionalsInput", {
      description: "The Box API's GetMetadataTemplateOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataTemplateOptionalsInput {
  /**
   * Encoded representation of {@link GetMetadataTemplateOptionalsInput}.
   *
   * @see {@link GetMetadataTemplateOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetMetadataTemplateHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetMetadataTemplatesByInstanceIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataTemplatesByInstanceIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataTemplatesByInstanceIdOptionalsInput extends S.Opaque<
  GetMetadataTemplatesByInstanceIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headers: S.suspend(
      (): S.ConstraintCodec<GetMetadataTemplatesByInstanceIdHeaders, GetMetadataTemplatesByInstanceIdHeaders.Encoded> =>
        GetMetadataTemplatesByInstanceIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetMetadataTemplatesByInstanceIdOptionalsInput", {
      description: "The Box API's GetMetadataTemplatesByInstanceIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataTemplatesByInstanceIdOptionalsInput {
  /**
   * Encoded representation of {@link GetMetadataTemplatesByInstanceIdOptionalsInput}.
   *
   * @see {@link GetMetadataTemplatesByInstanceIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headers?: GetMetadataTemplatesByInstanceIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

/**
 * The Box API's GetMetadataTemplatesByInstanceIdQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetMetadataTemplatesByInstanceIdQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetMetadataTemplatesByInstanceIdQueryParams extends S.Opaque<
  GetMetadataTemplatesByInstanceIdQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    metadataInstanceId: S.String.pipe(
      S.annotateKey({ description: "The ID of an instance of the metadata template to find." })
    ),
    ...GetEnterpriseMetadataTemplatesQueryParamsFields2.fields,
    ...GetCollaborationsQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetMetadataTemplatesByInstanceIdQueryParams", {
      description: "The Box API's GetMetadataTemplatesByInstanceIdQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetMetadataTemplatesByInstanceIdQueryParams {
  /**
   * Encoded representation of {@link GetMetadataTemplatesByInstanceIdQueryParams}.
   *
   * @see {@link GetMetadataTemplatesByInstanceIdQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends GetEnterpriseMetadataTemplatesQueryParamsFields2.Encoded, GetCollaborationsQueryParamsFields.Encoded {
    readonly metadataInstanceId: string
  }
}

/**
 * The Box API's GetRetentionPoliciesQueryParams record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPoliciesQueryParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPoliciesQueryParams extends S.Opaque<
  GetRetentionPoliciesQueryParams,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    policyName: S.String.pipe(
      S.annotateKey({ description: "Filters results by a case sensitive prefix of the name of retention policies." }),
      S.optional
    ),
    policyType: S.suspend(
      (): S.ConstraintCodec<
        GetRetentionPoliciesQueryParamsPolicyTypeField,
        GetRetentionPoliciesQueryParamsPolicyTypeField.Encoded
      > => GetRetentionPoliciesQueryParamsPolicyTypeField
    ).pipe(S.annotateKey({ description: "Filters results by the type of retention policy." }), S.optional),
    createdByUserId: S.String.pipe(
      S.annotateKey({ description: "Filters results by the ID of the user who created policy." }),
      S.optional
    ),
    ...CopyFileQueryParams.fields,
    ...GetCollaborationsQueryParamsFields.fields,
    ...GetRetentionPoliciesQueryParamsFields.fields
  }).pipe(
    $I.annotate("GetRetentionPoliciesQueryParams", {
      description: "The Box API's GetRetentionPoliciesQueryParams record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPoliciesQueryParams {
  /**
   * Encoded representation of {@link GetRetentionPoliciesQueryParams}.
   *
   * @see {@link GetRetentionPoliciesQueryParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded
    extends
      CopyFileQueryParams.Encoded,
      GetCollaborationsQueryParamsFields.Encoded,
      GetRetentionPoliciesQueryParamsFields.Encoded {
    readonly policyName?: string | undefined
    readonly policyType?: GetRetentionPoliciesQueryParamsPolicyTypeField.Encoded | undefined
    readonly createdByUserId?: string | undefined
  }
}

/**
 * The Box API's GetRetentionPolicyAssignmentByIdOptionalsInput record, as box-node-sdk declares it.
 *
 * @see {@link GetRetentionPolicyAssignmentByIdOptionalsInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GetRetentionPolicyAssignmentByIdOptionalsInput extends S.Opaque<
  GetRetentionPolicyAssignmentByIdOptionalsInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    queryParams: S.suspend(
      (): S.ConstraintCodec<
        GetRetentionPolicyAssignmentByIdQueryParams,
        GetRetentionPolicyAssignmentByIdQueryParams.Encoded
      > => GetRetentionPolicyAssignmentByIdQueryParams
    ).pipe(S.optional),
    headers: S.suspend(
      (): S.ConstraintCodec<GetRetentionPolicyAssignmentByIdHeaders, GetRetentionPolicyAssignmentByIdHeaders.Encoded> =>
        GetRetentionPolicyAssignmentByIdHeaders
    ).pipe(S.optional),
    cancellationToken: S.instanceOf(AbortSignal).pipe(S.optional)
  }).pipe(
    $I.annotate("GetRetentionPolicyAssignmentByIdOptionalsInput", {
      description: "The Box API's GetRetentionPolicyAssignmentByIdOptionalsInput record, as box-node-sdk declares it."
    })
  )
) {}

export declare namespace GetRetentionPolicyAssignmentByIdOptionalsInput {
  /**
   * Encoded representation of {@link GetRetentionPolicyAssignmentByIdOptionalsInput}.
   *
   * @see {@link GetRetentionPolicyAssignmentByIdOptionalsInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly queryParams?: GetRetentionPolicyAssignmentByIdQueryParams.Encoded | undefined
    readonly headers?: GetRetentionPolicyAssignmentByIdHeaders.Encoded | undefined
    readonly cancellationToken?: AbortSignal | undefined
  }
}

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
