/**
 * The request header carrying the browser's time zone to the reader middleware.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"

import { readerTags } from "./LocaleTag.schema.ts"

/**
 * A named zone from the browser, used when the account has no saved zone.
 *
 * @category constants
 */
export const timeZoneHeader = "x-reader-time-zone"

/**
 * The explicit pseudo-locale preview. Only a development server reads this header.
 *
 * @category constants
 */
export const previewHeader = "x-reader-preview"

/** Resolve the IANA name of a zone. Intl rejects an unrecognised spelling.
 *
 * @category converting
 */
export const canonicalTimeZone = (timeZone: string): string =>
  new Intl.DateTimeFormat(readerTags.english, { timeZone }).resolvedOptions().timeZone

/** The time zone currently selected on the device.
 *
 * @category getters
 */
export const browserTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone

/** The browser's current time zone, read for each request so a travelling reader follows their device.
 *
 * @category constructors
 */
export const browserZoneHeaders = (preview: boolean): R.ReadonlyRecord<string, string> => ({
  [timeZoneHeader]: browserTimeZone(),
  ...(preview ? R.singleton(previewHeader, readerTags.preview) : {})
})
