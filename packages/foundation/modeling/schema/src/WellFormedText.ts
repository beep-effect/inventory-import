// Vendored from beep-effect aeeca4c81468:packages/foundation/modeling/schema/src/WellFormedText.ts (MIT, see LICENSE). Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
/**
 * Well-formed non-empty text: strings with no lone UTF-16 surrogate, the
 * input RFC 8785 canonical JSON accepts.
 *
 * @since 0.0.0
 * @packageDocumentation
 */

import * as S from "effect/Schema";
import { $I } from "./internal/identity.ts";


// Each code unit is a BMP scalar or a high surrogate directly followed by a
// low surrogate. The pattern form, not a predicate, is deliberate: the derived
// arbitrary then generates well-formed text, astral characters included.
const wellFormedUtf16 = /^(?:[\u0000-퟿-￿]|[\uD800-\uDBFF][\uDC00-\uDFFF])*$/;

/**
 * Non-empty text made only of complete UTF-16 scalar sequences, so a value
 * canonicalizes and hashes without a `LoneSurrogate` refusal.
 *
 * **When to use**
 *
 * Use as the schema of free-text leaves of a record that is hashed through canonical JSON,
 * such as a model or engine pin inside a content-hash preimage.
 *
 * **Example** (Refuse a lone surrogate)
 *
 * ```ts import.meta.vitest name="Refuse a lone surrogate"
 * import * as S from "effect/Schema"
 * import { WellFormedText } from "@beep/schema/WellFormedText"
 *
 * const isWellFormedText = S.is(WellFormedText)
 *
 * isWellFormedText("café \u{1F600}") // => true
 * isWellFormedText("\uD800") // => false
 * isWellFormedText("") // => false
 * ```
 *
 * @category validation
 * @since 0.0.0
 */
export const WellFormedText = S.NonEmptyString.check(
  S.isPattern(
    wellFormedUtf16,
    {
      title: "Well-Formed Text",
      description: "Text made of complete UTF-16 scalar sequences.",
      message: "Expected text without lone UTF-16 surrogates.",
    }
  )
).pipe(
  $I.annotate("WellFormedText", {
    description: "Non-empty text with no lone UTF-16 surrogate.",
  })
);

/**
 * @category models
 * @since 0.0.0
 */
export type WellFormedText = typeof WellFormedText.Type;
