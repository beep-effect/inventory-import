/**
 * The sentence every error of the contract carries, described once. Public because each rejection's signature names
 * it; annotation only, so it stays a plain string on the wire and a stored or sent sentence decodes as it did.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * What happened and what to do, in words for the person. A screen can show it as it is
 *
 * **Details**
 *
 * The sentence every error of the contract carries. Written for the person, so a screen can show it as it is; it
 * never repeats what the request sent.
 *
 * @see {@link ReasonForPerson.Encoded} for the reason for person supplied as a string
 * @category models
 */
export const ReasonForPerson = S.String.pipe(
  $I.annotate("ReasonForPerson", {
    description: "What happened and what to do, in words for the person. A screen can show it as it is"
  })
)
export type ReasonForPerson = typeof ReasonForPerson.Type
export declare namespace ReasonForPerson {
  /**
   * `ReasonForPerson` on the wire.
   *
   * @see {@link ReasonForPerson} for the schema that checks the reason for person supplied as a string
   * @category models
   */
  export type Encoded = string
}
