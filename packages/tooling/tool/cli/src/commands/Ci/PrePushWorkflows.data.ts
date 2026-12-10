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
    sha256: "951037dbe715fb4fcb6c0da7c6b8a52ef3547239f6c9f5a8ff7ea10658f1f991"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "92deb1be4f4f3086936825bf968c94f23604f386b6e11a5d798ce4a5fa901418"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "e99d0a6ffae50913e7bed8a52008c7415ddb3d848043b97fa935efa61d718df1"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "b8b5b4fb707143f452fb9eadc09a94ea95cc56f0d9f51554e6855cec39fe0e51"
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
