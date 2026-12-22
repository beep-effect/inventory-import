/**
 * Show the signed cutoff consistently during preparation and in the private file workspace.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"

/**
 * The earlier of the two access limits.
 *
 * @category models
 */
export interface DeadlineProps {
  readonly at: DateTime.Utc
}

/**
 * The exact UTC deadline stays unambiguous if the device changes time zones.
 *
 * @category constructors
 */
export function Deadline({ at }: DeadlineProps) {
  return (
    <time dateTime={DateTime.formatIso(at)}>
      {DateTime.formatUtc(at, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short"
      })}
    </time>
  )
}
