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
    file: "ci.yml",
    sha256: "92336f0a2684bfc75f3ad24c4c29e2931047df8ad4b4739e8860eedf6a84612a"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "aa84deec112730c44fa2f51871217bda6fed44c2d5d772855f4c4b4bcaa69cbe"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "2e7dcf01e7ced2692d85a95b467e1bbaa6d3f61aa805bacad6e39f9bec52b30f"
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
