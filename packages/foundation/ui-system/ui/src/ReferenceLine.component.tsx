/**
 * Shows the reference of a failure on our side.
 * Keep it a line of its own under the sentence, the whole id, so one paste finds it in the logs or in Activity.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Code } from "./Code.component.tsx"
import { screenParts } from "./ScreenParts.data.ts"

/**
 * What `ReferenceLine` takes: the failure's reference, when it has one.
 *
 * @category models
 */
export type ReferenceLineProps = { readonly reference: O.Option<string> }

/**
 * Shows the complete trace ID in monospace on a separate line below the failure message. An absent reference
 * produces no line.
 *
 * **Details**
 *
 * decision: 2026-11-29-reference-on-its-own-line
 *
 * @category constructors
 */
export function ReferenceLine(props: ReferenceLineProps) {
  return O.match(props.reference, {
    onNone: () => null,
    onSome: (reference) => (
      <span className={screenParts.ReferenceLine.className}>
        Reference <Code>{reference}</Code>
      </span>
    )
  })
}
