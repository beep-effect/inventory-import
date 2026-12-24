/**
 * The `author` / `contributors` field model: a `Person` class with structured `name` / `email` / `url` plus a `rest`
 * catch-all, `Person.FromString` — the `"Name <email> (url)"` shorthand codec — and `Person.FromValue`, the union
 * accepting either the object or the shorthand string.
 *
 * **Details**
 *
 * Wire-form fidelity is a hard requirement here: a formatter must not rewrite legal input into a
 * different-but-equivalent encoding. A person decoded from the shorthand string re-encodes to that exact string, and
 * unknown keys on the object form land in `rest` and flatten back on encode instead of being silently dropped.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"
import { restOf, sameRest, wireCodecStatics } from "./internal/wire.ts"

const trimSpace = Str.replace(/^\s+|\s+$/g, "")

const parsePersonString = (input: string): Person => {
  const emailMatch = Str.match(/<([^>]+)>/)(input)
  const urlMatch = Str.match(/\(([^)]+)\)/)(input)
  const withoutEmail = O.match(emailMatch, {
    onNone: () => input,
    onSome: (match) => Str.replace(match[0], "")(input)
  })
  const withoutUrl = O.match(urlMatch, {
    onNone: () => withoutEmail,
    onSome: (match) => Str.replace(match[0], "")(withoutEmail)
  })
  const name = trimSpace(withoutUrl)
  const emailPatch = O.match(emailMatch, {
    onNone: () => ({}),
    onSome: (match) => ({ email: match[1] })
  })
  const urlPatch = O.match(urlMatch, {
    onNone: () => ({}),
    onSome: (match) => ({ url: match[1] })
  })
  return Person.make({ name, ...emailPatch, ...urlPatch })
}

const serializePerson = (person: Person): string => {
  const emailPart = P.isNotUndefined(person.email) ? ` <${person.email}>` : ""
  const urlPart = P.isNotUndefined(person.url) ? ` (${person.url})` : ""
  return `${person.name}${emailPart}${urlPart}`
}

type PersonWire = string | { readonly [k: string]: unknown }

const rememberWire: {
  (person: Person, wire: PersonWire): Person
  (wire: PersonWire): (person: Person) => Person
} = dual(2, (person: Person, wire: PersonWire): Person => {
  Person.rememberWire(person, wire)
  return person
})

const KNOWN_KEYS = HashSet.make("name", "email", "url")

const isShorthandExpressible = (person: Person): boolean =>
  P.isUndefined(person.rest) || R.isEmptyReadonlyRecord(person.rest)

const isFaithfulString = (input: { readonly wire: string; readonly person: Person }): boolean => {
  const parsed = parsePersonString(input.wire)
  return (
    parsed.name === input.person.name &&
    parsed.email === input.person.email &&
    parsed.url === input.person.url &&
    isShorthandExpressible(input.person)
  )
}

const isFaithfulObject = (input: {
  readonly wire: R.ReadonlyRecord<string, unknown>
  readonly person: Person
}): boolean =>
  input.wire.name === input.person.name &&
  input.wire.email === input.person.email &&
  input.wire.url === input.person.url &&
  sameRest(restOf(input.wire, KNOWN_KEYS), input.person.rest)

const isFaithful: {
  (wire: PersonWire, person: Person): boolean
  (person: Person): (wire: PersonWire) => boolean
} = dual(2, (wire: PersonWire, person: Person): boolean =>
  P.isString(wire) ? isFaithfulString({ wire, person }) : isFaithfulObject({ wire, person })
)

/**
 * A manifest person or bugs email: an external-protocol string npm does not validate, kept verbatim.
 *
 * **Details**
 *
 * npm does not validate these addresses (neither `npm publish` nor `normalize-package-data` checks them), and real
 * published manifests carry values that are not RFC 5322 addresses. A stricter schema here would reject manifests npm
 * accepts, so any string decodes and round-trips unchanged.
 *
 * **Example** (Validate an unvalidated manifest email)
 *
 * ```ts
 * import { ManifestEmail } from "@beep/package-json/Person"
 *
 * ManifestEmail.is("ann at example dot com") // => true
 * ```
 *
 * @see {@link ManifestEmail.Encoded} for the manifest email supplied as a string
 * @category models
 */
export const ManifestEmail = S.String.pipe(
  $I.annotate("ManifestEmail", {
    description: "A manifest person or bugs email: an external-protocol string npm does not validate, kept verbatim."
  }),
  withStatics((schema) => ({
    is: S.is(schema),
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type ManifestEmail = typeof ManifestEmail.Type

export declare namespace ManifestEmail {
  /**
   * `ManifestEmail` as it is encoded.
   *
   * @see {@link ManifestEmail} for the schema that checks the manifest email supplied as a string
   * @category models
   */
  export type Encoded = string
}

class PersonFields extends S.Opaque<PersonFields, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    email: S.optionalKey(ManifestEmail),
    url: S.optionalKey(S.String)
  }).pipe(
    $I.annotate("PersonFields", {
      description: "Documented fields of an object-form person entry."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(PersonFields)
}

const encodePersonObject = (person: Person): R.ReadonlyRecord<string, unknown> => {
  const wire = Person.wireOf(person)
  if (P.isNotUndefined(wire) && !P.isString(wire) && isFaithful(wire, person)) return wire
  return {
    ...(P.isUndefined(person.rest) ? {} : person.rest),
    name: person.name,
    ...(P.isNotUndefined(person.email) ? { email: person.email } : {}),
    ...(P.isNotUndefined(person.url) ? { url: person.url } : {})
  }
}

/**
 * A structured person object with `name`, optional `email` / `url`, and a `rest` catch-all preserving any additional keys across a read/write cycle.
 *
 * **Example** (Construct a person record)
 *
 * ```ts
 * import { Person } from "@beep/package-json/Person"
 *
 * const ann = Person.make({ name: "Ann", email: "ann@example.com" })
 * ann.name // => "Ann"
 * ```
 *
 * @see {@link Person.Encoded} for fields such as `name` and `email`
 * @category models
 */
export class Person extends S.Class<Person, { readonly brand: unique symbol }>($I.id("Person"))(
  {
    /** The person's name. */
    name: S.String.pipe(S.annotateKey({ description: "The person's name." })),
    /** The optional email address. */
    email: S.optionalKey(ManifestEmail).pipe(S.annotateKey({ description: "The optional email address." })),
    /** The optional homepage URL. */
    url: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The optional homepage URL." })),
    /** Any additional keys, preserved verbatim and flattened back on encode. */
    rest: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({
        description: "Any additional keys, preserved verbatim and flattened back on encode."
      })
    )
  },
  {
    description:
      "A structured person object with `name`, optional `email` / `url`, and a `rest` catch-all preserving any additional keys across a read/write cycle."
  }
) {
  readonly #wire = MutableRef.make<PersonWire | undefined>(undefined)

  static readonly is = S.is(Person)
  static readonly decodeEffect = S.decodeEffect(Person)
  static readonly encodeEffect = S.encodeEffect(Person)
  static readonly equivalence = S.toEquivalence(Person)

  /**
   * Instance-owned wire provenance, excluded from schema data and object spreads.
   *
   * **Example** (Inspect instance wire provenance)
   *
   * ```ts
   * import { Person } from "@beep/package-json/Person"
   *
   * const person = Person.make({ name: "Ann" })
   * Person.rememberWire(person, "Ann")
   * Person.wireOf(person) // => "Ann"
   * ```
   *
   * @category getters
   */
  static wireOf(person: Person): PersonWire | undefined {
    return MutableRef.get(person.#wire)
  }

  /**
   * Remember the spelling read by a wire codec.
   *
   * @category combinators
   */
  static readonly rememberWire: {
    /**
     * Data-first: attach wire provenance `wire` to `person`.
     *
     * **Example** (Remember the author spelling)
     *
     * ```ts
     * import { Person } from "@beep/package-json/Person"
     *
     * const person = Person.make({ name: "Ann" })
     * Person.rememberWire(person, "Ann")
     * Person.wireOf(person) // => "Ann"
     * ```
     */
    (person: Person, wire: PersonWire): void
    /**
     * Data-last: fix `wire` and return a recorder for a person.
     *
     * **Example** (Remember the author spelling in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Person } from "@beep/package-json/Person"
     *
     * const person = Person.make({ name: "Ann" })
     * pipe(person, Person.rememberWire("Ann"))
     * Person.wireOf(person) // => "Ann"
     * ```
     */
    (wire: PersonWire): (person: Person) => void
  } = dual(2, (person: Person, wire: PersonWire): void => {
    MutableRef.set(person.#wire, wire)
  })

  /**
   * The object wire codec: an open JSON object to a {@link Person}, partitioning unknown keys into `rest` and
   * flattening them back on encode so the on-disk shape never carries a literal `rest` key.
   *
   * **Example** (Decode an object person)
   *
   * ```ts
   * import { Person } from "@beep/package-json/Person"
   *
   * void Person.schema.decodeUnknownEffect({ name: "Ann", team: "docs" })
   * ```
   *
   * @category converting
   */
  static readonly schema = S.Record(S.String, S.Unknown).pipe(
    S.decodeTo(
      S.instanceOf(Person),
      SchemaTransformation.transformEffect({
        decode: (raw: R.ReadonlyRecord<string, unknown>) =>
          PersonFields.decodeUnknownEffect(raw).pipe(
            Effect.mapBoth({
              onFailure: (error) => error.issue,
              onSuccess: (fields) => {
                const rest = restOf(raw, KNOWN_KEYS)
                return rememberWire(
                  Person.make({
                    name: fields.name,
                    ...(P.isNotUndefined(fields.email) ? { email: fields.email } : {}),
                    ...(P.isNotUndefined(fields.url) ? { url: fields.url } : {}),
                    ...(!R.isEmptyReadonlyRecord(rest) ? { rest } : {})
                  }),
                  raw
                )
              }
            })
          ),
        encode: (person: Person) => Effect.succeed(encodePersonObject(person))
      })
    ),
    withStatics(wireCodecStatics)
  )

  /**
   * Schema transformation between the `"Name <email> (url)"` shorthand string and a {@link Person}.
   *
   * **Details**
   *
   * Decoding remembers the input text so that encoding reproduces it verbatim; see {@link Person.wireStringOf}.
   *
   * **Example** (Decode a person shorthand)
   *
   * ```ts
   * import { Person } from "@beep/package-json/Person"
   *
   * void Person.FromString.decodeEffect("Ann  <ann@example.com>")
   * ```
   *
   * @category converting
   */
  static readonly FromString = S.String.pipe(
    S.decodeTo(
      S.instanceOf(Person),
      SchemaTransformation.transform({
        decode: (input: string) => rememberWire(parsePersonString(input), input),
        encode: (person: Person) => {
          const wire = Person.wireOf(person)
          return P.isString(wire) && isFaithful(wire, person) ? wire : serializePerson(person)
        }
      })
    ),
    withStatics(wireCodecStatics)
  )

  /**
   * The `author` / `contributors` value: either the shorthand string or the structured object, always decoded to a
   * {@link Person}.
   *
   * **Details**
   *
   * The wire form is preserved across a round trip — a person read from the shorthand string encodes back to that
   * string, byte for byte, and one read from an object encodes back to an object with its unknown keys intact.
   * Provenance belongs to the instance, so a person that is rebuilt has none and encodes in the canonical object form.
   *
   * **Example** (Decode an author value)
   *
   * ```ts
   * import { Person } from "@beep/package-json/Person"
   *
   * void Person.FromValue.decodeUnknownEffect({ name: "Ann", team: "docs" })
   * ```
   *
   * @category converting
   */
  static readonly FromValue = S.Union([Person.schema, S.String]).pipe(
    S.decodeTo(
      S.instanceOf(Person),
      SchemaTransformation.transform({
        decode: (input: Person | string) => (P.isString(input) ? rememberWire(parsePersonString(input), input) : input),
        encode: (person: Person): Person | string => {
          const wire = Person.wireOf(person)
          if (!P.isString(wire)) return person
          if (isFaithful(wire, person)) return wire
          return isShorthandExpressible(person) ? serializePerson(person) : person
        }
      })
    ),
    withStatics(wireCodecStatics)
  )

  /**
   * The shorthand text this person was decoded from, when it was decoded from the string form and still matches its
   * fields; `None` for a person built from an object or by hand.
   *
   * **Details**
   *
   * Exposed so callers can tell which encoding a manifest used without re-reading the file.
   *
   * **Example** (Distinguish shorthand from a constructed person)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Person } from "@beep/package-json/Person"
   *
   * O.isNone(Person.wireStringOf(Person.make({ name: "Ann" }))) // => true
   * ```
   *
   * @category getters
   */
  static wireStringOf(person: Person): O.Option<string> {
    const wire = Person.wireOf(person)
    return P.isString(wire) && isFaithful(wire, person) ? O.some(wire) : O.none()
  }
}

export declare namespace Person {
  /**
   * `Person` as it is encoded.
   *
   * @see {@link Person} for the schema that checks fields such as `name` and `email`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly email?: ManifestEmail.Encoded
    readonly url?: string
    readonly rest?: { readonly [x: string]: unknown }
  }
}
