/**
 * Local change: `Option`, for the `try` statement upstream has here.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

/**
 * Display a date using the requested locale formatting options, returning empty text for a missing date.
 *
 * @category formatting
 */
export const formatDate: {
  /**
   * Data-last. Leaving a missing date blank.
   *
   * **Example** (Leaving a missing date blank)
   *
   * ```ts
   * import { formatDate } from "@inventory/ui/components/data-table/format"
   *
   * formatDate({ month: "short" })(undefined) // => ""
   * ```
   */
  (opts: Intl.DateTimeFormatOptions): (date: Date | undefined) => string
  /**
   * Data-first. Showing a date at the specified time zone.
   *
   * **Example** (Showing a date at the specified time zone)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { formatDate } from "@inventory/ui/components/data-table/format"
   *
   * const date = DateTime.toDateUtc(DateTime.makeUnsafe("2024-05-12T00:00:00Z"))
   * formatDate(date, { timeZone: "UTC" }) // => "May 12, 2024"
   * ```
   */
  (date: Date | undefined, opts: Intl.DateTimeFormatOptions): string
} = dual(2, (date: Date | undefined, opts: Intl.DateTimeFormatOptions): string => {
  if (date === undefined) return ""

  // Local change: `Option.liftThrowable` where upstream has a `try` statement (none in this repository); a date that
  // cannot be written (an invalid one) is "".
  return O.getOrElse(
    O.liftThrowable(() =>
      new Intl.DateTimeFormat("en-US", {
        month: opts.month ?? "long",
        day: opts.day ?? "numeric",
        year: opts.year ?? "numeric",
        ...opts
      }).format(date)
    )(),
    () => ""
  )
})
