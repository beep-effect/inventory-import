/**
 * The item workflows journal these steps and results. The history writer reads the same values in plan order.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { ItemWriteSkip } from "../Import/values/ItemWriteTotals.value.ts"
import { ItemKept } from "../Import/values/TakeBackWalk.value.ts"
import { Fields, SkuKey, Version } from "../Item/ItemText.schema.ts"
import { ItemInstance } from "../Item/values/ItemInstance.value.ts"
import { RowKey } from "../values/RowKey.id.ts"
import { $I } from "./identity.ts"

/**
 * The result of one planned item write
 *
 * @see {@link WriteOutcome.Encoded} for the journal representation
 * @category models
 */
export const WriteOutcome = S.TaggedUnion({
  Created: {},
  Updated: {},
  Skipped: { detail: ItemWriteSkip }
}).pipe($I.annotate("WriteOutcome", { description: "The result of one planned item write" }))
export type WriteOutcome = typeof WriteOutcome.Type
export declare namespace WriteOutcome {
  /** The Created case of {@link WriteOutcome}.
   *
   * @category models
   */
  export type Created = Extract<WriteOutcome, { readonly _tag: "Created" }>
  /** The journal format for Created.
   *
   * @category models
   */
  export namespace Created {
    /** The Created record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Created"
    }
  }
  /** The Updated case of {@link WriteOutcome}.
   *
   * @category models
   */
  export type Updated = Extract<WriteOutcome, { readonly _tag: "Updated" }>
  /** The journal format for Updated.
   *
   * @category models
   */
  export namespace Updated {
    /** The Updated record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Updated"
    }
  }
  /** The Skipped case of {@link WriteOutcome}.
   *
   * @category models
   */
  export type Skipped = Extract<WriteOutcome, { readonly _tag: "Skipped" }>
  /** The journal format for Skipped.
   *
   * @category models
   */
  export namespace Skipped {
    /** The Skipped record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Skipped"
      readonly detail: ItemWriteSkip.Encoded
    }
  }
  /** The journal record for WriteOutcome.
   *
   * @see {@link WriteOutcome} for how the tag identifies a create, update or skipped row and its reason
   * @category models
   */
  export type Encoded = Created.Encoded | Updated.Encoded | Skipped.Encoded
}

// Whether the walk names the step's row once undone: a confirm after the one that wrote it may have given it another
// outcome. Left out of a step that is not named, as of one recorded before steps said it.
const named = S.Boolean.pipe(
  S.annotateKey({ description: "True when a later confirm may have given the row another outcome" }),
  emptyWhenLeftOut({ empty: false, isEmpty: (named) => !named })
)

const removal = { item: ItemInstance, sku: SkuKey, after: Version, row: RowKey, named }
const restoration = {
  item: ItemInstance,
  sku: SkuKey,
  after: Version,
  // A run's list once held every record it put back, and outgrew the one value its store takes. A list saved then
  // still has them.
  fields: Fields.pipe(
    S.annotateKey({ description: "The record to put back; left out when the walk reads it from the replace's copy" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  ),
  version: Version,
  row: RowKey,
  named
}

/**
 * The version to remove or restore for one row during a take-back
 *
 * @see {@link TakeBackStep.Encoded} for the journal representation
 * @category models
 */
export const TakeBackStep = S.TaggedUnion({ Remove: removal, Restore: restoration }).pipe(
  $I.annotate("TakeBackStep", { description: "The version to remove or restore for one row during a take-back" })
)
export type TakeBackStep = typeof TakeBackStep.Type
export declare namespace TakeBackStep {
  /** The Remove case of {@link TakeBackStep}.
   *
   * @category models
   */
  export type Remove = Extract<TakeBackStep, { readonly _tag: "Remove" }>
  /** The journal format for Remove.
   *
   * @category models
   */
  export namespace Remove {
    /** The Remove record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Remove"
      readonly item: ItemInstance.Encoded
      readonly sku: SkuKey.Encoded
      readonly after: Version.Encoded
      readonly row: RowKey.Encoded
      readonly named?: boolean
    }
  }
  /** The Restore case of {@link TakeBackStep}.
   *
   * @category models
   */
  export type Restore = Extract<TakeBackStep, { readonly _tag: "Restore" }>
  /** The journal format for Restore.
   *
   * @category models
   */
  export namespace Restore {
    /** The Restore record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Restore"
      readonly item: ItemInstance.Encoded
      readonly sku: SkuKey.Encoded
      readonly after: Version.Encoded
      readonly fields?: Fields.Encoded
      readonly version: Version.Encoded
      readonly row: RowKey.Encoded
      readonly named?: boolean
    }
  }
  /** The journal record for TakeBackStep.
   *
   * @see {@link TakeBackStep} for how the tag selects the item version to remove or the version to restore
   * @category models
   */
  export type Encoded = Remove.Encoded | Restore.Encoded
}

/**
 * One line of a take-back's saved list: a step, or the place the next part reads on from
 *
 * **Details**
 *
 * The list is saved in parts, because the store of a run takes 8 MiB in one value. A part ends with the place of the
 * last record it read: `ReadReplaced` names a replace, and the next part reads the replaces written before it, then the
 * items created; `ReadCreated` names a created item, and the next part reads those after it. A part with no place is
 * the last, and so is a whole list saved before there were parts.
 *
 * @see {@link TakeBackLine.Encoded} for the journal representation
 * @category models
 */
export const TakeBackLine = S.TaggedUnion({
  Remove: removal,
  Restore: restoration,
  ReadReplaced: { item: ItemInstance, replacedBy: Version },
  ReadCreated: { item: ItemInstance }
}).pipe(
  $I.annotate("TakeBackLine", {
    description: "One line of a take-back's saved list: a step, or the place the next part reads on from"
  })
)
export type TakeBackLine = typeof TakeBackLine.Type
export declare namespace TakeBackLine {
  /** The place after a page of replaces.
   *
   * @category models
   */
  export type ReadReplaced = Extract<TakeBackLine, { readonly _tag: "ReadReplaced" }>
  /** The journal format for ReadReplaced.
   *
   * @category models
   */
  export namespace ReadReplaced {
    /** The ReadReplaced record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReadReplaced"
      readonly item: ItemInstance.Encoded
      readonly replacedBy: Version.Encoded
    }
  }
  /** The place after a page of created items.
   *
   * @category models
   */
  export type ReadCreated = Extract<TakeBackLine, { readonly _tag: "ReadCreated" }>
  /** The journal format for ReadCreated.
   *
   * @category models
   */
  export namespace ReadCreated {
    /** The ReadCreated record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReadCreated"
      readonly item: ItemInstance.Encoded
    }
  }
  /** The journal record for TakeBackLine.
   *
   * @see {@link TakeBackLine} for how the tag tells a step from the place the next part reads on from
   * @category models
   */
  export type Encoded = TakeBackStep.Encoded | ReadReplaced.Encoded | ReadCreated.Encoded
}

/**
 * The result of one take-back step
 *
 * @see {@link Walked.Encoded} for the journal representation
 * @category models
 */
export const Walked = S.TaggedUnion({
  Removed: {},
  Restored: {},
  Kept: { detail: ItemKept }
}).pipe($I.annotate("Walked", { description: "The result of one take-back step" }))
export type Walked = typeof Walked.Type
export declare namespace Walked {
  /** The Removed case of {@link Walked}.
   *
   * @category models
   */
  export type Removed = Extract<Walked, { readonly _tag: "Removed" }>
  /** The journal format for Removed.
   *
   * @category models
   */
  export namespace Removed {
    /** The Removed record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Removed"
    }
  }
  /** The Restored case of {@link Walked}.
   *
   * @category models
   */
  export type Restored = Extract<Walked, { readonly _tag: "Restored" }>
  /** The journal format for Restored.
   *
   * @category models
   */
  export namespace Restored {
    /** The Restored record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Restored"
    }
  }
  /** The Kept case of {@link Walked}.
   *
   * @category models
   */
  export type Kept = Extract<Walked, { readonly _tag: "Kept" }>
  /** The journal format for Kept.
   *
   * @category models
   */
  export namespace Kept {
    /** The Kept record as stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Kept"
      readonly detail: ItemKept.Encoded
    }
  }
  /** The journal record for Walked.
   *
   * @see {@link Walked} for how the tag identifies a removal, restoration or kept row and its reason
   * @category models
   */
  export type Encoded = Removed.Encoded | Restored.Encoded | Kept.Encoded
}
