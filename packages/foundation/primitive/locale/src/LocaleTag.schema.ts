/**
 * The languages the app can be read in, as exact BCP 47 tags, and the Intl locale each one formats with.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A language the app can be read in: English, Spanish, Spanish as written in Mexico, or the pseudo-locale made from the
 * English
 *
 * **Details**
 *
 * Each tag is an exact BCP 47 string. Nothing here folds case or negotiates between tags.
 *
 * @category models
 */
// literal-case: BCP 47 language tags
export const LocaleTag = LiteralKit(["en", "es", "es-MX", "en-XA"]).pipe(
  $I.annotate("LocaleTag", {
    description:
      "A language the app can be read in: English, Spanish, Spanish as written in Mexico, or the pseudo-locale made from the English"
  })
)
export type LocaleTag = typeof LocaleTag.Type
export declare namespace LocaleTag {
  /**
   * A reader's supported language tag, including the development preview tag.
   *
   * @category models
   */
  export type Encoded = "en" | "es" | "es-MX" | "en-XA"
}

/**
 * A language a person can choose to read the app in: every language but the pseudo-locale, which only the development
 * switch offers
 *
 * @category models
 */
export const Shipped = LocaleTag.pick(["en", "es", "es-MX"]).pipe(
  $I.annotate("Shipped", {
    description:
      "A language a person can choose to read the app in: every language but the pseudo-locale, which only the development switch offers"
  })
)
export type Shipped = typeof Shipped.Type
export declare namespace Shipped {
  /**
   * The reader language tags available outside the development preview.
   *
   * @category models
   */
  export type Encoded = "en" | "es" | "es-MX"
}

/**
 * A language whose words are translated from the English and kept in a catalog of its own
 *
 * @category models
 */
export const Translated = LocaleTag.pick(["es", "es-MX"]).pipe(
  $I.annotate("Translated", {
    description: "A language whose words are translated from the English and kept in a catalog of its own"
  })
)
export type Translated = typeof Translated.Type
export declare namespace Translated {
  /**
   * The language tags that have translations from English.
   *
   * @category models
   */
  export type Encoded = "es" | "es-MX"
}

/**
 * The Intl locale a tag formats with.
 *
 * **Details**
 *
 * The pseudo-locale formats numbers, dates and lists as English: only its words are changed.
 *
 * @category converting
 */
export const intlLocaleOf = (tag: LocaleTag): string =>
  LocaleTag.match(tag, { en: () => "en", es: () => "es", "es-MX": () => "es-MX", "en-XA": () => "en" })

/**
 * Language tags used in requests, settings, and the development preview.
 *
 * @category constants
 */
export const readerTags = {
  english: LocaleTag.Enum.en,
  spanish: LocaleTag.Enum.es,
  mexicanSpanish: LocaleTag.Enum["es-MX"],
  preview: LocaleTag.Enum["en-XA"]
} as const
