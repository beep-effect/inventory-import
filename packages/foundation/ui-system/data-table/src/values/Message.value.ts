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
 * What happened to one cell's editor.
 *
 * **Details**
 *
 * What happened to one cell's editor: it opened, the box changed, the person confirmed (the draft already read) or
 * abandoned, the source answered, or the person settled a conflict by keeping their value or taking the stored one.
 *
 * @see {@link Message.Encoded} for the input alternatives including `Opened.Encoded` and `Typed.Encoded`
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

export type Message = typeof Message.Type

export declare namespace Message {
  /**
   * The editor opened.
   *
   * @category models
   */
  export type Opened = Extract<Message, { readonly _tag: "Opened" }>
  /**
   * Encoded forms of {@link Opened}.
   *
   * @category models
   */
  export namespace Opened {
    /**
     * Encoded form of {@link Opened}.
     *
     * @category models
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
   * @category models
   */
  export type Typed = Extract<Message, { readonly _tag: "Typed" }>
  /**
   * Encoded forms of {@link Typed}.
   *
   * @category models
   */
  export namespace Typed {
    /**
     * Encoded form of {@link Typed}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Typed"
      readonly text: string
    }
  }
  /**
   * The person confirmed.
   *
   * @category models
   */
  export type Confirmed = Extract<Message, { readonly _tag: "Confirmed" }>
  /**
   * Encoded forms of {@link Confirmed}.
   *
   * @category models
   */
  export namespace Confirmed {
    /**
     * Encoded form of {@link Confirmed}.
     *
     * @category models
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
   * @category models
   */
  export type Abandoned = Extract<Message, { readonly _tag: "Abandoned" }>
  /**
   * Encoded forms of {@link Abandoned}.
   *
   * @category models
   */
  export namespace Abandoned {
    /**
     * Encoded form of {@link Abandoned}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Abandoned"
    }
  }
  /**
   * The source answered a save.
   *
   * @category models
   */
  export type Answered = Extract<Message, { readonly _tag: "Answered" }>
  /**
   * Encoded forms of {@link Answered}.
   *
   * @category models
   */
  export namespace Answered {
    /**
     * Encoded form of {@link Answered}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Answered"
      readonly answer: SaveAnswer.Encoded
    }
  }
  /**
   * The person chose their own value over the stored one.
   *
   * @category models
   */
  export type KeptMine = Extract<Message, { readonly _tag: "KeptMine" }>
  /**
   * Encoded forms of {@link KeptMine}.
   *
   * @category models
   */
  export namespace KeptMine {
    /**
     * Encoded form of {@link KeptMine}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "KeptMine"
    }
  }
  /**
   * The person took the stored value.
   *
   * @category models
   */
  export type TookStored = Extract<Message, { readonly _tag: "TookStored" }>
  /**
   * Encoded forms of {@link TookStored}.
   *
   * @category models
   */
  export namespace TookStored {
    /**
     * Encoded form of {@link TookStored}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TookStored"
    }
  }
  /**
   * Encoded form of {@link Message}.
   *
   * @see {@link Message} for the schema that distinguishes the cases including `Opened.Encoded` and `Typed.Encoded`
   * @category models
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
