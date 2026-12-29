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
    sha256: "423f3ae21dfaea349c99e1181c20fd0359c5b2a840663950e3a30ae344d39776"
  }),
  WorkflowFingerprint.make({
    file: "fleet-auth-integration.yml",
    sha256: "9ff8b71139e9e0a36174fb8b410e0958414434a2eb064c08165c249039ae9ad9"
  }),
  WorkflowFingerprint.make({
    file: "fleet-ci.yml",
    sha256: "a781f37504f6b52f4bcf9eaa8c20231193ff876eed68bdb56ac49e997d799b37"
  }),
  WorkflowFingerprint.make({
    file: "fleet-deploy.yml",
    sha256: "d4157addd5e30f9f72167ae320eea051f1780b2e14f355cb3a879ba519fc4afc"
  }),
  WorkflowFingerprint.make({
    file: "fleet-fallow.yml",
    sha256: "b37a7c517a280fda48d2be67a83194836acf2b262b23330b693d5aee419bf43a"
  }),
  WorkflowFingerprint.make({
    file: "fleet-hold.yml",
    sha256: "d4c52fdc5f0efd0e981ff8fb61ca98cce8348b9023017721ce8318e2605b29a3"
  }),
  WorkflowFingerprint.make({
    file: "fleet-proofs-nightly.yml",
    sha256: "202d74e556596f9898a0e25c4398e44dbb6cc04d538033bcf68c843b470a03c7"
  }),
  WorkflowFingerprint.make({
    file: "fleet-reference.yml",
    sha256: "93ea5bd4c8d5873a754bbab6b764a65e81eaa05a07d6c8eed31eff95466bcdd1"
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
    sha256: "dffd47b81cb958f5a25c8cc8ab1859d33db13a790a44ee641ea4f85aeca513af"
  }),
  WorkflowFingerprint.make({
    file: "reference.yml",
    sha256: "68873bff58c324d0a84ababdd753ea2522a5cf47fbd28691f37effa693742e18"
  })
]
