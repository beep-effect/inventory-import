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
    sha256: "265c8425ea1283bffe20de8893cbc4af105c8a40a3eecd1394325cf393d588ac"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "ee8f1d2d56c35e151b27311f7153443a9a3dfbd7c9abfb574af28258fd5437ca"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "355e9d4beb85fd5fe46541b09789aeccb48b50c411565b59bdc26c1fc50553d6"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "330e4621f18804ed5eccba348a4b4b2191e13d1cc191a70bfff71930b139ff42"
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
