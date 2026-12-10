/**
 * The `funding` field model: where to send money for a package.
 *
 * **Details**
 *
 * npm accepts three encodings — a bare URL string, an object with `url` and an optional `type`, or an array mixing
 * either — and this model normalizes the read side of that: `Funding.FromField` always decodes to an array, so a
 * consumer crediting maintainers never branches on arity.
 *
 * The write side is not normalized. A formatter must not rewrite one legal encoding into another, so a lone entry
 * read as a bare value re-encodes as a bare value rather than a one-element array, and an entry read from the string
 * form re-encodes to that exact string. Both are remembered as private provenance on the instance because provenance
 * must not appear in the encoded output, must not affect structural equality, and must not survive being copied into
 * a hand-built value.
 *
 * Unlike `Bugs`, whose email-only entry makes `url` optional, `url` is required here because npm's object form
 * carries no other way to say where the money goes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"
import { restOf } from "./internal/wire.ts"

type EntryWire = string | { readonly [k: string]: unknown }

const KNOWN_FUNDING_KEYS = HashSet.make("type", "url")

class FundingFields extends S.Opaque<FundingFields, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.optionalKey(S.String),
    url: S.String
  })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(FundingFields)
}

const sameExtensions: {
  (original: Readonly<Record<string, unknown>>, current: Readonly<Record<string, unknown>>): boolean
  (current: Readonly<Record<string, unknown>>): (original: Readonly<Record<string, unknown>>) => boolean
} = dual(
  2,
  (original: Readonly<Record<string, unknown>>, current: Readonly<Record<string, unknown>>): boolean =>
    R.keys(original).length === R.keys(current).length &&
    A.every(R.toEntries(current), ([key, value]) =>
      O.exists(R.get(original, key), (originalValue) => originalValue === value)
    )
)

const isFaithfulObject: {
  (wire: { readonly [k: string]: unknown }, funding: Funding): boolean
  (funding: Funding): (wire: { readonly [k: string]: unknown }) => boolean
} = dual(2, (wire: { readonly [k: string]: unknown }, funding: Funding): boolean => {
  if (wire.url !== funding.url) return false
  if ((P.isString(wire.type) ? wire.type : undefined) !== funding.type) return false
  return sameExtensions(restOf(wire, KNOWN_FUNDING_KEYS), P.isUndefined(funding.rest) ? {} : funding.rest)
})

const isStringExpressible = (funding: Funding): boolean =>
  P.isUndefined(funding.type) && R.isEmptyRecord(P.isUndefined(funding.rest) ? {} : funding.rest)

const encodeEntry = (funding: Funding): EntryWire => {
  const wire = Funding.wireOf(funding)
  if (P.isString(wire) && isStringExpressible(funding)) return funding.url
  if (P.isNotUndefined(wire) && !P.isString(wire) && isFaithfulObject(wire, funding)) return wire
  return {
    ...(P.isNotUndefined(funding.type) ? { type: funding.type } : {}),
    url: funding.url,
    ...funding.rest
  }
}

const decodeEntry = (input: EntryWire): Effect.Effect<Funding, SchemaIssue.Issue> => {
  if (P.isString(input)) {
    const funding = Funding.make({ url: input })
    Funding.rememberWire(funding, input)
    return Effect.succeed(funding)
  }
  return FundingFields.decodeUnknownEffect(input).pipe(
    Effect.mapBoth({
      onFailure: (error) => error.issue,
      onSuccess: (fields) => {
        const rest = restOf(input, KNOWN_FUNDING_KEYS)
        const funding = Funding.make({
          ...(P.isNotUndefined(fields.type) ? { type: fields.type } : {}),
          url: fields.url,
          ...(!R.isEmptyRecord(rest) ? { rest } : {})
        })
        Funding.rememberWire(funding, input)
        return funding
      }
    })
  )
}

const EntryValue = S.Union([S.Record(S.String, S.Unknown), S.String])
const FieldValue = S.Union([EntryValue, S.Array(EntryValue)])

/**
 * Where to send money for a package: one funding entry.
 *
 * **Details**
 *
 * npm's `funding` field accepts a bare URL string, this object form, or an array of either. `url` is required, so an
 * object without one fails to decode rather than producing a half-populated entry. `type` (`"individual"`, `"github"`,
 * ...) is caller data and is kept verbatim, never normalized.
 *
 * **Example** (Construct a funding entry)
 *
 * ```ts
 * import { Funding } from "@beep/package-json/Funding"
 *
 * const entry = Funding.make({ url: "https://example.com/sponsor" })
 * entry.url // => "https://example.com/sponsor"
 * ```
 *
 * @category models
 */
export class Funding extends S.Class<Funding, { readonly brand: unique symbol }>($I.id("Funding"))(
  {
    /** The funding platform, when the object form carried one (`"github"`, ...). */
    type: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: 'The funding platform, when the object form carried one (`"github"`, ...).'
      })
    ),
    /** Where the money goes, exactly as the manifest wrote it. */
    url: S.String.pipe(S.annotateKey({ description: "Where the money goes, exactly as the manifest wrote it." })),
    /** Keys outside the documented set, preserved so encoding does not drop them. */
    rest: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({
        description: "Keys outside the documented set, preserved so encoding does not drop them."
      })
    )
  },
  { description: "Where to send money for a package: one funding entry." }
) {
  readonly #wire = MutableRef.make<EntryWire | undefined>(undefined)
  readonly #bareField = MutableRef.make(false)

  static readonly is = S.is(Funding)
  static readonly decodeEffect = S.decodeEffect(Funding)
  static readonly encodeEffect = S.encodeEffect(Funding)
  static readonly equivalence = S.toEquivalence(Funding)

  /**
   * Array schema over {@link Funding} with structural equivalence.
   *
   * @category models
   */
  static readonly Collection = S.Array(Funding).pipe(
    withStatics((schema) => ({
      equivalence: S.toEquivalence(schema)
    }))
  )

  /**
   * Instance-owned wire provenance, excluded from schema data and object spreads.
   *
   * **Example** (Read the remembered wire spelling)
   *
   * ```ts
   * import { Funding } from "@beep/package-json/Funding"
   *
   * const entry = Funding.make({ url: "https://example.com/sponsor" })
   * Funding.rememberWire(entry, entry.url)
   * Funding.wireOf(entry) // => "https://example.com/sponsor"
   * ```
   *
   * @category getters
   */
  static wireOf(funding: Funding): EntryWire | undefined {
    return MutableRef.get(funding.#wire)
  }

  /**
   * Remember the spelling read by a wire codec.
   *
   * @category combinators
   */
  static readonly rememberWire: {
    /**
     * Data-first: attach wire provenance `wire` to `funding`.
     *
     * **Example** (Remember an entry URL spelling)
     *
     * ```ts
     * import { Funding } from "@beep/package-json/Funding"
     *
     * const entry = Funding.make({ url: "https://example.com/sponsor" })
     * Funding.rememberWire(entry, entry.url)
     * Funding.wireOf(entry) // => "https://example.com/sponsor"
     * ```
     */
    (funding: Funding, wire: EntryWire): void
    /**
     * Data-last: fix `wire` and return a recorder for a funding entry.
     *
     * **Example** (Remember an entry URL spelling in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Funding } from "@beep/package-json/Funding"
     *
     * const entry = Funding.make({ url: "https://example.com/sponsor" })
     * pipe(entry, Funding.rememberWire(entry.url))
     * Funding.wireOf(entry) // => "https://example.com/sponsor"
     * ```
     */
    (wire: EntryWire): (funding: Funding) => void
  } = dual(2, (funding: Funding, wire: EntryWire): void => {
    MutableRef.set(funding.#wire, wire)
  })

  /**
   * Whether this entry was decoded as the entire bare field.
   *
   * **Example** (Inspect a hand-built entry arity)
   *
   * ```ts
   * import { Funding } from "@beep/package-json/Funding"
   *
   * const entry = Funding.make({ url: "https://example.com/sponsor" })
   * Funding.isBareField(entry) // => false
   * ```
   *
   * @category predicates
   */
  static isBareField(funding: Funding): boolean {
    return MutableRef.get(funding.#bareField)
  }

  /**
   * Mark an entry as representing the entire bare funding field.
   *
   * **Example** (Mark an entry as the entire bare field)
   *
   * ```ts
   * import { Funding } from "@beep/package-json/Funding"
   *
   * const entry = Funding.make({ url: "https://example.com/sponsor" })
   * Funding.rememberBareField(entry)
   * Funding.isBareField(entry) // => true
   * ```
   *
   * @category combinators
   */
  static rememberBareField(funding: Funding): void {
    MutableRef.set(funding.#bareField, true)
  }

  /**
   * A single `funding` entry: the bare URL string or the object form, always decoded to a {@link Funding} and always
   * re-encoded in the form it was read from.
   *
   * **Details**
   *
   * Provenance belongs to the instance, so an entry that is rebuilt rather than carried through has none and encodes
   * in the canonical object form.
   *
   * **Example** (Decode a single URL spelling)
   *
   * ```ts
   * import { Funding } from "@beep/package-json/Funding"
   *
   * void Funding.FromValue.decodeUnknownEffect("https://example.com/sponsor")
   * ```
   *
   * @category converting
   */
  static readonly FromValue = EntryValue.pipe(
    S.decodeTo(
      S.instanceOf(Funding),
      SchemaTransformation.transformEffect({
        decode: (input: EntryWire) => decodeEntry(input),
        encode: (funding: Funding) => Effect.succeed(encodeEntry(funding))
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema),
      equivalence: S.toEquivalence(schema)
    }))
  )

  /**
   * The `funding` field: a lone entry or an array of them, always decoded to an array so a consumer never branches on
   * arity.
   *
   * **Details**
   *
   * The normalization is one-directional. A field written bare re-encodes bare, not as a one-element array — the arity
   * is remembered against the single entry that was the field, and the replay is guarded on that entry still being
   * alone. An entry built by hand has no provenance, so an array of such entries encodes as an array.
   *
   * **Example** (Decode a bare funding field)
   *
   * ```ts
   * import { Funding } from "@beep/package-json/Funding"
   *
   * void Funding.FromField.decodeUnknownEffect("https://example.com/sponsor")
   * ```
   *
   * @category converting
   */
  static readonly FromField = FieldValue.pipe(
    S.decodeTo(
      Funding.pipe(S.instanceOf, S.Array),
      SchemaTransformation.transformEffect({
        decode: (input: EntryWire | ReadonlyArray<EntryWire>) => {
          const bare = !A.isArray<typeof input>(input)
          const values = bare ? [input] : input
          return Effect.map(Effect.forEach(values, decodeEntry, { concurrency: 1 }), (entries) => {
            const only = A.head(entries)
            if (bare && O.isSome(only)) Funding.rememberBareField(only.value)
            return entries
          })
        },
        encode: (entries: ReadonlyArray<Funding>) => {
          if (entries.length === 1) {
            const only = A.head(entries)
            if (O.isSome(only) && Funding.isBareField(only.value)) {
              return Effect.succeed(encodeEntry(only.value))
            }
          }
          return Effect.succeed(A.map(entries, encodeEntry))
        }
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema),
      equivalence: S.toEquivalence(schema)
    }))
  )
}

export declare namespace Funding {
  /**
   * `Funding` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly type?: string
    readonly url: string
    readonly rest?: { readonly [x: string]: unknown }
  }
}
