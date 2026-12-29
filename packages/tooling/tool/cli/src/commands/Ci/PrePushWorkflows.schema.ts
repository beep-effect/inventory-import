/**
 * The workflow files the pre-push plan (`prePushPlan`) was reviewed against, as schemas: a file of the
 * workflows folder, the SHA-256 of its bytes, the fingerprint the review held, and how the folder can differ from
 * the plan. The hook and `laws workflow-fingerprints` read the difference through one function, so they cannot
 * disagree.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { blankComments } from "../../Sync.rules.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A SHA-256 in lowercase hexadecimal
 *
 * **Details**
 *
 * Sixty-four digits, as the hook's digest writes them.
 *
 * @see {@link Sha256Hex.Encoded} for the sha256 hex supplied as a string
 * @category models
 */
export const Sha256Hex = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  $I.annotate("Sha256Hex", { description: "A SHA-256 in lowercase hexadecimal" })
)

export type Sha256Hex = typeof Sha256Hex.Type
export declare namespace Sha256Hex {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link Sha256Hex} for the schema that checks the sha256hex supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The name of a .yml or .yaml file in the workflows folder
 *
 * **Details**
 *
 * The name alone, with no folder of its own. A bare `.yml` is one too: the folder may hold it, and the hook reports it.
 *
 * @see {@link WorkflowFileName.Encoded} for the workflow file name supplied as a string
 * @category models
 */
export const WorkflowFileName = S.String.check(S.isPattern(/^[^/]*\.ya?ml$/)).pipe(
  $I.annotate("WorkflowFileName", { description: "The name of a .yml or .yaml file in the workflows folder" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type WorkflowFileName = typeof WorkflowFileName.Type
export declare namespace WorkflowFileName {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link WorkflowFileName} for the schema that checks the workflow file name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** One row of the table as `PrePushWorkflows.data.ts` writes it, and how a row starts. */
const tableRow = /WorkflowFingerprint\.make\(\{\s*file:\s*"([^"]*)",\s*sha256:\s*"([^"]*)",?\s*\}\)/g
const rowStart = /WorkflowFingerprint\.make\(/g

/**
 * A workflow file the pre-push plan was reviewed against
 *
 * **Details**
 *
 * The file and the fingerprint of its bytes when the plan was last reviewed against it.
 *
 * @see {@link WorkflowFingerprint.Encoded} for the `file` and `sha256` fields
 * @category models
 */
export class WorkflowFingerprint extends S.Opaque<WorkflowFingerprint, { readonly brand: unique symbol }>()(
  S.Struct({
    file: WorkflowFileName.pipe(S.annotateKey({ description: "The file in the workflows folder" })),
    sha256: Sha256Hex.pipe(S.annotateKey({ description: "Its bytes' SHA-256 when the plan was last reviewed" }))
  }).pipe($I.annotate("WorkflowFingerprint", { description: "A workflow file the pre-push plan was reviewed against" }))
) {
  /**
   * The rows a `PrePushWorkflows.data.ts` holds, read as text and never run: none when it has no row, or one that is
   * not a file name and a SHA-256 written out.
   */
  static readonly inSource = (source: string): O.Option<ReadonlyArray<WorkflowFingerprint>> => {
    const code = blankComments(source)
    const rows = A.map(A.fromIterable(Str.matchAll(tableRow)(code)), ([, file, sha256]) =>
      S.decodeUnknownOption(WorkflowFingerprint)({ file, sha256 })
    )
    return A.isReadonlyArrayNonEmpty(rows) && rows.length === A.length(A.fromIterable(Str.matchAll(rowStart)(code)))
      ? O.all(rows)
      : O.none()
  }
}

export declare namespace WorkflowFingerprint {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link WorkflowFingerprint} for the schema that checks input fields such as `file` and `sha256`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly sha256: string
  }
}

/**
 * The cases of a workflow file that differs from the pre-push plan: its bytes changed, the plan does not name it, or
 * the plan names it and the folder does not hold it. A finding that reports drift spreads them.
 *
 * @category constructors
 */
export const workflowDriftCases = () => ({
  Changed: {
    file: WorkflowFileName.pipe(S.annotateKey({ description: "The file in the workflows folder" })),
    planned: Sha256Hex.pipe(S.annotateKey({ description: "The fingerprint the plan holds" })),
    actual: Sha256Hex.pipe(S.annotateKey({ description: "The SHA-256 of the file's bytes now" }))
  },
  Unplanned: {
    file: WorkflowFileName.pipe(S.annotateKey({ description: "A workflow file the plan does not name" }))
  },
  Missing: {
    file: WorkflowFileName.pipe(S.annotateKey({ description: "A file the plan names and the folder does not hold" }))
  }
})

/**
 * A workflow file that differs from the pre-push plan
 *
 * **Details**
 *
 * Its bytes changed, the plan does not name it, or the plan names it and the folder does not hold it.
 *
 * @see {@link WorkflowDrift.Encoded} for the input alternatives including `Changed.Encoded` and `Unplanned.Encoded`
 * @category models
 */
export const WorkflowDrift = S.TaggedUnion(workflowDriftCases()).pipe(
  $I.annotate("WorkflowDrift", { description: "A workflow file that differs from the pre-push plan" }),
  withStatics((schema) => ({
    driftSentence: schema.match({
      Changed: ({ file, actual }) =>
        `Review ${file} against the publication plan and update its fingerprint to ${actual} in PrePushWorkflows.data.ts before pushing.`,
      Unplanned: ({ file }) => `Review new workflow ${file} in the publication plan and add its fingerprint.`,
      Missing: ({ file }) => `Take ${file} out of PrePushWorkflows.data.ts: the folder does not hold it.`
    })
  }))
)

export type WorkflowDrift = typeof WorkflowDrift.Type
export declare namespace WorkflowDrift {
  /**
   * The `Changed` case.
   *
   * @category models
   */
  export type Changed = Extract<WorkflowDrift, { readonly _tag: "Changed" }>
  /**
   * The `Changed` case, encoded.
   *
   * @category models
   */
  export namespace Changed {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Changed"
      readonly file: string
      readonly planned: string
      readonly actual: string
    }
  }
  /**
   * The `Unplanned` case.
   *
   * @category models
   */
  export type Unplanned = Extract<WorkflowDrift, { readonly _tag: "Unplanned" }>
  /**
   * The `Unplanned` case, encoded.
   *
   * @category models
   */
  export namespace Unplanned {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unplanned"
      readonly file: string
    }
  }
  /**
   * The `Missing` case.
   *
   * @category models
   */
  export type Missing = Extract<WorkflowDrift, { readonly _tag: "Missing" }>
  /**
   * The `Missing` case, encoded.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly file: string
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @see {@link WorkflowDrift} for the schema that distinguishes the cases including `Changed.Encoded` and `Unplanned.Encoded`
   * @category models
   */
  export type Encoded = Changed.Encoded | Unplanned.Encoded | Missing.Encoded
}
