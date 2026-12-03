/**
 * The request header carrying the browser's time zone to the reader middleware.
 *
 * @packageDocumentation
 */

/** A named zone from the browser, used when the account has no saved zone. */
export const timeZoneHeader = "x-reader-time-zone"

/** The explicit pseudo-locale preview. Only a development server reads this header. */
export const previewHeader = "x-reader-preview"

/** The browser's current time zone, read for each request so a travelling reader follows their device. */
export const browserZoneHeaders = (preview: boolean): Readonly<Record<string, string>> => ({
  [timeZoneHeader]: Intl.DateTimeFormat().resolvedOptions().timeZone,
  ...(preview ? { [previewHeader]: "en-XA" } : {})
})
