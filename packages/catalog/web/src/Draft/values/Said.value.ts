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
  export type NotSaved = Extract<Said, { readonly _tag: "NotSaved" }>
  export namespace NotSaved {
    export interface Encoded {
      readonly _tag: "NotSaved"
    }
  }
  export type SignedOut = Extract<Said, { readonly _tag: "SignedOut" }>
  export namespace SignedOut {
    export interface Encoded {
      readonly _tag: "SignedOut"
    }
  }
  export type Refused = Extract<Said, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
      readonly reason: string
    }
  }
  export type AcceptsTakenBack = Extract<Said, { readonly _tag: "AcceptsTakenBack" }>
  export namespace AcceptsTakenBack {
    export interface Encoded {
      readonly _tag: "AcceptsTakenBack"
      readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    }
  }
  export type DecidedSince = Extract<Said, { readonly _tag: "DecidedSince" }>
  export namespace DecidedSince {
    export interface Encoded {
      readonly _tag: "DecidedSince"
      readonly rows: ReadonlyArray<string>
    }
  }
  export type SavedOtherwise = Extract<Said, { readonly _tag: "SavedOtherwise" }>
  export namespace SavedOtherwise {
    export interface Encoded {
      readonly _tag: "SavedOtherwise"
      readonly rows: ReadonlyArray<string>
    }
  }
  export type Outlived = Extract<Said, { readonly _tag: "Outlived" }>
  export namespace Outlived {
    export interface Encoded {
      readonly _tag: "Outlived"
      readonly rows: Named.Encoded["rows"]
      readonly beside: Named.Encoded["beside"]
      readonly theirs: Named.Encoded["theirs"]
    }
  }
  export type Encoded =
    | NotSaved.Encoded
    | SignedOut.Encoded
    | Refused.Encoded
    | AcceptsTakenBack.Encoded
    | DecidedSince.Encoded
    | SavedOtherwise.Encoded
    | Outlived.Encoded
}
