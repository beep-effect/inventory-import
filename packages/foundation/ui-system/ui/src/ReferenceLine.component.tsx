/**
 * Shows the reference of a failure on our side.
 * Keep it a line of its own under the sentence, the whole id, so one paste finds it in the logs or in Activity.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Code } from "./Code.component.tsx"

/**
 * What `ReferenceLine` takes: the failure's reference, when it has one.
 *
 * @category models
 */
export type ReferenceLineProps = { readonly reference: O.Option<string> }

/**
 * The line a failure's reference is shown on, under its sentence: "Reference" and the whole id in the mono face
 * (Benjamin, 2026-11-29, "the reference on its own line"). Nothing for a failure that has none, so a screen puts it
 * after every failure's sentence without asking which kind it is.
 *
 * @category constructors
 */
export function ReferenceLine(props: ReferenceLineProps) {
  return O.match(props.reference, {
    onNone: () => null,
    onSome: (reference) => (
      <span className="block">
        Reference <Code>{reference}</Code>
      </span>
    )
  })
}
