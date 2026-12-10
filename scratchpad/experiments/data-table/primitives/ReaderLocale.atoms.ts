/**
 * The person's language, read from the app's reader: text sorts and matches in it, and a picked day reads in its words
 * on a filter's button.
 *
 * @packageDocumentation
 */

import { readerLanguage } from "@inventory/client/Reader.atoms"

/**
 * The person's language as the table reads it. "en" on the scratch page; the preview's pseudo-language formats as
 * English.
 *
 * @category atoms
 */
export const readerLocale = readerLanguage
