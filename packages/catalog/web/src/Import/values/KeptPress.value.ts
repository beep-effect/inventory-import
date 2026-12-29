/**
 * A press on Import as the tab that made it keeps it, until it is known what became of it. The one thing not to
 * break: the time is kept beside the id, so that a page loaded long after never says the press was made just before.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import { $I } from "../../internal/identity.ts"

/**
 * A press on Import whose answer the tab has not had, and when it was made
 *
 * @see {@link KeptPress.Encoded} for the `commandId` and `at` fields
 * @category models
 */
export class KeptPress extends S.Opaque<KeptPress, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: ConfirmId.annotateKey({ description: "The press's own id, which the server is asked about" }),
    at: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When Import was pressed" }))
  }).pipe(
    $I.annotate("KeptPress", {
      description: "A press on Import whose answer the tab has not had, and when it was made"
    })
  )
) {
  static readonly FromJson = this.pipe(
    S.fromJsonString,
    withStatics((schema) => ({ decodeOption: S.decodeOption(schema), encodeOption: S.encodeOption(schema) }))
  )
}
export declare namespace KeptPress {
  /**
   * The encoded form accepted by the `KeptPress` schema, with `at` in milliseconds.
   *
   * @see {@link KeptPress} for the schema that checks the `commandId` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly commandId: ConfirmId.Encoded
    readonly at: number
  }
}
