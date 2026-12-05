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
    sha256: "1e1cd64e6fe17fe9ae9ab2493e06e3a2ac08af2ac5c779faec68f34ec60f5a7e"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "bd23f0ca9a99b8044b7bb92df4933570fb2e9dfe5184cae4ed1a12f814a94687"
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
