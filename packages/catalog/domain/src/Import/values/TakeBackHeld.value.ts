/**
 * Where the catalog's model holds an import's take-back, as its view of the import reads it. The one thing not to
 * break: a take-back is finished in D1 only once the model's walk of its items is recorded, and nothing acts on an
 * import whose take-back the model is still walking.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where the catalog's model holds an import's take-back
 *
 * **Details**
 *
 * `NoRecord`: the model has no record of the import, so it took no take-back of it. `NotHeld`: its view shows the
 * import in any other state, which a take-back it took just now may not have reached yet. `Walking`: it holds the
 * import taken back and its walk of the items is not recorded yet. `Walked`: it holds the import taken back with the
 * walk recorded, which is what a take-back cut off between the model's write and D1's leaves once the model is done
 * with it. A model that could not be read is none of them.
 *
 * @see {@link TakeBackHeld.Encoded} for the input alternatives including `"NotHeld"` and `"Walking"`
 * @category models
 */
export const TakeBackHeld = LiteralKit(["NoRecord", "NotHeld", "Walking", "Walked"]).pipe(
  $I.annotate("TakeBackHeld", { description: "Where the catalog's model holds an import's take-back" })
)
export type TakeBackHeld = typeof TakeBackHeld.Type
export declare namespace TakeBackHeld {
  /**
   * The `TakeBackHeld` shape as it is encoded.
   *
   * @see {@link TakeBackHeld} for the schema that distinguishes the cases including `"NotHeld"` and `"Walking"`
   * @category models
   */
  export type Encoded = "NoRecord" | "NotHeld" | "Walking" | "Walked"
}
