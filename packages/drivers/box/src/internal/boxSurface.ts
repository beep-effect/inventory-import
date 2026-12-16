/**
 * The part of box-node-sdk the generator wraps: whole managers of `BoxClient`, and single `manager.method`
 * operations admitted without the rest of their manager.
 *
 * **Details**
 *
 * The driver wraps only the operations it is asked for, never the whole SDK: the full client is about eighty
 * managers, and their models cost the type-check millions of instantiations. A method outside both lists has no
 * generated operation, so calling it is a compile error, not a failure at run time. To add one, name its manager
 * or its `manager.method` here, keep the list sorted, and run the package's `generate` command.
 *
 * @packageDocumentation
 */

/**
 * `BoxClient` manager properties wrapped whole.
 *
 * **Details**
 *
 * - `avatars`: the streaming module's avatar upload and download.
 * - `chunkedUploads`: the chunked upload session's lifecycle.
 * - `downloads`: byte downloads.
 * - `events`: event polling and the event stream.
 * - `files`: file metadata, move, delete and thumbnails.
 * - `folders`: folder create, rename, move and item listing.
 * - `listCollaborations`: the collaborations of a folder.
 * - `uploads`: uploads and new versions.
 * - `userCollaborations`: creating, reading, changing and removing a collaboration.
 * - `users`: `users.getUserMe`, the read-only probe of the live test.
 * - `webhooks`: V2 webhooks.
 * - `zipDownloads`: zip download requests and their status.
 *
 * @category constants
 */
export const generatedManagers: ReadonlyArray<string> = [
  "avatars",
  "chunkedUploads",
  "downloads",
  "events",
  "files",
  "folders",
  "listCollaborations",
  "uploads",
  "userCollaborations",
  "users",
  "webhooks",
  "zipDownloads"
]

/**
 * Single SDK operations admitted without wrapping their whole manager, as `manager.method`.
 *
 * **Details**
 *
 * The metadata and retention reads serve metadata and retention discovery, which only Box's Business plan
 * offers; the `signRequests` and `signTemplates` entries are Box Sign's request and template surface.
 *
 * @category constants
 */
export const generatedOperations: ReadonlyArray<string> = [
  "folderMetadata.getFolderMetadata",
  "folderMetadata.getFolderMetadataById",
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
  "signTemplates.getSignTemplates"
]
