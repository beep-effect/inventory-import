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
    sha256: "27045e168875bce5103e7ea1fce70a8aab34d592ec0dccb871520f688cd16e1d"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "27a31e2f095093ebeab589967921757ca83b94f163e0e59ac3a74830d644ec7a"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "f14e80cc05b0cbd94268189423d079997a830ad5bf4fa81d6f470bb75259903d"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "a2ede4c1c1dc18d7eff3c8ea5a89def537cde9cb4dedb764c926aa7a4be34001"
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
