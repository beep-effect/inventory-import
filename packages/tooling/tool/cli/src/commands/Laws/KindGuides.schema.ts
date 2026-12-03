/**
 * What the map says of a kind beside what the registry says (goals/reference-grade, step 10): the one file to copy and
 * the laws that hold a file of it. Benjamin chose both fields on 2026-12-03
 * (explorations/ideal-architecture/decisions/2026-12-03-each-kind-names-the-one-file-to-copy.md and
 * 2026-12-03-each-kind-lists-the-laws-that-hold-it.md).
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("commands/Laws/KindGuides.schema")

/**
 * A kind's guide: the one file of it to copy, from the repository's root, when the repository holds one, and the
 * names of the laws that hold a file of it, each a command of `bun run beep laws`.
 *
 * @category schemas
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
  }).pipe($I.annoteSchema("KindGuide", { description: "The one file of a kind to copy and the laws that hold it" }))
) {}

/** The encoded value of `KindGuide`, written out. */
export declare namespace KindGuide {
  export interface Encoded {
    readonly copy?: string
    readonly laws: A.NonEmptyReadonlyArray<string>
  }
}
