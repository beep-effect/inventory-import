/**
 * `Choice`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CellText } from "../../Draft/values/CellText.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * One value the person may pick on a row with no default
 *
 * **Details**
 *
 * One value the person may pick on a row with no default (`problem.choices`).
 *
 * @see {@link Choice.Encoded} for fields such as `value` and `label`
 * @category models
 */
export class Choice extends S.Opaque<Choice, { readonly brand: unique symbol }>()(
  S.Struct({
    value: CellText.pipe(
      S.annotateKey({
        description:
          "The value picking it writes: at most a spreadsheet cell's 32,767 characters, so a choice no decision can " +
          "hold is never offered as a button"
      })
    ),
    label: S.String.pipe(S.annotateKey({ description: 'The button\'s words ("40 L").' })),
    note: S.String.pipe(
      S.annotateKey({ description: 'A few words after it ("as 6 of 7 lines say"): the reason for a suggestion.' }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    suggested: S.Boolean.pipe(
      S.annotateKey({
        description:
          'The caller\'s suggestion, said in words on its button ("(suggested)"), with the reason in `note`. It is ' +
          "never picked for the person, and it looks like every other choice: no choice is the filled button."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("Choice", { description: "One value the person may pick on a row with no default" }))
) {
  /** The label, optional note and suggestion marker as displayed on the button. */
  static buttonText(choice: Choice): string {
    const label = O.match(choice.note, { onNone: () => choice.label, onSome: (note) => `${choice.label}, ${note}` })
    return choice.suggested ? `${label} (suggested)` : label
  }

  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
export declare namespace Choice {
  /**
   * `Choice` as it is encoded.
   *
   * @see {@link Choice} for the schema that checks fields such as `value` and `label`
   * @category models
   */
  export interface Encoded {
    readonly value: string
    readonly label: string
    readonly note?: string
    readonly suggested?: boolean
  }
}
