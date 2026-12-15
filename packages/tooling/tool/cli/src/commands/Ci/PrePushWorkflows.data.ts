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
    sha256: "a71ff66e9f0441b2cb64d4584f41a14dad0bea095d7bdc17af9b7c8c844518a8"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "cdf8e8882ca637fc7703d1b813e26cc87c6b23e2566873555cc4dcf2501a2352"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "f988bf014c797a69ab1a221b80c1cded8c772252c1ecf5a443f0db1fe6250546"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "6df19ffe56f5b9c8620307cfc99df64c2c8ae44c640a32ee0059993f59778c8e"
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
