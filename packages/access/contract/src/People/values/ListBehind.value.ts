/**
 * The answer to a people act the access model recorded before the People list showed it: the act stands, and the
 * list follows in a moment.
 *
 * **Details**
 *
 * decision: 2026-12-16-a-recorded-people-act-says-so-when-the-list-is-behind
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Command from "@alchemy.run/domain/Command"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { Person } from "./Person.value.ts"

/**
 * The change was recorded, and the list has not caught up with it yet
 *
 * **Details**
 *
 * Only for an organization the access model holds: the act is recorded, and the rows the list reads did not show it
 * within the model's ten seconds. Answered with 202, never as a failure: `person` is the member as the record knows
 * them after the act, and `reason` names the person and the change and says the list will show it in a moment.
 * Nothing is to be done again: sending the same change again changes nothing. A list that caught up and no longer
 * holds the member is never this answer.
 *
 * @see {@link ListBehind.Encoded} for the JSON body a client reads.
 * @category models
 */
export class ListBehind extends S.TaggedClass<ListBehind, { readonly brand: unique symbol }>($I.id("ListBehind"))(
  "ListBehind",
  {
    commits: S.Array(Command.Commit).pipe(
      S.annotateKey({ description: "The model commits the next People read must include" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    person: Person.pipe(S.annotateKey({ description: "The member as the record knows them after the act" })),
    reason: Sentence.pipe(
      S.annotateKey({ description: "What was recorded, and that the list will show it in a moment, in words" })
    )
  },
  {
    description: "The change was recorded, and the list has not caught up with it yet",
    httpApiStatus: 202
  }
) {
  static readonly is = S.is(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeEffect = S.decodeEffect(this)

  static readonly JsonValue = S.toCodecJson(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}
export declare namespace ListBehind {
  /**
   * The JSON body of a recorded change whose list has not caught up yet.
   *
   * @see {@link ListBehind} for the answer it decodes to.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ListBehind"
    readonly commits?: ReadonlyArray<Command.Commit>
    readonly person: Person.Encoded
    readonly reason: Sentence.Encoded
  }
}
