/**
 * Quote keys: a grouping key over a normalized quote, which gathers repeated
 * passages and never identifies one.
 *
 * **Details**
 *
 * A `QuoteKey` is minted under the domain tag `quote-key/v1` over the
 * normalization version and the quote that normalization yields. The key owns
 * its normalization: `mintQuoteKey` normalizes the quote itself, so no key is
 * minted over text the caller normalized some other way. `QuoteNormalization`
 * is a different version from `SourceTextIdentity.normalizationVersion`, which
 * versions the locator normalization of one capture and is part of occurrence
 * identity.
 *
 * The key is not injective: every occurrence of one passage, in any capture,
 * and every spelling that normalizes alike share one key. Identity is the
 * `OccurrenceId`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { PreimageMintError } from "@beep/jsonc/Mint"
import { definePreimage } from "@beep/jsonc/Mint"
import { ContentHash, DomainTag } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { WellFormedText } from "@beep/schema/WellFormedText"

import { normalizeText } from "./TextNormalization.ts"
import { $I } from "./internal/identity.ts"

/**
 * Versioned normalization a quote key is minted under; not SourceTextIdentity.normalizationVersion.
 *
 * **Details**
 *
 * The versioned quote normalizations a key can be minted under.
 * `nfkc-dehyphenate/v1` is NFKC, then the removal of in-word hyphen breaks.
 *
 * **Example** (Check a quote normalization)
 *
 * ```ts
 * import { QuoteNormalization } from "@beep/text/QuoteKey"
 *
 * QuoteNormalization.is["nfkc-dehyphenate/v1"]("nfkc-dehyphenate/v1") // => true
 * ```
 *
 * **Example** (Annotate a quote normalization)
 *
 * ```ts
 * import type { QuoteNormalization } from "@beep/text/QuoteKey"
 *
 * const normalization: QuoteNormalization = "nfkc-dehyphenate/v1"
 * normalization // => "nfkc-dehyphenate/v1"
 * ```
 *
 * @see {@link QuoteNormalization.Encoded} for the `"nfkc-dehyphenate/v1"` input
 * @see {@link QuoteKey} for the key derived from the normalized quote
 * @category models
 */
// literal-case: quote-key/v1 hashes this upstream normalization spelling to reproduce existing quote keys.
export const QuoteNormalization = LiteralKit(["nfkc-dehyphenate/v1"]).pipe(
  $I.annotate("QuoteNormalization", {
    description: "Versioned normalization a quote key is minted under; not SourceTextIdentity.normalizationVersion."
  })
)

export type QuoteNormalization = typeof QuoteNormalization.Type

export declare namespace QuoteNormalization {
  /**
   * Encoded representation of {@link QuoteNormalization}.
   *
   * @see {@link QuoteNormalization} for the schema that checks the `"nfkc-dehyphenate/v1"` input
   * @category models
   */
  export type Encoded = "nfkc-dehyphenate/v1"
}

/**
 * Content hash of a normalized quote, used to group repeated passages, never to identify one.
 *
 * **Details**
 *
 * Grouping key of a normalized quote, encoded `sha256:<64 hex>`. Not
 * injective: it groups repeated passages and never identifies an occurrence.
 *
 * **Example** (Check a quote key)
 *
 * ```ts
 * import { QuoteKey } from "@beep/text/QuoteKey"
 * import * as S from "effect/Schema"
 *
 * S.is(QuoteKey)("sha256:4d35c407eaeb249dd409c6f6e33515178a35b09ce1bfc6f088dfdf459c69c7ab") // => true
 * S.is(QuoteKey)("4d35c407eaeb249dd409c6f6e33515178a35b09ce1bfc6f088dfdf459c69c7ab") // => false
 * ```
 *
 * **Example** (Annotate a quote key)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { QuoteKey } from "@beep/text/QuoteKey"
 *
 * const key: QuoteKey = QuoteKey.make("sha256:4d35c407eaeb249dd409c6f6e33515178a35b09ce1bfc6f088dfdf459c69c7ab")
 * Str.startsWith("sha256:")(key) // => true
 * ```
 *
 * @see {@link QuoteKey.Encoded} for the digest string with its `sha256:` prefix
 * @see {@link QuoteNormalization} for the versioned rules applied to the quote
 * @category models
 */
export const QuoteKey = ContentHash.pipe(
  S.brand("QuoteKey"),
  $I.annotate("QuoteKey", {
    description: "Content hash of a normalized quote, used to group repeated passages, never to identify one."
  })
)

export type QuoteKey = typeof QuoteKey.Type

export declare namespace QuoteKey {
  /**
   * Encoded representation of {@link QuoteKey}.
   *
   * @see {@link QuoteKey} for the schema that checks the digest string with its `sha256:` prefix
   * @category models
   */
  export type Encoded = `sha256:${string}`
}

/**
 * The `quote-key/v1` preimage: the quote normalization and the normalized
 * quote, with its committed golden vector.
 *
 * **Example** (Read the domain tag)
 *
 * ```ts
 * import { QuoteKeyPreimage } from "@beep/text/QuoteKey"
 *
 * QuoteKeyPreimage.domainTag // => "quote-key/v1"
 * ```
 *
 * @category constants
 */
export const QuoteKeyPreimage = definePreimage({
  domainTag: DomainTag.make("quote-key/v1"),
  schema: S.Tuple([QuoteNormalization, WellFormedText]),
  golden: {
    preimage: ["nfkc-dehyphenate/v1", "1 U.S. 1"],
    hash: ContentHash.make("sha256:4d35c407eaeb249dd409c6f6e33515178a35b09ce1bfc6f088dfdf459c69c7ab")
  }
})

/**
 * Normalize a quote under a quote normalization, text only.
 * `nfkc-dehyphenate/v1` is `Dehyphenate` after `Nfkc`.
 *
 * **Example** (Normalize a broken ligature word)
 *
 * ```ts
 * import { normalizeQuote } from "@beep/text/QuoteKey"
 *
 * normalizeQuote("ﬁ-\nnal", "nfkc-dehyphenate/v1") // => "final"
 * normalizeQuote("nfkc-dehyphenate/v1")("①") // => "1"
 * ```
 *
 * @category converting
 */
export const normalizeQuote: {
  /**
   * Data-last: choose the normalization first.
   *
   * **Example** (Choose the normalization first)
   *
   * ```ts
   * import { normalizeQuote } from "@beep/text/QuoteKey"
   *
   * const apply = normalizeQuote("nfkc-dehyphenate/v1")
   * apply("①") // => "1"
   * ```
   */
  (normalization: QuoteNormalization): (quote: string) => string
  /**
   * Data-first: supply the passage and normalization together.
   *
   * **Example** (Supply the passage and normalization together)
   *
   * ```ts
   * import { normalizeQuote } from "@beep/text/QuoteKey"
   *
   * normalizeQuote("①", "nfkc-dehyphenate/v1") // => "1"
   * ```
   */
  (quote: string, normalization: QuoteNormalization): string
} = dual(2, (quote: string, normalization: QuoteNormalization): string =>
  QuoteNormalization.match(normalization, {
    "nfkc-dehyphenate/v1": () => normalizeText(normalizeText(quote, "Nfkc").text, "Dehyphenate").text
  })
)

/**
 * Mint the quote key of a quote: normalize it, then hash the normalization
 * and the normalized quote under `quote-key/v1`.
 *
 * **Details**
 *
 * Requires core's `Digest.Digest` service. A quote with a lone surrogate
 * fails with the schema error of {@link PreimageMintError}.
 *
 * `quote` is the quote as it occurs in its text.
 * `normalization` is the quote normalization to mint under.
 * Returns the quote key.
 *
 * **Example** (Mint the golden quote key)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import { mintQuoteKey } from "@beep/text/QuoteKey"
 *
 * const program = mintQuoteKey("1 U.S. 1", "nfkc-dehyphenate/v1")
 *
 * const key = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
 * key // => "sha256:4d35c407eaeb249dd409c6f6e33515178a35b09ce1bfc6f088dfdf459c69c7ab"
 * ```
 *
 * @category constructors
 */
export const mintQuoteKey: {
  /**
   * Data-last: choose the normalization first.
   *
   * **Example** (Choose the normalization first)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Digest from "effect/crypto/Digest"
   * import { mintQuoteKey } from "@beep/text/QuoteKey"
   *
   * const apply = mintQuoteKey("nfkc-dehyphenate/v1")
   * const program = apply("1 U.S. 1")
   * const key = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
   * key // => "sha256:4d35c407eaeb249dd409c6f6e33515178a35b09ce1bfc6f088dfdf459c69c7ab"
   * ```
   */
  (normalization: QuoteNormalization): (quote: string) => Effect.Effect<QuoteKey, PreimageMintError, Digest.Digest>
  /**
   * Data-first: supply the passage and normalization together.
   *
   * **Example** (Supply the passage and normalization together)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Digest from "effect/crypto/Digest"
   * import { mintQuoteKey } from "@beep/text/QuoteKey"
   *
   * const program = mintQuoteKey("1 U.S. 1", "nfkc-dehyphenate/v1")
   * const key = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
   * key // => "sha256:4d35c407eaeb249dd409c6f6e33515178a35b09ce1bfc6f088dfdf459c69c7ab"
   * ```
   */
  (quote: string, normalization: QuoteNormalization): Effect.Effect<QuoteKey, PreimageMintError, Digest.Digest>
} = dual(
  2,
  Effect.fn("QuoteKey.mint")(function* (
    quote: string,
    normalization: QuoteNormalization
  ): Effect.fn.Return<QuoteKey, PreimageMintError, Digest.Digest> {
    const hash = yield* QuoteKeyPreimage.mint([normalization, normalizeQuote(quote, normalization)])
    return QuoteKey.make(hash)
  })
)
