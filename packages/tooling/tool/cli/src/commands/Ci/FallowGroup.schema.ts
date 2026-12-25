/**
 * One runner's share of a package's mutation testing, as the nightly deals it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The source files of one package that one runner mutates
 *
 * @see {@link FallowGroup.Encoded} for fields such as `id` and `root`
 * @category models
 */
export class FallowGroup extends S.Opaque<FallowGroup, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The group's name in the workflow's matrix" })),
    root: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The package's folder, from the repository's root, no slash at the end" })
    ),
    files: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The source files, each from the package's folder" })
    )
  }).pipe($I.annotate("FallowGroup", { description: "The source files of one package that one runner mutates" }))
) {}

export declare namespace FallowGroup {
  /**
   * The encoded value of `FallowGroup`, written out.
   *
   * @see {@link FallowGroup} for the schema that checks fields such as `id` and `root`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly root: string
    readonly files: readonly [string, ...ReadonlyArray<string>]
  }
}
