/**
 * Turtle PN_LOCAL parser-side helpers and safe emission fallback.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { constant, dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const PN_LOCAL_ESCAPABLE = "_~.-!$&'()*+,;=/?#@%"
const HEX = /^[0-9A-Fa-f]$/
const HEX_DIGITS = "0123456789ABCDEF"

const pnBaseRange =
  "A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF" +
  "\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF" +
  "\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}"
const pnCharsRange = `${pnBaseRange}_0-9\\-\\u00B7\\u0300-\\u036F\\u203F-\\u2040`
const pnLocalFirst = `[${pnBaseRange}_:0-9]`
const pnLocalMiddle = `[${pnCharsRange}.:]`
const pnLocalFinal = `[${pnCharsRange}:]`
const pnEscapedUnit = "(?:%[0-9A-Fa-f]{2}|\\\\[_~.\\-!$&'()*+,;=/?#@%])"

const SafePnLocalArbitrary = S.String.check(
  S.isPattern(new RegExp(`^${pnLocalFirst}(?:${pnLocalMiddle}{0,38}${pnLocalFinal})?$`, "u"))
)
const SafePnPrefixArbitrary = S.String.check(
  S.isPattern(new RegExp(`^[${pnBaseRange}](?:[${pnCharsRange}.]{0,38}[${pnCharsRange}])?$`, "u"))
)
const EscapedPnLocalArbitrary = S.String.check(
  S.isPattern(
    new RegExp(
      `^(?:${pnLocalFirst}|${pnEscapedUnit})(?:(?:${pnLocalMiddle}|${pnEscapedUnit}){0,38}(?:${pnLocalFinal}|${pnEscapedUnit}))?$`,
      "u"
    )
  )
)
const IriReferenceUnsafeCharacter = /[\u0000-\u0020<>"{}|^`\\]/u

const PN_BASE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x41, 0x5a],
  [0x61, 0x7a],
  [0xc0, 0xd6],
  [0xd8, 0xf6],
  [0xf8, 0x2ff],
  [0x370, 0x37d],
  [0x37f, 0x1fff],
  [0x200c, 0x200d],
  [0x2070, 0x218f],
  [0x2c00, 0x2fef],
  [0x3001, 0xd7ff],
  [0xf900, 0xfdcf],
  [0xfdf0, 0xfffd],
  [0x10000, 0xeffff]
]

const isInRanges =
  (ranges: ReadonlyArray<readonly [number, number]>) =>
  (codePoint: number): boolean =>
    A.some(ranges, ([minimum, maximum]) => Num.between({ minimum, maximum })(codePoint))

const isDigitCodePoint = Num.between({ minimum: 0x30, maximum: 0x39 })
const isPnBaseCodePoint = isInRanges(PN_BASE_RANGES)
const isPnExtraCodePoint = isInRanges([
  [0x300, 0x36f],
  [0x203f, 0x2040]
])

const isDigit = (character: string): boolean => O.exists(Str.codePointAt(0)(character), isDigitCodePoint)

const isHex = (character: string): boolean => HEX.test(character)

const isPnCharsBase = (character: string): boolean => O.exists(Str.codePointAt(0)(character), isPnBaseCodePoint)

const isPnCharsU = (character: string): boolean => isPnCharsBase(character) || character === "_"

const isPnChars = (character: string): boolean =>
  isPnCharsU(character) ||
  character === "-" ||
  isDigit(character) ||
  O.exists(Str.codePointAt(0)(character), (cp) => cp === 0xb7 || isPnExtraCodePoint(cp))

const isEscapable = (character: string): boolean =>
  character.length === 1 && Str.includes(character)(PN_LOCAL_ESCAPABLE)

const isSafeFirst = (character: string): boolean => isPnCharsU(character) || character === ":" || isDigit(character)

const isSafeMiddle = (character: string): boolean => isPnChars(character) || character === "." || character === ":"

const isSafeFinal = (character: string): boolean => isPnChars(character) || character === ":"

const acceptsFirstMiddleFinal = <Unit>(args: {
  readonly units: ReadonlyArray<Unit>
  readonly isFirst: (unit: Unit) => boolean
  readonly isMiddle: (unit: Unit) => boolean
  readonly isFinal: (unit: Unit) => boolean
}): boolean =>
  A.matchLeft(args.units, {
    onEmpty: constant(false),
    onNonEmpty: (first, rest) =>
      args.isFirst(first) &&
      A.matchRight(rest, {
        onEmpty: constant(true),
        onNonEmpty: (middle, final) => args.isFinal(final) && A.every(middle, args.isMiddle)
      })
  })

const isSafePrefixMiddle = (character: string): boolean => isPnChars(character) || character === "."

const isSafeLocalInternal = (local: string): boolean =>
  acceptsFirstMiddleFinal({
    units: A.fromIterable(local),
    isFirst: isSafeFirst,
    isMiddle: isSafeMiddle,
    isFinal: isSafeFinal
  })

const isSafePrefixInternal = (prefix: string): boolean =>
  acceptsFirstMiddleFinal({
    units: A.fromIterable(prefix),
    isFirst: isPnCharsBase,
    isMiddle: isSafePrefixMiddle,
    isFinal: isPnChars
  })

const percentEncodeCharacter = (character: string): string =>
  O.match(
    Str.codePointAt(0)(character).pipe(
      O.flatMap((codePoint) =>
        O.all([Str.charAt((codePoint >> 4) & 0xf)(HEX_DIGITS), Str.charAt(codePoint & 0xf)(HEX_DIGITS)])
      )
    ),
    {
      onNone: () => "%00",
      onSome: ([hi, lo]) => `%${hi}${lo}`
    }
  )

const iriReferenceValue = (iri: string): string =>
  A.join(
    A.map(A.fromIterable(iri), (character) =>
      IriReferenceUnsafeCharacter.test(character) ? percentEncodeCharacter(character) : character
    ),
    ""
  )

/**
 * A local name that can be emitted as an unescaped Turtle PN_LOCAL value.
 *
 * **Example** (Validate safe local name)
 *
 * ```ts
 * import { SafePnLocal } from "@beep/rdf/PnLocal"
 *
 * SafePnLocal.is("prefLabel") // => true
 * ```
 *
 * @see {@link SafePnLocal.Encoded} for the safe pn local supplied as a string
 * @category models
 */
export const SafePnLocal = S.declare<string>(
  (value): value is string => P.isString(value) && isSafeLocalInternal(value),
  {
    title: "Safe PN_LOCAL",
    description: "A local name that can be emitted as an unescaped Turtle PN_LOCAL value.",
    toCodecArbitrary: () =>
      S.link<string>()(
        SafePnLocalArbitrary,
        SchemaTransformation.transform({ decode: (value) => value, encode: (value) => value })
      )
  }
).pipe(
  $I.annotate("SafePnLocal", {
    description: "A local name that can be emitted as an unescaped Turtle PN_LOCAL value."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type SafePnLocal = typeof SafePnLocal.Type

export declare namespace SafePnLocal {
  /**
   * Wire shape of a {@link SafePnLocal}.
   *
   * @see {@link SafePnLocal} for the schema that checks the safe pn local supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A namespace prefix that can be emitted as an unescaped Turtle PN_PREFIX value.
 *
 * **Example** (Validate safe prefix)
 *
 * ```ts
 * import { SafePnPrefix } from "@beep/rdf/PnLocal"
 *
 * SafePnPrefix.is("skos") // => true
 * ```
 *
 * @see {@link SafePnPrefix.Encoded} for the safe pn prefix supplied as a string
 * @category models
 */
export const SafePnPrefix = S.declare<string>(
  (value): value is string => P.isString(value) && isSafePrefixInternal(value),
  {
    title: "Safe PN_PREFIX",
    description: "A namespace prefix that can be emitted as an unescaped Turtle PN_PREFIX value.",
    toCodecArbitrary: () =>
      S.link<string>()(
        SafePnPrefixArbitrary,
        SchemaTransformation.transform({ decode: (value) => value, encode: (value) => value })
      )
  }
).pipe(
  $I.annotate("SafePnPrefix", {
    description: "A namespace prefix that can be emitted as an unescaped Turtle PN_PREFIX value."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type SafePnPrefix = typeof SafePnPrefix.Type

export declare namespace SafePnPrefix {
  /**
   * Wire shape of a {@link SafePnPrefix}.
   *
   * @see {@link SafePnPrefix} for the schema that checks the safe pn prefix supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Check whether a local name can be emitted as an unescaped Turtle PN_LOCAL.
 *
 * **Example** (Check safe local names)
 *
 * ```ts
 * import { isSafeLocal } from "@beep/rdf/PnLocal"
 *
 * isSafeLocal("prefLabel") // => true
 * isSafeLocal("Classification.models/ClassificationPin") // => false
 * ```
 *
 * @category predicates
 */
export const isSafeLocal = (local: string): boolean => SafePnLocal.is(local)

/**
 * Check whether a namespace prefix can be emitted as an unescaped Turtle PN_PREFIX.
 *
 * **Example** (Check safe prefixes)
 *
 * ```ts
 * import { isSafePrefix } from "@beep/rdf/PnLocal"
 *
 * isSafePrefix("skos") // => true
 * isSafePrefix("bad:prefix") // => false
 * ```
 *
 * @category predicates
 */
export const isSafePrefix = (prefix: string): boolean => SafePnPrefix.is(prefix)

type LocalUnit = Data.TaggedEnum<{
  readonly Plx: {}
  readonly Raw: { readonly character: string }
}>
const LocalUnit = Data.taggedEnum<LocalUnit>()

type PendingPlx = Data.TaggedEnum<{
  readonly None: {}
  readonly Escape: {}
  readonly Percent: { readonly hexDigitsRead: 0 | 1 }
}>
const PendingPlx = Data.taggedEnum<PendingPlx>()

const noPendingPlx: PendingPlx = PendingPlx.None()
const plxUnit: LocalUnit = LocalUnit.Plx()

type TokenStep = readonly [pending: PendingPlx, emitted: O.Option<LocalUnit>]

const stepNone = (character: string): O.Option<TokenStep> => {
  if (character === "\\") return O.some([PendingPlx.Escape(), O.none()])
  if (character === "%") return O.some([PendingPlx.Percent({ hexDigitsRead: 0 }), O.none()])
  return O.some([noPendingPlx, O.some(LocalUnit.Raw({ character }))])
}

const stepEscape = (character: string): O.Option<TokenStep> =>
  isEscapable(character) ? O.some([noPendingPlx, O.some(plxUnit)]) : O.none()

const stepPercent = (args: { readonly hexDigitsRead: 0 | 1; readonly character: string }): O.Option<TokenStep> => {
  if (!isHex(args.character)) return O.none()
  return args.hexDigitsRead === 1
    ? O.some([noPendingPlx, O.some(plxUnit)])
    : O.some([PendingPlx.Percent({ hexDigitsRead: 1 }), O.none()])
}

const stepTokenize = (args: { readonly pending: PendingPlx; readonly character: string }): O.Option<TokenStep> =>
  PendingPlx.$match(args.pending, {
    None: () => stepNone(args.character),
    Escape: () => stepEscape(args.character),
    Percent: ({ hexDigitsRead }) => stepPercent({ hexDigitsRead, character: args.character })
  })

const tokenizeLocal = (local: string): O.Option<ReadonlyArray<LocalUnit>> => {
  const units: Array<LocalUnit> = []
  let pending: PendingPlx = noPendingPlx

  for (const character of local) {
    const next = stepTokenize({ pending, character })
    if (O.isNone(next)) return O.none()
    const [nextPending, emitted] = next.value
    pending = nextPending
    if (O.isSome(emitted)) {
      units.push(emitted.value)
    }
  }

  return PendingPlx.$is("None")(pending) ? O.some(units) : O.none()
}

const matchLocalUnit =
  (predicate: (character: string) => boolean) =>
  (unit: LocalUnit): boolean =>
    LocalUnit.$match(unit, {
      Plx: constant(true),
      Raw: ({ character }) => predicate(character)
    })

const isFirstUnit = matchLocalUnit(isSafeFirst)
const isMiddleUnit = matchLocalUnit(isSafeMiddle)
const isFinalUnit = matchLocalUnit(isSafeFinal)

const acceptsEscapedUnits = (units: ReadonlyArray<LocalUnit>): boolean =>
  acceptsFirstMiddleFinal({
    units,
    isFirst: isFirstUnit,
    isMiddle: isMiddleUnit,
    isFinal: isFinalUnit
  })

const acceptsEscapedLocalInternal = (local: string): boolean =>
  O.match(tokenizeLocal(local), {
    onNone: constant(false),
    onSome: acceptsEscapedUnits
  })

/**
 * A local name with Turtle PN_LOCAL parser-side escapes accepted at the parser boundary.
 *
 * **Example** (Validate escaped local name)
 *
 * ```ts
 * import { EscapedPnLocal } from "@beep/rdf/PnLocal"
 *
 * EscapedPnLocal.is("Classification.models\\/ClassificationPin") // => true
 * ```
 *
 * @see {@link EscapedPnLocal.Encoded} for the escaped pn local supplied as a string
 * @category models
 */
export const EscapedPnLocal = S.declare<string>(
  (value): value is string => P.isString(value) && acceptsEscapedLocalInternal(value),
  {
    title: "Escaped PN_LOCAL",
    description: "A local name with Turtle PN_LOCAL parser-side escapes accepted at the parser boundary.",
    toCodecArbitrary: () =>
      S.link<string>()(
        EscapedPnLocalArbitrary,
        SchemaTransformation.transform({ decode: (value) => value, encode: (value) => value })
      )
  }
).pipe(
  $I.annotate("EscapedPnLocal", {
    description: "A local name with Turtle PN_LOCAL parser-side escapes accepted at the parser boundary."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type EscapedPnLocal = typeof EscapedPnLocal.Type

export declare namespace EscapedPnLocal {
  /**
   * Wire shape of an {@link EscapedPnLocal}.
   *
   * @see {@link EscapedPnLocal} for the schema that checks the escaped pn local supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Check whether an escaped local name is accepted by Turtle PN_LOCAL parsing.
 *
 * **Example** (Accept escaped local name)
 *
 * ```ts
 * import { acceptsEscapedLocal } from "@beep/rdf/PnLocal"
 *
 * acceptsEscapedLocal("Classification.models\\/ClassificationPin") // => true
 * ```
 *
 * @category predicates
 */
export const acceptsEscapedLocal = (local: string): boolean => EscapedPnLocal.is(local)

/**
 * Remove Turtle PN_LOCAL backslash escapes from an escaped local name.
 *
 * **Example** (Unescape local name)
 *
 * ```ts
 * import { unescapeLocal } from "@beep/rdf/PnLocal"
 *
 * unescapeLocal("Classification.models\\/ClassificationPin") // => "Classification.models/ClassificationPin"
 * ```
 *
 * @category converting
 */
export const unescapeLocal = (local: string): string => Str.replace(/\\([_~.\-!$&'()*+,;=/?#@%])/g, "$1")(local)

/**
 * Escape characters that Turtle permits through PN_LOCAL backslash escapes.
 *
 * **Details**
 *
 * Escaped-local emission currently feeds codec parity tests only. Writer-side
 * identity output uses {@link prefixedNameOrIri} and falls back to full IRIs
 * for unsafe locals.
 *
 * **Example** (Escape local name)
 *
 * ```ts
 * import { escapeLocal } from "@beep/rdf/PnLocal"
 *
 * escapeLocal("Classification.models/ClassificationPin") // => "Classification\\.models\\/ClassificationPin"
 * ```
 *
 * @category converting
 */
export const escapeLocal = (local: string): string => Str.replace(/[_~.\-!$&'()*+,;=/?#@%]/g, "\\$&")(local)

/**
 * Emit a prefixed name only when the prefix and local part are safe, otherwise emit a full IRI reference.
 *
 * @category formatting
 */
export const prefixedNameOrIri: {
  /**
   * Data-first: local name and options in one call.
   *
   * **Example** (Emit prefixed name or IRI)
   *
   * ```ts
   * import { prefixedNameOrIri } from "@beep/rdf/PnLocal"
   *
   * prefixedNameOrIri("Classification.models/ClassificationPin", {
   *   prefix: "beep",
   *   fullIri: "https://beep-effect.com/ns/Classification.models/ClassificationPin"
   * }) // => "<https://beep-effect.com/ns/Classification.models/ClassificationPin>"
   * ```
   */
  (local: string, options: { readonly prefix: string; readonly fullIri: string }): string
  /**
   * Data-last: options first, returning a formatter over a local name.
   *
   * **Example** (Emit prefixed name in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { prefixedNameOrIri } from "@beep/rdf/PnLocal"
   *
   * pipe(
   *   "prefLabel",
   *   prefixedNameOrIri({ prefix: "skos", fullIri: "http://www.w3.org/2004/02/skos/core#prefLabel" })
   * ) // => "skos:prefLabel"
   * ```
   */
  (options: { readonly prefix: string; readonly fullIri: string }): (local: string) => string
} = dual(2, (local: string, options: { readonly prefix: string; readonly fullIri: string }): string =>
  isSafePrefix(options.prefix) && isSafeLocal(local)
    ? `${options.prefix}:${local}`
    : `<${iriReferenceValue(options.fullIri)}>`
)
