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
    sha256: "1a7d8288e33fe0fca836f14e82479b009b97b5fbde573925f48bd7e198e75ff1"
  }),
  WorkflowFingerprint.make({
    file: "fleet-auth-integration.yml",
    sha256: "9ff8b71139e9e0a36174fb8b410e0958414434a2eb064c08165c249039ae9ad9"
  }),
  WorkflowFingerprint.make({
    file: "fleet-ci.yml",
    sha256: "5c0815cc72a4b508af411ee78a98d74038862a77de7bb4bed64f522738109d82"
  }),
  WorkflowFingerprint.make({
    file: "fleet-deploy.yml",
    sha256: "d4157addd5e30f9f72167ae320eea051f1780b2e14f355cb3a879ba519fc4afc"
  }),
  WorkflowFingerprint.make({
    file: "fleet-fallow.yml",
    sha256: "c47422e766ebaab327d5153fc20c669c526642938d0307ddd049c4c4a06d4d8a"
  }),
  WorkflowFingerprint.make({
    file: "fleet-hold.yml",
    sha256: "cf476b2d678d6e5e8608e427d23d9a5a8a1ef8d11abf4392b9003cca6df3d827"
  }),
  WorkflowFingerprint.make({
    file: "fleet-proofs-nightly.yml",
    sha256: "63d13a52c23bc1ca722328afa40a184dbe18c3407d5a23eba3103e18dd16c118"
  }),
  WorkflowFingerprint.make({
    file: "fleet-reference.yml",
    sha256: "e1cd4550578108fb5e218ea27fd5a1fbcf813f812135677357efe1afb719ab07"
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
    sha256: "e185265b72d6170154f1a65650929129d0c5b574acd76049262f8c20267b1c6c"
  }),
  WorkflowFingerprint.make({
    file: "reference.yml",
    sha256: "68873bff58c324d0a84ababdd753ea2522a5cf47fbd28691f37effa693742e18"
  })
]
