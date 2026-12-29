/**
 * The rejection of a read that met a stored item it cannot decode.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/**
 * A stored item could not be read, so its organization cannot be copied or checked
 *
 * **Details**
 *
 * Trying again does not help, unlike with storage that cannot be reached. It names no item: only the relay meets it,
 * and what it reports ends in a log.
 *
 * @category errors
 */
export class UnreadableItem extends Domain.Rejection(
  "UnreadableItem",
  {},
  $I.named("UnreadableItem", {
    description: "A stored item could not be read, so its organization cannot be copied or checked",
    httpApiStatus: 500
  })
) {
  static readonly is = S.is(this)
}
