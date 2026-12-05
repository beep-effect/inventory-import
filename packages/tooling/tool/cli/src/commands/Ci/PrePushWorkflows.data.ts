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
    sha256: "9530066b08e28b36f20c58ff355248e9e34f5ebfec4d2038dae8a985e1b08b7b"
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
