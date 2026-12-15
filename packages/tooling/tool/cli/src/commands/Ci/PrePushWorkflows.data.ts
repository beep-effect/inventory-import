/**
 * The workflow files the pre-push plan (`prePushPlan`) was last reviewed against, each with the SHA-256 of its
 * bytes then. Writing a new fingerprint here is the review: read the changed file's jobs and conditions against the
 * plan first (the publication guide).
 *
 * @packageDocumentation
 */

import { WorkflowFingerprint } from "./PrePushWorkflows.schema.ts"

/**
 * Every workflow file of the workflows folder and the fingerprint the plan was reviewed against, by name.
 *
 * @category constants
 */
export const plannedWorkflows: ReadonlyArray<WorkflowFingerprint> = [
  WorkflowFingerprint.make({
    file: "auth-integration.yml",
    sha256: "3650f80fe5f2e40ac6bd22081c30cc43b8f5d416156c0a2b8b760f888ee3f8a8"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "f32950402b586a384eff4eb6e990c4e0d7f36aa48fa6d80ead4a77f72f3037c6"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "029d29f0ae3d0baad53a8555fc1299f8ddea6784cd4cbbb86afe2ae2d451471d"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "30b6c2b06b0b71e46d973f0fe05bf8ed819ef1f304934f8db071f751687b1667"
  }),
  WorkflowFingerprint.make({
    file: "fleet-auth-integration.yml",
    sha256: "b2d35e577686852f7c788a37c3f23aec5ae328fcba3ef60004f2d0874ef8c635"
  }),
  WorkflowFingerprint.make({
    file: "fleet-ci.yml",
    sha256: "3c3f7440fd9a045f65dc40d53aa8b11cafb34973e3521da1c20277ab4223c957"
  }),
  WorkflowFingerprint.make({
    file: "fleet-deploy.yml",
    sha256: "1e45f5dbcc526af15cba083e110252d32a7bb26851d68660e744b1e938548703"
  }),
  WorkflowFingerprint.make({
    file: "fleet-fallow.yml",
    sha256: "2bc823963f455bce63feca031113c51bce5dc3f8ea96c08deb4f623793658d8e"
  }),
  WorkflowFingerprint.make({
    file: "fleet-hold.yml",
    sha256: "a505a1b2b49ef475afdd4f015bbd075e1c42cf6d590d4a8378c0f3737ee51118"
  }),
  WorkflowFingerprint.make({
    file: "fleet-proofs-nightly.yml",
    sha256: "eb86e7d8c1eaa814a5ca78d888bf6315752e61c755d86d62d45c12335e220d14"
  }),
  WorkflowFingerprint.make({
    file: "fleet-reference.yml",
    sha256: "3a4a6717bf4ec58ac58b6526acdda8c34b63b045b2bf93d1c87bffb32105f6e2"
  }),
  WorkflowFingerprint.make({
    file: "hold.yml",
    sha256: "079667ba43fa1abd65a3442202135d3bcf543dbe46b20b5056575c1dd28f37b5"
  }),
  WorkflowFingerprint.make({
    file: "proofs-nightly.yml",
    sha256: "3bcbb64b7d471d76dcb443ff8297e87dbe8ce45c1cb8d45ebfc30a00e2f0443a"
  }),
  WorkflowFingerprint.make({
    file: "reference.yml",
    sha256: "c8fb6fffa9c5caf310ec1ac8d0d2b33c0fa03ae75d30b6f420bc260639cc8226"
  })
]
