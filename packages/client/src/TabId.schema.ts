/**
 * A tab's id as the tab makes it, a v4 UUID, and as it is read back from the tab's storage: anything else kept there
 * (empty, cut short, written by hand) is no id, and the tab takes a new one instead of naming its lock after it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * A tab's id, a v4 UUID, the suffix of the browser locks another tab checks
 *
 * **Details**
 *
 * A tab's id: the v4 UUID `SecureRandom.uuidV4Unsafe` makes.
 *
 * @see {@link TabId.Encoded} for the tab id supplied as a string
 * @category models
 */
export const TabId = S.String.check(S.isUUID(4)).pipe(
  $I.annotate("TabId", {
    description: "A tab's id, a v4 UUID, the suffix of the browser locks another tab checks"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type TabId = typeof TabId.Type
export declare namespace TabId {
  /**
   * `TabId` as it is stored.
   *
   * @see {@link TabId} for the schema that checks the tab id supplied as a string
   * @category models
   */
  export type Encoded = string
}
