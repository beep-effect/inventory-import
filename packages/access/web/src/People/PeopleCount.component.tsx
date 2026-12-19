/**
 * The People page's header line: the organization and how many people it has once the list is read. The one thing a
 * reader must not break: a failed read shows no count here, since the page says the failure below.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { PageHeaderLine } from "@inventory/ui/PageHeader.component"

/**
 * What the header's line is drawn from: the line once the list is read, and the read's failure.
 *
 * @category models
 */
export interface PeopleCountProps {
  readonly line: O.Option<string>
  readonly error: O.Option<unknown>
}

/**
 * A {@link PageHeaderLine} showing the organization and how many people it has; still loading unless the read
 * failed, which the page says below.
 *
 * @category constructors
 */
export function PeopleCount({ line, error }: PeopleCountProps) {
  return O.match(line, {
    onSome: (said) => <PageHeaderLine>{said}</PageHeaderLine>,
    onNone: () => O.match(error, { onSome: () => null, onNone: () => <PageHeaderLine loading /> })
  })
}
