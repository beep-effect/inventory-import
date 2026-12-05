/**
 * What happened to one cell's editor.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { EditValue, Revision } from "@beep/table-schema/Edit"

import { $I } from "../internal/identity.ts"
import { DraftReading } from "./DraftReading.value.ts"
import { Leave } from "./Leave.value.ts"
import { SaveAnswer } from "./SaveAnswer.value.ts"

/**
 * What happened to one cell's editor: it opened, the box changed, the person confirmed (the draft already read) or
 * abandoned, the source answered, or the person settled a conflict by keeping their value or taking the stored one.
 *
 * @category models
 */
export const Message = S.TaggedUnion({
  Opened: {
    before: EditValue.pipe(S.annotateKey({ description: "The cell's value as the editor opens." })),
    text: S.String.pipe(S.annotateKey({ description: "That value written in the box." })),
    revision: Revision.pipe(S.annotateKey({ description: "The row's revision as the editor opens." }))
  },
  Typed: { text: S.String.pipe(S.annotateKey({ description: "What the box holds now." })) },
  Confirmed: {
    reading: DraftReading.pipe(S.annotateKey({ description: "What the draft or the pick read as." })),
    leave: Leave.pipe(S.annotateKey({ description: "How the person left." }))
  },
  Abandoned: {},
  Answered: { answer: SaveAnswer.pipe(S.annotateKey({ description: "The source's answer." })) },
  KeptMine: {},
  TookStored: {}
}).pipe($I.annotate("Message", { description: "What happened to one cell's editor." }))

/**
 * Runtime type of {@link Message}.
 *
 * @category models
 */
export type Message = typeof Message.Type

/**
 * Companion namespace for {@link Message}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace Message {
  /**
   * The editor opened.
   *
   * @category type-level
   */
  export type Opened = Extract<Message, { readonly _tag: "Opened" }>
  /**
   * Encoded forms of {@link Opened}.
   *
   * @category type-level
   */
  export namespace Opened {
    /**
     * Encoded form of {@link Opened}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Opened"
      readonly before: EditValue.Encoded
      readonly text: string
      readonly revision: Revision.Encoded
    }
  }
  /**
   * The box changed.
   *
   * @category type-level
   */
  export type Typed = Extract<Message, { readonly _tag: "Typed" }>
  /**
   * Encoded forms of {@link Typed}.
   *
   * @category type-level
   */
  export namespace Typed {
    /**
     * Encoded form of {@link Typed}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Typed"
      readonly text: string
    }
  }
  /**
   * The person confirmed.
   *
   * @category type-level
   */
  export type Confirmed = Extract<Message, { readonly _tag: "Confirmed" }>
  /**
   * Encoded forms of {@link Confirmed}.
   *
   * @category type-level
   */
  export namespace Confirmed {
    /**
     * Encoded form of {@link Confirmed}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Confirmed"
      readonly reading: DraftReading.Encoded
      readonly leave: Leave.Encoded
    }
  }
  /**
   * The person abandoned the editor (Escape).
   *
   * @category type-level
   */
  export type Abandoned = Extract<Message, { readonly _tag: "Abandoned" }>
  /**
   * Encoded forms of {@link Abandoned}.
   *
   * @category type-level
   */
  export namespace Abandoned {
    /**
     * Encoded form of {@link Abandoned}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Abandoned"
    }
  }
  /**
   * The source answered a save.
   *
   * @category type-level
   */
  export type Answered = Extract<Message, { readonly _tag: "Answered" }>
  /**
   * Encoded forms of {@link Answered}.
   *
   * @category type-level
   */
  export namespace Answered {
    /**
     * Encoded form of {@link Answered}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Answered"
      readonly answer: SaveAnswer.Encoded
    }
  }
  /**
   * The person chose their own value over the stored one.
   *
   * @category type-level
   */
  export type KeptMine = Extract<Message, { readonly _tag: "KeptMine" }>
  /**
   * Encoded forms of {@link KeptMine}.
   *
   * @category type-level
   */
  export namespace KeptMine {
    /**
     * Encoded form of {@link KeptMine}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "KeptMine"
    }
  }
  /**
   * The person took the stored value.
   *
   * @category type-level
   */
  export type TookStored = Extract<Message, { readonly _tag: "TookStored" }>
  /**
   * Encoded forms of {@link TookStored}.
   *
   * @category type-level
   */
  export namespace TookStored {
    /**
     * Encoded form of {@link TookStored}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "TookStored"
    }
  }
  /**
   * Encoded form of {@link Message}.
   *
   * @category type-level
   */
  export type Encoded =
    | Opened.Encoded
    | Typed.Encoded
    | Confirmed.Encoded
    | Abandoned.Encoded
    | Answered.Encoded
    | KeptMine.Encoded
    | TookStored.Encoded
}
