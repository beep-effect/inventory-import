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
    sha256: "8c2c4442ca2c9dddd4660d058552d5f9bb320432e2739cdd0674ebf9f82e27b7"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "e80adac063e53a9c475cc1064376eaf7a2362c8f19655f2930da18581bd00abf"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "e99d0a6ffae50913e7bed8a52008c7415ddb3d848043b97fa935efa61d718df1"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "ad2e5434029fa3f08ab0c860085e828d5278de5d6b052320afe804f0b648ba94"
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
