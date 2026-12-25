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
    sha256: "5bc0de61d4efa49b6106118070d2945842add665a8a3d82481cdfcdc130c81f5"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "91ac3846554ec67f3484f1519557a892a596144333f26ea07d7c3915dcb73703"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "a23e9c5b8a173616d627bf50d25b69a8fdd6fccf596fe731ec3bb76b51969c06"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "5e93927e0c78e1420ef71c241ea9edf5cb11f75f6a120c50ae752b9f88f43217"
  }),
  WorkflowFingerprint.make({
    file: "fleet-auth-integration.yml",
    sha256: "9ff8b71139e9e0a36174fb8b410e0958414434a2eb064c08165c249039ae9ad9"
  }),
  WorkflowFingerprint.make({
    file: "fleet-ci.yml",
    sha256: "4a587c2a3c27186416cf24e72da2611db7d2c17582ffab9d2231c03e1598de0f"
  }),
  WorkflowFingerprint.make({
    file: "fleet-deploy.yml",
    sha256: "d4157addd5e30f9f72167ae320eea051f1780b2e14f355cb3a879ba519fc4afc"
  }),
  WorkflowFingerprint.make({
    file: "fleet-fallow.yml",
    sha256: "101d661e38f9048288eb4da7e47a0794da2e4735799d17fa6d2f8c6a76d5ffa7"
  }),
  WorkflowFingerprint.make({
    file: "fleet-hold.yml",
    sha256: "9e63f21bbd6f602beb2ba077055221a62248cdf8ff0a22a025fa13ca6b5ceef2"
  }),
  WorkflowFingerprint.make({
    file: "fleet-proofs-nightly.yml",
    sha256: "b5a8a1ad79004afcb8e14cc5dcbed1d9c723bed9e5934dd819b0a115fa974512"
  }),
  WorkflowFingerprint.make({
    file: "fleet-reference.yml",
    sha256: "0b8b68b2fe3164297e656a3fda2658b0715575eac5c11ce1adb37f100fe74f68"
  }),
  WorkflowFingerprint.make({
    file: "hold.yml",
    sha256: "f61c9fbc9438656f7ff3105049bbb23c1c42f0b20109e8c8eeeee6c41e06f6e5"
  }),
  WorkflowFingerprint.make({
    file: "prepare-release.yml",
    sha256: "858a7de93aeba01ca9c3eb6440957731d6a0aa7392f7ee33d25a7784cb915def"
  }),
  WorkflowFingerprint.make({
    file: "proofs-nightly.yml",
    sha256: "8002cee2c45d87b78effd0b409da08dbb1f270951705ad9798dcb5e0a976ec0a"
  }),
  WorkflowFingerprint.make({
    file: "reference.yml",
    sha256: "68873bff58c324d0a84ababdd753ea2522a5cf47fbd28691f37effa693742e18"
  })
]
