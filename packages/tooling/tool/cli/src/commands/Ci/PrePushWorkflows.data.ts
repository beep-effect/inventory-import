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
    sha256: "8e32e90196692506efeb62550e93dff5584e8d5b827bcdd881743f54521014c0"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "73c4b69c988e6b0b1b37dcbb97105a49b7cab5ae6948df6abeb5c4aa89f294a4"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "944fed3cd68549c7064bd59a7ce1fe047a5b8e291c15decb14c77b4caae15c04"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "6089f5d06d08efee17144d5252aa908aedd1a352d04df2e0688e433ba0f743ef"
  }),
  WorkflowFingerprint.make({
    file: "hold.yml",
    sha256: "0ea8ba5ab29c6cc94749550bf474b5cff00aa5fb722408e02934e55abbbb0f4d"
  }),
  WorkflowFingerprint.make({
    file: "proofs-nightly.yml",
    sha256: "233bb3ad8a1989a31953a6a64250978cbedbf0bc3aada99f062361698b94de9a"
  }),
  WorkflowFingerprint.make({
    file: "reference.yml",
    sha256: "8104b693174ad22531a8f34e4bf83d53e55394b91bc64f2293ed6ff5f94e377e"
  })
]
