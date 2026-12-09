/**
 * When a line of the Activity page's lists happened, in their short form.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import type * as DateTime from "effect/DateTime"

import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { whenShort } from "@inventory/ui/Dates.rules"

/**
 * What the date takes: the instant to show.
 *
 * @category models
 */
export type ActivityDateProps = { readonly at: DateTime.Utc }

/**
 * The instant in the short form of the Activity page's lists, read against the API's clock: the wall clock on the
 * page, a test's own clock in a test that gives one.
 *
 * @category constructors
 */
export function ActivityDate({ at }: ActivityDateProps) {
  const registry = useAtomValue(registryOf)
  return whenShort(at, apiNow(registry))
}
