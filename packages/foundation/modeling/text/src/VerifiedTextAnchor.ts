/**
 * Fail-closed construction of source-identity-bound text anchors.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { Sha256HexFromBytes } from "@beep/schema/Sha256"

import { SourceTextDigest, SourceTextExtractor, SourceTextIdentity } from "./SourceTextIdentity.ts"
import { TextAnchor, isUtf16Boundary } from "./TextAnchor.ts"
import { $I } from "./internal/identity.ts"

const decodeSha256HexFromBytes = S.decodeUnknownEffect(Sha256HexFromBytes)
const sourceTextDigestEquivalence = S.toEquivalence(SourceTextDigest)
const sourceTextIdentityEquivalence = S.toEquivalence(SourceTextIdentity)
const WellFormedSourceText = S.String.check(
  S.isPattern(/^(?:[\u0000-\uD7FF\uE000-\uFFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF])*$/, {
    title: "Well-Formed Source Text",
    description: "Checks that source text contains only complete UTF-16 scalar sequences.",
    message: "Expected source text without lone UTF-16 surrogates."
  })
).pipe(
  $I.annotate("WellFormedSourceText", {
    description: "Raw source text whose UTF-16 representation contains no lone surrogate code units."
  })
)
const isWellFormedSourceText = S.is(WellFormedSourceText)
const utf8Encoder = new TextEncoder()

type VerifiedSourceTextSnapshot = {
  readonly source: SourceTextIdentity
  readonly sourceText: string
}

type VerifiedTextAnchorSnapshot = {
  readonly anchor: TextAnchor
  readonly source: SourceTextIdentity
}

const verifiedSourceTextSnapshots = new WeakMap<object, VerifiedSourceTextSnapshot>()
const verifiedTextAnchorSnapshots = new WeakMap<object, VerifiedTextAnchorSnapshot>()

const copySourceTextIdentity = (source: SourceTextIdentity): SourceTextIdentity =>
  SourceTextIdentity.make({
    extractor: SourceTextExtractor.make({
      name: source.extractor.name,
      version: source.extractor.version
    }),
    locator: source.locator,
    normalizationVersion: source.normalizationVersion,
    scopeRef: source.scopeRef,
    sourceDigest: source.sourceDigest,
    sourceRef: source.sourceRef,
    textDigest: source.textDigest
  })

const copyTextAnchor = (anchor: TextAnchor): TextAnchor =>
  TextAnchor.make({
    endChar: anchor.endChar,
    quote: anchor.quote,
    startChar: anchor.startChar
  })

/**
 * Fail-closed reasons emitted while binding a text anchor to an exact source identity.
 *
 * Machine-readable reasons a text anchor cannot acquire verified status.
 *
 * **Example** (Check error reason membership)
 *
 * ```ts import.meta.vitest name="Check error reason membership"
 * import { VerifiedTextAnchorErrorReason } from "@beep/text/VerifiedTextAnchor"
 *
 * VerifiedTextAnchorErrorReason.is["QuoteMismatch"]("QuoteMismatch") // => true
 * ```
 *
 * @category errors
 */
export const VerifiedTextAnchorErrorReason = LiteralKit([
  "CrossScope",
  "InvalidAnchor",
  "QuoteMismatch",
  "StaleSource"
]).pipe(
  $I.annotate("VerifiedTextAnchorErrorReason", {
    description: "Fail-closed reasons emitted while binding a text anchor to an exact source identity."
  })
)

/**
 * **Example** (Assign typed error reason)
 *
 * ```ts
 * import type { VerifiedTextAnchorErrorReason } from "@beep/text/VerifiedTextAnchor"
 *
 * const reason: VerifiedTextAnchorErrorReason = "StaleSource"
 * reason // => "StaleSource"
 * ```
 *
 * @category errors
 */
export type VerifiedTextAnchorErrorReason = typeof VerifiedTextAnchorErrorReason.Type

export declare namespace VerifiedTextAnchorErrorReason {
  /**
   * Encoded representation of {@link VerifiedTextAnchorErrorReason}.
   *
   * @category models
   */
  export type Encoded = "CrossScope" | "InvalidAnchor" | "QuoteMismatch" | "StaleSource"
}

/**
 * Sanitized failure emitted when an anchor cannot be proven against the expected exact source.
 *
 * **Example** (Create error from reason)
 *
 * ```ts import.meta.vitest name="Create error from reason"
 * import { VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"
 *
 * const error = VerifiedTextAnchorError.fromReason("QuoteMismatch")
 * error.reason // => "QuoteMismatch"
 * ```
 *
 * @category errors
 */
export class VerifiedTextAnchorError extends S.TaggedError<VerifiedTextAnchorError, { readonly brand: unique symbol }>(
  $I.id("VerifiedTextAnchorError")
)(
  "VerifiedTextAnchorError",
  {
    message: S.String,
    reason: VerifiedTextAnchorErrorReason
  },
  {
    description: "Sanitized failure emitted when an anchor cannot be proven against the expected exact source."
  }
) {
  /**
   * Construct an error without retaining source or quote text.
   *
   * `reason` identifies the verification failure.
   * Returns a sanitized verified-anchor error.
   * @category constructors
   */
  static readonly fromReason = (reason: VerifiedTextAnchorErrorReason): VerifiedTextAnchorError =>
    VerifiedTextAnchorError.make({
      message: `Verified text anchor rejected: ${reason}.`,
      reason
    })
}

export declare namespace VerifiedTextAnchorError {
  /**
   * Encoded representation of {@link VerifiedTextAnchorError}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VerifiedTextAnchorError"
    readonly message: string
    readonly reason: VerifiedTextAnchorErrorReason.Encoded
  }
}

/**
 * Expected and resolved source identities plus the exact raw source text whose digest must match the resolved identity.
 *
 * Inputs required to prove one resolved raw-text manifestation against its
 * authorized source identity.
 *
 * **Example** (Inspect source verification fields)
 *
 * ```ts import.meta.vitest name="Inspect source verification fields"
 * import { VerifySourceTextIdentityInput } from "@beep/text/VerifiedTextAnchor"
 *
 * VerifySourceTextIdentityInput.fields.sourceText !== undefined // => true
 * ```
 *
 * @category models
 */
export class VerifySourceTextIdentityInput extends S.Opaque<
  VerifySourceTextIdentityInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    expectedSource: SourceTextIdentity,
    source: SourceTextIdentity,
    sourceText: S.String
  }).pipe(
    $I.annotate("VerifySourceTextIdentityInput", {
      description:
        "Expected and resolved source identities plus the exact raw source text whose digest must match the resolved identity."
    })
  )
) {}

export declare namespace VerifySourceTextIdentityInput {
  /**
   * Encoded representation of {@link VerifySourceTextIdentityInput}.
   *
   * @category models
   */
  export interface Encoded {
    readonly expectedSource: SourceTextIdentity.Encoded
    readonly source: SourceTextIdentity.Encoded
    readonly sourceText: string
  }
}

class VerifiedSourceTextValue {
  declare private readonly verifiedSourceTextCapability: void

  get source(): SourceTextIdentity {
    const snapshot = verifiedSourceTextSnapshots.get(this)
    if (snapshot === undefined) {
      throw VerifiedTextAnchorError.fromReason("InvalidAnchor")
    }
    return copySourceTextIdentity(snapshot.source)
  }

  get sourceText(): string {
    const snapshot = verifiedSourceTextSnapshots.get(this)
    if (snapshot === undefined) {
      throw VerifiedTextAnchorError.fromReason("InvalidAnchor")
    }
    return snapshot.sourceText
  }

  static readonly is = (input: unknown): input is VerifiedSourceTextValue =>
    P.isObject(input) && verifiedSourceTextSnapshots.has(input)
}

globalThis.Object.freeze(VerifiedSourceTextValue.prototype)
globalThis.Object.freeze(VerifiedSourceTextValue)

const issueVerifiedSourceText = (source: SourceTextIdentity, sourceText: string): VerifiedSourceTextValue => {
  const proof = new VerifiedSourceTextValue()
  verifiedSourceTextSnapshots.set(proof, {
    source: copySourceTextIdentity(source),
    sourceText
  })
  globalThis.Object.freeze(proof)
  return proof
}

/**
 * **Details**
 *
 * The proof retains the already-hashed raw text so multiple anchors can be
 * checked without repeating the full-source digest. Structural source data
 * cannot be decoded into this type; only {@link verifySourceTextIdentity} can
 * construct it.
 *
 * **Example** (Inspect the verified-source schema)
 *
 * ```ts import.meta.vitest name="Inspect the verified-source schema"
 * import { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
 * import * as S from "effect/Schema"
 *
 * S.is(VerifiedSourceText)({ source: {}, sourceText: "text" }) // => false
 * ```
 *
 * @category models
 */
export type VerifiedSourceText = VerifiedSourceTextValue

export declare namespace VerifiedSourceText {
  /**
   * Encoded representation of {@link VerifiedSourceText}.
   *
   * @category models
   */
  export type Encoded = VerifiedSourceText
}

/**
 * Opaque proof that retained raw text matches one exact authorized source identity.
 *
 * **Example** (Reject structural source data)
 *
 * ```ts import.meta.vitest name="Reject structural source data"
 * import { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
 * import * as S from "effect/Schema"
 *
 * S.is(VerifiedSourceText)({ source: {}, sourceText: "text" }) // => false
 * ```
 *
 * @category models
 */
export const VerifiedSourceText = S.declare<VerifiedSourceText>(VerifiedSourceTextValue.is).pipe(
  $I.annotate("VerifiedSourceText", {
    description: "Opaque proof that retained raw text matches one exact authorized source identity."
  })
)

/**
 * Candidate anchor and opaque proof of the exact source text against which it must be checked.
 *
 * Inputs required to check one anchor against an already verified source.
 *
 * **Example** (Inspect verified-source anchor fields)
 *
 * ```ts import.meta.vitest name="Inspect verified-source anchor fields"
 * import { VerifyTextAnchorAgainstVerifiedSourceInput } from "@beep/text/VerifiedTextAnchor"
 *
 * VerifyTextAnchorAgainstVerifiedSourceInput.fields.anchor !== undefined // => true
 * ```
 *
 * @category models
 */
export class VerifyTextAnchorAgainstVerifiedSourceInput extends S.Opaque<
  VerifyTextAnchorAgainstVerifiedSourceInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    anchor: TextAnchor,
    verifiedSource: VerifiedSourceText
  }).pipe(
    $I.annotate("VerifyTextAnchorAgainstVerifiedSourceInput", {
      description: "Candidate anchor and opaque proof of the exact source text against which it must be checked."
    })
  )
) {}

export declare namespace VerifyTextAnchorAgainstVerifiedSourceInput {
  /**
   * Encoded representation of {@link VerifyTextAnchorAgainstVerifiedSourceInput}.
   *
   * @category models
   */
  export interface Encoded {
    readonly anchor: TextAnchor.Encoded
    readonly verifiedSource: VerifiedSourceText.Encoded
  }
}

/**
 * Expected and resolved source identities, raw source text whose digest must match, and candidate anchor to verify.
 *
 * Inputs required to bind an anchor to an expected source identity.
 *
 * **Details**
 *
 * `expectedSource` is the identity authorized by the caller; `source` is the
 * identity actually resolved with `sourceText`. The verifier hashes
 * `sourceText` and requires its digest to match that resolved identity. A
 * mismatch is evidence drift, not permission to rewrite an existing anchor.
 *
 * **Example** (Check sourceText field presence)
 *
 * ```ts import.meta.vitest name="Check sourceText field presence"
 * import { VerifyTextAnchorInput } from "@beep/text/VerifiedTextAnchor"
 *
 * VerifyTextAnchorInput.fields.sourceText !== undefined // => true
 * ```
 *
 * @category models
 */
export class VerifyTextAnchorInput extends S.Opaque<VerifyTextAnchorInput, { readonly brand: unique symbol }>()(
  S.Struct({
    anchor: TextAnchor,
    expectedSource: SourceTextIdentity,
    source: SourceTextIdentity,
    sourceText: S.String
  }).pipe(
    $I.annotate("VerifyTextAnchorInput", {
      description:
        "Expected and resolved source identities, raw source text whose digest must match, and candidate anchor to verify."
    })
  )
) {}

export declare namespace VerifyTextAnchorInput {
  /**
   * Encoded representation of {@link VerifyTextAnchorInput}.
   *
   * @category models
   */
  export interface Encoded {
    readonly anchor: TextAnchor.Encoded
    readonly expectedSource: SourceTextIdentity.Encoded
    readonly source: SourceTextIdentity.Encoded
    readonly sourceText: string
  }
}

/**
 * Persisted anchor and source identity from an earlier verification; re-verification requires canonical source text.
 *
 * Persistable receipt recording an anchor and the source identity against which
 * it was verified.
 *
 * **Details**
 *
 * A receipt is deliberately structural: it preserves the existing
 * `{ anchor, source }` wire contract, but it is not runtime proof. Consumers
 * must resolve the exact source text and call {@link verifyTextAnchor} before
 * using a receipt where current verification is required.
 *
 * **Example** (Check receipt anchor field)
 *
 * ```ts import.meta.vitest name="Check receipt anchor field"
 * import { TextAnchorVerificationReceipt } from "@beep/text/VerifiedTextAnchor"
 *
 * TextAnchorVerificationReceipt.fields.anchor !== undefined // => true
 * ```
 *
 * @category models
 */
export class TextAnchorVerificationReceipt extends S.Opaque<
  TextAnchorVerificationReceipt,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    anchor: TextAnchor,
    source: SourceTextIdentity
  }).pipe(
    $I.annotate("TextAnchorVerificationReceipt", {
      description:
        "Persisted anchor and source identity from an earlier verification; re-verification requires canonical source text."
    })
  )
) {}

export declare namespace TextAnchorVerificationReceipt {
  /**
   * Encoded representation of {@link TextAnchorVerificationReceipt}.
   *
   * @category models
   */
  export interface Encoded {
    readonly anchor: TextAnchor.Encoded
    readonly source: SourceTextIdentity.Encoded
  }
}

class VerifiedTextAnchorValue {
  declare private readonly verifiedTextAnchorCapability: void

  get anchor(): TextAnchor {
    const snapshot = verifiedTextAnchorSnapshots.get(this)
    if (snapshot === undefined) {
      throw VerifiedTextAnchorError.fromReason("InvalidAnchor")
    }
    return copyTextAnchor(snapshot.anchor)
  }

  get source(): SourceTextIdentity {
    const snapshot = verifiedTextAnchorSnapshots.get(this)
    if (snapshot === undefined) {
      throw VerifiedTextAnchorError.fromReason("InvalidAnchor")
    }
    return copySourceTextIdentity(snapshot.source)
  }

  static readonly is = (input: unknown): input is VerifiedTextAnchorValue =>
    P.isObject(input) && verifiedTextAnchorSnapshots.has(input)
}

globalThis.Object.freeze(VerifiedTextAnchorValue.prototype)
globalThis.Object.freeze(VerifiedTextAnchorValue)

const issueVerifiedTextAnchor = (anchor: TextAnchor, source: SourceTextIdentity): VerifiedTextAnchorValue => {
  const proof = new VerifiedTextAnchorValue()
  verifiedTextAnchorSnapshots.set(proof, {
    anchor: copyTextAnchor(anchor),
    source: copySourceTextIdentity(source)
  })
  globalThis.Object.freeze(proof)
  return proof
}

/**
 * Opaque runtime proof that a text anchor matches one exact resolved source.
 *
 * **Details**
 *
 * The schema is from-self and the implementation class is module-private, so
 * structural receipts cannot be decoded or constructed as verified values.
 * Only {@link verifyTextAnchor} can create this runtime type.
 *
 * **Example** (Receipt is not runtime proof)
 *
 * ```ts import.meta.vitest name="Receipt is not runtime proof"
 * import type {
 *   TextAnchorVerificationReceipt,
 *   VerifiedTextAnchor,
 * } from "@beep/text/VerifiedTextAnchor"
 *
 * type ReceiptIsRuntimeProof =
 *   TextAnchorVerificationReceipt extends VerifiedTextAnchor ? true : false
 *
 * const receiptIsRuntimeProof: ReceiptIsRuntimeProof = false
 * receiptIsRuntimeProof // => false
 * ```
 *
 * @category models
 */
export type VerifiedTextAnchor = VerifiedTextAnchorValue

export declare namespace VerifiedTextAnchor {
  /**
   * Encoded representation of {@link VerifiedTextAnchor}.
   *
   * @category models
   */
  export type Encoded = VerifiedTextAnchor
}

/**
 * Opaque runtime proof produced only after a candidate anchor is checked against exact canonical source text.
 *
 * **Details**
 *
 * Decoding structural wire data is intentionally rejected because
 * `{ anchor, source }` does not contain the canonical source text needed to
 * prove raw-slice equality.
 *
 * **Example** (Schema rejects structural data)
 *
 * ```ts import.meta.vitest name="Schema rejects structural data"
 * import * as S from "effect/Schema"
 * import { VerifiedTextAnchor } from "@beep/text/VerifiedTextAnchor"
 *
 * S.is(VerifiedTextAnchor)({ anchor: {}, source: {} }) // => false
 * ```
 *
 * @category models
 */
export const VerifiedTextAnchor = S.declare<VerifiedTextAnchor>(VerifiedTextAnchorValue.is).pipe(
  $I.annotate("VerifiedTextAnchor", {
    description:
      "Opaque runtime proof produced only after a candidate anchor is checked against exact canonical source text."
  })
)

/**
 * Convert an opaque runtime proof into its persistable structural receipt.
 *
 * **Details**
 *
 * The reverse conversion is intentionally unavailable; a receipt must be
 * re-verified with canonical source text.
 *
 * **Example** (Convert verified anchor to receipt)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect";
 * import {
 *   SourceTextDigest,
 *   SourceTextExtractor,
 *   SourceTextIdentity,
 * } from "@beep/text/SourceTextIdentity"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 * import {
 *   toTextAnchorVerificationReceipt,
 *   VerifyTextAnchorInput,
 *   verifyTextAnchor,
 * } from "@beep/text/VerifiedTextAnchor"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const digest = SourceTextDigest.make(
 *   "sha256:1e7dc6d6c16565406afd121a89164b990879f5f47695e03b9c3fd0f07395a4ca"
 * )
 * const source = SourceTextIdentity.make({
 *   extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
 *   locator: PosixPath.make("source.txt"),
 *   normalizationVersion: "1",
 *   scopeRef: "matter:example",
 *   sourceDigest: digest,
 *   sourceRef: "source:example",
 *   textDigest: digest,
 * })
 * const program = verifyTextAnchor(VerifyTextAnchorInput.make({
 *   anchor: TextAnchor.make({
 *     endChar: S.Natural.make(4),
 *     quote: "fact",
 *     startChar: S.Natural.make(0),
 *   }),
 *   expectedSource: source,
 *   source,
 *   sourceText: "fact",
 * })).pipe(
 *   Effect.map(toTextAnchorVerificationReceipt)
 * )
 *
 * const receipt = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
 * receipt.anchor.quote // => "fact"
 * ```
 *
 * `verified` is runtime proof produced by {@link verifyTextAnchor}.
 * Returns the stable `{ anchor, source }` persistence and wire shape.
 * @category converting
 */
export const toTextAnchorVerificationReceipt = (verified: VerifiedTextAnchor): TextAnchorVerificationReceipt =>
  (() => {
    const snapshot = verifiedTextAnchorSnapshots.get(verified)
    if (snapshot === undefined) {
      throw VerifiedTextAnchorError.fromReason("InvalidAnchor")
    }
    return TextAnchorVerificationReceipt.make({
      anchor: copyTextAnchor(snapshot.anchor),
      source: copySourceTextIdentity(snapshot.source)
    })
  })()

/**
 * Prove that resolved raw text belongs to the exact authorized source
 * manifestation before any anchor or negative attempt relies on it.
 *
 * **Details**
 *
 * The check rejects CrossScope identities, any identity/version drift, and a
 * raw-text digest mismatch. Success returns an opaque proof that can be reused
 * to check multiple anchors without hashing the full source again.
 *
 * **Example** (Verify an empty source manifestation)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect";
 * import {
 *   SourceTextDigest,
 *   SourceTextExtractor,
 *   SourceTextIdentity,
 * } from "@beep/text/SourceTextIdentity"
 * import {
 *   VerifySourceTextIdentityInput,
 *   verifySourceTextIdentity,
 * } from "@beep/text/VerifiedTextAnchor"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const digest = SourceTextDigest.make(
 *   "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * )
 * const source = SourceTextIdentity.make({
 *   extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
 *   locator: PosixPath.make("empty.txt"),
 *   normalizationVersion: "1",
 *   scopeRef: "matter:example",
 *   sourceDigest: digest,
 *   sourceRef: "source:empty",
 *   textDigest: digest,
 * })
 * const program = verifySourceTextIdentity(VerifySourceTextIdentityInput.make({
 *   expectedSource: source,
 *   source,
 *   sourceText: "",
 * }))
 *
 * const verified = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
 * verified.source.sourceRef // => "source:empty"
 * ```
 *
 * Requires `Digest.Digest` to hash the raw source text; failures use
 * the sanitized {@link VerifiedTextAnchorError} channel.
 * @category validation
 */
export const verifySourceTextIdentity = Effect.fn("VerifiedTextAnchor.verifySourceTextIdentity")(function* (
  input: VerifySourceTextIdentityInput
): Effect.fn.Return<VerifiedSourceText, VerifiedTextAnchorError, Digest.Digest> {
  const expectedSource = copySourceTextIdentity(input.expectedSource)
  const source = copySourceTextIdentity(input.source)
  const sourceText = input.sourceText

  if (!Eq.equals(expectedSource.scopeRef, source.scopeRef)) {
    return yield* VerifiedTextAnchorError.fromReason("CrossScope")
  }
  if (!sourceTextIdentityEquivalence(expectedSource, source)) {
    return yield* VerifiedTextAnchorError.fromReason("StaleSource")
  }
  if (!isWellFormedSourceText(sourceText)) {
    return yield* VerifiedTextAnchorError.fromReason("StaleSource")
  }
  const sourceTextDigest = yield* decodeSha256HexFromBytes(Uint8Array.from(utf8Encoder.encode(sourceText))).pipe(
    Effect.mapBoth({
      onFailure: () => VerifiedTextAnchorError.fromReason("StaleSource"),
      onSuccess: (digest) => SourceTextDigest.make(`sha256:${digest}`)
    })
  )
  if (!sourceTextDigestEquivalence(sourceTextDigest, source.textDigest)) {
    return yield* VerifiedTextAnchorError.fromReason("StaleSource")
  }

  return issueVerifiedSourceText(source, sourceText)
})

/**
 * Prove a candidate anchor against a source whose raw text was already
 * identity-verified.
 *
 * **Details**
 *
 * The opaque source proof makes this safe to reuse across a candidate batch.
 * This operation checks UTF-16 boundaries and exact slice equality without
 * repeating the full-source digest.
 *
 * **Example** (Inspect reusable anchor verification)
 *
 * ```ts import.meta.vitest name="Inspect reusable anchor verification"
 * import { verifyTextAnchorAgainstVerifiedSource } from "@beep/text/VerifiedTextAnchor"
 *
 * typeof verifyTextAnchorAgainstVerifiedSource // => "function"
 * ```
 *
 * `input` contains the candidate anchor and its verified source.
 * Returns an opaque verified-anchor proof for an exact raw slice.
 * @category validation
 */
export const verifyTextAnchorAgainstVerifiedSource = Effect.fn("VerifiedTextAnchor.verifyAgainstVerifiedSource")(
  function* (
    input: VerifyTextAnchorAgainstVerifiedSourceInput
  ): Effect.fn.Return<VerifiedTextAnchor, VerifiedTextAnchorError> {
    const snapshot = verifiedSourceTextSnapshots.get(input.verifiedSource)
    if (snapshot === undefined) {
      return yield* VerifiedTextAnchorError.fromReason("StaleSource")
    }
    const { source, sourceText } = snapshot
    if (
      input.anchor.endChar > Str.length(sourceText) ||
      !isUtf16Boundary(sourceText, input.anchor.startChar) ||
      !isUtf16Boundary(sourceText, input.anchor.endChar)
    ) {
      return yield* VerifiedTextAnchorError.fromReason("InvalidAnchor")
    }
    if (!Eq.equals(Str.slice(input.anchor.startChar, input.anchor.endChar)(sourceText), input.anchor.quote)) {
      return yield* VerifiedTextAnchorError.fromReason("QuoteMismatch")
    }

    return issueVerifiedTextAnchor(input.anchor, source)
  }
)

/**
 * Prove a candidate anchor against an authorized, exact source manifestation.
 *
 * **Details**
 *
 * Construction fails when scope or identity drifted, the raw text digest does
 * not match the resolved source identity, offsets are not valid UTF-16
 * code-point boundaries, the range is internally inconsistent, or the exact
 * raw slice differs from the quote.
 *
 * **Example** (Verify matching text anchor)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect";
 * import {
 *   SourceTextDigest,
 *   SourceTextExtractor,
 *   SourceTextIdentity,
 * } from "@beep/text/SourceTextIdentity"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 * import {
 *   VerifyTextAnchorInput,
 *   verifyTextAnchor,
 * } from "@beep/text/VerifiedTextAnchor"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const digest = SourceTextDigest.make(
 *   "sha256:1e7dc6d6c16565406afd121a89164b990879f5f47695e03b9c3fd0f07395a4ca"
 * )
 * const source = SourceTextIdentity.make({
 *   scopeRef: "matter:example",
 *   sourceRef: "source:example",
 *   locator: PosixPath.make("source.txt"),
 *   sourceDigest: digest,
 *   textDigest: digest,
 *   extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
 *   normalizationVersion: "1",
 * })
 * const program = verifyTextAnchor(VerifyTextAnchorInput.make({
 *   anchor: TextAnchor.make({
 *     startChar: S.Natural.make(0),
 *     endChar: S.Natural.make(4),
 *     quote: "fact",
 *   }),
 *   expectedSource: source,
 *   source,
 *   sourceText: "fact",
 * }))
 * const verified = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
 * verified.anchor.quote // => "fact"
 * ```
 *
 * Requires `Digest.Digest` to hash the raw source text; failures use
 * the sanitized {@link VerifiedTextAnchorError} channel.
 * @category validation
 */
export const verifyTextAnchor = Effect.fn("VerifiedTextAnchor.verify")(function* (
  input: VerifyTextAnchorInput
): Effect.fn.Return<VerifiedTextAnchor, VerifiedTextAnchorError, Digest.Digest> {
  const verifiedSource = yield* verifySourceTextIdentity(
    VerifySourceTextIdentityInput.make({
      expectedSource: input.expectedSource,
      source: input.source,
      sourceText: input.sourceText
    })
  )
  return yield* verifyTextAnchorAgainstVerifiedSource(
    VerifyTextAnchorAgainstVerifiedSourceInput.make({
      anchor: input.anchor,
      verifiedSource
    })
  )
})
