/**
 * The workflow files the pre-push plan (`PrePushPlan.task.ts`) was reviewed against, as schemas: a file of
 * `.github/workflows`, the SHA-256 of its bytes, the fingerprint the review held, and how the folder can differ from
 * the plan. The hook and `laws workflow-fingerprints` read the difference through one function, so they cannot
 * disagree.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A SHA-256 written as 64 lowercase hexadecimal digits.
 *
 * @category schemas
 */
export const Sha256Hex = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  $I.annotate("Sha256Hex", { description: "A SHA-256 in lowercase hexadecimal" })
)

/**
 * The decoded value of `Sha256Hex`.
 *
 * @category models
 */
export type Sha256Hex = typeof Sha256Hex.Type
/** `Sha256Hex` encoded. */
export declare namespace Sha256Hex {
  export type Encoded = string
}

/**
 * The name of a workflow file in `.github/workflows`, with no folder.
 *
 * @category schemas
 */
export const WorkflowFile = S.String.check(S.isPattern(/^[^/]+\.ya?ml$/)).pipe(
  $I.annotate("WorkflowFile", { description: "The name of a .yml or .yaml file in .github/workflows" })
)

/**
 * The decoded value of `WorkflowFile`.
 *
 * @category models
 */
export type WorkflowFile = typeof WorkflowFile.Type
/** `WorkflowFile` encoded. */
export declare namespace WorkflowFile {
  export type Encoded = string
}

/**
 * A workflow file and the fingerprint of its bytes when the pre-push plan was last reviewed against it.
 *
 * @category schemas
 */
export class WorkflowFingerprint extends S.Opaque<WorkflowFingerprint, { readonly brand: unique symbol }>()(
  S.Struct({
    file: WorkflowFile.pipe(S.annotateKey({ description: "The file in .github/workflows" })),
    sha256: Sha256Hex.pipe(S.annotateKey({ description: "Its bytes' SHA-256 when the plan was last reviewed" }))
  }).pipe($I.annotate("WorkflowFingerprint", { description: "A workflow file the pre-push plan was reviewed against" }))
) {}

/** `WorkflowFingerprint` encoded. */
export declare namespace WorkflowFingerprint {
  export interface Encoded {
    readonly file: string
    readonly sha256: string
  }
}

/**
 * How a workflow file differs from the pre-push plan: its bytes changed, the plan does not name it, or the plan names
 * it and the folder does not hold it.
 *
 * @category schemas
 */
export const WorkflowDrift = S.TaggedUnion({
  Changed: {
    file: WorkflowFile.pipe(S.annotateKey({ description: "The file in .github/workflows" })),
    planned: Sha256Hex.pipe(S.annotateKey({ description: "The fingerprint the plan holds" })),
    actual: Sha256Hex.pipe(S.annotateKey({ description: "The SHA-256 of the file's bytes now" }))
  },
  Unplanned: {
    file: WorkflowFile.pipe(S.annotateKey({ description: "A workflow file the plan does not name" }))
  },
  Missing: {
    file: WorkflowFile.pipe(S.annotateKey({ description: "A file the plan names and the folder does not hold" }))
  }
}).pipe($I.annotate("WorkflowDrift", { description: "A workflow file that differs from the pre-push plan" }))

/**
 * The decoded value of `WorkflowDrift`.
 *
 * @category models
 */
export type WorkflowDrift = typeof WorkflowDrift.Type
/** `WorkflowDrift` encoded, and each of its cases. */
export declare namespace WorkflowDrift {
  export type Changed = Extract<WorkflowDrift, { readonly _tag: "Changed" }>
  export namespace Changed {
    export interface Encoded {
      readonly _tag: "Changed"
      readonly file: string
      readonly planned: string
      readonly actual: string
    }
  }
  export type Unplanned = Extract<WorkflowDrift, { readonly _tag: "Unplanned" }>
  export namespace Unplanned {
    export interface Encoded {
      readonly _tag: "Unplanned"
      readonly file: string
    }
  }
  export type Missing = Extract<WorkflowDrift, { readonly _tag: "Missing" }>
  export namespace Missing {
    export interface Encoded {
      readonly _tag: "Missing"
      readonly file: string
    }
  }
  export type Encoded = Changed.Encoded | Unplanned.Encoded | Missing.Encoded
}
