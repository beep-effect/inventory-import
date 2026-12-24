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
    sha256: "a147f3eaf9315459f8182adbfb196345dec7c1286402e4a2d0fe5dec9645517f"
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
    sha256: "2987872bae59c21581cd448414ddb88861621deaa4212e0b2d840f8c981a5648"
  }),
  WorkflowFingerprint.make({
    file: "fleet-ci.yml",
    sha256: "5773f6305fbf77370f600cfd3adfc98efbf405d21489b307c249c67934ad7044"
  }),
  WorkflowFingerprint.make({
    file: "fleet-deploy.yml",
    sha256: "feb9ecf436ed44af6aeb10175bd4dc8a2fcae4ddc33d80ff25ee9a032d92ce4d"
  }),
  WorkflowFingerprint.make({
    file: "fleet-fallow.yml",
    sha256: "cc097b8ce3f0f064fc9b2f7bc345c04cf872b3950e2ad497f511efe916f5e3fd"
  }),
  WorkflowFingerprint.make({
    file: "fleet-hold.yml",
    sha256: "cf476b2d678d6e5e8608e427d23d9a5a8a1ef8d11abf4392b9003cca6df3d827"
  }),
  WorkflowFingerprint.make({
    file: "fleet-proofs-nightly.yml",
    sha256: "265c8381e23cb00aa4a4bdf96516cf45e01b979fe4a3fb363b0829ec25f12efc"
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
