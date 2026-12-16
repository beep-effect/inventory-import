/**
 * Inputs and findings for the workspace manifest check.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A package.json object with all authored fields
 *
 * @see {@link ManifestObject.Encoded} for the field names and values supplied by the workspace manifest
 * @category models
 */
export const ManifestObject = S.Record(S.String, S.Unknown).pipe(
  $I.annotate("ManifestObject", { description: "A package.json object with all authored fields" })
)
export type ManifestObject = typeof ManifestObject.Type
export declare namespace ManifestObject {
  /**
   * The encoded fields of {@link ManifestObject}.
   *
   * @see {@link ManifestObject} for the schema that reads each string key and preserves its value without coercion
   * @category models
   */
  export interface Encoded {
    readonly [key: string]: unknown
  }
}

/**
 * A workspace manifest policy discrepancy
 *
 * @see {@link ManifestFinding.Encoded} for the path, field, expected and actual values and remedy supplied by a check
 * @category models
 */
export class ManifestFinding extends S.Opaque<ManifestFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The file from the repository root" })),
    field: S.String.pipe(S.annotateKey({ description: "The field or policy being checked" })),
    expected: S.String.pipe(S.annotateKey({ description: "The expected value or condition" })),
    actual: S.String.pipe(S.annotateKey({ description: "The observed value or condition" })),
    remedy: S.String.pipe(S.annotateKey({ description: "How to resolve the discrepancy" }))
  }).pipe($I.annotate("ManifestFinding", { description: "A workspace manifest policy discrepancy" }))
) {}

export declare namespace ManifestFinding {
  /**
   * The encoded fields of {@link ManifestFinding}.
   *
   * @see {@link ManifestFinding} for the schema that checks that all five diagnostic fields are strings
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly field: string
    readonly expected: string
    readonly actual: string
    readonly remedy: string
  }
}
