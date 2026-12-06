/**
 * The person's language as an Intl locale, read from the app's reader: text sorts and matches in it, and a picked day
 * reads in its words on a filter's button.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { intlLocaleOf } from "@beep/locale/LocaleTag"

import { readerLanguage } from "@inventory/client/Reader.atoms"

/**
 * The person's language as an Intl locale. "en" on the scratch page.
 *
 * @category atoms
 */
export const readerLocale = Atom.map(readerLanguage, intlLocaleOf)
