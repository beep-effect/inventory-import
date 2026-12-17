/**
 * A person's stored preferences and the default of the organization they are reading.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { Shipped, readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { canonicalTimeZone } from "@beep/locale/ReaderRequest"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A named time zone resolved from its bounded IANA spelling
 *
 * **Details**
 *
 * The spelling of a named time zone. Some Intl implementations accept numeric offsets too.
 *
 * @see {@link ZoneName.Encoded} for the time-zone spelling before resolution
 * @category models
 */
export const ZoneName = S.String.check(S.isMaxLength(64))
  .check(S.isPattern(/^[A-Za-z][A-Za-z0-9_+/-]*$/))
  .pipe(
    S.decodeTo(S.TimeZoneNamedFromString, {
      decode: SchemaGetter.transformEffect((text) =>
        Effect.try({
          try: () => canonicalTimeZone(text),
          catch: () => new SchemaIssue.InvalidValue({ expected: "a named time zone" }, text)
        })
      ),
      encode: SchemaGetter.passthrough()
    }),
    $I.annotate("ZoneName", { description: "A named time zone resolved from its bounded IANA spelling" }),
    withStatics((schema) => ({
      decodeUnknownOption: S.decodeUnknownOption(schema)
    }))
  )
export type ZoneName = typeof ZoneName.Type
export declare namespace ZoneName {
  /**
   * The time-zone name written as text.
   *
   * @see {@link ZoneName} for the schema that checks a named time zone
   * @category models
   */
  export type Encoded = string
}

class ResolvedDefaults extends S.Opaque<ResolvedDefaults, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: Shipped.pipe(
      S.annotateKey({ description: "The resolved language" }),
      S.withConstructorDefault(Effect.succeed(Shipped.Enum.en))
    ),
    zone: S.TimeZoneNamed.pipe(
      S.annotateKey({ description: "The resolved time zone" }),
      S.withConstructorDefault(Effect.succeed(DateTime.zoneMakeNamedUnsafe("UTC")))
    )
  }).pipe(
    $I.annotate("ResolvedDefaults", {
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

type ReaderRequestSettings = {
  readonly stored: O.Option<ReaderSettings>
  readonly acceptLanguage: string | null | undefined
  readonly browserZone: string | undefined
}

/**
 * The stored settings used to resolve a reader
 *
 * **Details**
 *
 * If the saved language is null, {@link ReaderSettings.preferences} tries the organization's default language
 * and then the request's `Accept-Language` header. If the saved time zone is null, it tries the browser's zone.
 *
 * @see {@link ReaderSettings.Encoded} for the nullable language and time-zone fields
 * @category models
 */
export class ReaderSettings extends S.Opaque<ReaderSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    language: Shipped.pipe(S.annotateKey({ description: "The person's saved language" }), S.OptionFromNullOr),
    defaultLanguage: Shipped.pipe(
      S.annotateKey({ description: "The organization's default language" }),
      S.OptionFromNullOr
    ),
    timeZone: ZoneName.pipe(S.annotateKey({ description: "The person's saved time zone" }), S.OptionFromNullOr)
  }).pipe($I.annotate("ReaderSettings", { description: "The stored settings used to resolve a reader" }))
) {
  /** Builds a reader from the settings resolved by {@link ReaderSettings.preferences}. */
  static resolve(input: ReaderRequestSettings): Reader {
    return Reader.make(ReaderSettings.preferences(input))
  }

  /** Selects the {@link Shipped} language and time zone that {@link ReaderSettings.resolve} uses to build a reader. */
  static preferences(input: ReaderRequestSettings): ResolvedDefaults {
    const language = O.flatMap(input.stored, (settings) => O.orElse(settings.language, () => settings.defaultLanguage))
    const zone = O.flatMap(input.stored, (settings) => settings.timeZone).pipe(
      O.orElse(() => ZoneName.decodeUnknownOption(input.browserZone))
    )
    const tag = O.orElse(language, () => negotiated(input.acceptLanguage))
    return ResolvedDefaults.make({ ...R.getSomes({ tag }), ...R.getSomes({ zone }) })
  }

  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace ReaderSettings {
  /**
   * The selected language, default language and time zone. An unset setting is null.
   *
   * @see {@link ReaderSettings} for the schema that reads the stored preferences
   * @category models
   */
  export interface Encoded {
    readonly language: Shipped.Encoded | null
    readonly defaultLanguage: Shipped.Encoded | null
    readonly timeZone: string | null
  }
}

const normalizedRange = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** A language range and its preference weight. An omitted weight denotes the highest preference. */
class LanguageRange extends S.Opaque<LanguageRange, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: normalizedRange.pipe(S.annotateKey({ description: "A requested language range" })),
    weight: S.FiniteFromString.pipe(
      S.annotateKey({ description: "The range preference weight" }),
      S.withDecodingDefaultKey(Effect.succeed("1"))
    )
  }).pipe($I.annotate("LanguageRange", { description: "A normalized Accept-Language range and its preference weight" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
declare namespace LanguageRange {
  export interface Encoded {
    readonly tag: string
    readonly weight?: string
  }
}

const rangePattern =
  /^[ \t]*([a-z]{1,8}(?:-[a-z0-9]{1,8})*|\*)(?:[ \t]*;[ \t]*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?[ \t]*$/i

/** Bound the ASCII header before splitting or decoding any ranges. */
const withinLanguageBudget = S.is(S.String.check(S.isMaxLength(1024)))
const mexicanRange = normalizedRange.decodeOption(readerTags.mexicanSpanish)
const specificityFor =
  (shipped: Shipped) =>
  (tag: string): number => {
    const target = O.exists(mexicanRange, (range) => tag === range || Str.startsWith(tag, `${range}-`))
      ? readerTags.mexicanSpanish
      : Str.split(tag, "-")[0]
    if (target === shipped) return 2
    if (shipped === readerTags.mexicanSpanish && tag === readerTags.spanish) return 1
    return tag === "*" ? 0 : -1
  }

const negotiated = (header: string | null | undefined): O.Option<Shipped> => {
  if (!withinLanguageBudget(header)) return O.none()
  const parts = Str.split(header, ",")
  if (parts.length > 32) return O.none()
  const ranges = O.all(
    Iterable.map(parts, (part) =>
      O.flatMap(Str.match(part, rangePattern), (match) =>
        LanguageRange.decodeUnknownOption({
          tag: match[1],
          ...R.getSomes({ weight: O.fromUndefinedOr(match[2]) })
        })
      )
    )
  )
  if (O.isNone(ranges)) return O.none()
  return A.reduce(Shipped.literals, { language: O.none<Shipped>(), weight: 0, index: Infinity }, (best, shipped) => {
    const preference = A.reduce(ranges.value, { specificity: -1, weight: 0, index: 0 }, (current, range, index) => {
      const specificity = specificityFor(shipped)(range.tag)
      return specificity > current.specificity ||
        (specificity >= 0 && specificity === current.specificity && range.weight > current.weight)
        ? { specificity, weight: range.weight, index }
        : current
    })
    return preference.weight > 0 &&
      (preference.weight > best.weight || (preference.weight === best.weight && preference.index < best.index))
      ? { language: O.some(shipped), weight: preference.weight, index: preference.index }
      : best
  }).language
}
