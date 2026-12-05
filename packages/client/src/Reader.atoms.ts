/**
 * The browser reader's language, saved time zone and formatters, shared across the screens under one atom registry.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import * as Formatters from "@beep/locale/Formatters"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import { Shipped } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { browserTimeZone } from "@beep/locale/ReaderRequest"
import { wordsFor } from "@beep/locale/Words"

declare global {
  interface Window {
    readonly initialReaderLanguage?: string
  }
}

const initialTag = globalThis.window?.initialReaderLanguage

/**
 * The language currently used to render the reader’s screen.
 *
 * @category constants
 */
export const readerLanguage = Atom.make<LocaleTag>(S.is(Shipped)(initialTag) ? initialTag : Shipped.Enum.en).pipe(
  Atom.keepAlive
)

/**
 * The reader’s saved time zone when a personal setting is available.
 *
 * @category constants
 */
export const savedReaderZone = Atom.make(O.none<DateTime.TimeZone.Named>()).pipe(Atom.keepAlive)

/**
 * Format numbers and dates using the reader’s language and time zone.
 *
 * @category constants
 */
export const readerFormatters = Atom.make((get) => {
  const tag = get(readerLanguage)
  return get(savedReaderZone).pipe(
    O.match({
      onNone: () => Reader.make({ tag, zone: DateTime.zoneMakeNamedUnsafe(browserTimeZone()) }),
      onSome: (zone) => Reader.make({ tag, zone })
    }),
    Formatters.make
  )
})

/**
 * Render catalog messages using the current reader’s settings.
 *
 * @category constants
 */
export const readerWording = Atom.map(readerFormatters, wordsFor)
