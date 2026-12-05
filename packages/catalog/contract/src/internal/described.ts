/**
 * The description of a member name saved with a catalog record.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * The name of the member who did something, copied when they did it so the line still reads right after they are
 * renamed or removed. For the screen only: people are told apart by id, and no rule compares this.
 *
 * @example personName("Who confirmed the import")
 */
export const personName = (what: string) =>
  S.String.annotateKey({
    description: `${what}: the member's name as it was then, for the screen. Not an id`,
    examples: ["Marcus Oyelaran"]
  })
