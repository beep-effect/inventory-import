/**
 * What one import's confirms replaced that no take-back has put back, read a page at a time by the saga that walks a
 * take-back's items (`TakeBackItems`). The one thing not to break: it names the copy whose record goes back and does
 * not hold that record, which can be long, so a page of them stays small.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ReplacedCopy } from "./ReplacedCopy.value.ts"

/**
 * One replace of an import that no take-back has put back, without the record it put aside
 *
 * **Details**
 *
 * The item and the version the replace made name its copy: one confirm replaces an item once. `version` is the one the
 * item goes back to.
 *
 * @see {@link HeldReplace.Encoded} for the `item`, `confirm`, `version` and `replacedBy` fields
 * @category models
 */
export class HeldReplace extends S.Opaque<HeldReplace, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ReplacedCopy.fields.item,
    confirm: ReplacedCopy.fields.confirm,
    version: ReplacedCopy.fields.version,
    replacedBy: ReplacedCopy.fields.replacedBy
  }).pipe(
    $I.annotate("HeldReplace", {
      description: "One replace of an import that no take-back has put back, without the record it put aside"
    })
  )
) {}
export declare namespace HeldReplace {
  /**
   * The `HeldReplace` shape as it is encoded.
   *
   * @see {@link HeldReplace} for the schema that checks the `item`, `confirm`, `version` and `replacedBy` fields
   * @category models
   */
  export interface Encoded {
    readonly item: ReplacedCopy.Encoded["item"]
    readonly confirm: ReplacedCopy.Encoded["confirm"]
    readonly version: ReplacedCopy.Encoded["version"]
    readonly replacedBy: ReplacedCopy.Encoded["replacedBy"]
  }
}
