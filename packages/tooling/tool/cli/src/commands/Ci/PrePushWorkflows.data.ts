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
    sha256: "5bc0de61d4efa49b6106118070d2945842add665a8a3d82481cdfcdc130c81f5"
  }),
  WorkflowFingerprint.make({
    file: "ci.yml",
    sha256: "a147f3eaf9315459f8182adbfb196345dec7c1286402e4a2d0fe5dec9645517f"
  }),
  WorkflowFingerprint.make({
    file: "deploy.yml",
    sha256: "a23e9c5b8a173616d627bf50d25b69a8fdd6fccf596fe731ec3bb76b51969c06"
  }),
  WorkflowFingerprint.make({
    file: "fallow.yml",
    sha256: "1a7d8288e33fe0fca836f14e82479b009b97b5fbde573925f48bd7e198e75ff1"
  }),
  WorkflowFingerprint.make({
    file: "fleet-auth-integration.yml",
    sha256: "44c739d9e2ad8ca4aec9ff8cb4cc3a961078739d44b54b126088e9e205585730"
  }),
  WorkflowFingerprint.make({
    file: "fleet-ci.yml",
    sha256: "9e71a7bf8cebcdddfcf1aaf7f4854b5bd411447d400718746131e1bd25e4025e"
  }),
  WorkflowFingerprint.make({
    file: "fleet-deploy.yml",
    sha256: "1e45f5dbcc526af15cba083e110252d32a7bb26851d68660e744b1e938548703"
  }),
  WorkflowFingerprint.make({
    file: "fleet-fallow.yml",
    sha256: "fe39a729c4dca414ee509d8fd0d9e41dfbbb24cc70881798cc3f9c2772641705"
  }),
  WorkflowFingerprint.make({
    file: "fleet-hold.yml",
    sha256: "cd907dd8fbd0fb35eae8eae074d5200c64650515f518879a1bd173ff564a0a91"
  }),
  WorkflowFingerprint.make({
    file: "fleet-proofs-nightly.yml",
    sha256: "2f57cf6af99cb2280e287ec5862a7ef33f43c0de3d0423df6d9a4cd1c90857c4"
  }),
  WorkflowFingerprint.make({
    file: "fleet-reference.yml",
    sha256: "3a4a6717bf4ec58ac58b6526acdda8c34b63b045b2bf93d1c87bffb32105f6e2"
  }),
  WorkflowFingerprint.make({
    file: "hold.yml",
    sha256: "f61c9fbc9438656f7ff3105049bbb23c1c42f0b20109e8c8eeeee6c41e06f6e5"
  }),
  WorkflowFingerprint.make({
    file: "proofs-nightly.yml",
    sha256: "e185265b72d6170154f1a65650929129d0c5b574acd76049262f8c20267b1c6c"
  }),
  WorkflowFingerprint.make({
    file: "reference.yml",
    sha256: "68873bff58c324d0a84ababdd753ea2522a5cf47fbd28691f37effa693742e18"
  })
]
