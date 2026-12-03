/**
 * Two kinds of field the contract has many of, each described once: a moment and the name of who did something. The
 * sentence an error carries is public, in `values/ReasonForPerson.value.ts`, since the rejections' signatures name it.
 * Annotation only: both are plain strings on the wire and nothing is checked beyond that, so a stored value written
 * before a rule existed still decodes.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * A moment the server recorded, as text. The server writes every one with `DateTime.formatIso`, so the document
 * says `date-time`; the format is stated, not enforced. The words describe the field, so they sit on its key; the
 * format describes the text itself, so it stays on the value.
 *
 * @example instant("When the import created the item")
 */
export const instant = (what: string) =>
  S.String.annotate({ format: "date-time" }).annotateKey({
    description: `${what}, as an ISO 8601 instant in UTC`,
    examples: ["2026-03-02T09:30:00.000Z"]
  })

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
