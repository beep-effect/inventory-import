/**
 * Subresource-integrity hash vocabulary covering SRI (`<algo>-<base64>`), corepack (`<algo>.<hex>`), and Yarn Berry
 * checksum (`<cachekey>/<hex>`) forms, with SRI-to-corepack conversion.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Brand from "effect/Brand"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The supported SRI and corepack integrity algorithm vocabulary.
 *
 * **Details**
 *
 * `sha224` appears only in the corepack form and never in SRI.
 *
 * **Example** (Recognizing a supported integrity algorithm)
 *
 * ```ts
 * import { IntegrityAlgorithm } from "@beep/npm-spec/IntegrityHash"
 *
 * IntegrityAlgorithm.is("sha224")
 * void IntegrityAlgorithm.Enum.sha512
 * ```
 *
 * @see {@link IntegrityAlgorithm.Encoded} for the input alternatives including `"sha1"` and `"sha224"`
 * @category models
 */
// literal-case: W3C SRI and Corepack digest algorithm tokens
export const IntegrityAlgorithm = LiteralKit(["sha1", "sha224", "sha256", "sha384", "sha512"]).pipe(
  $I.annotate("IntegrityAlgorithm", {
    description: "The supported SRI and corepack integrity algorithm vocabulary."
  })
)

export type IntegrityAlgorithm = typeof IntegrityAlgorithm.Type
export declare namespace IntegrityAlgorithm {
  /**
   * `IntegrityAlgorithm` as it is encoded.
   *
   * @see {@link IntegrityAlgorithm} for the schema that distinguishes the cases including `"sha1"` and `"sha224"`
   * @category models
   */
  export type Encoded = "sha1" | "sha224" | "sha256" | "sha384" | "sha512"
}

const SRI_RE = /^(sha1|sha256|sha384|sha512)-[A-Za-z0-9+/]+={0,2}$/
const COREPACK_RE = /^(sha1|sha224|sha256|sha384|sha512)\.[0-9a-f]+$/
const YARN_RE = /^[0-9]+(c[0-9]+)?\/[0-9a-f]+$/

const SriString = S.String.check(
  S.isPattern(SRI_RE, {
    description: "An SRI algorithm followed by a base64-shaped digest.",
    message: "Expected an SRI (<algo>-<base64>) integrity hash"
  })
).pipe(
  $I.annotate("SriString", { description: "The SRI integrity string grammar, without decoding its digest." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const CorepackString = S.String.check(
  S.isPattern(COREPACK_RE, {
    description: "A supported algorithm followed by a lowercase hexadecimal digest.",
    message: "Expected a corepack (<algo>.<hex>) integrity hash"
  })
).pipe(
  $I.annotate("CorepackString", { description: "The corepack integrity string grammar." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const YarnChecksumString = S.String.check(
  S.isPattern(YARN_RE, {
    message: "Yarn checksum shape",
    description:
      "A numeric cache key (a cache-version marker `<digits>c<digits>` such as `10c0`, not an algorithm token) followed by a lowercase hexadecimal digest."
  })
).pipe(
  $I.annotate("YarnChecksumString", { description: "The Yarn Berry versioned checksum string grammar." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const IntegrityString = S.Union([SriString, CorepackString, YarnChecksumString]).pipe(
  $I.annotate("IntegrityString", { description: "An integrity string in SRI, corepack or Yarn checksum form." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const isSri = (value: string): boolean => SriString.is(value)
const isCorepack = (value: string): boolean => CorepackString.is(value)
const isYarnChecksum = (value: string): boolean => YarnChecksumString.is(value)

/**
 * Whether a string is a valid integrity hash in SRI, corepack, or Yarn checksum form.
 *
 * **Example** (Recognize the three integrity forms)
 *
 * ```ts
 * import { isValidIntegrityHash } from "@beep/npm-spec/IntegrityHash"
 *
 * isValidIntegrityHash("sha512.deadbeef")
 * ```
 *
 * @category predicates
 */
export const isValidIntegrityHash = (value: unknown): value is string => IntegrityString.is(value)

const algorithmOf = (value: string): O.Option<IntegrityAlgorithm> => {
  const separatorIndex = isSri(value) ? Str.indexOf("-")(value) : isCorepack(value) ? Str.indexOf(".")(value) : O.none()
  return separatorIndex.pipe(
    O.map((index) => Str.slice(0, index)(value)),
    O.flatMap(O.liftPredicate(IntegrityAlgorithm.is))
  )
}

/**
 * Indicates that a string could not be parsed as a valid integrity hash.
 *
 * **Example** (Preserve an invalid hash input)
 *
 * ```ts
 * import { InvalidIntegrityHashError } from "@beep/npm-spec/IntegrityHash"
 *
 * const error = InvalidIntegrityHashError.make({ input: "invalid" })
 * void error.input
 * ```
 *
 * @see {@link InvalidIntegrityHashError.Encoded} for the `_tag` and `input` fields
 * @see {@link IntegrityHash} for the accepted SRI, corepack and Yarn formats
 * @category errors
 */
export class InvalidIntegrityHashError extends S.TaggedError<
  InvalidIntegrityHashError,
  { readonly brand: unique symbol }
>($I.id("InvalidIntegrityHashError"))(
  "InvalidIntegrityHashError",
  {
    /** The raw input string that failed validation. */
    input: S.String.pipe(S.annotateKey({ description: "The raw input string that failed validation." }))
  },
  {
    description: "Indicates that a string could not be parsed as a valid integrity hash."
  }
) {
  /**
   * Explains the rejected integrity input and the expected format.
   *
   * **Example** (Read the validation message)
   *
   * ```ts
   * import { InvalidIntegrityHashError } from "@beep/npm-spec/IntegrityHash"
   *
   * void InvalidIntegrityHashError.make({ input: "invalid" }).message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Invalid integrity hash "${this.input}": expected an SRI (<algo>-<base64>), corepack (<algo>.<hex>) or yarn (<cachekey>/<hex>) form`
  }
}

export declare namespace InvalidIntegrityHashError {
  /**
   * `InvalidIntegrityHashError` as it is encoded.
   *
   * @see {@link InvalidIntegrityHashError} for the schema that checks the `_tag` and `input` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidIntegrityHashError"
    readonly input: string
  }
}

/**
 * The branded integrity-hash type validated by {@link IntegrityHash}.
 *
 * @category models
 */
export type IntegrityHashBrand = string & Brand.Brand<"IntegrityHash">

const IntegrityHashCheck = S.makeFilter<string>(
  (value) => (isValidIntegrityHash(value) ? undefined : "Expected an SRI, corepack or yarn integrity hash"),
  {
    message: "Integrity hash",
    description: "An SRI, corepack or Yarn checksum integrity string."
  }
)

const brandedIntegrity = S.String.pipe(
  S.check(IntegrityHashCheck),
  S.brand("IntegrityHash"),
  $I.annotate("BrandedIntegrity", {
    description: "A branded integrity string in SRI, corepack or Yarn checksum form."
  })
)

const decode = Effect.fn("IntegrityHash.decode")(
  (input: string): Effect.Effect<IntegrityHashBrand, InvalidIntegrityHashError> =>
    IntegrityHash.decodeEffect(input).pipe(Effect.mapError(() => InvalidIntegrityHashError.make({ input })))
)

type OpaqueWithCtorWidenedSoAClassCanExtendABrandedString<Schema extends S.Top> = Omit<
  S.Opaque<IntegrityHashBrand, Schema, {}>,
  never
> &
  (new (_: never) => Pick<IntegrityHashBrand, keyof IntegrityHashBrand>)

const IntegrityHashBase: OpaqueWithCtorWidenedSoAClassCanExtendABrandedString<typeof brandedIntegrity> =
  S.Opaque<IntegrityHashBrand>()(brandedIntegrity)

/**
 * A branded integrity string in SRI, corepack or Yarn checksum form.
 *
 * **Details**
 *
 * Covers the SRI (`sha512-<base64>`), corepack (`sha512.<hex>`), and Yarn Berry (`10c0/<hex>`) textual forms with
 * taxonomy statics.
 *
 * **Example** (Decode a corepack integrity string)
 *
 * ```ts
 * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
 *
 * void IntegrityHash.decode("sha512.deadbeef")
 * ```
 *
 * @see {@link IntegrityHash.Encoded} for the integrity hash supplied as a string
 * @see {@link CorepackIntegrityHash} for the restriction to corepack strings
 * @see {@link SriIntegrityHash} for the restriction to SRI strings
 * @category models
 */
export class IntegrityHash extends IntegrityHashBase {
  /**
   * Whether the hash is in SRI (`<algo>-<base64>`) form.
   *
   * **Example** (Check isSri)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * IntegrityHash.isSri("sha512-3q2+7w==")
   * ```
   *
   * @category predicates
   */
  static readonly isSri = isSri

  /**
   * Whether the hash is in corepack (`<algo>.<hex>`) form.
   *
   * **Example** (Check isCorepack)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * IntegrityHash.isCorepack("sha512.deadbeef")
   * ```
   *
   * @category predicates
   */
  static readonly isCorepack = isCorepack

  /**
   * Whether the hash is in yarn (`<cachekey>/<hex>`) form.
   *
   * **Example** (Check isYarnChecksum)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * IntegrityHash.isYarnChecksum("10c0/deadbeef")
   * ```
   *
   * @category predicates
   */
  static readonly isYarnChecksum = isYarnChecksum

  /**
   * Whether the string is a valid integrity hash in any of the three forms.
   *
   * **Example** (Check isValid)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * IntegrityHash.isValid("sha512.deadbeef")
   * ```
   *
   * @category predicates
   */
  static readonly isValid = isValidIntegrityHash

  /**
   * The algorithm prefix, or `Option.none()` for invalid hashes and Yarn checksums.
   *
   * **Example** (Inspect an algorithm prefix)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * IntegrityHash.algorithmOf("sha512.deadbeef")
   * IntegrityHash.algorithmOf("10c0/deadbeef")
   * ```
   *
   * @category getters
   */
  static readonly algorithmOf = algorithmOf

  /**
   * Validate a string, failing with a typed {@link InvalidIntegrityHashError}.
   *
   * **Example** (Validate a branded hash)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * void IntegrityHash.decode("sha512.deadbeef")
   * ```
   *
   * @category converting
   */
  static readonly decode = decode

  /**
   * Decodes an integrity string into an {@link IntegrityHash} in `Effect`.
   *
   * **Example** (Decode an integrity hash)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * void IntegrityHash.decodeEffect("sha512.deadbeef")
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(IntegrityHash)

  /**
   * Encodes an {@link IntegrityHash} back to its textual form in `Effect`.
   *
   * **Example** (Access the Effect encoder)
   *
   * ```ts
   * import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * void IntegrityHash.encodeEffect
   * ```
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(IntegrityHash)
}

export declare namespace IntegrityHash {
  /**
   * `IntegrityHash` as it is encoded.
   *
   * @see {@link IntegrityHash} for the schema that checks the integrity hash supplied as a string
   * @category models
   */
  export type Encoded = string
}

const corepackRestricted = S.String.pipe(
  S.check(
    IntegrityHashCheck,
    S.isPattern(COREPACK_RE, {
      description: "An IntegrityHash restricted to the corepack algorithm and hexadecimal digest form.",
      message: "Expected a corepack (<algo>.<hex>) integrity hash"
    })
  ),
  S.brand("IntegrityHash"),
  $I.annotate("CorepackRestricted", {
    description: "An IntegrityHash restricted to the corepack algorithm and hexadecimal digest form."
  })
)

const sriRestricted = S.String.pipe(
  S.check(
    IntegrityHashCheck,
    S.isPattern(SRI_RE, {
      description: "An IntegrityHash restricted to the SRI algorithm and base64-shaped digest form.",
      message: "Expected an SRI (<algo>-<base64>) integrity hash"
    })
  ),
  S.brand("IntegrityHash"),
  $I.annotate("SriRestricted", {
    description: "An IntegrityHash restricted to the SRI algorithm and base64-shaped digest form."
  })
)

/**
 * An IntegrityHash restricted to the SRI algorithm and base64-shaped digest form.
 *
 * **Details**
 *
 * Decodes to the same {@link IntegrityHashBrand} as {@link IntegrityHash} and validates SRI shape only.
 *
 * **Example** (Accept SRI hashes and reject corepack hashes)
 *
 * ```ts
 * import { SriIntegrityHash } from "@beep/npm-spec/IntegrityHash"
 *
 * SriIntegrityHash.decodeResult("sha512-3q2+7w==")
 * ```
 *
 * @see {@link SriIntegrityHash.Encoded} for the sri integrity hash supplied as a string
 * @category models
 */
export const SriIntegrityHash = sriRestricted.pipe(
  $I.annotate("SriIntegrityHash", {
    description: "An IntegrityHash restricted to the SRI algorithm and base64-shaped digest form."
  }),
  withStatics((schema) => ({
    decodeExit: S.decodeExit(schema),
    decodeResult: S.decodeResult(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type SriIntegrityHash = typeof SriIntegrityHash.Type
export declare namespace SriIntegrityHash {
  /**
   * `SriIntegrityHash` as it is encoded.
   *
   * @see {@link SriIntegrityHash} for the schema that checks the sri integrity hash supplied as a string
   * @category models
   */
  export type Encoded = string
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const SEXTET_BY_BASE64_CHAR: R.ReadonlyRecord<string, number> = R.fromIterableWith(
  Str.split("")(BASE64_ALPHABET).entries(),
  ([index, char]) => [char, index]
)

const canonicalUnpaddedBody = (value: string): O.Option<string> => {
  const [body, padding] = O.match(Str.indexOf("=")(value), {
    onNone: () => [value, ""] as const,
    onSome: (firstPad) => [Str.slice(0, firstPad)(value), Str.slice(firstPad)(value)] as const
  })
  const remainder = body.length % 4
  const expectedPadding = Str.slice(0, (4 - remainder) % 4)("==")
  const lengthSomeBase64OutputHas = remainder !== 1
  const paddingFitsBodyLength = Str.isEmpty(padding) || padding === expectedPadding
  return Str.isNonEmpty(body) && lengthSomeBase64OutputHas && paddingFitsBodyLength ? O.some(body) : O.none()
}

const sextetOfBase64Char = (char: string): O.Option<number> => R.get(SEXTET_BY_BASE64_CHAR, char)

const packSextets = (body: string): O.Option<ReadonlyArray<number>> => {
  let buffer = 0
  let bits = 0
  const bytes: Array<number> = []
  for (let index = 0; index < body.length; index += 1) {
    const sextet = sextetOfBase64Char(Str.slice(index, index + 1)(body))
    if (O.isNone(sextet)) return O.none()
    buffer = (buffer << 6) | sextet.value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >>> bits) & 0xff)
    }
  }
  const trailingBitsZeroSoSpellingIsCanonical = (buffer & ((1 << bits) - 1)) === 0
  return trailingBitsZeroSoSpellingIsCanonical ? O.some(bytes) : O.none()
}

const decodeBase64 = (value: string): O.Option<ReadonlyArray<number>> =>
  O.flatMap(canonicalUnpaddedBody(value), packSextets)

const encodeBase64 = (bytes: ReadonlyArray<number>): string => {
  let out = ""
  for (let index = 0; index < bytes.length; index += 3) {
    const b0 = A.getUnsafe(bytes, index)
    const b1 = A.get(bytes, index + 1)
    const b2 = A.get(bytes, index + 2)
    const mid = O.isSome(b1) ? b1.value << 8 : 0
    const low = O.isSome(b2) ? b2.value : 0
    const buffer = (b0 << 16) | mid | low
    out += Str.slice((buffer >>> 18) & 0x3f, ((buffer >>> 18) & 0x3f) + 1)(BASE64_ALPHABET)
    out += Str.slice((buffer >>> 12) & 0x3f, ((buffer >>> 12) & 0x3f) + 1)(BASE64_ALPHABET)
    out += O.match(b1, {
      onNone: () => "=",
      onSome: () => Str.slice((buffer >>> 6) & 0x3f, ((buffer >>> 6) & 0x3f) + 1)(BASE64_ALPHABET)
    })
    out += O.match(b2, {
      onNone: () => "=",
      onSome: () => Str.slice(buffer & 0x3f, (buffer & 0x3f) + 1)(BASE64_ALPHABET)
    })
  }
  return out
}

const hexOfBytes = (bytes: ReadonlyArray<number>): string => Hex.encode(new Uint8Array(bytes))

const bytesOfHex = (hex: string): ReadonlyArray<number> => {
  const bytes: Array<number> = []
  for (let index = 0; index < hex.length; index += 2) {
    bytes.push(Number.parseInt(Str.slice(index, index + 2)(hex), 16))
  }
  return bytes
}

const SHA512_SRI_PREFIX = "sha512-"
const SHA512_COREPACK_PREFIX = "sha512."
const SHA512_DIGEST_BYTES = 64

const CorepackSha512String = S.String.check(
  S.isPattern(/^sha512\.[0-9a-f]{128}$/, {
    message: "Corepack SHA-512 digest",
    description: "A corepack SHA-512 hash carrying exactly 128 lowercase hexadecimal digits."
  })
).pipe(
  $I.annotate("CorepackSha512String", { description: "A complete corepack SHA-512 integrity string." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

const isCorepackSha512 = (value: unknown): value is string => CorepackSha512String.is(value)

const unwrapRawJsonTokenQuotes = (value: string): string =>
  value.length >= 2 && Str.startsWith('"')(value) && Str.endsWith('"')(value) ? Str.slice(1, -1)(value) : value

const corepackOfSri = (input: string): O.Option<string> => {
  const value = unwrapRawJsonTokenQuotes(input)
  if (!Str.startsWith(SHA512_SRI_PREFIX)(value)) return O.none()
  return decodeBase64(Str.slice(SHA512_SRI_PREFIX.length)(value)).pipe(
    O.filter((bytes) => bytes.length === SHA512_DIGEST_BYTES),
    O.map((bytes) => `${SHA512_COREPACK_PREFIX}${hexOfBytes(bytes)}`)
  )
}

const sriOfCorepack = (value: string): O.Option<string> =>
  isCorepackSha512(value)
    ? O.some(`${SHA512_SRI_PREFIX}${encodeBase64(bytesOfHex(Str.slice(SHA512_COREPACK_PREFIX.length)(value)))}`)
    : O.none()

const corepackFromSri = S.String.pipe(
  S.decodeTo(
    S.suspend(() => CorepackIntegrityHash),
    SchemaTransformation.transformEffect<string, string>({
      decode: (input) =>
        Effect.fromOption(corepackOfSri(input)).pipe(
          Effect.mapError(
            () =>
              new SchemaIssue.InvalidValue(
                { message: `Expected an SRI sha512-<base64> integrity hash carrying a 64-byte digest, got "${input}"` },
                input
              )
          )
        ),
      encode: (value) =>
        Effect.fromOption(sriOfCorepack(value)).pipe(
          Effect.mapError(
            () =>
              new SchemaIssue.InvalidValue(
                { message: `Expected a corepack sha512.<128-hex-digit> integrity hash, got "${value}"` },
                value
              )
          )
        )
    })
  ),
  withStatics((schema) => ({
    encodeUnknownEffect: S.encodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    decodeResult: S.decodeResult(schema),
    decodeEffect: S.decodeEffect(schema)
  }))
)

/**
 * Indicates that a string could not be converted from npm's SRI form to the corepack integrity form.
 *
 * **Example** (Preserve a failed SRI conversion)
 *
 * ```ts
 * import { InvalidSriIntegrityHashError } from "@beep/npm-spec/IntegrityHash"
 *
 * const error = InvalidSriIntegrityHashError.make({ input: "sha1-QQ==" })
 * void error.input
 * ```
 *
 * @see {@link InvalidSriIntegrityHashError.Encoded} for the `_tag` and `input` fields
 * @see {@link CorepackIntegrityHash} for the SRI conversion that can raise this error
 * @category errors
 */
export class InvalidSriIntegrityHashError extends S.TaggedError<
  InvalidSriIntegrityHashError,
  { readonly brand: unique symbol }
>($I.id("InvalidSriIntegrityHashError"))(
  "InvalidSriIntegrityHashError",
  {
    /** The raw input string that failed conversion. */
    input: S.String.pipe(
      S.annotateKey({
        description: "The raw input string that failed conversion."
      })
    )
  },
  {
    description: "Indicates that a string could not be converted from npm's SRI form to the corepack integrity form."
  }
) {
  /**
   * Explains the rejected integrity input and the expected format.
   *
   * **Example** (Read the validation message)
   *
   * ```ts
   * import { InvalidSriIntegrityHashError } from "@beep/npm-spec/IntegrityHash"
   *
   * void InvalidSriIntegrityHashError.make({ input: "invalid" }).message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Invalid SRI integrity hash "${this.input}": expected a sha512-<base64> value carrying a 64-byte digest (corepack accepts only sha512)`
  }
}

export declare namespace InvalidSriIntegrityHashError {
  /**
   * `InvalidSriIntegrityHashError` as it is encoded.
   *
   * @see {@link InvalidSriIntegrityHashError} for the schema that checks the `_tag` and `input` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidSriIntegrityHashError"
    readonly input: string
  }
}

const fromSri = Effect.fn("CorepackIntegrityHash.fromSri")(
  (input: string): Effect.Effect<IntegrityHashBrand, InvalidSriIntegrityHashError> =>
    CorepackIntegrityHash.FromSri.decodeEffect(input).pipe(
      Effect.mapError(() => InvalidSriIntegrityHashError.make({ input }))
    )
)

const CorepackIntegrityHashBase: OpaqueWithCtorWidenedSoAClassCanExtendABrandedString<typeof corepackRestricted> =
  S.Opaque<IntegrityHashBrand>()(corepackRestricted)

/**
 * An IntegrityHash restricted to the corepack algorithm and hexadecimal digest form.
 *
 * **Details**
 *
 * Carries the SRI bridge ({@link CorepackIntegrityHash.FromSri} and {@link CorepackIntegrityHash.fromSri}) converting npm's `sha512-<base64>` form into corepack's
 * `sha512.<hex>` form.
 *
 * **Example** (Accept corepack hashes and reject SRI hashes)
 *
 * ```ts
 * import { CorepackIntegrityHash } from "@beep/npm-spec/IntegrityHash"
 *
 * CorepackIntegrityHash.decodeResult("sha512.deadbeef")
 * ```
 *
 * @see {@link CorepackIntegrityHash.Encoded} for the corepack integrity hash supplied as a string
 * @see {@link InvalidSriIntegrityHashError} for what can go wrong during SRI conversion
 * @see {@link IntegrityHash} for all supported integrity formats
 * @category models
 */
export class CorepackIntegrityHash extends CorepackIntegrityHashBase {
  /**
   * Codec between npm's SRI `sha512-<base64>` form and corepack's `sha512.<hex>` form.
   *
   * **Example** (Decode a complete SHA-512 digest)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { CorepackIntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * const sri = `sha512-${Str.repeat(86)("A")}==`
   * CorepackIntegrityHash.FromSri.decodeResult(sri)
   * ```
   *
   * @category converting
   */
  static readonly FromSri = corepackFromSri

  /**
   * Convert npm's SRI `sha512-<base64>` form to corepack's `sha512.<hex>` form.
   *
   * **Example** (Convert SRI to a corepack pin digest)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { CorepackIntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * const sri = `sha512-${Str.repeat(86)("A")}==`
   * void CorepackIntegrityHash.fromSri(sri)
   * ```
   *
   * @category converting
   */
  static readonly fromSri = fromSri

  /**
   * Decodes a corepack integrity string into a `Result`.
   *
   * **Example** (Decode a corepack hash)
   *
   * ```ts
   * import { CorepackIntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * CorepackIntegrityHash.decodeResult("sha512.deadbeef")
   * ```
   *
   * @category converting
   */
  static readonly decodeResult = S.decodeResult(CorepackIntegrityHash)

  /**
   * Decodes a corepack integrity string in `Effect`.
   *
   * **Example** (Decode a corepack hash in Effect)
   *
   * ```ts
   * import { CorepackIntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * void CorepackIntegrityHash.decodeEffect("sha512.deadbeef")
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(CorepackIntegrityHash)

  /**
   * Decodes an unknown value into a {@link CorepackIntegrityHash} in `Effect`.
   *
   * **Example** (Decode an unknown corepack hash)
   *
   * ```ts
   * import { CorepackIntegrityHash } from "@beep/npm-spec/IntegrityHash"
   *
   * void CorepackIntegrityHash.decodeUnknownEffect("sha512.deadbeef")
   * ```
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(CorepackIntegrityHash)
}

export declare namespace CorepackIntegrityHash {
  /**
   * `CorepackIntegrityHash` as it is encoded.
   *
   * @see {@link CorepackIntegrityHash} for the schema that checks the corepack integrity hash supplied as a string
   * @category models
   */
  export type Encoded = string
}
