/**
 * How a receipt says what was kept of a source that could not be read whole, in the words that a later reader looks for.
 *
 * @packageDocumentation
 */

import * as Str from "effect/String"

const ending = " still kept"

/**
 * The end of a receipt's reason: how many segments of the source were kept.
 *
 * @category formatting
 */
export const stillKept = (segments: number): string =>
  `; ${segments} segment${segments === 1 ? " was" : "s were"}${ending}`

/**
 * Whether a receipt's reason says that some segment of its source was kept.
 *
 * **Details**
 *
 * A reason without such an end speaks of a source whose files could not even be listed, so none was.
 *
 * @category predicates
 */
export const saysSomeKept = (reason: string): boolean =>
  Str.endsWith(ending)(reason) && !Str.endsWith(stillKept(0))(reason)
