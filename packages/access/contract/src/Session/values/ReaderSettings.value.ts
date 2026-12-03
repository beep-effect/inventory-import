/**
 * A person's stored preferences and the default of the organization they are reading.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { Shipped } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"

import { $AccessContractId } from "../../internal/identity.ts"

const $I = $AccessContractId.create("Session/ReaderSettings")

/** The spelling of a named time zone. Some Intl implementations accept numeric offsets too. */
export const ZoneName = S.String.check(
  S.isPattern(/^[A-Za-z]/),
  S.makeFilter((text) => O.isSome(S.decodeOption(S.TimeZoneNamedFromString)(text)), { expected: "a named time zone" })
).pipe($I.annoteSchema("ZoneName", { description: "A named time zone understood by Intl" }))
export type ZoneName = typeof ZoneName.Type
export declare namespace ZoneName {
  export type Encoded = string
}

class ResolvedDefaults extends S.Opaque<ResolvedDefaults, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: Shipped.pipe(S.withConstructorDefault(Effect.succeed(Shipped.Enum.en))),
    zone: S.TimeZoneNamed.pipe(S.withConstructorDefault(Effect.succeed(DateTime.zoneMakeNamedUnsafe("UTC"))))
  }).pipe(
    $I.annoteSchema("ResolvedDefaults", {
      description: "The language and zone with English and UTC as their final defaults"
    })
  )
) {}
declare namespace ResolvedDefaults {
  export interface Encoded {
    readonly tag: Shipped.Encoded
    readonly zone: DateTime.TimeZone.Named
  }
}

/** The preferences as stored. A null column leaves its choice to the next source. */
export class ReaderSettings extends S.Opaque<ReaderSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    language: Shipped.pipe(S.annotateKey({ description: "The person's saved language" }), S.OptionFromNullOr),
    defaultLanguage: Shipped.pipe(
      S.annotateKey({ description: "The organization's default language" }),
      S.OptionFromNullOr
    ),
    timeZone: ZoneName.pipe(S.annotateKey({ description: "The person's saved time zone" }), S.OptionFromNullOr)
  }).pipe($I.annoteSchema("ReaderSettings", { description: "The stored settings used to resolve a reader" }))
) {
  /** The request language and zone in precedence order. */
  static resolve(input: {
    readonly stored: O.Option<ReaderSettings>
    readonly acceptLanguage: string | undefined
    readonly browserZone: string | undefined
  }): Reader {
    const language = O.flatMap(input.stored, (settings) => O.orElse(settings.language, () => settings.defaultLanguage))
    const zone = O.flatMap(input.stored, (settings) => settings.timeZone).pipe(
      O.orElse(() => S.decodeUnknownOption(ZoneName)(input.browserZone))
    )
    const tag = O.orElse(language, () => negotiated(input.acceptLanguage))
    return Reader.make(
      ResolvedDefaults.make({
        ...R.getSomes({ tag }),
        ...R.getSomes({ zone: O.flatMap(zone, DateTime.zoneMakeNamed) })
      })
    )
  }
}
export declare namespace ReaderSettings {
  export interface Encoded {
    readonly language: Shipped.Encoded | null
    readonly defaultLanguage: Shipped.Encoded | null
    readonly timeZone: string | null
  }
}

/** A language range and its preference weight. An omitted weight denotes the highest preference. */
class LanguageRange extends S.Opaque<LanguageRange, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: S.String.pipe(S.decode(SchemaTransformation.toLowerCase())),
    weight: S.FiniteFromString.pipe(S.withDecodingDefaultKey(Effect.succeed("1")))
  }).pipe(
    $I.annoteSchema("LanguageRange", { description: "A normalized Accept-Language range and its preference weight" })
  )
) {}
declare namespace LanguageRange {
  export interface Encoded {
    readonly tag: string
    readonly weight?: string
  }
}

const rangePattern = /^\s*([a-z]{1,8}(?:-[a-z0-9]{1,8})*|\*)\s*(?:;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/i

/** The best supported range, with explicit ranges taking precedence over the wildcard (including exclusions). */
const negotiated = (header: string | undefined): O.Option<Shipped> => {
  const ranges = A.getSomes(
    A.map(A.flatMap(O.toArray(O.fromUndefinedOr(header)), Str.split(",")), (text) =>
      O.flatMap(Str.match(text, rangePattern), (match) =>
        S.decodeUnknownOption(LanguageRange)({
          tag: match[1],
          ...R.getSomes({ weight: O.fromUndefinedOr(match[2]) })
        })
      )
    )
  )
  let best = O.none<Shipped>()
  let highest = 0
  let earliest = Infinity
  for (const shipped of Shipped.literals) {
    let specificity = -1
    let weight = 0
    let index = 0
    for (const [position, range] of ranges.entries()) {
      const tag = range.tag
      const base = Str.split(tag, "-")[0]
      const target = tag === "es-mx" || Str.startsWith(tag, "es-mx-") ? "es-MX" : base
      const match = target === shipped ? 2 : shipped === "es-MX" && tag === "es" ? 1 : tag === "*" ? 0 : -1
      if (match > specificity || (match >= 0 && match === specificity && range.weight > weight)) {
        specificity = match
        weight = range.weight
        index = position
      }
    }
    if (weight > 0 && (weight > highest || (weight === highest && index < earliest))) {
      best = O.some(shipped)
      highest = weight
      earliest = index
    }
  }
  return best
}
