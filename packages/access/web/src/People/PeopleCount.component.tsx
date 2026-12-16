/**
 * The People page's header line: the organization and how many people it has once the list is read. The one thing a
 * reader must not break: a failed read shows no count here, since the page says the failure below.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { PageHeaderLine } from "@inventory/ui/PageHeader.component"

/** The line under the title once the list is read: the organization and how many people it has. */
const headerLine = (input: {
  readonly who: O.Option<{ readonly organizationName: string }>
  readonly data: O.Option<ReadonlyArray<unknown>>
}) =>
  O.all({ actor: input.who, data: input.data }).pipe(
    O.map(({ actor, data }) => `${actor.organizationName} · ${data.length} ${data.length === 1 ? "person" : "people"}`)
  )

/**
 * What the header's line is read from: the signed-in member, the list once read, and its read's failure.
 *
 * @category models
 */
export interface PeopleCountProps {
  readonly who: O.Option<{ readonly organizationName: string }>
  readonly data: O.Option<ReadonlyArray<unknown>>
  readonly error: O.Option<unknown>
}

/**
 * The organization and how many people it has; still loading unless the read failed, which the page says below.
 *
 * @category constructors
 */
export function PeopleCount({ who, data, error }: PeopleCountProps) {
  return O.match(headerLine({ who, data }), {
    onSome: (line) => <PageHeaderLine>{line}</PageHeaderLine>,
    onNone: () => O.match(error, { onSome: () => null, onNone: () => <PageHeaderLine loading /> })
  })
}
