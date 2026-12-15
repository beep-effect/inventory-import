/**
 * The behaviour hints the NLP tools give an agent: whether a call reads only, destroys, repeats safely or reaches
 * the outside world.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Tool from "effect/ai/Tool"

const hints = ({
  destructive,
  idempotent,
  readonly
}: {
  readonly destructive: boolean
  readonly idempotent: boolean
  readonly readonly: boolean
}) =>
  Context.make(Tool.Readonly, readonly).pipe(
    Context.add(Tool.Destructive, destructive),
    Context.add(Tool.Idempotent, idempotent),
    Context.add(Tool.OpenWorld, false)
  )

/**
 * The hints of a tool that only reads its input: read-only, never destructive, the same answer on every call.
 *
 * @category constants
 */
export const readOnlyToolHints = hints({ destructive: false, idempotent: true, readonly: true })

/**
 * The hints of a tool that adds to a stored corpus: not read-only, not destructive, and not safe to repeat.
 *
 * @category constants
 */
export const corpusWriteToolHints = hints({ destructive: false, idempotent: false, readonly: false })
