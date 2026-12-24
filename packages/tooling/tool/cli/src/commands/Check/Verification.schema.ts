/**
 * Each domain declares the three behaviors its tests witness and the named mutation they must catch.
 * Paths are relative to the repository so recovery can cross from a domain into an app.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoFile } from "../../Sync.schema.ts"
import { $I } from "../../internal/identity.ts"
import { MutantKey } from "../Mutants/Mutants.schema.ts"

const sentence = S.NonEmptyString.check(S.isTrimmed())

/**
 * A behavior and the test that exhibits it
 *
 * **Details**
 *
 * One counterexample, its executable test case and the inputs that can invalidate it.
 *
 * @see {@link VerificationObligation.Encoded} for fields such as `example` and `test`
 * @category models
 */
export class VerificationObligation extends S.Opaque<VerificationObligation, { readonly brand: unique symbol }>()(
  S.Struct({
    example: sentence.pipe(S.annotateKey({ description: "A concrete failure the case rules out" })),
    test: RepoFile.check(S.isPattern(/\/test\/.+\.test\.ts$/)).pipe(
      S.annotateKey({ description: "The test file from the repository root" })
    ),
    title: sentence.pipe(S.annotateKey({ description: "The exact title Vitest must report as passed" })),
    inputs: S.NonEmptyArray(RepoFile.pipe(S.annotateKey({ description: "One relevant source or fixture" }))).pipe(
      S.annotateKey({ description: "Files to check in addition to the test and its workspace dependencies" })
    )
  }).pipe($I.annotate("VerificationObligation", { description: "A behavior and the test that exhibits it" }))
) {}

export declare namespace VerificationObligation {
  /**
   * A requirement in a package's verification file.
   *
   * @see {@link VerificationObligation} for the schema that checks fields such as `example` and `test`
   * @category models
   */
  export interface Encoded {
    readonly example: string
    readonly test: string
    readonly title: string
    readonly inputs: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * The executable requirements of an enrolled package
 *
 * **Details**
 *
 * The obligations every enrolled domain supplies. Omitting a field fails decoding before any test runs.
 *
 * @see {@link VerificationDomain.Encoded} for fields such as `invariant` and `refusal`
 * @category models
 */
export class VerificationDomain extends S.Opaque<VerificationDomain, { readonly brand: unique symbol }>()(
  S.Struct({
    invariant: VerificationObligation.pipe(S.annotateKey({ description: "A rule that every change must preserve" })),
    refusal: VerificationObligation.pipe(
      S.annotateKey({ description: "An invalid change that must leave state intact" })
    ),
    recovery: VerificationObligation.pipe(S.annotateKey({ description: "The result of retrying after interruption" })),
    mutant: MutantKey.pipe(S.annotateKey({ description: "A planted fault in the package's mutants/mutants.json" }))
  }).pipe($I.annotate("VerificationDomain", { description: "The executable requirements of an enrolled package" }))
) {
  static readonly decode = S.decodeEffect(S.fromJsonString(VerificationDomain))
}

export declare namespace VerificationDomain {
  /**
   * The package's verification declaration.
   *
   * @see {@link VerificationDomain} for the schema that checks fields such as `invariant` and `refusal`
   * @category models
   */
  export interface Encoded {
    readonly invariant: VerificationObligation.Encoded
    readonly refusal: VerificationObligation.Encoded
    readonly recovery: VerificationObligation.Encoded
    readonly mutant: string
  }
}

/**
 * The workspaces that owe domain checks
 *
 * **Details**
 *
 * The independent list of packages to inventory, so deleting a package's requirements cannot silently drop coverage.
 *
 * @see {@link VerificationFolders.Encoded} for the nonempty list of folder paths
 * @category models
 */
export const VerificationFolders = S.NonEmptyArray(
  RepoFile.pipe(S.annotateKey({ description: "An enrolled workspace folder from the repository root" }))
).pipe(
  $I.annotate("VerificationFolders", { description: "The workspaces that owe domain checks" }),
  withStatics((schema) => ({
    encode: S.encodeEffect(S.fromJsonString(schema, { space: 2 })),
    decode: S.decodeEffect(S.fromJsonString(schema))
  }))
)

export type VerificationFolders = typeof VerificationFolders.Type

export declare namespace VerificationFolders {
  /**
   * The enrolled workspace folders.
   *
   * @see {@link VerificationFolders} for the schema that checks the nonempty list of folder paths
   * @category models
   */
  export type Encoded = A.NonEmptyReadonlyArray<string>
}
