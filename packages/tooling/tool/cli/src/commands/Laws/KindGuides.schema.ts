/**
 * What the map says of a kind beside what the registry says: the one file to copy and the laws that hold a file of it.
 *
 * **Details**
 *
 * decision: each-kind-names-the-one-file-to-copy
 * decision: each-kind-lists-the-laws-that-hold-it
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The one file of a kind to copy and the laws that hold it
 *
 * **Details**
 *
 * A kind's guide: the one file of it to copy, from the repository's root, when the repository holds one, and the
 * names of the laws that hold a file of it, each a command of `bun run beep laws`.
 *
 * @see {@link KindGuide.Encoded} for the `copy` and `laws` fields
 * @category models
 */
export class KindGuide extends S.Opaque<KindGuide, { readonly brand: unique symbol }>()(
  S.Struct({
    copy: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "The one file of the kind to copy, from the repository's root; none while no file is of the kind"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    laws: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The laws that hold a file of the kind, each a command of bun run beep laws" })
    )
  }).pipe($I.annotate("KindGuide", { description: "The one file of a kind to copy and the laws that hold it" }))
) {}

export declare namespace KindGuide {
  /**
   * The encoded value of `KindGuide`, written out.
   *
   * @see {@link KindGuide} for the schema that checks the `copy` and `laws` fields
   * @category models
   */
  export interface Encoded {
    readonly copy?: string
    readonly laws: A.NonEmptyReadonlyArray<string>
  }
}
