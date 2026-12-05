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
    sha256: "1990b2ce65868a0235ca23ecf8e7ba6f16e646f3a60b13ea97aaaa92d32f8413"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "2598639981d2425a8f88dcf4664bcda923125c69dd347fe96f9e225d09c6fd81"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "6ef3a4b9b323db3c5be7194dbaf8023a8ea4c49c945f3a0f128131e7091d51ed"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "7842478e83f561e95f68e60e74b524aeeafb7d7a2fd69ce971e74ba9240c3f45"
  }),
  WorkflowFingerprint.make({
    file: "hold.yml",
    sha256: "e86506e72193b21c605a6fb332f2aaa3560339ea623a91817c689cd314371b96"
  }),
  WorkflowFingerprint.make({
    file: "proofs-nightly.yml",
    sha256: "0c041cecc6f428cd34c6f5c62ef8cae119e59119bb3d523d9148e77a4c18012f"
  }),
  WorkflowFingerprint.make({
    file: "reference.yml",
    sha256: "efb6fd7848fba23468535c95a7eba4f8d78c640475132795991c954d87638721"
  })
]
