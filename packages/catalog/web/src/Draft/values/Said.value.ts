/**
 * What the person is told, in the machine's own terms.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"

import { $I } from "../../internal/identity.ts"
import { Named } from "./Named.value.ts"

/**
 * What a draft transition tells the person
 *
 * **Details**
 *
 * What the person is told, in the machine's own terms: said only when the thing it is about was really out.
 *
 * @category models
 */
export const Said = S.TaggedUnion({
  /** A save did not get through: the rows are on the screen, not saved yet, and wait to be sent again. */
  NotSaved: {},
  /** A save was not taken because nobody is signed in: the rows wait, and are sent after sign-in. */
  SignedOut: {},
  /** The server refused a save: the rows it carried are on lines above the review, with `reason`. */
  Refused: { reason: S.String },
  /** Decisions were not applied (a column they rest on was matched again): each row shows what it now reads. */
  AcceptsTakenBack: { accepts: S.Array(StaleAccept) },
  /** Rows sent while the review is not on screen were decided otherwise since: they are on lines there. */
  DecidedSince: { rows: S.Array(S.String) },
  /**
   * Rows sent while the review is not on screen were not written, and what the server holds of each is, as far as this
   * tab can tell, an earlier decision of the person's or what a match left of one: they are on lines there, which say
   * what is saved and not who saved it.
   */
  SavedOtherwise: { rows: S.Array(S.String) },
  /**
   * The person's decisions outlived a confirm of the import (it was confirmed, and opened again, before they were
   * sent): they were not part of it and are not sent into it.
   */
  Outlived: Named.fields
}).pipe($I.annotate("Said", { description: "What a draft transition tells the person" }))
export type Said = typeof Said.Type
export declare namespace Said {
  /**
   * Narrows `Said` to records whose `_tag` is `"NotSaved"`.
   *
   * @category models
   */
  export type NotSaved = Extract<Said, { readonly _tag: "NotSaved" }>
  /**
   * The wire representation of the `NotSaved` case of `Said` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotSaved {
    /**
     * The `NotSaved` case of `Said` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotSaved"
    }
  }
  /**
   * Narrows `Said` to records whose `_tag` is `"SignedOut"`.
   *
   * @category models
   */
  export type SignedOut = Extract<Said, { readonly _tag: "SignedOut" }>
  /**
   * The wire representation of the `SignedOut` case of `Said` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SignedOut {
    /**
     * The `SignedOut` case of `Said` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SignedOut"
    }
  }
  /**
   * Narrows `Said` to records whose `_tag` is `"Refused"`. Read the decoded payload from `reason`.
   *
   * @category models
   */
  export type Refused = Extract<Said, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `Said` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `Said` in its serialized form, with `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly reason: string
    }
  }
  /**
   * Narrows `Said` to records whose `_tag` is `"AcceptsTakenBack"`. Read the decoded payload from `accepts`.
   *
   * @category models
   */
  export type AcceptsTakenBack = Extract<Said, { readonly _tag: "AcceptsTakenBack" }>
  /**
   * The wire representation of the `AcceptsTakenBack` case of `Said` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AcceptsTakenBack {
    /**
     * The `AcceptsTakenBack` case of `Said` in its serialized form, with `accepts`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AcceptsTakenBack"
      readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    }
  }
  /**
   * Narrows `Said` to records whose `_tag` is `"DecidedSince"`. Read the decoded payload from `rows`.
   *
   * @category models
   */
  export type DecidedSince = Extract<Said, { readonly _tag: "DecidedSince" }>
  /**
   * The wire representation of the `DecidedSince` case of `Said` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DecidedSince {
    /**
     * The `DecidedSince` case of `Said` in its serialized form, with `rows`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DecidedSince"
      readonly rows: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `Said` to records whose `_tag` is `"SavedOtherwise"`. Read the decoded payload from `rows`.
   *
   * @category models
   */
  export type SavedOtherwise = Extract<Said, { readonly _tag: "SavedOtherwise" }>
  /**
   * The wire representation of the `SavedOtherwise` case of `Said` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SavedOtherwise {
    /**
     * The `SavedOtherwise` case of `Said` in its serialized form, with `rows`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SavedOtherwise"
      readonly rows: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `Said` to records whose `_tag` is `"Outlived"`.
   *
   * @category models
   */
  export type Outlived = Extract<Said, { readonly _tag: "Outlived" }>
  /**
   * The wire representation of the `Outlived` case of `Said` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Outlived {
    /**
     * The `Outlived` case of `Said` in its serialized form, with `rows`, `beside`, `theirs`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Outlived"
      readonly rows: Named.Encoded["rows"]
      readonly beside: Named.Encoded["beside"]
      readonly theirs: Named.Encoded["theirs"]
    }
  }
  /**
   * The encoded form accepted by the `Said` schema.
   *
   * @category models
   */
  export type Encoded =
    | NotSaved.Encoded
    | SignedOut.Encoded
    | Refused.Encoded
    | AcceptsTakenBack.Encoded
    | DecidedSince.Encoded
    | SavedOtherwise.Encoded
    | Outlived.Encoded
}
